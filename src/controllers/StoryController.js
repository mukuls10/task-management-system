const { asyncErrorHandler } = require('../middleware/errorMiddleware');

/**
 * StoryController - Handles story-related HTTP requests
 */
class StoryController {
    constructor(storyService) {
        this.storyService = storyService;
    }

    /**
     * Create a new story
     * POST /api/stories
     */
    createStory = asyncErrorHandler(async (req, res) => {
        const result = await this.storyService.createStory(req.body, req.user.id);
        
        res.status(201).json(result);
    });

    /**
     * Get story by ID
     * GET /api/stories/:storyId
     */
    getStoryById = asyncErrorHandler(async (req, res) => {
        const { storyId } = req.params;
        const result = await this.storyService.getStoryById(storyId, req.user.id);
        
        res.status(200).json(result);
    });

    /**
     * Get all stories with pagination
     * GET /api/stories
     */
    getAllStories = asyncErrorHandler(async (req, res) => {
        const { page, limit, status, priority } = req.query;
        const filters = { status, priority };
        
        const result = await this.storyService.getAllStories(
            page, 
            limit, 
            req.user.id, 
            filters
        );
        
        res.status(200).json(result);
    });

    /**
     * Update story
     * PUT /api/stories/:storyId
     */
    updateStory = asyncErrorHandler(async (req, res) => {
        const { storyId } = req.params;
        const result = await this.storyService.updateStory(storyId, req.body, req.user.id);
        
        res.status(200).json(result);
    });

    /**
     * Delete story
     * DELETE /api/stories/:storyId
     */
    deleteStory = asyncErrorHandler(async (req, res) => {
        const { storyId } = req.params;
        const { taskHandling = 'unassign' } = req.query;
        
        const result = await this.storyService.deleteStory(
            storyId, 
            req.user.id, 
            taskHandling
        );
        
        res.status(200).json(result);
    });

    /**
     * Add task to story
     * POST /api/stories/:storyId/tasks
     */
    addTaskToStory = asyncErrorHandler(async (req, res) => {
        const { storyId } = req.params;
        const { taskId } = req.body;
        
        const result = await this.storyService.addTaskToStory(
            storyId, 
            taskId, 
            req.user.id
        );
        
        res.status(200).json(result);
    });

    /**
     * Remove task from story
     * DELETE /api/stories/:storyId/tasks/:taskId
     */
    removeTaskFromStory = asyncErrorHandler(async (req, res) => {
        const { storyId, taskId } = req.params;
        
        const result = await this.storyService.removeTaskFromStory(
            storyId, 
            taskId, 
            req.user.id
        );
        
        res.status(200).json(result);
    });

    /**
     * Move task between stories
     * PUT /api/stories/move-task/:taskId
     */
    moveTaskBetweenStories = asyncErrorHandler(async (req, res) => {
        const { taskId } = req.params;
        const { fromStoryId, toStoryId } = req.body;
        
        const result = await this.storyService.moveTaskBetweenStories(
            taskId,
            fromStoryId,
            toStoryId,
            req.user.id
        );
        
        res.status(200).json(result);
    });

    /**
     * Update story status
     * PUT /api/stories/:storyId/status
     */
    updateStoryStatus = asyncErrorHandler(async (req, res) => {
        const { storyId } = req.params;
        const { status } = req.body;
        
        const result = await this.storyService.updateStoryStatus(
            storyId, 
            status, 
            req.user.id
        );
        
        res.status(200).json(result);
    });

    /**
     * Get stories for user
     * GET /api/users/:userId/stories
     */
    getStoriesForUser = asyncErrorHandler(async (req, res) => {
        const { userId } = req.params;
        const result = await this.storyService.getStoriesForUser(userId, req.user.id);
        
        res.status(200).json(result);
    });

    /**
     * Search stories
     * GET /api/stories/search
     */
    searchStories = asyncErrorHandler(async (req, res) => {
        const { q } = req.query;
        const result = await this.storyService.searchStories(q, req.user.id);
        
        res.status(200).json(result);
    });

    /**
     * Get story statistics (Admin only)
     * GET /api/stories/stats
     */
    getStoryStats = asyncErrorHandler(async (req, res) => {
        const result = await this.storyService.getStoryStats(req.user.id);
        
        res.status(200).json(result);
    });

    /**
     * Get overdue stories
     * GET /api/stories/overdue
     */
    getOverdueStories = asyncErrorHandler(async (req, res) => {
        const result = await this.storyService.getOverdueStories(req.user.id);
        
        res.status(200).json(result);
    });

    /**
     * Get stories by status
     * GET /api/stories/by-status/:status
     */
    getStoriesByStatus = asyncErrorHandler(async (req, res) => {
        const { status } = req.params;
        const storyRepository = req.app.locals.storyRepository;
        let stories = await storyRepository.findByStatus(status);
        
        // Filter stories based on user access
        const accessibleStories = [];
        for (const story of stories) {
            if (await this.storyService.hasStoryAccess(story, req.user.id)) {
                accessibleStories.push(story);
            }
        }
        
        res.status(200).json({
            success: true,
            message: `Stories with status '${status}' retrieved successfully`,
            data: accessibleStories
        });
    });

