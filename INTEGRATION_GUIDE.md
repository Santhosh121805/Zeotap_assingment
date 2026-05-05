# Incident Management System - Full Stack Integration Guide

## Project Structure

```
zeotap assingment/
├── backend/                    # Node.js/TypeScript backend (Fastify)
│   ├── src/
│   ├── tests/
│   ├── prisma/
│   ├── Dockerfile
│   ├── docker-compose.yml      # Backend-only database services
│   ├── package.json
│   └── README.md
├── frontend/                   # React/TypeScript frontend (Vite)
│   ├── src/
│   │   ├── api/                # API client integration
│   │   ├── pages/              # Dashboard, IncidentDetail, RCA
│   │   ├── components/         # Radix UI + Tailwind components
│   │   └── types/              # TypeScript interfaces
│   ├── Dockerfile
│   ├── vite.config.ts
│   ├── package.json
│   └── .env.local              # Frontend environment config
└── docker-compose.yml          # Full-stack orchestration (Root level)
```

## Quick Start - Full Stack

### Option 1: Using Docker Compose (Recommended)

```bash
# From project root directory
cd "c:\Users\Santhosh S\Desktop\zeotap assingment"

# Build and start all services
docker-compose up -d

# Check services are running
docker-compose ps

# View logs
docker-compose logs -f

# Stop services
docker-compose down
```

**Services will be available at:**
- Frontend: http://localhost:5173
- Backend API: http://localhost:3001
- PostgreSQL: localhost:5432
- MongoDB: localhost:27017
- Redis: localhost:6379

### Option 2: Local Development (Without Docker)

#### Backend Setup

```bash
cd backend

# Install dependencies
npm install

# Set up environment
cp .env.example .env

# Update .env with local database URLs
# DATABASE_URL=postgresql://user:password@localhost:5432/incident_management
# MONGODB_URI=mongodb://localhost:27017/incident_signals
# REDIS_URL=redis://localhost:6379

# Run database services with local docker-compose
docker-compose up -d

# Run Prisma migrations
npm run prisma:generate
npm run prisma:migrate

# Start backend server
npm run dev
```

Backend will be available at: http://localhost:3001

#### Frontend Setup

```bash
cd frontend

# Install dependencies
npm install

# Environment is already configured in .env.local
# VITE_API_URL=http://localhost:3001

# Start frontend dev server
npm run dev
```

Frontend will be available at: http://localhost:5173

## Integration Points

### Backend → Frontend API Contract

The frontend makes calls to the backend API endpoints:

**1. Signal Ingestion (Testing Only)**
- Endpoint: `POST /api/signals`
- Frontend doesn't call this; used for testing via curl
- Returns: 202 Accepted with signalId

**2. List Incidents**
- Endpoint: `GET /api/incidents`
- Called by: Dashboard page
- Returns: Array of WorkItems sorted by severity
- Cached in Redis for 30 seconds

**3. Get Incident Details**
- Endpoint: `GET /api/incidents/:id`
- Called by: Incident Detail page
- Returns: WorkItem + all linked Signals from MongoDB

**4. Update Incident Status**
- Endpoint: `PUT /api/incidents/:id/status`
- Called by: Incident Detail page status buttons
- Request: `{ newStatus: "INVESTIGATING" | "RESOLVED" | "CLOSED" }`
- Returns: Updated WorkItem

**5. Submit RCA (Root Cause Analysis)**
- Endpoint: `POST /api/incidents/:id/rca`
- Called by: RCA submission page
- Request: Requires all RCA fields (min 20 chars each)
- Returns: Updated WorkItem with RCA data

**6. Health Check**
- Endpoint: `GET /health`
- Called by: Frontend on startup (optional)
- Returns: System health status

### Environment Configuration

**Backend (.env)**
```
DATABASE_URL=postgresql://ims_user:ims_password@postgres:5432/incident_management
MONGODB_URI=mongodb://ims_user:ims_password@mongodb:27017/incident_signals?authSource=admin
REDIS_URL=redis://redis:6379
PORT=3001
RATE_LIMIT_MAX=500
NODE_ENV=production
LOG_LEVEL=info
```

**Frontend (.env.local)**
```
VITE_API_URL=http://localhost:3001
```

### API Response Types

All types are defined in `frontend/src/types/index.ts` and align with backend Prisma models:

```typescript
interface WorkItem {
  id: string;
  componentId: string;
  componentType: 'API' | 'MCP_HOST' | 'CACHE' | 'QUEUE' | 'RDBMS' | 'NOSQL';
  severity: 'P0' | 'P1' | 'P2';
  status: 'OPEN' | 'INVESTIGATING' | 'RESOLVED' | 'CLOSED';
  signalCount: number;
  startTime: string; // ISO 8601
  endTime?: string;
  mttr?: number; // minutes
  rca?: RCA;
}

interface RCA {
  id: string;
  workItemId: string;
  incidentStart: string;
  incidentEnd: string;
  rootCauseCategory: 'HARDWARE' | 'NETWORK' | 'CODE_BUG' | 'CONFIG_ERROR' | 'THIRD_PARTY';
  rootCauseDescription: string;
  fixApplied: string;
  preventionSteps: string;
  submittedAt: string;
}

interface Signal {
  signalId: string;
  workItemId: string;
  componentId: string;
  errorCode: string;
  errorMessage: string;
  metadata: Record<string, unknown>;
  timestamp: string;
  severity: string;
}
```

## Frontend Features

### Pages

**1. Dashboard Page**
- Route: `/`
- Displays list of all incidents
- Sorted by severity (P0 first)
- Click incident to view details
- Real-time status indicators

**2. Incident Detail Page**
- Route: `/incidents/:id`
- Shows full incident information
- Displays all linked signals from MongoDB
- MTTR calculation and display
- Status transition buttons with state machine validation
- Link to submit RCA

