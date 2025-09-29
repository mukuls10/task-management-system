/**
 * WorkloadCalculator - Calculates and analyzes user workloads
 * This addresses the mandatory functionality for getting current workload of users
 */
class WorkloadCalculator {
    constructor(taskRepository, userRepository, storyRepository) {
        this.taskRepository = taskRepository;
        this.userRepository = userRepository;
        this.storyRepository = storyRepository;
    }

    /**
     * Get comprehensive workload analysis for a user
     * @param {string} userId - User ID
     * @returns {Promise<Object>} Comprehensive workload data
     */
    async getComprehensiveWorkload(userId) {
        try {
            const user = await this.userRepository.findById(userId);
            if (!user) {
                throw new Error('User not found');
            }

            const userTasks = await this.taskRepository.findByAssignedUser(userId);
            
            const workload = {
                user: this.userRepository.toSafeUser(user),
                summary: await this.calculateWorkloadSummary(userTasks),
                taskBreakdown: await this.getTaskBreakdown(userTasks),
                timeAnalysis: await this.getTimeAnalysis(userTasks),
                priorityDistribution: await this.getPriorityDistribution(userTasks),
                deadlineAnalysis: await this.getDeadlineAnalysis(userTasks),
                storyContributions: await this.getStoryContributions(userId),
                productivityMetrics: await this.getProductivityMetrics(userTasks),
                recommendations: await this.generateRecommendations(userTasks)
            };

            return workload;

        } catch (error) {
            throw new Error(`Failed to calculate workload: ${error.message}`);
        }
    }

    /**
     * Calculate basic workload summary
     * @param {Array} tasks - User's tasks
     * @returns {Promise<Object>} Workload summary
     */
    async calculateWorkloadSummary(tasks) {
        const summary = {
            totalTasks: tasks.length,
            activeTasks: 0,
            completedTasks: 0,
            overdueTasks: 0,
            highPriorityTasks: 0,
            estimatedTotalHours: 0,
            actualTotalHours: 0,
            completionRate: 0,
            averageTaskDuration: 0
        };

        tasks.forEach(task => {
            if (['assigned', 'in_progress', 'pending'].includes(task.status)) {
                summary.activeTasks++;
            }
            
            if (task.status === 'completed') {
                summary.completedTasks++;
            }
            
            if (task.isOverdue()) {
                summary.overdueTasks++;
            }
            
            if (['high', 'critical'].includes(task.priority)) {
                summary.highPriorityTasks++;
            }
            
            summary.estimatedTotalHours += task.estimatedHours || 0;
            summary.actualTotalHours += task.actualHours || 0;
        });

        summary.completionRate = summary.totalTasks > 0 ? 
            Math.round((summary.completedTasks / summary.totalTasks) * 100) : 0;

        const completedTasksWithHours = tasks.filter(t => 
            t.status === 'completed' && t.actualHours > 0
        );
        
        summary.averageTaskDuration = completedTasksWithHours.length > 0 ?
            Math.round(
                completedTasksWithHours.reduce((sum, t) => sum + t.actualHours, 0) / 
                completedTasksWithHours.length * 100
            ) / 100 : 0;

        return summary;
    }

    /**
     * Get detailed task breakdown by various categories
     * @param {Array} tasks - User's tasks
     * @returns {Promise<Object>} Task breakdown
     */
    async getTaskBreakdown(tasks) {
        const breakdown = {
            byStatus: {
                assigned: 0,
                in_progress: 0,
                pending: 0,
                completed: 0,
                cancelled: 0
            },
            byPriority: {
                low: 0,
                medium: 0,
                high: 0,
                critical: 0
            },
            byType: {
                rootTasks: 0,
                subtasks: 0
            },
            byStoryAssignment: {
                withStory: 0,
                withoutStory: 0
            }
        };

        tasks.forEach(task => {
            // Status breakdown
            if (breakdown.byStatus.hasOwnProperty(task.status)) {
                breakdown.byStatus[task.status]++;
            }

            // Priority breakdown
            if (breakdown.byPriority.hasOwnProperty(task.priority)) {
                breakdown.byPriority[task.priority]++;
            }

            // Type breakdown
            if (task.isSubtask()) {
                breakdown.byType.subtasks++;
            } else {
                breakdown.byType.rootTasks++;
            }

            // Story assignment breakdown
            if (task.storyId) {
                breakdown.byStoryAssignment.withStory++;
            } else {
                breakdown.byStoryAssignment.withoutStory++;
            }
        });

        return breakdown;
    }

