const express = require('express');
const { 
    createValidationMiddleware, 
    createAuthMiddleware, 
    createAdminMiddleware 
} = require('../middleware/authMiddleware');
const { taskSchemas, querySchemas, paramSchemas } = require('../validation/schemas');

/**
 * Create task routes
 * @param {TaskController} taskController - Task controller instance
 * @param {AuthService} authService - Auth service instance
 * @param {UserRepository} userRepository - User repository instance
 * @returns {express.Router} Express router
 */
function createTaskRoutes(taskController, authService, userRepository) {
    const router = express.Router();
    
    // Middleware
    const authMiddleware = createAuthMiddleware(authService);
    const adminMiddleware = createAdminMiddleware(userRepository);

    // All task routes require authentication
    router.use(authMiddleware);

    // Task search and filtering routes
    router.get('/search', 
        createValidationMiddleware(querySchemas.search, 'query'),
        taskController.searchTasks
    );

    router.get('/overdue', taskController.getOverdueTasks);

    router.get('/due-soon', taskController.getTasksDueSoon);

    router.get('/root', taskController.getRootTasks);

    router.get('/by-status/:status', 
        taskController.getTasksByStatus
    );

    router.get('/by-priority/:priority', 
        taskController.getTasksByPriority
    );

    // Admin-only routes
    router.get('/stats', 
        adminMiddleware,
        taskController.getTaskStats
    );

    // Bulk operations
    router.put('/bulk-status', 
        createValidationMiddleware(taskSchemas.bulkUpdateStatus, 'body'),
        taskController.bulkUpdateTaskStatus
    );

    // Task CRUD operations
    router.post('/', 
        createValidationMiddleware(taskSchemas.create, 'body'),
        taskController.createTask
    );

    router.get('/:taskId', 
        createValidationMiddleware(paramSchemas.taskId, 'params'),
        taskController.getTaskById
    );

    router.get('/:taskId/hierarchy', 
        createValidationMiddleware(paramSchemas.taskId, 'params'),
        taskController.getTaskHierarchy
    );

    router.get('/:taskId/subtasks', 
        createValidationMiddleware(paramSchemas.taskId, 'params'),
        taskController.getSubtasks
    );

    router.put('/:taskId', 
        createValidationMiddleware(paramSchemas.taskId, 'params'),
        createValidationMiddleware(taskSchemas.update, 'body'),
        taskController.updateTask
    );

    router.delete('/:taskId', 
        createValidationMiddleware(paramSchemas.taskId, 'params'),
        taskController.deleteTask
    );

    // Task hierarchy operations
    router.put('/:taskId/move', 
        createValidationMiddleware(paramSchemas.taskId, 'params'),
        createValidationMiddleware(taskSchemas.move, 'body'),
        taskController.moveTask
    );

    router.post('/:taskId/subtasks', 
        createValidationMiddleware(paramSchemas.taskId, 'params'),
        createValidationMiddleware(taskSchemas.create, 'body'),
        taskController.createSubtask
    );

    return router;
}

module.exports = createTaskRoutes;