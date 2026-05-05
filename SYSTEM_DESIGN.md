# System Design & Tech Stack

> Submission Guideline §5 — *"System design of tech stack"*

---

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────┐
│                        CLIENT LAYER                                  │
│                                                                      │
│   ┌─────────────────────────────────────────────────────────────┐   │
│   │  React 18 + TypeScript  (Vite)                               │   │
│   │  TanStack Router · TanStack Query · Radix UI                │   │
│   │  Dashboard  │  Incident Detail  │  RCA Form                 │   │
│   └────────────────────────────┬────────────────────────────────┘   │
└────────────────────────────────┼────────────────────────────────────┘
                                 │  HTTP REST  (port 5173 → 3001)
                                 ▼
┌─────────────────────────────────────────────────────────────────────┐
│                        API LAYER                                     │
│                                                                      │
│   Fastify 4 (TypeScript)   ·   @fastify/cors   ·   @fastify/rate-limit│
│                                                                      │
│  POST /api/signals          ─── ingestion hot path                  │
│  GET  /api/incidents        ─── dashboard feed                      │
│  GET  /api/incidents/:id    ─── detail + signals                    │
│  PUT  /api/incidents/:id/status ─ state machine                     │
│  POST /api/incidents/:id/rca ── RCA submission                      │
│  GET  /health               ─── observability                       │
└──────────────┬──────────────────────────────┬───────────────────────┘
               │ enqueue (fire-and-forget)     │ read / write
               ▼                              ▼
┌─────────────────────────┐      ┌─────────────────────────────────────┐
│     QUEUE LAYER          │      │           CACHE LAYER               │
│                         │      │                                     │
│  BullMQ (Redis-backed)  │      │  Redis 7                           │
│  · 10 concurrent workers│      │  · debounce:{componentId} TTL=10s  │
│  · 3-attempt retry      │      │  · incidents:list TTL=30s          │
│  · exponential backoff  │      │  · incident:{id} TTL=30s           │
│  · dead letter queue    │      │  · BullMQ queue storage            │
└───────────┬─────────────┘      └─────────────────────────────────────┘
            │ process signal
            ▼
┌─────────────────────────────────────────────────────────────────────┐
│                     PROCESSING LAYER (Worker)                        │
│                                                                      │
│  1. Resolve severity from component type                             │
│  2. Check debounce key (Redis SET NX EX 10)                         │
│  3a. Key absent  → createWorkItem (PostgreSQL) + setDebounceKey     │
│                    → AlertStrategyFactory.executeAlert()             │
│  3b. Key present → findOpenWorkItem + incrementSignalCount           │
│  4. Signal.create() → MongoDB (always)                              │
└──────────────────────────────────┬──────────────────────────────────┘
                                   │
              ┌────────────────────┴────────────────────┐
              ▼                                         ▼
