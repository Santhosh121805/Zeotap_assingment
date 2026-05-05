# Incident Management System Backend

Production-grade incident management backend with TypeScript, Fastify, BullMQ, Redis, PostgreSQL, and MongoDB.

## Overview

The Incident Management System Backend is a high-performance, scalable platform for tracking, analyzing, and managing incidents across distributed systems. It features:

- **Real-time Signal Ingestion**: Accepts 500+ signals per second with token bucket rate limiting
- **Intelligent Debouncing**: Groups related signals into incidents using configurable TTL windows
- **State Machine**: Legal state transitions (OPEN → INVESTIGATING → RESOLVED → CLOSED)
- **Alert Strategies**: P0/P1/P2 severity classification and alerting based on component type
- **RCA Management**: Rich Root Cause Analysis tracking with validation and MTTR calculation
- **Caching**: Redis-backed caching with graceful degradation
- **Async Processing**: BullMQ worker for non-blocking signal processing
- **Observability**: Structured Pino logging and 5-second metrics reporting
- **Health Checks**: Multi-system health verification for all dependencies

## Tech Stack

- **Runtime**: Node.js 20 with TypeScript (strict mode)
- **Framework**: Fastify 4
- **Queue**: BullMQ 5
- **Cache & Broker**: Redis (ioredis 5)
- **Primary Database**: PostgreSQL with Prisma ORM
- **Audit Database**: MongoDB with Mongoose
- **Logging**: Pinoq logger
- **Testing**: Vitest
- **Container**: Docker with multi-stage build

## Quick Start

### Prerequisites

- Node.js 20+
- Docker & Docker Compose (for local database services)
- PostgreSQL 14+
- MongoDB 5+
- Redis 7+

### Local Development Setup

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Set up environment variables**:
   ```bash
   cp .env.example .env
   ```

3. **Start dependencies with Docker Compose**:
   ```bash
   docker-compose up -d
   ```

4. **Run Prisma migrations**:
   ```bash
   npm run prisma:generate
   npm run prisma:migrate
   ```

5. **Start development server**:
   ```bash
   npm run dev
   ```

The server will start on `http://localhost:3001`

### Docker Build & Run

```bash
# Build image
docker build -t incident-mgmt-backend:latest .

# Run container
docker run -p 3001:3001 \
  -e DATABASE_URL="postgresql://..." \
  -e MONGODB_URI="mongodb://..." \
  -e REDIS_URL="redis://..." \
  incident-mgmt-backend:latest
```

## API Endpoints

### Signal Ingestion

**POST /api/signals** — Global rate limit: 500 req/sec
```json
{
  "componentId": "API_SERVER_01",
  "componentType": "API",
  "errorCode": "500",
  "errorMessage": "Database connection timeout",
  "metadata": { "region": "us-east-1" },
  "severity": "P0"
}
```

**Response (202 Accepted)**:
```json
{
  "queued": true,
  "signalId": "uuid-here",
  "message": "Signal accepted for asynchronous processing"
}
```

### Incident Management

**GET /api/incidents** — List all incidents (cached, 30sec TTL)
```bash
curl http://localhost:3001/api/incidents
```

**GET /api/incidents/:id** — Get incident with all signals
```bash
curl http://localhost:3001/api/incidents/{workItemId}
```

**PUT /api/incidents/:id/status** — Update incident status
```bash
curl -X PUT http://localhost:3001/api/incidents/{id}/status \
  -H "Content-Type: application/json" \
  -d '{"newStatus": "INVESTIGATING"}'
```

**POST /api/incidents/:id/rca** — Submit Root Cause Analysis
```bash
curl -X POST http://localhost:3001/api/incidents/{id}/rca \
  -H "Content-Type: application/json" \
  -d '{
    "incidentStart": "2024-01-15T10:00:00Z",
    "incidentEnd": "2024-01-15T10:30:00Z",
    "rootCauseCategory": "CODE_BUG",
    "rootCauseDescription": "Race condition in cache invalidation logic causing service degradation",
    "fixApplied": "Added mutex lock to prevent concurrent cache updates",
    "preventionSteps": "Implement automated testing for concurrent scenarios"
  }'
```

### System Endpoints

**GET /health** — Health check
```bash
curl http://localhost:3001/health
```

**Response**:
```json
{
  "status": "ok",
  "timestamp": "2024-01-15T10:45:00Z",
  "postgres": true,
  "mongodb": true,
  "redis": true,
  "queueDepth": 42
}
```

## Project Structure

