import { STATUS_CODES } from "node:http";
import type { ErrorRequestHandler, RequestHandler } from "express";

export const notFoundHandler: RequestHandler = (_req, res) => {
  res.status(404).json({ error: "Not found" });
};

// Express recognizes an error handler by its four parameters.
export const errorHandler: ErrorRequestHandler = (error, _req, res, next) => {
  // Express and its body parser mark errors in the request with a 4xx status.
  // Their messages can repeat the input, so they are not returned.
  if (error?.status >= 400 && error?.status < 500 && !res.headersSent) {
    const message =
      error.type === "entity.parse.failed"
        ? "Malformed JSON"
        : STATUS_CODES[error.status];
    res.status(error.status).json({ error: message });
    return;
  }
  console.error("Unexpected error:", error);
  if (res.headersSent) {
    next(error);
    return;
  }
  res.status(500).json({ error: "Internal server error" });
};