┌─────────────────────────┐             ┌───────────────────────────────┐
│  SOURCE OF TRUTH         │             │  DATA LAKE / AUDIT LOG        │
│                         │             │                               │
│  PostgreSQL 16           │             │  MongoDB 7                    │
│  (via Prisma ORM)        │             │  (via Mongoose)               │
│                         │             │                               │
│  WorkItem               │             │  Signal (raw)                 │
│  ├─ id (uuid)           │             │  ├─ signalId                  │
│  ├─ componentId         │             │  ├─ workItemId                │
│  ├─ componentType       │             │  ├─ componentId               │
│  ├─ severity (P0/P1/P2) │             │  ├─ componentType             │
│  ├─ status (OPEN→CLOSED)│             │  ├─ errorCode                 │
│  ├─ signalCount         │             │  ├─ errorMessage              │
│  ├─ startTime           │             │  ├─ severity                  │
│  ├─ endTime             │             │  ├─ metadata (JSON)           │
│  └─ mttr (minutes)      │             │  └─ timestamp (TTL index)     │
│                         │             │                               │
│  RCA (1:1 with WorkItem)│             │  Indexed on: workItemId       │
│  ├─ rootCauseCategory   │             │  TTL on: timestamp            │
│  ├─ rootCauseDescription│             └───────────────────────────────┘
│  ├─ fixApplied          │
│  └─ preventionSteps     │
└─────────────────────────┘
```

---

## Tech Stack Decisions

### Backend

| Component | Choice | Why |
|---|---|---|
| Runtime | **Node.js 20 LTS** | Non-blocking I/O ideal for high-throughput I/O-bound workloads; native async/await |
| Language | **TypeScript 5** | Type safety across domain models (WorkItem, RCA, Signal); IDE support; caught many bugs at compile time |
| HTTP Framework | **Fastify 4** | ~2× faster than Express; built-in JSON schema validation (ajv); native TypeScript plugin system |
| Queue | **BullMQ 5** | Production-grade Redis-backed job queue; supports concurrency, automatic retries, dead-letter queues, delayed jobs |
| ORM | **Prisma 5** | Type-safe query builder; migrations with `prisma migrate`; works well with PostgreSQL transactions |
| SQL DB | **PostgreSQL 16** | ACID transactions required for Work Item state changes and RCA creation; mature, proven |
| NoSQL DB | **MongoDB 7** | Schemaless write path for high-volume raw signals; horizontal scaling; JSON-native; TTL indexes for retention |
| Cache/Broker | **Redis 7** | Multi-role: (1) BullMQ queue storage, (2) debounce key store, (3) response cache; atomic operations |
| Logging | **Pino** | Fastest Node.js logger; structured JSON output; built-in Fastify integration |
| Testing | **Vitest** | ESM-native, fast, Jest-compatible API; used for unit tests without needing DB |

### Frontend

| Component | Choice | Why |
|---|---|---|
| Framework | **React 18** | Component model fits dashboard UI; hooks-based state management |
| Build Tool | **Vite 5** | Fast HMR; ESM-first; TypeScript out of the box |
| Routing | **TanStack Router** | Type-safe file-based routing; integrated with TanStack Query for data loading |
| Data Fetching | **TanStack Query** | Automatic caching, refetching, loading/error states; polling for live feed |
| UI Components | **Radix UI** | Accessible, unstyled primitives (Dialog, Select, etc.) |
| Styling | **Tailwind CSS** | Utility-first; fast iteration; dark theme with `gray-900` palette |
| HTTP Client | **Axios** | Interceptors for base URL and error handling |

### Infrastructure

| Component | Choice | Why |
|---|---|---|
| Containerisation | **Docker + Docker Compose** | Reproducible local environment; all 5 services in one `compose up` |
| DB Migrations | **Prisma Migrate** | Version-controlled schema changes; runs at container startup |

---

## Design Patterns

### 1. State Pattern — `WorkItemStateMachine.ts`

Implements the `OPEN → INVESTIGATING → RESOLVED → CLOSED` lifecycle.

```
IWorkItemState
├── OpenState          canTransitionTo: [INVESTIGATING]
├── InvestigatingState canTransitionTo: [RESOLVED]
├── ResolvedState      canTransitionTo: [CLOSED]
└── ClosedState        canTransitionTo: []  ← terminal
```

`WorkItemContext` holds the current state and routes `transitionTo()` calls. Each state calls `onEnter()`/`onExit()` lifecycle hooks for logging and future extensibility (e.g., sending notifications on state change).

### 2. Strategy Pattern — `AlertStrategyFactory.ts`

Decouples alert behaviour from signal processing.

```
IAlertStrategy
├── P0AlertStrategy   → logger.error()  (RDBMS, API)
├── P1AlertStrategy   → logger.warn()   (MCP_HOST, QUEUE)
└── P2AlertStrategy   → logger.info()   (CACHE, NOSQL)

