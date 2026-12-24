import { z } from "zod";
import {
  MAX_CARDS,
  MAX_CARD_TAG_LENGTH,
  MAX_CARD_TEXT_LENGTH,
  MAX_HISTORY,
  MAX_ID_LENGTH,
  MAX_NOTEBOOK_BYTES,
  MAX_SOURCES,
  MAX_SOURCE_NAME_LENGTH,
  MAX_SOURCE_TEXT_LENGTH,
  MAX_SOURCE_URL_LENGTH,
  sanitizeExternalUrl,
  type NotebookData,
} from "./notebook-utils";

const DANGEROUS_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const MAX_JSON_DEPTH = 16;

export const EMPTY_NOTEBOOK: NotebookData = {
  cards: [],
  sources: [],
  history: [],
};

/**
 * Detect prototype-pollution keys anywhere in a parsed JSON structure.
 * Uses Object.getOwnPropertyNames to catch own "__proto__" properties created by JSON.parse.
 */
export function hasDangerousKeys(value: unknown, depth = 0): boolean {
  if (depth > MAX_JSON_DEPTH) return true;
  if (value === null || typeof value !== "object") return false;

  if (Array.isArray(value)) {
    for (const item of value) {
      if (hasDangerousKeys(item, depth + 1)) return true;
    }
    return false;
  }

  for (const key of Object.getOwnPropertyNames(value)) {
    if (DANGEROUS_KEYS.has(key)) return true;
    const nested = (value as Record<string, unknown>)[key];
    if (hasDangerousKeys(nested, depth + 1)) return true;
  }
  return false;
}

const cardSchema = z
  .object({
    id: z.string().min(1).max(MAX_ID_LENGTH),
    question: z.string().max(MAX_CARD_TEXT_LENGTH),
    answer: z.string().max(MAX_CARD_TEXT_LENGTH),
    excerpt: z.string().max(MAX_CARD_TEXT_LENGTH),
    source: z.string().min(1).max(MAX_ID_LENGTH),
    tag: z.string().max(MAX_CARD_TAG_LENGTH),
    status: z.enum(["approved", "pending", "discarded"]),
    seen: z.number().int().min(0).max(1_000_000),
    known: z.number().int().min(0).max(1_000_000),
  })
  .strict()
  .refine((card) => card.known <= card.seen, {
    message: "Card known count cannot exceed seen count.",
  });

const sourceSchema = z
  .object({
    id: z.string().min(1).max(MAX_ID_LENGTH),
    name: z.string().min(1).max(MAX_SOURCE_NAME_LENGTH),
    text: z.string().max(MAX_SOURCE_TEXT_LENGTH),
    url: z.string().max(MAX_SOURCE_URL_LENGTH).optional(),
  })
  .strict()
  .superRefine((source, ctx) => {
    if (source.url === undefined || source.url.trim() === "") return;
    if (sanitizeExternalUrl(source.url) === null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["url"],
        message: "Source URL must use http:// or https://.",
      });
    }
  });

const historyEntrySchema = z
  .object({
    date: z.string().min(1).max(64),
    known: z.boolean(),
    card: z.string().min(1).max(MAX_ID_LENGTH),
  })
  .strict();

const coreNotebookShape = {
  cards: z.array(cardSchema).max(MAX_CARDS),
  sources: z.array(sourceSchema).max(MAX_SOURCES),
  history: z.array(historyEntrySchema).max(MAX_HISTORY),
};

export const notebookDataSchema = z.object(coreNotebookShape).strict();

export const backupPayloadSchema = z
  .object({
    version: z.literal(1).optional(),
    ...coreNotebookShape,
  })
  .strict();

function normalizeNotebook(
  parsed: z.infer<typeof backupPayloadSchema>,
): NotebookData {
  return {
    cards: parsed.cards.map((c) => ({
      id: c.id,
      question: c.question,
      answer: c.answer,
      excerpt: c.excerpt,
      source: c.source,
      tag: c.tag,
      status: c.status,
      seen: c.seen,
      known: c.known,
    })),
    sources: parsed.sources.map((s) => {
      const normalizedUrl = sanitizeExternalUrl(s.url);
      return normalizedUrl
        ? { id: s.id, name: s.name, text: s.text, url: normalizedUrl }
        : { id: s.id, name: s.name, text: s.text };
    }),
    history: parsed.history.map((h) => ({
      date: h.date,
      known: h.known,
      card: h.card,
    })),
  };
}

export function validateNotebookData(
  value: unknown,
  options: { allowVersion?: boolean } = {},
): NotebookData | null {
  if (hasDangerousKeys(value)) return null;
  const schema = options.allowVersion
    ? backupPayloadSchema
    : notebookDataSchema;
  const result = schema.safeParse(value);
  if (!result.success) return null;
  return normalizeNotebook(result.data);
}

export function isValidNotebookData(value: unknown): value is NotebookData {
  return validateNotebookData(value, { allowVersion: false }) !== null;
}

export type ParseNotebookResult =
  | { ok: true; data: NotebookData }
  | { ok: false; error: string; status: 400 | 413 };

export function parseNotebookJson(
  rawText: string,
  options: { allowVersion?: boolean; maxBytes?: number } = {},
): ParseNotebookResult {
  const maxBytes = options.maxBytes ?? MAX_NOTEBOOK_BYTES;
  if (new TextEncoder().encode(rawText).byteLength > maxBytes) {
    return {
      ok: false,
      status: 413,
      error:
        "Notebook is too large. Export a backup and reduce the source size.",
    };
  }

  let decoded: unknown;
  try {
    decoded = JSON.parse(rawText);
  } catch {
    return { ok: false, status: 400, error: "Invalid notebook" };
  }

  const normalized = validateNotebookData(decoded, {
    allowVersion: options.allowVersion,
  });
  if (!normalized) {
    return { ok: false, status: 400, error: "Invalid notebook" };
  }

  return { ok: true, data: normalized };
}