    /**
     * Get stories by priority
     * GET /api/stories/by-priority/:priority
     */
    getStoriesByPriority = asyncErrorHandler(async (req, res) => {
        const { priority } = req.params;
        const storyRepository = req.app.locals.storyRepository;
        let stories = await storyRepository.findByPriority(priority);
        
        // Filter stories based on user access
        const accessibleStories = [];
        for (const story of stories) {
            if (await this.storyService.hasStoryAccess(story, req.user.id)) {
                accessibleStories.push(story);
            }
        }
        
        res.status(200).json({
            success: true,
            message: `Stories with priority '${priority}' retrieved successfully`,
            data: accessibleStories
        });
    });

    /**
     * Get active stories (not completed or cancelled)
     * GET /api/stories/active
     */
    getActiveStories = asyncErrorHandler(async (req, res) => {
        const storyRepository = req.app.locals.storyRepository;
        let activeStories = await storyRepository.findActiveStories();
        
        // Filter stories based on user access
        const accessibleStories = [];
        for (const story of activeStories) {
            if (await this.storyService.hasStoryAccess(story, req.user.id)) {
                accessibleStories.push(story);
            }
        }
        
        res.status(200).json({
            success: true,
            message: 'Active stories retrieved successfully',
            data: accessibleStories
        });
    });

    /**
     * Get stories by date range
     * GET /api/stories/by-date
     */
    getStoriesByDateRange = asyncErrorHandler(async (req, res) => {
        const { startDate, endDate } = req.query;
        
        if (!startDate || !endDate) {
            return res.status(400).json({
                success: false,
                message: 'Start date and end date are required',
                error: {
                    code: 'MISSING_DATES',
                    details: 'Both startDate and endDate query parameters are required'
                }
            });
        }

        const storyRepository = req.app.locals.storyRepository;
        let stories = await storyRepository.findByDateRange(
            new Date(startDate),
            new Date(endDate)
        );
        
        // Filter stories based on user access
        const accessibleStories = [];
        for (const story of stories) {
            if (await this.storyService.hasStoryAccess(story, req.user.id)) {
                accessibleStories.push(story);
            }
        }
        
        res.status(200).json({
            success: true,
            message: 'Stories in date range retrieved successfully',
            data: accessibleStories
        });
    });

    /**
     * Bulk update story status (Admin only)
     * PUT /api/stories/bulk-status
     */
    bulkUpdateStoryStatus = asyncErrorHandler(async (req, res) => {
        const { storyIds, status } = req.body;
        
        // Validate input
        if (!Array.isArray(storyIds) || storyIds.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'Story IDs array is required',
                error: {
                    code: 'INVALID_INPUT',
                    details: 'storyIds must be a non-empty array'
                }
            });
        }

        if (!status) {
            return res.status(400).json({
                success: false,
                message: 'Status is required',
                error: {
                    code: 'INVALID_INPUT',
                    details: 'status field is required'
                }
            });
        }

        // Validate access to all stories
        const storyRepository = req.app.locals.storyRepository;
        const accessibleStoryIds = [];
        
        for (const storyId of storyIds) {
            const story = await storyRepository.findById(storyId);
            if (story && await this.storyService.hasStoryModifyAccess(story, req.user.id)) {
                accessibleStoryIds.push(storyId);
            }
        }

        if (accessibleStoryIds.length === 0) {
            return res.status(403).json({
                success: false,
                message: 'No accessible stories found',
                error: {
                    code: 'ACCESS_DENIED',
                    details: 'You do not have permission to modify any of the specified stories'
                }
            });
        }

        const results = await storyRepository.bulkUpdateStatus(accessibleStoryIds, status);
        
        res.status(200).json({
            success: true,
            message: 'Bulk status update completed',
            data: {
                requested: storyIds.length,
                processed: accessibleStoryIds.length,
                results
            }
        });
    });

    /**
     * Get stories containing a specific task
     * GET /api/tasks/:taskId/stories
     */
    getStoriesContainingTask = asyncErrorHandler(async (req, res) => {
        const { taskId } = req.params;
        const storyRepository = req.app.locals.storyRepository;
        let stories = await storyRepository.findStoriesContainingTask(taskId);
        
        // Filter stories based on user access
        const accessibleStories = [];
        for (const story of stories) {
            if (await this.storyService.hasStoryAccess(story, req.user.id)) {
                accessibleStories.push(story);
            }
        }
        
        res.status(200).json({
            success: true,
            message: 'Stories containing task retrieved successfully',
            data: accessibleStories
        });
    });
}

module.exports = StoryController;
