const { asyncErrorHandler } = require('../middleware/errorMiddleware');

/**
 * UserController - Handles user-related HTTP requests
 */
class UserController {
    constructor(userService) {
        this.userService = userService;
    }

    /**
     * Get all users (Admin only)
     * GET /api/users
     */
    getAllUsers = asyncErrorHandler(async (req, res) => {
        const { page, limit } = req.query;
        const result = await this.userService.getAllUsers(page, limit, req.user.id);
        
        res.status(200).json(result);
    });

    /**
     * Get user by ID
     * GET /api/users/:userId
     */
    getUserById = asyncErrorHandler(async (req, res) => {
        const { userId } = req.params;
        const result = await this.userService.getUserById(userId, req.user.id);
        
        res.status(200).json(result);
    });

    /**
     * Update user
     * PUT /api/users/:userId
     */
    updateUser = asyncErrorHandler(async (req, res) => {
        const { userId } = req.params;
        const result = await this.userService.updateUser(userId, req.body, req.user.id);
        
        res.status(200).json(result);
    });

    /**
     * Deactivate user
     * DELETE /api/users/:userId
     */
    deactivateUser = asyncErrorHandler(async (req, res) => {
        const { userId } = req.params;
        const result = await this.userService.deactivateUser(userId, req.user.id);
        
        res.status(200).json(result);
    });

    /**
     * Search users
     * GET /api/users/search
     */
    searchUsers = asyncErrorHandler(async (req, res) => {
        const { q } = req.query;
        const result = await this.userService.searchUsers(q, req.user.id);
        
        res.status(200).json(result);
    });

    /**
     * Get user statistics (Admin only)
     * GET /api/users/stats
     */
    getUserStats = asyncErrorHandler(async (req, res) => {
        const result = await this.userService.getUserStats(req.user.id);
        
        res.status(200).json(result);
    });

    /**
     * Change user password (Admin only)
     * PUT /api/users/:userId/password
     */
    changeUserPassword = asyncErrorHandler(async (req, res) => {
        const { userId } = req.params;
        const { currentPassword, newPassword } = req.body;
        const result = await this.userService.changePassword(
            userId,
            currentPassword,
            newPassword,
            req.user.id
        );
        
        res.status(200).json(result);
    });

    /**
     * Activate user (Admin only)
     * PUT /api/users/:userId/activate
     */
    activateUser = asyncErrorHandler(async (req, res) => {
        const { userId } = req.params;
        
        // Use the repository directly for admin operations
        const userRepository = req.app.locals.userRepository;
        const updatedUser = await userRepository.activateUser(userId);
        
        if (!updatedUser) {
            return res.status(404).json({
                success: false,
                message: 'User not found',
                error: {
                    code: 'USER_NOT_FOUND',
                    details: 'User with specified ID does not exist'
                }
            });
        }

        res.status(200).json({
            success: true,
            message: 'User activated successfully',
            data: userRepository.toSafeUser(updatedUser)
        });
    });

    /**
     * Get users by date range (Admin only)
     * GET /api/users/by-date
     */
    getUsersByDateRange = asyncErrorHandler(async (req, res) => {
        const { startDate, endDate } = req.query;
        
        const userRepository = req.app.locals.userRepository;
        const users = await userRepository.findUsersByDateRange(
            new Date(startDate),
            new Date(endDate)
        );
        
        res.status(200).json({
            success: true,
            message: 'Users retrieved successfully',
            data: userRepository.toSafeUsers(users)
        });
    });

    /**
     * Bulk update users (Admin only)
     * PUT /api/users/bulk-update
     */
    bulkUpdateUsers = asyncErrorHandler(async (req, res) => {
        const { userIds, updates } = req.body;
        
        // Validate input
        if (!Array.isArray(userIds) || userIds.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'User IDs array is required',
                error: {
                    code: 'INVALID_INPUT',
                    details: 'userIds must be a non-empty array'
                }
            });
        }

        if (!updates || Object.keys(updates).length === 0) {
            return res.status(400).json({
                success: false,
                message: 'Updates object is required',
                error: {
                    code: 'INVALID_INPUT',
                    details: 'updates must contain at least one field to update'
                }
            });
        }

        const userRepository = req.app.locals.userRepository;
        const results = await userRepository.bulkUpdate(userIds, updates);
        
        res.status(200).json({
            success: true,
            message: 'Bulk update completed',
            data: {
                requested: userIds.length,
                results
            }
        });
    });
}

module.exports = UserController;
