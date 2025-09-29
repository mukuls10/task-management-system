//! Main Application starts from here, Phonepe machine coding round: Designing Task Management System

//! I have implemented the design using NodeJS (Javascript) since I am more comfortable with it, since I have used it in my previous projects. If required, I can implement the design using Java. Please let me know if you want me to implement the design using Java.

//! I have used the following technologies:
//! - NodeJS (Javascript)
//! - ExpressJS
//! - JWT
//! - Bcrypt
//! - Helmet
//! - CORS

const express = require('express');
const helmet = require('helmet');
const cors = require('cors');

// Import repositories
const UserRepository = require('./repositories/UserRepository');
const TaskRepository = require('./repositories/TaskRepository');
const StoryRepository = require('./repositories/StoryRepository');

// Import services
const UserService = require('./services/UserService');
const TaskService = require('./services/TaskService');
const StoryService = require('./services/StoryService');
const AuthService = require('./auth/AuthService');

// Import controllers
const AuthController = require('./controllers/AuthController');
const UserController = require('./controllers/UserController');
const TaskController = require('./controllers/TaskController');
const StoryController = require('./controllers/StoryController');

// Import routes
const createAuthRoutes = require('./routes/authRoutes');
const createUserRoutes = require('./routes/userRoutes');
const createTaskRoutes = require('./routes/taskRoutes');
const createStoryRoutes = require('./routes/storyRoutes');
const createUserTaskRoutes = require('./routes/userTaskRoutes');
const createTaskStoryRoutes = require('./routes/taskStoryRoutes');

// Import middleware
const {
    globalErrorHandler,
    notFoundHandler,
    requestIdMiddleware,
    requestLogger,
    securityHeaders,
    healthCheck,
    bodySizeLimitHandler,
    setupGracefulShutdown,
    createTimeoutMiddleware
} = require('./middleware/errorMiddleware');

const {
    createRateLimitMiddleware,
    createCorsMiddleware
} = require('./middleware/authMiddleware');

/**
 * Task Management System Application
 */
class TaskManagementApp {
    constructor() {
        this.app = express();
        this.server = null;
        this.connections = [];
        
        // Initialize repositories
        this.userRepository = new UserRepository();
        this.taskRepository = new TaskRepository();
        this.storyRepository = new StoryRepository();
        
        // Initialize services
        this.userService = new UserService(this.userRepository);
        this.taskService = new TaskService(this.taskRepository, this.userRepository, this.storyRepository);
        this.storyService = new StoryService(this.storyRepository, this.taskRepository, this.userRepository);
        this.authService = new AuthService(this.userRepository);
        
        // Initialize controllers
        this.authController = new AuthController(this.userService, this.authService);
        this.userController = new UserController(this.userService);
        this.taskController = new TaskController(this.taskService);
        this.storyController = new StoryController(this.storyService);
        
        this.initializeMiddleware();
        this.initializeRoutes();
        this.initializeErrorHandling();
        this.setupAppLocals();
    }

    /**
     * Initialize middleware
     */
    initializeMiddleware() {
        // Security headers
        this.app.use(helmet());
        this.app.use(securityHeaders);
        
        // CORS
        this.app.use(createCorsMiddleware({
            origin: process.env.CORS_ORIGIN || true,
            credentials: true
        }));
        
        // Request processing
        this.app.use(requestIdMiddleware);
        this.app.use(requestLogger);
        this.app.use(createTimeoutMiddleware(30000)); // 30 second timeout
        
        // Body parsing with size limits
        this.app.use(express.json({ 
            limit: '10mb',
            verify: (req, res, buf) => {
                req.rawBody = buf;
            }
        }));
        this.app.use(express.urlencoded({ 
            extended: true, 
            limit: '10mb' 
        }));
        
        // Body size limit error handler
        this.app.use(bodySizeLimitHandler);
        
        // Rate limiting
        this.app.use(createRateLimitMiddleware({
            windowMs: 15 * 60 * 1000, // 15 minutes
            maxRequests: 100, // Limit each IP to 100 requests per windowMs
            message: 'Too many requests from this IP, please try again later'
        }));
        
        // Stricter rate limiting for auth routes
        this.app.use('/api/auth', createRateLimitMiddleware({
            windowMs: 15 * 60 * 1000, // 15 minutes
            maxRequests: 20, // Limit each IP to 20 auth requests per windowMs
            message: 'Too many authentication attempts, please try again later'
        }));
    }

