/**
 * Metrics Collection System
 * Tracks and reports application metrics every 5 seconds
 * Monitors signals processed, queue depth, incidents by severity, and active incidents
 */

import logger from '../config/logger';
import { getQueueDepth as getQueueDepthFromProducer } from '../queue/producer';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

interface Metrics {
  timestamp: Date;
  signalsProcessed: number;
  queueDepth: number;
  activeIncidents: number;
  p0Count: number;
  p1Count: number;
  p2Count: number;
}

/**
 * In-memory counter for signals processed in current interval
 */
let signalsInCurrentInterval = 0;

/**
 * Increments the signals counter
 * Called each time a signal is successfully enqueued
 */
export function incrementSignalCounter(): void {
  signalsInCurrentInterval += 1;
}

/**
 * Collects current metrics snapshot
 */
async function collectMetrics(): Promise<Metrics> {
  const queueDepth = await getQueueDepthFromProducer();

  // Query incident counts by severity
  const incidents = await prisma.workItem.groupBy({
    by: ['severity', 'status'],
    where: {
      status: 'OPEN', // Only count active incidents
    },
    _count: true,
  });

  let p0Count = 0;
  let p1Count = 0;
  let p2Count = 0;
  let totalIncidents = 0;

  incidents.forEach((group: any) => {
    totalIncidents += group._count;
    if (group.severity === 'P0') p0Count += group._count;
    else if (group.severity === 'P1') p1Count += group._count;
    else if (group.severity === 'P2') p2Count += group._count;
  });

  return {
    timestamp: new Date(),
    signalsProcessed: signalsInCurrentInterval,
    queueDepth,
    activeIncidents: totalIncidents,
    p0Count,
    p1Count,
    p2Count,
  };
}

/**
 * Logs metrics in structured format
 * Called every 5 seconds
 */
async function reportMetrics(): Promise<void> {
  try {
    const metrics = await collectMetrics();

    const metricsStr =
      `[METRICS] ${metrics.timestamp.toISOString()} | ` +
      `Signals/sec: ${(metrics.signalsProcessed / 5).toFixed(1)} | ` +
      `Queue depth: ${metrics.queueDepth} | ` +
      `Active incidents: ${metrics.activeIncidents} | ` +
      `P0: ${metrics.p0Count} | ` +
      `P1: ${metrics.p1Count} | ` +
      `P2: ${metrics.p2Count}`;

    console.log(metricsStr);
    logger.info(metrics, metricsStr);

    // Reset counter for next interval
    signalsInCurrentInterval = 0;
  } catch (error) {
    logger.error({ error }, 'Failed to collect and report metrics');
  }
}

let metricsInterval: any = null;

/**
 * Starts the metrics collection interval
 * Collects and logs metrics every 5 seconds
 * Should be called once during application startup
 */
export function startMetricsCollection(): void {
  if (metricsInterval) {
    logger.warn('Metrics collection already started');
    return;
  }

  // Initial collection
  reportMetrics().catch((err) => {
    logger.error({ err }, 'Initial metrics collection failed');
  });

  // Collect metrics every 5 seconds
  metricsInterval = setInterval(() => {
    reportMetrics().catch((err) => {
      logger.error({ err }, 'Metrics collection failed');
    });
  }, 5000);

  logger.info('Metrics collection started (interval: 5s)');
}

/**
 * Stops the metrics collection interval
 * Should be called during application shutdown
 */
export function stopMetricsCollection(): void {
  if (metricsInterval) {
    clearInterval(metricsInterval);
    metricsInterval = null;
    logger.info('Metrics collection stopped');
  }
}

/**
 * Closes Prisma connection used for metrics
 */
export async function disconnectMetricsPrisma(): Promise<void> {
  await prisma.$disconnect();
}
