-- Release all PostgreSQL advisory locks
SELECT pg_advisory_unlock_all();

-- Check current locks (for debugging)
SELECT 
    locktype, 
    database, 
    relation::regclass, 
    pid, 
    mode, 
    granted 
FROM pg_locks 
WHERE locktype = 'advisory';

