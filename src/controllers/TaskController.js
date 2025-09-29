const { asyncErrorHandler } = require('../middleware/errorMiddleware');

/**
 * TaskController - Handles task-related HTTP requests
 */
class TaskController {
    constructor(taskService) {
        this.taskService = taskService;
    }

    /**
     * Create a new task
     * POST /api/tasks
     */
    createTask = asyncErrorHandler(async (req, res) => {
        const result = await this.taskService.createTask(req.body, req.user.id);
        
        res.status(201).json(result);
    });

    /**
     * Create a subtask
     * POST /api/tasks/:taskId/subtasks
     */
    createSubtask = asyncErrorHandler(async (req, res) => {
        const { taskId } = req.params;
        const result = await this.taskService.createSubtask(taskId, req.body, req.user.id);
        
        res.status(201).json(result);
    });

    /**
     * Get task by ID
     * GET /api/tasks/:taskId
     */
    getTaskById = asyncErrorHandler(async (req, res) => {
        const { taskId } = req.params;
        const result = await this.taskService.getTaskById(taskId, req.user.id);
        
        res.status(200).json(result);
    });

    /**
     * Get task hierarchy
     * GET /api/tasks/:taskId/hierarchy
     */
    getTaskHierarchy = asyncErrorHandler(async (req, res) => {
        const { taskId } = req.params;
        const result = await this.taskService.getTaskHierarchy(taskId, req.user.id);
        
        res.status(200).json(result);
    });

    /**
     * Update task
     * PUT /api/tasks/:taskId
     */
    updateTask = asyncErrorHandler(async (req, res) => {
        const { taskId } = req.params;
        const result = await this.taskService.updateTask(taskId, req.body, req.user.id);
        
        res.status(200).json(result);
    });

    /**
     * Delete task
     * DELETE /api/tasks/:taskId
     */
    deleteTask = asyncErrorHandler(async (req, res) => {
        const { taskId } = req.params;
        const { deleteSubtasks } = req.query;
        const result = await this.taskService.deleteTask(
            taskId, 
            req.user.id, 
            deleteSubtasks === 'true'
        );
        
        res.status(200).json(result);
    });

    /**
     * Move task
     * PUT /api/tasks/:taskId/move
     */
    moveTask = asyncErrorHandler(async (req, res) => {
        const { taskId } = req.params;
        const { newParentId } = req.body;
        const result = await this.taskService.moveTask(taskId, newParentId, req.user.id);
        
        res.status(200).json(result);
    });

    /**
     * Get user tasks
     * GET /api/users/:userId/tasks
     */
    getUserTasks = asyncErrorHandler(async (req, res) => {
        const { userId } = req.params;
        const filters = {
            status: req.query.status,
            priority: req.query.priority,
            overdue: req.query.overdue === 'true',
            rootOnly: req.query.rootOnly === 'true'
        };
        
        const result = await this.taskService.getUserTasks(userId, req.user.id, filters);
        
        res.status(200).json(result);
    });

    /**
     * Get user workload
     * GET /api/users/:userId/workload
     */
    getUserWorkload = asyncErrorHandler(async (req, res) => {
        const { userId } = req.params;
        const result = await this.taskService.getUserWorkload(userId, req.user.id);
        
        res.status(200).json(result);
    });

    /**
     * Search tasks
     * GET /api/tasks/search
     */
    searchTasks = asyncErrorHandler(async (req, res) => {
        const { q, status, assignedUserId } = req.query;
        const filters = { status, assignedUserId };
        
        const result = await this.taskService.searchTasks(q, req.user.id, filters);
        
        res.status(200).json(result);
    });

    /**
     * Get task statistics (Admin only)
     * GET /api/tasks/stats
     */
    getTaskStats = asyncErrorHandler(async (req, res) => {
        const result = await this.taskService.getTaskStats(req.user.id);
        
        res.status(200).json(result);
    });

    /**
     * Bulk update task status
     * PUT /api/tasks/bulk-status
     */
    bulkUpdateTaskStatus = asyncErrorHandler(async (req, res) => {
        const { taskIds, status } = req.body;
        const result = await this.taskService.bulkUpdateTaskStatus(taskIds, status, req.user.id);
        
        res.status(200).json(result);
    });

