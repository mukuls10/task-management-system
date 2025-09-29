const BaseRepository = require('./BaseRepository');
const { Story, StoryStatus } = require('../models/Story');

/**
 * StoryRepository - Handles data access operations for Story entities
 */
class StoryRepository extends BaseRepository {
    constructor() {
        super();
    }

    /**
     * Create a new story
     * @param {Story} story - Story instance to create
     * @returns {Promise<Story>} Created story
     */
    async create(story) {
        // Validate story before creation
        const errors = story.validate();
        if (errors.length > 0) {
            throw new Error(`Story validation failed: ${errors.join(', ')}`);
        }

        return await super.create(story);
    }

    /**
     * Find stories by status
     * @param {string} status - Story status
     * @returns {Promise<Array>} Array of stories with specified status
     */
    async findByStatus(status) {
        return await this.findBy(story => story.status === status);
    }

    /**
     * Find stories by priority
     * @param {string} priority - Story priority
     * @returns {Promise<Array>} Array of stories with specified priority
     */
    async findByPriority(priority) {
        return await this.findBy(story => story.priority === priority);
    }

    /**
     * Find stories containing a specific task
     * @param {string} taskId - Task ID
     * @returns {Promise<Array>} Array of stories containing the task
     */
    async findStoriesContainingTask(taskId) {
        return await this.findBy(story => story.tasks.includes(taskId));
    }

    /**
     * Find active stories (not completed or cancelled)
     * @returns {Promise<Array>} Array of active stories
     */
    async findActiveStories() {
        return await this.findBy(story => 
            story.status !== StoryStatus.COMPLETED && 
            story.status !== StoryStatus.CANCELLED
        );
    }

    /**
     * Find stories by date range
     * @param {Date} startDate - Start date
     * @param {Date} endDate - End date
     * @returns {Promise<Array>} Array of stories within date range
     */
    async findByDateRange(startDate, endDate) {
        return await this.findBy(story => {
            if (!story.startDate || !story.endDate) {
                return false;
            }
            return story.startDate >= startDate && story.endDate <= endDate;
        });
    }

    /**
     * Add task to story
     * @param {string} storyId - Story ID
     * @param {string} taskId - Task ID to add
     * @returns {Promise<Story|null>} Updated story
     */
    async addTaskToStory(storyId, taskId) {
        const story = await this.findById(storyId);
        if (!story) {
            throw new Error('Story not found');
        }

        if (!story.tasks.includes(taskId)) {
            story.tasks.push(taskId);
            return await this.update(storyId, { tasks: story.tasks });
        }

        return story;
    }

    /**
     * Remove task from story
     * @param {string} storyId - Story ID
     * @param {string} taskId - Task ID to remove
     * @returns {Promise<Story|null>} Updated story
     */
    async removeTaskFromStory(storyId, taskId) {
        const story = await this.findById(storyId);
        if (!story) {
            throw new Error('Story not found');
        }

        const taskIndex = story.tasks.indexOf(taskId);
        if (taskIndex > -1) {
            story.tasks.splice(taskIndex, 1);
            return await this.update(storyId, { tasks: story.tasks });
        }

        return story;
    }

    /**
     * Move task from one story to another
     * @param {string} taskId - Task ID to move
     * @param {string} fromStoryId - Source story ID
     * @param {string} toStoryId - Destination story ID
     * @returns {Promise<Object>} Object with updated stories
     */
    async moveTaskBetweenStories(taskId, fromStoryId, toStoryId) {
        const fromStory = await this.findById(fromStoryId);
        const toStory = await this.findById(toStoryId);

        if (!fromStory) {
            throw new Error('Source story not found');
        }
        if (!toStory) {
            throw new Error('Destination story not found');
        }

        // Remove from source story
        const taskIndex = fromStory.tasks.indexOf(taskId);
        if (taskIndex === -1) {
            throw new Error('Task not found in source story');
        }

        fromStory.tasks.splice(taskIndex, 1);
        const updatedFromStory = await this.update(fromStoryId, { tasks: fromStory.tasks });

        // Add to destination story
        if (!toStory.tasks.includes(taskId)) {
            toStory.tasks.push(taskId);
        }
        const updatedToStory = await this.update(toStoryId, { tasks: toStory.tasks });

        return {
            fromStory: updatedFromStory,
            toStory: updatedToStory
        };
    }

    /**
     * Get story with detailed task information
     * @param {string} storyId - Story ID
     * @param {Function} getTaskById - Function to get task by ID
     * @returns {Promise<Object|null>} Story with populated task details
     */
    async getStoryWithTasks(storyId, getTaskById) {
        const story = await this.findById(storyId);
        if (!story) {
            return null;
        }

        const tasks = [];
        for (const taskId of story.tasks) {
            const task = await getTaskById(taskId);
            if (task) {
                tasks.push(task);
            }
        }

        return {
            ...story,
            taskDetails: tasks,
            completionPercentage: story.getCompletionPercentage(tasks),
            assignedUsers: story.getAssignedUsers(tasks),
            taskBreakdown: story.getTaskBreakdown(tasks)
        };
    }

