# ChooChooBrains frontend

The React and TypeScript view uses the API gateway by default. The gateway authenticates requests and calls the courses and grades nodes over gRPC.

## Start the live portal

From the repository root, install the dependencies with `npm ci`, `npm --prefix client ci`, and `npm --prefix server ci`. Configure the backend with `DATABASE_URL` for your initialized PostgreSQL database, `JWT_SECRET` for signing sessions, and `CLIENT_URL` for the browser origin. The backend reads these from the environment or from `server/.env` when launched by the project scripts.

Run `npm run dev` to start all nodes, or `npm run client` to start the view alongside an existing gateway. Open Vite’s printed URL and sign in with a database account. The repository’s [seed script](../server/script/03-seed.sql) defines example student and faculty accounts.

Vite forwards `/api` to `http://127.0.0.1:3000`. To use a gateway on another machine, set its address on the view node:

```sh
GATEWAY_TARGET=http://gateway-host:3000 npm run client
```

For a static deployment, run `npm --prefix client run build`, serve `client/dist`, and forward `/api` to the gateway. To call a separate browser-reachable gateway directly, supply its API base URL at build time and set the gateway’s `CLIENT_URL` to the view’s origin:

```sh
VITE_API_BASE_URL=https://gateway.example.edu/api npm --prefix client run build
```

## Student and faculty workflows

- **Sign-in** uses `POST /api/auth/login`. The client stores the JWT in tab session storage, sends it as a bearer token, and checks the restored session through `GET /api/auth/me`. Sign-out calls `POST /api/auth/logout` and clears the local session. The gateway’s logout route acknowledges the request. Issued tokens remain valid until expiry.
- **Course listings** come from `GET /api/courses`. Available seats are capacity minus enrollment count. A course must also be marked open to accept enrollment.
- **Enrollment** submits a numeric course ID to `POST /api/courses/enroll`. The Receipts view tracks enrollments confirmed during this sign-in, including after a reload in the same tab. The API does not currently expose a student’s full enrollment list.
- **Grade history** uses `GET /api/grades` for the signed-in student.
- **Faculty uploads** preview a CSV and call `POST /api/grades/upload` for each row. The sample uses `studentId,courseId,grade,term`. Files using `courseCode` instead of `courseId` are also accepted and require a catalog lookup. Course details show the numeric ID. If a row fails, the page reports the last confirmed count and lets the instructor resume with the remaining rows. Repeating a student, course, and term across uploads updates the existing grade.

## Standalone demo

Run `npm --prefix client run demo` for the browser-local demo. It opens as a student, with **Switch account** in the account menu to try the faculty workflow. Demo enrollments and grades are stored in the browser’s local storage.

The banner uses the public-domain [Tango Desktop globe](https://commons.wikimedia.org/wiki/File:Internet-web-browser.svg). Interface icons come from Lucide React.
