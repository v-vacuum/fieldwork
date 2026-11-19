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

/** Route and query params arrive as strings, so ids are coerced. JSON bodies must send real numbers. */
export const id = z.coerce.number().int().positive();
export const amount = z.number("Must be a number").finite().nonnegative("Must be zero or more").max(1e9, "Too large");
export const count = z.number("Must be a number").int("Must be a whole number").nonnegative("Must be zero or more").max(1e9, "Too large");
export const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD")
  .refine((d) => {
    const parsed = new Date(`${d}T00:00:00Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(d);
  }, "Not a real date");
export const clockTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM");

const PG_ERRORS: Record<string, [number, string]> = {
  "23514": [400, "Numbers must be zero or more."],
  "23505": [409, "That already exists."],
  "23503": [400, "That refers to something that doesn't exist."],
  "22003": [400, "A number is too large."],
  "22007": [400, "A date or time is invalid."],
  "22008": [400, "A date or time is invalid."],
};

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message });
    return;
  }
  const mapped = PG_ERRORS[(err as { code?: string }).code ?? ""];
  if (mapped) {
    res.status(mapped[0]).json({ error: mapped[1] });
    return;
  }
  console.error(err);
  res.status(500).json({ error: "Something went wrong. Try again." });
};
