/**
 * RCAService
 * Handles Root Cause Analysis record creation and validation
 * Validates RCA submissions and ensures data integrity
 */

import { PrismaClient } from '@prisma/client';
import logger from '../config/logger';
import {
  RootCauseCategory,
  RCA_MIN_LENGTHS,
} from '../models/rca.prisma';
import { updateWorkItemWithRCA } from './WorkItemService';

const prisma = new PrismaClient();

interface RCAInput {
  workItemId: string;
  incidentStart: Date;
  incidentEnd: Date;
  rootCauseCategory: string;
  rootCauseDescription: string;
  fixApplied: string;
  preventionSteps: string;
}

/**
 * Validates RCA input fields
 * Ensures all required fields are present and meet minimum length requirements
 * Throws error if validation fails
 */
export function validateRCAInput(input: RCAInput): void {
  const errors: string[] = [];

  // Check required fields
  if (!input.workItemId) errors.push('workItemId is required');
  if (!input.incidentStart) errors.push('incidentStart is required');
  if (!input.incidentEnd) errors.push('incidentEnd is required');
  if (!input.rootCauseCategory) errors.push('rootCauseCategory is required');
  if (!input.rootCauseDescription)
    errors.push('rootCauseDescription is required');
  if (!input.fixApplied) errors.push('fixApplied is required');
  if (!input.preventionSteps) errors.push('preventionSteps is required');

  // Check minimum lengths
  if (
    input.rootCauseDescription &&
    input.rootCauseDescription.length < RCA_MIN_LENGTHS.rootCauseDescription
  ) {
    errors.push(
      `rootCauseDescription must be at least ${RCA_MIN_LENGTHS.rootCauseDescription} characters`
    );
  }

  if (
    input.fixApplied &&
    input.fixApplied.length < RCA_MIN_LENGTHS.fixApplied
  ) {
    errors.push(
      `fixApplied must be at least ${RCA_MIN_LENGTHS.fixApplied} characters`
    );
  }

  if (
    input.preventionSteps &&
    input.preventionSteps.length < RCA_MIN_LENGTHS.preventionSteps
  ) {
    errors.push(
      `preventionSteps must be at least ${RCA_MIN_LENGTHS.preventionSteps} characters`
    );
  }

  // Validate root cause category
  const validCategories = Object.values(RootCauseCategory);
  if (input.rootCauseCategory && !validCategories.includes(input.rootCauseCategory as any)) {
    errors.push(
      `rootCauseCategory must be one of: ${validCategories.join(', ')}`
    );
  }

  if (errors.length > 0) {
    const message = errors.join('; ');
    logger.warn({ errors }, 'RCA validation failed');
    throw new Error(message);
  }
}

/**
 * Calculates MTTR (Mean Time To Resolution) in minutes
 * Returns the difference between incident end and start times
 */
export function calculateMTTR(
  incidentStart: Date,
  incidentEnd: Date
): number {
  const diffMs = incidentEnd.getTime() - incidentStart.getTime();
  const diffMinutes = diffMs / (1000 * 60);
  return Math.round(diffMinutes * 100) / 100; // Round to 2 decimals
}

/**
 * Creates a new RCA record in PostgreSQL
 * Validates input, saves record, and updates work item with completion info
 */
export async function createRCA(input: RCAInput) {
  // Validate input
  validateRCAInput(input);

  try {
    // Check if RCA already exists for this work item
    const existingRCA = await prisma.rCA.findUnique({
      where: { workItemId: input.workItemId },
    });

    if (existingRCA) {
      throw new Error(
        `RCA already exists for work item ${input.workItemId}`
      );
    }

    // Create RCA record
    const rca = await prisma.rCA.create({
      data: {
        workItemId: input.workItemId,
        incidentStart: input.incidentStart,
        incidentEnd: input.incidentEnd,
        rootCauseCategory: input.rootCauseCategory,
        rootCauseDescription: input.rootCauseDescription,
        fixApplied: input.fixApplied,
        preventionSteps: input.preventionSteps,
      },
    });

    // Update work item with RCA completion data
    await updateWorkItemWithRCA(input.workItemId, input.incidentEnd);

    logger.info(
      {
        rcaId: rca.id,
        workItemId: input.workItemId,
        category: input.rootCauseCategory,
      },
      'RCA record created'
    );

    return rca;
  } catch (error) {
    logger.error({ error, workItemId: input.workItemId }, 'Failed to create RCA');
    throw error;
  }
}

/**
 * Retrieves RCA record by work item ID
 */
export async function getRCAByWorkItemId(workItemId: string) {
  try {
    const rca = await prisma.rCA.findUnique({
      where: { workItemId },
      include: { workItem: true },
    });

    return rca;
  } catch (error) {
    logger.error({ error, workItemId }, 'Failed to retrieve RCA');
    throw error;
  }
}

/**
 * Closes Prisma client connection
 */
export async function disconnectPrisma(): Promise<void> {
  await prisma.$disconnect();
}
