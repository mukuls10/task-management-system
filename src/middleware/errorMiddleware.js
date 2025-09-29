/**
 * Error Handling Middleware
 * Centralized error handling for the application
 */

/**
 * Global error handler middleware
 * @param {Error} err - Error object
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next function
 */
function globalErrorHandler(err, req, res, next) {
    // Log error for debugging
    console.error('Error occurred:', {
        message: err.message,
        stack: err.stack,
        url: req.url,
        method: req.method,
        ip: req.ip,
        userAgent: req.headers['user-agent'],
        userId: req.user?.id,
        timestamp: new Date().toISOString()
    });

    // Default error response
    let statusCode = 500;
    let errorCode = 'INTERNAL_SERVER_ERROR';
    let message = 'An unexpected error occurred';
    let details = err.message;

    // Handle specific error types
    if (err.name === 'ValidationError') {
        statusCode = 400;
        errorCode = 'VALIDATION_ERROR';
        message = 'Validation failed';
        details = err.message;
    } else if (err.name === 'CastError') {
        statusCode = 400;
        errorCode = 'INVALID_ID';
        message = 'Invalid ID format';
        details = `Invalid ${err.path}: ${err.value}`;
    } else if (err.code === 11000) {
        // MongoDB duplicate key error
        statusCode = 409;
        errorCode = 'DUPLICATE_ENTRY';
        message = 'Duplicate entry';
        const field = Object.keys(err.keyValue)[0];
        details = `${field} already exists`;
    } else if (err.name === 'JsonWebTokenError') {
        statusCode = 401;
        errorCode = 'INVALID_TOKEN';
        message = 'Invalid token';
    } else if (err.name === 'TokenExpiredError') {
        statusCode = 401;
        errorCode = 'TOKEN_EXPIRED';
        message = 'Token expired';
    } else if (err.message.includes('not found')) {
        statusCode = 404;
        errorCode = 'NOT_FOUND';
        message = 'Resource not found';
    } else if (err.message.includes('Access denied') || err.message.includes('permission')) {
        statusCode = 403;
        errorCode = 'ACCESS_DENIED';
        message = 'Access denied';
    } else if (err.message.includes('required')) {
        statusCode = 400;
        errorCode = 'MISSING_REQUIRED_FIELD';
        message = 'Missing required field';
    } else if (err.message.includes('already exists')) {
        statusCode = 409;
        errorCode = 'ALREADY_EXISTS';
        message = 'Resource already exists';
    }

    // Don't expose internal errors in production
    const isProduction = process.env.NODE_ENV === 'production';
    
    const errorResponse = {
        success: false,
        message,
        error: {
            code: errorCode,
            details: isProduction && statusCode === 500 ? 'Internal server error' : details,
            timestamp: new Date().toISOString(),
            path: req.url,
            method: req.method
        }
    };

    // Add request ID if available
    if (req.requestId) {
        errorResponse.error.requestId = req.requestId;
    }

    // Add stack trace in development
    if (!isProduction && statusCode === 500) {
        errorResponse.error.stack = err.stack;
    }

    res.status(statusCode).json(errorResponse);
}

/**
 * 404 Not Found handler
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next function
 */
function notFoundHandler(req, res, next) {
    const error = {
        success: false,
        message: 'Route not found',
        error: {
            code: 'ROUTE_NOT_FOUND',
            details: `Cannot ${req.method} ${req.url}`,
            timestamp: new Date().toISOString(),
            path: req.url,
            method: req.method
        }
    };

    res.status(404).json(error);
}

/**
 * Async error wrapper - catches async errors and passes to error handler
 * @param {Function} fn - Async function to wrap
 * @returns {Function} Express middleware function
 */
function asyncErrorHandler(fn) {
    return (req, res, next) => {
        Promise.resolve(fn(req, res, next)).catch(next);
    };
}

/**
 * Request timeout middleware
 * @param {number} timeout - Timeout in milliseconds (default: 30 seconds)
 * @returns {Function} Express middleware function
 */
