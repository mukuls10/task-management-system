const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');

/**
 * User Model - Represents a user in the task management system
 */
class User {
    constructor(username, email, password, id = null) {
        this.id = id || uuidv4();
        this.username = username;
        this.email = email;
        this.password = password; // Will be hashed
        this.createdAt = new Date();
        this.updatedAt = new Date();
        this.isActive = true;
    }

    /**
     * Hash the user's password
     * @param {string} password - Plain text password
     * @returns {Promise<string>} Hashed password
     */
    static async hashPassword(password) {
        const saltRounds = 12;
        return await bcrypt.hash(password, saltRounds);
    }

    /**
     * Verify password against hash
     * @param {string} password - Plain text password
     * @param {string} hashedPassword - Hashed password
     * @returns {Promise<boolean>} True if password matches
     */
    static async verifyPassword(password, hashedPassword) {
        return await bcrypt.compare(password, hashedPassword);
    }

    /**
     * Create a new user instance with hashed password
     * @param {string} username 
     * @param {string} email 
     * @param {string} password 
     * @returns {Promise<User>}
     */
    static async create(username, email, password) {
        const hashedPassword = await User.hashPassword(password);
        return new User(username, email, hashedPassword);
    }

    /**
     * Update user information
     * @param {Object} updates - Fields to update
     */
    update(updates) {
        const allowedUpdates = ['username', 'email', 'isActive'];
        
        Object.keys(updates).forEach(key => {
            if (allowedUpdates.includes(key)) {
                this[key] = updates[key];
            }
        });
        
        this.updatedAt = new Date();
    }

    /**
     * Convert user to JSON (excluding sensitive data)
     * @returns {Object}
     */
    toJSON() {
        return {
            id: this.id,
            username: this.username,
            email: this.email,
            createdAt: this.createdAt,
            updatedAt: this.updatedAt,
            isActive: this.isActive
        };
    }

    /**
     * Validate user data
     * @returns {Array} Array of validation errors
     */
    validate() {
        const errors = [];

        if (!this.username || this.username.length < 3) {
            errors.push('Username must be at least 3 characters long');
        }

        if (!this.email || !this.isValidEmail(this.email)) {
            errors.push('Valid email address is required');
        }

        return errors;
    }

    /**
     * Check if email format is valid
     * @param {string} email 
     * @returns {boolean}
     */
    isValidEmail(email) {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        return emailRegex.test(email);
    }
}

module.exports = User;
