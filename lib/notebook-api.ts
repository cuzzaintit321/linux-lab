import {
  EMPTY_NOTEBOOK,
  parseNotebookJson,
} from "./notebook-schema";
import { MAX_NOTEBOOK_BYTES } from "./notebook-utils";
import {
  API_SECURITY_HEADERS,
  isSameOriginMutation,
} from "./security-headers";

export type NotebookUser = {
  userId: string;
};

export type NotebookStore = {
  getContent(userId: string): Promise<string | null>;
  upsertContent(userId: string, content: string): Promise<void>;
};

export type NotebookApiDeps = {
  getUser: () => Promise<NotebookUser | null>;
  store: NotebookStore;
};

export function apiJson(body: unknown, status: number): Response {
  return Response.json(body, {
    status,
    headers: API_SECURITY_HEADERS,
  });
}

async function readRequestTextBounded(
  req: Request,
  maxBytes: number,
): Promise<
  | { ok: true; text: string }
  | { ok: false; status: 400 | 413; error: string }
> {
  const contentLengthHeader = req.headers.get("content-length");
  if (contentLengthHeader !== null) {
    const declaredLength = Number(contentLengthHeader);
    if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
      return {
        ok: false,
        status: 413,
        error:
          "Notebook is too large. Export a backup and reduce the source size.",
      };
    }
  }

  if (!req.body) {
    return { ok: false, status: 400, error: "Invalid notebook" };
  }

  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel().catch(() => {});
        return {
          ok: false,
          status: 413,
          error:
            "Notebook is too large. Export a backup and reduce the source size.",
        };
      }
      chunks.push(value);
    }
  } catch {
    return { ok: false, status: 400, error: "Invalid notebook" };
  }

  const merged = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }

  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(merged);
    return { ok: true, text };
  } catch {
    return { ok: false, status: 400, error: "Invalid notebook" };
  }
}

export async function handleGetNotebook(
  deps: NotebookApiDeps,
): Promise<Response> {
  const user = await deps.getUser();
  if (!user) {
    return apiJson({ error: "Sign in required" }, 401);
  }

  try {
    const content = await deps.store.getContent(user.userId);
    if (content === null) {
      return apiJson({ data: EMPTY_NOTEBOOK }, 200);
    }

    const parsed = parseNotebookJson(content, { allowVersion: false });
    if (!parsed.ok) {
      console.error("Stored notebook failed schema validation");
      return apiJson({ error: "Failed to load notebook" }, 500);
    }

    return apiJson({ data: parsed.data }, 200);
  } catch (error) {
    console.error(
      "Failed to read notebook",
      error instanceof Error ? error.name : "UnknownError",
    );
    return apiJson({ error: "Failed to load notebook" }, 500);
  }
}

export async function handlePutNotebook(
  req: Request,
  deps: NotebookApiDeps,
): Promise<Response> {
  const user = await deps.getUser();
  if (!user) {
    return apiJson({ error: "Sign in required" }, 401);
  }

  if (!isSameOriginMutation(req)) {
    return apiJson({ error: "Forbidden origin" }, 403);
  }

  const contentType = req.headers.get("content-type") ?? "";
  const mediaType = contentType.split(";")[0]?.trim().toLowerCase();
  if (mediaType !== "application/json") {
    return apiJson(
      { error: "Content-Type must be application/json" },
      415,
    );
  }

  const bodyResult = await readRequestTextBounded(req, MAX_NOTEBOOK_BYTES);
  if (!bodyResult.ok) {
    return apiJson({ error: bodyResult.error }, bodyResult.status);
  }

  const parsed = parseNotebookJson(bodyResult.text, {
    allowVersion: false,
    maxBytes: MAX_NOTEBOOK_BYTES,
  });
  if (!parsed.ok) {
    return apiJson({ error: parsed.error }, parsed.status);
  }

  try {
    await deps.store.upsertContent(user.userId, JSON.stringify(parsed.data));
    return apiJson({ ok: true }, 200);
  } catch (error) {
    console.error(
      "Failed to save notebook",
      error instanceof Error ? error.name : "UnknownError",
    );
    return apiJson({ error: "Failed to save notebook" }, 500);
  }
}
