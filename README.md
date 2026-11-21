# grpc-enrollment-system

## Collaborators
* Anthony Libut
* John Ryan Balajadia
* Daniel Pua
* Elisha Ong

## Prerequisites
* **Node.js** (v20 or higher) AND **npm**
* **PostgreSQL** (v15 or higher)
* Docker


## First-time setup

1. Copy `.env.example` to `.env`.
2. Change `POSTGRES_PASSWORD`, `REPLICATION_PASSWORD`, and `JWT_SECRET` to strong unique values. Keep the replication credentials consistent between the primary and standby.
3. Start the stack:

   ```bash
   docker compose up -d --build
   ```

4. Confirm both databases are healthy:

   ```bash
   docker compose ps
   docker compose exec db pg_isready
   docker compose exec db-standby pg_isready
   ```

5. Confirm streaming replication from the primary:

   ```bash
   docker compose exec db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SELECT application_name, state, sync_state, sent_lsn, replay_lsn FROM pg_stat_replication;"'
   ```

   The standby should appear with `state = 'streaming'`. To confirm the standby is in recovery mode:

   ```bash
   docker compose exec db-standby sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SELECT pg_is_in_recovery();"'
   ```

   It should return `t` before promotion.

### Repairing an interrupted first startup

PostgreSQL only runs initialization scripts when it creates the data directory. If an earlier startup stopped before creating the tables, rebuild the primary image:

```bash
docker compose up -d --build db
```

Once `docker compose exec db pg_isready -h 127.0.0.1` reports that PostgreSQL is accepting connections, run the bundled scripts against the existing primary volume:

```bash
docker compose exec -T --user postgres db bash -ec '
  bash /docker-entrypoint-initdb.d/00-replication.sh
  psql -X -v ON_ERROR_STOP=1 --single-transaction -U "$POSTGRES_USER" -d "$POSTGRES_DB" \
    -f /docker-entrypoint-initdb.d/02-schema.sql \
    -f /docker-entrypoint-initdb.d/03-seed.sql
  pg_ctl -D "$PGDATA" reload
'
docker compose up -d
```

## Running the App w/o Docker
For all nodes meaning frontend backend and grpc nodes:
```bash
npm run dev # Should be from root dir (script in the package.json)
```

For individual node run commands:
```bash
# Client only
npm run client

# All backend services together
npm run server

# Individual backend nodes
npm --prefix server run dev:gateway
npm --prefix server run dev:courses
npm --prefix server run dev:grades
```

## Project Structure

```text
grpc-enrollment-system/
├── .gitignore
├── README.md
├── client/                     # View Node (React + TypeScript + Tailwind CSS)
│   ├── public/
│   ├── src/
│   │   ├── assets/
│   │   ├── App.tsx
│   │   ├── index.css
│   │   └── main.tsx
│   ├── package.json
│   ├── tsconfig.json
│   └── vite.config.ts
└── server/                     # Backend API & gRPC Service Nodes
    ├── src/
    │   ├── db.ts               # PostgreSQL connection pool
    │   └── index.ts            # Express & gRPC server entry point
    ├── package.json
    └── tsconfig.jso
    n
```

## Redundant PostgreSQL persistence (primary + standby)

The Compose deployment includes two PostgreSQL 16 nodes:

- `db` is the read/write primary and owns the persistent volume `pg_primary_data`.
- `db-standby` is a physical streaming standby with hot-standby reads enabled and its own `pg_standby_data` volume. It is bootstrapped with `pg_basebackup` and follows the primary using a physical replication slot.

All application writes continue to go to the primary. PostgreSQL streams WAL changes to the standby. The standby is **not automatically promoted**: this implementation provides a redundant replicated copy and a documented manual failover procedure, not zero-downtime automatic HA.

## PostgreSQL connection pooling

Every backend process uses one long-lived `pg.Pool` instance, and Drizzle is configured to execute all of that process's database queries and transactions through that pool. The Gateway, Courses gRPC node, and Grades gRPC node have independent pools so a busy service does not consume every connection reserved for another service.

Default Compose pool limits are:

| Service | Maximum connections | Application name |
|---|---:|---|
| Gateway | 5 | `enrollment-gateway` |
| Courses | 8 | `enrollment-courses` |
| Grades | 5 | `enrollment-grades` |
| **Total application maximum** | **18** | |

The settings are per running process/container. If you scale a service to multiple replicas, multiply that service's pool maximum by the replica count when calculating the PostgreSQL `max_connections` budget. Leave capacity for migrations, administration, monitoring, and replication; do not set application pools to consume the entire PostgreSQL connection limit.

The pool supports:

