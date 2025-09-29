const { v4: uuidv4 } = require('uuid');

/**
 * Task Status Enumeration
 */
const TaskStatus = {
    ASSIGNED: 'assigned',
    IN_PROGRESS: 'in_progress',
    PENDING: 'pending',
    COMPLETED: 'completed',
    CANCELLED: 'cancelled'
};

/**
 * Task Priority Enumeration
 */
const TaskPriority = {
    LOW: 'low',
    MEDIUM: 'medium',
    HIGH: 'high',
    CRITICAL: 'critical'
};

/**
 * Base Task class - Represents a task in the system
 */
class Task {
    constructor(title, description, deadline, assignedUserId, id = null) {
        this.id = id || uuidv4();
        this.title = title;
        this.description = description;
        this.deadline = new Date(deadline);
        this.assignedUserId = assignedUserId;
        this.status = TaskStatus.ASSIGNED;
        this.priority = TaskPriority.MEDIUM;
        this.createdAt = new Date();
        this.updatedAt = new Date();
        this.parentId = null; // For subtasks - ID of parent task
        this.storyId = null; // ID of story this task belongs to
        this.subtasks = []; // Array of subtask IDs
        this.estimatedHours = 0;
        this.actualHours = 0;
        this.tags = [];
    }

    /**
     * Create a new task
     * @param {string} title 
     * @param {string} description 
     * @param {Date|string} deadline 
     * @param {string} assignedUserId 
     * @returns {Task}
     */
    static create(title, description, deadline, assignedUserId) {
        return new Task(title, description, deadline, assignedUserId);
    }

    /**
     * Update task properties
     * @param {Object} updates - Properties to update
     */
    update(updates) {
        const allowedUpdates = [
            'title', 'description', 'deadline', 'assignedUserId', 
            'status', 'priority', 'estimatedHours', 'actualHours', 'tags'
        ];

        Object.keys(updates).forEach(key => {
            if (allowedUpdates.includes(key)) {
                if (key === 'deadline') {
                    this[key] = new Date(updates[key]);
                } else {
                    this[key] = updates[key];
                }
            }
        });

        this.updatedAt = new Date();
    }

    /**
     * Change task status
     * @param {string} newStatus 
     */
    changeStatus(newStatus) {
        if (!Object.values(TaskStatus).includes(newStatus)) {
            throw new Error(`Invalid status: ${newStatus}`);
        }
        
        this.status = newStatus;
        this.updatedAt = new Date();
    }

    /**
     * Set task priority
     * @param {string} priority 
     */
    setPriority(priority) {
        if (!Object.values(TaskPriority).includes(priority)) {
            throw new Error(`Invalid priority: ${priority}`);
        }
        
        this.priority = priority;
        this.updatedAt = new Date();
    }

    /**
     * Add a subtask ID to this task
     * @param {string} subtaskId 
     */
    addSubtask(subtaskId) {
        if (!this.subtasks.includes(subtaskId)) {
            this.subtasks.push(subtaskId);
            this.updatedAt = new Date();
        }
    }

    /**
     * Remove a subtask ID from this task
     * @param {string} subtaskId 
     */
    removeSubtask(subtaskId) {
        const index = this.subtasks.indexOf(subtaskId);
        if (index > -1) {
            this.subtasks.splice(index, 1);
            this.updatedAt = new Date();
        }
    }

    /**
     * Set parent task (for subtasks)
     * @param {string} parentId 
     */
    setParent(parentId) {
        this.parentId = parentId;
        this.updatedAt = new Date();
    }

    /**
     * Set story ID
     * @param {string} storyId 
     */
    setStory(storyId) {
        this.storyId = storyId;
        this.updatedAt = new Date();
    }

    /**
     * Check if task is overdue
     * @returns {boolean}
     */
    isOverdue() {
        return new Date() > this.deadline && this.status !== TaskStatus.COMPLETED;
    }

    /**
     * Check if task is a subtask
     * @returns {boolean}
     */
    isSubtask() {
        return this.parentId !== null;
    }

    /**
     * Get task completion percentage based on subtasks
     * @param {Array} allSubtasks - Array of all subtask objects
     * @returns {number} Completion percentage (0-100)
     */
    getCompletionPercentage(allSubtasks = []) {
        if (this.subtasks.length === 0) {
            return this.status === TaskStatus.COMPLETED ? 100 : 0;
        }

        const completedSubtasks = allSubtasks.filter(subtask => 
            this.subtasks.includes(subtask.id) && 
            subtask.status === TaskStatus.COMPLETED
        ).length;

        return Math.round((completedSubtasks / this.subtasks.length) * 100);
    }

    /**
     * Validate task data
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

        if (!this.deadline || isNaN(this.deadline.getTime())) {
            errors.push('Valid deadline is required');
        }

        if (!this.assignedUserId) {
            errors.push('Assigned user ID is required');
        }

        if (this.deadline && this.deadline < new Date()) {
            errors.push('Deadline cannot be in the past');
        }

        return errors;
    }

    /**
     * Convert task to JSON
     * @returns {Object}
     */
    toJSON() {
        return {
            id: this.id,
            title: this.title,
            description: this.description,
            deadline: this.deadline,
            assignedUserId: this.assignedUserId,
            status: this.status,
            priority: this.priority,
            createdAt: this.createdAt,
            updatedAt: this.updatedAt,
            parentId: this.parentId,
            storyId: this.storyId,
            subtasks: this.subtasks,
            estimatedHours: this.estimatedHours,
            actualHours: this.actualHours,
            tags: this.tags,
            isOverdue: this.isOverdue(),
            isSubtask: this.isSubtask()
        };
    }
}

module.exports = {
    Task,
    TaskStatus,
    TaskPriority
};
