/**
 * Logger configuration
 * Pino logger instance used throughout the application for structured logging
 */

import pino from 'pino';
import config from './env';

/**
 * Create and export Pino logger instance
 * In development, uses pino-pretty for readable output
 * In production, outputs structured JSON logs
 */
const logger = pino({
  level: config.logLevel,
  transport:
    config.nodeEnv === 'development'
      ? {
          target: 'pino-pretty',
          options: {
            colorize: true,
            translateTime: 'SYS:standard',
            ignore: 'pid,hostname',
          },
        }
      : undefined,
});

export default logger;
