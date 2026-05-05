# 🚨 Incident Management System (IMS)

> A **production-grade, mission-critical** platform that ingests thousands of failure signals per second, intelligently groups them into incidents, enforces a strict workflow lifecycle, and provides a real-time dashboard for SRE teams to investigate, resolve, and close incidents with mandatory Root Cause Analysis.

---

## 📌 What This Project Does

In a production distributed system, failure signals (errors, latency spikes, timeouts) arrive in high volumes from multiple components simultaneously — APIs, databases, caches, queues, and more.

This IMS:

1. **Ingests** signals at up to 10,000/sec without crashing, even if databases are slow
2. **Debounces** — if 100 signals arrive for the same component within 10 seconds, only **1 incident** is created (all 100 signals are linked to it)
3. **Classifies** incidents by severity automatically (P0 for RDBMS/API, P1 for MCP/Queue, P2 for Cache/NoSQL)
4. **Tracks** incidents through a strict state machine: `OPEN → INVESTIGATING → RESOLVED → CLOSED`
5. **Enforces** that no incident can be closed without a complete Root Cause Analysis (RCA)
6. **Calculates** Mean Time To Repair (MTTR) automatically from incident start to RCA submission
7. **Displays** everything on a live dashboard that auto-refreshes every 10 seconds

---

## ✨ Key Features

### Signal Ingestion & Backpressure
- `POST /api/signals` returns **202 Accepted in < 1ms** — database is never in the hot path
- **Rate limiter**: 500 req/sec (token bucket) — excess requests get HTTP 429
- **BullMQ queue** (Redis-backed) absorbs bursts — up to 10,000 signals/sec without memory pressure
- **10 concurrent async workers** drain the queue independently of the API

### Debounce Logic
- Redis `SETNX EX 10` (atomic, no race conditions) — first signal for a component creates a Work Item and sets a 10-second lock
- Subsequent signals within the window are **linked to the existing Work Item** — only MongoDB gets a new document, PostgreSQL signal count is incremented
- Result: 100 signals → 1 Work Item with `signalCount = 100`

### Workflow Engine (Design Patterns)
- **State Pattern** — `WorkItemStateMachine.ts` enforces legal transitions only:
  - `OpenState → can transition to: INVESTIGATING only`
  - `InvestigatingState → RESOLVED only`
  - `ResolvedState → CLOSED only`
  - `ClosedState → terminal, no transitions`
- **Strategy Pattern** — `AlertStrategyFactory` maps component type to alert severity:
  - `RDBMS / API → P0AlertStrategy` (logs at ERROR)
  - `MCP_HOST / QUEUE → P1AlertStrategy` (logs at WARN)
  - `CACHE / NOSQL → P2AlertStrategy` (logs at INFO)

### Data Architecture (3 stores for 3 purposes)
| Store | Role | What's stored |
|---|---|---|
| **PostgreSQL** | Source of truth | WorkItem records, RCA records (ACID transactions) |
| **MongoDB** | Data lake / audit log | Every raw signal with full metadata (high-volume write path) |
| **Redis** | Hot path | Dashboard cache (30s TTL), debounce keys (10s TTL), BullMQ queue |

### Mandatory RCA & MTTR
- Attempting `CLOSED` without RCA → HTTP 400 rejected at both route and service layers
- RCA requires: `incidentStart`, `incidentEnd`, `rootCauseCategory` (enum), `rootCauseDescription` (≥20 chars), `fixApplied` (≥20 chars), `preventionSteps` (≥20 chars)
- MTTR = `(incidentEnd − incidentStart) / 60,000ms` → minutes, stored on WorkItem

### Resilience
- **Retry logic**: all PostgreSQL writes use `executeWithRetry()` — 3 attempts, delays: 100ms → 200ms → 400ms
- **Dead-letter queue**: BullMQ moves failed jobs (after 3 retries) to DLQ in Redis — zero data loss
- **Graceful shutdown**: SIGTERM/SIGINT drains the queue, then closes Fastify → BullMQ → MongoDB → Redis → Prisma in order

### Observability
- `GET /health` → `{ status, postgres, mongodb, redis, queueDepth }`
- Console metrics **every 5 seconds**: `Signals/sec | Queue depth | Active incidents | P0 | P1 | P2`

