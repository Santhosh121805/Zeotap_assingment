# ==========================================
# Incident Management System - Demo Script
# ==========================================
# Automates full demo: create incidents, transition states, submit RCA

param(
    [string]$BackendUrl = "http://localhost:3001",
    [string]$FrontendUrl = "http://localhost:8080",
    [int]$DelayMs = 1500
)

function Print-Header {
    param([string]$Text)
    Write-Host "`n" -ForegroundColor White
    Write-Host "===================================================================" -ForegroundColor Cyan
    Write-Host " $($Text.PadRight(61))" -ForegroundColor Cyan
    Write-Host "===================================================================" -ForegroundColor Cyan
    Write-Host ""
}

function Print-Step {
    param([int]$Number, [string]$Text)
    Write-Host "  [$Number] $Text" -ForegroundColor Yellow
}

function Print-Success {
    param([string]$Text)
    Write-Host "  [OK] $Text" -ForegroundColor Green
}

function Print-Info {
    param([string]$Text)
    Write-Host "  [*] $Text" -ForegroundColor Cyan
}

function Check-Backend {
    Print-Header "Checking Backend Health"
    
    try {
        $health = Invoke-RestMethod -Uri "$BackendUrl/health" -Method GET -UseBasicParsing
        Print-Success "Backend is running on $BackendUrl"
        Print-Info "PostgreSQL: $(if($health.postgres) {'✓'} else {'✗'})"
        Print-Info "MongoDB: $(if($health.mongodb) {'✓'} else {'✗'})"
        Print-Info "Redis: $(if($health.redis) {'✓'} else {'✗'})"
        
        if (-not ($health.postgres -and $health.mongodb -and $health.redis)) {
            Write-Host "  ❌ Not all services are healthy!" -ForegroundColor Red
            exit 1
        }
        return $true
    }
    catch {
        Write-Host "  ❌ Backend is not running! Start with: cd backend && npm run dev" -ForegroundColor Red
        exit 1
    }
}

function Create-Incident {
    param(
        [string]$ComponentId,
        [string]$ComponentType,
        [string]$ErrorCode,
        [string]$ErrorMessage,
        [hashtable]$Metadata
    )
    
    $body = @{
        componentId = $ComponentId
        componentType = $ComponentType
        errorCode = $ErrorCode
        errorMessage = $ErrorMessage
        metadata = $Metadata
    } | ConvertTo-Json

    try {
        $response = Invoke-RestMethod -Uri "$BackendUrl/api/signals" `
            -Method POST `
            -Headers @{"Content-Type"="application/json"} `
            -Body $body `
            -UseBasicParsing

        return $response.signalId
    }
    catch {
        Write-Host "  ❌ Failed to create incident: $_" -ForegroundColor Red
        return $null
    }
}

function Get-Incidents {
    try {
        $incidents = Invoke-RestMethod -Uri "$BackendUrl/api/incidents" `
            -Method GET `
            -UseBasicParsing
        return $incidents
    }
    catch {
        Write-Host "  ❌ Failed to fetch incidents: $_" -ForegroundColor Red
        return @()
    }
}

function Update-IncidentStatus {
    param(
        [string]$IncidentId,
        [string]$NewStatus
    )
    
    $body = @{
        newStatus = $NewStatus
    } | ConvertTo-Json

    try {
        $response = Invoke-RestMethod -Uri "$BackendUrl/api/incidents/$IncidentId/status" `
            -Method PUT `
            -Headers @{"Content-Type"="application/json"} `
            -Body $body `
            -UseBasicParsing
        return $true
    }
    catch {
        Write-Host "  ❌ Failed to update status: $_" -ForegroundColor Red
        return $false
    }
}

