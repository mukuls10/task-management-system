const express = require('express');
const { 
    createValidationMiddleware, 
    createAuthMiddleware 
} = require('../middleware/authMiddleware');
const { paramSchemas } = require('../validation/schemas');

/**
 * Create task-story relationship routes
 * @param {StoryController} storyController - Story controller instance
 * @param {AuthService} authService - Auth service instance
 * @returns {express.Router} Express router
 */
function createTaskStoryRoutes(storyController, authService) {
    const router = express.Router();
    
    // Middleware
    const authMiddleware = createAuthMiddleware(authService);

    // All routes require authentication
    router.use(authMiddleware);

    // Get stories containing a specific task
    router.get('/:taskId/stories', 
        createValidationMiddleware(paramSchemas.taskId, 'params'),
        storyController.getStoriesContainingTask
    );

    return router;
}

module.exports = createTaskStoryRoutes;
