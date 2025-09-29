const BaseService = require('./BaseService');
const { Task, TaskStatus, TaskPriority } = require('../models/Task');

/**
 * TaskService - Handles business logic for task operations
 */
class TaskService extends BaseService {
    constructor(taskRepository, userRepository, storyRepository) {
        super();
        this.taskRepository = taskRepository;
        this.userRepository = userRepository;
        this.storyRepository = storyRepository;
    }

    /**
     * Create a new task
     * @param {Object} taskData - Task creation data
     * @param {string} creatorId - ID of user creating the task
     * @returns {Promise<Object>} Created task
     */
    async createTask(taskData, creatorId) {
        return this.executeWithErrorHandling(async () => {
            // Validate required fields
            this.validateRequiredFields(taskData, ['title', 'description', 'deadline', 'assignedUserId']);

            // Validate assigned user exists
            const assignedUser = await this.userRepository.findById(taskData.assignedUserId);
            this.validateEntityExists(assignedUser, 'Assigned user');

            if (!assignedUser.isActive) {
                throw new Error('Cannot assign task to inactive user');
            }

            // Validate deadline
            const deadline = this.validateDate(taskData.deadline, 'deadline');
            if (deadline < new Date()) {
                throw new Error('Deadline cannot be in the past');
            }

            // Create task
            const task = Task.create(
                taskData.title.trim(),
                taskData.description.trim(),
                deadline,
                taskData.assignedUserId
            );

            // Set optional properties
            if (taskData.priority && Object.values(TaskPriority).includes(taskData.priority)) {
                task.setPriority(taskData.priority);
            }

            if (taskData.estimatedHours && taskData.estimatedHours > 0) {
                task.estimatedHours = taskData.estimatedHours;
            }

            if (taskData.tags && Array.isArray(taskData.tags)) {
                task.tags = taskData.tags;
            }

            // Save task
            const createdTask = await this.taskRepository.create(task);

            return this.createResponse(
                createdTask,
                'Task created successfully'
            );
        }, 'createTask', { creatorId, assignedUserId: taskData?.assignedUserId });
    }

    /**
     * Create a subtask under a parent task
     * @param {string} parentTaskId - Parent task ID
     * @param {Object} subtaskData - Subtask creation data
     * @param {string} creatorId - ID of user creating the subtask
     * @returns {Promise<Object>} Created subtask
     */
    async createSubtask(parentTaskId, subtaskData, creatorId) {
        return this.executeWithErrorHandling(async () => {
            // Validate parent task exists
            const parentTask = await this.taskRepository.findById(parentTaskId);
            this.validateEntityExists(parentTask, 'Parent task');

            // Create subtask using createTask
            const subtaskResponse = await this.createTask(subtaskData, creatorId);
            const subtask = subtaskResponse.data;

            // Set parent relationship
            await this.taskRepository.update(subtask.id, { parentId: parentTaskId });

            // Update parent task's subtask list
            parentTask.addSubtask(subtask.id);
            await this.taskRepository.update(parentTaskId, { subtasks: parentTask.subtasks });

            // Get updated subtask
            const updatedSubtask = await this.taskRepository.findById(subtask.id);

            return this.createResponse(
                updatedSubtask,
                'Subtask created successfully'
            );
        }, 'createSubtask', { parentTaskId, creatorId });
    }

    /**
     * Get task by ID
     * @param {string} taskId - Task ID
     * @param {string} requesterId - ID of user making the request
     * @returns {Promise<Object>} Task data
     */
    async getTaskById(taskId, requesterId) {
        return this.executeWithErrorHandling(async () => {
            const task = await this.taskRepository.findById(taskId);
            this.validateEntityExists(task, 'Task');

            // Check if user has access to this task
            if (!await this.hasTaskAccess(task, requesterId)) {
                throw new Error('Access denied');
            }

            return this.createResponse(
                task,
                'Task retrieved successfully'
            );
        }, 'getTaskById', { taskId, requesterId });
    }

    /**
     * Get task hierarchy (task with all subtasks)
     * @param {string} taskId - Root task ID
     * @param {string} requesterId - ID of user making the request
     * @returns {Promise<Object>} Task hierarchy
     */
    async getTaskHierarchy(taskId, requesterId) {
        return this.executeWithErrorHandling(async () => {
            const task = await this.taskRepository.findById(taskId);
            this.validateEntityExists(task, 'Task');

            // Check if user has access to this task
            if (!await this.hasTaskAccess(task, requesterId)) {
                throw new Error('Access denied');
            }

            const hierarchy = await this.taskRepository.getTaskHierarchy(taskId);

            return this.createResponse(
                hierarchy,
                'Task hierarchy retrieved successfully'
            );
        }, 'getTaskHierarchy', { taskId, requesterId });
    }

