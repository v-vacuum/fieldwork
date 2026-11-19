import type { ErrorRequestHandler } from "express";
import { z } from "zod";

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export const notFound = (what: string) => new HttpError(404, `${what} not found.`);

export function parse<T extends z.ZodType>(schema: T, input: unknown): z.infer<T> {
  const result = schema.safeParse(input);
  if (!result.success) {
    const issue = result.error.issues[0];
    const field = issue.path.join(".");
    throw new HttpError(400, field ? `${field}: ${issue.message}` : issue.message);
  }
  return result.data;
}

export const id = z.coerce.number().int().positive();
export const money = z.coerce.number().nonnegative("Must be zero or more");
export const count = z.coerce.number().int("Must be a whole number").nonnegative("Must be zero or more");
export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");
export const clockTime = z.string().regex(/^\d{2}:\d{2}$/, "Use HH:MM");

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message });
    return;
  }
  const pgErr = err as { code?: string; constraint?: string };
  if (pgErr.code === "23514") {
    res.status(400).json({ error: "Numbers must be zero or more." });
    return;
  }
  console.error(err);
  res.status(500).json({ error: "Something went wrong. Try again." });
};