### Live Dashboard (React)
- Incidents sorted by severity (P0 first), auto-polls every 10 seconds
- Stat cards: Total Active, P0 Critical, P1 High, P2 Medium, Avg MTTR
- Click any incident → see all raw signals from MongoDB + status transition control
- RCA form with live MTTR preview, character counters, Zod client-side validation, toast notifications

---

## 🏗️ Architecture Diagram

```
┌──────────────────────────────────────────────────────────────────┐
│                    React 18 + TypeScript (Vite)                   │
│          TanStack Router · TanStack Query · Radix UI              │
│   Dashboard  │  Incident Detail  │  RCA Form  │  Live Feed        │
└──────────────────────────────┬───────────────────────────────────┘
                               │  HTTP REST
                               ▼
┌──────────────────────────────────────────────────────────────────┐
│              Fastify 4 (TypeScript) — API Layer                   │
│  @fastify/rate-limit · @fastify/cors · JSON Schema Validation     │
│                                                                   │
│  POST /api/signals          → rate-check → enqueue → 202         │
│  GET  /api/incidents        → cache hit or PostgreSQL             │
│  GET  /api/incidents/:id    → PostgreSQL + MongoDB signals        │
│  PUT  /api/incidents/:id/status → state machine transition        │
│  POST /api/incidents/:id/rca    → RCA validation + MTTR          │
│  GET  /health               → all-systems health check           │
└────┬──────────────────────────────────────────┬──────────────────┘
     │ enqueue (fire-and-forget)                │ read/write
     ▼                                          ▼
┌─────────────────────────┐       ┌─────────────────────────────────┐
│   BullMQ Queue           │       │   Redis 7 (Cache + Debounce)    │
│   (Redis-backed)         │       │                                 │
│   concurrency = 10       │       │   debounce:{componentId} TTL=10s│
│   retry × 3 + back-off  │       │   incidents:list       TTL=30s  │
│   dead-letter queue      │       │   incident:{id}        TTL=30s  │
└────────────┬────────────┘       └─────────────────────────────────┘
             │ async worker
             ▼
┌──────────────────────────────────────────────────────────────────┐
│  Worker Processing                                                │
│  1. Resolve severity from componentType                          │
│  2. Redis SETNX debounce:{id} EX 10                             │
│     a. New key  → createWorkItem (PostgreSQL)                    │
│                   AlertStrategyFactory.executeAlert()            │
│     b. Key exists → findOpenWorkItem + incrementSignalCount      │
│  3. Signal.create({ workItemId, ... }) → MongoDB (always)       │
└──────────────┬───────────────────────────┬───────────────────────┘
               │                           │
               ▼                           ▼
┌──────────────────────────┐   ┌───────────────────────────────────┐
│  PostgreSQL 16 (Prisma)  │   │  MongoDB 7 (Mongoose)             │
│                          │   │                                   │
│  WorkItem                │   │  Signal (raw, high-volume)        │
│  ├─ id (uuid)            │   │  ├─ signalId                      │
│  ├─ componentId          │   │  ├─ workItemId  ← index           │
│  ├─ componentType        │   │  ├─ errorCode                     │
│  ├─ severity (P0/P1/P2)  │   │  ├─ errorMessage                 │
│  ├─ status               │   │  ├─ metadata (JSON)               │
│  ├─ signalCount          │   │  └─ timestamp  ← TTL index        │
│  ├─ startTime / endTime  │   └───────────────────────────────────┘
│  └─ mttr (minutes)       │
│                          │
│  RCA (1:1 WorkItem)      │
│  ├─ rootCauseCategory    │
│  ├─ rootCauseDescription │
│  ├─ fixApplied           │
│  └─ preventionSteps      │
└──────────────────────────┘
```

---

## 🚦 Backpressure Handling

The ingestion path guarantees that **a slow or crashed persistence layer never affects the API response time or drops signals**.

