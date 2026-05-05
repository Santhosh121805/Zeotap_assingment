/**
 * Incident Routes
 * REST API endpoints for incident management
 * GET /api/incidents - List all incidents
 * GET /api/incidents/:id - Get incident details with signals
 * PUT /api/incidents/:id/status - Update incident status
 * POST /api/incidents/:id/rca - Submit RCA for incident
 */

import { FastifyRequest, FastifyReply, FastifyInstance } from 'fastify';
import logger from '../config/logger';
import * as WorkItemService from '../services/WorkItemService';
import * as RCAService from '../services/RCAService';
import * as CacheService from '../services/CacheService';
import { Signal } from '../models/signal.mongoose';

/**
 * GET /api/incidents
 * Returns list of all work items (incidents)
 * Tries cache first, falls back to PostgreSQL on cache miss
 * Caches result for 30 seconds
 */
export async function getAllIncidents(
  _request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  try {
    // Skip cache for now - always get fresh data from DB
    // const cached = await CacheService.getIncidentsListFromCache();
    // if (cached) {
    //   logger.debug('Returning incidents list from cache');
    //   reply.send(cached);
    //   return;
    // }

    // Cache miss - query PostgreSQL
    const workItems = await WorkItemService.getAllWorkItems();

    // Log raw data for debugging
    logger.info({ rawCount: workItems.length, firstItem: JSON.stringify(workItems[0] || {}) }, 'Raw work items');

    // Convert Prisma objects to plain JSON
    const plainWorkItems = workItems.map(wi => {
      const obj: any = {
        id: wi.id,
        componentId: wi.componentId,
        componentType: wi.componentType,
        severity: wi.severity,
        status: wi.status,
        signalCount: wi.signalCount,
        startTime: wi.startTime,
        endTime: wi.endTime,
        mttr: wi.mttr,
        createdAt: wi.createdAt,
        updatedAt: wi.updatedAt,
        rca: wi.rca
      };
      return obj;
    });

    logger.info({ plainCount: plainWorkItems.length, firstPlain: JSON.stringify(plainWorkItems[0] || {}) }, 'Plain work items');

    // Don't cache for now
    // await CacheService.cacheIncidentsList(plainWorkItems);

    logger.info({ count: plainWorkItems.length }, 'Incidents returned');
    reply.send(plainWorkItems);
  } catch (error) {
    logger.error({ error }, 'Failed to get incidents list');
    reply.status(500).send({
      error: 'Failed to retrieve incidents',
    });
  }
}

/**
 * GET /api/incidents/:id
 * Returns single incident with all linked signals from MongoDB
 * Combines work item data from PostgreSQL with raw signals from MongoDB
 */
export async function getIncidentById(
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply
): Promise<void> {
  try {
    const { id } = request.params;

    // Get work item from PostgreSQL
    const workItem = await WorkItemService.getWorkItemById(id);

    // Get all signals for this work item from MongoDB
    const signals = await Signal.find({ workItemId: id }).lean();

    // Convert to plain JSON objects
    const plainWorkItem = {
      id: workItem.id,
      componentId: workItem.componentId,
      componentType: workItem.componentType,
      severity: workItem.severity,
      status: workItem.status,
      signalCount: workItem.signalCount,
      startTime: workItem.startTime,
      endTime: workItem.endTime,
      mttr: workItem.mttr,
      createdAt: workItem.createdAt,
      updatedAt: workItem.updatedAt,
      rca: workItem.rca
    };

    logger.info(
      { workItemId: id, signalCount: signals.length },
      'Incident retrieved'
    );

    reply.send({
      workItem: plainWorkItem,
      signals,
    });
  } catch (error) {
    logger.error({ error }, 'Failed to get incident');
    reply.status(404).send({
      error: 'Incident not found',
    });
  }
}

interface StatusUpdateRequest {
  newStatus: string;
}

/**
 * PUT /api/incidents/:id/status
 * Updates work item status through state machine
 * Validates transition legality
 * If newStatus = CLOSED, requires RCA to be complete
 * Invalidates cache after update
 */
export async function updateIncidentStatus(
  request: FastifyRequest<{ Params: { id: string }; Body: StatusUpdateRequest }>,
  reply: FastifyReply
): Promise<void> {
  try {
    const { id } = request.params;
    const { newStatus } = request.body;

    if (!newStatus) {
      reply.status(400).send({
        error: 'newStatus is required',
      });
      return;
    }

    // Get work item to verify RCA requirement
    const workItem = await WorkItemService.getWorkItemById(id);

    // If transitioning to CLOSED, check RCA exists
    if (newStatus === 'CLOSED') {
      if (!workItem.rca) {
        reply.status(400).send({
          error: 'Cannot close incident without RCA submission',
        });
        return;
      }
    }

    // Update status (state machine validates transition)
    await WorkItemService.updateWorkItemStatus(id, newStatus);

    // Invalidate cache
    await CacheService.invalidateIncidentCache(id);
    await CacheService.invalidateIncidentsListCache();

    // Return updated work item
    const updated = await WorkItemService.getWorkItemById(id);

    logger.info({ workItemId: id, newStatus }, 'Incident status updated');
    reply.send(updated);
  } catch (error) {
    const errorMessage = (error as Error).message;

    if (
      errorMessage.includes('Illegal transition') ||
      errorMessage.includes('Cannot close')
    ) {
      logger.warn({ error, workItemId: request.params.id }, 'Invalid status transition');
      reply.status(400).send({
        error: errorMessage,
      });
      return;
    }

    if (errorMessage.includes('not found')) {
      reply.status(404).send({
        error: 'Incident not found',
      });
      return;
    }

    logger.error({ error }, 'Failed to update incident status');
    reply.status(500).send({
      error: 'Failed to update incident status',
    });
  }
}

