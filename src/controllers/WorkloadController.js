const { asyncErrorHandler } = require('../middleware/errorMiddleware');
const WorkloadCalculator = require('../utils/WorkloadCalculator');

/**
 * WorkloadController - Handles workload analysis HTTP requests
 */
class WorkloadController {
    constructor(taskRepository, userRepository, storyRepository) {
        this.taskRepository = taskRepository;
        this.userRepository = userRepository;
        this.storyRepository = storyRepository;
        this.workloadCalculator = new WorkloadCalculator(taskRepository, userRepository, storyRepository);
    }

    /**
     * Get comprehensive workload analysis for a user
     * GET /api/workload/user/:userId
     */
    getUserWorkloadAnalysis = asyncErrorHandler(async (req, res) => {
        const { userId } = req.params;

        // Validate user exists
        const user = await this.userRepository.findById(userId);
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found',
                error: {
                    code: 'USER_NOT_FOUND',
                    details: 'User with specified ID does not exist'
                }
            });
        }

        // Check access permissions
        if (userId !== req.user.id && !req.user.isAdmin) {
            return res.status(403).json({
                success: false,
                message: 'Access denied',
                error: {
                    code: 'ACCESS_DENIED',
                    details: 'You do not have permission to view this user\'s workload'
                }
            });
        }

        const workload = await this.workloadCalculator.getComprehensiveWorkload(userId);

        res.status(200).json({
            success: true,
            message: 'User workload analysis retrieved successfully',
            data: workload
        });
    });

    /**
     * Compare workloads between multiple users
     * POST /api/workload/compare
     */
    compareUserWorkloads = asyncErrorHandler(async (req, res) => {
        // Admin only operation
        if (!req.user.isAdmin) {
            return res.status(403).json({
                success: false,
                message: 'Admin privileges required',
                error: {
                    code: 'INSUFFICIENT_PRIVILEGES',
                    details: 'This operation requires administrator access'
                }
            });
        }

        const { userIds } = req.body;

        if (!Array.isArray(userIds) || userIds.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'User IDs array is required',
                error: {
                    code: 'INVALID_INPUT',
                    details: 'userIds must be a non-empty array'
                }
            });
        }

        if (userIds.length > 20) {
            return res.status(400).json({
                success: false,
                message: 'Too many users to compare',
                error: {
                    code: 'TOO_MANY_USERS',
                    details: 'Maximum 20 users can be compared at once'
                }
            });
        }

        const comparison = await this.workloadCalculator.compareUserWorkloads(userIds);

        res.status(200).json({
            success: true,
            message: 'Workload comparison completed successfully',
            data: comparison
        });
    });

    /**
     * Get team workload overview
     * GET /api/workload/team
     */
    getTeamWorkloadOverview = asyncErrorHandler(async (req, res) => {
        // Admin only operation
        if (!req.user.isAdmin) {
            return res.status(403).json({
                success: false,
                message: 'Admin privileges required',
                error: {
                    code: 'INSUFFICIENT_PRIVILEGES',
                    details: 'This operation requires administrator access'
                }
            });
        }

        // Get all active users
        const allUsers = await this.userRepository.findActiveUsers();
        const userIds = allUsers.map(user => user.id);

        // Get workload comparison for all users
        const teamWorkload = await this.workloadCalculator.compareUserWorkloads(userIds);

        // Add additional team metrics
        const teamMetrics = {
            totalUsers: allUsers.length,
            totalTasks: 0,
            totalActiveTasks: 0,
            totalCompletedTasks: 0,
            totalOverdueTasks: 0,
            averageCompletionRate: 0,
            highRiskUsers: [],
            topPerformers: [],
            workloadDistribution: {
                underloaded: 0, // < 5 active tasks
                balanced: 0,    // 5-15 active tasks
                overloaded: 0   // > 15 active tasks
            }
        };

        teamWorkload.comparisons.forEach(comparison => {
            if (!comparison.error) {
                const summary = comparison.summary;
                teamMetrics.totalTasks += summary.totalTasks;
                teamMetrics.totalActiveTasks += summary.activeTasks;
                teamMetrics.totalCompletedTasks += summary.completedTasks;
                teamMetrics.totalOverdueTasks += summary.overdueTasks;

                // Risk assessment
                if (comparison.riskScore > 70) {
                    teamMetrics.highRiskUsers.push({
                        userId: comparison.userId,
                        user: comparison.user,
                        riskScore: comparison.riskScore,
                        activeTasks: summary.activeTasks,
                        overdueTasks: summary.overdueTasks
                    });
                }

                // Performance assessment
                if (summary.completionRate > 80 && summary.overdueTasks === 0) {
                    teamMetrics.topPerformers.push({
                        userId: comparison.userId,
                        user: comparison.user,
                        completionRate: summary.completionRate,
                        activeTasks: summary.activeTasks
                    });
                }

                // Workload distribution
                if (summary.activeTasks < 5) {
                    teamMetrics.workloadDistribution.underloaded++;
                } else if (summary.activeTasks <= 15) {
                    teamMetrics.workloadDistribution.balanced++;
                } else {
                    teamMetrics.workloadDistribution.overloaded++;
                }
            }
        });

        teamMetrics.averageCompletionRate = teamWorkload.teamAverages.completionRate;

        res.status(200).json({
            success: true,
            message: 'Team workload overview retrieved successfully',
            data: {
                ...teamWorkload,
                teamMetrics
            }
        });
    });

    /**
     * Get workload trends over time
     * GET /api/workload/trends/:userId
     */
    getWorkloadTrends = asyncErrorHandler(async (req, res) => {
        const { userId } = req.params;
        const { weeks = 8 } = req.query;

        // Validate user exists
        const user = await this.userRepository.findById(userId);
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found',
                error: {
                    code: 'USER_NOT_FOUND',
                    details: 'User with specified ID does not exist'
                }
            });
        }

        // Check access permissions
        if (userId !== req.user.id && !req.user.isAdmin) {
            return res.status(403).json({
                success: false,
                message: 'Access denied',
                error: {
                    code: 'ACCESS_DENIED',
                    details: 'You do not have permission to view this user\'s trends'
                }
            });
        }

        // Get user's tasks
        const userTasks = await this.taskRepository.findByAssignedUser(userId);

        // Calculate trends over specified weeks
        const trends = {
            user: this.userRepository.toSafeUser(user),
            periodWeeks: parseInt(weeks),
            weeklyData: [],
            overallTrends: {
                velocityTrend: 'stable', // increasing, decreasing, stable
                workloadTrend: 'stable',
                qualityTrend: 'stable'
            }
        };

        const now = new Date();
        for (let i = parseInt(weeks) - 1; i >= 0; i--) {
            const weekStart = new Date(now.getTime() - (i * 7 * 24 * 60 * 60 * 1000));
            const weekEnd = new Date(weekStart.getTime() + (7 * 24 * 60 * 60 * 1000));

            const weekTasks = userTasks.filter(task => 
                task.createdAt >= weekStart && task.createdAt < weekEnd
            );

            const completedTasks = userTasks.filter(task => 
                task.status === 'completed' &&
                task.updatedAt >= weekStart && 
                task.updatedAt < weekEnd
            );

            trends.weeklyData.push({
                week: this.workloadCalculator.getWeekKey(weekStart),
                weekStart: weekStart.toISOString(),
                weekEnd: weekEnd.toISOString(),
                tasksCreated: weekTasks.length,
                tasksCompleted: completedTasks.length,
                hoursWorked: completedTasks.reduce((sum, t) => sum + (t.actualHours || 0), 0),
                velocity: completedTasks.length,
                activeTasksAtEnd: userTasks.filter(t => 
                    ['assigned', 'in_progress'].includes(t.status) && 
                    t.createdAt <= weekEnd
                ).length
            });
        }

        // Calculate overall trends
        if (trends.weeklyData.length >= 4) {
            const recentVelocity = trends.weeklyData.slice(-2).reduce((sum, w) => sum + w.velocity, 0) / 2;
            const earlierVelocity = trends.weeklyData.slice(0, 2).reduce((sum, w) => sum + w.velocity, 0) / 2;
            
            if (recentVelocity > earlierVelocity * 1.1) {
                trends.overallTrends.velocityTrend = 'increasing';
            } else if (recentVelocity < earlierVelocity * 0.9) {
                trends.overallTrends.velocityTrend = 'decreasing';
            }

            const recentWorkload = trends.weeklyData.slice(-2).reduce((sum, w) => sum + w.activeTasksAtEnd, 0) / 2;
            const earlierWorkload = trends.weeklyData.slice(0, 2).reduce((sum, w) => sum + w.activeTasksAtEnd, 0) / 2;
            
            if (recentWorkload > earlierWorkload * 1.2) {
                trends.overallTrends.workloadTrend = 'increasing';
            } else if (recentWorkload < earlierWorkload * 0.8) {
                trends.overallTrends.workloadTrend = 'decreasing';
            }
        }

        res.status(200).json({
            success: true,
            message: 'Workload trends retrieved successfully',
            data: trends
        });
    });

    /**
     * Get workload recommendations for a user
     * GET /api/workload/recommendations/:userId
     */
    getWorkloadRecommendations = asyncErrorHandler(async (req, res) => {
        const { userId } = req.params;

        // Validate user exists
        const user = await this.userRepository.findById(userId);
        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found',
                error: {
                    code: 'USER_NOT_FOUND',
                    details: 'User with specified ID does not exist'
                }
            });
        }

        // Check access permissions
        if (userId !== req.user.id && !req.user.isAdmin) {
            return res.status(403).json({
                success: false,
                message: 'Access denied',
                error: {
                    code: 'ACCESS_DENIED',
                    details: 'You do not have permission to view recommendations for this user'
                }
            });
        }

        // Get user's tasks and generate recommendations
        const userTasks = await this.taskRepository.findByAssignedUser(userId);
        const recommendations = await this.workloadCalculator.generateRecommendations(userTasks);

        res.status(200).json({
            success: true,
            message: 'Workload recommendations retrieved successfully',
            data: {
                user: this.userRepository.toSafeUser(user),
                recommendations,
                totalRecommendations: recommendations.length,
                highPriorityRecommendations: recommendations.filter(r => r.priority === 'high').length
            }
        });
    });

    /**
     * Get workload statistics for the system
     * GET /api/workload/stats
     */
    getWorkloadStats = asyncErrorHandler(async (req, res) => {
        // Admin only operation
        if (!req.user.isAdmin) {
            return res.status(403).json({
                success: false,
                message: 'Admin privileges required',
                error: {
                    code: 'INSUFFICIENT_PRIVILEGES',
                    details: 'This operation requires administrator access'
                }
            });
        }

        // Get all tasks and users
        const allTasks = await this.taskRepository.findAll();
        const allUsers = await this.userRepository.findActiveUsers();

        const stats = {
            systemOverview: {
                totalUsers: allUsers.length,
                totalTasks: allTasks.length,
                activeTasks: allTasks.filter(t => ['assigned', 'in_progress'].includes(t.status)).length,
                completedTasks: allTasks.filter(t => t.status === 'completed').length,
                overdueTasks: allTasks.filter(t => t.isOverdue()).length
            },
            workloadDistribution: {
                usersWithNoTasks: 0,
                usersWithLightLoad: 0,    // 1-5 tasks
                usersWithMediumLoad: 0,   // 6-15 tasks
                usersWithHeavyLoad: 0     // 16+ tasks
            },
            priorityDistribution: {
                low: allTasks.filter(t => t.priority === 'low').length,
                medium: allTasks.filter(t => t.priority === 'medium').length,
                high: allTasks.filter(t => t.priority === 'high').length,
                critical: allTasks.filter(t => t.priority === 'critical').length
            },
            timeMetrics: {
                totalEstimatedHours: allTasks.reduce((sum, t) => sum + (t.estimatedHours || 0), 0),
                totalActualHours: allTasks.reduce((sum, t) => sum + (t.actualHours || 0), 0),
                averageTaskSize: 0
            }
        };

        // Calculate workload distribution
        for (const user of allUsers) {
            const userTasks = allTasks.filter(t => t.assignedUserId === user.id && 
                ['assigned', 'in_progress'].includes(t.status));
            
            if (userTasks.length === 0) {
                stats.workloadDistribution.usersWithNoTasks++;
            } else if (userTasks.length <= 5) {
                stats.workloadDistribution.usersWithLightLoad++;
            } else if (userTasks.length <= 15) {
                stats.workloadDistribution.usersWithMediumLoad++;
            } else {
                stats.workloadDistribution.usersWithHeavyLoad++;
            }
        }

        // Calculate average task size
        const tasksWithHours = allTasks.filter(t => t.actualHours > 0);
        stats.timeMetrics.averageTaskSize = tasksWithHours.length > 0 ?
            Math.round(tasksWithHours.reduce((sum, t) => sum + t.actualHours, 0) / tasksWithHours.length * 100) / 100 : 0;

        res.status(200).json({
            success: true,
            message: 'Workload statistics retrieved successfully',
            data: stats
        });
    });
}

module.exports = WorkloadController;
