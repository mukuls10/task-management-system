const BaseService = require('./BaseService');
const { Story, StoryStatus } = require('../models/Story');

/**
 * StoryService - Handles business logic for story operations
 */
class StoryService extends BaseService {
    constructor(storyRepository, taskRepository, userRepository) {
        super();
        this.storyRepository = storyRepository;
        this.taskRepository = taskRepository;
        this.userRepository = userRepository;
    }

    /**
     * Create a new story
     * @param {Object} storyData - Story creation data
     * @param {string} creatorId - ID of user creating the story
     * @returns {Promise<Object>} Created story
     */
    async createStory(storyData, creatorId) {
        return this.executeWithErrorHandling(async () => {
            // Validate required fields
            this.validateRequiredFields(storyData, ['title', 'description']);

            // Validate tasks if provided
            if (storyData.tasks && storyData.tasks.length > 0) {
                this.validateIds(storyData.tasks, 'tasks');
                
                // Validate all tasks exist and user has access
                for (const taskId of storyData.tasks) {
                    const task = await this.taskRepository.findById(taskId);
                    this.validateEntityExists(task, `Task ${taskId}`);
                    
                    // Check if task is already assigned to another story
                    if (task.storyId && task.storyId !== '') {
                        throw new Error(`Task ${taskId} is already assigned to another story`);
                    }
                }
            }

            // Create story
            const story = Story.create(
                storyData.title.trim(),
                storyData.description.trim(),
                storyData.tasks || []
            );

            // Set optional properties
            if (storyData.priority) {
                story.priority = storyData.priority;
            }

            if (storyData.estimatedStoryPoints && storyData.estimatedStoryPoints > 0) {
                story.estimatedStoryPoints = storyData.estimatedStoryPoints;
            }

            if (storyData.startDate) {
                story.startDate = this.validateDate(storyData.startDate, 'startDate');
            }

            if (storyData.endDate) {
                story.endDate = this.validateDate(storyData.endDate, 'endDate');
                
                // Validate date range
                if (story.startDate && story.endDate < story.startDate) {
                    throw new Error('End date cannot be before start date');
                }
            }

            // Save story
            const createdStory = await this.storyRepository.create(story);

            // Update tasks to reference this story
            if (createdStory.tasks.length > 0) {
                for (const taskId of createdStory.tasks) {
                    await this.taskRepository.update(taskId, { storyId: createdStory.id });
                }
            }

            return this.createResponse(
                createdStory,
                'Story created successfully'
            );
        }, 'createStory', { creatorId });
    }

    /**
     * Get story by ID with task details
     * @param {string} storyId - Story ID
     * @param {string} requesterId - ID of user making the request
     * @returns {Promise<Object>} Story with task details
     */
    async getStoryById(storyId, requesterId) {
        return this.executeWithErrorHandling(async () => {
            const story = await this.storyRepository.findById(storyId);
            this.validateEntityExists(story, 'Story');

            // Check if user has access to this story
            if (!await this.hasStoryAccess(story, requesterId)) {
                throw new Error('Access denied');
            }

            // Get story with detailed task information
            const storyWithTasks = await this.storyRepository.getStoryWithTasks(
                storyId,
                (taskId) => this.taskRepository.findById(taskId)
            );

            return this.createResponse(
                storyWithTasks,
                'Story retrieved successfully'
            );
        }, 'getStoryById', { storyId, requesterId });
    }

    /**
     * Update story
     * @param {string} storyId - Story ID
     * @param {Object} updates - Updates to apply
     * @param {string} requesterId - ID of user making the request
     * @returns {Promise<Object>} Updated story
     */
    async updateStory(storyId, updates, requesterId) {
        return this.executeWithErrorHandling(async () => {
            const story = await this.storyRepository.findById(storyId);
            this.validateEntityExists(story, 'Story');

            // Check if user has access to modify this story
            if (!await this.hasStoryModifyAccess(story, requesterId)) {
                throw new Error('Access denied');
            }

            // Sanitize and validate updates
            const sanitizedUpdates = this.sanitizeStoryUpdates(updates);

            // Validate dates if being updated
            if (sanitizedUpdates.startDate) {
                sanitizedUpdates.startDate = this.validateDate(sanitizedUpdates.startDate, 'startDate');
            }

            if (sanitizedUpdates.endDate) {
                sanitizedUpdates.endDate = this.validateDate(sanitizedUpdates.endDate, 'endDate');
            }

            // Validate date range
            const startDate = sanitizedUpdates.startDate || story.startDate;
            const endDate = sanitizedUpdates.endDate || story.endDate;
            
            if (startDate && endDate && endDate < startDate) {
                throw new Error('End date cannot be before start date');
            }

            // Validate status transition
            if (sanitizedUpdates.status) {
                this.validateStatusTransition(story.status, sanitizedUpdates.status);
            }

            const updatedStory = await this.storyRepository.update(storyId, sanitizedUpdates);

            return this.createResponse(
                updatedStory,
                'Story updated successfully'
            );
        }, 'updateStory', { storyId, requesterId });
    }

