/**
 * BaseService - Abstract base class for all services
 * Provides common service functionality and error handling
 */
class BaseService {
    constructor() {
        if (this.constructor === BaseService) {
            throw new Error('BaseService is abstract and cannot be instantiated');
        }
    }

    /**
     * Validate required fields
     * @param {Object} data - Data to validate
     * @param {Array} requiredFields - Array of required field names
     * @throws {Error} If validation fails
     */
    validateRequiredFields(data, requiredFields) {
        const missingFields = [];
        
        requiredFields.forEach(field => {
            if (!data || data[field] === undefined || data[field] === null || data[field] === '') {
                missingFields.push(field);
            }
        });

        if (missingFields.length > 0) {
            throw new Error(`Missing required fields: ${missingFields.join(', ')}`);
        }
    }

    /**
     * Validate entity existence
     * @param {Object} entity - Entity to check
     * @param {string} entityName - Name of entity for error message
     * @throws {Error} If entity doesn't exist
     */
    validateEntityExists(entity, entityName = 'Entity') {
        if (!entity) {
            throw new Error(`${entityName} not found`);
        }
    }

    /**
     * Validate user permissions
     * @param {string} userId - User ID
     * @param {string} resourceOwnerId - Resource owner ID
     * @param {string} action - Action being performed
     * @throws {Error} If user doesn't have permission
     */
    validateUserPermission(userId, resourceOwnerId, action = 'access') {
        if (userId !== resourceOwnerId) {
            throw new Error(`User does not have permission to ${action} this resource`);
        }
    }

    /**
     * Sanitize input data by removing undefined/null values
     * @param {Object} data - Data to sanitize
     * @returns {Object} Sanitized data
     */
    sanitizeInput(data) {
        const sanitized = {};
        
        Object.keys(data).forEach(key => {
            if (data[key] !== undefined && data[key] !== null) {
                sanitized[key] = data[key];
            }
        });

        return sanitized;
    }

    /**
     * Handle service errors with proper logging and formatting
     * @param {Error} error - Error to handle
     * @param {string} operation - Operation that failed
     * @param {Object} context - Additional context for logging
     * @throws {Error} Formatted error
     */
    handleError(error, operation, context = {}) {
        // Log error with context (in a real app, use proper logging)
        console.error(`Service Error in ${operation}:`, {
            message: error.message,
            stack: error.stack,
            context
        });

        // Re-throw with service context
        const serviceError = new Error(`${operation} failed: ${error.message}`);
        serviceError.originalError = error;
        serviceError.context = context;
        throw serviceError;
    }

    /**
     * Execute operation with error handling
     * @param {Function} operation - Operation to execute
     * @param {string} operationName - Name of operation for error handling
     * @param {Object} context - Context for error handling
     * @returns {Promise<any>} Result of operation
     */
    async executeWithErrorHandling(operation, operationName, context = {}) {
        try {
            return await operation();
        } catch (error) {
            this.handleError(error, operationName, context);
        }
    }

    /**
     * Validate date format and range
     * @param {string|Date} date - Date to validate
     * @param {string} fieldName - Field name for error message
     * @returns {Date} Validated date
     * @throws {Error} If date is invalid
     */
    validateDate(date, fieldName = 'date') {
        const parsedDate = new Date(date);
        
        if (isNaN(parsedDate.getTime())) {
            throw new Error(`Invalid ${fieldName} format`);
        }

        return parsedDate;
    }

    /**
     * Validate pagination parameters
     * @param {number} page - Page number
     * @param {number} limit - Items per page
     * @returns {Object} Validated pagination parameters
     */
    validatePagination(page = 1, limit = 10) {
        const validatedPage = Math.max(1, parseInt(page) || 1);
        const validatedLimit = Math.min(100, Math.max(1, parseInt(limit) || 10));

        return {
            page: validatedPage,
            limit: validatedLimit
        };
    }

    /**
     * Create standardized service response
     * @param {any} data - Response data
     * @param {string} message - Success message
     * @param {Object} meta - Additional metadata
     * @returns {Object} Standardized response
     */
    createResponse(data, message = 'Operation successful', meta = {}) {
        return {
            success: true,
            message,
            data,
            meta: {
                timestamp: new Date().toISOString(),
                ...meta
            }
        };
    }

    /**
     * Create error response
     * @param {string} message - Error message
     * @param {Object} details - Error details
     * @returns {Object} Error response
     */
    createErrorResponse(message, details = {}) {
        return {
            success: false,
            message,
            error: details,
            meta: {
                timestamp: new Date().toISOString()
            }
        };
    }

    /**
     * Validate array of IDs
     * @param {Array} ids - Array of IDs to validate
     * @param {string} fieldName - Field name for error message
     * @throws {Error} If IDs are invalid
     */
    validateIds(ids, fieldName = 'ids') {
        if (!Array.isArray(ids)) {
            throw new Error(`${fieldName} must be an array`);
        }

        if (ids.length === 0) {
            throw new Error(`${fieldName} cannot be empty`);
        }

        ids.forEach((id, index) => {
            if (!id || typeof id !== 'string') {
                throw new Error(`Invalid ID at index ${index} in ${fieldName}`);
            }
        });
    }

    /**
     * Deep clone object to prevent mutations
     * @param {Object} obj - Object to clone
     * @returns {Object} Cloned object
     */
    deepClone(obj) {
        return JSON.parse(JSON.stringify(obj));
    }

    /**
     * Check if user has admin privileges (placeholder for future role system)
     * @param {Object} user - User object
     * @returns {boolean} True if user is admin
     */
    isAdmin(user) {
        // Placeholder - in real system, check user roles/permissions
        return user && user.isAdmin === true;
    }

    /**
     * Rate limiting check (placeholder)
     * @param {string} userId - User ID
     * @param {string} operation - Operation name
     * @returns {boolean} True if within rate limits
     */
    checkRateLimit(userId, operation) {
        // Placeholder - implement actual rate limiting logic
        return true;
    }
}

module.exports = BaseService;
