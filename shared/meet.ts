const HOST = "meet.google.com";
/** A meeting code ("abc-defg-hij"), or the nickname form Google Workspace uses. */
const MEETING_PATH = /^\/(?:[a-z]{3}-[a-z]{4}-[a-z]{3}|lookup\/[a-z0-9]{1,64})$/;

/** The plain https link to a Google Meet meeting, or null for anything else. Drops account and tracking parameters. */
export function parseMeetUrl(text: string): string | null {
  let url: URL;
  try {
    url = new URL(text.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.host !== HOST || url.username || url.password) return null;
  const path = url.pathname.toLowerCase().replace(/\/$/, "");
  return MEETING_PATH.test(path) ? `https://${HOST}${path}` : null;
}