    /**
     * Get time-based analysis
     * @param {Array} tasks - User's tasks
     * @returns {Promise<Object>} Time analysis
     */
    async getTimeAnalysis(tasks) {
        const analysis = {
            totalEstimatedHours: 0,
            totalActualHours: 0,
            estimationAccuracy: 0,
            timeOverruns: [],
            timeUnderruns: [],
            averageEstimationError: 0,
            workloadByWeek: {},
            burndownData: []
        };

        let totalEstimationError = 0;
        let tasksWithBothEstimates = 0;

        tasks.forEach(task => {
            analysis.totalEstimatedHours += task.estimatedHours || 0;
            analysis.totalActualHours += task.actualHours || 0;

            // Calculate estimation accuracy for completed tasks
            if (task.status === 'completed' && task.estimatedHours > 0 && task.actualHours > 0) {
                const errorPercentage = Math.abs(task.actualHours - task.estimatedHours) / task.estimatedHours * 100;
                totalEstimationError += errorPercentage;
                tasksWithBothEstimates++;

                if (task.actualHours > task.estimatedHours) {
                    analysis.timeOverruns.push({
                        taskId: task.id,
                        title: task.title,
                        estimated: task.estimatedHours,
                        actual: task.actualHours,
                        overrun: task.actualHours - task.estimatedHours
                    });
                } else if (task.actualHours < task.estimatedHours) {
                    analysis.timeUnderruns.push({
                        taskId: task.id,
                        title: task.title,
                        estimated: task.estimatedHours,
                        actual: task.actualHours,
                        underrun: task.estimatedHours - task.actualHours
                    });
                }
            }

            // Workload by week (based on deadline)
            if (task.deadline) {
                const weekKey = this.getWeekKey(task.deadline);
                if (!analysis.workloadByWeek[weekKey]) {
                    analysis.workloadByWeek[weekKey] = {
                        tasks: 0,
                        estimatedHours: 0,
                        highPriorityTasks: 0
                    };
                }
                analysis.workloadByWeek[weekKey].tasks++;
                analysis.workloadByWeek[weekKey].estimatedHours += task.estimatedHours || 0;
                if (['high', 'critical'].includes(task.priority)) {
                    analysis.workloadByWeek[weekKey].highPriorityTasks++;
                }
            }
        });

        analysis.averageEstimationError = tasksWithBothEstimates > 0 ? 
            Math.round(totalEstimationError / tasksWithBothEstimates * 100) / 100 : 0;

        analysis.estimationAccuracy = analysis.totalEstimatedHours > 0 ? 
            Math.round((1 - Math.abs(analysis.totalActualHours - analysis.totalEstimatedHours) / analysis.totalEstimatedHours) * 100) : 0;

        return analysis;
    }

