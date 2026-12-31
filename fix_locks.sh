#!/bin/bash

echo "=== Fixing Prisma Migration Locks ==="

# Step 1: Stop containers
echo "Stopping containers..."
sudo docker stop nextjs-app express-api 2>/dev/null || true
sleep 2

# Step 2: Kill all processes waiting for advisory locks
echo "Killing processes holding advisory locks..."
sudo docker exec postgres-db psql -U postgres -d postgres -p 5433 <<EOF
-- Kill all processes waiting for advisory locks
SELECT pg_terminate_backend(pid)
FROM pg_stat_activity
WHERE wait_event_type = 'Lock' 
  AND wait_event = 'advisory'
  AND pid != pg_backend_pid();

-- Release all advisory locks
SELECT pg_advisory_unlock_all();

-- Kill any remaining Prisma-related connections
SELECT pg_terminate_backend(pid)
FROM pg_stat_activity
WHERE datname = 'postgres' 
  AND pid != pg_backend_pid()
  AND (application_name LIKE '%prisma%' OR query LIKE '%prisma%' OR query LIKE '%migrate%');
EOF

echo "Locks released. Waiting 2 seconds..."
sleep 2

# Step 3: Run migration
echo "Running migration..."
sudo docker start express-api
sleep 3
sudo docker exec express-api npm run prisma:generate
sudo docker exec express-api npm run prisma:migrate

# Step 4: Restart Next.js
echo "Restarting Next.js container..."
sudo docker start nextjs-app

echo "Done!"

