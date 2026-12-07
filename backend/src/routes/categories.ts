import express from "express";
import { z } from "zod";
import { pool, pgKod } from "../db.js";
import { registry, json, IdParam, XatoSchema } from "../openapi.js";

export const categoriesRouter = express.Router();

// ================= SXEMALAR =================
const KategoriyaSchema = registry.register("KategoriyaInput", z.object({
  nomi: z.string().trim().min(1),
}));
const KategoriyaOut = registry.register("Kategoriya", z.object({
  id: z.number(),
  nomi: z.string(),
}));

// ================= ENDPOINT'LAR =================

// --- GET /categories ---
categoriesRouter.get("/categories", async (req, res) => {
  const { rows } = await pool.query("SELECT * FROM kategoriyalar ORDER BY id");
  res.json(rows);
});
registry.registerPath({
  method: "get",
  path: "/categories",
  summary: "Hamma kategoriyalar",
  responses: {
    200: { description: "Kategoriyalar ro'yxati", content: json(z.array(KategoriyaOut)) },
  },
});

// --- GET /categories/:id ---
categoriesRouter.get("/categories/:id", async (req, res) => {
  const { rows } = await pool.query("SELECT * FROM kategoriyalar WHERE id = $1", [req.params.id]);
  if (rows.length === 0) {
    res.status(404).json({ error: "Kategoriya topilmadi" });
    return;
  }
  res.json(rows[0]);
});
registry.registerPath({
  method: "get",
  path: "/categories/{id}",
  summary: "Bitta kategoriya (id bo'yicha)",
  request: { params: IdParam },
  responses: {
    200: { description: "Topildi", content: json(KategoriyaOut) },
    404: { description: "Kategoriya topilmadi", content: json(XatoSchema) },
  },
});

// --- POST /categories ---
categoriesRouter.post("/categories", async (req, res) => {
  const natija = KategoriyaSchema.safeParse(req.body);
  if (!natija.success) {
    res.status(400).json({ error: natija.error.issues });
    return;
  }
  try {
    const { rows } = await pool.query(
      "INSERT INTO kategoriyalar (nomi) VALUES ($1) RETURNING *",
      [natija.data.nomi]
    );
    res.status(201).json(rows[0]);
  } catch (e) {
    if (pgKod(e) === "23505") {
      res.status(409).json({ error: "Bunday nomli kategoriya allaqachon bor" });
      return;
    }
    throw e;
  }
});
registry.registerPath({
  method: "post",
  path: "/categories",
  summary: "Yangi kategoriya qo'shish",
  request: { body: { content: json(KategoriyaSchema) } },
  responses: {
    201: { description: "Yaratildi", content: json(KategoriyaOut) },
    400: { description: "Validatsiya xatosi", content: json(XatoSchema) },
    409: { description: "Nom band", content: json(XatoSchema) },
  },
});

// --- PUT /categories/:id ---
categoriesRouter.put("/categories/:id", async (req, res) => {
  const natija = KategoriyaSchema.safeParse(req.body);
  if (!natija.success) {
    res.status(400).json({ error: natija.error.issues });
    return;
  }
  try {
    const { rows } = await pool.query(
      "UPDATE kategoriyalar SET nomi = $1 WHERE id = $2 RETURNING *",
      [natija.data.nomi, req.params.id]
    );
    if (rows.length === 0) {
      res.status(404).json({ error: "Kategoriya topilmadi" });
      return;
    }
    res.json(rows[0]);
  } catch (e) {
    if (pgKod(e) === "23505") {
      res.status(409).json({ error: "Bunday nomli kategoriya allaqachon bor" });
      return;
    }
    throw e;
  }
});
registry.registerPath({
  method: "put",
  path: "/categories/{id}",
  summary: "Kategoriyani tahrirlash",
  request: { params: IdParam, body: { content: json(KategoriyaSchema) } },
  responses: {
    200: { description: "Yangilandi", content: json(KategoriyaOut) },
    400: { description: "Validatsiya xatosi", content: json(XatoSchema) },
    404: { description: "Kategoriya topilmadi", content: json(XatoSchema) },
    409: { description: "Nom band", content: json(XatoSchema) },
  },
});

// --- DELETE /categories/:id ---
categoriesRouter.delete("/categories/:id", async (req, res) => {
  try {
    const result = await pool.query("DELETE FROM kategoriyalar WHERE id = $1", [req.params.id]);
    if (result.rowCount === 0) {
      res.status(404).json({ error: "Kategoriya topilmadi" });
      return;
    }
    res.status(204).send();
  } catch (e) {
    // FK (tovarlar.kategoriya_id) o'chirishni to'xtatdi → kategoriyada tovar bor.
    // Oldindan COUNT qilishdan yaxshiroq: tekshiruv va o'chirish bitta atomik amal.
    if (pgKod(e) === "23503") {
      res.status(409).json({ error: "Bu kategoriyada tovarlar bor, avval ularni boshqa kategoriyaga o'tkazing" });
      return;
    }
    throw e;
  }
});
registry.registerPath({
  method: "delete",
  path: "/categories/{id}",
  summary: "Kategoriyani o'chirish",
  request: { params: IdParam },
  responses: {
    204: { description: "O'chirildi" },
    404: { description: "Kategoriya topilmadi", content: json(XatoSchema) },
    409: { description: "Kategoriyada tovarlar bor", content: json(XatoSchema) },
  },
});