interface RCASubmissionRequest {
  incidentStart: string;
  incidentEnd: string;
  rootCauseCategory: string;
  rootCauseDescription: string;
  fixApplied: string;
  preventionSteps: string;
}

/**
 * POST /api/incidents/:id/rca
 * Submits Root Cause Analysis for incident
 * Validates all RCA fields and minimum lengths
 * Calculates MTTR and updates work item
 * Returns updated work item
 */
export async function submitRCA(
  request: FastifyRequest<{ Params: { id: string }; Body: RCASubmissionRequest }>,
  reply: FastifyReply
): Promise<void> {
  try {
    const { id } = request.params;
    const body = request.body;

    // Validate incident exists
    await WorkItemService.getWorkItemById(id);

    // Parse dates
    const incidentStart = new Date(body.incidentStart);
    const incidentEnd = new Date(body.incidentEnd);

    if (isNaN(incidentStart.getTime()) || isNaN(incidentEnd.getTime())) {
      reply.status(400).send({
        error: 'Invalid date format for incidentStart or incidentEnd',
      });
      return;
    }

    // Create RCA with validation
    const rca = await RCAService.createRCA({
      workItemId: id,
      incidentStart,
      incidentEnd,
      rootCauseCategory: body.rootCauseCategory,
      rootCauseDescription: body.rootCauseDescription,
      fixApplied: body.fixApplied,
      preventionSteps: body.preventionSteps,
    });

    // Invalidate caches
    await CacheService.invalidateIncidentCache(id);
    await CacheService.invalidateIncidentsListCache();

    // Return updated work item with RCA
    const updated = await WorkItemService.getWorkItemById(id);

    logger.info({ workItemId: id, rcaId: rca.id }, 'RCA submitted');
    reply.status(201).send(updated);
  } catch (error) {
    const errorMessage = (error as Error).message;

    if (errorMessage.includes('validation') || errorMessage.includes('must be')) {
      logger.warn({ error, workItemId: request.params.id }, 'RCA validation failed');
      reply.status(400).send({
        error: errorMessage,
      });
      return;
    }

    if (errorMessage.includes('not found')) {
      reply.status(404).send({
        error: 'Incident not found',
      });
      return;
    }

    logger.error({ error }, 'Failed to submit RCA');
    reply.status(500).send({
      error: 'Failed to submit RCA',
    });
  }
}

/**
 * Registers all incident routes with Fastify application
 */
export async function registerIncidentRoutes(fastify: FastifyInstance): Promise<void> {
  fastify.get(
    '/api/incidents',
    getAllIncidents
  );

  fastify.get(
    '/api/incidents/:id',
    {
      schema: {
        description: 'Get incident with signals',
        tags: ['incidents'],
        params: {
          type: 'object',
          properties: {
            id: { type: 'string' },
          },
        },
      },
    },
    getIncidentById
  );

  await fastify.put<{ Params: { id: string }; Body: StatusUpdateRequest }>(
    '/api/incidents/:id/status',
    {
      schema: {
        params: {
          type: 'object',
          properties: {
            id: { type: 'string' },
          },
        },
        body: {
          type: 'object',
          required: ['newStatus'],
          properties: {
            newStatus: {
              type: 'string',
              enum: ['OPEN', 'INVESTIGATING', 'RESOLVED', 'CLOSED'],
            },
          },
        },
      },
    },
    updateIncidentStatus
  );

  await fastify.post<{ Params: { id: string }; Body: RCASubmissionRequest }>(
    '/api/incidents/:id/rca',
    {
      schema: {
        params: {
          type: 'object',
          properties: {
            id: { type: 'string' },
          },
        },
        body: {
          type: 'object',
          required: [
            'incidentStart',
            'incidentEnd',
            'rootCauseCategory',
            'rootCauseDescription',
            'fixApplied',
            'preventionSteps',
          ],
          properties: {
            incidentStart: { type: 'string', format: 'date-time' },
            incidentEnd: { type: 'string', format: 'date-time' },
            rootCauseCategory: {
              type: 'string',
              enum: ['HARDWARE', 'NETWORK', 'CODE_BUG', 'CONFIG_ERROR', 'THIRD_PARTY'],
            },
            rootCauseDescription: { type: 'string' },
            fixApplied: { type: 'string' },
            preventionSteps: { type: 'string' },
          },
        },
      },
    },
    submitRCA
  );

  logger.info('Incident routes registered');
}