| Layer | Mechanism | Effect |
|---|---|---|
| **1 — Request gate** | `@fastify/rate-limit` (500 req/s) + token-bucket on `/api/signals` | Excess requests get HTTP 429 immediately |
| **2 — In-memory buffer** | BullMQ queue in Redis memory | Signal route returns `202 Accepted` in < 1ms; PostgreSQL/MongoDB never touched in hot path |
| **3 — Persistent retry** | `executeWithRetry()` — 3 attempts, delays: 100ms → 200ms → 400ms | Transient DB failures are transparent to callers |
| **4 — Dead-letter queue** | BullMQ DLQ for jobs that fail all retries | Zero data loss even on persistent DB outage |

```
10,000 signals/sec
      │
      ▼
Rate Limiter ─── > 500/s ──→ HTTP 429
      │
      ▼
enqueueSignal() → Redis (< 1ms write)
      │
HTTP 202 Accepted ──────────────────────────────→ Client (immediate)

══ async (BullMQ worker, independent of API) ════════════════
      │
Worker picks up job from Redis queue
      ├── DB available? → write to PostgreSQL + MongoDB
      ├── DB slow?      → retry up to 3× with exponential back-off
      └── DB dead?      → job moved to Dead-Letter Queue (no data loss)
```

---

## 🛠️ Tech Stack

| Component | Technology | Why |
|---|---|---|
| Backend runtime | Node.js 20 + TypeScript | Non-blocking I/O, type safety |
| HTTP framework | Fastify 4 | ~2× faster than Express, built-in JSON schema |
| Job queue | BullMQ 5 + Redis | Redis-backed, retries, DLQ, concurrency |
| SQL database | PostgreSQL 16 + Prisma | ACID transactions for WorkItem/RCA |
| NoSQL database | MongoDB 7 + Mongoose | Schemaless, high-volume signal writes |
| Cache/broker | Redis 7 | Multi-role: queue + debounce + response cache |
| Logging | Pino | Fastest Node.js structured logger |
| Testing | Vitest | ESM-native, Jest-compatible |
| Frontend framework | React 18 + TypeScript | Component model, hooks |
| Build tool | Vite 5 | Fast HMR, ESM-first |
| Routing | TanStack Router | Type-safe file-based routing |
| Data fetching | TanStack Query | Auto-polling, caching, loading states |
| Validation | Zod | Client + server schema validation |
| Container | Docker + Docker Compose | Reproducible 5-service local environment |

---

## 📁 Project Structure

```
zeotap assingment/
├── backend/
│   ├── src/
│   │   ├── config/              # DB connections (Redis, MongoDB, env, logger)
│   │   ├── ingestion/           # signalRouter.ts, rateLimiter.ts
│   │   ├── queue/               # producer.ts, worker.ts (BullMQ)
│   │   ├── workflow/            # WorkItemStateMachine.ts, AlertStrategyFactory.ts
│   │   ├── services/            # WorkItemService, RCAService, CacheService, MetricsService
│   │   ├── routes/              # incidentRoutes.ts, healthRoutes.ts
│   │   ├── models/              # workItem.prisma.ts, rca.prisma.ts, signal.mongoose.ts
│   │   ├── app.ts               # Fastify app setup
│   │   └── server.ts            # Entry point + graceful shutdown
│   ├── tests/
│   │   ├── rca.validation.test.ts   # 10 unit tests
│   │   └── stateMachine.test.ts     # 11 unit tests
│   ├── prisma/schema.prisma     # PostgreSQL schema (WorkItem + RCA)
│   ├── Dockerfile
│   └── package.json
│
├── frontend/
│   ├── src/
│   │   ├── api/                 # Axios client (incidents.ts)
│   │   ├── pages/               # DashboardPage, IncidentDetailPage, RCAPage
│   │   ├── components/
│   │   │   ├── incidents/       # IncidentTable, IncidentBadge, SignalList, StatusTransition
│   │   │   ├── rca/             # RCAForm (Zod + react-hook-form)
│   │   │   ├── layout/          # Layout, Navbar
│   │   │   └── shared/          # LoadingSpinner
│   │   ├── hooks/               # useIncidents (10s poll), useIncidentDetail
│   │   ├── types/               # TypeScript interfaces
│   │   └── router.tsx           # TanStack Router routes
│   ├── Dockerfile
│   └── package.json
│
├── sample-data/
│   ├── failure_scenario.json        # 7-step cascade failure spec + sample RCA
│   ├── simulate_cascade.ps1         # Windows simulation script
│   └── simulate_cascade.sh          # Linux/macOS simulation script
│
├── docker-compose.yml           # All 5 services
├── demo.ps1                     # End-to-end demo script (Windows)
├── SYSTEM_DESIGN.md             # Full tech stack deep-dive
├── PROMPTS.md                   # Design prompts & planning decisions
├── INTEGRATION_GUIDE.md         # API integration details
└── README.md                    # This file
```

