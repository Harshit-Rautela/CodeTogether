CodeTogether
CodeTogether is a collaborative coding platform where users can create
coding rooms, invite others, and work together in a shared code editor.
It combines real-time code collaboration with room-based file
management, participant presence, chat, and code execution.
Project status: JavaScript and TypeScript execution are
implemented in the browser. Python execution is integrated through the
OnlineCompiler API. Java and C++ execution are planned/in progress.
Interactive stdin (typing input while a program is running) is not
currently supported.

Features
Authentication and rooms
- User registration and login using JWT authentication stored in an
  HttpOnly cookie.
- Protected application routes and session restoration.
- Create and join coding rooms.
- Room ownership and member roles.
- Room lifecycle controls, including archive, restore, and delete.
- Archived rooms are read-only.
Collaborative workspace
- Monaco Editor for code editing.
- Yjs and Hocuspocus for real-time collaborative editing.
- Live participant presence and activity indicators.
- Shared file explorer with create, rename, and delete operations.
- Socket.IO events to synchronize file changes across room members.
- Room chat with persisted message history and real-time message
  delivery.
Code execution
- JavaScript execution using a Web Worker.
- TypeScript transpilation using the TypeScript compiler API, followed
  by browser execution.
- Python execution through a backend endpoint connected to
  OnlineCompiler.
- Execution output, errors, status, and basic runtime information are
  displayed in the workspace.
- Execution can be stopped from the workspace for browser-based
  JavaScript/TypeScript runs.
Current limitations - Interactive stdin is not supported. The Python
API accepts stdin before execution starts; it cannot pause at
input(). - TypeScript is transpiled with transpileModule; this is
not a full project-wide semantic type-check. - Java and C++ runners are
not yet included in the current implementation. - Browser Web Worker
execution is a lightweight execution environment, not a hardened
security sandbox for hostile code.
Tech Stack
Frontend - React, Vite, React Router, Axios - Monaco Editor
(@monaco-editor/react) - Yjs, y-monaco, Hocuspocus provider -
Socket.IO Client - TypeScript compiler API - Lucide React

Backend - Node.js, Express - MongoDB and Mongoose - JWT
authentication - Socket.IO - Hocuspocus and Yjs - Zod - OnlineCompiler
API for Python execution
Architecture overview
React + Monaco Editor
        |
        | REST API / Socket.IO
        v
Node.js + Express backend
        |
        +---- MongoDB (users, rooms, members, files, chat)
        |
        +---- Socket.IO (presence, chat, file events)
        |
        +---- Hocuspocus (Yjs collaboration)
        |
        +---- OnlineCompiler API (Python execution)
The frontend handles JavaScript execution in a Web Worker and TypeScript
transpilation in the browser. Python execution is sent to the
authenticated backend, which verifies room membership and room status
before forwarding the request to OnlineCompiler.
Project structure
The project is split into separate frontend and backend applications:
CodeTogether/
├── client/
│   ├── src/
│   │   ├── components/
│   │   ├── context/
│   │   ├── hooks/
│   │   ├── pages/
│   │   ├── services/
│   │   └── utils/
│   └── package.json
│
└── server/
    ├── controllers/
    ├── middleware/
    ├── models/
    ├── routes/
    ├── config/
    ├── app.js
    ├── server.js
    └── package.json
Directory names may vary as the project evolves.
Getting started
Prerequisites
- Node.js (compatible with the dependencies in the project)
- npm
- MongoDB database (local MongoDB or MongoDB Atlas)
- An OnlineCompiler API key for Python execution
1. Clone the repository
git clone <repository-url>
cd CodeTogether
2. Install backend dependencies
cd server
npm install
Create a .env file in the server directory. Example configuration
(confirm the database and authentication variable names against your
source code):
PORT=5000
CLIENT_URL=http://localhost:5173
COLLAB_PORT=1234

# Use the exact names expected by your backend
MONGO_URI=<your-mongodb-connection-string>
JWT_SECRET=<your-long-random-secret>

# OnlineCompiler
ONLINECOMPILER_API_URL=https://api.onlinecompiler.io/api/run-code-sync/
ONLINECOMPILER_API_KEY=<your-api-key>
Never commit real credentials or API keys.
3. Start the backend
From the server directory, run the development script configured in
server/package.json (for example):
npm run dev
4. Install frontend dependencies
Open another terminal:
cd client
npm install
Create a .env file in the client directory:
VITE_API_URL=http://localhost:5000/api
VITE_SOCKET_URL=http://localhost:5000
5. Start the frontend
From the client directory:
npm run dev
Open the local URL printed by Vite (usually http://localhost:5173).
Environment variables
  Variable                   Used by                 Purpose
  PORT                     Backend                 Express HTTP server
port

  CLIENT_URL               Backend                 Allowed frontend origin
for credentialed CORS

  COLLAB_PORT              Backend                 Hocuspocus
collaboration server
port

  VITE_API_URL             Frontend                Base URL for backend
REST API

  VITE_SOCKET_URL          Frontend                Socket.IO server URL

  ONLINECOMPILER_API_URL   Backend                 OnlineCompiler
execution endpoint
ONLINECOMPILER_API_KEY   Backend                 Secret OnlineCompiler
API key
MONGO_URI and JWT_SECRET are illustrative names above. Confirm the
exact names read by your backend before configuring them.
Code execution notes
JavaScript
JavaScript code runs in a Web Worker so execution does not block the
main UI thread. The runner captures console output and supports stopping
a running worker.
TypeScript
TypeScript source is transpiled in the browser using the TypeScript
compiler API and then executed using the JavaScript runner. The current
implementation is intended for standalone scripts, not full TypeScript
project builds.
Python
Python code is submitted to the backend endpoint:
POST /api/rooms/:roomId/execute
The backend authenticates the user, checks room membership, and verifies
that the room is active before sending the code to OnlineCompiler. The
API key must remain on the backend and must never be exposed through a
VITE_ frontend environment variable.
Security considerations
- Keep JWT secrets, database credentials, and third-party API keys in
  server-side environment variables.
- Do not commit .env files.
- Keep authentication and room-membership checks on protected backend
  operations.
- Treat execution of user-supplied code as a security-sensitive
  feature.
- Browser Web Workers provide responsiveness and basic isolation, but
  should not be treated as a security boundary against malicious code.
- Review the execution provider's current limits, terms, and security
  guarantees before using it publicly.
- Add appropriate request rate limits, output limits, and abuse
  controls before opening code execution to a wider audience.
Development status
  Area                                      Status
  Authentication and protected routes       Implemented
Room creation and membership              Implemented
Real-time collaborative editing           Implemented
Participant presence                      Implemented
Room chat                                 Implemented
Real-time file explorer synchronization   Implemented
JavaScript runner                         Implemented
TypeScript runner                         Implemented
Python API integration                    Implemented and tested
Interactive stdin                         Not implemented
C++ runner                                Planned / in progress
Java runner                               Planned / in progress
