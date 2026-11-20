import "dotenv/config";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

function readIntegerEnv(
  name: string,
  fallback: number,
  options: { minimum?: number; allowZero?: boolean } = {},
): number {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === "") return fallback;

  const value = Number(raw);
  const minimum = options.minimum ?? 0;
  if (!Number.isSafeInteger(value) || value < minimum) {
    throw new Error(`${name} must be an integer greater than or equal to ${minimum}`);
  }
  if (!options.allowZero && value === 0) {
    throw new Error(`${name} must be greater than zero`);
  }
  return value;
}

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL is missing in environment variables");
}

const applicationName = process.env.DB_POOL_APPLICATION_NAME || "enrollment-service";
const max = readIntegerEnv("DB_POOL_MAX", 10, { minimum: 1 });
const min = readIntegerEnv("DB_POOL_MIN", 0, { minimum: 0, allowZero: true });
if (min > max) {
  throw new Error(`DB_POOL_MIN (${min}) cannot be greater than DB_POOL_MAX (${max})`);
}

const poolSettings = {
  min,
  max,
  idleTimeoutMillis: readIntegerEnv("DB_POOL_IDLE_TIMEOUT_MS", 30_000, {
    minimum: 0,
    allowZero: true,
  }),
  connectionTimeoutMillis: readIntegerEnv(
    "DB_POOL_CONNECTION_TIMEOUT_MS",
    5_000,
    { minimum: 1 },
  ),
  maxLifetimeSeconds: readIntegerEnv("DB_POOL_MAX_LIFETIME_SECONDS", 1_800, {
    minimum: 0,
    allowZero: true,
  }),
  maxUses: readIntegerEnv("DB_POOL_MAX_USES", 7_500, { minimum: 1 }),
};

/**
 * One long-lived pool per Node.js process. Drizzle uses this pool for all
 * queries and transactions made by this service.
 */
export const pool = new Pool({
  connectionString,
  application_name: applicationName,
  ...poolSettings,
  keepAlive: true,
  keepAliveInitialDelayMillis: 10_000,
  allowExitOnIdle: false,
});

export const db = drizzle({ client: pool });

let createdConnections = 0;
let removedConnections = 0;
let acquisitions = 0;
let releases = 0;
let unexpectedClientErrors = 0;
let shutdownPromise: Promise<void> | undefined;
let poolState: DatabasePoolStats["state"] = "open";

export interface DatabasePoolStats {
  applicationName: string;
  state: "open" | "closing" | "closed";
  total: number;
  idle: number;
  active: number;
  waiting: number;
  utilizationPercent: number;
  min: number;
  max: number;
  acquisitions: number;
  releases: number;
  createdConnections: number;
  removedConnections: number;
  unexpectedClientErrors: number;
}

export function getDatabasePoolStats(): DatabasePoolStats {
  return {
    applicationName,
    state: poolState,
    total: pool.totalCount,
    idle: pool.idleCount,
    active: pool.totalCount - pool.idleCount,
    waiting: pool.waitingCount,
    utilizationPercent: Math.round(
      ((pool.totalCount - pool.idleCount) / poolSettings.max) * 100,
    ),
    min: poolSettings.min,
    max: poolSettings.max,
    acquisitions,
    releases,
    createdConnections,
    removedConnections,
    unexpectedClientErrors,
  };
}

pool.on("connect", () => {
  createdConnections += 1;
});

pool.on("remove", () => {
  removedConnections += 1;
});

pool.on("acquire", () => {
  acquisitions += 1;
});

pool.on("release", () => {
  releases += 1;
});

// An idle client's socket can fail outside an active query. Handling this
// event prevents an unhandled EventEmitter error from terminating the process.
pool.on("error", (error: Error) => {
  unexpectedClientErrors += 1;
  console.error(`[DB Pool:${applicationName}] Unexpected idle client error`, error);
});

export async function checkDatabaseConnection(): Promise<{
  status: "ok";
  latencyMs: number;
  pool: DatabasePoolStats;
}> {
  const startedAt = Date.now();
  await pool.query("SELECT 1");
  return {
    status: "ok",
    latencyMs: Date.now() - startedAt,
    pool: getDatabasePoolStats(),
  };
}

const metricsIntervalMs = readIntegerEnv(
  "DB_POOL_METRICS_INTERVAL_MS",
  30_000,
  { minimum: 0, allowZero: true },
);

let metricsTimer: NodeJS.Timeout | undefined;
if (metricsIntervalMs > 0) {
  metricsTimer = setInterval(() => {
    const stats = getDatabasePoolStats();
    console.info(`[DB Pool:${applicationName}]`, JSON.stringify(stats));
  }, metricsIntervalMs);
  metricsTimer.unref();
}

/** Stop metrics reporting and drain all checked-out clients before exit. */
export function closeDatabasePool(): Promise<void> {
  if (!shutdownPromise) {
    shutdownPromise = (async () => {
      poolState = "closing";
      if (metricsTimer) clearInterval(metricsTimer);
      console.info(`[DB Pool:${applicationName}] Draining connection pool...`);
      await pool.end();
      poolState = "closed";
      console.info(`[DB Pool:${applicationName}] Connection pool closed.`);
    })();
  }
  return shutdownPromise;
}