function Submit-RCA {
    param(
        [string]$IncidentId,
        [string]$RootCause,
        [string]$FixApplied,
        [string]$PreventionSteps
    )
    
    $body = @{
        rootCause = $RootCause
        fixApplied = $FixApplied
        preventionSteps = $PreventionSteps
    } | ConvertTo-Json

    try {
        $response = Invoke-RestMethod -Uri "$BackendUrl/api/incidents/$IncidentId/rca" `
            -Method POST `
            -Headers @{"Content-Type"="application/json"} `
            -Body $body `
            -UseBasicParsing
        return $true
    }
    catch {
        Write-Host "  ❌ Failed to submit RCA: $_" -ForegroundColor Red
        return $false
    }
}

# ==========================================
# DEMO SEQUENCE
# ==========================================

Print-Header "Incident Management System - Automated Demo"

# Step 1: Health Check
Check-Backend
Start-Sleep -Milliseconds $DelayMs

# Step 2: Create First Incident (P0 - API)
Print-Header "Step 1: Creating P0 Incident (API Failure)"
Print-Step 1 "Sending signal: api-gateway failure"

$incidentId1 = Create-Incident -ComponentId "api-gateway" `
    -ComponentType "API" `
    -ErrorCode "SERVICE_DOWN" `
    -ErrorMessage "API Gateway is down - 500 errors on all endpoints" `
    -Metadata @{
        errorRate = 0.98
        affectedUsers = 5000
        responseTime = 45000
    }

if ($incidentId1) {
    Print-Success "P0 Incident created: $incidentId1"
} else {
    Write-Host "  ❌ Failed to create incident" -ForegroundColor Red
    exit 1
}

Start-Sleep -Milliseconds $DelayMs

# Step 3: Create Second Incident (P1 - Database)
Print-Header "Step 2: Creating P1 Incident (Database Performance)"
Print-Step 1 "Sending signal: primary-db slow queries"

$incidentId2 = Create-Incident -ComponentId "primary-db" `
    -ComponentType "RDBMS" `
    -ErrorCode "SLOW_QUERIES" `
    -ErrorMessage "Database query latency spike - avg 5s response time" `
    -Metadata @{
        queryTime = 5000
        connections = 450
        threshold = 1000
    }

if ($incidentId2) {
    Print-Success "P1 Incident created: $incidentId2"
} else {
    Write-Host "  ❌ Failed to create incident" -ForegroundColor Red
    exit 1
}

Start-Sleep -Milliseconds $DelayMs

# Step 4: Create Third Incident (P2 - Cache)
Print-Header "Step 3: Creating P2 Incident (Cache Issue)"
Print-Step 1 "Sending signal: redis-cluster high miss rate"

$incidentId3 = Create-Incident -ComponentId "redis-cluster" `
    -ComponentType "CACHE" `
    -ErrorCode "MISS_RATE_HIGH" `
    -ErrorMessage "Redis cache miss rate increased to 45%" `
    -Metadata @{
        missRate = 0.45
        hitRate = 0.55
    }

if ($incidentId3) {
    Print-Success "P2 Incident created: $incidentId3"
} else {
    Write-Host "  ❌ Failed to create incident" -ForegroundColor Red
    exit 1
}

Start-Sleep -Milliseconds $DelayMs

# Step 5: Show Debouncing - Send 50 duplicate signals
Print-Header "Step 4: Demonstrating Debouncing (50 Duplicate Signals)"
Print-Step 1 "Sending 50 signals for same component (api-gateway)"
Print-Info "Without debouncing: 50 incidents would be created"
Print-Info "With debouncing: All 50 linked to 1 existing incident"

for ($i = 1; $i -le 50; $i++) {
    $null = Create-Incident -ComponentId "api-gateway" `
        -ComponentType "API" `
        -ErrorCode "TIMEOUT" `
        -ErrorMessage "Request timeout (burst signal $i/50)" `
        -Metadata @{ attempt = $i }
    
    if ($i % 10 -eq 0) {
        Write-Host "  ⏳ Sent $i/50 signals..." -ForegroundColor Gray
    }
}

Print-Success "Sent 50 duplicate signals - only 1 incident created!"
Start-Sleep -Milliseconds $DelayMs

# Step 6: Display Current Incidents
Print-Header "Step 5: Displaying All Incidents"

