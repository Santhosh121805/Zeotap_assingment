# =============================================================================
# simulate_cascade.ps1
# Simulates a real-world cascading failure: RDBMS outage → MCP Host → API → Cache → Queue → NoSQL
# Run this while the backend is up to populate incident data for the dashboard demo.
# =============================================================================

param(
    [string]$BackendUrl = "http://localhost:3001",
    [switch]$Fast         # skip delays for CI
)

$ErrorActionPreference = "Stop"

function Write-Step { param([string]$msg) Write-Host "`n[STEP] $msg" -ForegroundColor Cyan }
function Write-OK   { param([string]$msg) Write-Host "  [OK] $msg"   -ForegroundColor Green }
function Write-Info { param([string]$msg) Write-Host "  [..] $msg"   -ForegroundColor Gray  }
function Write-Warn { param([string]$msg) Write-Host "  [!!] $msg"   -ForegroundColor Yellow }

function Delay { param([int]$ms) if (-not $Fast) { Start-Sleep -Milliseconds $ms } }

function Send-Signal {
    param(
        [string]$ComponentId,
        [string]$ComponentType,
        [string]$ErrorCode,
        [string]$ErrorMessage,
        [string]$Severity,
        [hashtable]$Metadata = @{}
    )

    $body = @{
        componentId   = $ComponentId
        componentType = $ComponentType
        errorCode     = $ErrorCode
        errorMessage  = $ErrorMessage
        severity      = $Severity
        metadata      = $Metadata
    } | ConvertTo-Json -Depth 5

    try {
        $resp = Invoke-RestMethod `
            -Uri "$BackendUrl/api/signals" `
            -Method POST `
            -ContentType "application/json" `
            -Body $body `
            -UseBasicParsing
        return $resp.signalId
    } catch {
        Write-Warn "Signal failed: $($_.Exception.Message)"
        return $null
    }
}

# ---------------------------------------------------------------------------
# 0. Pre-flight health check
# ---------------------------------------------------------------------------
Write-Step "Health check"
try {
    $h = Invoke-RestMethod -Uri "$BackendUrl/health" -UseBasicParsing
    Write-OK "Backend is up | PG=$($h.postgres) | Mongo=$($h.mongodb) | Redis=$($h.redis)"
    if (-not ($h.postgres -and $h.mongodb -and $h.redis)) {
        Write-Warn "Not all services healthy — some signals may fail to persist."
    }
} catch {
    Write-Host "`n  ERROR: Cannot reach backend at $BackendUrl" -ForegroundColor Red
    Write-Host "  Start it first:  cd backend && npm run dev`n" -ForegroundColor Yellow
    exit 1
}

# ---------------------------------------------------------------------------
# 1. P0 — RDBMS primary failure
# ---------------------------------------------------------------------------
Write-Step "Step 1/7  P0 — RDBMS primary failure (POSTGRES_PRIMARY_01)"
$null = Send-Signal `
    -ComponentId   "POSTGRES_PRIMARY_01" `
    -ComponentType "RDBMS" `
    -ErrorCode     "CONNECTION_REFUSED" `
    -ErrorMessage  "FATAL: remaining connection slots are reserved for replication connections" `
    -Severity      "P0" `
    -Metadata      @{ host="postgres-primary.internal"; activeConnections=500; maxConnections=500; diskUsagePercent=94 }
Write-OK "RDBMS signal sent"
Delay 500

# ---------------------------------------------------------------------------
# 2. Debounce burst — 99 more signals for the same component (should NOT create a new work item)
# ---------------------------------------------------------------------------
Write-Step "Step 2/7  Debounce test — 99 duplicate RDBMS signals → should link to same work item"
for ($i = 1; $i -le 99; $i++) {
    $null = Send-Signal `
        -ComponentId   "POSTGRES_PRIMARY_01" `
        -ComponentType "RDBMS" `
        -ErrorCode     "TIMEOUT" `
        -ErrorMessage  "Query timeout after 30s — burst signal $i/99" `
        -Severity      "P0" `
        -Metadata      @{ attempt=$i }
    if ($i % 25 -eq 0) { Write-Info "Sent $i/99 burst signals..." }
}
Write-OK "99 duplicate signals sent — debounce should consolidate all 100 into 1 work item"
Delay 3000

# ---------------------------------------------------------------------------
# 3. P1 — MCP Host pool exhaustion (cascaded from RDBMS)
# ---------------------------------------------------------------------------
Write-Step "Step 3/7  P1 — MCP Host pool exhaustion (MCP_HOST_CLUSTER_01)"
$null = Send-Signal `
    -ComponentId   "MCP_HOST_CLUSTER_01" `
    -ComponentType "MCP_HOST" `
    -ErrorCode     "POOL_EXHAUSTED" `
    -ErrorMessage  "Connection pool exhausted: all 200 connections waiting on DB acquisition" `
    -Severity      "P1" `
    -Metadata      @{ poolSize=200; waitingConnections=200; avgWaitMs=15000; rootCause="POSTGRES_PRIMARY_01 unavailability" }
Write-OK "MCP Host signal sent"
Delay 2000

# ---------------------------------------------------------------------------
# 4. P0 — API Gateway returning 503
# ---------------------------------------------------------------------------
Write-Step "Step 4/7  P0 — API Gateway 503s (API_GATEWAY_PRIMARY)"
$null = Send-Signal `
    -ComponentId   "API_GATEWAY_PRIMARY" `
    -ComponentType "API" `
    -ErrorCode     "SERVICE_UNAVAILABLE" `
    -ErrorMessage  "503 Service Unavailable — upstream MCP_HOST_CLUSTER_01 not responding" `
    -Severity      "P0" `
    -Metadata      @{ errorRatePercent=98; affectedEndpoints=@("/api/v1/users","/api/v1/orders"); upstreamDependency="MCP_HOST_CLUSTER_01" }
Write-OK "API Gateway signal sent"
Delay 2000

# ---------------------------------------------------------------------------
# 5. P2 — Cache miss spike
# ---------------------------------------------------------------------------
Write-Step "Step 5/7  P2 — Cache miss spike (CACHE_CLUSTER_01)"
$null = Send-Signal `
    -ComponentId   "CACHE_CLUSTER_01" `
    -ComponentType "CACHE" `
    -ErrorCode     "MISS_RATE_SPIKE" `
    -ErrorMessage  "Cache miss rate at 87% — TTL-expired keys cannot be refreshed from unavailable DB" `
    -Severity      "P2" `
    -Metadata      @{ missRatePercent=87; evictionsPerSecond=4500; memoryUsagePercent=92 }
Write-OK "Cache signal sent"
Delay 2000

# ---------------------------------------------------------------------------
# 6. P1 — Message queue backlog
# ---------------------------------------------------------------------------
Write-Step "Step 6/7  P1 — Message queue consumer stall (MESSAGE_QUEUE_PROD)"
$null = Send-Signal `
    -ComponentId   "MESSAGE_QUEUE_PROD" `
    -ComponentType "QUEUE" `
    -ErrorCode     "CONSUMER_STALLED" `
    -ErrorMessage  "Queue depth at 250,000 messages — all consumers stalled waiting for DB writes" `
    -Severity      "P1" `
    -Metadata      @{ queueDepth=250000; activeConsumers=0; oldestMessageAgeSeconds=610 }
Write-OK "Queue signal sent"
Delay 2000

# ---------------------------------------------------------------------------
# 7. P2 — NoSQL write failures
# ---------------------------------------------------------------------------
Write-Step "Step 7/7  P2 — NoSQL write failures (MONGO_AUDIT_01)"
$null = Send-Signal `
    -ComponentId   "MONGO_AUDIT_01" `
    -ComponentType "NOSQL" `
    -ErrorCode     "WRITE_CONCERN_FAILED" `
    -ErrorMessage  "WriteConcernError: waiting for replication acknowledgement timed out" `
    -Severity      "P2" `
    -Metadata      @{ replicaSetStatus="degraded"; primaryOplogLag=45; writeOpsPerSec=22000 }
Write-OK "NoSQL signal sent"

# ---------------------------------------------------------------------------
# Summary
# ---------------------------------------------------------------------------
Delay 2000
Write-Step "Fetching resulting incidents from API..."
try {
    $incidents = Invoke-RestMethod -Uri "$BackendUrl/api/incidents" -UseBasicParsing
    Write-Host "`n  Work Items Created: $($incidents.Count)" -ForegroundColor Magenta
    foreach ($wi in $incidents) {
        $color = switch ($wi.severity) { "P0" { "Red" } "P1" { "Yellow" } default { "Green" } }
        Write-Host ("  [{0}] {1,-30}  signals={2,-4}  status={3}" -f `
            $wi.severity, $wi.componentId, $wi.signalCount, $wi.status) -ForegroundColor $color
    }
} catch {
    Write-Warn "Could not fetch incidents: $($_.Exception.Message)"
}

Write-Host "`n============================================================" -ForegroundColor Cyan
Write-Host "  Cascade simulation complete!" -ForegroundColor Cyan
Write-Host "  Open the dashboard: http://localhost:5173/dashboard" -ForegroundColor Cyan
Write-Host "  Expected: 6 work items (POSTGRES_PRIMARY_01 has signalCount=100)" -ForegroundColor Cyan
Write-Host "============================================================`n" -ForegroundColor Cyan
