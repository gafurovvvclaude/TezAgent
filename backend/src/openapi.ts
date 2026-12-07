import { z } from "zod";
import { extendZodWithOpenApi, OpenAPIRegistry } from "@asteasolutions/zod-to-openapi";

extendZodWithOpenApi(z);
export const registry = new OpenAPIRegistry(); // menyu daftari

// Yordamchi: menyuda "JSON qaytaradi" deb yozishni qisqartiradi
export const json = (schema: z.ZodType) => ({ "application/json": { schema } });

// Umumiy sxemalar
export const IdParam = z.object({ id: z.string() });
export const XatoSchema = registry.register("Xato", z.object({ error: z.any() }));

// "?kategoriya_id=5" kabi query qiymatini musbat butun songa aylantiradi (noto'g'ri bo'lsa null)
export const butunSon = (v: unknown): number | null => {
  if (typeof v !== "string" || !/^\d+$/.test(v)) return null;
  const n = Number(v);
  return Number.isSafeInteger(n) && n > 0 && n <= 2147483647 ? n : null;
};
