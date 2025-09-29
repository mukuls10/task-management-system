const Joi = require('joi');

/**
 * Validation schemas using Joi
 */

// User validation schemas
const userSchemas = {
    register: Joi.object({
        username: Joi.string()
            .alphanum()
            .min(3)
            .max(30)
            .required()
            .messages({
                'string.alphanum': 'Username must only contain alphanumeric characters',
                'string.min': 'Username must be at least 3 characters long',
                'string.max': 'Username cannot exceed 30 characters',
                'any.required': 'Username is required'
            }),
        email: Joi.string()
            .email()
            .required()
            .messages({
                'string.email': 'Please provide a valid email address',
                'any.required': 'Email is required'
            }),
        password: Joi.string()
            .min(8)
            .pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/)
            .required()
            .messages({
                'string.min': 'Password must be at least 8 characters long',
                'string.pattern.base': 'Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character',
                'any.required': 'Password is required'
            })
    }),

    login: Joi.object({
        email: Joi.string()
            .email()
            .required()
            .messages({
                'string.email': 'Please provide a valid email address',
                'any.required': 'Email is required'
            }),
        password: Joi.string()
            .required()
            .messages({
                'any.required': 'Password is required'
            })
    }),

    updateProfile: Joi.object({
        username: Joi.string()
            .alphanum()
            .min(3)
            .max(30)
            .optional(),
        email: Joi.string()
            .email()
            .optional()
    }),

    changePassword: Joi.object({
        currentPassword: Joi.string()
            .required()
            .messages({
                'any.required': 'Current password is required'
            }),
        newPassword: Joi.string()
            .min(8)
            .pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/)
            .required()
            .messages({
                'string.min': 'New password must be at least 8 characters long',
                'string.pattern.base': 'New password must contain at least one uppercase letter, one lowercase letter, one number, and one special character',
                'any.required': 'New password is required'
            })
    }),

    refreshToken: Joi.object({
        refreshToken: Joi.string()
            .required()
            .messages({
                'any.required': 'Refresh token is required'
            })
    })
};

// Task validation schemas
const taskSchemas = {
    create: Joi.object({
        title: Joi.string()
            .trim()
            .min(1)
            .max(200)
            .required()
            .messages({
                'string.min': 'Title cannot be empty',
                'string.max': 'Title cannot exceed 200 characters',
                'any.required': 'Title is required'
            }),
        description: Joi.string()
            .trim()
            .min(1)
            .max(2000)
            .required()
            .messages({
                'string.min': 'Description cannot be empty',
                'string.max': 'Description cannot exceed 2000 characters',
                'any.required': 'Description is required'
            }),
        deadline: Joi.date()
            .iso()
            .min('now')
            .required()
            .messages({
                'date.min': 'Deadline cannot be in the past',
                'any.required': 'Deadline is required'
            }),
        assignedUserId: Joi.string()
            .uuid()
            .required()
            .messages({
                'string.uuid': 'Assigned user ID must be a valid UUID',
                'any.required': 'Assigned user ID is required'
            }),
        priority: Joi.string()
            .valid('low', 'medium', 'high', 'critical')
            .default('medium'),
        estimatedHours: Joi.number()
            .min(0)
            .max(1000)
            .optional(),
        tags: Joi.array()
            .items(Joi.string().trim().max(50))
            .max(10)
            .optional()
    }),

    update: Joi.object({
        title: Joi.string()
            .trim()
            .min(1)
            .max(200)
            .optional(),
        description: Joi.string()
            .trim()
            .min(1)
            .max(2000)
            .optional(),
        deadline: Joi.date()
            .iso()
            .optional(),
        assignedUserId: Joi.string()
            .uuid()
            .optional(),
        status: Joi.string()
            .valid('assigned', 'in_progress', 'pending', 'completed', 'cancelled')
            .optional(),
        priority: Joi.string()
            .valid('low', 'medium', 'high', 'critical')
            .optional(),
        estimatedHours: Joi.number()
            .min(0)
            .max(1000)
            .optional(),
        actualHours: Joi.number()
            .min(0)
            .max(1000)
            .optional(),
        tags: Joi.array()
            .items(Joi.string().trim().max(50))
            .max(10)
            .optional()
    }).min(1),

    bulkUpdateStatus: Joi.object({
        taskIds: Joi.array()
            .items(Joi.string().uuid())
            .min(1)
            .max(100)
            .required()
            .messages({
                'array.min': 'At least one task ID is required',
                'array.max': 'Cannot update more than 100 tasks at once'
            }),
        status: Joi.string()
            .valid('assigned', 'in_progress', 'pending', 'completed', 'cancelled')
            .required()
    }),

    move: Joi.object({
        newParentId: Joi.string()
            .uuid()
            .allow(null)
            .optional()
    })
};

