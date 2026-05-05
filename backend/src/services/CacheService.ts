/**
 * CacheService
 * Manages Redis caching for frequently accessed data
 * Implements cache-aside pattern with graceful degradation
 */

import logger from '../config/logger';
import { getRedis } from '../config/redis';

const CACHE_TTL = 30; // 30 seconds

/**
 * Cache key for incidents list
 */
const INCIDENTS_CACHE_KEY = 'incidents:list';

/**
 * Cache key for individual incident
 * Pattern: incident:{workItemId}
 */
function getIncidentCacheKey(workItemId: string): string {
  return `incident:${workItemId}`;
}

/**
 * Cache key for debounce tracking
 * Pattern: debounce:{componentId}
 */
export function getDebounceKey(componentId: string): string {
  return `debounce:${componentId}`;
}

/**
 * Sets incident data in cache
 * Uses TTL for automatic expiration
 */
export async function cacheIncident(
  workItemId: string,
  data: unknown
): Promise<void> {
  try {
    const redis = getRedis();
    const key = getIncidentCacheKey(workItemId);
    await redis.setex(key, CACHE_TTL, JSON.stringify(data));
    logger.debug({ workItemId }, 'Incident cached');
  } catch (error) {
    // Graceful degradation - log error but don't throw
    logger.warn({ error, workItemId }, 'Failed to cache incident');
  }
}

/**
 * Retrieves incident data from cache
 * Returns null if not found or on error (graceful degradation)
 */
export async function getIncidentFromCache(
  workItemId: string
): Promise<unknown | null> {
  try {
    const redis = getRedis();
    const key = getIncidentCacheKey(workItemId);
    const data = await redis.get(key);

    if (!data) {
      return null;
    }

    logger.debug({ workItemId }, 'Incident retrieved from cache');
    return JSON.parse(data);
  } catch (error) {
    // Graceful degradation - return null on error
    logger.warn({ error, workItemId }, 'Failed to retrieve from cache');
    return null;
  }
}

/**
 * Caches list of all incidents
 */
export async function cacheIncidentsList(data: unknown): Promise<void> {
  try {
    const redis = getRedis();
    await redis.setex(INCIDENTS_CACHE_KEY, CACHE_TTL, JSON.stringify(data));
    logger.debug('Incidents list cached');
  } catch (error) {
    logger.warn({ error }, 'Failed to cache incidents list');
  }
}

/**
 * Retrieves cached incidents list
 */
export async function getIncidentsListFromCache(): Promise<unknown | null> {
  try {
    const redis = getRedis();
    const data = await redis.get(INCIDENTS_CACHE_KEY);

    if (!data) {
      return null;
    }

    logger.debug('Incidents list retrieved from cache');
    return JSON.parse(data);
  } catch (error) {
    logger.warn({ error }, 'Failed to retrieve incidents list from cache');
    return null;
  }
}

/**
 * Invalidates cache for specific incident
 * Called when incident is updated
 */
export async function invalidateIncidentCache(
  workItemId: string
): Promise<void> {
  try {
    const redis = getRedis();
    const key = getIncidentCacheKey(workItemId);
    await redis.del(key);
    logger.debug({ workItemId }, 'Incident cache invalidated');
  } catch (error) {
    logger.warn({ error, workItemId }, 'Failed to invalidate cache');
  }
}

/**
 * Invalidates entire incidents list cache
 * Called when new incident is created
 */
export async function invalidateIncidentsListCache(): Promise<void> {
  try {
    const redis = getRedis();
    await redis.del(INCIDENTS_CACHE_KEY);
    logger.debug('Incidents list cache invalidated');
  } catch (error) {
    logger.warn({ error }, 'Failed to invalidate incidents list cache');
  }
}

/**
 * Sets debounce key for component
 * Key expires after TTL, allowing new incident creation
 */
export async function setDebounceKey(
  componentId: string,
  ttl: number = 10
): Promise<void> {
  try {
    const redis = getRedis();
    const key = getDebounceKey(componentId);
    await redis.setex(key, ttl, '1');
    logger.debug({ componentId, ttl }, 'Debounce key set');
  } catch (error) {
    logger.warn({ error, componentId }, 'Failed to set debounce key');
  }
}

/**
 * Checks if debounce key exists (component is already being tracked)
 */
export async function hasDebounceKey(componentId: string): Promise<boolean> {
  try {
    const redis = getRedis();
    const key = getDebounceKey(componentId);
    const exists = await redis.exists(key);
    return exists === 1;
  } catch (error) {
    logger.warn({ error, componentId }, 'Failed to check debounce key');
    // On error, return false to allow signal processing to continue
    return false;
  }
}

/**
 * Gets the current queue depth for metrics
 * Counts pending jobs in BullMQ Redis structures
 */
export async function getQueueDepth(): Promise<number> {
  try {
    const redis = getRedis();
    // BullMQ uses pattern: queue_name:0, queue_name:1, queue_name:2, etc.
    const keys = await redis.keys('signal-queue:*');
    return keys.length;
  } catch (error) {
    logger.warn({ error }, 'Failed to get queue depth');
    return 0;
  }
}
