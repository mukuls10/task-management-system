const BaseService = require('./BaseService');
const User = require('../models/User');

/**
 * UserService - Handles business logic for user operations
 */
class UserService extends BaseService {
    constructor(userRepository) {
        super();
        this.userRepository = userRepository;
    }

    /**
     * Register a new user
     * @param {Object} userData - User registration data
     * @returns {Promise<Object>} Created user (without password)
     */
    async registerUser(userData) {
        return this.executeWithErrorHandling(async () => {
            // Validate required fields
            this.validateRequiredFields(userData, ['username', 'email', 'password']);

            // Validate email format
            if (!this.isValidEmail(userData.email)) {
                throw new Error('Invalid email format');
            }

            // Validate password strength
            this.validatePasswordStrength(userData.password);

            // Check if user already exists
            const existingUser = await this.userRepository.findByEmail(userData.email);
            if (existingUser) {
                throw new Error('User with this email already exists');
            }

            const existingUsername = await this.userRepository.findByUsername(userData.username);
            if (existingUsername) {
                throw new Error('Username is already taken');
            }

            // Create user with hashed password
            const user = await User.create(
                userData.username.trim(),
                userData.email.toLowerCase().trim(),
                userData.password
            );

            // Save user
            const createdUser = await this.userRepository.create(user);

            // Return user without password
            return this.createResponse(
                this.userRepository.toSafeUser(createdUser),
                'User registered successfully'
            );
        }, 'registerUser', { email: userData?.email });
    }

    /**
     * Authenticate user login
     * @param {string} email - User email
     * @param {string} password - User password
     * @returns {Promise<Object>} Authentication result with user data
     */
    async authenticateUser(email, password) {
        return this.executeWithErrorHandling(async () => {
            // Validate required fields
            this.validateRequiredFields({ email, password }, ['email', 'password']);

            // Find user by email
            const user = await this.userRepository.findByEmail(email.toLowerCase().trim());
            if (!user) {
                throw new Error('Invalid credentials');
            }

            // Check if user is active
            if (!user.isActive) {
                throw new Error('Account is deactivated');
            }

            // Verify password
            const isValidPassword = await User.verifyPassword(password, user.password);
            if (!isValidPassword) {
                throw new Error('Invalid credentials');
            }

            // Return user without password
            return this.createResponse(
                this.userRepository.toSafeUser(user),
                'Authentication successful'
            );
        }, 'authenticateUser', { email });
    }

    /**
     * Get user by ID
     * @param {string} userId - User ID
     * @param {string} requesterId - ID of user making the request
     * @returns {Promise<Object>} User data
     */
    async getUserById(userId, requesterId) {
        return this.executeWithErrorHandling(async () => {
            const user = await this.userRepository.findById(userId);
            this.validateEntityExists(user, 'User');

            // Users can view their own profile, or admin can view any profile
            const requester = await this.userRepository.findById(requesterId);
            if (userId !== requesterId && !this.isAdmin(requester)) {
                throw new Error('Access denied');
            }

            return this.createResponse(
                this.userRepository.toSafeUser(user),
                'User retrieved successfully'
            );
        }, 'getUserById', { userId, requesterId });
    }

    /**
     * Update user profile
     * @param {string} userId - User ID
     * @param {Object} updates - Updates to apply
     * @param {string} requesterId - ID of user making the request
     * @returns {Promise<Object>} Updated user data
     */
    async updateUser(userId, updates, requesterId) {
        return this.executeWithErrorHandling(async () => {
            const user = await this.userRepository.findById(userId);
            this.validateEntityExists(user, 'User');

            // Validate permissions
            this.validateUserPermission(requesterId, userId, 'update');

            // Sanitize updates
            const allowedUpdates = ['username', 'email'];
            const sanitizedUpdates = {};

            Object.keys(updates).forEach(key => {
                if (allowedUpdates.includes(key) && updates[key] !== undefined) {
                    sanitizedUpdates[key] = updates[key];
                }
            });

            // Validate email if being updated
            if (sanitizedUpdates.email) {
                if (!this.isValidEmail(sanitizedUpdates.email)) {
                    throw new Error('Invalid email format');
                }

                // Check if email is already taken by another user
                const existingUser = await this.userRepository.findByEmail(sanitizedUpdates.email);
                if (existingUser && existingUser.id !== userId) {
                    throw new Error('Email is already taken');
                }

                sanitizedUpdates.email = sanitizedUpdates.email.toLowerCase().trim();
            }

            // Validate username if being updated
            if (sanitizedUpdates.username) {
                const existingUser = await this.userRepository.findByUsername(sanitizedUpdates.username);
                if (existingUser && existingUser.id !== userId) {
                    throw new Error('Username is already taken');
                }

                sanitizedUpdates.username = sanitizedUpdates.username.trim();
            }

            const updatedUser = await this.userRepository.update(userId, sanitizedUpdates);
            
            return this.createResponse(
                this.userRepository.toSafeUser(updatedUser),
                'User updated successfully'
            );
        }, 'updateUser', { userId, requesterId });
    }