// Story validation schemas
const storySchemas = {
    create: Joi.object({
        title: Joi.string()
            .trim()
            .min(1)
            .max(200)
            .required()
            .messages({
                'string.min': 'Title cannot be empty',
                'string.max': 'Title cannot exceed 200 characters',
                'any.required': 'Title is required'
            }),
        description: Joi.string()
            .trim()
            .min(1)
            .max(2000)
            .required()
            .messages({
                'string.min': 'Description cannot be empty',
                'string.max': 'Description cannot exceed 2000 characters',
                'any.required': 'Description is required'
            }),
        tasks: Joi.array()
            .items(Joi.string().uuid())
            .max(50)
            .optional()
            .messages({
                'array.max': 'A story cannot have more than 50 tasks'
            }),
        priority: Joi.string()
            .valid('low', 'medium', 'high', 'critical')
            .default('medium'),
        estimatedStoryPoints: Joi.number()
            .min(0)
            .max(100)
            .optional(),
        startDate: Joi.date()
            .iso()
            .optional(),
        endDate: Joi.date()
            .iso()
            .min(Joi.ref('startDate'))
            .optional()
            .messages({
                'date.min': 'End date cannot be before start date'
            })
    }),

    update: Joi.object({
        title: Joi.string()
            .trim()
            .min(1)
            .max(200)
            .optional(),
        description: Joi.string()
            .trim()
            .min(1)
            .max(2000)
            .optional(),
        status: Joi.string()
            .valid('planning', 'in_progress', 'completed', 'cancelled')
            .optional(),
        priority: Joi.string()
            .valid('low', 'medium', 'high', 'critical')
            .optional(),
        estimatedStoryPoints: Joi.number()
            .min(0)
            .max(100)
            .optional(),
        actualStoryPoints: Joi.number()
            .min(0)
            .max(100)
            .optional(),
        startDate: Joi.date()
            .iso()
            .optional(),
        endDate: Joi.date()
            .iso()
            .optional()
    }).min(1),

    addTask: Joi.object({
        taskId: Joi.string()
            .uuid()
            .required()
            .messages({
                'string.uuid': 'Task ID must be a valid UUID',
                'any.required': 'Task ID is required'
            })
    }),

    moveTask: Joi.object({
        fromStoryId: Joi.string()
            .uuid()
            .required(),
        toStoryId: Joi.string()
            .uuid()
            .required()
    }),

    updateStatus: Joi.object({
        status: Joi.string()
            .valid('planning', 'in_progress', 'completed', 'cancelled')
            .required()
    })
};

// Query parameter validation schemas
const querySchemas = {
    pagination: Joi.object({
        page: Joi.number()
            .integer()
            .min(1)
            .default(1),
        limit: Joi.number()
            .integer()
            .min(1)
            .max(100)
            .default(10)
    }),

    taskFilters: Joi.object({
        status: Joi.string()
            .valid('assigned', 'in_progress', 'pending', 'completed', 'cancelled')
            .optional(),
        priority: Joi.string()
            .valid('low', 'medium', 'high', 'critical')
            .optional(),
        assignedUserId: Joi.string()
            .uuid()
            .optional(),
        overdue: Joi.boolean()
            .optional(),
        rootOnly: Joi.boolean()
            .optional()
    }),

    storyFilters: Joi.object({
        status: Joi.string()
            .valid('planning', 'in_progress', 'completed', 'cancelled')
            .optional(),
        priority: Joi.string()
            .valid('low', 'medium', 'high', 'critical')
            .optional()
    }),

    search: Joi.object({
        q: Joi.string()
            .trim()
            .min(2)
            .max(100)
            .required()
            .messages({
                'string.min': 'Search term must be at least 2 characters',
                'string.max': 'Search term cannot exceed 100 characters',
                'any.required': 'Search term is required'
            })
    }),

    dateRange: Joi.object({
        startDate: Joi.date()
            .iso()
            .required(),
        endDate: Joi.date()
            .iso()
            .min(Joi.ref('startDate'))
            .required()
            .messages({
                'date.min': 'End date cannot be before start date'
            })
    })
};

// Parameter validation schemas
const paramSchemas = {
    id: Joi.object({
        id: Joi.string()
            .uuid()
            .required()
            .messages({
                'string.uuid': 'ID must be a valid UUID',
                'any.required': 'ID is required'
            })
    }),

    userId: Joi.object({
        userId: Joi.string()
            .uuid()
            .required()
            .messages({
                'string.uuid': 'User ID must be a valid UUID',
                'any.required': 'User ID is required'
            })
    }),

    taskId: Joi.object({
        taskId: Joi.string()
            .uuid()
            .required()
            .messages({
                'string.uuid': 'Task ID must be a valid UUID',
                'any.required': 'Task ID is required'
            })
    }),

    storyId: Joi.object({
        storyId: Joi.string()
            .uuid()
            .required()
            .messages({
                'string.uuid': 'Story ID must be a valid UUID',
                'any.required': 'Story ID is required'
            })
    })
};

module.exports = {
    userSchemas,
    taskSchemas,
    storySchemas,
    querySchemas,
    paramSchemas
};