    /**
     * Delete story
     * @param {string} storyId - Story ID
     * @param {string} requesterId - ID of user making the request
     * @param {string} taskHandling - 'delete' | 'unassign' - how to handle tasks
     * @returns {Promise<Object>} Success response
     */
    async deleteStory(storyId, requesterId, taskHandling = 'unassign') {
        return this.executeWithErrorHandling(async () => {
            const story = await this.storyRepository.findById(storyId);
            this.validateEntityExists(story, 'Story');

            // Check if user has access to delete this story
            if (!await this.hasStoryModifyAccess(story, requesterId)) {
                throw new Error('Access denied');
            }

            if (!['delete', 'unassign'].includes(taskHandling)) {
                throw new Error('Invalid taskHandling option. Must be "delete" or "unassign"');
            }

            // Delete story with task handling
            const success = await this.storyRepository.deleteStoryWithTasks(
                storyId,
                taskHandling,
                (taskId) => this.taskRepository.delete(taskId),
                (taskId, updates) => this.taskRepository.update(taskId, updates)
            );

            return this.createResponse(
                { 
                    deleted: success,
                    taskHandling,
                    taskCount: story.tasks.length
                },
                `Story deleted successfully with ${taskHandling} task handling`
            );
        }, 'deleteStory', { storyId, requesterId, taskHandling });
    }

    /**
     * Add task to story
     * @param {string} storyId - Story ID
     * @param {string} taskId - Task ID to add
     * @param {string} requesterId - ID of user making the request
     * @returns {Promise<Object>} Updated story
     */
    async addTaskToStory(storyId, taskId, requesterId) {
        return this.executeWithErrorHandling(async () => {
            const story = await this.storyRepository.findById(storyId);
            this.validateEntityExists(story, 'Story');

            const task = await this.taskRepository.findById(taskId);
            this.validateEntityExists(task, 'Task');

            // Check access to both story and task
            if (!await this.hasStoryModifyAccess(story, requesterId)) {
                throw new Error('Access denied to story');
            }

            if (!await this.hasTaskAccess(task, requesterId)) {
                throw new Error('Access denied to task');
            }

            // Check if task is already assigned to another story
            if (task.storyId && task.storyId !== storyId) {
                throw new Error('Task is already assigned to another story');
            }

            // Add task to story
            const updatedStory = await this.storyRepository.addTaskToStory(storyId, taskId);

            // Update task to reference this story
            await this.taskRepository.update(taskId, { storyId });

            return this.createResponse(
                updatedStory,
                'Task added to story successfully'
            );
        }, 'addTaskToStory', { storyId, taskId, requesterId });
    }

    /**
     * Remove task from story
     * @param {string} storyId - Story ID
     * @param {string} taskId - Task ID to remove
     * @param {string} requesterId - ID of user making the request
     * @returns {Promise<Object>} Updated story
     */
    async removeTaskFromStory(storyId, taskId, requesterId) {
        return this.executeWithErrorHandling(async () => {
            const story = await this.storyRepository.findById(storyId);
            this.validateEntityExists(story, 'Story');

            // Check access to story
            if (!await this.hasStoryModifyAccess(story, requesterId)) {
                throw new Error('Access denied');
            }

            // Remove task from story
            const updatedStory = await this.storyRepository.removeTaskFromStory(storyId, taskId);

            // Remove story reference from task
            await this.taskRepository.update(taskId, { storyId: null });

            return this.createResponse(
                updatedStory,
                'Task removed from story successfully'
            );
        }, 'removeTaskFromStory', { storyId, taskId, requesterId });
    }

