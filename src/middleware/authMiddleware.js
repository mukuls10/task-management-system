/**
 * Authentication Middleware
 * Handles JWT token validation and user authentication
 */

/**
 * Create authentication middleware
 * @param {AuthService} authService - Authentication service instance
 * @returns {Function} Express middleware function
 */
function createAuthMiddleware(authService) {
    return async (req, res, next) => {
        try {
            // Extract token from Authorization header
            const authHeader = req.headers.authorization;
            const token = authService.extractTokenFromHeader(authHeader);

            if (!token) {
                return res.status(401).json({
                    success: false,
                    message: 'Access token is required',
                    error: {
                        code: 'MISSING_TOKEN',
                        details: 'Authorization header must contain Bearer token'
                    }
                });
            }

            // Validate token and get user data
            const sessionResult = await authService.validateSession(token);
            
            if (!sessionResult.success) {
                return res.status(401).json({
                    success: false,
                    message: 'Invalid or expired token',
                    error: {
                        code: 'INVALID_TOKEN',
                        details: sessionResult.message
                    }
                });
            }

            // Attach user data to request object
            req.user = sessionResult.data.user;
            req.tokenData = sessionResult.data.tokenData;

            next();
        } catch (error) {
            // Handle specific authentication errors
            let statusCode = 401;
            let errorCode = 'AUTHENTICATION_FAILED';
            let message = 'Authentication failed';

            if (error.message.includes('expired')) {
                errorCode = 'TOKEN_EXPIRED';
                message = 'Token has expired';
            } else if (error.message.includes('invalid')) {
                errorCode = 'INVALID_TOKEN';
                message = 'Invalid token';
            } else if (error.message.includes('deactivated')) {
                errorCode = 'ACCOUNT_DEACTIVATED';
                message = 'Account is deactivated';
            }

            return res.status(statusCode).json({
                success: false,
                message,
                error: {
                    code: errorCode,
                    details: error.message
                }
            });
        }
    };
}

/**
 * Optional authentication middleware - doesn't fail if no token provided
 * @param {AuthService} authService - Authentication service instance
 * @returns {Function} Express middleware function
 */
function createOptionalAuthMiddleware(authService) {
    return async (req, res, next) => {
        try {
            const authHeader = req.headers.authorization;
            const token = authService.extractTokenFromHeader(authHeader);

            if (token) {
                try {
                    const sessionResult = await authService.validateSession(token);
                    if (sessionResult.success) {
                        req.user = sessionResult.data.user;
                        req.tokenData = sessionResult.data.tokenData;
                    }
                } catch (error) {
                    // Ignore authentication errors in optional auth
                    // But log them for debugging
                    console.warn('Optional auth failed:', error.message);
                }
            }

            next();
        } catch (error) {
            // Even if optional auth fails, continue
            next();
        }
    };
}

/**
 * Admin-only middleware - requires user to be admin
 * @param {UserRepository} userRepository - User repository instance
 * @returns {Function} Express middleware function
 */
function createAdminMiddleware(userRepository) {
    return async (req, res, next) => {
        try {
            if (!req.user) {
                return res.status(401).json({
                    success: false,
                    message: 'Authentication required',
                    error: {
                        code: 'AUTHENTICATION_REQUIRED',
                        details: 'Must be authenticated to access this resource'
                    }
                });
            }

            // Check if user has admin privileges
            const user = await userRepository.findById(req.user.id);
            if (!user || !user.isAdmin) {
                return res.status(403).json({
                    success: false,
                    message: 'Admin privileges required',
                    error: {
                        code: 'INSUFFICIENT_PRIVILEGES',
                        details: 'This resource requires administrator access'
                    }
                });
            }

            next();
        } catch (error) {
            return res.status(500).json({
                success: false,
                message: 'Authorization check failed',
                error: {
                    code: 'AUTHORIZATION_ERROR',
                    details: error.message
                }
            });
        }
    };
}

/**
 * Resource ownership middleware - checks if user owns the resource
 * @param {string} paramName - Name of the parameter containing resource owner ID
 * @returns {Function} Express middleware function
 */
function createOwnershipMiddleware(paramName = 'userId') {
    return async (req, res, next) => {
        try {
            if (!req.user) {
                return res.status(401).json({
                    success: false,
                    message: 'Authentication required',
                    error: {
                        code: 'AUTHENTICATION_REQUIRED',
                        details: 'Must be authenticated to access this resource'
                    }
                });
            }

            const resourceOwnerId = req.params[paramName] || req.body[paramName];
            
            if (!resourceOwnerId) {
                return res.status(400).json({
                    success: false,
                    message: 'Resource owner ID is required',
                    error: {
                        code: 'MISSING_RESOURCE_OWNER',
                        details: `Parameter '${paramName}' is required`
                    }
                });
            }

            // Allow access if user is the owner or is admin
            if (req.user.id !== resourceOwnerId && !req.user.isAdmin) {
                return res.status(403).json({
                    success: false,
                    message: 'Access denied',
                    error: {
                        code: 'ACCESS_DENIED',
                        details: 'You do not have permission to access this resource'
                    }
                });
            }

            next();
        } catch (error) {
            return res.status(500).json({
                success: false,
                message: 'Ownership check failed',
                error: {
                    code: 'OWNERSHIP_CHECK_ERROR',
                    details: error.message
                }
            });
        }
    };
}

