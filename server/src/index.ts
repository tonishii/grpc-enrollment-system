import express from "express";
import cors from "cors";
import path from "path";
import * as grpc from "@grpc/grpc-js";
import * as protoLoader from "@grpc/proto-loader";
import dotenv from "dotenv";

dotenv.config();

const app = express();
app.use(cors({ origin: process.env.CLIENT_URL || "http://localhost:5173" }));
app.use(express.json());

const packageDef = protoLoader.loadSync(
  path.join(import.meta.dirname, "../proto/enrollment.proto"),
);

const proto = grpc.loadPackageDefinition(packageDef).enrollment as any;

const courseClient = new proto.CourseService(
  process.env.COURSES_GRPC_TARGET || "localhost:50051",
  grpc.credentials.createInsecure(),
);

const gradeClient = new proto.GradeService(
  process.env.GRADES_GRPC_TARGET || "localhost:50052",
  grpc.credentials.createInsecure(),
);

app.get("/api/courses", (_req, res) => {
  const deadline = new Date(Date.now() + 3000); // Fail fast if node is down
  courseClient.GetCourses({}, { deadline }, (err: any, data: any) => {
    if (err) return res.status(503).json({ error: "Courses Node is offline" });
    res.json(data.courses);
  });
});

app.get("/api/grades/:studentId", (req, res) => {
  const deadline = new Date(Date.now() + 3000);
  gradeClient.GetGrades(
    { studentId: req.params.studentId },
    { deadline },
    (err: any, data: any) => {
      if (err) return res.status(503).json({ error: "Grades Node is offline" });
      res.json(data.grades);
    },
  );
});

const PORT = Number(process.env.PORT) || 3000;
app.listen(PORT, "0.0.0.0", () => {
  console.log(`[API Gateway] running on http://0.0.0.0:${PORT}`);
});
