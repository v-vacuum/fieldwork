import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { one, query } from "./db.ts";

export const SESSION_COOKIE = "fw_session";
const SESSION_DAYS = 30;

export function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(password, salt, 64).toString("hex")}`;
}

export function verifyPassword(password: string, stored: string) {
  const [salt, hash] = stored.split(":");
  const expected = Buffer.from(hash, "hex");
  const actual = scryptSync(password, salt, 64);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export function readCookie(req: Request, name: string) {
  const header = req.headers.cookie ?? "";
  for (const part of header.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return decodeURIComponent(v.join("="));
  }
  return undefined;
}

export async function createSession(res: Response, userId: number) {
  const token = randomBytes(32).toString("hex");
  const expires = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await query("insert into sessions (token, user_id, expires_at) values ($1, $2, $3)", [token, userId, expires]);
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    expires,
  });
}

export async function destroySession(req: Request, res: Response) {
  const token = readCookie(req, SESSION_COOKIE);
  if (token) await query("delete from sessions where token = $1", [token]);
  res.clearCookie(SESSION_COOKIE);
}

export async function sessionUser(req: Request) {
  const token = readCookie(req, SESSION_COOKIE);
  if (!token) return undefined;
  return one<{ id: number; email: string }>(
    "select u.id, u.email from sessions s join users u on u.id = s.user_id where s.token = $1 and s.expires_at > now()",
    [token],
  );
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const user = await sessionUser(req);
  if (!user) {
    res.status(401).json({ error: "Sign in to continue." });
    return;
  }
  next();
}
