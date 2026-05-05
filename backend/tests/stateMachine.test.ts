/**
 * State Machine Tests
 * Tests for WorkItem state transitions
 * Verify: legal transitions succeed, illegal transitions fail
 */

import { describe, it, expect } from 'vitest';
import { WorkItemContext } from '../src/workflow/WorkItemStateMachine';
import { WorkItemStatus } from '../src/models/workItem.prisma.ts';

describe('WorkItem State Machine', () => {
  /**
   * Test: Legal transition from OPEN to INVESTIGATING should succeed
   */
  it('should allow transition from OPEN to INVESTIGATING', () => {
    const context = new WorkItemContext('test-123', WorkItemStatus.OPEN);

    expect(() => {
      context.transitionTo(WorkItemStatus.INVESTIGATING);
    }).not.toThrow();

    expect(context.getCurrentStatus()).toBe(WorkItemStatus.INVESTIGATING);
  });

  /**
   * Test: Legal transition from INVESTIGATING to RESOLVED should succeed
   */
  it('should allow transition from INVESTIGATING to RESOLVED', () => {
    const context = new WorkItemContext(
      'test-123',
      WorkItemStatus.INVESTIGATING
    );

    expect(() => {
      context.transitionTo(WorkItemStatus.RESOLVED);
    }).not.toThrow();

    expect(context.getCurrentStatus()).toBe(WorkItemStatus.RESOLVED);
  });

  /**
   * Test: Legal transition from RESOLVED to CLOSED should succeed
   */
  it('should allow transition from RESOLVED to CLOSED', () => {
    const context = new WorkItemContext('test-123', WorkItemStatus.RESOLVED);

    expect(() => {
      context.transitionTo(WorkItemStatus.CLOSED);
    }).not.toThrow();

    expect(context.getCurrentStatus()).toBe(WorkItemStatus.CLOSED);
  });

  /**
   * Test: Illegal transition from OPEN to RESOLVED should fail
   * Must go through INVESTIGATING first
   */
  it('should reject transition from OPEN to RESOLVED', () => {
    const context = new WorkItemContext('test-123', WorkItemStatus.OPEN);

    expect(() => {
      context.transitionTo(WorkItemStatus.RESOLVED);
    }).toThrow(/Cannot transition from OPEN to RESOLVED/);
  });

  /**
   * Test: Illegal transition from OPEN to CLOSED should fail
   * Must go through INVESTIGATING and RESOLVED first
   */
  it('should reject transition from OPEN to CLOSED', () => {
    const context = new WorkItemContext('test-123', WorkItemStatus.OPEN);

    expect(() => {
      context.transitionTo(WorkItemStatus.CLOSED);
    }).toThrow(/Cannot transition from OPEN to CLOSED/);
  });

  /**
   * Test: Illegal transition from INVESTIGATING to OPEN should fail
   * Cannot go backwards
   */
  it('should reject transition from INVESTIGATING back to OPEN', () => {
    const context = new WorkItemContext(
      'test-123',
      WorkItemStatus.INVESTIGATING
    );

    expect(() => {
      context.transitionTo(WorkItemStatus.OPEN);
    }).toThrow(/Cannot transition from INVESTIGATING to OPEN/);
  });

  /**
   * Test: Cannot transition from CLOSED state
   * CLOSED is the final state
   */
  it('should reject any transition from CLOSED state', () => {
    const context = new WorkItemContext('test-123', WorkItemStatus.CLOSED);

    expect(() => {
      context.transitionTo(WorkItemStatus.OPEN);
    }).toThrow(/Cannot transition from CLOSED to OPEN/);

    expect(() => {
      context.transitionTo(WorkItemStatus.INVESTIGATING);
    }).toThrow(/Cannot transition from CLOSED to INVESTIGATING/);
  });

  /**
   * Test: Unknown status should throw error
   */
  it('should reject unknown status', () => {
    const context = new WorkItemContext('test-123', WorkItemStatus.OPEN);

    expect(() => {
      context.transitionTo('UNKNOWN_STATUS');
    }).toThrow(/Unknown status: UNKNOWN_STATUS/);
  });

  /**
   * Test: Full valid sequence of transitions
   */
  it('should allow complete valid transition sequence', () => {
    const context = new WorkItemContext('test-123', WorkItemStatus.OPEN);

    // OPEN → INVESTIGATING
    context.transitionTo(WorkItemStatus.INVESTIGATING);
    expect(context.getCurrentStatus()).toBe(WorkItemStatus.INVESTIGATING);

    // INVESTIGATING → RESOLVED
    context.transitionTo(WorkItemStatus.RESOLVED);
    expect(context.getCurrentStatus()).toBe(WorkItemStatus.RESOLVED);

    // RESOLVED → CLOSED
    context.transitionTo(WorkItemStatus.CLOSED);
    expect(context.getCurrentStatus()).toBe(WorkItemStatus.CLOSED);
  });

  /**
   * Test: Getting current status returns correct value
   */
  it('should correctly report current status', () => {
    const context = new WorkItemContext('test-123', WorkItemStatus.OPEN);
    expect(context.getCurrentStatus()).toBe(WorkItemStatus.OPEN);

    context.transitionTo(WorkItemStatus.INVESTIGATING);
    expect(context.getCurrentStatus()).toBe(WorkItemStatus.INVESTIGATING);
  });

  /**
   * Test: Invalid initial status should throw error
   */
  it('should reject invalid initial status', () => {
    expect(() => {
      new WorkItemContext('test-123', 'INVALID_STATUS');
    }).toThrow(/Unknown initial status/);
  });
});
