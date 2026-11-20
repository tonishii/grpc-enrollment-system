import "dotenv/config";
import express from "express";
import cors from "cors";

import authRoutes from "./routes/auth.routes.js";
import coursesRoutes from "./routes/courses.routes.js";
import gradesRoutes from "./routes/grades.routes.js";
import { checkDatabaseConnection, closeDatabasePool, getDatabasePoolStats } from "./db/index.js";
import { courseClient, gradeClient } from "./grpcClients.js";

if (!process.env.CLIENT_URL) {
  throw new Error("CLIENT_URL is missing in environment variables");
}

const allowedOrigins = process.env.CLIENT_URL.split(",").map((o) => o.trim());

const app = express();
app.use(
  cors({
    origin: allowedOrigins.includes("*") ? true : allowedOrigins,
    credentials: true,
  }),
);
app.use(express.json());

// Liveness: confirms the HTTP process is running without requiring PostgreSQL.
app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    service: "api-gateway",
    timestamp: new Date().toISOString(),
  });
});

// Readiness: exercises the real pool connection. This also exposes pool counters
// for operational checks and for demonstrating reuse/queuing under load.
app.get("/api/ready", async (_req, res) => {
  try {
    const database = await checkDatabaseConnection();
    res.status(200).json({
      status: "ready",
      service: "api-gateway",
      database,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error("[API Gateway Readiness] Database check failed", error);
    res.status(503).json({
      status: "not-ready",
      service: "api-gateway",
      database: "unavailable",
      pool: getDatabasePoolStats(),
      timestamp: new Date().toISOString(),
    });
  }
});

app.use("/api/auth", authRoutes);
app.use("/api/courses", coursesRoutes);
app.use("/api/grades", gradesRoutes);

const PORT = Number(process.env.PORT) || 3000;
const httpServer = app.listen(PORT, "0.0.0.0", () => {
  console.log(`[API Gateway] running on http://0.0.0.0:${PORT}`);
});

let shuttingDown = false;
async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  console.info(`[API Gateway] Received ${signal}; stopping HTTP server and draining DB pool.`);

  const forceExitTimer = setTimeout(() => {
    console.error("[API Gateway] Graceful shutdown timed out; forcing exit.");
    process.exit(1);
  }, 15_000);
  forceExitTimer.unref();

  httpServer.close(async (error) => {
    try {
      courseClient.close();
      gradeClient.close();
      await closeDatabasePool();
      clearTimeout(forceExitTimer);
      process.exit(error ? 1 : 0);
    } catch (shutdownError) {
      console.error("[API Gateway] Shutdown failed", shutdownError);
      process.exit(1);
    }
  });
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
