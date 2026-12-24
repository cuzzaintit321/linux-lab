export type CardStatus = "approved" | "pending" | "discarded";

export type Card = {
  id: string;
  question: string;
  answer: string;
  excerpt: string;
  source: string;
  tag: string;
  status: CardStatus;
  seen: number;
  known: number;
};

export type Source = {
  id: string;
  name: string;
  text: string;
  url?: string;
};

export type HistoryEntry = {
  date: string;
  known: boolean;
  card: string;
};

export type NotebookData = {
  cards: Card[];
  sources: Source[];
  history: HistoryEntry[];
};

export const MAX_ID_LENGTH = 128;
export const MAX_SOURCE_NAME_LENGTH = 200;
export const MAX_SOURCE_TEXT_LENGTH = 100_000;
export const MAX_SOURCE_URL_LENGTH = 2048;
export const MAX_CARD_TEXT_LENGTH = 20_000;
export const MAX_CARD_TAG_LENGTH = 120;
export const MAX_DRAFTS_PER_SOURCE = 100;
export const MAX_NOTEBOOK_BYTES = 2_000_000;
export const MAX_SOURCES = 2_000;
export const MAX_CARDS = 10_000;
export const MAX_HISTORY = 20_000;

export const DEMO_NOTES = [
  "SSH provides encrypted remote access to another machine.",
  "systemctl status nginx shows the status of the nginx service.",
  "journalctl -u nginx shows journal entries for the nginx service.",
  "The chmod command changes file permissions.",
  "The chown command changes file ownership.",
  "ip address shows IP addresses assigned to network interfaces.",
  "df -h displays filesystem disk space usage in human-readable units.",
  "du -sh reports the total size of a directory in human-readable units.",
  "ps aux lists running processes.",
  "A Docker image is a template used to create containers.",
  "A Docker volume persists data independently of a container's lifecycle.",
  "Before changing a service configuration, make a backup of its configuration file.",
].join("\n");

const CONTROL_OR_SPACE_RE = /[\u0000-\u001f\u007f\s]/;

/**
 * Validate and normalize external source URLs.
 * Only http: and https: URLs without embedded credentials are permitted.
 */
export function sanitizeExternalUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_SOURCE_URL_LENGTH) return null;
  if (CONTROL_OR_SPACE_RE.test(trimmed)) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return null;
  }
  if (parsed.username || parsed.password || !parsed.hostname) {
    return null;
  }

  return parsed.toString();
}

export function isValidExternalUrl(raw: unknown): boolean {
  return sanitizeExternalUrl(raw) !== null;
}

export function generateId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  const random = new Uint32Array(3);
  crypto.getRandomValues(random);
  return `${Date.now().toString(36)}-${Array.from(random, (n) => n.toString(36)).join("-")}`;
}

export function extractDraftCards(
  source: Pick<Source, "id" | "name" | "text">,
): Card[] {
  const safeName = source.name.trim() || "Untitled source";
  return source.text
    .split(/\n+|(?<=[.!?])\s+(?=[A-Z])/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 15)
    .slice(0, MAX_DRAFTS_PER_SOURCE)
    .map((rawExcerpt, index) => {
      const excerpt = rawExcerpt.slice(0, MAX_CARD_TEXT_LENGTH);
      const match = excerpt.match(
        /^(.{2,65}?)\s+(provides|shows|displays|reports|changes|lists|persists|is|are)\s+(.+)$/i,
      );
      const verb = match?.[2] ?? "";
      const isLinking = /^(is|are)$/i.test(verb);
      const question = match
        ? `What ${isLinking ? verb.toLowerCase() : "does"} ${match[1]}${isLinking ? "" : " do"}?`
        : `Recall note ${index + 1} from ${safeName}: what does it say?`;

      return {
        id: generateId(),
        question: question.slice(0, MAX_CARD_TEXT_LENGTH),
        answer: excerpt,
        excerpt,
        source: source.id,
        tag: "Linux fundamentals",
        status: "pending" as const,
        seen: 0,
        known: 0,
      };
    });
}

export function filterApprovedCards(
  cards: readonly Card[],
  query: string,
  tag: string,
): Card[] {
  const normalizedQuery = query.trim().toLowerCase();
  return cards.filter((card) => {
    if (card.status !== "approved") return false;
    if (tag !== "All topics" && card.tag !== tag) return false;
    if (!normalizedQuery) return true;
    return `${card.question} ${card.answer} ${card.tag}`
      .toLowerCase()
      .includes(normalizedQuery);
  });
}

export function getInitials(displayName: string): string {
  const tokens = displayName
    .trim()
    .split(/[\s@._-]+/)
    .map((part) => part.replace(/[^A-Za-z0-9]/g, ""))
    .filter(Boolean);
  if (tokens.length === 0) return "LL";
  if (tokens.length === 1) return tokens[0].slice(0, 2).toUpperCase();
  return `${tokens[0][0]}${tokens[1][0]}`.toUpperCase();
}