/**
 * Rate limiting middleware
 * @param {Object} options - Rate limiting options
 * @returns {Function} Express middleware function
 */
function createRateLimitMiddleware(options = {}) {
    const {
        windowMs = 15 * 60 * 1000, // 15 minutes
        maxRequests = 100, // Limit each IP to 100 requests per windowMs
        message = 'Too many requests, please try again later',
        skipSuccessfulRequests = false,
        skipFailedRequests = false
    } = options;

    // Simple in-memory store (use Redis in production)
    const store = new Map();

    return (req, res, next) => {
        const identifier = req.ip || req.connection.remoteAddress;
        const now = Date.now();
        const windowStart = now - windowMs;

        // Clean up old entries
        for (const [key, data] of store.entries()) {
            if (data.resetTime < now) {
                store.delete(key);
            }
        }

        // Get current request count
        const current = store.get(identifier) || {
            count: 0,
            resetTime: now + windowMs,
            firstRequest: now
        };

        // Reset if window has passed
        if (current.resetTime < now) {
            current.count = 0;
            current.resetTime = now + windowMs;
            current.firstRequest = now;
        }

        // Check if limit exceeded
        if (current.count >= maxRequests) {
            return res.status(429).json({
                success: false,
                message,
                error: {
                    code: 'RATE_LIMIT_EXCEEDED',
                    details: `Too many requests. Limit: ${maxRequests} per ${windowMs}ms`,
                    retryAfter: Math.ceil((current.resetTime - now) / 1000)
                }
            });
        }

        // Increment counter
        current.count++;
        store.set(identifier, current);

        // Add rate limit headers
        res.set({
            'X-RateLimit-Limit': maxRequests,
            'X-RateLimit-Remaining': Math.max(0, maxRequests - current.count),
            'X-RateLimit-Reset': new Date(current.resetTime).toISOString()
        });

        next();
    };
}

/**
 * Request validation middleware
 * @param {Object} schema - Joi validation schema
 * @param {string} source - Source of data to validate ('body', 'params', 'query')
 * @returns {Function} Express middleware function
 */
function createValidationMiddleware(schema, source = 'body') {
    return (req, res, next) => {
        try {
            const dataToValidate = req[source];
            
            if (!dataToValidate) {
                return res.status(400).json({
                    success: false,
                    message: `No ${source} data provided`,
                    error: {
                        code: 'MISSING_DATA',
                        details: `Request ${source} is required`
                    }
                });
            }

            const { error, value } = schema.validate(dataToValidate, {
                abortEarly: false,
                stripUnknown: true
            });

            if (error) {
                const validationErrors = error.details.map(detail => ({
                    field: detail.path.join('.'),
                    message: detail.message,
                    value: detail.context?.value
                }));

                return res.status(400).json({
                    success: false,
                    message: 'Validation failed',
                    error: {
                        code: 'VALIDATION_ERROR',
                        details: validationErrors
                    }
                });
            }

            // Replace original data with validated and sanitized data
            req[source] = value;
            next();
        } catch (error) {
            return res.status(500).json({
                success: false,
                message: 'Validation error',
                error: {
                    code: 'VALIDATION_PROCESSING_ERROR',
                    details: error.message
                }
            });
        }
    };
}

/**
 * CORS middleware configuration
 * @param {Object} options - CORS options
 * @returns {Function} Express middleware function
 */
function createCorsMiddleware(options = {}) {
    const {
        origin = true, // Allow all origins in development
        credentials = true,
        methods = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
        allowedHeaders = [
            'Origin',
            'X-Requested-With',
            'Content-Type',
            'Accept',
            'Authorization',
            'Cache-Control',
            'Pragma'
        ]
    } = options;

    return (req, res, next) => {
        // Set CORS headers
        if (origin === true) {
            res.header('Access-Control-Allow-Origin', req.headers.origin || '*');
        } else if (typeof origin === 'string') {
            res.header('Access-Control-Allow-Origin', origin);
        } else if (Array.isArray(origin)) {
            const requestOrigin = req.headers.origin;
            if (origin.includes(requestOrigin)) {
                res.header('Access-Control-Allow-Origin', requestOrigin);
            }
        }

        if (credentials) {
            res.header('Access-Control-Allow-Credentials', 'true');
        }

        res.header('Access-Control-Allow-Methods', methods.join(', '));
        res.header('Access-Control-Allow-Headers', allowedHeaders.join(', '));

        // Handle preflight requests
        if (req.method === 'OPTIONS') {
            return res.status(200).end();
        }

        next();
    };
}

module.exports = {
    createAuthMiddleware,
    createOptionalAuthMiddleware,
    createAdminMiddleware,
    createOwnershipMiddleware,
    createRateLimitMiddleware,
    createValidationMiddleware,
    createCorsMiddleware
};