    /**
     * Change user password
     * @param {string} userId - User ID
     * @param {string} currentPassword - Current password
     * @param {string} newPassword - New password
     * @param {string} requesterId - ID of user making the request
     * @returns {Promise<Object>} Success response
     */
    async changePassword(userId, currentPassword, newPassword, requesterId) {
        return this.executeWithErrorHandling(async () => {
            // Validate permissions
            this.validateUserPermission(requesterId, userId, 'change password');

            // Validate required fields
            this.validateRequiredFields(
                { currentPassword, newPassword }, 
                ['currentPassword', 'newPassword']
            );

            const user = await this.userRepository.findById(userId);
            this.validateEntityExists(user, 'User');

            // Verify current password
            const isValidPassword = await User.verifyPassword(currentPassword, user.password);
            if (!isValidPassword) {
                throw new Error('Current password is incorrect');
            }

            // Validate new password strength
            this.validatePasswordStrength(newPassword);

            // Ensure new password is different from current
            if (currentPassword === newPassword) {
                throw new Error('New password must be different from current password');
            }

            // Update password
            await this.userRepository.updatePassword(userId, newPassword);

            return this.createResponse(
                null,
                'Password changed successfully'
            );
        }, 'changePassword', { userId });
    }

    /**
     * Get all users with pagination
     * @param {number} page - Page number
     * @param {number} limit - Items per page
     * @param {string} requesterId - ID of user making the request
     * @returns {Promise<Object>} Paginated users
     */
    async getAllUsers(page, limit, requesterId) {
        return this.executeWithErrorHandling(async () => {
            // Validate requester is admin
            const requester = await this.userRepository.findById(requesterId);
            if (!this.isAdmin(requester)) {
                throw new Error('Access denied - Admin privileges required');
            }

            const { page: validPage, limit: validLimit } = this.validatePagination(page, limit);
            
            const result = await this.userRepository.findWithPagination(validPage, validLimit);
            
            return this.createResponse(
                {
                    users: this.userRepository.toSafeUsers(result.entities),
                    pagination: result.pagination
                },
                'Users retrieved successfully'
            );
        }, 'getAllUsers', { requesterId });
    }

    /**
     * Search users by username
     * @param {string} searchTerm - Search term
     * @param {string} requesterId - ID of user making the request
     * @returns {Promise<Object>} Matching users
     */
    async searchUsers(searchTerm, requesterId) {
        return this.executeWithErrorHandling(async () => {
            if (!searchTerm || searchTerm.trim().length < 2) {
                throw new Error('Search term must be at least 2 characters');
            }

            const users = await this.userRepository.searchByUsername(searchTerm.trim());
            
            return this.createResponse(
                this.userRepository.toSafeUsers(users),
                'Users found successfully'
            );
        }, 'searchUsers', { searchTerm, requesterId });
    }

    /**
     * Deactivate user account
     * @param {string} userId - User ID to deactivate
     * @param {string} requesterId - ID of user making the request
     * @returns {Promise<Object>} Success response
     */
    async deactivateUser(userId, requesterId) {
        return this.executeWithErrorHandling(async () => {
            const user = await this.userRepository.findById(userId);
            this.validateEntityExists(user, 'User');

            // Only admin or user themselves can deactivate
            const requester = await this.userRepository.findById(requesterId);
            if (userId !== requesterId && !this.isAdmin(requester)) {
                throw new Error('Access denied');
            }

            const updatedUser = await this.userRepository.deactivateUser(userId);
            
            return this.createResponse(
                this.userRepository.toSafeUser(updatedUser),
                'User deactivated successfully'
            );
        }, 'deactivateUser', { userId, requesterId });
    }

    /**
     * Get user statistics (admin only)
     * @param {string} requesterId - ID of user making the request
     * @returns {Promise<Object>} User statistics
     */
    async getUserStats(requesterId) {
        return this.executeWithErrorHandling(async () => {
            // Validate requester is admin
            const requester = await this.userRepository.findById(requesterId);
            if (!this.isAdmin(requester)) {
                throw new Error('Access denied - Admin privileges required');
            }

            const stats = await this.userRepository.getUserStats();
            
            return this.createResponse(
                stats,
                'User statistics retrieved successfully'
            );
        }, 'getUserStats', { requesterId });
    }

    /**
     * Validate email format
     * @param {string} email - Email to validate
     * @returns {boolean} True if valid
     */
    isValidEmail(email) {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        return emailRegex.test(email);
    }

    /**
     * Validate password strength
     * @param {string} password - Password to validate
     * @throws {Error} If password is weak
     */
    validatePasswordStrength(password) {
        if (!password || password.length < 8) {
            throw new Error('Password must be at least 8 characters long');
        }

        if (!/(?=.*[a-z])/.test(password)) {
            throw new Error('Password must contain at least one lowercase letter');
        }

        if (!/(?=.*[A-Z])/.test(password)) {
            throw new Error('Password must contain at least one uppercase letter');
        }

        if (!/(?=.*\d)/.test(password)) {
            throw new Error('Password must contain at least one number');
        }

        if (!/(?=.*[@$!%*?&])/.test(password)) {
            throw new Error('Password must contain at least one special character (@$!%*?&)');
        }
    }
}

module.exports = UserService;
