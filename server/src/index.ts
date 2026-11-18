import express from "express";
import cors from "cors";
import dotenv from "dotenv";

import authRoutes from "./routes/auth.routes.js";
import coursesRoutes from "./routes/courses.routes.js";
import gradesRoutes from "./routes/grades.routes.js";

dotenv.config();

if (!process.env.CLIENT_URL) {
  throw new Error("CLIENT_URL is missing in environment variables");
}

const app = express();
app.use(cors({
  origin: process.env.CLIENT_URL,
  credentials: true,
}));
app.use(express.json());

app.use("/api/auth", authRoutes);
app.use("/api/courses", coursesRoutes);
app.use("/api/grades", gradesRoutes);

const PORT = Number(process.env.PORT) || 3000;
app.listen(PORT, "0.0.0.0", () => {
  console.log(`[API Gateway] running on http://0.0.0.0:${PORT}`);
});
