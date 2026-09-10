 #!/usr/bin/env bash
 # start-dev.sh — starts all AARVETHU services for local development.
 # Run this from the workspace root after: sudo usermod -aG docker $USER && newgrp docker
 set -euo pipefail
 
 WORKSPACE="$(cd "$(dirname "$0")" && pwd)"
 echo "▶ AARVETHU dev startup — $(date)"
 
 # 1. Start PostgreSQL + Valkey in Docker
 echo "▶ Starting Docker (PostgreSQL + Valkey)…"
 cd "$WORKSPACE"
 docker compose up -d
 echo "  Waiting for healthchecks…"
 sleep 3
 docker compose ps
 
 # 2. Verify PostgreSQL
 echo "▶ Verifying PostgreSQL…"
 if docker exec aarvethu-postgres pg_isready -U aarvethu -d aarvethu >/dev/null 2>&1; then
   echo "  ✓ PostgreSQL ready on :5432"
 else
   echo "  ✗ PostgreSQL not ready — check: docker logs aarvethu-postgres"
   exit 1
 fi
 
 # 3. Verify Valkey
 echo "▶ Verifying Valkey…"
 if docker exec aarvethu-valkey valkey-cli ping | grep -q PONG; then
   echo "  ✓ Valkey ready on :6379"
 else
   echo "  ✗ Valkey not ready — check: docker logs aarvethu-valkey"
   exit 1
 fi
 
 # 4. Start Go backend
 echo "▶ Starting Go backend on :8080…"
 cd "$WORKSPACE/server"
 # Load .env, run in background
 ( go run ./cmd/server/ ) &
 SERVER_PID=$!
 sleep 2
 
 # 5. Verify backend health
 echo "▶ Verifying backend…"
 if curl -sf http://localhost:8080/healthz >/dev/null 2>&1; then
   echo "  ✓ Backend healthy on :8080"
 else
   echo "  ✗ Backend not healthy — check logs above"
   kill $SERVER_PID 2>/dev/null
   exit 1
 fi
 
 # 6. Start Next.js frontend
 echo "▶ Starting Next.js frontend on :3000…"
 cd "$WORKSPACE/client"
 ( npm run dev ) &
 CLIENT_PID=$!
 sleep 3
 
 # 7. Verify frontend (Next.js may move to :3001 if :3000 is taken)
 echo "▶ Verifying frontend…"
 if curl -sf http://localhost:3000/ >/dev/null 2>&1; then
   echo "  ✓ Frontend ready on :3000"
 elif curl -sf http://localhost:3001/ >/dev/null 2>&1; then
   echo "  ✓ Frontend ready on :3001 (3000 was in use)"
   echo "  ⚠ Port 3000 was occupied — Next.js fell back to 3001."
   echo "    Kill the old process on 3000 and re-run if you need 3000."
 else
   echo "  ✗ Frontend not ready — check: cd client && npm run dev"
   kill $SERVER_PID $CLIENT_PID 2>/dev/null
   exit 1
 fi
 
 echo ""
 echo "═══════════════════════════════════════════════════════════"
 echo "  ✓ AARVETHU dev environment is running"
 echo "  ▶ Frontend:  http://localhost:3000"
 echo "  ▶ Backend:   http://localhost:8080"
 echo "  ▶ PostgreSQL: localhost:5432 (aarvethu/aarvethu)"
 echo "  ▶ Valkey:    localhost:6379"
 echo "═══════════════════════════════════════════════════════════"
 echo ""
 echo "  Press Ctrl+C to stop the backend + frontend."
 echo "  Docker containers will keep running (stop with: docker compose down)"
 echo ""
 wait $SERVER_PID $CLIENT_PID

(End of file - total 86 lines)