function createTimeoutMiddleware(timeout = 30000) {
    return (req, res, next) => {
        // Set timeout for the request
        req.setTimeout(timeout, () => {
            if (!res.headersSent) {
                res.status(408).json({
                    success: false,
                    message: 'Request timeout',
                    error: {
                        code: 'REQUEST_TIMEOUT',
                        details: `Request timed out after ${timeout}ms`,
                        timestamp: new Date().toISOString(),
                        path: req.url,
                        method: req.method
                    }
                });
            }
        });

        next();
    };
}

/**
 * Request ID middleware - adds unique ID to each request
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next function
 */
function requestIdMiddleware(req, res, next) {
    const { v4: uuidv4 } = require('uuid');
    req.requestId = uuidv4();
    res.set('X-Request-ID', req.requestId);
    next();
}

/**
 * Request logging middleware
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next function
 */
function requestLogger(req, res, next) {
    const start = Date.now();
    
    // Log request
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`, {
        ip: req.ip,
        userAgent: req.headers['user-agent'],
        userId: req.user?.id,
        requestId: req.requestId
    });

    // Override res.json to log response
    const originalJson = res.json;
    res.json = function(body) {
        const duration = Date.now() - start;
        
        // Log response
        console.log(`[${new Date().toISOString()}] ${req.method} ${req.url} - ${res.statusCode}`, {
            duration: `${duration}ms`,
            success: body?.success,
            userId: req.user?.id,
            requestId: req.requestId
        });

        return originalJson.call(this, body);
    };

    next();
}

/**
 * Security headers middleware
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next function
 */
function securityHeaders(req, res, next) {
    // Remove powered-by header
    res.removeHeader('X-Powered-By');
    
    // Set security headers
    res.set({
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'DENY',
        'X-XSS-Protection': '1; mode=block',
        'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
        'Referrer-Policy': 'strict-origin-when-cross-origin',
        'Content-Security-Policy': "default-src 'self'",
        'Permissions-Policy': 'camera=(), microphone=(), geolocation=()'
    });

    next();
}

/**
 * Health check middleware
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 */
function healthCheck(req, res) {
    const healthInfo = {
        success: true,
        message: 'Service is healthy',
        data: {
            status: 'healthy',
            timestamp: new Date().toISOString(),
            uptime: process.uptime(),
            memory: process.memoryUsage(),
            version: process.version,
            environment: process.env.NODE_ENV || 'development'
        }
    };

    res.status(200).json(healthInfo);
}

/**
 * Body size limit error handler
 * @param {Error} err - Error object
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 * @param {Function} next - Express next function
 */
function bodySizeLimitHandler(err, req, res, next) {
    if (err.type === 'entity.too.large') {
        return res.status(413).json({
            success: false,
            message: 'Request entity too large',
            error: {
                code: 'PAYLOAD_TOO_LARGE',
                details: 'Request body exceeds maximum allowed size',
                timestamp: new Date().toISOString(),
                path: req.url,
                method: req.method
            }
        });
    }
    next(err);
}

/**
 * Graceful shutdown handler
 * @param {Object} server - HTTP server instance
 * @param {Array} connections - Array to track connections
 */
function setupGracefulShutdown(server, connections = []) {
    // Track connections
    server.on('connection', (connection) => {
        connections.push(connection);
        connection.on('close', () => {
            const index = connections.indexOf(connection);
            if (index !== -1) {
                connections.splice(index, 1);
            }
        });
    });

    // Graceful shutdown
    const shutdown = (signal) => {
        console.log(`\nReceived ${signal}. Shutting down gracefully...`);
        
        server.close((err) => {
            if (err) {
                console.error('Error during server shutdown:', err);
                process.exit(1);
            }

            console.log('Server closed successfully');
            
            // Close all connections
            connections.forEach(connection => connection.destroy());
            
            process.exit(0);
        });

        // Force shutdown after 30 seconds
        setTimeout(() => {
            console.error('Forced shutdown after timeout');
            process.exit(1);
        }, 30000);
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
}

module.exports = {
    globalErrorHandler,
    notFoundHandler,
    asyncErrorHandler,
    createTimeoutMiddleware,
    requestIdMiddleware,
    requestLogger,
    securityHeaders,
    healthCheck,
    bodySizeLimitHandler,
    setupGracefulShutdown
};
