/**
 * AlertStrategy interface and implementations
 * Implements the Strategy Pattern for different alert severity levels
 * Determines how to handle incidents based on component type
 */

import logger from '../config/logger';
import { ComponentType } from '../models/workItem.prisma';

interface WorkItem {
  id: string;
  componentId: string;
  componentType: string;
  severity: string;
  startTime: Date;
}

/**
 * IAlertStrategy interface
 * Defines the contract for all alert strategy implementations
 */
export interface IAlertStrategy {
  execute(workItem: WorkItem): void;
}

/**
 * P0AlertStrategy
 * Critical alerts - RDBMS and API failures
 * Logs with CRITICAL level for immediate escalation
 */
export class P0AlertStrategy implements IAlertStrategy {
  execute(workItem: WorkItem): void {
    logger.error(
      {
        workItemId: workItem.id,
        componentId: workItem.componentId,
        componentType: workItem.componentType,
        severity: workItem.severity,
        timestamp: new Date().toISOString(),
      },
      '[ALERT-P0] CRITICAL: Primary system component failure'
    );
  }
}

/**
 * P1AlertStrategy
 * High priority alerts - MCP_HOST and QUEUE failures
 * Logs with WARN level for high priority tracking
 */
export class P1AlertStrategy implements IAlertStrategy {
  execute(workItem: WorkItem): void {
    logger.warn(
      {
        workItemId: workItem.id,
        componentId: workItem.componentId,
        componentType: workItem.componentType,
        severity: workItem.severity,
        timestamp: new Date().toISOString(),
      },
      '[ALERT-P1] HIGH: Secondary system component failure'
    );
  }
}

/**
 * P2AlertStrategy
 * Low priority alerts - CACHE and NOSQL failures
 * Logs with INFO level for monitoring
 */
export class P2AlertStrategy implements IAlertStrategy {
  execute(workItem: WorkItem): void {
    logger.info(
      {
        workItemId: workItem.id,
        componentId: workItem.componentId,
        componentType: workItem.componentType,
        severity: workItem.severity,
        timestamp: new Date().toISOString(),
      },
      '[ALERT-P2] LOW: Tertiary system component failure'
    );
  }
}

/**
 * AlertStrategyFactory
 * Factory class that determines the correct alert strategy based on component type
 * Maps component types to severity levels as per requirements
 */
export class AlertStrategyFactory {
  /**
   * Determines severity level based on component type
   * RDBMS → P0
   * API → P0
   * MCP_HOST → P1
   * QUEUE → P1
   * CACHE → P2
   * NOSQL → P2
   */
  private static getSeverityByComponentType(componentType: string): string {
    switch (componentType) {
      case ComponentType.RDBMS:
      case ComponentType.API:
        return 'P0';
      case ComponentType.MCP_HOST:
      case ComponentType.QUEUE:
        return 'P1';
      case ComponentType.CACHE:
      case ComponentType.NOSQL:
        return 'P2';
      default:
        return 'P2'; // Default to lowest priority
    }
  }

  /**
   * Gets the appropriate alert strategy for a given component type
   * Returns the strategy instance that matches the severity
   */
  static getStrategy(componentType: string): IAlertStrategy {
    const severity = this.getSeverityByComponentType(componentType);

    switch (severity) {
      case 'P0':
        return new P0AlertStrategy();
      case 'P1':
        return new P1AlertStrategy();
      case 'P2':
        return new P2AlertStrategy();
      default:
        return new P2AlertStrategy();
    }
  }

  /**
   * Executes alert for a work item based on its component type
   * Convenience method that gets strategy and calls execute
   */
  static executeAlert(workItem: WorkItem): void {
    const strategy = this.getStrategy(workItem.componentType);
    strategy.execute(workItem);
  }
}
