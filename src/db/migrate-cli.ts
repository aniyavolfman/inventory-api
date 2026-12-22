import { loadConfig } from "../config.js";
import { openDatabase } from "./database.js";

const { databasePath } = loadConfig(process.env);

// Opening the database applies pending migrations.
openDatabase(databasePath).$client.close();
console.log(`Migrations applied to ${databasePath}`);
