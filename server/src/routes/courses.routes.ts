import { Router, type Response } from "express";
import { courseClient, getDeadline }from "../grpcClients.js"
import { authenticateJWT, type AuthRequest } from "../middleware/auth.js";
import * as grpc from "@grpc/grpc-js";

const router = Router();

router.get("", authenticateJWT, (_req: AuthRequest, res: Response) => {
  courseClient.GetCourses(
    {},
    { deadline: getDeadline() },
    (err: any, response: any) => {
      if (err) {
        console.error("[Courses gRPC Offline]", err.message);
        return res
          .status(503)
          .json({ error: "Courses service node is currently unavailable." });
      }
      res.json(response.courses || []);
    },
  );
});

router.post("/enroll", authenticateJWT, (req: AuthRequest, res: Response) => {
    if (req.user?.role !== "student") {
      return res
        .status(403)
        .json({ error: "Only students can enroll in courses." });
    }

    const { courseId } = req.body;
    courseClient.EnrollStudent(
      { studentId: req.user.id, courseId: Number(courseId) },
      { deadline: getDeadline() },
      (err: any, response: any) => {
        if (err) {
          console.error("[Enrollment gRPC Error]", err.message);
          const isOffline =
            err.code === grpc.status.UNAVAILABLE ||
            err.code === grpc.status.DEADLINE_EXCEEDED;
          return res.status(isOffline ? 503 : 400).json({
            error: isOffline
              ? "Enrollment service node is offline."
              : err.details || "Enrollment failed.",
          });
        }
        res.json(response);
      },
    );
  },
);

export default router;