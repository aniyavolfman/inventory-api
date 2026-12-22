import { createApp } from "./app.js";
import { loadConfig } from "./config.js";
import { openDatabase } from "./db/database.js";

const { port, databasePath } = loadConfig(process.env);
const db = openDatabase(databasePath);

const server = createApp(db).listen(port, (error) => {
  if (error) {
    throw error;
  }
  console.log(`Server is listening on port ${port}`);
});

const SHUTDOWN_GRACE_MS = 5000;

let shuttingDown = false;

function shutdown() {
  // Ctrl+C under npm can deliver the signal twice.
  if (shuttingDown) {
    return;
  }
  shuttingDown = true;
  server.close(() => {
    db.$client.close();
    console.log("Server stopped");
  });
  // Without this, a client that keeps its connection open blocks the exit.
  setTimeout(() => server.closeAllConnections(), SHUTDOWN_GRACE_MS).unref();
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