    /**
     * Update task
     * @param {string} taskId - Task ID
     * @param {Object} updates - Updates to apply
     * @param {string} requesterId - ID of user making the request
     * @returns {Promise<Object>} Updated task
     */
    async updateTask(taskId, updates, requesterId) {
        return this.executeWithErrorHandling(async () => {
            const task = await this.taskRepository.findById(taskId);
            this.validateEntityExists(task, 'Task');

            // Check if user has access to modify this task
            if (!await this.hasTaskModifyAccess(task, requesterId)) {
                throw new Error('Access denied');
            }

            // Sanitize and validate updates
            const sanitizedUpdates = this.sanitizeTaskUpdates(updates);

            // Validate assigned user if being updated
            if (sanitizedUpdates.assignedUserId) {
                const assignedUser = await this.userRepository.findById(sanitizedUpdates.assignedUserId);
                this.validateEntityExists(assignedUser, 'Assigned user');
                
                if (!assignedUser.isActive) {
                    throw new Error('Cannot assign task to inactive user');
                }
            }

            // Validate deadline if being updated
            if (sanitizedUpdates.deadline) {
                const deadline = this.validateDate(sanitizedUpdates.deadline, 'deadline');
                if (deadline < new Date() && task.status !== TaskStatus.COMPLETED) {
                    throw new Error('Cannot set deadline in the past for incomplete task');
                }
                sanitizedUpdates.deadline = deadline;
            }

            // Validate status transition
            if (sanitizedUpdates.status) {
                this.validateStatusTransition(task.status, sanitizedUpdates.status);
            }

            const updatedTask = await this.taskRepository.update(taskId, sanitizedUpdates);

            return this.createResponse(
                updatedTask,
                'Task updated successfully'
            );
        }, 'updateTask', { taskId, requesterId });
    }

    /**
     * Delete task
     * @param {string} taskId - Task ID
     * @param {string} requesterId - ID of user making the request
     * @param {boolean} deleteSubtasks - Whether to delete subtasks as well
     * @returns {Promise<Object>} Success response
     */
    async deleteTask(taskId, requesterId, deleteSubtasks = false) {
        return this.executeWithErrorHandling(async () => {
            const task = await this.taskRepository.findById(taskId);
            this.validateEntityExists(task, 'Task');

            // Check if user has access to delete this task
            if (!await this.hasTaskModifyAccess(task, requesterId)) {
                throw new Error('Access denied');
            }

            // Check for subtasks
            const subtasks = await this.taskRepository.findSubtasks(taskId);
            if (subtasks.length > 0 && !deleteSubtasks) {
                throw new Error('Cannot delete task with subtasks. Set deleteSubtasks to true to delete all subtasks.');
            }

            let deletedCount = 0;

            if (deleteSubtasks) {
                // Delete task hierarchy
                const success = await this.taskRepository.deleteTaskHierarchy(taskId);
                deletedCount = success ? subtasks.length + 1 : 0;
            } else {
                // Delete single task
                const success = await this.taskRepository.delete(taskId);
                deletedCount = success ? 1 : 0;
            }

            // Remove from story if associated
            if (task.storyId) {
                await this.storyRepository.removeTaskFromStory(task.storyId, taskId);
            }

            return this.createResponse(
                { deletedCount },
                `Task${deleteSubtasks && subtasks.length > 0 ? ' and subtasks' : ''} deleted successfully`
            );
        }, 'deleteTask', { taskId, requesterId, deleteSubtasks });
    }

    /**
     * Move task to different parent or make it root task
     * @param {string} taskId - Task to move
     * @param {string|null} newParentId - New parent ID (null for root task)
     * @param {string} requesterId - ID of user making the request
     * @returns {Promise<Object>} Updated task
     */
    async moveTask(taskId, newParentId, requesterId) {
        return this.executeWithErrorHandling(async () => {
            const task = await this.taskRepository.findById(taskId);
            this.validateEntityExists(task, 'Task');

            // Check if user has access to modify this task
            if (!await this.hasTaskModifyAccess(task, requesterId)) {
                throw new Error('Access denied');
            }

            // Validate new parent if specified
            if (newParentId) {
                const newParent = await this.taskRepository.findById(newParentId);
                this.validateEntityExists(newParent, 'New parent task');

                // Check access to new parent
                if (!await this.hasTaskModifyAccess(newParent, requesterId)) {
                    throw new Error('Access denied to new parent task');
                }
            }

            const updatedTask = await this.taskRepository.moveTask(taskId, newParentId);

            return this.createResponse(
                updatedTask,
                'Task moved successfully'
            );
        }, 'moveTask', { taskId, newParentId, requesterId });
    }