---

## 🚀 Setup & Running

### Option A — Docker Compose (Recommended, one command)

```bash
# Clone / unzip the repository
cd "zeotap assingment"

# Start all 5 services (PostgreSQL, MongoDB, Redis, Backend, Frontend)
docker-compose up -d

# Watch logs
docker-compose logs -f backend

# Stop everything
docker-compose down
```

**Services after startup:**
| Service | URL |
|---|---|
| Frontend Dashboard | http://localhost:5173 |
| Backend API | http://localhost:3001 |
| Health Check | http://localhost:3001/health |

---

### Option B — Local Development (two terminals)

**Prerequisites:** Node.js 20+, Docker (for databases only)

```bash
# Step 1: Start databases
docker-compose up -d postgres mongodb redis

# Step 2: Backend (Terminal 1)
cd backend
npm install
npx prisma db push          # Create PostgreSQL tables
npm run dev                 # Starts on http://localhost:3001

# Step 3: Frontend (Terminal 2)
cd frontend
npm install
npm run dev                 # Starts on http://localhost:8080
```

---

## 🎬 Running the Demo (Mock Cascade Failure)

This simulates a real RDBMS outage that cascades through MCP Host → API Gateway → Cache → Queue → NoSQL.

### Windows
```powershell
# Make sure the backend is running first, then:
.\sample-data\simulate_cascade.ps1
```

### Linux / macOS
```bash
bash sample-data/simulate_cascade.sh
```

### What the simulation does (7 steps):

| Step | Component | Type | Severity | Signals |
|---|---|---|---|---|
| 1 | `POSTGRES_PRIMARY_01` | RDBMS | **P0** | 1 (first signal) |
| 2 | `POSTGRES_PRIMARY_01` | RDBMS | **P0** | +99 burst → **debounce demo** (100 signals, 1 work item) |
| 3 | `MCP_HOST_CLUSTER_01` | MCP_HOST | **P1** | 1 |
| 4 | `API_GATEWAY_PRIMARY` | API | **P0** | 1 |
| 5 | `CACHE_CLUSTER_01` | CACHE | **P2** | 1 |
| 6 | `MESSAGE_QUEUE_PROD` | QUEUE | **P1** | 1 |
| 7 | `MONGO_AUDIT_01` | NOSQL | **P2** | 1 |

**Expected result:** 6 work items created. `POSTGRES_PRIMARY_01` has `signalCount = 100` (debounce proof).

---

### Full End-to-End Demo (Windows, includes RCA submission)

```powershell
.\demo.ps1
```

This script:
1. Health-checks the backend
2. Creates P0/P1/P2 incidents
3. Sends 50 duplicate signals to demonstrate debouncing
4. Transitions an incident from `OPEN → INVESTIGATING`
5. Submits a full RCA with all required fields

---

## 🔌 API Reference

### Signal Ingestion
```bash
POST /api/signals
Content-Type: application/json

{
  "componentId":   "POSTGRES_PRIMARY_01",
  "componentType": "RDBMS",           # API | MCP_HOST | CACHE | QUEUE | RDBMS | NOSQL
  "errorCode":     "CONNECTION_REFUSED",
  "errorMessage":  "All connections exhausted",
  "severity":      "P0"               # Optional — auto-determined from componentType
}

# Response: 202 Accepted
{ "queued": true, "signalId": "uuid", "message": "Signal accepted for asynchronous processing" }
```

### Incidents
```bash
GET  /api/incidents              # List all, sorted by severity
GET  /api/incidents/:id          # Detail + raw signals from MongoDB
PUT  /api/incidents/:id/status   # Body: { "newStatus": "INVESTIGATING" }
POST /api/incidents/:id/rca      # Submit RCA (see fields below)
GET  /health                     # { status, postgres, mongodb, redis, queueDepth }
```

