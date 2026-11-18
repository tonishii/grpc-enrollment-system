import { Router, type Response } from "express";
import { gradeClient, getDeadline } from "../grpcClients.js";
import { authenticateJWT, type AuthRequest } from "../middleware/auth.js";
import * as grpc from "@grpc/grpc-js";

const router = Router();

router.get("/", authenticateJWT, (req: AuthRequest, res: Response) => {
  gradeClient.GetGrades(
    { studentId: req.user!.id },
    { deadline: getDeadline() },
    (err: any, response: any) => {
      if (err) {
        console.error("[Grades gRPC Offline]", err.message);
        return res
          .status(503)
          .json({ error: "Grades service node is currently unavailable." });
      }
      res.json(response.grades || []);
    },
  );
});

router.post("/upload", authenticateJWT, (req: AuthRequest, res: Response) => {
    if (req.user?.role !== "faculty") {
      return res
        .status(403)
        .json({ error: "Only faculty members can upload grades." });
    }

    const { studentId, courseId, grade, term } = req.body;
    gradeClient.UploadGrade(
      {
        studentId: Number(studentId),
        courseId: Number(courseId),
        grade: String(grade),
        term: term || "1st Sem 2026-2027",
        facultyId: req.user.id,
      },
      { deadline: getDeadline() },
      (err: any, response: any) => {
        if (err) {
          console.error("[Grades Upload gRPC Error]", err.message);
          const isOffline =
            err.code === grpc.status.UNAVAILABLE ||
            err.code === grpc.status.DEADLINE_EXCEEDED;
          return res.status(isOffline ? 503 : 400).json({
            error: isOffline
              ? "Grades service node is offline."
              : err.details || "Grade upload failed.",
          });
        }
        res.json(response);
      },
    );
  },
);

export default router;