    /**
     * Search stories by title or description
     * @param {string} searchTerm - Search term
     * @returns {Promise<Array>} Array of matching stories
     */
    async searchStories(searchTerm) {
        const term = searchTerm.toLowerCase();
        return await this.findBy(story => 
            story.title.toLowerCase().includes(term) ||
            story.description.toLowerCase().includes(term)
        );
    }

    /**
     * Get story statistics
     * @returns {Promise<Object>} Story statistics
     */
    async getStoryStats() {
        const allStories = await this.findAll();
        
        const stats = {
            total: allStories.length,
            byStatus: {
                planning: 0,
                in_progress: 0,
                completed: 0,
                cancelled: 0
            },
            byPriority: {
                low: 0,
                medium: 0,
                high: 0,
                critical: 0
            },
            averageTasksPerStory: 0,
            totalTasks: 0,
            storiesWithDeadlines: 0
        };

        let totalTasks = 0;
        let storiesWithDeadlines = 0;

        allStories.forEach(story => {
            if (stats.byStatus.hasOwnProperty(story.status)) {
                stats.byStatus[story.status]++;
            }

            if (stats.byPriority.hasOwnProperty(story.priority)) {
                stats.byPriority[story.priority]++;
            }

            totalTasks += story.tasks.length;

            if (story.endDate) {
                storiesWithDeadlines++;
            }
        });

        stats.totalTasks = totalTasks;
        stats.averageTasksPerStory = allStories.length > 0 ? 
            Math.round(totalTasks / allStories.length * 100) / 100 : 0;
        stats.storiesWithDeadlines = storiesWithDeadlines;

        return stats;
    }

    /**
     * Get stories assigned to a team member
     * @param {string} userId - User ID
     * @param {Function} getTaskById - Function to get task by ID
     * @returns {Promise<Array>} Array of stories where user is assigned to tasks
     */
    async getStoriesForUser(userId, getTaskById) {
        const allStories = await this.findAll();
        const userStories = [];

        for (const story of allStories) {
            let hasUserTask = false;
            
            for (const taskId of story.tasks) {
                const task = await getTaskById(taskId);
                if (task && task.assignedUserId === userId) {
                    hasUserTask = true;
                    break;
                }
            }

            if (hasUserTask) {
                userStories.push(story);
            }
        }

        return userStories;
    }

    /**
     * Update story status and auto-set dates
     * @param {string} storyId - Story ID
     * @param {string} newStatus - New status
     * @returns {Promise<Story|null>} Updated story
     */
    async updateStoryStatus(storyId, newStatus) {
        if (!Object.values(StoryStatus).includes(newStatus)) {
            throw new Error(`Invalid status: ${newStatus}`);
        }

        const story = await this.findById(storyId);
        if (!story) {
            throw new Error('Story not found');
        }

        const updates = { status: newStatus };

        // Auto-set dates based on status
        if (newStatus === StoryStatus.IN_PROGRESS && !story.startDate) {
            updates.startDate = new Date();
        } else if (newStatus === StoryStatus.COMPLETED && !story.endDate) {
            updates.endDate = new Date();
        }

        return await this.update(storyId, updates);
    }

    /**
     * Bulk update story status
     * @param {Array} storyIds - Array of story IDs
     * @param {string} newStatus - New status to set
     * @returns {Promise<Array>} Array of update results
     */
    async bulkUpdateStatus(storyIds, newStatus) {
        if (!Object.values(StoryStatus).includes(newStatus)) {
            throw new Error(`Invalid status: ${newStatus}`);
        }

        const operations = storyIds.map(id => ({
            type: 'update',
            id,
            data: { status: newStatus }
        }));

        return await this.batch(operations);
    }

    /**
     * Get overdue stories
     * @param {Function} getTaskById - Function to get task by ID
     * @returns {Promise<Array>} Array of overdue stories
     */
    async getOverdueStories(getTaskById) {
        const allStories = await this.findActiveStories();
        const overdueStories = [];

        for (const story of allStories) {
            const tasks = [];
            for (const taskId of story.tasks) {
                const task = await getTaskById(taskId);
                if (task) {
                    tasks.push(task);
                }
            }

            if (story.isOverdue(tasks)) {
                overdueStories.push({
                    ...story,
                    taskDetails: tasks
                });
            }
        }

        return overdueStories;
    }

    /**
     * Delete story and optionally handle its tasks
     * @param {string} storyId - Story ID
     * @param {string} taskHandling - 'delete' | 'unassign' - how to handle tasks
     * @param {Function} deleteTask - Function to delete task
     * @param {Function} updateTask - Function to update task
     * @returns {Promise<boolean>} True if deleted successfully
     */
    async deleteStoryWithTasks(storyId, taskHandling = 'unassign', deleteTask = null, updateTask = null) {
        const story = await this.findById(storyId);
        if (!story) {
            return false;
        }

        // Handle tasks based on strategy
        if (taskHandling === 'delete' && deleteTask) {
            // Delete all tasks in the story
            for (const taskId of story.tasks) {
                await deleteTask(taskId);
            }
        } else if (taskHandling === 'unassign' && updateTask) {
            // Remove story reference from tasks
            for (const taskId of story.tasks) {
                await updateTask(taskId, { storyId: null });
            }
        }

        // Delete the story
        return await this.delete(storyId);
    }
}

module.exports = StoryRepository;
