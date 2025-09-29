const jwt = require('jsonwebtoken');
const BaseService = require('../services/BaseService');

/**
 * AuthService - Handles authentication and authorization logic
 */
class AuthService extends BaseService {
    constructor(userRepository, jwtSecret = 'your-super-secret-jwt-key') {
        super();
        this.userRepository = userRepository;
        this.jwtSecret = jwtSecret;
        this.tokenExpiry = '24h'; // Token expires in 24 hours
        this.refreshTokenExpiry = '7d'; // Refresh token expires in 7 days
    }

    /**
     * Generate JWT token for user
     * @param {Object} user - User object
     * @returns {string} JWT token
     */
    generateToken(user) {
        const payload = {
            userId: user.id,
            username: user.username,
            email: user.email,
            isActive: user.isActive,
            tokenType: 'access'
        };

        return jwt.sign(payload, this.jwtSecret, {
            expiresIn: this.tokenExpiry,
            issuer: 'task-management-system',
            subject: user.id
        });
    }

    /**
     * Generate refresh token for user
     * @param {Object} user - User object
     * @returns {string} Refresh token
     */
    generateRefreshToken(user) {
        const payload = {
            userId: user.id,
            tokenType: 'refresh'
        };

        return jwt.sign(payload, this.jwtSecret, {
            expiresIn: this.refreshTokenExpiry,
            issuer: 'task-management-system',
            subject: user.id
        });
    }

    /**
     * Verify and decode JWT token
     * @param {string} token - JWT token
     * @returns {Object} Decoded token payload
     * @throws {Error} If token is invalid
     */
    verifyToken(token) {
        try {
            const decoded = jwt.verify(token, this.jwtSecret);
            
            // Check token type
            if (decoded.tokenType !== 'access') {
                throw new Error('Invalid token type');
            }

            return decoded;
        } catch (error) {
            if (error.name === 'TokenExpiredError') {
                throw new Error('Token has expired');
            } else if (error.name === 'JsonWebTokenError') {
                throw new Error('Invalid token');
            } else if (error.name === 'NotBeforeError') {
                throw new Error('Token not active yet');
            }
            throw error;
        }
    }

    /**
     * Verify refresh token
     * @param {string} refreshToken - Refresh token
     * @returns {Object} Decoded token payload
     * @throws {Error} If token is invalid
     */
    verifyRefreshToken(refreshToken) {
        try {
            const decoded = jwt.verify(refreshToken, this.jwtSecret);
            
            // Check token type
            if (decoded.tokenType !== 'refresh') {
                throw new Error('Invalid refresh token type');
            }

            return decoded;
        } catch (error) {
            if (error.name === 'TokenExpiredError') {
                throw new Error('Refresh token has expired');
            } else if (error.name === 'JsonWebTokenError') {
                throw new Error('Invalid refresh token');
            }
            throw error;
        }
    }

    /**
     * Authenticate user and generate tokens
     * @param {string} email - User email
     * @param {string} password - User password
     * @returns {Promise<Object>} Authentication result with tokens
     */
    async authenticate(email, password) {
        return this.executeWithErrorHandling(async () => {
            // Validate input
            this.validateRequiredFields({ email, password }, ['email', 'password']);

            // Find user by email
            const user = await this.userRepository.findByEmail(email.toLowerCase().trim());
            if (!user) {
                // Don't reveal whether user exists or not
                throw new Error('Invalid credentials');
            }

            // Check if user is active
            if (!user.isActive) {
                throw new Error('Account is deactivated');
            }

            // Verify password
            const User = require('../models/User');
            const isValidPassword = await User.verifyPassword(password, user.password);
            if (!isValidPassword) {
                throw new Error('Invalid credentials');
            }

            // Generate tokens
            const accessToken = this.generateToken(user);
            const refreshToken = this.generateRefreshToken(user);

            // Update last login timestamp (if we track it)
            await this.userRepository.update(user.id, { 
                lastLoginAt: new Date() 
            });

            return this.createResponse(
                {
                    user: this.userRepository.toSafeUser(user),
                    tokens: {
                        accessToken,
                        refreshToken,
                        tokenType: 'Bearer',
                        expiresIn: this.tokenExpiry
                    }
                },
                'Authentication successful'
            );
        }, 'authenticate', { email });
    }

    /**
     * Refresh access token using refresh token
     * @param {string} refreshToken - Refresh token
     * @returns {Promise<Object>} New tokens
     */
    async refreshToken(refreshToken) {
        return this.executeWithErrorHandling(async () => {
            if (!refreshToken) {
                throw new Error('Refresh token is required');
            }

            // Verify refresh token
            const decoded = this.verifyRefreshToken(refreshToken);

            // Get current user
            const user = await this.userRepository.findById(decoded.userId);
            this.validateEntityExists(user, 'User');

            // Check if user is still active
            if (!user.isActive) {
                throw new Error('Account is deactivated');
            }

            // Generate new tokens
            const newAccessToken = this.generateToken(user);
            const newRefreshToken = this.generateRefreshToken(user);

            return this.createResponse(
                {
                    tokens: {
                        accessToken: newAccessToken,
                        refreshToken: newRefreshToken,
                        tokenType: 'Bearer',
                        expiresIn: this.tokenExpiry
                    }
                },
                'Token refreshed successfully'
            );
        }, 'refreshToken', { userId: refreshToken ? 'provided' : 'missing' });
    }