    /**
     * Get tasks assigned to a user
     * @param {string} userId - User ID
     * @param {string} requesterId - ID of user making the request
     * @param {Object} filters - Optional filters (status, priority, etc.)
     * @returns {Promise<Object>} User's tasks
     */
    async getUserTasks(userId, requesterId, filters = {}) {
        return this.executeWithErrorHandling(async () => {
            // Validate user exists
            const user = await this.userRepository.findById(userId);
            this.validateEntityExists(user, 'User');

            // Check if requester has access to view these tasks
            const requester = await this.userRepository.findById(requesterId);
            if (userId !== requesterId && !this.isAdmin(requester)) {
                throw new Error('Access denied');
            }

            let tasks = await this.taskRepository.findByAssignedUser(userId);

            // Apply filters
            if (filters.status) {
                tasks = tasks.filter(task => task.status === filters.status);
            }

            if (filters.priority) {
                tasks = tasks.filter(task => task.priority === filters.priority);
            }

            if (filters.overdue === true) {
                tasks = tasks.filter(task => task.isOverdue());
            }

            if (filters.rootOnly === true) {
                tasks = tasks.filter(task => !task.isSubtask());
            }

            return this.createResponse(
                tasks,
                'User tasks retrieved successfully'
            );
        }, 'getUserTasks', { userId, requesterId });
    }

    /**
     * Get user workload statistics
     * @param {string} userId - User ID
     * @param {string} requesterId - ID of user making the request
     * @returns {Promise<Object>} User workload statistics
     */
    async getUserWorkload(userId, requesterId) {
        return this.executeWithErrorHandling(async () => {
            // Validate user exists
            const user = await this.userRepository.findById(userId);
            this.validateEntityExists(user, 'User');

            // Check if requester has access
            const requester = await this.userRepository.findById(requesterId);
            if (userId !== requesterId && !this.isAdmin(requester)) {
                throw new Error('Access denied');
            }

            const workload = await this.taskRepository.getUserWorkload(userId);

            return this.createResponse(
                workload,
                'User workload retrieved successfully'
            );
        }, 'getUserWorkload', { userId, requesterId });
    }

    /**
     * Search tasks
     * @param {string} searchTerm - Search term
     * @param {string} requesterId - ID of user making the request
     * @param {Object} filters - Additional filters
     * @returns {Promise<Object>} Search results
     */
    async searchTasks(searchTerm, requesterId, filters = {}) {
        return this.executeWithErrorHandling(async () => {
            if (!searchTerm || searchTerm.trim().length < 2) {
                throw new Error('Search term must be at least 2 characters');
            }

            let tasks = await this.taskRepository.searchTasks(searchTerm.trim());

            // Filter tasks based on user access
            const accessibleTasks = [];
            for (const task of tasks) {
                if (await this.hasTaskAccess(task, requesterId)) {
                    accessibleTasks.push(task);
                }
            }

            // Apply additional filters
            let filteredTasks = accessibleTasks;

            if (filters.status) {
                filteredTasks = filteredTasks.filter(task => task.status === filters.status);
            }

            if (filters.assignedUserId) {
                filteredTasks = filteredTasks.filter(task => task.assignedUserId === filters.assignedUserId);
            }

            return this.createResponse(
                filteredTasks,
                'Search completed successfully'
            );
        }, 'searchTasks', { searchTerm, requesterId });
    }

    /**
     * Get task statistics
     * @param {string} requesterId - ID of user making the request
     * @returns {Promise<Object>} Task statistics
     */
    async getTaskStats(requesterId) {
        return this.executeWithErrorHandling(async () => {
            // Validate requester is admin
            const requester = await this.userRepository.findById(requesterId);
            if (!this.isAdmin(requester)) {
                throw new Error('Access denied - Admin privileges required');
            }

            const stats = await this.taskRepository.getTaskStats();

            return this.createResponse(
                stats,
                'Task statistics retrieved successfully'
            );
        }, 'getTaskStats', { requesterId });
    }

