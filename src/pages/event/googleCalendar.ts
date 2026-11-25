import type { CalendarEntry } from "../../../shared/api.ts";
import { parseMeetUrl } from "../../../shared/meet.ts";

/*
  Adds events to the signed-in person's own Google Calendar, entirely in the browser. The access
  token lives in this module's memory until it expires or the page closes. It is never stored and
  never sent to our server.
*/

const SCRIPT_URL = "https://accounts.google.com/gsi/client";
const SCOPE = "https://www.googleapis.com/auth/calendar.events";
const EVENTS_URL = "https://www.googleapis.com/calendar/v3/calendars/primary/events";
/** Conferences are only honoured when asked for, and no one is emailed about the event. */
const WRITE_OPTIONS = "conferenceDataVersion=1&sendUpdates=none";
const REQUEST_TIMEOUT_MS = 15_000;
/** Tokens are dropped a little early, so one can't expire between check and use. */
const EXPIRY_MARGIN_MS = 60_000;
const MEET_POLL_MS = 1000;
const MEET_POLLS = 15;

type TokenResponse = { access_token?: string; expires_in?: number | string; error?: string };
type OAuth2 = {
  initTokenClient(config: {
    client_id: string;
    scope: string;
    callback: (response: TokenResponse) => void;
    error_callback: (error: { type: string }) => void;
  }): { requestAccessToken(options?: { prompt?: string }): void };
  hasGrantedAllScopes(response: TokenResponse, ...scopes: string[]): boolean;
};

declare global {
  interface Window {
    google?: { accounts?: { oauth2?: OAuth2 } };
  }
}

type GoogleEvent = {
  id: string;
  status?: string;
  hangoutLink?: string;
  conferenceData?: {
    createRequest?: { status?: { statusCode?: "pending" | "success" | "failure" } };
    entryPoints?: { entryPointType?: string; uri?: string }[];
  };
};

/** Carries a message written for the person, not for logs. */
export class GoogleCalendarError extends Error {}

let scriptLoad: Promise<OAuth2> | undefined;

function loadOAuth(): Promise<OAuth2> {
  scriptLoad ??= new Promise<OAuth2>((resolve, reject) => {
    const script = document.createElement("script");
    const fail = () => {
      scriptLoad = undefined;
      script.remove();
      reject(new GoogleCalendarError("Couldn't load Google sign-in. Check your connection or ad blocker, then try again."));
    };
    script.src = SCRIPT_URL;
    script.async = true;
    script.onerror = fail;
    script.onload = () => {
      const oauth = window.google?.accounts?.oauth2;
      if (oauth) resolve(oauth);
      else fail();
    };
    document.head.append(script);
  });
  return scriptLoad;
}

let token: { value: string; expiresAt: number } | undefined;

function signInError(type: string) {
  switch (type) {
    case "popup_failed_to_open":
      return new GoogleCalendarError("Your browser blocked the Google sign-in window. Allow pop-ups for this site, then try again.");
    case "popup_closed":
      return new GoogleCalendarError("Google sign-in was closed before it finished.");
    case "access_denied":
      return new GoogleCalendarError("Google Calendar access wasn't allowed, so nothing was added.");
    default:
      return new GoogleCalendarError("Google sign-in didn't work. Try again.");
  }
}

async function accessToken(clientId: string): Promise<string> {
  if (token && token.expiresAt > Date.now()) return token.value;
  token = undefined;
  const oauth = await loadOAuth();
  return new Promise<string>((resolve, reject) => {
    oauth
      .initTokenClient({
        client_id: clientId,
        scope: SCOPE,
        callback: (response) => {
          // With granular consent, a person can finish signing in without ticking the calendar box.
          if (response.error || !response.access_token || !oauth.hasGrantedAllScopes(response, SCOPE)) {
            reject(signInError(response.error ?? "access_denied"));
            return;
          }
          token = { value: response.access_token, expiresAt: Date.now() + Number(response.expires_in ?? 0) * 1000 - EXPIRY_MARGIN_MS };
          resolve(response.access_token);
        },
        error_callback: (error) => reject(signInError(error.type)),
      })
      .requestAccessToken({ prompt: "" });
  });
}

