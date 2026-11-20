import "dotenv/config";
import express from "express";
import cors from "cors";

import authRoutes from "./routes/auth.routes.js";
import coursesRoutes from "./routes/courses.routes.js";
import gradesRoutes from "./routes/grades.routes.js";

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

app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    service: "api-gateway",
    timestamp: new Date().toISOString(),
  });
});

app.use("/api/auth", authRoutes);
app.use("/api/courses", coursesRoutes);
app.use("/api/grades", gradesRoutes);

const PORT = Number(process.env.PORT) || 3000;
app.listen(PORT, "0.0.0.0", () => {
  console.log(`[API Gateway] running on http://0.0.0.0:${PORT}`);
});