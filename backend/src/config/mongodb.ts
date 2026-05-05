/**
 * MongoDB connection configuration
 * Manages connection to MongoDB for audit logs and raw signals
 */

import mongoose from 'mongoose';
import logger from './logger';

/**
 * Initializes MongoDB connection
 * Connects to MongoDB instance using Mongoose
 */
export async function initMongoDB(uri: string): Promise<void> {
  try {
    await mongoose.connect(uri);
    logger.info('MongoDB connected successfully');
  } catch (error) {
    logger.error({ error }, 'Failed to connect to MongoDB');
    throw error;
  }
}

/**
 * Closes MongoDB connection
 * Should be called during application shutdown
 */
export async function closeMongoDB(): Promise<void> {
  try {
    await mongoose.disconnect();
    logger.info('MongoDB disconnected');
  } catch (error) {
    logger.error({ error }, 'Failed to disconnect from MongoDB');
    throw error;
  }
}

/**
 * Returns the Mongoose connection
 */
export function getMongooseConnection(): typeof mongoose {
  return mongoose;
}