    /**
     * Bulk update task status
     * @param {Array} taskIds - Array of task IDs
     * @param {string} newStatus - New status
     * @param {string} requesterId - ID of user making the request
     * @returns {Promise<Object>} Bulk update results
     */
    async bulkUpdateTaskStatus(taskIds, newStatus, requesterId) {
        return this.executeWithErrorHandling(async () => {
            this.validateIds(taskIds, 'taskIds');

            if (!Object.values(TaskStatus).includes(newStatus)) {
                throw new Error(`Invalid status: ${newStatus}`);
            }

            // Validate access to all tasks
            const accessibleTaskIds = [];
            for (const taskId of taskIds) {
                const task = await this.taskRepository.findById(taskId);
                if (task && await this.hasTaskModifyAccess(task, requesterId)) {
                    accessibleTaskIds.push(taskId);
                }
            }

            if (accessibleTaskIds.length === 0) {
                throw new Error('No accessible tasks found');
            }

            const results = await this.taskRepository.bulkUpdateStatus(accessibleTaskIds, newStatus);

            return this.createResponse(
                {
                    requested: taskIds.length,
                    processed: accessibleTaskIds.length,
                    results
                },
                'Bulk status update completed'
            );
        }, 'bulkUpdateTaskStatus', { taskIds: taskIds?.length, newStatus, requesterId });
    }

    /**
     * Check if user has access to view a task
     * @param {Object} task - Task object
     * @param {string} userId - User ID
     * @returns {Promise<boolean>} True if user has access
     */
    async hasTaskAccess(task, userId) {
        // User can access if:
        // 1. They are assigned to the task
        // 2. They are admin
        // 3. They created the task (if we track creator)
        
        if (task.assignedUserId === userId) {
            return true;
        }

        const user = await this.userRepository.findById(userId);
        if (this.isAdmin(user)) {
            return true;
        }

        return false;
    }

    /**
     * Check if user has access to modify a task
     * @param {Object} task - Task object
     * @param {string} userId - User ID
     * @returns {Promise<boolean>} True if user can modify
     */
    async hasTaskModifyAccess(task, userId) {
        // Same as view access for now, but could be more restrictive
        return await this.hasTaskAccess(task, userId);
    }

    /**
     * Sanitize task update data
     * @param {Object} updates - Raw updates
     * @returns {Object} Sanitized updates
     */
    sanitizeTaskUpdates(updates) {
        const allowedUpdates = [
            'title', 'description', 'deadline', 'assignedUserId',
            'status', 'priority', 'estimatedHours', 'actualHours', 'tags'
        ];

        const sanitized = {};

        Object.keys(updates).forEach(key => {
            if (allowedUpdates.includes(key) && updates[key] !== undefined) {
                sanitized[key] = updates[key];
            }
        });

        // Trim string fields
        if (sanitized.title) sanitized.title = sanitized.title.trim();
        if (sanitized.description) sanitized.description = sanitized.description.trim();

        return sanitized;
    }

    /**
     * Validate status transition
     * @param {string} currentStatus - Current task status
     * @param {string} newStatus - New task status
     * @throws {Error} If transition is invalid
     */
    validateStatusTransition(currentStatus, newStatus) {
        if (!Object.values(TaskStatus).includes(newStatus)) {
            throw new Error(`Invalid status: ${newStatus}`);
        }

        // Define valid transitions
        const validTransitions = {
            [TaskStatus.ASSIGNED]: [TaskStatus.IN_PROGRESS, TaskStatus.PENDING, TaskStatus.CANCELLED],
            [TaskStatus.IN_PROGRESS]: [TaskStatus.COMPLETED, TaskStatus.PENDING, TaskStatus.CANCELLED],
            [TaskStatus.PENDING]: [TaskStatus.ASSIGNED, TaskStatus.IN_PROGRESS, TaskStatus.CANCELLED],
            [TaskStatus.COMPLETED]: [TaskStatus.IN_PROGRESS], // Can reopen completed tasks
            [TaskStatus.CANCELLED]: [TaskStatus.ASSIGNED] // Can reactivate cancelled tasks
        };

        if (!validTransitions[currentStatus]?.includes(newStatus)) {
            throw new Error(`Invalid status transition from ${currentStatus} to ${newStatus}`);
        }
    }
}

module.exports = TaskService;
