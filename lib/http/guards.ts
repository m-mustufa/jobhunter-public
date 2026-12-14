// Small request checks shared by the API routes and the middleware.

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Cross-site request forgery guard for requests that change something. A browser always says where
 * a cross-site request came from, so a state-changing request whose Origin is another site is
 * refused. Requests with no Origin (scripts, curl) are not browser forgeries and still have to
 * pass the normal sign-in check.
 */
export function isCrossSiteWrite(method: string, headers: Headers, host: string): boolean {
  if (SAFE_METHODS.has(method.toUpperCase())) return false;
  if (headers.get("sec-fetch-site") === "cross-site") return true;
  const origin = headers.get("origin");
  if (!origin || origin === "null") return origin === "null";
  try {
    return new URL(origin).host !== host;
  } catch {
    return true;
  }
}

export class BodyTooLargeError extends Error {
  constructor() {
    super("The request is too large.");
  }
}
export class BadJsonError extends Error {
  constructor() {
    super("Invalid request body.");
  }
}

/** Reads a JSON body, refusing anything bigger than maxBytes before it is parsed. */
export async function readJsonBody(req: Request, maxBytes: number): Promise<unknown> {
  const declared = Number(req.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maxBytes) throw new BodyTooLargeError();
  const text = await req.text();
  if (new TextEncoder().encode(text).length > maxBytes) throw new BodyTooLargeError();
  try {
    return JSON.parse(text);
  } catch {
    throw new BadJsonError();
  }
}
