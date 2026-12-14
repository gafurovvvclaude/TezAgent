import express from "express";
import { z } from "zod";
import { pool, pgKod } from "../db.js";
import { registry, json, IdParam, XatoSchema } from "../openapi.js";
import { buyurtmalarRoyxati, BuyurtmaQisqa } from "./orders.js";
export const customersRouter = express.Router();

// ================= SXEMALAR =================

// telegram_id — BIGINT. pg uni STRING qaytaradi (JS number 2^53 dan katta sonni aniq saqlay olmaydi).
// Kirishda string ham, number ham qabul qilamiz; bazaga doim string sifatida beramiz.
const BIGINT_MAX = 9223372036854775807n;
const telegramIdTogri = (s: string) => /^\d{1,19}$/.test(s) && BigInt(s) > 0n && BigInt(s) <= BIGINT_MAX;

const MijozSchema = registry.register("MijozInput", z.object({
  telegram_id: z.union([
    z.string().refine(telegramIdTogri, "telegram_id musbat butun son bo'lishi kerak"),
    z.number().int().positive(),
  ]),
  ism: z.string().trim().min(1),
  telefon: z.string().trim().min(1).nullable().optional(),
}));
const MijozOut = registry.register("Mijoz", z.object({
  id: z.number(),
  telegram_id: z.string(),
  ism: z.string(),
  telefon: z.string().nullable(),
  rol: z.enum(["mijoz", "menejer"]),   // faqat chiqishda: MijozInput'da yo'q, shuning uchun POST/PUT rolni o'zgartira olmaydi
  yaratilgan: z.string(),
}));

// ================= ENDPOINT'LAR =================

// --- GET /customers ---
customersRouter.get("/customers", async (req, res) => {
  const { rows } = await pool.query("SELECT * FROM mijozlar ORDER BY id");
  res.json(rows);
});
registry.registerPath({
  method: "get",
  path: "/customers",
  summary: "Hamma mijozlar",
  responses: {
    200: { description: "Mijozlar ro'yxati", content: json(z.array(MijozOut)) },
  },
});

// --- GET /customers/telegram/:telegramId --- (Telegram bot shu orqali mijozni topadi)
customersRouter.get("/customers/telegram/:telegramId", async (req, res) => {
  const telegramId = req.params.telegramId;
  if (!telegramIdTogri(telegramId)) {
    res.status(400).json({ error: "telegramId musbat butun son bo'lishi kerak" });
    return;
  }
  const { rows } = await pool.query("SELECT * FROM mijozlar WHERE telegram_id = $1", [telegramId]);
  if (rows.length === 0) {
    res.status(404).json({ error: "Mijoz topilmadi" });
    return;
  }
  res.json(rows[0]);
});
registry.registerPath({
  method: "get",
  path: "/customers/telegram/{telegramId}",
  summary: "Mijozni Telegram ID bo'yicha topish",
  request: { params: z.object({ telegramId: z.string() }) },
  responses: {
    200: { description: "Topildi", content: json(MijozOut) },
    400: { description: "telegramId noto'g'ri", content: json(XatoSchema) },
    404: { description: "Mijoz topilmadi", content: json(XatoSchema) },
  },
});

// --- GET /customers/:id ---
customersRouter.get("/customers/:id", async (req, res) => {
  const { rows } = await pool.query("SELECT * FROM mijozlar WHERE id = $1", [req.params.id]);
  if (rows.length === 0) {
    res.status(404).json({ error: "Mijoz topilmadi" });
    return;
  }
  res.json(rows[0]);
});
registry.registerPath({
  method: "get",
  path: "/customers/{id}",
  summary: "Bitta mijoz (id bo'yicha)",
  request: { params: IdParam },
  responses: {
    200: { description: "Topildi", content: json(MijozOut) },
    404: { description: "Mijoz topilmadi", content: json(XatoSchema) },
  },
});

