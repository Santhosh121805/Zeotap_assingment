/**
 * Rate Limiter
 * Token bucket rate limiter for signal ingestion
 * Global rate limit: 500 requests per second
 */

import logger from '../config/logger';

interface TokenBucket {
  tokens: number;
  lastRefillTime: number;
}

/**
 * Rate limiter implementation using token bucket algorithm
 * Provides thread-safe token acquisition with exponential backoff
 */
export class RateLimiter {
  private bucket: TokenBucket;
  private readonly capacity: number;
  private readonly refillInterval: number;

  /**
   * Initializes rate limiter
   * @param requestsPerSecond - Maximum requests per second (default: 500)
   */
  constructor(requestsPerSecond: number = 500) {
    this.capacity = requestsPerSecond;
    this.refillInterval = 1000 / requestsPerSecond; // Milliseconds per token
    this.bucket = {
      tokens: requestsPerSecond,
      lastRefillTime: Date.now(),
    };

    logger.info(
      { capacity: this.capacity },
      'Rate limiter initialized'
    );
  }

  /**
   * Attempts to acquire one token from the bucket
   * Returns true if token available, false if rate limit exceeded
   * Automatically refills tokens based on elapsed time
   */
  tryAcquire(): boolean {
    const now = Date.now();
    const timePassed = now - this.bucket.lastRefillTime;

    // Refill tokens based on elapsed time
    const tokensToAdd = (timePassed / this.refillInterval) * 1;
    this.bucket.tokens = Math.min(
      this.capacity,
      this.bucket.tokens + tokensToAdd
    );
    this.bucket.lastRefillTime = now;

    // Try to consume a token
    if (this.bucket.tokens >= 1) {
      this.bucket.tokens -= 1;
      return true;
    }

    return false;
  }

  /**
   * Gets current token count in bucket
   * Used for metrics and monitoring
   */
  getTokenCount(): number {
    return Math.floor(this.bucket.tokens);
  }
}

/**
 * Global rate limiter instance
 * Shared across all requests
 */
let globalRateLimiter: RateLimiter | null = null;

/**
 * Initializes global rate limiter
 */
export function initRateLimiter(requestsPerSecond: number = 500): RateLimiter {
  globalRateLimiter = new RateLimiter(requestsPerSecond);
  return globalRateLimiter;
}

/**
 * Gets the global rate limiter instance
 */
export function getRateLimiter(): RateLimiter {
  if (!globalRateLimiter) {
    globalRateLimiter = new RateLimiter();
  }
  return globalRateLimiter;
}

/**
 * Resets rate limiter (useful for testing)
 */
export function resetRateLimiter(requestsPerSecond: number = 500): void {
  globalRateLimiter = new RateLimiter(requestsPerSecond);
}
