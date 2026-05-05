/**
 * Fastify Application Setup
 * Initializes and configures the Fastify server with all plugins and routes
 */

import Fastify, { FastifyInstance } from 'fastify';
import fastifyRateLimit from '@fastify/rate-limit';
import fastifyCors from '@fastify/cors';
import logger from './config/logger';
import { registerSignalRoutes } from './ingestion/signalRouter';
import { registerIncidentRoutes } from './routes/incidentRoutes';
import { registerHealthRoutes } from './routes/healthRoutes';
import config from './config/env';

/**
 * Creates and configures Fastify application instance
 * Sets up all plugins, routes, and error handlers
 */
export async function createApp(): Promise<FastifyInstance> {
  const fastify = Fastify({
    logger: true,
  });

  // Register CORS plugin
  await fastify.register(fastifyCors, {
    origin: '*',
  });

  // Register Fastify rate limit plugin
  // This is in addition to our custom rate limiter for signal ingestion
  await fastify.register(fastifyRateLimit, {
    max: config.rateLimit.max,
    timeWindow: '1 second',
  });

  /**
   * Global error handler for uncaught errors
   * Ensures all errors are logged and return proper HTTP responses
   */
  fastify.setErrorHandler((error: any, request: any, reply: any) => {
    logger.error(
      {
        error,
        url: request.url,
        method: request.method,
      },
      'Uncaught error in request handler'
    );

    reply.status(500).send({
      error: 'Internal server error',
      message: error.message,
    });
  });

  // Register signal ingestion routes
  await registerSignalRoutes(fastify);

  // Register incident management routes
  await registerIncidentRoutes(fastify);

  // Register health check routes
  await registerHealthRoutes(fastify);

  logger.info('Fastify application configured');
  return fastify;
}
