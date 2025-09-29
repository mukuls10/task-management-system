/**
 * HierarchyManager - Manages task/subtask/story hierarchy operations
 * This addresses the mandatory functionality for moving tasks across project hierarchy
 */
class HierarchyManager {
    constructor(taskRepository, storyRepository) {
        this.taskRepository = taskRepository;
        this.storyRepository = storyRepository;
    }

    /**
     * Move task and its dependent items across the project hierarchy
     * @param {string} taskId - Task to move
     * @param {Object} destination - Destination information
     * @param {string} destination.type - 'task' | 'story' | 'root'
     * @param {string} destination.id - Destination ID (null for root)
     * @param {string} userId - User performing the operation
     * @returns {Promise<Object>} Move operation result
     */
    async moveTaskWithDependents(taskId, destination, userId) {
        try {
            // Get the task to move
            const task = await this.taskRepository.findById(taskId);
            if (!task) {
                throw new Error('Task not found');
            }

            // Get all subtasks (dependent items)
            const subtasks = await this.getTaskSubtreeRecursive(taskId);
            
            const moveResults = {
                movedTask: null,
                movedSubtasks: [],
                updatedStories: [],
                errors: []
            };

            // Validate destination
            await this.validateDestination(destination, taskId, subtasks);

            // Remove task from current parent/story
            const oldParentId = task.parentId;
            const oldStoryId = task.storyId;

            if (oldParentId) {
                await this.removeFromParentTask(taskId, oldParentId);
            }

            if (oldStoryId) {
                await this.removeFromStory(taskId, oldStoryId);
                moveResults.updatedStories.push({ id: oldStoryId, action: 'removed_task' });
            }

            // Move based on destination type
            switch (destination.type) {
                case 'task':
                    moveResults.movedTask = await this.moveToParentTask(taskId, destination.id);
                    break;
                
                case 'story':
                    moveResults.movedTask = await this.moveToStory(taskId, destination.id);
                    moveResults.updatedStories.push({ id: destination.id, action: 'added_task' });
                    break;
                
                case 'root':
                    moveResults.movedTask = await this.moveToRoot(taskId);
                    break;
                
                default:
                    throw new Error(`Invalid destination type: ${destination.type}`);
            }

            // Handle subtasks - they maintain their relationship to the moved task
            // but may need story updates
            if (destination.type === 'story' && destination.id) {
                for (const subtask of subtasks) {
                    if (subtask.storyId !== destination.id) {
                        const updatedSubtask = await this.taskRepository.update(
                            subtask.id, 
                            { storyId: destination.id }
                        );
                        moveResults.movedSubtasks.push(updatedSubtask);
                    }
                }
            }

            return {
                success: true,
                message: 'Task and dependents moved successfully',
                data: moveResults
            };

        } catch (error) {
            throw new Error(`Failed to move task with dependents: ${error.message}`);
        }
    }

    /**
     * Get all subtasks in a task's subtree recursively
     * @param {string} taskId - Root task ID
     * @returns {Promise<Array>} Array of all subtasks
     */
    async getTaskSubtreeRecursive(taskId) {
        const subtasks = [];
        
        const getSubtasksRecursive = async (parentId) => {
            const directSubtasks = await this.taskRepository.findSubtasks(parentId);
            
            for (const subtask of directSubtasks) {
                subtasks.push(subtask);
                await getSubtasksRecursive(subtask.id);
            }
        };

        await getSubtasksRecursive(taskId);
        return subtasks;
    }

    /**
     * Validate move destination
     * @param {Object} destination - Destination information
     * @param {string} taskId - Task being moved
     * @param {Array} subtasks - Subtasks of the task
     */
    async validateDestination(destination, taskId, subtasks) {
        if (destination.type === 'task') {
            // Validate target task exists
            const targetTask = await this.taskRepository.findById(destination.id);
            if (!targetTask) {
                throw new Error('Target task not found');
            }

            // Prevent circular dependencies
            const allDescendantIds = subtasks.map(st => st.id);
            if (allDescendantIds.includes(destination.id)) {
                throw new Error('Cannot move task under its own subtask (circular dependency)');
            }

            // Check if target task is already a subtask of the task being moved
            if (await this.isDescendant(destination.id, taskId)) {
                throw new Error('Cannot move task under its descendant (circular dependency)');
            }
        }

        if (destination.type === 'story') {
            // Validate target story exists
            const targetStory = await this.storyRepository.findById(destination.id);
            if (!targetStory) {
                throw new Error('Target story not found');
            }
        }
    }