// --- GET /customers/:id/orders ---
customersRouter.get("/customers/:id/orders", async (req, res) => {
  const { rows } = await pool.query("SELECT id FROM mijozlar WHERE id = $1", [req.params.id]);
  if (rows.length === 0) {
    res.status(404).json({ error: "Mijoz topilmadi" });
    return;
  }
  res.json(await buyurtmalarRoyxati({ mijoz_id: rows[0].id }));
});
registry.registerPath({
  method: "get",
  path: "/customers/{id}/orders",
  summary: "Mijozning buyurtmalari",
  request: { params: IdParam },
  responses: {
    200: { description: "Buyurtmalar", content: json(z.array(BuyurtmaQisqa)) },
    404: { description: "Mijoz topilmadi", content: json(XatoSchema) },
  },
});

// --- POST /customers ---
customersRouter.post("/customers", async (req, res) => {
  const natija = MijozSchema.safeParse(req.body);
  if (!natija.success) {
    res.status(400).json({ error: natija.error.issues });
    return;
  }
  const { telegram_id, ism, telefon } = natija.data;
  try {
    const { rows } = await pool.query(
      "INSERT INTO mijozlar (telegram_id, ism, telefon) VALUES ($1, $2, $3) RETURNING *",
      [String(telegram_id), ism, telefon ?? null]
    );
    res.status(201).json(rows[0]);
  } catch (e) {
    if (pgKod(e) === "23505") {
      res.status(409).json({ error: "Bu telegram_id bilan mijoz allaqachon bor" });
      return;
    }
    throw e;
  }
});
registry.registerPath({
  method: "post",
  path: "/customers",
  summary: "Yangi mijoz qo'shish",
  request: { body: { content: json(MijozSchema) } },
  responses: {
    201: { description: "Yaratildi", content: json(MijozOut) },
    400: { description: "Validatsiya xatosi", content: json(XatoSchema) },
    409: { description: "telegram_id band", content: json(XatoSchema) },
  },
});

// --- PUT /customers/:id ---
customersRouter.put("/customers/:id", async (req, res) => {
  const natija = MijozSchema.safeParse(req.body);
  if (!natija.success) {
    res.status(400).json({ error: natija.error.issues });
    return;
  }
  const { telegram_id, ism, telefon } = natija.data;
  try {
    const { rows } = await pool.query(
      "UPDATE mijozlar SET telegram_id = $1, ism = $2, telefon = $3 WHERE id = $4 RETURNING *",
      [String(telegram_id), ism, telefon ?? null, req.params.id]
    );
    if (rows.length === 0) {
      res.status(404).json({ error: "Mijoz topilmadi" });
      return;
    }
    res.json(rows[0]);
  } catch (e) {
    if (pgKod(e) === "23505") {
      res.status(409).json({ error: "Bu telegram_id bilan boshqa mijoz bor" });
      return;
    }
    throw e;
  }
});
registry.registerPath({
  method: "put",
  path: "/customers/{id}",
  summary: "Mijozni tahrirlash",
  request: { params: IdParam, body: { content: json(MijozSchema) } },
  responses: {
    200: { description: "Yangilandi", content: json(MijozOut) },
    400: { description: "Validatsiya xatosi", content: json(XatoSchema) },
    404: { description: "Mijoz topilmadi", content: json(XatoSchema) },
    409: { description: "telegram_id band", content: json(XatoSchema) },
  },
});

// --- DELETE /customers/:id ---
customersRouter.delete("/customers/:id", async (req, res) => {
  try {
    const result = await pool.query("DELETE FROM mijozlar WHERE id = $1", [req.params.id]);
    if (result.rowCount === 0) {
      res.status(404).json({ error: "Mijoz topilmadi" });
      return;
    }
    res.status(204).send();
  } catch (e) {
    // buyurtmalar.mijoz_id ON DELETE RESTRICT → buyurtmasi bor mijoz o'chmaydi
    if (pgKod(e) === "23503") {
      res.status(409).json({ error: "Mijozning buyurtmalari bor, o'chirib bo'lmaydi" });
      return;
    }
    throw e;
  }
});
registry.registerPath({
  method: "delete",
  path: "/customers/{id}",
  summary: "Mijozni o'chirish",
  request: { params: IdParam },
  responses: {
    204: { description: "O'chirildi" },
    404: { description: "Mijoz topilmadi", content: json(XatoSchema) },
    409: { description: "Mijozning buyurtmalari bor", content: json(XatoSchema) },
  },
});