    /**
     * Validate user session and get user data
     * @param {string} token - Access token
     * @returns {Promise<Object>} User data
     */
    async validateSession(token) {
        return this.executeWithErrorHandling(async () => {
            if (!token) {
                throw new Error('Token is required');
            }

            // Verify token
            const decoded = this.verifyToken(token);

            // Get current user to ensure they still exist and are active
            const user = await this.userRepository.findById(decoded.userId);
            this.validateEntityExists(user, 'User');

            if (!user.isActive) {
                throw new Error('Account is deactivated');
            }

            return this.createResponse(
                {
                    user: this.userRepository.toSafeUser(user),
                    tokenData: {
                        userId: decoded.userId,
                        username: decoded.username,
                        email: decoded.email,
                        iat: decoded.iat,
                        exp: decoded.exp
                    }
                },
                'Session is valid'
            );
        }, 'validateSession');
    }

    /**
     * Extract token from Authorization header
     * @param {string} authHeader - Authorization header value
     * @returns {string|null} Extracted token or null
     */
    extractTokenFromHeader(authHeader) {
        if (!authHeader) {
            return null;
        }

        // Expected format: "Bearer <token>"
        const parts = authHeader.split(' ');
        if (parts.length !== 2 || parts[0] !== 'Bearer') {
            return null;
        }

        return parts[1];
    }

    /**
     * Get user ID from token
     * @param {string} token - Access token
     * @returns {string|null} User ID or null if invalid
     */
    getUserIdFromToken(token) {
        try {
            const decoded = this.verifyToken(token);
            return decoded.userId;
        } catch (error) {
            return null;
        }
    }

    /**
     * Check if token is expired (without throwing error)
     * @param {string} token - Token to check
     * @returns {boolean} True if token is expired
     */
    isTokenExpired(token) {
        try {
            jwt.verify(token, this.jwtSecret);
            return false;
        } catch (error) {
            return error.name === 'TokenExpiredError';
        }
    }

    /**
     * Decode token without verification (for debugging)
     * @param {string} token - Token to decode
     * @returns {Object|null} Decoded payload or null
     */
    decodeTokenUnsafe(token) {
        try {
            return jwt.decode(token);
        } catch (error) {
            return null;
        }
    }

    /**
     * Generate password reset token
     * @param {string} userId - User ID
     * @returns {string} Password reset token
     */
    generatePasswordResetToken(userId) {
        const payload = {
            userId,
            tokenType: 'password_reset',
            timestamp: Date.now()
        };

        return jwt.sign(payload, this.jwtSecret, {
            expiresIn: '1h', // Password reset tokens expire in 1 hour
            issuer: 'task-management-system',
            subject: userId
        });
    }

    /**
     * Verify password reset token
     * @param {string} token - Password reset token
     * @returns {Object} Decoded token payload
     * @throws {Error} If token is invalid
     */
    verifyPasswordResetToken(token) {
        try {
            const decoded = jwt.verify(token, this.jwtSecret);
            
            if (decoded.tokenType !== 'password_reset') {
                throw new Error('Invalid token type');
            }

            return decoded;
        } catch (error) {
            if (error.name === 'TokenExpiredError') {
                throw new Error('Password reset token has expired');
            } else if (error.name === 'JsonWebTokenError') {
                throw new Error('Invalid password reset token');
            }
            throw error;
        }
    }

    /**
     * Logout user (in a real system, you might blacklist the token)
     * @param {string} token - Access token
     * @returns {Promise<Object>} Logout confirmation
     */
    async logout(token) {
        return this.executeWithErrorHandling(async () => {
            // In a real system, you might:
            // 1. Add token to blacklist
            // 2. Store logout timestamp
            // 3. Invalidate refresh tokens
            
            // For now, just validate the token exists
            if (token) {
                this.verifyToken(token);
            }

            return this.createResponse(
                null,
                'Logged out successfully'
            );
        }, 'logout');
    }

    /**
     * Check if user has admin privileges
     * @param {string} userId - User ID
     * @returns {Promise<boolean>} True if user is admin
     */
    async isUserAdmin(userId) {
        try {
            const user = await this.userRepository.findById(userId);
            return this.isAdmin(user);
        } catch (error) {
            return false;
        }
    }

    /**
     * Rate limiting check for authentication attempts
     * @param {string} identifier - IP address or user identifier
     * @returns {boolean} True if within rate limits
     */
    checkAuthRateLimit(identifier) {
        // Placeholder - implement actual rate limiting
        // In a real system, you might use Redis or in-memory store
        // to track failed attempts per IP/user
        return true;
    }

    /**
     * Generate secure session ID
     * @returns {string} Session ID
     */
    generateSessionId() {
        const crypto = require('crypto');
        return crypto.randomBytes(32).toString('hex');
    }
}

module.exports = AuthService;
