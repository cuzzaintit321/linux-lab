import { eq } from "drizzle-orm";
import { getChatGPTUser } from "../../chatgpt-auth";
import { getDb } from "../../../db";
import { notebooks } from "../../../db/schema";
import {
  handleGetNotebook,
  handlePutNotebook,
  type NotebookStore,
} from "../../../lib/notebook-api";

function createDrizzleStore(): NotebookStore {
  return {
    async getContent(userId: string) {
      const rows = await getDb()
        .select({ content: notebooks.content })
        .from(notebooks)
        .where(eq(notebooks.owner, userId))
        .limit(1);
      return rows[0]?.content ?? null;
    },
    async upsertContent(userId: string, content: string) {
      await getDb()
        .insert(notebooks)
        .values({ owner: userId, content })
        .onConflictDoUpdate({
          target: notebooks.owner,
          set: { content },
        });
    },
  };
}

export async function GET(): Promise<Response> {
  return handleGetNotebook({
    getUser: getChatGPTUser,
    store: createDrizzleStore(),
  });
}

export async function PUT(req: Request): Promise<Response> {
  return handlePutNotebook(req, {
    getUser: getChatGPTUser,
    store: createDrizzleStore(),
  });
}
