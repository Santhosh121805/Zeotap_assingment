/**
 * Application Entry Point
 * Initializes all services and starts the Fastify server
 * Handles graceful shutdown on SIGTERM/SIGINT
 */

import config from './config/env';
import logger from './config/logger';
import { initRedis, closeRedis } from './config/redis';
import { initMongoDB, closeMongoDB } from './config/mongodb';
import { createApp } from './app';
import { initQueue, closeQueue } from './queue/producer';
import { initWorker, closeWorker } from './queue/worker';
import {
  startMetricsCollection,
  stopMetricsCollection,
  disconnectMetricsPrisma,
} from './services/MetricsService';
import { disconnectPrisma as disconnectWorkItemPrisma } from './services/WorkItemService';
import { disconnectPrisma as disconnectRCAPrisma } from './services/RCAService';
import { initRateLimiter } from './ingestion/rateLimiter';

/**
 * Main startup function
 * Initializes all services in correct order
 */
async function start(): Promise<void> {
  try {
    logger.info('Starting Incident Management System Backend...');

    // Initialize Redis
    logger.info('Initializing Redis...');
    initRedis(config.redis.url);

    // Initialize MongoDB
    logger.info('Initializing MongoDB...');
    await initMongoDB(config.mongodb.uri);

    // Initialize BullMQ queue
    logger.info('Initializing BullMQ queue...');
    initQueue();

    // Initialize queue worker
    logger.info('Initializing queue worker...');
    initWorker();

    // Initialize rate limiter
    logger.info('Initializing rate limiter...');
    initRateLimiter(config.rateLimit.max);

    // Create and start Fastify app
    logger.info('Creating Fastify application...');
    const fastify = await createApp();

    // Start metrics collection
    logger.info('Starting metrics collection...');
    startMetricsCollection();

    // Start listening
    await fastify.listen({ port: config.port, host: '0.0.0.0' });

    logger.info(
      { port: config.port },
      'Incident Management System started successfully'
    );

    /**
     * Graceful shutdown handler
     * Closes all connections and services cleanly
     */
    const gracefulShutdown = async (signal: string) => {
      logger.info({ signal }, 'Received shutdown signal');

      try {
        // Stop accepting new requests
        await fastify.close();
        logger.info('Fastify server closed');

        // Stop metrics collection
        stopMetricsCollection();

        // Close worker (queue consumers)
        await closeWorker();
        logger.info('Queue worker closed');

        // Close queue (producer)
        await closeQueue();
        logger.info('Queue closed');

        // Close MongoDB
        await closeMongoDB();
        logger.info('MongoDB closed');

        // Close Redis
        await closeRedis();
        logger.info('Redis closed');

        // Disconnect Prisma clients
        await disconnectWorkItemPrisma();
        await disconnectRCAPrisma();
        await disconnectMetricsPrisma();
        logger.info('Prisma disconnected');

        logger.info('Graceful shutdown completed');
        process.exit(0);
      } catch (error) {
        logger.error({ error }, 'Error during graceful shutdown');
        process.exit(1);
      }
    };

    // Register shutdown handlers
    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
    process.on('SIGINT', () => gracefulShutdown('SIGINT'));

    // Handle uncaught exceptions
    process.on('uncaughtException', (error: any) => {
      logger.error({ error }, 'Uncaught exception');
      gracefulShutdown('uncaughtException');
    });

    process.on('unhandledRejection', (reason: any) => {
      logger.error({ reason }, 'Unhandled rejection');
      gracefulShutdown('unhandledRejection');
    });
  } catch (error) {
    logger.error({ error }, 'Failed to start application');
    process.exit(1);
  }
}

// Start the application
start().catch((error) => {
  logger.error({ error }, 'Fatal error during startup');
  process.exit(1);
});
