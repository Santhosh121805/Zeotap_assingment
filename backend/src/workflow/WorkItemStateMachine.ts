/**
 * WorkItemStateMachine
 * Implements the State Pattern for managing work item status transitions
 * Ensures only legal transitions are allowed
 */

import logger from '../config/logger';
import { WorkItemStatus } from '../models/workItem.prisma';

/**
 * IWorkItemState interface
 * Defines the contract for all state implementations
 */
interface IWorkItemState {
  canTransitionTo(newState: string): boolean;
  onEnter(context: WorkItemContext): void;
  onExit(context: WorkItemContext): void;
}

/**
 * OpenState
 * Initial state when incident is first detected
 * Can only transition to INVESTIGATING
 */
class OpenState implements IWorkItemState {
  canTransitionTo(newState: string): boolean {
    return newState === WorkItemStatus.INVESTIGATING;
  }

  onEnter(context: WorkItemContext): void {
    logger.info({ workItemId: context.workItemId }, 'Entered OPEN state');
  }

  onExit(context: WorkItemContext): void {
    logger.debug({ workItemId: context.workItemId }, 'Exiting OPEN state');
  }
}

/**
 * InvestigatingState
 * Incident is under investigation
 * Can transition to RESOLVED or back to OPEN (edge case)
 */
class InvestigatingState implements IWorkItemState {
  canTransitionTo(newState: string): boolean {
    return newState === WorkItemStatus.RESOLVED;
  }

  onEnter(context: WorkItemContext): void {
    logger.info(
      { workItemId: context.workItemId },
      'Entered INVESTIGATING state'
    );
  }

  onExit(context: WorkItemContext): void {
    logger.debug(
      { workItemId: context.workItemId },
      'Exiting INVESTIGATING state'
    );
  }
}

/**
 * ResolvedState
 * Incident has been resolved, waiting for RCA
 * Can only transition to CLOSED (requires RCA)
 */
class ResolvedState implements IWorkItemState {
  canTransitionTo(newState: string): boolean {
    return newState === WorkItemStatus.CLOSED;
  }

  onEnter(context: WorkItemContext): void {
    logger.info({ workItemId: context.workItemId }, 'Entered RESOLVED state');
  }

  onExit(context: WorkItemContext): void {
    logger.debug({ workItemId: context.workItemId }, 'Exiting RESOLVED state');
  }
}

/**
 * ClosedState
 * Incident is closed and archived
 * Cannot transition to any other state
 */
class ClosedState implements IWorkItemState {
  canTransitionTo(newState: string): boolean {
    // No transitions allowed from CLOSED
    return false;
  }

  onEnter(context: WorkItemContext): void {
    logger.info({ workItemId: context.workItemId }, 'Entered CLOSED state');
  }

  onExit(context: WorkItemContext): void {
    logger.debug({ workItemId: context.workItemId }, 'Exiting CLOSED state');
  }
}

/**
 * WorkItemContext
 * Holds the current state and manages state transitions
 * Implements context part of the State Pattern
 */
export class WorkItemContext {
  private currentState: IWorkItemState;
  public workItemId: string;
  private stateMap: Record<string, IWorkItemState>;

  constructor(workItemId: string, initialStatus: string) {
    this.workItemId = workItemId;

    // Initialize state map
    this.stateMap = {
      [WorkItemStatus.OPEN]: new OpenState(),
      [WorkItemStatus.INVESTIGATING]: new InvestigatingState(),
      [WorkItemStatus.RESOLVED]: new ResolvedState(),
      [WorkItemStatus.CLOSED]: new ClosedState(),
    };

    // Set initial state
    this.currentState = this.stateMap[initialStatus];
    if (!this.currentState) {
      throw new Error(`Unknown initial status: ${initialStatus}`);
    }
  }

  /**
   * Retrieves the current status as a string
   */
  getCurrentStatus(): string {
    for (const [status, state] of Object.entries(this.stateMap)) {
      if (this.currentState === state) {
        return status;
      }
    }
    return WorkItemStatus.OPEN;
  }

  /**
   * Transitions to a new state if allowed
   * Validates transition legality and calls state lifecycle methods
   * Throws error if transition is not allowed
   */
  transitionTo(newStatus: string): void {
    if (!this.stateMap[newStatus]) {
      throw new Error(`Unknown status: ${newStatus}`);
    }

    if (!this.currentState.canTransitionTo(newStatus)) {
      throw new Error(
        `Cannot transition from ${this.getCurrentStatus()} to ${newStatus}`
      );
    }

    this.currentState.onExit(this);
    this.currentState = this.stateMap[newStatus];
    this.currentState.onEnter(this);

    logger.info(
      {
        workItemId: this.workItemId,
        from: this.getCurrentStatus(),
        to: newStatus,
      },
      'State transition successful'
    );
  }
}