    /**
     * Get overdue tasks
     * GET /api/tasks/overdue
     */
    getOverdueTasks = asyncErrorHandler(async (req, res) => {
        const taskRepository = req.app.locals.taskRepository;
        let overdueTasks = await taskRepository.findOverdueTasks();
        
        // Filter tasks based on user access
        const accessibleTasks = [];
        for (const task of overdueTasks) {
            if (await this.taskService.hasTaskAccess(task, req.user.id)) {
                accessibleTasks.push(task);
            }
        }
        
        res.status(200).json({
            success: true,
            message: 'Overdue tasks retrieved successfully',
            data: accessibleTasks
        });
    });

    /**
     * Get tasks due within specified days
     * GET /api/tasks/due-soon
     */
    getTasksDueSoon = asyncErrorHandler(async (req, res) => {
        const { days = 7 } = req.query;
        const taskRepository = req.app.locals.taskRepository;
        let tasksDue = await taskRepository.findTasksDueWithin(parseInt(days));
        
        // Filter tasks based on user access
        const accessibleTasks = [];
        for (const task of tasksDue) {
            if (await this.taskService.hasTaskAccess(task, req.user.id)) {
                accessibleTasks.push(task);
            }
        }
        
        res.status(200).json({
            success: true,
            message: `Tasks due within ${days} days retrieved successfully`,
            data: accessibleTasks
        });
    });

    /**
     * Get tasks by status
     * GET /api/tasks/by-status/:status
     */
    getTasksByStatus = asyncErrorHandler(async (req, res) => {
        const { status } = req.params;
        const taskRepository = req.app.locals.taskRepository;
        let tasks = await taskRepository.findByStatus(status);
        
        // Filter tasks based on user access
        const accessibleTasks = [];
        for (const task of tasks) {
            if (await this.taskService.hasTaskAccess(task, req.user.id)) {
                accessibleTasks.push(task);
            }
        }
        
        res.status(200).json({
            success: true,
            message: `Tasks with status '${status}' retrieved successfully`,
            data: accessibleTasks
        });
    });

    /**
     * Get tasks by priority
     * GET /api/tasks/by-priority/:priority
     */
    getTasksByPriority = asyncErrorHandler(async (req, res) => {
        const { priority } = req.params;
        const taskRepository = req.app.locals.taskRepository;
        let tasks = await taskRepository.findByPriority(priority);
        
        // Filter tasks based on user access
        const accessibleTasks = [];
        for (const task of tasks) {
            if (await this.taskService.hasTaskAccess(task, req.user.id)) {
                accessibleTasks.push(task);
            }
        }
        
        res.status(200).json({
            success: true,
            message: `Tasks with priority '${priority}' retrieved successfully`,
            data: accessibleTasks
        });
    });

    /**
     * Get root tasks (tasks that are not subtasks)
     * GET /api/tasks/root
     */
    getRootTasks = asyncErrorHandler(async (req, res) => {
        const taskRepository = req.app.locals.taskRepository;
        let rootTasks = await taskRepository.findRootTasks();
        
        // Filter tasks based on user access
        const accessibleTasks = [];
        for (const task of rootTasks) {
            if (await this.taskService.hasTaskAccess(task, req.user.id)) {
                accessibleTasks.push(task);
            }
        }
        
        res.status(200).json({
            success: true,
            message: 'Root tasks retrieved successfully',
            data: accessibleTasks
        });
    });

    /**
     * Get subtasks of a task
     * GET /api/tasks/:taskId/subtasks
     */
    getSubtasks = asyncErrorHandler(async (req, res) => {
        const { taskId } = req.params;
        const taskRepository = req.app.locals.taskRepository;
        
        // Check if parent task exists and user has access
        const parentTask = await taskRepository.findById(taskId);
        if (!parentTask) {
            return res.status(404).json({
                success: false,
                message: 'Parent task not found',
                error: {
                    code: 'TASK_NOT_FOUND',
                    details: 'Parent task with specified ID does not exist'
                }
            });
        }

        if (!await this.taskService.hasTaskAccess(parentTask, req.user.id)) {
            return res.status(403).json({
                success: false,
                message: 'Access denied',
                error: {
                    code: 'ACCESS_DENIED',
                    details: 'You do not have permission to access this task'
                }
            });
        }

        const subtasks = await taskRepository.findSubtasks(taskId);
        
        res.status(200).json({
            success: true,
            message: 'Subtasks retrieved successfully',
            data: subtasks
        });
    });
}

module.exports = TaskController;