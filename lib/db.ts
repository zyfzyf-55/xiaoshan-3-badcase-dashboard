/**
 * Node-compatible database layer using @libsql/client (pure JS SQLite).
 * Provides D1-compatible API: .prepare(sql).bind(...args).run()/.all()/.first()
 * and .batch([boundStatements]).
 * Persists to .data/app.db
 */

import { createClient, type Client } from "@libsql/client";
import { existsSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";

export interface BoundStatement {
  run(): Promise<{ meta: { last_row_id?: number; changes?: number } }>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  _sql: string;
  _args: unknown[];
}

export interface PreparedStatement {
  bind(...params: unknown[]): BoundStatement;
}

export interface DbClient {
  prepare(sql: string): PreparedStatement;
  batch(items: BoundStatement[]): Promise<void>;
}

let clientInstance: Client | null = null;

function getClient(): Client {
  if (clientInstance) return clientInstance;
  const dataDir = resolve(process.cwd(), ".data");
  if (!existsSync(dataDir)) mkdirSync(dataDir, { recursive: true });
  const dbPath = resolve(dataDir, "app.db");
  clientInstance = createClient({ url: `file:${dbPath}` });
  return clientInstance;
}

function toLibsqlArgs(args: unknown[]): (string | number | null | Uint8Array | boolean)[] {
  return args.map((a) => {
    if (a === undefined) return null;
    if (a === null || typeof a === 'string' || typeof a === 'number' || typeof a === 'boolean' || a instanceof Uint8Array) return a;
    return String(a);
  });
}

function makeBound(client: Client, sql: string, args: unknown[]): BoundStatement {
  return {
    _sql: sql,
    _args: args,
    async run() {
      const res = await client.execute({ sql, args: toLibsqlArgs(args) });
      return {
        meta: {
          last_row_id: res.lastInsertRowid != null ? Number(res.lastInsertRowid) : undefined,
          changes: res.rowsAffected ?? 0,
        },
      };
    },
    async all<T = Record<string, unknown>>() {
      const res = await client.execute({ sql, args: toLibsqlArgs(args) });
      return { results: res.rows as T[] };
    },
    async first<T = Record<string, unknown>>() {
      const res = await client.execute({ sql, args: toLibsqlArgs(args) });
      return (res.rows[0] as T) ?? null;
    },
  };
}

export function nodeDb(): DbClient {
  const client = getClient();
  return {
    prepare(sql: string) {
      return {
        bind(...params: unknown[]) {
          return makeBound(client, sql, params);
        },
      };
    },
    async batch(items: BoundStatement[]) {
      // Execute sequentially; libsql client batch expects sql+args pairs
      const stmts = items.map((item) => ({
        sql: item._sql,
        args: toLibsqlArgs(item._args),
      }));
      await client.batch(stmts, "write");
    },
  };
}