    /**
     * Initialize routes
     */
    initializeRoutes() {
        // Health check endpoint
        this.app.get('/health', healthCheck);
        this.app.get('/api/health', healthCheck);
        
        // API routes
        this.app.use('/api/auth', createAuthRoutes(this.authController, this.authService));
        this.app.use('/api/users', createUserRoutes(this.userController, this.authService, this.userRepository));
        this.app.use('/api/tasks', createTaskRoutes(this.taskController, this.authService, this.userRepository));
        this.app.use('/api/stories', createStoryRoutes(this.storyController, this.authService, this.userRepository));
        
        // Combined resource routes
        this.app.use('/api/users', createUserTaskRoutes(this.taskController, this.storyController, this.authService));
        this.app.use('/api/tasks', createTaskStoryRoutes(this.storyController, this.authService));
        
        // API documentation endpoint
        this.app.get('/api', (req, res) => {
            res.json({
                success: true,
                message: 'Task Management System API',
                version: '1.0.0',
                endpoints: {
                    authentication: {
                        'POST /api/auth/register': 'Register a new user',
                        'POST /api/auth/login': 'Login user',
                        'POST /api/auth/refresh': 'Refresh access token',
                        'POST /api/auth/logout': 'Logout user',
                        'GET /api/auth/me': 'Get current user profile',
                        'GET /api/auth/validate': 'Validate current session',
                        'PUT /api/auth/password': 'Change password',
                        'PUT /api/auth/profile': 'Update profile',
                        'DELETE /api/auth/account': 'Deactivate account'
                    },
                    users: {
                        'GET /api/users': 'Get all users (Admin)',
                        'GET /api/users/search': 'Search users',
                        'GET /api/users/stats': 'Get user statistics (Admin)',
                        'GET /api/users/:userId': 'Get user by ID',
                        'PUT /api/users/:userId': 'Update user',
                        'DELETE /api/users/:userId': 'Deactivate user'
                    },
                    tasks: {
                        'POST /api/tasks': 'Create task',
                        'GET /api/tasks/:taskId': 'Get task by ID',
                        'PUT /api/tasks/:taskId': 'Update task',
                        'DELETE /api/tasks/:taskId': 'Delete task',
                        'GET /api/tasks/search': 'Search tasks',
                        'GET /api/tasks/overdue': 'Get overdue tasks',
                        'GET /api/users/:userId/tasks': 'Get user tasks',
                        'GET /api/users/:userId/workload': 'Get user workload'
                    },
                    stories: {
                        'POST /api/stories': 'Create story',
                        'GET /api/stories': 'Get all stories',
                        'GET /api/stories/:storyId': 'Get story by ID',
                        'PUT /api/stories/:storyId': 'Update story',
                        'DELETE /api/stories/:storyId': 'Delete story',
                        'POST /api/stories/:storyId/tasks': 'Add task to story',
                        'DELETE /api/stories/:storyId/tasks/:taskId': 'Remove task from story'
                    }
                },
                documentation: 'Visit /api/docs for detailed API documentation',
                health: 'Visit /health for system health status'
            });
        });
        
        // Root endpoint
        this.app.get('/', (req, res) => {
            res.json({
                success: true,
                message: 'Welcome to Task Management System API',
                version: '1.0.0',
                timestamp: new Date().toISOString(),
                endpoints: {
                    api: '/api',
                    health: '/health',
                    documentation: '/api/docs'
                }
            });
        });
    }

    /**
     * Initialize error handling
     */
    initializeErrorHandling() {
        // 404 handler for undefined routes
        this.app.use(notFoundHandler);
        
        // Global error handler
        this.app.use(globalErrorHandler);
    }

    /**
     * Setup app locals for sharing instances across routes
     */
    setupAppLocals() {
        this.app.locals.userRepository = this.userRepository;
        this.app.locals.taskRepository = this.taskRepository;
        this.app.locals.storyRepository = this.storyRepository;
        this.app.locals.userService = this.userService;
        this.app.locals.taskService = this.taskService;
        this.app.locals.storyService = this.storyService;
        this.app.locals.authService = this.authService;
    }

