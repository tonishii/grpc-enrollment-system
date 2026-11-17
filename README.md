# grpc-enrollment-system

## Collaborators
* Anthony Libut
* John Ryan Balajadia
* Daniel Pua
* Elisha Ong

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