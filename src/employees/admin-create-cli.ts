import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { loadConfig } from "../config.js";
import { openDatabase } from "../db/database.js";
import { createAdministrator, EmployeeDataError } from "./employees.js";

if (!process.stdin.isTTY) {
  fail("admin:create asks for a password, so it must run in a terminal");
}

let muted = false;
const readline = createInterface({
  input: process.stdin,
  // Readline echoes what is typed to its output. Muting the output hides it.
  output: new Writable({
    write(chunk, _encoding, callback) {
      if (!muted) {
        process.stdout.write(chunk);
      }
      callback();
    },
  }),
  terminal: true,
  // Otherwise the arrow keys could bring back an earlier answer.
  historySize: 0,
});
// Ctrl+C and Ctrl+D close the interface and leave the question unanswered.
const onCancel = () => fail("\nCancelled");
readline.on("close", onCancel);

const { databasePath } = loadConfig(process.env);
const db = openDatabase(databasePath);

const username = await readline.question("Username: ");
const fullName = await readline.question("Full name: ");
const password = await askHidden("Password (15 to 128 characters): ");
const repeated = await askHidden("Repeat the password: ");
readline.off("close", onCancel);
readline.close();

if (password !== repeated) {
  fail("The passwords do not match");
}

try {
  const employee = await createAdministrator(db, {
    username,
    fullName,
    password,
  });
  console.log(
    `Administrator "${employee.username}" created in ${databasePath}`,
  );
} catch (error) {
  if (!(error instanceof EmployeeDataError)) {
    throw error;
  }
  fail(error.message);
} finally {
  db.$client.close();
}

async function askHidden(question: string): Promise<string> {
  process.stdout.write(question);
  muted = true;
  const answer = await readline.question("");
  muted = false;
  process.stdout.write("\n");
  return answer;
}

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}