    /**
     * Start the server
     * @param {number} port - Port number
     * @returns {Promise} Server instance
     */
    async start(port = process.env.PORT || 3000) {
        return new Promise((resolve, reject) => {
            try {
                this.server = this.app.listen(port, () => {

                    console.log(`
                    Task Management System API Server!
                    Server running on: http://localhost:${port}
                    Environment: ${process.env.NODE_ENV || 'development'}
                    API Info: http://localhost:${port}/api
                    Health Check: http://localhost:${port}/health
                        `);
                    
                    // Setup graceful shutdown
                    setupGracefulShutdown(this.server, this.connections);
                    
                    resolve(this.server);
                });

                this.server.on('error', (error) => {
                    if (error.code === 'EADDRINUSE') {
                        console.error(`Port ${port} is already in use`);
                        reject(new Error(`Port ${port} is already in use`));
                    } else {
                        console.error('Server error:', error);
                        reject(error);
                    }
                });

            } catch (error) {
                console.error('Failed to start server:', error);
                reject(error);
            }
        });
    }

    /**
     * Stop the server
     * @returns {Promise}
     */
    async stop() {
        return new Promise((resolve) => {
            if (this.server) {
                this.server.close(() => {
                    console.log('🛑 Server stopped gracefully');
                    resolve();
                });
            } else {
                resolve();
            }
        });
    }

    /**
     * Get Express app instance
     * @returns {express.Application}
     */
    getApp() {
        return this.app;
    }

    /**
     * Initialize sample data for testing
     */
    async initializeSampleData() {
        try {
            console.log('🌱 Initializing sample data...');
            
            // Create sample users
            const User = require('./models/User');
            
            const adminUser = await User.create('admin', 'admin@taskmanager.com', 'Admin123!@#');
            adminUser.isAdmin = true;
            await this.userRepository.create(adminUser);
            
            const user1 = await User.create('john_doe', 'john@example.com', 'Password123!@#');
            await this.userRepository.create(user1);
            
            const user2 = await User.create('jane_smith', 'jane@example.com', 'Password123!@#');
            await this.userRepository.create(user2);
            
            console.log('Sample users created:');
            console.log(`   - Admin: admin@taskmanager.com (password: Admin123!@#)`);
            console.log(`   - User 1: john@example.com (password: Password123!@#)`);
            console.log(`   - User 2: jane@example.com (password: Password123!@#)`);
            
            // Create sample tasks
            const { Task } = require('./models/Task');
            const { Story } = require('./models/Story');
            
            const task1 = Task.create(
                'Implement User Authentication',
                'Create login and registration functionality with JWT tokens',
                new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days from now
                user1.id
            );
            task1.setPriority('high');
            await this.taskRepository.create(task1);
            
            const task2 = Task.create(
                'Design Database Schema',
                'Create database tables for users, tasks, and stories',
                new Date(Date.now() + 5 * 24 * 60 * 60 * 1000), // 5 days from now
                user2.id
            );
            task2.setPriority('medium');
            await this.taskRepository.create(task2);
            
            // Create sample story
            const story1 = Story.create(
                'User Management System',
                'Complete user management functionality including authentication, profiles, and permissions',
                [task1.id, task2.id]
            );
            await this.storyRepository.create(story1);
            
            // Update tasks to reference the story
            await this.taskRepository.update(task1.id, { storyId: story1.id });
            await this.taskRepository.update(task2.id, { storyId: story1.id });
            
            console.log('Sample tasks and stories created');
            console.log('Sample data initialization completed!');
            
        } catch (error) {
            console.error('Failed to initialize sample data:', error.message);
        }
    }
}

// Create and start the application if this file is run directly
if (require.main === module) {
    const app = new TaskManagementApp();
    
    // Initialize sample data in development
    if (process.env.NODE_ENV !== 'production') {
        app.initializeSampleData();
    }
    
    app.start().catch(error => {
        console.error('Failed to start application:', error);
        process.exit(1);
    });
}

module.exports = TaskManagementApp;
