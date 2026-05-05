/**
 * Signal Router
 * Fastify route handler for POST /api/signals
 * Ingests raw signals from monitored components
 * Rate limits requests and enqueues signals for processing
 */

import { FastifyRequest, FastifyReply, FastifyInstance } from 'fastify';
import { v4 as uuidv4 } from 'uuid';
import logger from '../config/logger';
import { enqueueSignal } from '../queue/producer';
import { getRateLimiter } from './rateLimiter';
import { incrementSignalCounter } from '../services/MetricsService';

/**
 * Request body interface for signal ingestion
 */
interface SignalRequest {
  componentId: string;
  componentType: string;
  errorCode: string;
  errorMessage: string;
  metadata?: Record<string, unknown>;
  severity?: string;
}

/**
 * Handler for POST /api/signals
 * Accepts incoming signals and queues them for processing
 * Returns 202 Accepted immediately without writing to database
 * Rate limiting applied: 500 requests/sec globally
 *
 * @param request - Fastify request object
 * @param reply - Fastify reply object
 */
export async function handleSignalIngestion(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  try {
    const body = request.body as SignalRequest;

    // Validate required fields
    if (
      !body.componentId ||
      !body.componentType ||
      !body.errorCode ||
      !body.errorMessage
    ) {
      logger.warn(
        { body },
        'Signal ingestion request missing required fields'
      );
      reply.status(400).send({
        error: 'Missing required fields: componentId, componentType, errorCode, errorMessage',
      });
      return;
    }

    // Check rate limit
    const rateLimiter = getRateLimiter();
    if (!rateLimiter.tryAcquire()) {
      logger.warn(
        { componentId: body.componentId },
        'Rate limit exceeded for signal ingestion'
      );
      reply.status(429).send({
        error: 'Rate limit exceeded: 500 requests/sec',
      });
      return;
    }

    // Generate unique signal ID
    const signalId = uuidv4();

    // Prepare signal for queue
    const signal = {
      signalId,
      componentId: body.componentId,
      componentType: body.componentType,
      errorCode: body.errorCode,
      errorMessage: body.errorMessage,
      metadata: body.metadata,
      severity: body.severity,
    };

    // Enqueue signal but do NOT wait for processing
    // This allows immediate response (202 Accepted)
    enqueueSignal(signal).catch((error) => {
      logger.error(
        { error, signalId },
        'Failed to enqueue signal (async)'
      );
      // Don't throw - client already got 202
    });

    // Increment throughput counter for 5-second metrics reporting
    incrementSignalCounter();

    logger.info(
      {
        signalId,
        componentId: body.componentId,
        componentType: body.componentType,
      },
      'Signal accepted for processing'
    );

    // Return 202 Accepted immediately
    reply.status(202).send({
      queued: true,
      signalId,
      message: 'Signal accepted for asynchronous processing',
    });
  } catch (error) {
    logger.error({ error }, 'Error in signal ingestion handler');
    reply.status(500).send({
      error: 'Internal server error',
    });
  }
}

/**
 * Registers signal route with Fastify application
 * @param fastify - Fastify app instance
 */
export async function registerSignalRoutes(fastify: FastifyInstance): Promise<void> {
  await fastify.post<{ Body: SignalRequest }>(
    '/api/signals',
    {
      schema: {
        body: {
          type: 'object',
          required: ['componentId', 'componentType', 'errorCode', 'errorMessage'],
          properties: {
            componentId: { type: 'string', description: 'Component identifier' },
            componentType: {
              type: 'string',
              enum: ['API', 'MCP_HOST', 'CACHE', 'QUEUE', 'RDBMS', 'NOSQL'],
              description: 'Type of component',
            },
            errorCode: { type: 'string', description: 'Error code' },
            errorMessage: { type: 'string', description: 'Error message' },
            metadata: {
              type: 'object',
              description: 'Additional metadata',
            },
            severity: {
              type: 'string',
              enum: ['P0', 'P1', 'P2'],
              description: 'Severity level (optional, auto-determined)',
            },
          },
        },
        response: {
          202: {
            type: 'object',
            properties: {
              queued: { type: 'boolean' },
              signalId: { type: 'string' },
              message: { type: 'string' },
            },
          },
        },
      },
    },
    handleSignalIngestion
  );

  logger.info('Signal ingestion routes registered');
}