    /**
     * Get priority distribution analysis
     * @param {Array} tasks - User's tasks
     * @returns {Promise<Object>} Priority distribution
     */
    async getPriorityDistribution(tasks) {
        const distribution = {
            totalTasks: tasks.length,
            priorities: {
                low: { count: 0, percentage: 0, completionRate: 0 },
                medium: { count: 0, percentage: 0, completionRate: 0 },
                high: { count: 0, percentage: 0, completionRate: 0 },
                critical: { count: 0, percentage: 0, completionRate: 0 }
            },
            riskAssessment: {
                criticalOverdue: 0,
                highPriorityPending: 0,
                riskScore: 0
            }
        };

        tasks.forEach(task => {
            const priority = task.priority;
            if (distribution.priorities[priority]) {
                distribution.priorities[priority].count++;
                
                if (task.status === 'completed') {
                    distribution.priorities[priority].completed = 
                        (distribution.priorities[priority].completed || 0) + 1;
                }

                // Risk assessment
                if (priority === 'critical' && task.isOverdue()) {
                    distribution.riskAssessment.criticalOverdue++;
                }
                
                if (priority === 'high' && task.status === 'pending') {
                    distribution.riskAssessment.highPriorityPending++;
                }
            }
        });

        // Calculate percentages and completion rates
        Object.keys(distribution.priorities).forEach(priority => {
            const data = distribution.priorities[priority];
            data.percentage = distribution.totalTasks > 0 ? 
                Math.round((data.count / distribution.totalTasks) * 100) : 0;
            data.completionRate = data.count > 0 ? 
                Math.round(((data.completed || 0) / data.count) * 100) : 0;
        });

        // Calculate risk score (0-100)
        const criticalWeight = 40;
        const highPriorityWeight = 30;
        const overdueWeight = 30;

        distribution.riskAssessment.riskScore = Math.min(100,
            (distribution.riskAssessment.criticalOverdue * criticalWeight) +
            (distribution.riskAssessment.highPriorityPending * highPriorityWeight) +
            (tasks.filter(t => t.isOverdue()).length * overdueWeight / tasks.length * 100)
        );

        return distribution;
    }

    /**
     * Get deadline analysis
     * @param {Array} tasks - User's tasks
     * @returns {Promise<Object>} Deadline analysis
     */
    async getDeadlineAnalysis(tasks) {
        const now = new Date();
        const analysis = {
            overdueTasks: [],
            dueSoon: [], // Next 7 days
            dueThisWeek: [],
            dueThisMonth: [],
            dueLater: [],
            deadlineDistribution: {},
            averageDaysToDeadline: 0
        };

        let totalDaysToDeadline = 0;
        let tasksWithDeadlines = 0;

        tasks.filter(task => task.status !== 'completed' && task.status !== 'cancelled')
            .forEach(task => {
                const daysToDeadline = Math.ceil((task.deadline - now) / (1000 * 60 * 60 * 24));
                
                if (daysToDeadline < 0) {
                    analysis.overdueTasks.push({
                        ...task,
                        daysOverdue: Math.abs(daysToDeadline)
                    });
                } else if (daysToDeadline <= 7) {
                    analysis.dueSoon.push({
                        ...task,
                        daysToDeadline
                    });
                    analysis.dueThisWeek.push(task);
                } else if (daysToDeadline <= 30) {
                    analysis.dueThisMonth.push({
                        ...task,
                        daysToDeadline
                    });
                } else {
                    analysis.dueLater.push({
                        ...task,
                        daysToDeadline
                    });
                }

                totalDaysToDeadline += daysToDeadline;
                tasksWithDeadlines++;

                // Deadline distribution by month
                const monthKey = task.deadline.toISOString().substring(0, 7); // YYYY-MM
                analysis.deadlineDistribution[monthKey] = 
                    (analysis.deadlineDistribution[monthKey] || 0) + 1;
            });

        analysis.averageDaysToDeadline = tasksWithDeadlines > 0 ? 
            Math.round(totalDaysToDeadline / tasksWithDeadlines) : 0;

        // Sort arrays by deadline/days
        analysis.overdueTasks.sort((a, b) => b.daysOverdue - a.daysOverdue);
        analysis.dueSoon.sort((a, b) => a.daysToDeadline - b.daysToDeadline);

        return analysis;
    }

    /**
     * Get story contributions
     * @param {string} userId - User ID
     * @returns {Promise<Object>} Story contributions
     */
    async getStoryContributions(userId) {
        const userTasks = await this.taskRepository.findByAssignedUser(userId);
        const storyContributions = {};

        for (const task of userTasks) {
            if (task.storyId) {
                if (!storyContributions[task.storyId]) {
                    const story = await this.storyRepository.findById(task.storyId);
                    storyContributions[task.storyId] = {
                        story: story,
                        taskCount: 0,
                        completedTasks: 0,
                        estimatedHours: 0,
                        actualHours: 0,
                        contributionPercentage: 0
                    };
                }

                const contribution = storyContributions[task.storyId];
                contribution.taskCount++;
                contribution.estimatedHours += task.estimatedHours || 0;
                contribution.actualHours += task.actualHours || 0;

                if (task.status === 'completed') {
                    contribution.completedTasks++;
                }
            }
        }

        // Calculate contribution percentages
        for (const storyId in storyContributions) {
            const contribution = storyContributions[storyId];
            const story = contribution.story;
            
            if (story && story.tasks.length > 0) {
                contribution.contributionPercentage = 
                    Math.round((contribution.taskCount / story.tasks.length) * 100);
            }
        }

        return {
            totalStories: Object.keys(storyContributions).length,
            contributions: storyContributions
        };
    }

