const BaseRepository = require('./BaseRepository');
const User = require('../models/User');

/**
 * UserRepository - Handles data access operations for User entities
 */
class UserRepository extends BaseRepository {
    constructor() {
        super();
    }

    /**
     * Create a new user
     * @param {User} user - User instance to create
     * @returns {Promise<User>} Created user
     */
    async create(user) {
        // Validate user before creation
        const errors = user.validate();
        if (errors.length > 0) {
            throw new Error(`User validation failed: ${errors.join(', ')}`);
        }

        // Check for unique email
        const existingUser = await this.findByEmail(user.email);
        if (existingUser) {
            throw new Error('User with this email already exists');
        }

        // Check for unique username
        const existingUsername = await this.findByUsername(user.username);
        if (existingUsername) {
            throw new Error('User with this username already exists');
        }

        return await super.create(user);
    }

    /**
     * Find user by email
     * @param {string} email - User email
     * @returns {Promise<User|null>} Found user or null
     */
    async findByEmail(email) {
        return await this.findOneBy(user => user.email === email);
    }

    /**
     * Find user by username
     * @param {string} username - Username
     * @returns {Promise<User|null>} Found user or null
     */
    async findByUsername(username) {
        return await this.findOneBy(user => user.username === username);
    }

    /**
     * Find active users
     * @returns {Promise<Array>} Array of active users
     */
    async findActiveUsers() {
        return await this.findBy(user => user.isActive === true);
    }

    /**
     * Find users by partial username match
     * @param {string} partialUsername - Partial username to search
     * @returns {Promise<Array>} Array of matching users
     */
    async searchByUsername(partialUsername) {
        const searchTerm = partialUsername.toLowerCase();
        return await this.findBy(user => 
            user.username.toLowerCase().includes(searchTerm) && user.isActive
        );
    }

    /**
     * Update user password
     * @param {string} userId - User ID
     * @param {string} newPassword - New password (will be hashed)
     * @returns {Promise<User|null>} Updated user or null
     */
    async updatePassword(userId, newPassword) {
        const hashedPassword = await User.hashPassword(newPassword);
        return await this.update(userId, { password: hashedPassword });
    }

    /**
     * Deactivate user (soft delete)
     * @param {string} userId - User ID
     * @returns {Promise<User|null>} Updated user or null
     */
    async deactivateUser(userId) {
        return await this.update(userId, { isActive: false });
    }

    /**
     * Activate user
     * @param {string} userId - User ID
     * @returns {Promise<User|null>} Updated user or null
     */
    async activateUser(userId) {
        return await this.update(userId, { isActive: true });
    }

    /**
     * Get user statistics
     * @returns {Promise<Object>} User statistics
     */
    async getUserStats() {
        const allUsers = await this.findAll();
        const activeUsers = allUsers.filter(user => user.isActive);
        const inactiveUsers = allUsers.filter(user => !user.isActive);

        return {
            total: allUsers.length,
            active: activeUsers.length,
            inactive: inactiveUsers.length,
            registrationsByMonth: this.getRegistrationsByMonth(allUsers)
        };
    }

    /**
     * Get user registrations grouped by month
     * @param {Array} users - Array of users
     * @returns {Object} Registrations by month
     */
    getRegistrationsByMonth(users) {
        const registrations = {};
        
        users.forEach(user => {
            const monthKey = user.createdAt.toISOString().substring(0, 7); // YYYY-MM
            registrations[monthKey] = (registrations[monthKey] || 0) + 1;
        });

        return registrations;
    }

    /**
     * Find users created within date range
     * @param {Date} startDate - Start date
     * @param {Date} endDate - End date
     * @returns {Promise<Array>} Users created in date range
     */
    async findUsersByDateRange(startDate, endDate) {
        return await this.findBy(user => 
            user.createdAt >= startDate && user.createdAt <= endDate
        );
    }

    /**
     * Bulk update users
     * @param {Array} userIds - Array of user IDs
     * @param {Object} updates - Updates to apply
     * @returns {Promise<Array>} Array of update results
     */
    async bulkUpdate(userIds, updates) {
        const operations = userIds.map(id => ({
            type: 'update',
            id,
            data: updates
        }));

        return await this.batch(operations);
    }

    /**
     * Convert user data to safe format (without password)
     * @param {User} user - User object
     * @returns {Object} Safe user object
     */
    toSafeUser(user) {
        if (!user) return null;
        
        const safeUser = { ...user };
        delete safeUser.password;
        return safeUser;
    }

    /**
     * Convert array of users to safe format
     * @param {Array} users - Array of user objects
     * @returns {Array} Array of safe user objects
     */
    toSafeUsers(users) {
        return users.map(user => this.toSafeUser(user));
    }
}

module.exports = UserRepository;
