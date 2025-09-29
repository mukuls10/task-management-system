const { asyncErrorHandler } = require('../middleware/errorMiddleware');

/**
 * AuthController - Handles authentication-related HTTP requests
 */
class AuthController {
    constructor(userService, authService) {
        this.userService = userService;
        this.authService = authService;
    }

    /**
     * User registration
     * POST /api/auth/register
     */
    register = asyncErrorHandler(async (req, res) => {
        const result = await this.userService.registerUser(req.body);
        
        res.status(201).json(result);
    });

    /**
     * User login
     * POST /api/auth/login
     */
    login = asyncErrorHandler(async (req, res) => {
        const { email, password } = req.body;
        const result = await this.authService.authenticate(email, password);
        
        res.status(200).json(result);
    });

    /**
     * Refresh access token
     * POST /api/auth/refresh
     */
    refreshToken = asyncErrorHandler(async (req, res) => {
        const { refreshToken } = req.body;
        const result = await this.authService.refreshToken(refreshToken);
        
        res.status(200).json(result);
    });

    /**
     * Logout user
     * POST /api/auth/logout
     */
    logout = asyncErrorHandler(async (req, res) => {
        const token = this.authService.extractTokenFromHeader(req.headers.authorization);
        const result = await this.authService.logout(token);
        
        res.status(200).json(result);
    });

    /**
     * Get current user profile
     * GET /api/auth/me
     */
    getCurrentUser = asyncErrorHandler(async (req, res) => {
        const result = await this.userService.getUserById(req.user.id, req.user.id);
        
        res.status(200).json(result);
    });

    /**
     * Validate current session
     * GET /api/auth/validate
     */
    validateSession = asyncErrorHandler(async (req, res) => {
        const token = this.authService.extractTokenFromHeader(req.headers.authorization);
        const result = await this.authService.validateSession(token);
        
        res.status(200).json(result);
    });

    /**
     * Change password
     * PUT /api/auth/password
     */
    changePassword = asyncErrorHandler(async (req, res) => {
        const { currentPassword, newPassword } = req.body;
        const result = await this.userService.changePassword(
            req.user.id,
            currentPassword,
            newPassword,
            req.user.id
        );
        
        res.status(200).json(result);
    });

    /**
     * Update user profile
     * PUT /api/auth/profile
     */
    updateProfile = asyncErrorHandler(async (req, res) => {
        const result = await this.userService.updateUser(
            req.user.id,
            req.body,
            req.user.id
        );
        
        res.status(200).json(result);
    });

    /**
     * Deactivate account
     * DELETE /api/auth/account
     */
    deactivateAccount = asyncErrorHandler(async (req, res) => {
        const result = await this.userService.deactivateUser(req.user.id, req.user.id);
        
        res.status(200).json(result);
    });
}

module.exports = AuthController;
