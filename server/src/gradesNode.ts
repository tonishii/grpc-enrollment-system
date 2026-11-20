import * as grpc from "@grpc/grpc-js";
import * as protoLoader from "@grpc/proto-loader";
import path from "path";
import { eq, and, desc } from "drizzle-orm";
import "dotenv/config";

import { closeDatabasePool, db } from "./db/index.js";
import { courses, enrollments, grades } from "./db/schema.js";

const PROTO_PATH = path.join(import.meta.dirname, "../proto/enrollment.proto");
const packageDef = protoLoader.loadSync(PROTO_PATH, {
  keepCase: true,
  longs: String,
  enums: String,
  defaults: true,
  oneofs: true,
});
const proto = grpc.loadPackageDefinition(packageDef).enrollment as any;

const server = new grpc.Server();

server.addService(proto.GradeService.service, {
  // 1. Fetch all grades for a student joined with course metadata
  GetGrades: async (call: any, callback: any) => {
    const { studentId } = call.request;

    if (!studentId) {
      return callback({
        code: grpc.status.INVALID_ARGUMENT,
        details: "studentId is required.",
      });
    }

    try {
      const studentGrades = await db
        .select({
          id: grades.id,
          courseCode: courses.code,
          courseTitle: courses.title,
          grade: grades.grade,
          term: grades.term,
        })
        .from(grades)
        .innerJoin(courses, eq(grades.courseId, courses.id))
        .where(eq(grades.studentId, studentId))
        .orderBy(desc(grades.updatedAt));

      callback(null, { grades: studentGrades });
    } catch (err) {
      console.error("[GradesNode GetGrades Error]", err);
      callback({
        code: grpc.status.INTERNAL,
        details: "Failed to retrieve grades from database.",
      });
    }
  },

  // 2. Faculty upload or update a student's grade
  UploadGrade: async (call: any, callback: any) => {
    const { studentId, courseId, grade, term, facultyId } = call.request;

    if (!studentId || !courseId || !grade) {
      return callback({
        code: grpc.status.INVALID_ARGUMENT,
        details: "studentId, courseId, and grade are required.",
      });
    }

    const activeTerm = term || "1st Sem 2026-2027";

    try {
      // Verify the course exists and belongs to this faculty member
      const [course] = await db
        .select()
        .from(courses)
        .where(eq(courses.id, courseId))
        .limit(1);

      if (!course) {
        return callback({
          code: grpc.status.NOT_FOUND,
          details: "Course not found.",
        });
      }

      if (course.facultyId !== facultyId) {
        return callback({
          code: grpc.status.PERMISSION_DENIED,
          details: `You are not the assigned instructor for ${course.code}.`,
        });
      }

      // Verify the student is actually enrolled in the course
      const [enrolled] = await db
        .select()
        .from(enrollments)
        .where(
          and(
            eq(enrollments.studentId, studentId),
            eq(enrollments.courseId, courseId),
          ),
        )
        .limit(1);

      if (!enrolled) {
        return callback({
          code: grpc.status.FAILED_PRECONDITION,
          details: "Student is not enrolled in this course.",
        });
      }

      // Insert or update existing grade for (studentId, courseId, term)
      await db
        .insert(grades)
        .values({
          studentId,
          courseId,
          grade: String(grade),
          term: activeTerm,
          uploadedBy: facultyId,
        })
        .onConflictDoUpdate({
          target: [grades.studentId, grades.courseId, grades.term],
          set: {
            grade: String(grade),
            uploadedBy: facultyId,
            updatedAt: new Date(),
          },
        });

      callback(null, {
        success: true,
        message: `Grade ${grade} saved for student #${studentId} in ${course.code}.`,
      });
    } catch (err) {
      console.error("[GradesNode UploadGrade Error]", err);
      callback({
        code: grpc.status.INTERNAL,
        details: "Database error while saving grade.",
      });
    }
  },
});

const port = process.env.GRADES_GRPC_PORT || "50052";
server.bindAsync(
  `0.0.0.0:${port}`,
  grpc.ServerCredentials.createInsecure(),
  (err) => {
    if (err) {
      console.error("[Grades gRPC Node] Failed to bind:", err);
      process.exit(1);
    }
    console.log(`[Grades gRPC Node] running on 0.0.0.0:${port}`);
  },
);

const shutdown = () => {
  server.tryShutdown(async () => {
    try {
      await closeDatabasePool();
      process.exit(0);
    } catch (error) {
      console.error("[gRPC Node] Failed to close database pool", error);
      process.exit(1);
    }
  });
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