    /**
     * Get productivity metrics
     * @param {Array} tasks - User's tasks
     * @returns {Promise<Object>} Productivity metrics
     */
    async getProductivityMetrics(tasks) {
        const metrics = {
            velocityTrend: [],
            completionTrend: [],
            qualityMetrics: {
                reopenedTasks: 0,
                averageTaskSize: 0,
                estimationAccuracy: 0
            },
            efficiency: {
                tasksPerDay: 0,
                hoursPerTask: 0,
                focusTime: 0 // Time spent on high-priority tasks
            }
        };

        // Calculate velocity (tasks completed per week) for last 8 weeks
        const now = new Date();
        for (let i = 7; i >= 0; i--) {
            const weekStart = new Date(now.getTime() - (i * 7 * 24 * 60 * 60 * 1000));
            const weekEnd = new Date(weekStart.getTime() + (7 * 24 * 60 * 60 * 1000));
            
            const weekTasks = tasks.filter(task => 
                task.status === 'completed' &&
                task.updatedAt >= weekStart && 
                task.updatedAt < weekEnd
            );

            metrics.velocityTrend.push({
                week: this.getWeekKey(weekStart),
                tasksCompleted: weekTasks.length,
                hoursCompleted: weekTasks.reduce((sum, t) => sum + (t.actualHours || 0), 0)
            });
        }

        // Quality metrics
        const completedTasks = tasks.filter(t => t.status === 'completed');
        
        metrics.qualityMetrics.averageTaskSize = completedTasks.length > 0 ?
            Math.round(completedTasks.reduce((sum, t) => sum + (t.actualHours || 0), 0) / completedTasks.length * 100) / 100 : 0;

        // Efficiency metrics
        const activePeriodDays = 30; // Assume active for last 30 days
        metrics.efficiency.tasksPerDay = completedTasks.length / activePeriodDays;

        const totalHours = completedTasks.reduce((sum, t) => sum + (t.actualHours || 0), 0);
        metrics.efficiency.hoursPerTask = completedTasks.length > 0 ? 
            Math.round(totalHours / completedTasks.length * 100) / 100 : 0;

        const highPriorityHours = tasks
            .filter(t => ['high', 'critical'].includes(t.priority))
            .reduce((sum, t) => sum + (t.actualHours || 0), 0);
        
        metrics.efficiency.focusTime = totalHours > 0 ? 
            Math.round((highPriorityHours / totalHours) * 100) : 0;

        return metrics;
    }