**3. RCA Page**
- Route: `/incidents/:id/rca`
- Form to submit Root Cause Analysis
- Validates all fields (min 20 characters)
- Calculates MTTR on submission
- Prevents closing without RCA

## Docker Compose Services

### Full Stack (Root docker-compose.yml)

| Service | Image | Port | Purpose |
|---------|-------|------|---------|
| postgres | postgres:16-alpine | 5432 | Primary database |
| mongodb | mongo:7-alpine | 27017 | Audit log database |
| redis | redis:7-alpine | 6379 | Cache & queue broker |
| backend | Node.js (built) | 3001 | API server |
| frontend | Node.js (built) | 5173 | React frontend |

### Network

All services connected via `ims-network` bridge network:
- Backend → PostgreSQL: `postgres:5432`
- Backend → MongoDB: `mongodb:27017`
- Backend → Redis: `redis:6379`
- Frontend → Backend: `backend:3001`

## Testing the Integration

### 1. Create Test Signal (Backend Terminal)

```bash
curl -X POST http://localhost:3001/api/signals \
  -H "Content-Type: application/json" \
  -d '{
    "componentId": "API_SERVER_01",
    "componentType": "API",
    "errorCode": "500",
    "errorMessage": "Database connection timeout",
    "severity": "P0"
  }'
```

### 2. View Incidents (Frontend)

Open http://localhost:5173 → Should see incident appear

### 3. Update Status (Frontend)

Click incident → Click "Investigate" → Status changes in database

### 4. Submit RCA (Frontend)

1. Click incident → Click "Resolve"
2. Click "Submit RCA"
3. Fill form and submit
4. Status automatically changes to "Resolved"

## Troubleshooting

### Frontend Cannot Connect to Backend

**Issue**: CORS errors or connection refused
**Solution**:
1. Verify backend is running: `curl http://localhost:3001/health`
2. Check `.env.local` contains `VITE_API_URL=http://localhost:3001`
3. If using Docker, ensure networks are connected

### Backend Cannot Connect to Databases

**Issue**: PostgreSQL/MongoDB/Redis connection errors
**Solution**:
1. Check services are running: `docker-compose ps`
2. Verify connection strings in backend `.env`
3. Wait for health checks to pass (first startup may take 30s)

### Port Already in Use

**Issue**: Port 3001 or 5173 already bound
**Solution**:
```bash
# Find process using port (Windows PowerShell)
Get-Process -Id (Get-NetTCPConnection -LocalPort 3001).OwningProcess

# Kill process
Stop-Process -Id <PID> -Force

# Or use different port in .env
```

### Prisma Migration Errors

**Issue**: Database schema out of sync
**Solution**:
```bash
cd backend
npm run prisma:migrate  # Apply migrations
npm run prisma:studio  # View database GUI
```

## Performance Characteristics

- **Signal Ingestion**: 500 req/sec (rate limited)
- **Response Time**: <100ms for cached incidents
- **Queue Depth**: Visible in `/health` endpoint
- **Debounce Window**: 10 seconds (prevents duplicate incidents)
- **Cache TTL**: 30 seconds for incidents list

## Security Considerations

1. **Rate Limiting**: Global 500 req/sec limit prevents abuse
2. **Input Validation**: All RCA fields validated (min 20 chars)
3. **State Machine**: Prevents invalid status transitions
4. **Error Handling**: Graceful degradation if Redis is down
5. **Logging**: All operations logged for audit trail

## Deployment to Production

### Build Images

```bash
# Build backend
docker build -t incident-mgmt-backend:latest ./backend

# Build frontend
docker build -t incident-mgmt-frontend:latest ./frontend
```

### Deploy with Docker Compose

```bash
# Set production environment
export COMPOSE_ENV_FILE=.env.production

# Deploy
docker-compose -f docker-compose.yml up -d

# Monitor
docker-compose logs -f
```

### Environment Variables for Production

**Backend**
```
DATABASE_URL=postgresql://user:pass@prod-postgres.internal:5432/incident_management
MONGODB_URI=mongodb://user:pass@prod-mongodb.internal:27017/incident_signals
REDIS_URL=redis://prod-redis.internal:6379
NODE_ENV=production
LOG_LEVEL=warn
```

**Frontend**
```
VITE_API_URL=https://api.incident-mgmt.com
```

## Development Workflow

1. **Backend Changes**
   ```bash
   cd backend
   npm run dev          # Auto-reloads on changes
   npm run test         # Run unit tests
   npm run lint         # Check code quality
   ```

2. **Frontend Changes**
   ```bash
   cd frontend
   npm run dev          # Auto-reloads on changes
   npm run build        # Production build
   npm run lint         # Check code quality
   ```

3. **Database Changes**
   ```bash
   cd backend
   # Edit prisma/schema.prisma
   npm run prisma:migrate dev --name description
   npm run prisma:studio  # View changes
   ```

## Monitoring

### Metrics Endpoint (Backend)

Every 5 seconds, metrics are logged:
```
[METRICS] 2024-01-15T10:45:00.123Z | Signals/sec: 125.4 | Queue depth: 42 | Active incidents: 8 | P0: 2 | P1: 3 | P2: 3
```

### Health Check

```bash
curl http://localhost:3001/health
```

Response includes:
- PostgreSQL status
- MongoDB status
- Redis status
- Queue depth
- Overall system status (ok/degraded)

## Support & Documentation

- **Backend**: See [backend/README.md](./backend/README.md)
- **Frontend**: Integrated Radix UI + Tailwind components
- **API**: OpenAPI schemas on all endpoints
- **Tests**: Run with `npm run test` in respective directory

---

**Last Updated**: May 5, 2026
**Status**: Production Ready ✅
