const { v4: uuidv4 } = require('uuid');

/**
 * Story Status Enumeration
 */
const StoryStatus = {
    PLANNING: 'planning',
    IN_PROGRESS: 'in_progress',
    COMPLETED: 'completed',
    CANCELLED: 'cancelled'
};

/**
 * Story class - Represents a collection of related tasks
 */
class Story {
    constructor(title, description, tasks = [], id = null) {
        this.id = id || uuidv4();
        this.title = title;
        this.description = description;
        this.tasks = Array.isArray(tasks) ? tasks : []; // Array of task IDs
        this.status = StoryStatus.PLANNING;
        this.createdAt = new Date();
        this.updatedAt = new Date();
        this.startDate = null;
        this.endDate = null;
        this.priority = 'medium';
        this.assignedTeam = [];
        this.estimatedStoryPoints = 0;
        this.actualStoryPoints = 0;
    }

    /**
     * Create a new story
     * @param {string} title 
     * @param {string} description 
     * @param {Array} tasks - Array of task IDs
     * @returns {Story}
     */
    static create(title, description, tasks = []) {
        return new Story(title, description, tasks);
    }

    /**
     * Update story properties
     * @param {Object} updates - Properties to update
     */
    update(updates) {
        const allowedUpdates = [
            'title', 'description', 'status', 'startDate', 'endDate',
            'priority', 'assignedTeam', 'estimatedStoryPoints', 'actualStoryPoints'
        ];

        Object.keys(updates).forEach(key => {
            if (allowedUpdates.includes(key)) {
                if (['startDate', 'endDate'].includes(key) && updates[key]) {
                    this[key] = new Date(updates[key]);
                } else {
                    this[key] = updates[key];
                }
            }
        });

        this.updatedAt = new Date();
    }

    /**
     * Add a task to the story
     * @param {string} taskId 
     */
    addTask(taskId) {
        if (!this.tasks.includes(taskId)) {
            this.tasks.push(taskId);
            this.updatedAt = new Date();
        }
    }

    /**
     * Remove a task from the story
     * @param {string} taskId 
     */
    removeTask(taskId) {
        const index = this.tasks.indexOf(taskId);
        if (index > -1) {
            this.tasks.splice(index, 1);
            this.updatedAt = new Date();
        }
    }

    /**
     * Change story status
     * @param {string} newStatus 
     */
    changeStatus(newStatus) {
        if (!Object.values(StoryStatus).includes(newStatus)) {
            throw new Error(`Invalid status: ${newStatus}`);
        }
        
        this.status = newStatus;
        this.updatedAt = new Date();

        // Auto-set dates based on status
        if (newStatus === StoryStatus.IN_PROGRESS && !this.startDate) {
            this.startDate = new Date();
        } else if (newStatus === StoryStatus.COMPLETED && !this.endDate) {
            this.endDate = new Date();
        }
    }

    /**
     * Get story completion percentage based on tasks
     * @param {Array} allTasks - Array of all task objects
     * @returns {number} Completion percentage (0-100)
     */
    getCompletionPercentage(allTasks = []) {
        if (this.tasks.length === 0) {
            return this.status === StoryStatus.COMPLETED ? 100 : 0;
        }

        const storyTasks = allTasks.filter(task => this.tasks.includes(task.id));
        const completedTasks = storyTasks.filter(task => task.status === 'completed');

        return Math.round((completedTasks.length / storyTasks.length) * 100);
    }

    /**
     * Get all unique users assigned to tasks in this story
     * @param {Array} allTasks - Array of all task objects
     * @returns {Array} Array of unique user IDs
     */
    getAssignedUsers(allTasks = []) {
        const storyTasks = allTasks.filter(task => this.tasks.includes(task.id));
        const userIds = storyTasks.map(task => task.assignedUserId);
        return [...new Set(userIds)];
    }

    /**
     * Get story duration in days
     * @returns {number|null} Duration in days or null if dates not set
     */
    getDuration() {
        if (!this.startDate || !this.endDate) {
            return null;
        }
        
        const diffTime = Math.abs(this.endDate - this.startDate);
        return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    }

    /**
     * Check if story is overdue based on task deadlines
     * @param {Array} allTasks - Array of all task objects
     * @returns {boolean}
     */
    isOverdue(allTasks = []) {
        const storyTasks = allTasks.filter(task => this.tasks.includes(task.id));
        return storyTasks.some(task => task.isOverdue()) && 
               this.status !== StoryStatus.COMPLETED;
    }

    /**
     * Get task breakdown by status
     * @param {Array} allTasks - Array of all task objects
     * @returns {Object} Task count by status
     */
    getTaskBreakdown(allTasks = []) {
        const storyTasks = allTasks.filter(task => this.tasks.includes(task.id));
        const breakdown = {
            assigned: 0,
            in_progress: 0,
            pending: 0,
            completed: 0,
            cancelled: 0
        };

        storyTasks.forEach(task => {
            if (breakdown.hasOwnProperty(task.status)) {
                breakdown[task.status]++;
            }
        });

        return breakdown;
    }

    /**
     * Validate story data
     * @returns {Array} Array of validation errors
     */
    validate() {
        const errors = [];

        if (!this.title || this.title.trim().length === 0) {
            errors.push('Title is required');
        }

        if (!this.description || this.description.trim().length === 0) {
            errors.push('Description is required');
        }

        if (this.startDate && this.endDate && this.startDate > this.endDate) {
            errors.push('Start date cannot be after end date');
        }

        if (this.estimatedStoryPoints < 0) {
            errors.push('Estimated story points cannot be negative');
        }

        return errors;
    }

    /**
     * Convert story to JSON
     * @returns {Object}
     */
    toJSON() {
        return {
            id: this.id,
            title: this.title,
            description: this.description,
            tasks: this.tasks,
            status: this.status,
            createdAt: this.createdAt,
            updatedAt: this.updatedAt,
            startDate: this.startDate,
            endDate: this.endDate,
            priority: this.priority,
            assignedTeam: this.assignedTeam,
            estimatedStoryPoints: this.estimatedStoryPoints,
            actualStoryPoints: this.actualStoryPoints,
            duration: this.getDuration()
        };
    }
}

module.exports = {
    Story,
    StoryStatus
};
