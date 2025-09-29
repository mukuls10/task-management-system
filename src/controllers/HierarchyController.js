const { asyncErrorHandler } = require('../middleware/errorMiddleware');
const HierarchyManager = require('../utils/HierarchyManager');

/**
 * HierarchyController - Handles hierarchy management HTTP requests
 */
class HierarchyController {
    constructor(taskRepository, storyRepository, userRepository) {
        this.taskRepository = taskRepository;
        this.storyRepository = storyRepository;
        this.userRepository = userRepository;
        this.hierarchyManager = new HierarchyManager(taskRepository, storyRepository);
    }

    /**
     * Move task with dependents across hierarchy
     * POST /api/hierarchy/move-task/:taskId
     */
    moveTaskWithDependents = asyncErrorHandler(async (req, res) => {
        const { taskId } = req.params;
        const { destination } = req.body;

        // Validate destination format
        if (!destination || !destination.type) {
            return res.status(400).json({
                success: false,
                message: 'Destination is required',
                error: {
                    code: 'INVALID_DESTINATION',
                    details: 'Destination must include type (task, story, or root) and optional id'
                }
            });
        }

        // Validate destination type
        if (!['task', 'story', 'root'].includes(destination.type)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid destination type',
                error: {
                    code: 'INVALID_DESTINATION_TYPE',
                    details: 'Destination type must be task, story, or root'
                }
            });
        }

        // Validate task exists and user has access
        const task = await this.taskRepository.findById(taskId);
        if (!task) {
            return res.status(404).json({
                success: false,
                message: 'Task not found',
                error: {
                    code: 'TASK_NOT_FOUND',
                    details: 'Task with specified ID does not exist'
                }
            });
        }

        // Check user access (simplified - in real system, use proper service)
        if (task.assignedUserId !== req.user.id && !req.user.isAdmin) {
            return res.status(403).json({
                success: false,
                message: 'Access denied',
                error: {
                    code: 'ACCESS_DENIED',
                    details: 'You do not have permission to move this task'
                }
            });
        }

        const result = await this.hierarchyManager.moveTaskWithDependents(
            taskId,
            destination,
            req.user.id
        );

        res.status(200).json(result);
    });

    /**
     * Get complete hierarchy view
     * GET /api/hierarchy/:type/:id
     */
    getHierarchyView = asyncErrorHandler(async (req, res) => {
        const { type, id } = req.params;

        if (!['task', 'story'].includes(type)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid hierarchy type',
                error: {
                    code: 'INVALID_TYPE',
                    details: 'Type must be task or story'
                }
            });
        }

        // Validate entity exists and user has access
        let entity;
        if (type === 'task') {
            entity = await this.taskRepository.findById(id);
        } else {
            entity = await this.storyRepository.findById(id);
        }

        if (!entity) {
            return res.status(404).json({
                success: false,
                message: `${type.charAt(0).toUpperCase() + type.slice(1)} not found`,
                error: {
                    code: 'ENTITY_NOT_FOUND',
                    details: `${type} with specified ID does not exist`
                }
            });
        }

        // Check user access
        const hasAccess = type === 'task' ? 
            (entity.assignedUserId === req.user.id || req.user.isAdmin) :
            (await this.hasStoryAccess(entity, req.user.id));

        if (!hasAccess) {
            return res.status(403).json({
                success: false,
                message: 'Access denied',
                error: {
                    code: 'ACCESS_DENIED',
                    details: `You do not have permission to view this ${type}`
                }
            });
        }

        const hierarchy = await this.hierarchyManager.getHierarchyView(id, type);

        res.status(200).json({
            success: true,
            message: `${type.charAt(0).toUpperCase() + type.slice(1)} hierarchy retrieved successfully`,
            data: hierarchy
        });
    });

    /**
     * Validate hierarchy integrity
     * GET /api/hierarchy/validate
     */
    validateHierarchyIntegrity = asyncErrorHandler(async (req, res) => {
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

        const validation = await this.hierarchyManager.validateHierarchyIntegrity();

        res.status(200).json({
            success: true,
            message: 'Hierarchy integrity validation completed',
            data: validation
        });
    });

    /**
     * Get task subtree (all descendants)
     * GET /api/hierarchy/task/:taskId/subtree
     */
    getTaskSubtree = asyncErrorHandler(async (req, res) => {
        const { taskId } = req.params;

        // Validate task exists and user has access
        const task = await this.taskRepository.findById(taskId);
        if (!task) {
            return res.status(404).json({
                success: false,
                message: 'Task not found',
                error: {
                    code: 'TASK_NOT_FOUND',
                    details: 'Task with specified ID does not exist'
                }
            });
        }

        // Check user access
        if (task.assignedUserId !== req.user.id && !req.user.isAdmin) {
            return res.status(403).json({
                success: false,
                message: 'Access denied',
                error: {
                    code: 'ACCESS_DENIED',
                    details: 'You do not have permission to view this task'
                }
            });
        }

        const subtree = await this.hierarchyManager.getTaskSubtreeRecursive(taskId);

        res.status(200).json({
            success: true,
            message: 'Task subtree retrieved successfully',
            data: {
                rootTask: task,
                subtasks: subtree,
                totalSubtasks: subtree.length
            }
        });
    });

    /**
     * Move entire story with all tasks
     * POST /api/hierarchy/move-story/:storyId
     */
    moveStoryWithTasks = asyncErrorHandler(async (req, res) => {
        const { storyId } = req.params;
        const { destination } = req.body;

        // Validate story exists and user has access
        const story = await this.storyRepository.findById(storyId);
        if (!story) {
            return res.status(404).json({
                success: false,
                message: 'Story not found',
                error: {
                    code: 'STORY_NOT_FOUND',
                    details: 'Story with specified ID does not exist'
                }
            });
        }

        // Check user access
        if (!await this.hasStoryAccess(story, req.user.id)) {
            return res.status(403).json({
                success: false,
                message: 'Access denied',
                error: {
                    code: 'ACCESS_DENIED',
                    details: 'You do not have permission to move this story'
                }
            });
        }

        const result = await this.hierarchyManager.moveStoryWithTasks(
            storyId,
            destination,
            req.user.id
        );

        res.status(200).json(result);
    });

    /**
     * Check if user has access to story
     * @param {Object} story - Story object
     * @param {string} userId - User ID
     * @returns {Promise<boolean>} True if user has access
     */
    async hasStoryAccess(story, userId) {
        // User can access if they are assigned to any task in the story or are admin
        const user = await this.userRepository.findById(userId);
        if (user && user.isAdmin) {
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
}

module.exports = HierarchyController;
