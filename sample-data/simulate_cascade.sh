#!/usr/bin/env bash
# simulate_cascade.sh — Linux/macOS version of the cascade failure simulation
# Usage: ./simulate_cascade.sh [BACKEND_URL]

BACKEND_URL="${1:-http://localhost:3001}"
DELAY=2  # seconds between steps (set to 0 for CI)

RED='\033[0;31m'; YELLOW='\033[1;33m'; GREEN='\033[0;32m'; CYAN='\033[0;36m'; GRAY='\033[0;37m'; NC='\033[0m'

step()    { echo -e "\n${CYAN}[STEP] $1${NC}"; }
ok()      { echo -e "  ${GREEN}[OK]${NC} $1"; }
info()    { echo -e "  ${GRAY}[..]${NC} $1"; }
warn()    { echo -e "  ${YELLOW}[!!]${NC} $1"; }

send_signal() {
    local payload="$1"
    curl -s -o /dev/null -w "%{http_code}" \
        -X POST "$BACKEND_URL/api/signals" \
        -H "Content-Type: application/json" \
        -d "$payload"
}

# ---------------------------------------------------------------------------
# 0. Health check
# ---------------------------------------------------------------------------
step "Health check"
STATUS=$(curl -s -o /dev/null -w "%{http_code}" "$BACKEND_URL/health")
if [ "$STATUS" != "200" ]; then
    echo -e "${RED}ERROR: Backend not reachable at $BACKEND_URL (HTTP $STATUS)${NC}"
    echo "Start it first:  cd backend && npm run dev"
    exit 1
fi
ok "Backend is healthy"
sleep "$DELAY"

# ---------------------------------------------------------------------------
# 1. P0 RDBMS failure
# ---------------------------------------------------------------------------
step "Step 1/7  P0 — RDBMS primary failure (POSTGRES_PRIMARY_01)"
send_signal '{
  "componentId":   "POSTGRES_PRIMARY_01",
  "componentType": "RDBMS",
  "errorCode":     "CONNECTION_REFUSED",
  "errorMessage":  "FATAL: remaining connection slots are reserved for replication connections",
  "severity":      "P0",
  "metadata":      { "host": "postgres-primary.internal", "activeConnections": 500, "maxConnections": 500, "diskUsagePercent": 94 }
}' > /dev/null
ok "RDBMS signal sent"
sleep "$DELAY"

# ---------------------------------------------------------------------------
# 2. Debounce burst — 99 duplicate signals
# ---------------------------------------------------------------------------
step "Step 2/7  Debounce test — 99 duplicate RDBMS signals"
for i in $(seq 1 99); do
    send_signal "{
      \"componentId\":   \"POSTGRES_PRIMARY_01\",
      \"componentType\": \"RDBMS\",
      \"errorCode\":     \"TIMEOUT\",
      \"errorMessage\":  \"Query timeout — burst signal $i/99\",
      \"severity\":      \"P0\",
      \"metadata\":      { \"attempt\": $i }
    }" > /dev/null
    [ $((i % 25)) -eq 0 ] && info "Sent $i/99 burst signals..."
done
ok "99 duplicate signals sent — debounce consolidates all 100 into 1 work item"
sleep "$DELAY"

# ---------------------------------------------------------------------------
# 3. P1 MCP Host
# ---------------------------------------------------------------------------
step "Step 3/7  P1 — MCP Host pool exhaustion (MCP_HOST_CLUSTER_01)"
send_signal '{
  "componentId":   "MCP_HOST_CLUSTER_01",
  "componentType": "MCP_HOST",
  "errorCode":     "POOL_EXHAUSTED",
  "errorMessage":  "Connection pool exhausted: all 200 connections waiting on DB acquisition",
  "severity":      "P1",
  "metadata":      { "poolSize": 200, "waitingConnections": 200, "avgWaitMs": 15000 }
}' > /dev/null
ok "MCP Host signal sent"
sleep "$DELAY"

# ---------------------------------------------------------------------------
# 4. P0 API Gateway
# ---------------------------------------------------------------------------
step "Step 4/7  P0 — API Gateway 503s (API_GATEWAY_PRIMARY)"
send_signal '{
  "componentId":   "API_GATEWAY_PRIMARY",
  "componentType": "API",
  "errorCode":     "SERVICE_UNAVAILABLE",
  "errorMessage":  "503 Service Unavailable — upstream MCP_HOST_CLUSTER_01 not responding",
  "severity":      "P0",
  "metadata":      { "errorRatePercent": 98, "upstreamDependency": "MCP_HOST_CLUSTER_01" }
}' > /dev/null
ok "API Gateway signal sent"
sleep "$DELAY"

# ---------------------------------------------------------------------------
# 5. P2 Cache
# ---------------------------------------------------------------------------
step "Step 5/7  P2 — Cache miss spike (CACHE_CLUSTER_01)"
send_signal '{
  "componentId":   "CACHE_CLUSTER_01",
  "componentType": "CACHE",
  "errorCode":     "MISS_RATE_SPIKE",
  "errorMessage":  "Cache miss rate at 87% — TTL-expired keys cannot be refreshed",
  "severity":      "P2",
  "metadata":      { "missRatePercent": 87, "evictionsPerSecond": 4500 }
}' > /dev/null
ok "Cache signal sent"
sleep "$DELAY"

# ---------------------------------------------------------------------------
# 6. P1 Queue
# ---------------------------------------------------------------------------
step "Step 6/7  P1 — Message queue consumer stall (MESSAGE_QUEUE_PROD)"
send_signal '{
  "componentId":   "MESSAGE_QUEUE_PROD",
  "componentType": "QUEUE",
  "errorCode":     "CONSUMER_STALLED",
  "errorMessage":  "Queue depth at 250,000 messages — all consumers stalled",
  "severity":      "P1",
  "metadata":      { "queueDepth": 250000, "activeConsumers": 0 }
}' > /dev/null
ok "Queue signal sent"
sleep "$DELAY"

# ---------------------------------------------------------------------------
# 7. P2 NoSQL
# ---------------------------------------------------------------------------
step "Step 7/7  P2 — NoSQL write failures (MONGO_AUDIT_01)"
send_signal '{
  "componentId":   "MONGO_AUDIT_01",
  "componentType": "NOSQL",
  "errorCode":     "WRITE_CONCERN_FAILED",
  "errorMessage":  "WriteConcernError: replication acknowledgement timed out",
  "severity":      "P2",
  "metadata":      { "replicaSetStatus": "degraded", "primaryOplogLag": 45 }
}' > /dev/null
ok "NoSQL signal sent"

# ---------------------------------------------------------------------------
# Summary
# ---------------------------------------------------------------------------
sleep "$DELAY"
step "Work items created:"
curl -s "$BACKEND_URL/api/incidents" | python3 -m json.tool 2>/dev/null \
    | grep -E '"componentId"|"severity"|"signalCount"|"status"' \
    | paste - - - - \
    || curl -s "$BACKEND_URL/api/incidents"

echo -e "\n${CYAN}============================================================${NC}"
echo -e "${CYAN}  Cascade simulation complete!${NC}"
echo -e "${CYAN}  Open the dashboard: http://localhost:5173/dashboard${NC}"
echo -e "${CYAN}  Expected: 6 work items (POSTGRES_PRIMARY_01 has signalCount=100)${NC}"
echo -e "${CYAN}============================================================${NC}\n"
