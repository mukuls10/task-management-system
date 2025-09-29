const express = require('express');
const { createValidationMiddleware, createAuthMiddleware } = require('../middleware/authMiddleware');
const { userSchemas } = require('../validation/schemas');

/**
 * Create authentication routes
 * @param {AuthController} authController - Auth controller instance
 * @param {AuthService} authService - Auth service instance
 * @returns {express.Router} Express router
 */
function createAuthRoutes(authController, authService) {
    const router = express.Router();
    
    // Middleware
    const authMiddleware = createAuthMiddleware(authService);

    // Public routes (no authentication required)
    router.post('/register', 
        createValidationMiddleware(userSchemas.register, 'body'),
        authController.register
    );

    router.post('/login', 
        createValidationMiddleware(userSchemas.login, 'body'),
        authController.login
    );

    router.post('/refresh', 
        createValidationMiddleware(userSchemas.refreshToken, 'body'),
        authController.refreshToken
    );

    // Protected routes (authentication required)
    router.use(authMiddleware);

    router.get('/me', authController.getCurrentUser);
    
    router.get('/validate', authController.validateSession);
    
    router.post('/logout', authController.logout);

    router.put('/password', 
        createValidationMiddleware(userSchemas.changePassword, 'body'),
        authController.changePassword
    );

    router.put('/profile', 
        createValidationMiddleware(userSchemas.updateProfile, 'body'),
        authController.updateProfile
    );

    router.delete('/account', authController.deactivateAccount);

    return router;
}

module.exports = createAuthRoutes;
