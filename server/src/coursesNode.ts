import * as grpc from "@grpc/grpc-js";
import * as protoLoader from "@grpc/proto-loader";
import path from "path";
import { asc, eq, and } from "drizzle-orm";
import "dotenv/config";

import { closeDatabasePool, db } from "./db/index.js";
import { courses, enrollments } from "./db/schema.js";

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

server.addService(proto.CourseService.service, {
  // 1. List all courses ordered by course code
  GetCourses: async (_call: any, callback: any) => {
    try {
      const allCourses = await db
        .select()
        .from(courses)
        .orderBy(asc(courses.code));

      callback(null, {
        courses: allCourses.map((c) => ({
          id: c.id,
          code: c.code,
          title: c.title,
          description: c.description ?? "",
          maxSlots: c.maxSlots,
          enrolledCount: c.enrolledCount,
          isOpen: c.isOpen,
        })),
      });
    } catch (err) {
      console.error("[CoursesNode GetCourses Error]", err);
      callback({
        code: grpc.status.INTERNAL,
        details: "Failed to retrieve courses from database.",
      });
    }
  },

  // 2. Enroll student safely inside a transaction
  EnrollStudent: async (call: any, callback: any) => {
    const { studentId, courseId } = call.request;

    if (!studentId || !courseId) {
      return callback({
        code: grpc.status.INVALID_ARGUMENT,
        details: "studentId and courseId are required.",
      });
    }

    try {
      const resultMessage = await db.transaction(async (tx) => {
        // Lock the course row so concurrent requests cannot exceed maxSlots
        const [course] = await tx
          .select()
          .from(courses)
          .where(eq(courses.id, courseId))
          .for("update");

        if (!course) {
          throw new Error("NOT_FOUND:Course does not exist.");
        }

        if (!course.isOpen || course.enrolledCount >= course.maxSlots) {
          throw new Error("FAILED_PRECONDITION:Course is closed or full.");
        }

        // Check if student is already enrolled
        const [existing] = await tx
          .select()
          .from(enrollments)
          .where(
            and(
              eq(enrollments.studentId, studentId),
              eq(enrollments.courseId, courseId),
            ),
          )
          .limit(1);

        if (existing) {
          throw new Error(
            "ALREADY_EXISTS:You are already enrolled in this course.",
          );
        }

        // Insert enrollment record
        await tx.insert(enrollments).values({
          studentId,
          courseId,
        });

        // Increment enrolledCount (and auto-close if last slot was taken)
        const nextCount = course.enrolledCount + 1;
        await tx
          .update(courses)
          .set({
            enrolledCount: nextCount,
            isOpen: nextCount < course.maxSlots ? course.isOpen : false,
          })
          .where(eq(courses.id, courseId));

        return `Successfully enrolled in ${course.code} (${course.title}).`;
      });

      callback(null, { success: true, message: resultMessage });
    } catch (err: any) {
      const msg: string = err.message || "";
      if (msg.startsWith("NOT_FOUND:")) {
        return callback({
          code: grpc.status.NOT_FOUND,
          details: msg.split(":")[1],
        });
      }
      if (msg.startsWith("ALREADY_EXISTS:")) {
        return callback({
          code: grpc.status.ALREADY_EXISTS,
          details: msg.split(":")[1],
        });
      }
      if (msg.startsWith("FAILED_PRECONDITION:")) {
        return callback({
          code: grpc.status.FAILED_PRECONDITION,
          details: msg.split(":")[1],
        });
      }

      console.error("[CoursesNode EnrollStudent Error]", err);
      callback({
        code: grpc.status.INTERNAL,
        details: "Database error while enrolling student.",
      });
    }
  },
});

const port = process.env.COURSES_GRPC_PORT || "50051";
server.bindAsync(
  `0.0.0.0:${port}`,
  grpc.ServerCredentials.createInsecure(),
  (err) => {
    if (err) {
      console.error("[Courses gRPC Node] Failed to bind:", err);
      process.exit(1);
    }
    console.log(`[Courses gRPC Node] running on 0.0.0.0:${port}`);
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
