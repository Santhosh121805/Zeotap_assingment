/**
 * RCA Validation Tests
 * Tests for Root Cause Analysis validation logic
 * Verify: missing fields, minimum lengths, valid categories
 */

import { describe, it, expect } from 'vitest';
import { validateRCAInput, calculateMTTR } from '../src/services/RCAService';

describe('RCA Validation', () => {
  /**
   * Test: All required fields must be present
   * Rejects RCA submission missing any required field
   */
  it('should reject RCA with missing workItemId', () => {
    const rca = {
      workItemId: '',
      incidentStart: new Date(),
      incidentEnd: new Date(),
      rootCauseCategory: 'CODE_BUG',
      rootCauseDescription: 'Valid description with at least 20 characters',
      fixApplied: 'Valid fix description with at least 20 characters here',
      preventionSteps: 'Valid prevention steps with at least 20 characters',
    };

    expect(() => validateRCAInput(rca)).toThrow();
  });

  /**
   * Test: Missing rootCauseDescription should be rejected
   */
  it('should reject RCA with missing rootCauseDescription', () => {
    const rca = {
      workItemId: 'test-id',
      incidentStart: new Date(),
      incidentEnd: new Date(),
      rootCauseCategory: 'CODE_BUG',
      rootCauseDescription: '',
      fixApplied: 'Valid fix description with at least 20 characters here',
      preventionSteps: 'Valid prevention steps with at least 20 characters',
    };

    expect(() => validateRCAInput(rca)).toThrow();
  });

  /**
   * Test: Minimum length validation for rootCauseDescription (20 chars)
   * Should reject descriptions less than 20 characters
   */
  it('should reject rootCauseDescription below minimum length', () => {
    const rca = {
      workItemId: 'test-id',
      incidentStart: new Date(),
      incidentEnd: new Date(),
      rootCauseCategory: 'CODE_BUG',
      rootCauseDescription: 'Too short',
      fixApplied: 'Valid fix description with at least 20 characters here',
      preventionSteps: 'Valid prevention steps with at least 20 characters',
    };

    expect(() => validateRCAInput(rca)).toThrow(
      /rootCauseDescription must be at least 20 characters/
    );
  });

  /**
   * Test: Minimum length validation for fixApplied (20 chars)
   */
  it('should reject fixApplied below minimum length', () => {
    const rca = {
      workItemId: 'test-id',
      incidentStart: new Date(),
      incidentEnd: new Date(),
      rootCauseCategory: 'CODE_BUG',
      rootCauseDescription: 'Valid description with at least 20 characters',
      fixApplied: 'Short',
      preventionSteps: 'Valid prevention steps with at least 20 characters',
    };

    expect(() => validateRCAInput(rca)).toThrow(/fixApplied must be at least 20 characters/);
  });

  /**
   * Test: Minimum length validation for preventionSteps (20 chars)
   */
  it('should reject preventionSteps below minimum length', () => {
    const rca = {
      workItemId: 'test-id',
      incidentStart: new Date(),
      incidentEnd: new Date(),
      rootCauseCategory: 'CODE_BUG',
      rootCauseDescription: 'Valid description with at least 20 characters',
      fixApplied: 'Valid fix description with at least 20 characters here',
      preventionSteps: 'Too short',
    };

    expect(() => validateRCAInput(rca)).toThrow(
      /preventionSteps must be at least 20 characters/
    );
  });

  /**
   * Test: Invalid root cause category should be rejected
   */
  it('should reject invalid rootCauseCategory', () => {
    const rca = {
      workItemId: 'test-id',
      incidentStart: new Date(),
      incidentEnd: new Date(),
      rootCauseCategory: 'INVALID_CATEGORY',
      rootCauseDescription: 'Valid description with at least 20 characters',
      fixApplied: 'Valid fix description with at least 20 characters here',
      preventionSteps: 'Valid prevention steps with at least 20 characters',
    };

    expect(() => validateRCAInput(rca)).toThrow(
      /rootCauseCategory must be one of/
    );
  });

  /**
   * Test: Valid RCA input should not throw
   */
  it('should accept valid RCA input', () => {
    const rca = {
      workItemId: 'test-id',
      incidentStart: new Date(),
      incidentEnd: new Date(),
      rootCauseCategory: 'CODE_BUG',
      rootCauseDescription: 'Valid description with at least 20 characters',
      fixApplied: 'Valid fix description with at least 20 characters here',
      preventionSteps: 'Valid prevention steps with at least 20 characters',
    };

    expect(() => validateRCAInput(rca)).not.toThrow();
  });

  /**
   * Test: MTTR calculation in minutes
   * Correctly calculates time difference between start and end
   */
  it('should calculate MTTR correctly in minutes', () => {
    const start = new Date('2024-01-01T12:00:00Z');
    const end = new Date('2024-01-01T12:30:00Z');

    const mttr = calculateMTTR(start, end);

    expect(mttr).toBe(30);
  });

  /**
   * Test: MTTR calculation with fractional minutes
   */
  it('should calculate MTTR with fractional minutes', () => {
    const start = new Date('2024-01-01T12:00:00Z');
    const end = new Date('2024-01-01T12:15:30Z');

    const mttr = calculateMTTR(start, end);

    expect(mttr).toBe(15.5);
  });

  /**
   * Test: MTTR calculation with hours
   */
  it('should calculate MTTR correctly with hours', () => {
    const start = new Date('2024-01-01T12:00:00Z');
    const end = new Date('2024-01-01T14:00:00Z');

    const mttr = calculateMTTR(start, end);

    expect(mttr).toBe(120);
  });
});