- **Maximum/minimum size:** caps concurrent PostgreSQL connections per service; the default minimum is zero and connections are created lazily.
- **Idle timeout:** closes unused connections after 30 seconds while respecting the configured minimum.
- **Connection timeout:** limits a new PostgreSQL socket connection attempt to 5 seconds. When all configured clients are busy, `pg.Pool` queues work until a client is released; monitor `waiting` to identify pool saturation.
- **Connection lifetime and use limits:** rotates connections after 30 minutes or 7,500 checkouts, whichever comes first.
- **TCP keepalive:** helps detect broken network connections.
- **Pool event/error handling:** handles unexpected idle-client socket errors and tracks created/removed connections plus acquired/released client checkouts.
- **Pool statistics:** reports total, idle, active, and waiting connection counts to each backend service's logs every 30 seconds.
- **Graceful shutdown:** stops accepting work and drains checked-out clients before closing each process's pool.

All settings can be changed through `.env`. Compose maps the three service-specific maximum values into `DB_POOL_MAX` for each container. When running a backend process directly outside Compose, `DB_POOL_MAX` is the maximum for that process (default 10):

```dotenv
DB_POOL_MAX=10
GATEWAY_DB_POOL_MAX=5
COURSES_DB_POOL_MAX=8
GRADES_DB_POOL_MAX=5
DB_POOL_MIN=0
DB_POOL_IDLE_TIMEOUT_MS=30000
DB_POOL_CONNECTION_TIMEOUT_MS=5000
DB_POOL_MAX_LIFETIME_SECONDS=1800
DB_POOL_MAX_USES=7500
DB_POOL_METRICS_INTERVAL_MS=30000
```

Set `DB_POOL_METRICS_INTERVAL_MS=0` to disable periodic pool-stat logging. These settings are applied independently to each service's pool. The `/api/ready` endpoint performs a real `SELECT 1` through the Gateway pool and returns its pool counters; `/api/health` remains a liveness-only endpoint and does not depend on PostgreSQL.

### Checking and demonstrating pooling

1. Start the application and wait for requests to create connections:

   ```bash
   docker compose up -d --build
   curl http://localhost:3000/api/ready
   ```

2. Inspect current connection usage in each service's logs:

   ```bash
   docker compose logs -f gateway courses-node grades-node
   ```

   Look for `[DB Pool:...]` messages. `total` is the number of open pool clients, `idle` are available clients, `active` are checked-out clients, and `waiting` are requests queued while all pool connections are busy.

3. Inspect connections on PostgreSQL. The `application_name` value identifies which service owns each connection:

   ```bash
   docker compose exec db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SELECT application_name, state, count(*) FROM pg_stat_activity WHERE datname = current_database() GROUP BY application_name, state ORDER BY application_name, state;"'
   ```

4. Adjust each service's pool maximum based on observed concurrency and PostgreSQL capacity, then recreate the services:

   ```bash
   docker compose up -d --force-recreate gateway courses-node grades-node
   ```

A pool is local to its Node.js process; it is not one global pool shared between containers. PostgreSQL streaming replication also does not share live pool connections. After manual database failover, recreate the backend services as described below so their pools connect to the promoted primary.

### Manual failover if the primary is unavailable

Failover should be performed by an operator. Do not promote the standby while the old primary might still accept writes; that can create two divergent primaries (split brain).

1. Stop or isolate the old primary to ensure it cannot accept writes:

   ```bash
   docker compose stop db
   ```

2. Promote the standby:

   ```bash
   docker compose exec -u postgres db-standby \
     pg_ctl -D /var/lib/postgresql/data promote
   ```

3. Verify promotion:

   ```bash
   docker compose exec db-standby sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SELECT pg_is_in_recovery();"'
   ```

   It should return `f`.

4. Change `DATABASE_HOST` in `.env` from `db` to `db-standby`, then recreate the application services so their connection pools use the promoted database:

   ```bash
   docker compose up -d --no-deps --force-recreate gateway courses-node grades-node
   ```

5. Check application logs and verify login, course listing, enrollment, and grade operations.

### Failback / rebuilding the old primary

Do not simply start the old primary after the standby has been promoted. The old primary has a divergent timeline and must not rejoin as a writable server. Rebuild it as a new standby from the promoted primary (or use `pg_rewind` only after verifying its prerequisites and configuration). For a straightforward rebuild, preserve a backup of the old volume, remove/recreate its data volume during a planned maintenance window, configure it to base-backup from the new primary, and only then return `DATABASE_HOST` to the intended primary service.

### Important operational notes

- Streaming replication is normally asynchronous. A sudden primary failure can lose transactions that were committed on the primary but not yet replayed on the standby. Monitor replication lag and take regular independent backups; replication is not a backup.
- The standby is not a load-balanced write target. Do not point normal application writes at it before promotion.
- The initial schema and seed scripts run only when the primary data volume is first initialized. Existing volumes are not reset by `docker compose up`.
- To use non-default passwords safely, keep `.env` private and do not commit it. If a password contains URL-reserved characters, URL-encode it in the application connection string or use a connection configuration that passes credentials separately.
- This setup is intended for a single Docker host. For VM/bare-metal deployment, configure the primary and standby on separate machines, allow the replication port only between those hosts, and update `PRIMARY_HOST` / `DATABASE_HOST` accordingly.