    /**
     * Move task between stories
     * @param {string} taskId - Task ID to move
     * @param {string} fromStoryId - Source story ID
     * @param {string} toStoryId - Destination story ID
     * @param {string} requesterId - ID of user making the request
     * @returns {Promise<Object>} Move operation result
     */
    async moveTaskBetweenStories(taskId, fromStoryId, toStoryId, requesterId) {
        return this.executeWithErrorHandling(async () => {
            const task = await this.taskRepository.findById(taskId);
            this.validateEntityExists(task, 'Task');

            const fromStory = await this.storyRepository.findById(fromStoryId);
            this.validateEntityExists(fromStory, 'Source story');

            const toStory = await this.storyRepository.findById(toStoryId);
            this.validateEntityExists(toStory, 'Destination story');

            // Check access to task and both stories
            if (!await this.hasTaskAccess(task, requesterId)) {
                throw new Error('Access denied to task');
            }

            if (!await this.hasStoryModifyAccess(fromStory, requesterId)) {
                throw new Error('Access denied to source story');
            }

            if (!await this.hasStoryModifyAccess(toStory, requesterId)) {
                throw new Error('Access denied to destination story');
            }

            // Verify task is in source story
            if (task.storyId !== fromStoryId) {
                throw new Error('Task is not in the source story');
            }

            // Move task between stories
            const result = await this.storyRepository.moveTaskBetweenStories(taskId, fromStoryId, toStoryId);

            // Update task's story reference
            await this.taskRepository.update(taskId, { storyId: toStoryId });

            return this.createResponse(
                result,
                'Task moved between stories successfully'
            );
        }, 'moveTaskBetweenStories', { taskId, fromStoryId, toStoryId, requesterId });
    }

    /**
     * Get all stories with pagination
     * @param {number} page - Page number
     * @param {number} limit - Items per page
     * @param {string} requesterId - ID of user making the request
     * @param {Object} filters - Optional filters
     * @returns {Promise<Object>} Paginated stories
     */
    async getAllStories(page, limit, requesterId, filters = {}) {
        return this.executeWithErrorHandling(async () => {
            const { page: validPage, limit: validLimit } = this.validatePagination(page, limit);

            // Get all stories
            let allStories = await this.storyRepository.findAll();

            // Filter stories based on user access
            const accessibleStories = [];
            for (const story of allStories) {
                if (await this.hasStoryAccess(story, requesterId)) {
                    accessibleStories.push(story);
                }
            }

            // Apply filters
            let filteredStories = accessibleStories;

            if (filters.status) {
                filteredStories = filteredStories.filter(story => story.status === filters.status);
            }

            if (filters.priority) {
                filteredStories = filteredStories.filter(story => story.priority === filters.priority);
            }

            // Manual pagination
            const total = filteredStories.length;
            const totalPages = Math.ceil(total / validLimit);
            const offset = (validPage - 1) * validLimit;
            const paginatedStories = filteredStories.slice(offset, offset + validLimit);

            return this.createResponse(
                {
                    stories: paginatedStories,
                    pagination: {
                        page: validPage,
                        limit: validLimit,
                        total,
                        totalPages,
                        hasNext: validPage < totalPages,
                        hasPrev: validPage > 1
                    }
                },
                'Stories retrieved successfully'
            );
        }, 'getAllStories', { requesterId });
    }

    /**
     * Get stories for a specific user
     * @param {string} userId - User ID
     * @param {string} requesterId - ID of user making the request
     * @returns {Promise<Object>} User's stories
     */
    async getStoriesForUser(userId, requesterId) {
        return this.executeWithErrorHandling(async () => {
            // Validate user exists
            const user = await this.userRepository.findById(userId);
            this.validateEntityExists(user, 'User');

            // Check if requester has access
            const requester = await this.userRepository.findById(requesterId);
            if (userId !== requesterId && !this.isAdmin(requester)) {
                throw new Error('Access denied');
            }

            const stories = await this.storyRepository.getStoriesForUser(
                userId,
                (taskId) => this.taskRepository.findById(taskId)
            );

            return this.createResponse(
                stories,
                'User stories retrieved successfully'
            );
        }, 'getStoriesForUser', { userId, requesterId });
    }

    /**
     * Search stories
     * @param {string} searchTerm - Search term
     * @param {string} requesterId - ID of user making the request
     * @returns {Promise<Object>} Search results
     */
    async searchStories(searchTerm, requesterId) {
        return this.executeWithErrorHandling(async () => {
            if (!searchTerm || searchTerm.trim().length < 2) {
                throw new Error('Search term must be at least 2 characters');
            }

            let stories = await this.storyRepository.searchStories(searchTerm.trim());

            // Filter stories based on user access
            const accessibleStories = [];
            for (const story of stories) {
                if (await this.hasStoryAccess(story, requesterId)) {
                    accessibleStories.push(story);
                }
            }

            return this.createResponse(
                accessibleStories,
                'Story search completed successfully'
            );
        }, 'searchStories', { searchTerm, requesterId });
    }

    /**
     * Get story statistics
     * @param {string} requesterId - ID of user making the request
     * @returns {Promise<Object>} Story statistics
     */
    async getStoryStats(requesterId) {
        return this.executeWithErrorHandling(async () => {
            // Validate requester is admin
            const requester = await this.userRepository.findById(requesterId);
            if (!this.isAdmin(requester)) {
                throw new Error('Access denied - Admin privileges required');
            }

            const stats = await this.storyRepository.getStoryStats();

            return this.createResponse(
                stats,
                'Story statistics retrieved successfully'
            );
        }, 'getStoryStats', { requesterId });
    }

