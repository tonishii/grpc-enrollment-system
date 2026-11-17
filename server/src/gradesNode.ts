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
server.addService(proto.GradeService.service, {
  GetGrades: (call: any, callback: any) => {
    callback(null, {
      grades: [{ courseCode: "CS100", grade: "A" }],
    });
  },
});

const port = process.env.GRADES_GRPC_PORT || "50052";
server.bindAsync(
  `0.0.0.0:${port}`,
  grpc.ServerCredentials.createInsecure(),
  () => {
    console.log(`[Grades gRPC Node] running on 0.0.0.0:${port}`);
  },
);
