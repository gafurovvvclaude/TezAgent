import express from "express";
import { z } from "zod";
import { pool, pgKod } from "../db.js";
import { registry, json, IdParam, XatoSchema, butunSon } from "../openapi.js";

export const productsRouter = express.Router();

// ================= SXEMALAR (anketalar) =================
const TovarSchema = registry.register("TovarInput", z.object({
  nomi: z.string().min(1),
  narx: z.number().int().min(0),
  qoldiq: z.number().int().min(0),
  // Ixtiyoriy. PUT'da yuborilmasa eski kategoriya saqlanadi, null yuborilsa tozalanadi
  kategoriya_id: z.number().int().positive().nullable().optional(),
}));
const TovarOut = registry.register("Tovar", z.object({
  id: z.number(),
  nomi: z.string(),
  narx: z.number(),
  qoldiq: z.number(),
  kategoriya_id: z.number().nullable(),
}));

// ================= ENDPOINT'LAR =================

// --- GET /products (?kategoriya_id= filtri bilan) ---
productsRouter.get("/products", async (req, res) => {
  if (req.query.kategoriya_id === undefined) {
    const { rows } = await pool.query("SELECT * FROM tovarlar ORDER BY id");
    res.json(rows);
    return;
  }
  const kategoriyaId = butunSon(req.query.kategoriya_id);
  if (kategoriyaId === null) {
    res.status(400).json({ error: "kategoriya_id musbat butun son bo'lishi kerak" });
    return;
  }
  const { rows } = await pool.query("SELECT * FROM tovarlar WHERE kategoriya_id = $1 ORDER BY id", [kategoriyaId]);
  res.json(rows);
});
registry.registerPath({
  method: "get",
  path: "/products",
  summary: "Hamma tovarlar (kategoriya bo'yicha filtr ixtiyoriy)",
  request: { query: z.object({ kategoriya_id: z.string().optional() }) },
  responses: {
    200: { description: "Tovarlar ro'yxati", content: json(z.array(TovarOut)) },
    400: { description: "kategoriya_id noto'g'ri", content: json(XatoSchema) },
  },
});

// --- GET /products/low-stock --- (/:id dan TEPADA bo'lishi shart!)
productsRouter.get("/products/low-stock", async (req, res) => {
  const { rows } = await pool.query("SELECT * FROM tovarlar WHERE qoldiq < 10");
  res.json(rows);
});
registry.registerPath({
  method: "get",
  path: "/products/low-stock",
  summary: "Qoldig'i 10 dan kam tovarlar",
  responses: {
    200: { description: "Kam qolgan tovarlar", content: json(z.array(TovarOut)) },
  },
});

// --- GET /products/search?q= --- (/:id dan TEPADA bo'lishi shart!)
productsRouter.get("/products/search", async (req, res) => {
  const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
  if (q === "") {
    res.status(400).json({ error: "q parametri bo'sh bo'lmasligi kerak" });
    return;
  }
  // % va _ ILIKE'da maxsus belgilar — ularni oddiy harf sifatida qidirish uchun escape qilamiz
  const naqsh = `%${q.replace(/[\\%_]/g, "\\$&")}%`;
  const { rows } = await pool.query("SELECT * FROM tovarlar WHERE nomi ILIKE $1 ORDER BY id", [naqsh]);
  res.json(rows);
});
registry.registerPath({
  method: "get",
  path: "/products/search",
  summary: "Tovarni nomi bo'yicha qidirish (katta-kichik harf farqsiz)",
  request: { query: z.object({ q: z.string() }) },
  responses: {
    200: { description: "Topilgan tovarlar", content: json(z.array(TovarOut)) },
    400: { description: "q berilmagan", content: json(XatoSchema) },
  },
});

// --- GET /products/:id ---
productsRouter.get("/products/:id", async (req, res) => {
  const { rows } = await pool.query("SELECT * FROM tovarlar WHERE id = $1", [req.params.id]);
  if (rows.length === 0) {
    res.status(404).json({ error: "Tovar topilmadi" });
    return;
  }
  res.json(rows[0]);
});
registry.registerPath({
  method: "get",
  path: "/products/{id}",
  summary: "Bitta tovar (id bo'yicha)",
  request: { params: IdParam },
  responses: {
    200: { description: "Topildi", content: json(TovarOut) },
    404: { description: "Tovar topilmadi", content: json(XatoSchema) },
  },
});

