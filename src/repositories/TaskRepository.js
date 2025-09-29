const BaseRepository = require('./BaseRepository');
const { Task, TaskStatus } = require('../models/Task');

/**
 * TaskRepository - Handles data access operations for Task entities
 */
class TaskRepository extends BaseRepository {
    constructor() {
        super();
    }

    /**
     * Create a new task
     * @param {Task} task - Task instance to create
     * @returns {Promise<Task>} Created task
     */
    async create(task) {
        // Validate task before creation
        const errors = task.validate();
        if (errors.length > 0) {
            throw new Error(`Task validation failed: ${errors.join(', ')}`);
        }

        return await super.create(task);
    }

    /**
     * Find tasks assigned to a specific user
     * @param {string} userId - User ID
     * @returns {Promise<Array>} Array of tasks assigned to user
     */
    async findByAssignedUser(userId) {
        return await this.findBy(task => task.assignedUserId === userId);
    }

    /**
     * Find tasks by status
     * @param {string} status - Task status
     * @returns {Promise<Array>} Array of tasks with specified status
     */
    async findByStatus(status) {
        return await this.findBy(task => task.status === status);
    }

    /**
     * Find tasks by priority
     * @param {string} priority - Task priority
     * @returns {Promise<Array>} Array of tasks with specified priority
     */
    async findByPriority(priority) {
        return await this.findBy(task => task.priority === priority);
    }

    /**
     * Find overdue tasks
     * @returns {Promise<Array>} Array of overdue tasks
     */
    async findOverdueTasks() {
        return await this.findBy(task => task.isOverdue());
    }

    /**
     * Find tasks due within specified days
     * @param {number} days - Number of days from now
     * @returns {Promise<Array>} Array of tasks due within specified days
     */
    async findTasksDueWithin(days) {
        const targetDate = new Date();
        targetDate.setDate(targetDate.getDate() + days);

        return await this.findBy(task => 
            task.deadline <= targetDate && 
            task.status !== TaskStatus.COMPLETED &&
            task.status !== TaskStatus.CANCELLED
        );
    }

    /**
     * Find subtasks of a parent task
     * @param {string} parentTaskId - Parent task ID
     * @returns {Promise<Array>} Array of subtasks
     */
    async findSubtasks(parentTaskId) {
        return await this.findBy(task => task.parentId === parentTaskId);
    }

    /**
     * Find tasks belonging to a story
     * @param {string} storyId - Story ID
     * @returns {Promise<Array>} Array of tasks in the story
     */
    async findByStory(storyId) {
        return await this.findBy(task => task.storyId === storyId);
    }

    /**
     * Find root tasks (tasks that are not subtasks)
     * @returns {Promise<Array>} Array of root tasks
     */
    async findRootTasks() {
        return await this.findBy(task => task.parentId === null);
    }

    /**
     * Get task hierarchy (task with its subtasks)
     * @param {string} taskId - Root task ID
     * @returns {Promise<Object|null>} Task with nested subtasks
     */
    async getTaskHierarchy(taskId) {
        const rootTask = await this.findById(taskId);
        if (!rootTask) {
            return null;
        }

        // Recursively get subtasks
        const getSubtasksRecursive = async (task) => {
            const subtasks = await this.findSubtasks(task.id);
            const subtasksWithChildren = [];

            for (const subtask of subtasks) {
                const subtaskWithChildren = await getSubtasksRecursive(subtask);
                subtasksWithChildren.push(subtaskWithChildren);
            }

            return {
                ...task,
                subtasks: subtasksWithChildren
            };
        };

        return await getSubtasksRecursive(rootTask);
    }

    /**
     * Move task to different parent (or make it root task)
     * @param {string} taskId - Task to move
     * @param {string|null} newParentId - New parent ID (null for root task)
     * @returns {Promise<Task|null>} Updated task
     */
    async moveTask(taskId, newParentId = null) {
        const task = await this.findById(taskId);
        if (!task) {
            throw new Error('Task not found');
        }

        // Prevent circular dependencies
        if (newParentId && await this.wouldCreateCircularDependency(taskId, newParentId)) {
            throw new Error('Moving task would create circular dependency');
        }

        // Update old parent's subtask list
        if (task.parentId) {
            const oldParent = await this.findById(task.parentId);
            if (oldParent) {
                oldParent.removeSubtask(taskId);
                await this.update(oldParent.id, oldParent);
            }
        }

        // Update new parent's subtask list
        if (newParentId) {
            const newParent = await this.findById(newParentId);
            if (!newParent) {
                throw new Error('New parent task not found');
            }
            newParent.addSubtask(taskId);
            await this.update(newParent.id, newParent);
        }

        // Update task's parent
        return await this.update(taskId, { parentId: newParentId });
    }

