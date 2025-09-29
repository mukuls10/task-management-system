const express = require('express');
const { 
    createValidationMiddleware, 
    createAuthMiddleware, 
    createAdminMiddleware,
    createOwnershipMiddleware 
} = require('../middleware/authMiddleware');
const { userSchemas, querySchemas, paramSchemas } = require('../validation/schemas');

/**
 * Create user routes
 * @param {UserController} userController - User controller instance
 * @param {AuthService} authService - Auth service instance
 * @param {UserRepository} userRepository - User repository instance
 * @returns {express.Router} Express router
 */
function createUserRoutes(userController, authService, userRepository) {
    const router = express.Router();
    
    // Middleware
    const authMiddleware = createAuthMiddleware(authService);
    const adminMiddleware = createAdminMiddleware(userRepository);

    // All user routes require authentication
    router.use(authMiddleware);

    // Search users (accessible to all authenticated users)
    router.get('/search', 
        createValidationMiddleware(querySchemas.search, 'query'),
        userController.searchUsers
    );

    // Admin-only routes
    router.get('/', 
        adminMiddleware,
        createValidationMiddleware(querySchemas.pagination, 'query'),
        userController.getAllUsers
    );

    router.get('/stats', 
        adminMiddleware,
        userController.getUserStats
    );

    router.get('/by-date', 
        adminMiddleware,
        createValidationMiddleware(querySchemas.dateRange, 'query'),
        userController.getUsersByDateRange
    );

    router.put('/bulk-update', 
        adminMiddleware,
        userController.bulkUpdateUsers
    );

    // User-specific routes with ownership or admin access
    router.get('/:userId', 
        createValidationMiddleware(paramSchemas.userId, 'params'),
        createOwnershipMiddleware('userId'),
        userController.getUserById
    );

    router.put('/:userId', 
        createValidationMiddleware(paramSchemas.userId, 'params'),
        createValidationMiddleware(userSchemas.updateProfile, 'body'),
        createOwnershipMiddleware('userId'),
        userController.updateUser
    );

    router.delete('/:userId', 
        createValidationMiddleware(paramSchemas.userId, 'params'),
        createOwnershipMiddleware('userId'),
        userController.deactivateUser
    );

    // Admin-only user management routes
    router.put('/:userId/password', 
        adminMiddleware,
        createValidationMiddleware(paramSchemas.userId, 'params'),
        createValidationMiddleware(userSchemas.changePassword, 'body'),
        userController.changeUserPassword
    );

    router.put('/:userId/activate', 
        adminMiddleware,
        createValidationMiddleware(paramSchemas.userId, 'params'),
        userController.activateUser
    );

    return router;
}

module.exports = createUserRoutes;