// --- POST /products ---
productsRouter.post("/products", async (req, res) => {
  const natija = TovarSchema.safeParse(req.body);
  if (!natija.success) {
    res.status(400).json({ error: natija.error.issues });
    return;
  }
  const { nomi, narx, qoldiq, kategoriya_id } = natija.data;
  try {
    const { rows } = await pool.query(
      "INSERT INTO tovarlar (nomi, narx, qoldiq, kategoriya_id) VALUES ($1, $2, $3, $4) RETURNING *",
      [nomi, narx, qoldiq, kategoriya_id ?? null]
    );
    res.status(201).json(rows[0]);
  } catch (e) {
    if (pgKod(e) === "23503") {
      res.status(400).json({ error: "Bunday kategoriya yo'q" });
      return;
    }
    throw e;
  }
});
registry.registerPath({
  method: "post",
  path: "/products",
  summary: "Yangi tovar qo'shish",
  request: { body: { content: json(TovarSchema) } },
  responses: {
    201: { description: "Yaratildi", content: json(TovarOut) },
    400: { description: "Validatsiya xatosi yoki kategoriya yo'q", content: json(XatoSchema) },
  },
});

// --- PUT /products/:id ---
productsRouter.put("/products/:id", async (req, res) => {
  const natija = TovarSchema.safeParse(req.body);
  if (!natija.success) {
    res.status(400).json({ error: natija.error.issues });
    return;
  }
  const { nomi, narx, qoldiq, kategoriya_id } = natija.data;
  // $5 = "kategoriya_id yuborildimi?" — yuborilmasa eski qiymat qoladi (agent.ts uni yubormaydi)
  try {
    const { rows } = await pool.query(
      `UPDATE tovarlar
          SET nomi = $1, narx = $2, qoldiq = $3,
              kategoriya_id = CASE WHEN $5::boolean THEN $4::int ELSE kategoriya_id END
        WHERE id = $6
        RETURNING *`,
      [nomi, narx, qoldiq, kategoriya_id ?? null, kategoriya_id !== undefined, req.params.id]
    );
    if (rows.length === 0) {
      res.status(404).json({ error: "Tovar topilmadi" });
      return;
    }
    res.json(rows[0]);
  } catch (e) {
    if (pgKod(e) === "23503") {
      res.status(400).json({ error: "Bunday kategoriya yo'q" });
      return;
    }
    throw e;
  }
});
registry.registerPath({
  method: "put",
  path: "/products/{id}",
  summary: "Tovarni tahrirlash",
  request: { params: IdParam, body: { content: json(TovarSchema) } },
  responses: {
    200: { description: "Yangilandi", content: json(TovarOut) },
    400: { description: "Validatsiya xatosi yoki kategoriya yo'q", content: json(XatoSchema) },
    404: { description: "Tovar topilmadi", content: json(XatoSchema) },
  },
});

// --- DELETE /products/:id ---
productsRouter.delete("/products/:id", async (req, res) => {
  try {
    const result = await pool.query("DELETE FROM tovarlar WHERE id = $1", [req.params.id]);
    if (result.rowCount === 0) {
      res.status(404).json({ error: "Tovar topilmadi" });
      return;
    }
    res.status(204).send();
  } catch (e) {
    // Tovar buyurtma qatorlarida bor → FK uni o'chirishga yo'l qo'ymaydi
    if (pgKod(e) === "23503") {
      res.status(409).json({ error: "Bu tovar buyurtmalarda ishlatilgan, o'chirib bo'lmaydi" });
      return;
    }
    throw e;
  }
});
registry.registerPath({
  method: "delete",
  path: "/products/{id}",
  summary: "Tovarni o'chirish",
  request: { params: IdParam },
  responses: {
    204: { description: "O'chirildi" },
    404: { description: "Tovar topilmadi", content: json(XatoSchema) },
    409: { description: "Tovar buyurtmalarda bor", content: json(XatoSchema) },
  },
});
