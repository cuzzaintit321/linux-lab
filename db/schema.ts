import { sqliteTable, text } from 'drizzle-orm/sqlite-core';
export const notebooks = sqliteTable('notebooks', { owner: text('owner').primaryKey(), content: text('content').notNull() });
