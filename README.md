# inventory-api

API for tracking the movement of materials in a warehouse. Built with TypeScript, Express and Drizzle on a SQLite file.

The project is a skeleton: it has a database connection, migrations, tests and `GET /health`, but no tables or business endpoints yet.

## Setup

Requires Node.js 22.17 or later.

```sh
npm install
npm run dev
```

Check that the server works:

```sh
curl -i http://localhost:3000/health
```

`GET /health` returns `200 {"status":"ok"}` when the server and the database work, and `503 {"status":"error"}` when the database does not respond.

## Configuration

The defaults work without any setup. To change them, copy `.env.example` to `.env`.

| Variable        | Default               | Meaning                          |
| --------------- | --------------------- | -------------------------------- |
| `PORT`          | `3000`                | Port the HTTP server listens on  |
| `DATABASE_PATH` | `./data/inventory.db` | Path to the SQLite database file |

The server creates the database file and its directory at the first start.

## Scripts

| Command               | What it does                                          |
| --------------------- | ----------------------------------------------------- |
| `npm run dev`         | Start the server and restart it on changes            |
| `npm run build`       | Compile to `dist/`                                    |
| `npm start`           | Start the compiled server                             |
| `npm test`            | Run the tests                                         |
| `npm run typecheck`   | Check types                                           |
| `npm run lint`        | Check code style and formatting                       |
| `npm run format`      | Fix formatting and apply safe lint fixes              |
| `npm run db:generate` | Create a migration from changes in `src/db/schema.ts` |
| `npm run db:migrate`  | Apply pending migrations without starting the server  |

## Migrations

The server applies pending migrations at startup. A failed migration stops the startup, so stop the server and copy the database file before you update.
