const express = require('express');
const { 
    createValidationMiddleware, 
    createAuthMiddleware, 
    createAdminMiddleware 
} = require('../middleware/authMiddleware');
const { storySchemas, querySchemas, paramSchemas } = require('../validation/schemas');

/**
 * Create story routes
 * @param {StoryController} storyController - Story controller instance
 * @param {AuthService} authService - Auth service instance
 * @param {UserRepository} userRepository - User repository instance
 * @returns {express.Router} Express router
 */
function createStoryRoutes(storyController, authService, userRepository) {
    const router = express.Router();
    
    // Middleware
    const authMiddleware = createAuthMiddleware(authService);
    const adminMiddleware = createAdminMiddleware(userRepository);

    // All story routes require authentication
    router.use(authMiddleware);

    // Story search and filtering routes
    router.get('/search', 
        createValidationMiddleware(querySchemas.search, 'query'),
        storyController.searchStories
    );

    router.get('/overdue', storyController.getOverdueStories);

    router.get('/active', storyController.getActiveStories);

    router.get('/by-status/:status', 
        storyController.getStoriesByStatus
    );

    router.get('/by-priority/:priority', 
        storyController.getStoriesByPriority
    );

    router.get('/by-date', 
        createValidationMiddleware(querySchemas.dateRange, 'query'),
        storyController.getStoriesByDateRange
    );

    // Admin-only routes
    router.get('/stats', 
        adminMiddleware,
        storyController.getStoryStats
    );

    // Bulk operations (Admin only)
    router.put('/bulk-status', 
        adminMiddleware,
        storyController.bulkUpdateStoryStatus
    );

    // Task-story relationship operations
    router.put('/move-task/:taskId', 
        createValidationMiddleware(paramSchemas.taskId, 'params'),
        createValidationMiddleware(storySchemas.moveTask, 'body'),
        storyController.moveTaskBetweenStories
    );

    // Story CRUD operations
    router.get('/', 
        createValidationMiddleware(querySchemas.pagination, 'query'),
        storyController.getAllStories
    );

    router.post('/', 
        createValidationMiddleware(storySchemas.create, 'body'),
        storyController.createStory
    );

    router.get('/:storyId', 
        createValidationMiddleware(paramSchemas.storyId, 'params'),
        storyController.getStoryById
    );

    router.put('/:storyId', 
        createValidationMiddleware(paramSchemas.storyId, 'params'),
        createValidationMiddleware(storySchemas.update, 'body'),
        storyController.updateStory
    );

    router.delete('/:storyId', 
        createValidationMiddleware(paramSchemas.storyId, 'params'),
        storyController.deleteStory
    );

    // Story status management
    router.put('/:storyId/status', 
        createValidationMiddleware(paramSchemas.storyId, 'params'),
        createValidationMiddleware(storySchemas.updateStatus, 'body'),
        storyController.updateStoryStatus
    );

    // Story-task relationship management
    router.post('/:storyId/tasks', 
        createValidationMiddleware(paramSchemas.storyId, 'params'),
        createValidationMiddleware(storySchemas.addTask, 'body'),
        storyController.addTaskToStory
    );

    router.delete('/:storyId/tasks/:taskId', 
        createValidationMiddleware(paramSchemas.storyId, 'params'),
        createValidationMiddleware(paramSchemas.taskId, 'params'),
        storyController.removeTaskFromStory
    );

    return router;
}

module.exports = createStoryRoutes;