AlertStrategyFactory.getStrategy(componentType) → IAlertStrategy
```

Adding a new alert channel (e.g., PagerDuty webhook) only requires implementing `IAlertStrategy` and registering it — no worker changes needed.

### 3. Repository Pattern — `WorkItemService.ts`, `RCAService.ts`

Business logic is fully separated from route handlers. Services expose typed functions; routes never touch Prisma or Mongoose directly. This makes services independently testable.

### 4. Retry with Exponential Backoff — `WorkItemService.ts`

```typescript
async function executeWithRetry<T>(op: () => Promise<T>, name: string): Promise<T>
// Attempts: 0 → 1 → 2  |  Delays: 100ms → 200ms → 400ms
```

All PostgreSQL writes go through this wrapper. Transient network hiccups or DB restarts are transparent to callers.

---

## Backpressure Handling

The system has **three layers of backpressure protection:**

### Layer 1 — Rate Limiter (request rejection)
- `@fastify/rate-limit`: 500 req/s global limit → returns HTTP 429 immediately
- Custom token-bucket `RateLimiter` class on `POST /api/signals` specifically

### Layer 2 — BullMQ Queue (in-memory absorption)
- Signal route returns `202 Accepted` **immediately** without touching any database
- Signal data goes into BullMQ (Redis memory) — sub-millisecond write
- Workers drain the queue concurrently at their own pace
- Redis can hold millions of jobs in memory, so database slowness never cascades to API callers

### Layer 3 — Worker Retry (persistence resilience)
- If PostgreSQL or MongoDB is temporarily slow/down, BullMQ retries the job 3× with exponential backoff
- After 3 failures the job moves to the dead-letter queue for inspection — no data loss

```
Signal burst (10,000/s)
       │
       ▼
Rate Limiter ─── reject over 500/s ──→ HTTP 429
       │
       ▼
Enqueue → Redis (microseconds)
       │
202 Accepted ─────────────────────────→ Client (immediate)
       │
Worker pool (async, later)
       │
       ├── DB slow? → retry 3× with backoff
       └── DB dead? → dead-letter queue (no loss)
```

---

## Data Flow for a Single Signal

```
1. Client: POST /api/signals { componentId, componentType, errorCode, ... }
2. Fastify: validate schema → check rate limit
3. signalRouter: assign signalId (UUID) → enqueue to BullMQ (fire-and-forget)
4. Route returns: 202 { queued: true, signalId }

=== Async (BullMQ Worker) ===
5. Worker picks up job
6. Determine severity from componentType
7. Redis: SETNX debounce:COMPONENT_ID 1 EX 10
   a. Key was new → createWorkItem (PostgreSQL) + alertStrategy.execute()
   b. Key existed → findOpenWorkItem + incrementSignalCount (PostgreSQL)
8. Signal.create({ workItemId, ... }) → MongoDB
9. Job marked complete
```

---

## Observability

| Signal | Mechanism | Frequency |
|---|---|---|
| Throughput (signals/sec) | `MetricsService` logs to console | Every 5 s |
| System health | `GET /health` | On demand |
| Queue depth | Included in `/health` response | On demand |
| Error events | Pino structured JSON | Real-time |
| State transitions | Pino INFO logs with workItemId | Real-time |
| Alert triggers | P0 = ERROR, P1 = WARN, P2 = INFO | Per signal |

---

## Scalability Considerations

| Concern | Current Approach | Production Path |
|---|---|---|
| Signal ingestion | Single Fastify instance | Horizontal scale behind load balancer; BullMQ shared queue is already external |
| Worker throughput | 10 concurrent workers per process | Multiple worker processes; BullMQ handles competing consumers |
| PostgreSQL writes | Single primary | Read replicas for query offload; connection pooling (PgBouncer) |
| MongoDB writes | Single node | Replica set → sharding for > 100M signals/day |
| Redis | Single instance | Redis Cluster for production HA |
| Cache invalidation | Manual on write | Event-driven (Redis Pub/Sub) for multi-instance cache coherence |