```
backend/
├── src/
│   ├── config/
│   │   ├── env.ts              # Environment configuration
│   │   ├── logger.ts           # Pino logger setup
│   │   ├── redis.ts            # Redis connection
│   │   └── mongodb.ts          # MongoDB connection
│   ├── ingestion/
│   │   ├── signalRouter.ts     # POST /api/signals handler
│   │   └── rateLimiter.ts      # Token bucket rate limiter
│   ├── queue/
│   │   ├── producer.ts         # Enqueue signals to BullMQ
│   │   └── worker.ts           # Process signals, debounce logic
│   ├── workflow/
│   │   ├── WorkItemStateMachine.ts      # State Pattern impl
│   │   ├── AlertStrategyFactory.ts      # Strategy Pattern impl
│   │   └── strategies/
│   │       ├── P0AlertStrategy.ts
│   │       ├── P1AlertStrategy.ts
│   │       └── P2AlertStrategy.ts
│   ├── models/
│   │   ├── workItem.prisma.ts  # Prisma schema references
│   │   ├── signal.mongoose.ts  # MongoDB Signal model
│   │   └── rca.prisma.ts       # Prisma RCA references
│   ├── services/
│   │   ├── WorkItemService.ts  # Work item CRUD + business logic
│   │   ├── RCAService.ts       # RCA validation + creation
│   │   ├── CacheService.ts     # Redis cache operations
│   │   └── MetricsService.ts   # Metrics collection
│   ├── routes/
│   │   ├── incidentRoutes.ts   # REST endpoints
│   │   └── healthRoutes.ts     # Health check
│   ├── app.ts                  # Fastify setup
│   └── server.ts               # Entry point
├── tests/
│   ├── rca.validation.test.ts  # RCA validation tests
│   └── stateMachine.test.ts    # State machine tests
├── prisma/
│   └── schema.prisma           # Prisma data model
├── Dockerfile                  # Production Docker image
├── docker-compose.yml          # Local dev dependencies
├── package.json
├── tsconfig.json
├── .eslintrc.json
└── vitest.config.ts            # Test configuration
```

## Database Schemas

### PostgreSQL — WorkItem (Incident)
- Tracks incidents across system components
- Automatic timestamping and signal counting
- References RCA records for root cause analysis

### PostgreSQL — RCA
- Root Cause Analysis records
- Linked to WorkItems via foreign key
- Tracks incident timeline, root cause, and prevention steps

### MongoDB — Signal
- Raw incoming signals from components
- Completely flexible metadata field
- Indexed for efficient queries by workItemId and timestamp

## Debounce Logic

When a signal arrives:

1. **Check debounce key** in Redis: `debounce:{componentId}`
2. **If EXISTS**: 
   - Find open WorkItem for this componentId
   - Link signal to existing incident
   - Increment signalCount
   - **NO** new incident created
3. **If NOT EXISTS**:
   - Create new WorkItem
   - Set Redis key with 10-second TTL
   - Run AlertStrategyFactory to create alert
   - Store signal linked to new WorkItem

## State Machine

Legal transitions only. Attempting illegal transitions throws error:

```
OPEN → INVESTIGATING
  ↓
INVESTIGATING → RESOLVED
  ↓
RESOLVED → CLOSED (requires RCA)
```

**Illegal transitions** (will be rejected):
- OPEN → RESOLVED (must investigate first)
- OPEN → CLOSED (must go through states)
- INVESTIGATING → OPEN (no backwards)
- CLOSED → * (terminal state)

## Alert Severity Mapping

Component type → Severity:

- **P0 (Critical)**: RDBMS, API failures → CRITICAL level logging
- **P1 (High)**: MCP_HOST, QUEUE failures → WARN level logging
- **P2 (Low)**: CACHE, NOSQL failures → INFO level logging

## Performance Characteristics

- **Signal Ingestion**: 500+ req/sec with token bucket rate limiting
- **Queue Processing**: 10 concurrent workers
- **Cache**: 30-second TTL, graceful degradation on Redis down
- **Database**: Exponential backoff retry (3 attempts) for PostgreSQL writes
- **Metrics**: Reported every 5 seconds to stdout and logger

## Observability

### Metrics (every 5 seconds)
```
[METRICS] 2024-01-15T10:45:00.123Z | Signals/sec: 125.4 | Queue depth: 42 | Active incidents: 8 | P0: 2 | P1: 3 | P2: 3
```

### Structured Logging
- Pino logger outputs JSON in production, pretty-printed in dev
- Every major operation logged with context
- Error levels for failures, debug for tracing

### Health Endpoint
- Tests PostgreSQL, MongoDB, Redis connectivity
- Returns queue depth for monitoring
- Status: `ok` (all systems up) or `degraded` (partial outage)

## Testing

Run unit tests with:
```bash
npm run test
```

With coverage:
```bash
npm run test:coverage
```

Test files use Vitest and cover:
- RCA validation (required fields, min lengths)
- State machine transitions (legal/illegal)
- MTTR calculations

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| DATABASE_URL | - | PostgreSQL connection string (**required**) |
| MONGODB_URI | - | MongoDB connection string (**required**) |
| REDIS_URL | - | Redis connection string (**required**) |
| PORT | 3001 | Server port |
| RATE_LIMIT_MAX | 500 | Max requests per second |
| NODE_ENV | development | Environment mode |
| LOG_LEVEL | info | Logging level (debug, info, warn, error) |

## Error Handling

- All DB operations use exponential backoff retry (3 attempts)
- BullMQ jobs retry 3 times before DLQ
- Redis down: graceful degradation (bypass cache, query DB)
- Invalid state transitions: rejected with 400 error
- Missing RCA on CLOSED: rejected with 400 error

## Production Deployment

1. **Docker**: Multi-stage build optimizes image size
2. **Health Checks**: Built into Dockerfile, 30s interval
3. **Migrations**: Automatic Prisma migration on container start
4. **Signals**: Proper signal handling via dumb-init
5. **Scaling**: Stateless design allows horizontal scaling with load balancer

## Contributing

- Use TypeScript strict mode
- Add tests for new features
- Follow ESLint rules
- Document complex functions with comments

## License

MIT
