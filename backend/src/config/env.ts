/**
 * Environment configuration
 * Loads and validates environment variables required for the application
 */

import dotenv from 'dotenv';

dotenv.config();

interface Config {
  database: {
    url: string;
  };
  mongodb: {
    uri: string;
  };
  redis: {
    url: string;
  };
  port: number;
  rateLimit: {
    max: number;
  };
  nodeEnv: string;
  logLevel: string;
}

/**
 * Validates that all required environment variables are present
 * Throws an error if any critical variable is missing
 */
function validateConfig(): Config {
  const requiredVars = ['DATABASE_URL', 'MONGODB_URI', 'REDIS_URL'];
  const missing = requiredVars.filter((v) => !process.env[v]);

  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  }

  return {
    database: {
      url: process.env.DATABASE_URL || '',
    },
    mongodb: {
      uri: process.env.MONGODB_URI || '',
    },
    redis: {
      url: process.env.REDIS_URL || '',
    },
    port: parseInt(process.env.PORT || '3001', 10),
    rateLimit: {
      max: parseInt(process.env.RATE_LIMIT_MAX || '500', 10),
    },
    nodeEnv: process.env.NODE_ENV || 'development',
    logLevel: process.env.LOG_LEVEL || 'info',
  };
}

const config = validateConfig();

export default config;
