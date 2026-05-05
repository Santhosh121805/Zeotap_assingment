# Prompts, Spec & Plans

> This document fulfils Submission Guideline §4: *"All markdowns and prompts used to create this repository should be checked in."*

---

## 1. Original Assignment Specification

The challenge was to build a **Mission-Critical Incident Management System (IMS)** with the following headline requirements:

| Area | Requirement |
|---|---|
| Ingestion | High-throughput signal ingestion, rate limiting, 10 k signals/sec burst |
| In-Memory | BullMQ queue as backpressure buffer so persistence slowness never crashes ingestion |
| Debounce | 100 signals for same component within 10 s → 1 Work Item |
| Persistence | PostgreSQL (source of truth), MongoDB (audit log/data lake), Redis (cache + queue broker) |
| Workflow | State Machine: `OPEN → INVESTIGATING → RESOLVED → CLOSED` |
| Alerting | Strategy Pattern: P0 for RDBMS/API, P1 for MCP_HOST/QUEUE, P2 for CACHE/NOSQL |
| RCA | Mandatory before `CLOSED`; validates min-length fields; calculates MTTR |
| UI | React dashboard: live feed, incident detail, RCA form |
| Resilience | Retry with exponential backoff, `/health` endpoint, throughput metrics every 5 s |
| Tests | Unit tests for RCA validation & state machine |
| Docs | README with architecture diagram, Docker Compose, backpressure explanation |

---

## 2. Architecture Planning Prompts

These were the key planning decisions made before writing code:

### 2.1 Tech Stack Selection Prompt
> *"We need a backend that handles 10 k signals/sec with sub-100 ms ingestion response. The storage layer will be slower. Choose a language, HTTP framework, queue system, and databases. Justify each choice."*

**Decision output:**
- **Node.js 20 + TypeScript** — non-blocking I/O ideal for high-throughput ingestion; type safety for complex domain models
- **Fastify** — ~2× faster than Express; built-in JSON schema validation; native TypeScript support
- **BullMQ + Redis** — proven Node.js job queue; Redis-backed so queue survives process restarts; supports concurrency, retries, delayed jobs
- **PostgreSQL + Prisma** — ACID transactions for Work Item and RCA mutations; Prisma ORM for type-safe queries and migrations
- **MongoDB + Mongoose** — schemaless, horizontally scalable write path ideal for high-volume raw signal storage; TTL indexes for retention; native JSON querying
- **Redis (second role)** — cache layer for dashboard "hot path"; debounce key store with TTL

### 2.2 Backpressure Design Prompt
> *"The persistence layer (PostgreSQL, MongoDB) can be slow or temporarily unavailable during bursts. How does the system stay responsive and not crash?"*

**Decision output → see also README §Backpressure:**
1. Signal route returns `202 Accepted` immediately and fires-and-forgets into BullMQ
2. BullMQ queue sits entirely in Redis memory — zero PostgreSQL/MongoDB involvement in the hot path
3. BullMQ worker handles retries (3 attempts, exponential backoff) so transient DB failures are invisible to callers
4. Fastify rate limiter (500 req/s) + custom token-bucket rate limiter prevent queue floods
5. Queue depth is reported in `/health` so operators can see lag

### 2.3 Debounce Logic Prompt
> *"If 100 signals arrive for CACHE_CLUSTER_01 in 10 s, only 1 Work Item must be created. How do we implement this without database locks?"*

**Decision output:**
- Use Redis `SET key EX 10 NX` (set-if-not-exists with 10-second TTL) as the debounce gate
- Key = `debounce:{componentId}`
- Worker checks key before creating Work Item; if key exists → find existing open Work Item and increment its signal count + store raw signal in MongoDB with same `workItemId`
- Atomic Redis operation eliminates race conditions between concurrent workers

### 2.4 State Machine Design Prompt
> *"Implement the OPEN → INVESTIGATING → RESOLVED → CLOSED lifecycle with the State Pattern."*

**Decision output:**
- Four concrete state classes: `OpenState`, `InvestigatingState`, `ResolvedState`, `ClosedState`
- Each implements `canTransitionTo(newState)`, `onEnter()`, `onExit()`
- `WorkItemContext` holds current state and calls lifecycle hooks on transition
- `CLOSED` state always returns `false` from `canTransitionTo` — terminal state
- Closing without RCA throws at the service layer (double-checked in route handler)

### 2.5 Alert Strategy Design Prompt
> *"Different component types need different alert behaviours. Use the Strategy Pattern."*