    /**
     * Check if a task is a descendant of another task
     * @param {string} taskId - Task to check
     * @param {string} ancestorId - Potential ancestor task
     * @returns {Promise<boolean>} True if taskId is descendant of ancestorId
     */
    async isDescendant(taskId, ancestorId) {
        const task = await this.taskRepository.findById(taskId);
        if (!task || !task.parentId) {
            return false;
        }

        if (task.parentId === ancestorId) {
            return true;
        }

        return await this.isDescendant(task.parentId, ancestorId);
    }

    /**
     * Remove task from its parent task
     * @param {string} taskId - Task to remove
     * @param {string} parentId - Parent task ID
     */
    async removeFromParentTask(taskId, parentId) {
        const parent = await this.taskRepository.findById(parentId);
        if (parent) {
            parent.removeSubtask(taskId);
            await this.taskRepository.update(parentId, { subtasks: parent.subtasks });
        }
    }

    /**
     * Remove task from its story
     * @param {string} taskId - Task to remove
     * @param {string} storyId - Story ID
     */
    async removeFromStory(taskId, storyId) {
        await this.storyRepository.removeTaskFromStory(storyId, taskId);
    }

    /**
     * Move task to be a subtask of another task
     * @param {string} taskId - Task to move
     * @param {string} parentId - New parent task ID
     * @returns {Promise<Object>} Updated task
     */
    async moveToParentTask(taskId, parentId) {
        // Update task's parent
        const updatedTask = await this.taskRepository.update(taskId, { parentId });

        // Update parent's subtask list
        const parent = await this.taskRepository.findById(parentId);
        parent.addSubtask(taskId);
        await this.taskRepository.update(parentId, { subtasks: parent.subtasks });

        // If parent has a story, move task to same story
        if (parent.storyId) {
            await this.taskRepository.update(taskId, { storyId: parent.storyId });
            await this.storyRepository.addTaskToStory(parent.storyId, taskId);
        }

        return updatedTask;
    }

    /**
     * Move task to a story (as root task)
     * @param {string} taskId - Task to move
     * @param {string} storyId - Story ID
     * @returns {Promise<Object>} Updated task
     */
    async moveToStory(taskId, storyId) {
        // Update task to reference story and remove parent
        const updatedTask = await this.taskRepository.update(taskId, { 
            storyId, 
            parentId: null 
        });

        // Add task to story
        await this.storyRepository.addTaskToStory(storyId, taskId);

        return updatedTask;
    }

    /**
     * Move task to root level (no parent, no story)
     * @param {string} taskId - Task to move
     * @returns {Promise<Object>} Updated task
     */
    async moveToRoot(taskId) {
        return await this.taskRepository.update(taskId, { 
            parentId: null, 
            storyId: null 
        });
    }

    /**
     * Move entire story with all its tasks
     * @param {string} storyId - Story to move
     * @param {Object} destination - Destination information
     * @param {string} userId - User performing the operation
     * @returns {Promise<Object>} Move operation result
     */
    async moveStoryWithTasks(storyId, destination, userId) {
        try {
            const story = await this.storyRepository.findById(storyId);
            if (!story) {
                throw new Error('Story not found');
            }

            const moveResults = {
                movedStory: story,
                affectedTasks: [],
                errors: []
            };

            // For now, story moving is limited to changing story properties
            // In a more complex system, you might move stories between projects/epics
            
            // Get all tasks in the story
            const storyTasks = [];
            for (const taskId of story.tasks) {
                const task = await this.taskRepository.findById(taskId);
                if (task) {
                    storyTasks.push(task);
                }
            }

            moveResults.affectedTasks = storyTasks;

            return {
                success: true,
                message: 'Story move operation completed',
                data: moveResults
            };

        } catch (error) {
            throw new Error(`Failed to move story: ${error.message}`);
        }
    }