    /**
     * Generate workload recommendations
     * @param {Array} tasks - User's tasks
     * @returns {Promise<Array>} Array of recommendations
     */
    async generateRecommendations(tasks) {
        const recommendations = [];

        // Overdue tasks recommendation
        const overdueTasks = tasks.filter(t => t.isOverdue());
        if (overdueTasks.length > 0) {
            recommendations.push({
                type: 'urgent',
                title: 'Address Overdue Tasks',
                description: `You have ${overdueTasks.length} overdue task${overdueTasks.length > 1 ? 's' : ''}. Consider prioritizing these immediately.`,
                action: 'Review and update overdue tasks',
                priority: 'high'
            });
        }

        // High workload recommendation
        const activeTasks = tasks.filter(t => ['assigned', 'in_progress'].includes(t.status));
        if (activeTasks.length > 10) {
            recommendations.push({
                type: 'workload',
                title: 'High Task Load',
                description: `You have ${activeTasks.length} active tasks. Consider delegating or reprioritizing.`,
                action: 'Review task priorities and consider delegation',
                priority: 'medium'
            });
        }

        // Critical priority tasks
        const criticalTasks = tasks.filter(t => t.priority === 'critical' && t.status !== 'completed');
        if (criticalTasks.length > 0) {
            recommendations.push({
                type: 'priority',
                title: 'Critical Tasks Need Attention',
                description: `You have ${criticalTasks.length} critical priority task${criticalTasks.length > 1 ? 's' : ''} that need immediate attention.`,
                action: 'Focus on critical priority tasks first',
                priority: 'high'
            });
        }

        // Time estimation recommendation
        const tasksWithoutEstimates = tasks.filter(t => 
            ['assigned', 'in_progress'].includes(t.status) && (!t.estimatedHours || t.estimatedHours === 0)
        );
        
        if (tasksWithoutEstimates.length > 0) {
            recommendations.push({
                type: 'planning',
                title: 'Add Time Estimates',
                description: `${tasksWithoutEstimates.length} active tasks are missing time estimates. This helps with better planning.`,
                action: 'Add estimated hours to tasks without estimates',
                priority: 'low'
            });
        }

        // Deadline clustering recommendation
        const dueSoon = tasks.filter(t => {
            const daysToDeadline = Math.ceil((t.deadline - new Date()) / (1000 * 60 * 60 * 24));
            return daysToDeadline > 0 && daysToDeadline <= 7 && t.status !== 'completed';
        });

        if (dueSoon.length > 3) {
            recommendations.push({
                type: 'scheduling',
                title: 'Deadline Clustering Detected',
                description: `You have ${dueSoon.length} tasks due within the next week. Consider rescheduling some deadlines.`,
                action: 'Review and adjust task deadlines to spread workload',
                priority: 'medium'
            });
        }

        return recommendations;
    }

    /**
     * Compare workloads between users
     * @param {Array} userIds - Array of user IDs to compare
     * @returns {Promise<Object>} Workload comparison
     */
    async compareUserWorkloads(userIds) {
        const comparisons = [];

        for (const userId of userIds) {
            try {
                const workload = await this.getComprehensiveWorkload(userId);
                comparisons.push({
                    userId,
                    user: workload.user,
                    summary: workload.summary,
                    riskScore: workload.priorityDistribution.riskAssessment.riskScore
                });
            } catch (error) {
                comparisons.push({
                    userId,
                    error: error.message
                });
            }
        }

        // Calculate team averages
        const validComparisons = comparisons.filter(c => !c.error);
        const teamAverages = {
            totalTasks: 0,
            activeTasks: 0,
            completionRate: 0,
            estimatedHours: 0,
            riskScore: 0
        };

        if (validComparisons.length > 0) {
            teamAverages.totalTasks = Math.round(
                validComparisons.reduce((sum, c) => sum + c.summary.totalTasks, 0) / validComparisons.length
            );
            teamAverages.activeTasks = Math.round(
                validComparisons.reduce((sum, c) => sum + c.summary.activeTasks, 0) / validComparisons.length
            );
            teamAverages.completionRate = Math.round(
                validComparisons.reduce((sum, c) => sum + c.summary.completionRate, 0) / validComparisons.length
            );
            teamAverages.estimatedHours = Math.round(
                validComparisons.reduce((sum, c) => sum + c.summary.estimatedTotalHours, 0) / validComparisons.length * 100
            ) / 100;
            teamAverages.riskScore = Math.round(
                validComparisons.reduce((sum, c) => sum + c.riskScore, 0) / validComparisons.length
            );
        }

        return {
            comparisons,
            teamAverages,
            totalUsers: userIds.length,
            validComparisons: validComparisons.length
        };
    }

    /**
     * Get week key for grouping (YYYY-WW format)
     * @param {Date} date - Date to get week key for
     * @returns {string} Week key
     */
    getWeekKey(date) {
        const year = date.getFullYear();
        const oneJan = new Date(year, 0, 1);
        const numberOfDays = Math.floor((date - oneJan) / (24 * 60 * 60 * 1000));
        const weekNumber = Math.ceil((numberOfDays + oneJan.getDay() + 1) / 7);
        
        return `${year}-W${weekNumber.toString().padStart(2, '0')}`;
    }
}

module.exports = WorkloadCalculator;