**Decision output:**
- `IAlertStrategy` interface with `execute(workItem)`
- Concrete strategies: `P0AlertStrategy` (logs at ERROR level), `P1AlertStrategy` (WARN), `P2AlertStrategy` (INFO)
- `AlertStrategyFactory.getStrategy(componentType)` maps component type → strategy
- Called from worker on new Work Item creation — no coupling to HTTP layer

### 2.6 RCA Validation Prompt
> *"What makes an RCA 'complete'? What validation rules should block a CLOSED transition?"*

**Decision output:**
- All 6 fields required: `incidentStart`, `incidentEnd`, `rootCauseCategory`, `rootCauseDescription`, `fixApplied`, `preventionSteps`
- Minimum character lengths: description ≥ 20 chars, fixApplied ≥ 20 chars, preventionSteps ≥ 20 chars
- `rootCauseCategory` must be one of: `HARDWARE | NETWORK | CODE_BUG | CONFIG_ERROR | THIRD_PARTY`
- MTTR = `(incidentEnd − incidentStart) / 60 000` milliseconds → minutes, rounded to 2 dp
- RCA is unique per Work Item (unique constraint in PostgreSQL)

---

## 3. Database Schema Design

### Prompt
> *"Design PostgreSQL and MongoDB schemas that separate structured Work Items from raw high-volume signals."*

### Output

**PostgreSQL (source of truth):**
```
WorkItem { id, componentId, componentType, severity, status, signalCount, startTime, endTime, mttr }
RCA      { id, workItemId (unique FK), incidentStart, incidentEnd, rootCauseCategory, rootCauseDescription, fixApplied, preventionSteps }
```

**MongoDB (data lake / audit log):**
```
Signal { signalId, workItemId, componentId, componentType, errorCode, errorMessage, severity, metadata, timestamp }
```
Indexed on `workItemId` for fast incident-detail lookups. TTL index on `timestamp` for automatic data retention.

**Redis:**
- `debounce:{componentId}` → `"1"` with 10 s TTL (atomic NX lock)
- `incidents:list` → JSON cache with 30 s TTL
- `incident:{id}` → JSON cache with 30 s TTL
- BullMQ queue data

---

## 4. Frontend Design Prompts

### 4.1 Dashboard Prompt
> *"Build a real-time incident dashboard. Show active incidents sorted by severity (P0 first). Include stat cards for total/P0/P1/P2 counts and average MTTR."*

### 4.2 Incident Detail Prompt
> *"Clicking an incident should show all raw signals from MongoDB alongside the Work Item metadata. Include a status transition control and a link to the RCA form."*

### 4.3 RCA Form Prompt
> *"Build a form with: date-time pickers for incident start/end, a dropdown for root cause category (HARDWARE, NETWORK, CODE_BUG, CONFIG_ERROR, THIRD_PARTY), and text areas for rootCauseDescription, fixApplied, preventionSteps. Validate minimum lengths before submit."*

---

## 5. Testing Strategy Prompts

> *"Write unit tests for: (a) RCA validation — missing fields, too-short fields, invalid category, valid input; (b) MTTR calculation with exact values; (c) State machine — all legal transitions succeed, all illegal transitions throw with correct message."*

Tests implemented in:
- `backend/tests/rca.validation.test.ts` — 9 test cases
- `backend/tests/stateMachine.test.ts` — 9 test cases

---

## 6. Resilience Prompts

> *"Implement retry logic for all database writes. Use exponential backoff. How many retries? What delay formula?"*

**Output:** `executeWithRetry()` generic helper in `WorkItemService.ts` — 3 attempts, delay = `2^attempt × 100ms` (100ms, 200ms, 400ms).

> *"What should /health return and when should it return 'degraded' vs 'ok'?"*

**Output:** Returns `{ status, timestamp, postgres, mongodb, redis, queueDepth }`. Status is `"degraded"` if any of the three stores is unreachable. Always returns HTTP 200 so load balancers can read the body.

---

## 7. Sample Data Design Prompt

> *"Create a realistic cascade failure scenario: RDBMS goes down first, causing MCP Host pool exhaustion, API Gateway 503s, cache miss spikes, queue consumer stalls, and NoSQL write failures. Include 100 signals for the RDBMS to demonstrate debouncing."*

**Output:** `sample-data/failure_scenario.json` + `simulate_cascade.ps1` / `simulate_cascade.sh`