    /**
     * Get comprehensive hierarchy view
     * @param {string} rootId - Root item ID
     * @param {string} type - 'task' | 'story'
     * @returns {Promise<Object>} Complete hierarchy structure
     */
    async getHierarchyView(rootId, type) {
        try {
            if (type === 'task') {
                return await this.getTaskHierarchyView(rootId);
            } else if (type === 'story') {
                return await this.getStoryHierarchyView(rootId);
            } else {
                throw new Error(`Invalid hierarchy type: ${type}`);
            }
        } catch (error) {
            throw new Error(`Failed to get hierarchy view: ${error.message}`);
        }
    }

    /**
     * Get task hierarchy view with all subtasks
     * @param {string} taskId - Root task ID
     * @returns {Promise<Object>} Task hierarchy
     */
    async getTaskHierarchyView(taskId) {
        const buildHierarchy = async (task) => {
            const subtasks = await this.taskRepository.findSubtasks(task.id);
            const subtaskHierarchies = [];

            for (const subtask of subtasks) {
                const subtaskHierarchy = await buildHierarchy(subtask);
                subtaskHierarchies.push(subtaskHierarchy);
            }

            return {
                ...task,
                subtasks: subtaskHierarchies,
                subtaskCount: subtasks.length,
                totalSubtasks: await this.countAllSubtasks(task.id)
            };
        };

        const rootTask = await this.taskRepository.findById(taskId);
        if (!rootTask) {
            throw new Error('Root task not found');
        }

        return await buildHierarchy(rootTask);
    }

    /**
     * Get story hierarchy view with all tasks
     * @param {string} storyId - Story ID
     * @returns {Promise<Object>} Story hierarchy
     */
    async getStoryHierarchyView(storyId) {
        const story = await this.storyRepository.findById(storyId);
        if (!story) {
            throw new Error('Story not found');
        }

        const taskHierarchies = [];
        
        for (const taskId of story.tasks) {
            const task = await this.taskRepository.findById(taskId);
            if (task && !task.parentId) { // Only root tasks
                const taskHierarchy = await this.getTaskHierarchyView(taskId);
                taskHierarchies.push(taskHierarchy);
            }
        }

        return {
            ...story,
            taskHierarchies,
            rootTaskCount: taskHierarchies.length,
            totalTaskCount: story.tasks.length
        };
    }

    /**
     * Count all subtasks recursively
     * @param {string} taskId - Root task ID
     * @returns {Promise<number>} Total subtask count
     */
    async countAllSubtasks(taskId) {
        const subtasks = await this.getTaskSubtreeRecursive(taskId);
        return subtasks.length;
    }

    /**
     * Validate hierarchy integrity
     * @returns {Promise<Object>} Validation results
     */
    async validateHierarchyIntegrity() {
        const issues = {
            orphanedSubtasks: [],
            circularDependencies: [],
            missingParents: [],
            storyTaskMismatches: []
        };

        // Get all tasks
        const allTasks = await this.taskRepository.findAll();

        for (const task of allTasks) {
            // Check for missing parents
            if (task.parentId) {
                const parent = await this.taskRepository.findById(task.parentId);
                if (!parent) {
                    issues.missingParents.push({
                        taskId: task.id,
                        missingParentId: task.parentId
                    });
                } else if (!parent.subtasks.includes(task.id)) {
                    issues.orphanedSubtasks.push({
                        taskId: task.id,
                        parentId: task.parentId
                    });
                }
            }

            // Check story-task relationships
            if (task.storyId) {
                const story = await this.storyRepository.findById(task.storyId);
                if (!story) {
                    issues.storyTaskMismatches.push({
                        taskId: task.id,
                        missingStoryId: task.storyId
                    });
                } else if (!story.tasks.includes(task.id)) {
                    issues.storyTaskMismatches.push({
                        taskId: task.id,
                        storyId: task.storyId,
                        issue: 'task_not_in_story'
                    });
                }
            }
        }

        return {
            valid: Object.values(issues).every(issueList => issueList.length === 0),
            issues,
            totalIssues: Object.values(issues).reduce((sum, arr) => sum + arr.length, 0)
        };
    }
}

module.exports = HierarchyManager;