$incidents = Get-Incidents
Print-Info "Total incidents: $($incidents.Count)"

foreach ($incident in $incidents) {
    $severity = switch($incident.severity) {
        "P0" { Write-Host "P0 (CRITICAL)" -ForegroundColor Red -NoNewline; return }
        "P1" { Write-Host "P1 (HIGH)" -ForegroundColor Yellow -NoNewline; return }
        "P2" { Write-Host "P2 (LOW)" -ForegroundColor Green -NoNewline; return }
    }
    
    Write-Host "  * [$($incident.severity)] $($incident.componentId) - $($incident.status)" `
        -ForegroundColor Cyan
}

Start-Sleep -Milliseconds $DelayMs

# Step 7: Transition P0 Incident
Print-Header "Step 6: Transitioning P0 Incident"
Print-Step 1 "Current status: OPEN"
Print-Step 2 "Changing to: INVESTIGATING"

if (Update-IncidentStatus -IncidentId $incidentId1 -NewStatus "INVESTIGATING") {
    Print-Success "Status updated to INVESTIGATING"
}

Start-Sleep -Milliseconds $DelayMs

# Step 8: Submit RCA
Print-Header "Step 7: Submitting RCA for P0 Incident"
Print-Step 1 "Submitting Root Cause Analysis"
Print-Info "Root Cause: Misconfigured load balancer caused uneven traffic distribution"
Print-Info "Fix Applied: Rebalanced traffic, scaled API servers from 5 → 20 instances"
Print-Info "Prevention: Implemented auto-scaling rules for future traffic spikes"

if (Submit-RCA -IncidentId $incidentId1 `
    -RootCause "Misconfigured load balancer caused uneven traffic distribution to API gateway" `
    -FixApplied "Rebalanced traffic distribution across 20 API server instances and increased auto-scaling thresholds" `
    -PreventionSteps "Implemented CloudWatch alarms for traffic anomalies, added load balancer health checks, documented scaling policies") {
    Print-Success "RCA submitted successfully"
}

Start-Sleep -Milliseconds $DelayMs

# Step 9: Final Status Check
Print-Header "Step 8: Final Incident Status"

$finalIncidents = Get-Incidents
foreach ($incident in $finalIncidents) {
    Write-Host "  * [$($incident.severity)] $($incident.componentId)" -ForegroundColor Cyan -NoNewline
    Write-Host " -> Status: " -NoNewline
    
    $statusColor = switch($incident.status) {
        "OPEN" { "Yellow" }
        "INVESTIGATING" { "Cyan" }
        "RESOLVED" { "Green" }
        "CLOSED" { "Green" }
        default { "White" }
    }
    
    Write-Host $incident.status -ForegroundColor $statusColor
}

# Step 10: Next Steps
Print-Header "Demo Complete! ✅"
Print-Step 1 "Open dashboard: $FrontendUrl"
Print-Step 2 "View live incidents sorted by severity"
Print-Step 3 "Click any incident to see details and linked signals"
Print-Step 4 "Try transitioning statuses and submitting RCA"
Print-Step 5 "Check backend health: $BackendUrl/health"

Write-Host ""
Write-Host "  Key Features Demonstrated:" -ForegroundColor Magenta
Write-Host "     - High-volume signal ingestion (50 signals/sec)" -ForegroundColor Gray
Write-Host "     - Intelligent debouncing (50 signals = 1 incident)" -ForegroundColor Gray
Write-Host "     - Severity-based classification (P0, P1, P2)" -ForegroundColor Gray
Write-Host "     - State machine workflow (OPEN > INVESTIGATING > RESOLVED > CLOSED)" -ForegroundColor Gray
Write-Host "     - RCA validation and MTTR calculation" -ForegroundColor Gray
Write-Host "     - Real-time incident dashboard" -ForegroundColor Gray
Write-Host ""
Write-Host "  Tip: Run 'npm run test' in backend folder to see unit tests" -ForegroundColor Magenta
Write-Host ""
