export type ChatGPTUser = {
  userId: string;
  displayName: string;
  email: string;
  fullName: string | null;
};

export const USER_ID_HEADER = "oai-authenticated-user-id";
export const USER_EMAIL_HEADER = "oai-authenticated-user-email";
export const USER_FULL_NAME_HEADER = "oai-authenticated-user-full-name";
export const USER_FULL_NAME_ENCODING_HEADER =
  "oai-authenticated-user-full-name-encoding";
export const PERCENT_ENCODED_UTF8 = "percent-encoded-utf-8";
export const SIGN_IN_PATH = "/signin-with-chatgpt";
export const SIGN_OUT_PATH = "/signout-with-chatgpt";
export const CALLBACK_PATH = "/callback";

const CONTROL_CHARS_RE = /[\u0000-\u001f\u007f]/;
const MAX_USER_ID_LENGTH = 256;
const MAX_EMAIL_LENGTH = 320;
const MAX_FULL_NAME_LENGTH = 256;

export interface HeaderReader {
  get(name: string): string | null;
}

export function parseChatGPTUserFromHeaders(
  requestHeaders: HeaderReader,
): ChatGPTUser | null {
  const rawUserId = requestHeaders.get(USER_ID_HEADER);
  const rawEmail = requestHeaders.get(USER_EMAIL_HEADER);
  if (!rawUserId || !rawEmail) return null;

  const userId = rawUserId.trim();
  const email = rawEmail.trim();
  if (
    !userId ||
    userId.length > MAX_USER_ID_LENGTH ||
    CONTROL_CHARS_RE.test(userId)
  ) {
    return null;
  }
  if (
    !email ||
    email.length > MAX_EMAIL_LENGTH ||
    !email.includes("@") ||
    CONTROL_CHARS_RE.test(email)
  ) {
    return null;
  }

  const encodedFullName = requestHeaders.get(USER_FULL_NAME_HEADER);
  const decodedFullName =
    encodedFullName &&
    requestHeaders.get(USER_FULL_NAME_ENCODING_HEADER) === PERCENT_ENCODED_UTF8
      ? safeDecodeURIComponent(encodedFullName)
      : null;

  const trimmedFullName = decodedFullName?.trim() ?? "";
  const fullName =
    trimmedFullName &&
    trimmedFullName.length <= MAX_FULL_NAME_LENGTH &&
    !CONTROL_CHARS_RE.test(trimmedFullName)
      ? trimmedFullName
      : null;

  return {
    userId,
    displayName: fullName ?? email,
    email,
    fullName,
  };
}

export function chatGPTSignInPath(returnTo: string): string {
  const safeReturnTo = safeRelativeReturnPath(returnTo);
  return `${SIGN_IN_PATH}?return_to=${encodeURIComponent(safeReturnTo)}`;
}

export function chatGPTSignOutPath(returnTo = "/"): string {
  const safeReturnTo = safeRelativeReturnPath(returnTo);
  return `${SIGN_OUT_PATH}?return_to=${encodeURIComponent(safeReturnTo)}`;
}

export function safeRelativeReturnPath(value: string): string {
  if (
    !value ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.startsWith("/\\") ||
    CONTROL_CHARS_RE.test(value)
  ) {
    return "/";
  }

  let url: URL;
  try {
    url = new URL(value, "https://app.local");
  } catch {
    return "/";
  }
  if (url.origin !== "https://app.local") return "/";
  if (isReservedAuthPath(url.pathname)) return "/";

  return `${url.pathname}${url.search}${url.hash}`;
}

function isReservedAuthPath(pathname: string): boolean {
  return (
    pathname === SIGN_IN_PATH ||
    pathname === SIGN_OUT_PATH ||
    pathname === CALLBACK_PATH
  );
}

function safeDecodeURIComponent(value: string): string | null {
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
}
