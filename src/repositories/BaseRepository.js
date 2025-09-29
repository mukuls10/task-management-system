/**
 * Base Repository class - Abstract base class for all repositories
 * Implements common CRUD operations and provides template for specific repositories
 */
class BaseRepository {
    constructor() {
        if (this.constructor === BaseRepository) {
            throw new Error('BaseRepository is abstract and cannot be instantiated');
        }
        this.data = new Map(); // In-memory storage (can be replaced with database)
    }

    /**
     * Create a new entity
     * @param {Object} entity - Entity to create
     * @returns {Promise<Object>} Created entity
     */
    async create(entity) {
        if (!entity || !entity.id) {
            throw new Error('Entity must have an id');
        }

        if (this.data.has(entity.id)) {
            throw new Error(`Entity with id ${entity.id} already exists`);
        }

        this.data.set(entity.id, this.cloneEntity(entity));
        return this.cloneEntity(entity);
    }

    /**
     * Find entity by ID
     * @param {string} id - Entity ID
     * @returns {Promise<Object|null>} Found entity or null
     */
    async findById(id) {
        const entity = this.data.get(id);
        return entity ? this.cloneEntity(entity) : null;
    }

    /**
     * Find all entities
     * @returns {Promise<Array>} Array of all entities
     */
    async findAll() {
        return Array.from(this.data.values()).map(entity => this.cloneEntity(entity));
    }

    /**
     * Update an entity
     * @param {string} id - Entity ID
     * @param {Object} updates - Updates to apply
     * @returns {Promise<Object|null>} Updated entity or null if not found
     */
    async update(id, updates) {
        const entity = this.data.get(id);
        if (!entity) {
            return null;
        }

        // Apply updates
        Object.keys(updates).forEach(key => {
            if (updates[key] !== undefined) {
                entity[key] = updates[key];
            }
        });

        entity.updatedAt = new Date();
        this.data.set(id, entity);
        return this.cloneEntity(entity);
    }

    /**
     * Delete an entity
     * @param {string} id - Entity ID
     * @returns {Promise<boolean>} True if deleted, false if not found
     */
    async delete(id) {
        return this.data.delete(id);
    }

    /**
     * Find entities by criteria
     * @param {Function} predicate - Function to test each entity
     * @returns {Promise<Array>} Array of matching entities
     */
    async findBy(predicate) {
        const results = [];
        for (const entity of this.data.values()) {
            if (predicate(entity)) {
                results.push(this.cloneEntity(entity));
            }
        }
        return results;
    }

    /**
     * Find first entity matching criteria
     * @param {Function} predicate - Function to test each entity
     * @returns {Promise<Object|null>} First matching entity or null
     */
    async findOneBy(predicate) {
        for (const entity of this.data.values()) {
            if (predicate(entity)) {
                return this.cloneEntity(entity);
            }
        }
        return null;
    }

    /**
     * Count entities
     * @param {Function} predicate - Optional predicate to filter entities
     * @returns {Promise<number>} Count of entities
     */
    async count(predicate = null) {
        if (!predicate) {
            return this.data.size;
        }

        let count = 0;
        for (const entity of this.data.values()) {
            if (predicate(entity)) {
                count++;
            }
        }
        return count;
    }

    /**
     * Check if entity exists
     * @param {string} id - Entity ID
     * @returns {Promise<boolean>} True if exists
     */
    async exists(id) {
        return this.data.has(id);
    }

    /**
     * Get entities with pagination
     * @param {number} page - Page number (1-based)
     * @param {number} limit - Number of entities per page
     * @param {Function} predicate - Optional filter predicate
     * @returns {Promise<Object>} Object with entities, total count, and pagination info
     */
    async findWithPagination(page = 1, limit = 10, predicate = null) {
        let entities = Array.from(this.data.values());
        
        if (predicate) {
            entities = entities.filter(predicate);
        }

        const total = entities.length;
        const totalPages = Math.ceil(total / limit);
        const offset = (page - 1) * limit;
        const paginatedEntities = entities
            .slice(offset, offset + limit)
            .map(entity => this.cloneEntity(entity));

        return {
            entities: paginatedEntities,
            pagination: {
                page,
                limit,
                total,
                totalPages,
                hasNext: page < totalPages,
                hasPrev: page > 1
            }
        };
    }

    /**
     * Clear all data (useful for testing)
     * @returns {Promise<void>}
     */
    async clear() {
        this.data.clear();
    }

    /**
     * Deep clone an entity to prevent mutation
     * @param {Object} entity - Entity to clone
     * @returns {Object} Cloned entity
     */
    cloneEntity(entity) {
        if (!entity) return entity;
        
        // For simple objects, use object spread and manual property copying
        if (typeof entity === 'object' && entity.constructor === Object) {
            const cloned = {};
            for (const key in entity) {
                if (entity.hasOwnProperty(key)) {
                    cloned[key] = entity[key];
                }
            }
            return cloned;
        }
        
        // For class instances, preserve the instance but copy properties
        const cloned = Object.create(Object.getPrototypeOf(entity));
        for (const key in entity) {
            if (entity.hasOwnProperty(key)) {
                cloned[key] = entity[key];
            }
        }
        return cloned;
    }

    /**
     * Batch operations
     * @param {Array} operations - Array of operations {type: 'create'|'update'|'delete', data: ...}
     * @returns {Promise<Array>} Results of operations
     */
    async batch(operations) {
        const results = [];
        
        for (const operation of operations) {
            try {
                let result;
                switch (operation.type) {
                    case 'create':
                        result = await this.create(operation.data);
                        break;
                    case 'update':
                        result = await this.update(operation.id, operation.data);
                        break;
                    case 'delete':
                        result = await this.delete(operation.id);
                        break;
                    default:
                        throw new Error(`Unknown operation type: ${operation.type}`);
                }
                results.push({ success: true, result });
            } catch (error) {
                results.push({ success: false, error: error.message });
            }
        }
        
        return results;
    }
}

module.exports = BaseRepository;
