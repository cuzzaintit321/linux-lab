export const API_SECURITY_HEADERS: Record<string, string> = {
  "Cache-Control": "private, no-store",
  Pragma: "no-cache",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy":
    "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
};

export const DOCUMENT_SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "SAMEORIGIN",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy":
    "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  "Content-Security-Policy": [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'self'",
    "form-action 'self'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "style-src 'self' 'unsafe-inline'",
    "script-src 'self' 'unsafe-inline'",
    "connect-src 'self'",
  ].join("; "),
};

/**
 * Validate same-origin semantics on mutating requests (e.g. PUT /api/notebook).
 * Rejects cross-site Sec-Fetch-Site headers and mismatched Origin/Referer headers.
 */
export function isSameOriginMutation(request: Request): boolean {
  let requestUrl: URL;
  try {
    requestUrl = new URL(request.url);
  } catch {
    return false;
  }

  const forwardedProto = request.headers.get("x-forwarded-proto");
  const expectedOrigin =
    requestUrl.protocol === "http:" && forwardedProto === "https"
      ? `https://${requestUrl.host}`
      : requestUrl.origin;

  const secFetchSite = request.headers.get("sec-fetch-site");
  if (secFetchSite !== null) {
    const normalized = secFetchSite.trim().toLowerCase();
    if (normalized !== "same-origin" && normalized !== "none") {
      return false;
    }
  }

  const origin = request.headers.get("origin");
  if (origin !== null) {
    try {
      const parsedOrigin = new URL(origin);
      if (parsedOrigin.origin !== expectedOrigin) return false;
    } catch {
      return false;
    }
  } else {
    const referer = request.headers.get("referer");
    if (referer !== null) {
      try {
        const parsedReferer = new URL(referer);
        if (parsedReferer.origin !== expectedOrigin) return false;
      } catch {
        return false;
      }
    }
  }

  return true;
}

export function applySecurityHeaders(
  response: Response,
  request: Request,
): Response {
  let requestUrl: URL;
  try {
    requestUrl = new URL(request.url);
  } catch {
    return response;
  }

  const headers = new Headers(response.headers);
  const isApiRoute = requestUrl.pathname.startsWith("/api/");
  const targetHeaders = isApiRoute
    ? API_SECURITY_HEADERS
    : DOCUMENT_SECURITY_HEADERS;

  for (const [name, value] of Object.entries(targetHeaders)) {
    if (!headers.has(name)) {
      headers.set(name, value);
    }
  }

  const contentType = headers.get("content-type") ?? "";
  if (
    !isApiRoute &&
    contentType.toLowerCase().includes("text/html") &&
    !headers.has("Cache-Control")
  ) {
    headers.set("Cache-Control", "private, no-store");
  }

  const forwardedProto = request.headers.get("x-forwarded-proto");
  if (
    (requestUrl.protocol === "https:" || forwardedProto === "https") &&
    !headers.has("Strict-Transport-Security")
  ) {
    headers.set(
      "Strict-Transport-Security",
      "max-age=31536000; includeSubDomains",
    );
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