const HTTP = { badRequest: 400, unauthorized: 401, forbidden: 403, conflict: 409 } as const;

async function send(auth: string, path: string, init?: { method: "POST" | "PATCH"; body: unknown }): Promise<Response> {
  try {
    return await fetch(`${EVENTS_URL}${path}`, {
      method: init?.method ?? "GET",
      headers: { Authorization: `Bearer ${auth}`, ...(init ? { "Content-Type": "application/json" } : {}) },
      body: init ? JSON.stringify(init.body) : undefined,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch {
    throw new GoogleCalendarError("Couldn't reach Google Calendar. Check your connection, then try again.");
  }
}

async function readEvent(response: Response): Promise<GoogleEvent> {
  if (response.ok) return response.json() as Promise<GoogleEvent>;
  switch (response.status) {
    case HTTP.unauthorized:
      token = undefined;
      throw new GoogleCalendarError("Your Google sign-in expired. Try again to sign back in.");
    case HTTP.forbidden:
      throw new GoogleCalendarError("Google refused access to your calendar.");
    case HTTP.badRequest:
      throw new GoogleCalendarError("Google couldn't create a Meet link with this account.");
    default:
      throw new GoogleCalendarError(`Google Calendar didn't respond as expected (${response.status}). Try again.`);
  }
}

/**
 * The same event at the same time always gets the same Google id, so a retry after a lost response
 * finds the first copy instead of adding a second. Google allows only a–v and digits in ids.
 */
function googleEventId(eventId: number, entry: CalendarEntry) {
  const site = Array.from(new TextEncoder().encode(window.location.origin), (b) => b.toString(16).padStart(2, "0")).join("");
  return `f${site}e${eventId}t${Date.parse(entry.starts_at) / 1000}`;
}

const meetRequest = (requestId: string) => ({ createRequest: { requestId, conferenceSolutionKey: { type: "hangoutsMeet" } } });

function meetLink(event: GoogleEvent): string | null {
  const video = event.conferenceData?.entryPoints?.find((p) => p.entryPointType === "video")?.uri;
  return parseMeetUrl(event.hangoutLink ?? video ?? "");
}

const meetStatus = (event: GoogleEvent) => event.conferenceData?.createRequest?.status?.statusCode;

/** Adds the event to the person's primary calendar with a new Meet link, and returns that link. */
export async function addWithMeet(clientId: string, eventId: number, entry: CalendarEntry): Promise<string> {
  const auth = await accessToken(clientId);
  const id = googleEventId(eventId, entry);
  const path = `/${id}`;
  const body = {
    summary: entry.title,
    location: entry.location,
    description: entry.details,
    start: { dateTime: entry.starts_at, timeZone: entry.time_zone },
    end: { dateTime: entry.ends_at, timeZone: entry.time_zone },
  };

  const inserted = await send(auth, `?${WRITE_OPTIONS}`, { method: "POST", body: { ...body, id, conferenceData: meetRequest(id) } });
  let event: GoogleEvent;
  if (inserted.status === HTTP.conflict) {
    event = await readEvent(await send(auth, path));
    const deleted = event.status === "cancelled";
    if (deleted || (!meetLink(event) && meetStatus(event) !== "pending")) {
      // A used request id would hand back the old conference, so a new one is needed here.
      const conferenceData = meetRequest(`${id}-${Date.now()}`);
      const restored = deleted ? { ...body, status: "confirmed" } : {};
      event = await readEvent(await send(auth, `${path}?${WRITE_OPTIONS}`, { method: "PATCH", body: { ...restored, conferenceData } }));
    }
  } else {
    event = await readEvent(inserted);
  }

  for (let poll = 0; ; poll++) {
    const link = meetLink(event);
    if (link) return link;
    if (meetStatus(event) === "failure") {
      throw new GoogleCalendarError("The event is in your calendar, but Google couldn't create its Meet link. Try again.");
    }
    if (poll === MEET_POLLS) {
      throw new GoogleCalendarError("The event is in your calendar, but its Meet link isn't ready yet. Try again in a minute.");
    }
    await new Promise((resolve) => setTimeout(resolve, MEET_POLL_MS));
    event = await readEvent(await send(auth, path));
  }
}
