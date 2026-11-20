import "dotenv/config";
import path from "path";
import * as grpc from "@grpc/grpc-js";
import * as protoLoader from "@grpc/proto-loader";

const PROTO_PATH = path.join(import.meta.dirname, "../proto/enrollment.proto");

const packageDef = protoLoader.loadSync(PROTO_PATH, {
  keepCase: true,
  longs: String,
  enums: String,
  defaults: true,
  oneofs: true,
});

const enrollmentProto = grpc.loadPackageDefinition(packageDef)
  .enrollment as any;

  // Reconnect quickly (within 0.5s–2s) when a stopped node comes back online
const clientOptions: grpc.ClientOptions = {
  "grpc.initial_reconnect_backoff_ms": 500,
  "grpc.max_reconnect_backoff_ms": 2000,
};

export const courseClient = new enrollmentProto.CourseService(
  process.env.COURSES_GRPC_TARGET || "localhost:50051",
  grpc.credentials.createInsecure(),
  clientOptions,
);

export const gradeClient = new enrollmentProto.GradeService(
  process.env.GRADES_GRPC_TARGET || "localhost:50052",
  grpc.credentials.createInsecure(),
  clientOptions,
);

export const getDeadline = () => new Date(Date.now() + 3000);
