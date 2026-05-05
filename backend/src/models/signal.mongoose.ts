/**
 * Mongoose schema for raw signal data
 * Stores all incoming signals from monitored components
 * Signals are linked to work items through debounce logic
 */

import mongoose, { Schema, Document } from 'mongoose';

/**
 * Signal interface defines the structure of raw signal data
 * Includes component information, error details, and timing metadata
 */
export interface ISignal extends Document {
  signalId: string;
  workItemId?: string; // Optional reference to work item (set during debounce)
  componentId: string;
  componentType: string;
  errorCode: string;
  errorMessage: string;
  metadata?: Record<string, unknown>;
  timestamp: Date;
  severity: string;
}

/**
 * Mongoose schema for Signal collection
 * Indexes optimize queries for finding signals by workItemId and timestamp
 */
const signalSchema = new Schema<ISignal>(
  {
    signalId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    workItemId: {
      type: String,
      index: true,
    },
    componentId: {
      type: String,
      required: true,
      index: true,
    },
    componentType: {
      type: String,
      required: true,
    },
    errorCode: {
      type: String,
      required: true,
    },
    errorMessage: {
      type: String,
      required: true,
    },
    metadata: {
      type: Schema.Types.Mixed,
      default: {},
    },
    timestamp: {
      type: Date,
      required: true,
      default: Date.now,
      index: true,
    },
    severity: {
      type: String,
      required: true,
      enum: ['P0', 'P1', 'P2'],
    },
  },
  {
    timestamps: true,
  }
);

/**
 * Create composite index for efficient queries
 * Allows searching signals by workItemId and sorting by timestamp
 */
signalSchema.index({ workItemId: 1, timestamp: -1 });

/**
 * Signal model for MongoDB operations
 */
export const Signal = mongoose.model<ISignal>('Signal', signalSchema);