    /**
     * Update story status
     * @param {string} storyId - Story ID
     * @param {string} newStatus - New status
     * @param {string} requesterId - ID of user making the request
     * @returns {Promise<Object>} Updated story
     */
    async updateStoryStatus(storyId, newStatus, requesterId) {
        return this.executeWithErrorHandling(async () => {
            const story = await this.storyRepository.findById(storyId);
            this.validateEntityExists(story, 'Story');

            // Check if user has access to modify this story
            if (!await this.hasStoryModifyAccess(story, requesterId)) {
                throw new Error('Access denied');
            }

            // Validate status transition
            this.validateStatusTransition(story.status, newStatus);

            const updatedStory = await this.storyRepository.updateStoryStatus(storyId, newStatus);

            return this.createResponse(
                updatedStory,
                'Story status updated successfully'
            );
        }, 'updateStoryStatus', { storyId, newStatus, requesterId });
    }

    /**
     * Get overdue stories
     * @param {string} requesterId - ID of user making the request
     * @returns {Promise<Object>} Overdue stories
     */
    async getOverdueStories(requesterId) {
        return this.executeWithErrorHandling(async () => {
            const overdueStories = await this.storyRepository.getOverdueStories(
                (taskId) => this.taskRepository.findById(taskId)
            );

            // Filter based on user access
            const accessibleOverdueStories = [];
            for (const story of overdueStories) {
                if (await this.hasStoryAccess(story, requesterId)) {
                    accessibleOverdueStories.push(story);
                }
            }

            return this.createResponse(
                accessibleOverdueStories,
                'Overdue stories retrieved successfully'
            );
        }, 'getOverdueStories', { requesterId });
    }

    /**
     * Check if user has access to view a story
     * @param {Object} story - Story object
     * @param {string} userId - User ID
     * @returns {Promise<boolean>} True if user has access
     */
    async hasStoryAccess(story, userId) {
        // User can access if:
        // 1. They are assigned to any task in the story
        // 2. They are admin

        const user = await this.userRepository.findById(userId);
        if (this.isAdmin(user)) {
            return true;
        }

        // Check if user is assigned to any task in the story
        for (const taskId of story.tasks) {
            const task = await this.taskRepository.findById(taskId);
            if (task && task.assignedUserId === userId) {
                return true;
            }
        }

        return false;
    }

    /**
     * Check if user has access to modify a story
     * @param {Object} story - Story object
     * @param {string} userId - User ID
     * @returns {Promise<boolean>} True if user can modify
     */
    async hasStoryModifyAccess(story, userId) {
        // Same as view access for now, but could be more restrictive
        return await this.hasStoryAccess(story, userId);
    }

    /**
     * Check if user has access to a task
     * @param {Object} task - Task object
     * @param {string} userId - User ID
     * @returns {Promise<boolean>} True if user has access
     */
    async hasTaskAccess(task, userId) {
        if (task.assignedUserId === userId) {
            return true;
        }

        const user = await this.userRepository.findById(userId);
        return this.isAdmin(user);
    }

    /**
     * Sanitize story update data
     * @param {Object} updates - Raw updates
     * @returns {Object} Sanitized updates
     */
    sanitizeStoryUpdates(updates) {
        const allowedUpdates = [
            'title', 'description', 'status', 'startDate', 'endDate',
            'priority', 'estimatedStoryPoints', 'actualStoryPoints'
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
     * @param {string} currentStatus - Current story status
     * @param {string} newStatus - New story status
     * @throws {Error} If transition is invalid
     */
    validateStatusTransition(currentStatus, newStatus) {
        if (!Object.values(StoryStatus).includes(newStatus)) {
            throw new Error(`Invalid status: ${newStatus}`);
        }

        // Define valid transitions
        const validTransitions = {
            [StoryStatus.PLANNING]: [StoryStatus.IN_PROGRESS, StoryStatus.CANCELLED],
            [StoryStatus.IN_PROGRESS]: [StoryStatus.COMPLETED, StoryStatus.CANCELLED],
            [StoryStatus.COMPLETED]: [StoryStatus.IN_PROGRESS], // Can reopen completed stories
            [StoryStatus.CANCELLED]: [StoryStatus.PLANNING] // Can reactivate cancelled stories
        };

        if (!validTransitions[currentStatus]?.includes(newStatus)) {
            throw new Error(`Invalid status transition from ${currentStatus} to ${newStatus}`);
        }
    }
}

module.exports = StoryService;
