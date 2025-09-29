# Task Management System

A task management system built with Node.js that enables users to manage their daily tasks, subtasks, and stories within a project hierarchy. The system provides robust user authentication, task organization, and workload management capabilities.

## Features

### Core Functionality
- **User Registration**: JWT-based authentication system
- **Task Management**: Create, view, update, and delete tasks with full CRUD operations
- **Hierarchical Task**: Support for tasks, subtasks, and stories
- **User Workload Tracking**: Comprehensive workload analysis and reporting

### Advanced Features
- **Story Management**: Group related tasks into stories for better project organization
- **Task Priority**: Support for multiple priority levels (low, medium, high, critical)
- **Deadline Management**: Track due dates with overdue task identification
- **User Permissions**: Role-based access control with admin capabilities
- **Data Validation**: Comprehensive input validation and error handling
- **Logging**: Request logging and error tracking

## Architecture

The system follows a layered architecture with proper separation of concerns:

### Design Patterns Used (IMPORTANT)
- **Repository Pattern**: Data access abstraction layer
- **Service Layer Pattern**: Business logic 
- **Factory Pattern**: Object creation and dependency injection
- **Middleware Pattern**: Request processing pipeline
- **Observer Pattern**: Event-driven architecture components

### Project Structure
```
src/
├── models/          # Data models (User, Task, Story)
├── repositories/    # Data access layer
├── services/        # Business logic layer
├── controllers/     # HTTP request handlers
├── routes/          # API route definitions
├── middleware/      # Custom middleware functions
├── auth/            # Authentication services
├── validation/      # Input validation schemas
├── utils/           # Utility classes and functions
└── app.js          # Main application file
```

## API Endpoints (Important)

### Authentication
- `POST /api/auth/register` - Register a new user
- `POST /api/auth/login` - User login
- `POST /api/auth/refresh` - Refresh access token
- `POST /api/auth/logout` - User logout
- `GET /api/auth/me` - Get current user profile
- `PUT /api/auth/password` - Change password
- `PUT /api/auth/profile` - Update user profile

### Task Management
- `POST /api/tasks` - Create a new task
- `GET /api/tasks/:taskId` - Get task by ID
- `PUT /api/tasks/:taskId` - Update task
- `DELETE /api/tasks/:taskId` - Delete task
- `POST /api/tasks/:taskId/subtasks` - Create subtask
- `PUT /api/tasks/:taskId/move` - Move task in hierarchy
- `GET /api/tasks/search` - Search tasks
- `GET /api/tasks/overdue` - Get overdue tasks

### User & Workload Management
- `GET /api/users/:userId/tasks` - Get user's tasks
- `GET /api/users/:userId/workload` - Get user workload analysis
- `GET /api/users/:userId/stories` - Get user's stories

### Story Management
- `POST /api/stories` - Create a new story
- `GET /api/stories` - Get all stories
- `GET /api/stories/:storyId` - Get story by ID
- `PUT /api/stories/:storyId` - Update story
- `DELETE /api/stories/:storyId` - Delete story
- `POST /api/stories/:storyId/tasks` - Add task to story

### Installation Steps

1. **npm install**
    run `npm install`

2. **start the server**
    run `npm run start`

3. **Testing the application**
    Test out the flow with Postman or curl requests
   

### Security Features
- JWT-based authentication
- Password hashing with bcrypt
- Rate limiting on API endpoints
- Input validation and sanitization
- Security headers with Helmet.js
- CORS protection

## Workload 

The system provides comprehensive workload analysis including:

### Workload Metrics
- **Task Distribution**: Breakdown by status, priority, and type
- **Time Analysis**: Estimated vs actual hours, time estimation accuracy
- **Deadline Analysis**: Overdue tasks, upcoming deadlines, deadline distribution
- **Productivity Metrics**: Completion rates, velocity trends, efficiency metrics
- **Risk Assessment**: Priority-based risk scoring

### Workload Features
- Real-time workload calculation
- Historical trend analysis
- Workload comparison between users
- Automated recommendations
- Story contribution tracking

## Task Hierarchy Management

### Hierarchy Operations
- **Task Movement**: Move tasks between parents with dependency validation
- **Circular Dependency Prevention**: Automatic validation to prevent circular references
- **Cascade Operations**: Handle dependent items when moving tasks
- **Hierarchy Validation**: Integrity checks for task relationships

### Supported Operations
```javascript
// Create task with subtasks
const task = await taskService.createTask(taskData, userId);
const subtask = await taskService.createSubtask(task.id, subtaskData, userId);

// Move task in hierarchy
await taskService.moveTask(taskId, newParentId, userId);

// Get complete hierarchy
const hierarchy = await taskService.getTaskHierarchy(taskId, userId);
```

## Testing

### Sample Data
The system automatically creates sample data in development mode:

**Sample Users:**
- Admin: `admin@taskmanager.com` (password: `Admin123!@#`)
- User 1: `john@example.com` (password: `Password123!@#`)
- User 2: `jane@example.com` (password: `Password123!@#`)

### API Testing
Use tools like Postman, curl, or any HTTP client to test the API endpoints.

Example login request:
```bash
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "admin@taskmanager.com",
    "password": "Admin123!@#"
  }'
```

## Key Technical Decisions

### Design Patterns & Architecture
- **Repository Pattern**: Provides data access abstraction and enables easy testing
- **Service Layer**: Encapsulates business logic and enforces business rules
- **Middleware Pipeline**: Enables modular request processing and cross-cutting concerns
- **Factory Pattern**: Used for creating configured instances of services and controllers

### Data Structure Choices
- **In-Memory Storage**: Uses Map-based storage for simplicity (easily replaceable with database)
- **UUID Identifiers**: Provides unique, collision-free identifiers
- **Hierarchical References**: Uses parent-child relationships with circular dependency prevention

### Error Handling Strategy
- **Centralized Error Handling**: Global error handler with consistent error responses
- **Validation Layer**: Input validation at API boundaries with detailed error messages
- **Graceful Degradation**: System continues operating even when some components fail

### Security Measures
- **JWT Authentication**: Stateless authentication with configurable expiration
- **Password Security**: Strong password requirements with bcrypt hashing