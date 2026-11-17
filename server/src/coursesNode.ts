import * as grpc from "@grpc/grpc-js";
import * as protoLoader from "@grpc/proto-loader";
import path from "path";
import dotenv from "dotenv";

dotenv.config();

const packageDef = protoLoader.loadSync(
  path.join(import.meta.dirname, "../proto/enrollment.proto"),
);
const proto = grpc.loadPackageDefinition(packageDef).enrollment as any;

const server = new grpc.Server();
server.addService(proto.CourseService.service, {
  GetCourses: (_: any, callback: any) => {
    // Replace with PostgreSQL pool query later
    callback(null, {
      courses: [
        { id: "1", code: "CS101", title: "Distributed Systems", slots: 25 },
      ],
    });
  },
});

const port = process.env.COURSES_GRPC_PORT || "50051";
// Bind to 0.0.0.0 so Docker can expose it later
server.bindAsync(
  `0.0.0.0:${port}`,
  grpc.ServerCredentials.createInsecure(),
  () => {
    console.log(`[Courses gRPC Node] running on 0.0.0.0:${port}`);
  },
);