    /**
     * Check if moving a task would create circular dependency
     * @param {string} taskId - Task to move
     * @param {string} newParentId - Potential new parent
     * @returns {Promise<boolean>} True if would create circular dependency
     */
    async wouldCreateCircularDependency(taskId, newParentId) {
        // Check if newParentId is a descendant of taskId
        const checkDescendant = async (parentId, targetId) => {
            if (parentId === targetId) {
                return true;
            }

            const subtasks = await this.findSubtasks(parentId);
            for (const subtask of subtasks) {
                if (await checkDescendant(subtask.id, targetId)) {
                    return true;
                }
            }
            return false;
        };

        return await checkDescendant(taskId, newParentId);
    }

    /**
     * Get user workload statistics
     * @param {string} userId - User ID
     * @returns {Promise<Object>} User workload statistics
     */
    async getUserWorkload(userId) {
        const userTasks = await this.findByAssignedUser(userId);
        
        const workload = {
            totalTasks: userTasks.length,
            tasksByStatus: {
                assigned: 0,
                in_progress: 0,
                pending: 0,
                completed: 0,
                cancelled: 0
            },
            tasksByPriority: {
                low: 0,
                medium: 0,
                high: 0,
                critical: 0
            },
            overdueTasks: 0,
            upcomingDeadlines: [],
            estimatedHours: 0,
            actualHours: 0
        };

        userTasks.forEach(task => {
            // Count by status
            if (workload.tasksByStatus.hasOwnProperty(task.status)) {
                workload.tasksByStatus[task.status]++;
            }

            // Count by priority
            if (workload.tasksByPriority.hasOwnProperty(task.priority)) {
                workload.tasksByPriority[task.priority]++;
            }

            // Count overdue tasks
            if (task.isOverdue()) {
                workload.overdueTasks++;
            }

            // Collect upcoming deadlines (next 7 days)
            const daysUntilDeadline = Math.ceil((task.deadline - new Date()) / (1000 * 60 * 60 * 24));
            if (daysUntilDeadline >= 0 && daysUntilDeadline <= 7 && 
                task.status !== TaskStatus.COMPLETED && 
                task.status !== TaskStatus.CANCELLED) {
                workload.upcomingDeadlines.push({
                    taskId: task.id,
                    title: task.title,
                    deadline: task.deadline,
                    daysUntilDeadline
                });
            }

            // Sum hours
            workload.estimatedHours += task.estimatedHours || 0;
            workload.actualHours += task.actualHours || 0;
        });

        // Sort upcoming deadlines by deadline
        workload.upcomingDeadlines.sort((a, b) => a.deadline - b.deadline);

        return workload;
    }

    /**
     * Search tasks by title or description
     * @param {string} searchTerm - Search term
     * @returns {Promise<Array>} Array of matching tasks
     */
    async searchTasks(searchTerm) {
        const term = searchTerm.toLowerCase();
        return await this.findBy(task => 
            task.title.toLowerCase().includes(term) ||
            task.description.toLowerCase().includes(term)
        );
    }

    /**
     * Get task statistics
     * @returns {Promise<Object>} Task statistics
     */
    async getTaskStats() {
        const allTasks = await this.findAll();
        
        const stats = {
            total: allTasks.length,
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
            overdue: 0,
            rootTasks: 0,
            subtasks: 0
        };

        allTasks.forEach(task => {
            if (stats.byStatus.hasOwnProperty(task.status)) {
                stats.byStatus[task.status]++;
            }

            if (stats.byPriority.hasOwnProperty(task.priority)) {
                stats.byPriority[task.priority]++;
            }

            if (task.isOverdue()) {
                stats.overdue++;
            }

            if (task.isSubtask()) {
                stats.subtasks++;
            } else {
                stats.rootTasks++;
            }
        });

        return stats;
    }

    /**
     * Bulk update task status
     * @param {Array} taskIds - Array of task IDs
     * @param {string} newStatus - New status to set
     * @returns {Promise<Array>} Array of update results
     */
    async bulkUpdateStatus(taskIds, newStatus) {
        if (!Object.values(TaskStatus).includes(newStatus)) {
            throw new Error(`Invalid status: ${newStatus}`);
        }

        const operations = taskIds.map(id => ({
            type: 'update',
            id,
            data: { status: newStatus }
        }));

        return await this.batch(operations);
    }

    /**
     * Delete task and all its subtasks
     * @param {string} taskId - Task ID to delete
     * @returns {Promise<boolean>} True if deleted successfully
     */
    async deleteTaskHierarchy(taskId) {
        const task = await this.findById(taskId);
        if (!task) {
            return false;
        }

        // Delete all subtasks recursively
        const subtasks = await this.findSubtasks(taskId);
        for (const subtask of subtasks) {
            await this.deleteTaskHierarchy(subtask.id);
        }

        // Remove from parent's subtask list
        if (task.parentId) {
            const parent = await this.findById(task.parentId);
            if (parent) {
                parent.removeSubtask(taskId);
                await this.update(parent.id, parent);
            }
        }

        // Delete the task itself
        return await this.delete(taskId);
    }
}

module.exports = TaskRepository;
