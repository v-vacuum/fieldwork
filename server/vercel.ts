import type { IncomingMessage, ServerResponse } from "node:http";
import { app } from "./app.ts";

/** Vercel function entry. Every /api request is routed here; Express sees the original URL. */
export default function handler(req: IncomingMessage, res: ServerResponse) {
  app(req as Parameters<typeof app>[0], res as Parameters<typeof app>[1]);
}
