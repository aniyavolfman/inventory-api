import type { RequestHandler, Response } from "express";
import type { Database } from "../db/database.js";
import type { Employee } from "../employees/employees.js";
import { findSessionEmployee, SESSION_COOKIE } from "./sessions.js";

/** Lets a request pass only with a valid Session. */
export function authenticate(db: Database): RequestHandler {
  return (req, res, next) => {
    const token = readCookie(req.headers.cookie, SESSION_COOKIE);
    const employee = token && findSessionEmployee(db, token);
    if (!employee) {
      res.status(401).json({ error: "Authentication required" });
      return;
    }
    res.locals.employee = employee;
    res.locals.sessionToken = token;
    next();
  };
}

/** Returns the Employee who sent the request. Works only behind `authenticate`. */
export function currentEmployee(res: Response): Employee {
  const { employee } = res.locals;
  if (!employee) {
    throw new Error("currentEmployee needs a route behind authenticate");
  }
  return employee;
}

/** Returns the token of the current Session. Works only behind `authenticate`. */
export function currentSessionToken(res: Response): string {
  const { sessionToken } = res.locals;
  if (!sessionToken) {
    throw new Error("currentSessionToken needs a route behind authenticate");
  }
  return sessionToken;
}

function readCookie(header = "", name: string): string | undefined {
  const prefix = `${name}=`;
  return header
    .split(";")
    .map((pair) => pair.trim())
    .find((pair) => pair.startsWith(prefix))
    ?.slice(prefix.length);
}
