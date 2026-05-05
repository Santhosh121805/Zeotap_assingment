/**
 * Redis connection configuration
 * Manages connection to Redis for caching and as BullMQ broker
 */

import Redis from 'ioredis';
import logger from './logger';

let redisClient: Redis | null = null;

/**
 * Initializes Redis connection
 * Returns a singleton Redis instance for use throughout the application
 */
export function initRedis(url: string): Redis {
  try {
    redisClient = new Redis(url, {
      maxRetriesPerRequest: null,
      enableReadyCheck: false,
      enableOfflineQueue: false,
    });

    redisClient.on('error', (err: Error) => {
      logger.error({ err }, 'Redis connection error');
    });

    redisClient.on('connect', () => {
      logger.info('Redis connected successfully');
    });

    return redisClient;
  } catch (error) {
    logger.error({ error }, 'Failed to initialize Redis');
    throw error;
  }
}

/**
 * Returns the existing Redis client
 * Must call initRedis() first
 */
export function getRedis(): Redis {
  if (!redisClient) {
    throw new Error('Redis not initialized. Call initRedis() first');
  }
  return redisClient;
}

/**
 * Gracefully closes Redis connection
 */
export async function closeRedis(): Promise<void> {
  if (redisClient) {
    await redisClient.quit();
    redisClient = null;
    logger.info('Redis disconnected');
  }
}
