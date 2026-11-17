# grpc-enrollment-system

## Collaborators
* Anthony Libut
* John Ryan Balajadia
* Daniel Pua
* Elisha Ong

## Prerequisites
* **Node.js** (v20 or higher) AND **npm**
* **PostgreSQL** (v15 or higher)
* Docker

## Build
u should alr know how to build

## Running the App
For all nodes meaning frontend backend and grpc nodes:
```bash
npm run dev # Should be from root dir (script in the package.json)
```

For individual node run commands:
```bash
# Client only
npm run client

# All backend services together
npm run server

# Individual backend nodes
npm --prefix server run dev:gateway
npm --prefix server run dev:courses
npm --prefix server run dev:grades
```

## Project Structure

```text
grpc-enrollment-system/
├── .gitignore
├── README.md
├── client/                     # View Node (React + TypeScript + Tailwind CSS)
│   ├── public/
│   ├── src/
│   │   ├── assets/
│   │   ├── App.tsx
│   │   ├── index.css
│   │   └── main.tsx
│   ├── package.json
│   ├── tsconfig.json
│   └── vite.config.ts
└── server/                     # Backend API & gRPC Service Nodes
    ├── src/
    │   ├── db.ts               # PostgreSQL connection pool
    │   └── index.ts            # Express & gRPC server entry point
    ├── package.json
    └── tsconfig.json
```