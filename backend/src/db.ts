import "dotenv/config";
import pg from "pg";

// Bitta umumiy ulanishlar hovuzi (pool) — hamma router shuni ishlatadi
export const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });

// Postgres xato kodini olish (masalan "23505" = UNIQUE buzildi, "23503" = FK buzildi)
export const pgKod = (e: unknown): string | undefined =>
  typeof e === "object" && e !== null && "code" in e ? String((e as { code: unknown }).code) : undefined;

// Pool ham, transaction ichidagi client (pool.connect()) ham shu ko'rinishga mos keladi
export type Db = { query: (text: string, values?: unknown[]) => Promise<pg.QueryResult> };
