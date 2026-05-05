/**
 * Health Routes
 * Health check endpoint for monitoring
 * GET /health - Returns health status of all systems
 */

import { FastifyRequest, FastifyReply, FastifyInstance } from 'fastify';
import logger from '../config/logger';
import { getRedis } from '../config/redis';
import { PrismaClient } from '@prisma/client';
import mongoose from 'mongoose';
import { getQueueDepth } from '../queue/producer';

const prisma = new PrismaClient();

interface HealthResponse {
  status: string;
  timestamp: string;
  postgres: boolean;
  mongodb: boolean;
  redis: boolean;
  queueDepth: number;
}

/**
 * GET /health
 * Returns health status of all system components
 * Tests connectivity to PostgreSQL, MongoDB, and Redis
 * Returns queue depth for monitoring
 */
export async function getHealth(
  _request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  const health: HealthResponse = {
    status: 'ok',
    timestamp: new Date().toISOString(),
    postgres: false,
    mongodb: false,
    redis: false,
    queueDepth: 0,
  };

  try {
    // Check PostgreSQL
    try {
      await prisma.$queryRaw`SELECT 1`;
      health.postgres = true;
      logger.debug('PostgreSQL health check passed');
    } catch (error) {
      logger.warn({ error }, 'PostgreSQL health check failed');
      health.postgres = false;
    }

    // Check MongoDB
    try {
      if (mongoose.connection.readyState === 1) {
        health.mongodb = true;
        logger.debug('MongoDB health check passed');
      } else {
        logger.warn('MongoDB not ready');
        health.mongodb = false;
      }
    } catch (error) {
      logger.warn({ error }, 'MongoDB health check failed');
      health.mongodb = false;
    }

    // Check Redis
    try {
      const redis = getRedis();
      await redis.ping();
      health.redis = true;
      logger.debug('Redis health check passed');
    } catch (error) {
      logger.warn({ error }, 'Redis health check failed');
      health.redis = false;
    }

    // Get queue depth
    try {
      health.queueDepth = await getQueueDepth();
    } catch (error) {
      logger.warn({ error }, 'Failed to get queue depth');
      health.queueDepth = 0;
    }

    // Determine overall status
    const allHealthy = health.postgres && health.mongodb && health.redis;
    health.status = allHealthy ? 'ok' : 'degraded';

    logger.info(health, 'Health check performed');
    reply.send(health);
  } catch (error) {
    logger.error({ error }, 'Error in health check');
    reply.status(500).send({
      status: 'error',
      timestamp: new Date().toISOString(),
      error: 'Internal health check error',
    });
  }
}

/**
 * Registers health check routes with Fastify application
 */
export async function registerHealthRoutes(fastify: FastifyInstance): Promise<void> {
  fastify.get(
    '/health',
    {
      schema: {
        description: 'Health check endpoint',
        tags: ['system'],
        response: {
          200: {
            type: 'object',
            properties: {
              status: { type: 'string' },
              timestamp: { type: 'string' },
              postgres: { type: 'boolean' },
              mongodb: { type: 'boolean' },
              redis: { type: 'boolean' },
              queueDepth: { type: 'number' },
            },
          },
        },
      },
    },
    getHealth
  );

  logger.info('Health check routes registered');
}
