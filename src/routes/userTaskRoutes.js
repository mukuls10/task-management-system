const express = require('express');
const { 
    createValidationMiddleware, 
    createAuthMiddleware, 
    createOwnershipMiddleware 
} = require('../middleware/authMiddleware');
const { querySchemas, paramSchemas } = require('../validation/schemas');

/**
 * Create user-task relationship routes
 * @param {TaskController} taskController - Task controller instance
 * @param {StoryController} storyController - Story controller instance
 * @param {AuthService} authService - Auth service instance
 * @returns {express.Router} Express router
 */
function createUserTaskRoutes(taskController, storyController, authService) {
    const router = express.Router();
    
    // Middleware
    const authMiddleware = createAuthMiddleware(authService);

    // All routes require authentication
    router.use(authMiddleware);

    // User tasks routes
    router.get('/:userId/tasks', 
        createValidationMiddleware(paramSchemas.userId, 'params'),
        createValidationMiddleware(querySchemas.taskFilters, 'query'),
        createOwnershipMiddleware('userId'),
        taskController.getUserTasks
    );

    router.get('/:userId/workload', 
        createValidationMiddleware(paramSchemas.userId, 'params'),
        createOwnershipMiddleware('userId'),
        taskController.getUserWorkload
    );

    // User stories routes
    router.get('/:userId/stories', 
        createValidationMiddleware(paramSchemas.userId, 'params'),
        createOwnershipMiddleware('userId'),
        storyController.getStoriesForUser
    );

    return router;
}

module.exports = createUserTaskRoutes;
