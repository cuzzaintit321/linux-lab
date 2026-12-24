import { desc } from "drizzle-orm";
import { getDb } from "../../../../../db";
import { notes } from "../../../db/schema";

function toRouteErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : "";
  const detail =
    error instanceof Error && error.cause instanceof Error
      ? error.cause.message
      : "";
  const combined = `${message}\n${detail}`;

  if (combined.includes("no such table") || combined.includes('from "notes"')) {
    return "The notes table is unavailable. Generate the migration locally with `npm run db:generate`, then deploy so the platform can apply the generated SQL to the real D1 database.";
  }

  return "Unexpected database error";
}

export async function GET() {
  try {
    const db = getDb();
    const rows = await db
      .select()
      .from(notes)
      .orderBy(desc(notes.createdAt), desc(notes.id))
      .limit(20);

    return Response.json(
      { notes: rows },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    return Response.json(
      { error: "Failed to load notes" },
      { status: 500, headers: { "Cache-Control": "private, no-store" } },
    );
  }
}

export async function POST(request: Request) {
  try {
    const payload = (await request.json()) as {
      title?: unknown;
      content?: unknown;
    };
    const title = typeof payload.title === "string" ? payload.title.trim() : "";
    const content =
      typeof payload.content === "string" ? payload.content.trim() : "";

    if (!title || title.length > 200) {
      return Response.json(
        { error: "title is required and must be at most 200 characters" },
        { status: 400, headers: { "Cache-Control": "private, no-store" } },
      );
    }
    if (content.length > 50_000) {
      return Response.json(
        { error: "content must be at most 50000 characters" },
        { status: 413, headers: { "Cache-Control": "private, no-store" } },
      );
    }

    const db = getDb();
    const [note] = await db.insert(notes).values({ title, content }).returning();
    return Response.json(
      { note },
      { status: 201, headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return Response.json(
      { error: toRouteErrorMessage(error) },
      { status: 500, headers: { "Cache-Control": "private, no-store" } },
    );
  }
}