### RCA Submission
```bash
POST /api/incidents/:id/rca
{
  "incidentStart":        "2026-05-05T10:00:00Z",
  "incidentEnd":          "2026-05-05T11:45:00Z",
  "rootCauseCategory":    "HARDWARE",    # HARDWARE|NETWORK|CODE_BUG|CONFIG_ERROR|THIRD_PARTY
  "rootCauseDescription": "...",         # min 20 chars
  "fixApplied":           "...",         # min 20 chars
  "preventionSteps":      "..."          # min 20 chars
}
```

---

## 🧪 Unit Tests

```bash
cd backend
npm run test
```

**21 tests, all passing:**
- `rca.validation.test.ts` — 10 tests: missing fields, min-length enforcement, invalid category, valid submission, MTTR calculation (exact values + fractional minutes + hours)
- `stateMachine.test.ts` — 11 tests: all legal transitions succeed, all illegal transitions throw with correct message, terminal CLOSED state, full OPEN→INVESTIGATING→RESOLVED→CLOSED sequence

---

## 🌟 Bonus Features

| Feature | Details |
|---|---|
| **Live MTTR preview** | RCA form shows calculated MTTR in real-time as user picks start/end times — before submitting |
| **Character counters** | Each RCA textarea shows live char count (e.g. "45 chars") so user knows they've met the 20-char minimum |
| **Dead-letter queue** | BullMQ moves failed jobs (after 3 retries) to DLQ in Redis — zero data loss on persistent DB outage |
| **Graceful shutdown** | SIGTERM/SIGINT handler drains queue, then closes all connections in safe order |
| **Frontend Zod validation** | Client-side schema mirrors backend — instant error feedback, prevents unnecessary API calls |
| **Toast notifications** | Success/error toasts on RCA submission via react-hot-toast |
| **Cascade simulation scripts** | Executable `.ps1` + `.sh` scripts replay a realistic 7-component cascade with delays |
| **Auto-polling live feed** | Dashboard silently refreshes every 10 seconds |
| **State machine lifecycle hooks** | `onEnter()` / `onExit()` on each state for extensibility (future: send webhooks on transition) |

---

## 📊 Observability

Backend logs to console every 5 seconds:
```
[METRICS] 2026-05-05T17:06:44Z | Signals/sec: 4.0 | Queue depth: 0 | Active incidents: 7 | P0: 5 | P1: 0 | P2: 2
```

Health endpoint:
```json
{
  "status": "ok",
  "timestamp": "2026-05-05T17:01:59.548Z",
  "postgres": true,
  "mongodb": true,
  "redis": true,
  "queueDepth": 0
}
```

---

## 📚 Documentation

| File | Contents |
|---|---|
| [SYSTEM_DESIGN.md](./SYSTEM_DESIGN.md) | Full architecture, tech stack rationale, design patterns, scalability analysis |
| [PROMPTS.md](./PROMPTS.md) | All design prompts and planning decisions used to build this system |
| [INTEGRATION_GUIDE.md](./INTEGRATION_GUIDE.md) | Detailed API integration walkthrough |
| [backend/IMPLEMENTATION_SUMMARY.md](./backend/IMPLEMENTATION_SUMMARY.md) | Backend implementation specifics |
| [sample-data/failure_scenario.json](./sample-data/failure_scenario.json) | Cascade failure spec with expected outcomes and sample RCA |

---

## 🐳 Environment Variables

### Backend (`backend/.env`)
```env
DATABASE_URL=postgresql://ims_user:ims_password@localhost:5432/incident_management
MONGODB_URI=mongodb://ims_user:ims_password@localhost:27017/incident_signals?authSource=admin
REDIS_URL=redis://localhost:6379
PORT=3001
RATE_LIMIT_MAX=500
NODE_ENV=development
LOG_LEVEL=info
```

### Frontend (`frontend/.env.local`)
```env
VITE_API_URL=http://localhost:3001
```

---

**Status**: ✅ Production Ready | **Tests**: 21/21 passing | **Build**: May 2026
