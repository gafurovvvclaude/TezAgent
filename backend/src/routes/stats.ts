import express from "express";
import { z } from "zod";
import { pool } from "../db.js";
import { registry, json } from "../openapi.js";

export const statsRouter = express.Router();

// ================= SXEMALAR =================
const SummaryOut = registry.register("StatsSummary", z.object({
  holatlar: z.object({
    yangi: z.number(),
    tasdiqlangan: z.number(),
    yetkazildi: z.number(),
    bekor: z.number(),
  }),
  jami_buyurtmalar: z.number(),
  tushum: z.number(), // bekor qilinganlarsiz, so'mda
}));
const TopTovarOut = registry.register("TopTovar", z.object({
  id: z.number(),
  nomi: z.string(),
  sotilgan: z.number(),
}));

// ================= ENDPOINT'LAR =================

// --- GET /stats/summary ---
statsRouter.get("/stats/summary", async (req, res) => {
  // COUNT bigint qaytaradi (pg'da string) → ::int bilan son qilamiz
  const { rows: holatRows } = await pool.query(
    "SELECT holat, COUNT(*)::int AS soni FROM buyurtmalar GROUP BY holat"
  );
  const holatlar = { yangi: 0, tasdiqlangan: 0, yetkazildi: 0, bekor: 0 };
  for (const r of holatRows) holatlar[r.holat as keyof typeof holatlar] = r.soni;

  // Tushum: bekor qilinmagan buyurtmalar qatorlari (soni × sotilgan narx). bigint → Number()
  const { rows: [tushumRow] } = await pool.query(
    `SELECT COALESCE(SUM(q.soni::bigint * q.narx), 0) AS tushum
       FROM buyurtma_qatorlari q
       JOIN buyurtmalar b ON b.id = q.buyurtma_id
      WHERE b.holat <> 'bekor'`
  );

  res.json({
    holatlar,
    jami_buyurtmalar: Object.values(holatlar).reduce((s, n) => s + n, 0),
    tushum: Number(tushumRow.tushum),
  });
});
registry.registerPath({
  method: "get",
  path: "/stats/summary",
  summary: "Buyurtmalar soni holat bo'yicha va jami tushum (bekor qilinganlarsiz)",
  responses: {
    200: { description: "Hisobot", content: json(SummaryOut) },
  },
});

// --- GET /stats/top-products ---
statsRouter.get("/stats/top-products", async (req, res) => {
  const { rows } = await pool.query(
    `SELECT t.id, t.nomi, SUM(q.soni)::int AS sotilgan
       FROM buyurtma_qatorlari q
       JOIN buyurtmalar b ON b.id = q.buyurtma_id
       JOIN tovarlar t ON t.id = q.tovar_id
      WHERE b.holat <> 'bekor'
      GROUP BY t.id, t.nomi
      ORDER BY sotilgan DESC, t.id
      LIMIT $1`,
    [5]
  );
  res.json(rows);
});
registry.registerPath({
  method: "get",
  path: "/stats/top-products",
  summary: "Eng ko'p sotilgan 5 ta tovar (bekor qilingan buyurtmalarsiz)",
  responses: {
    200: { description: "Top tovarlar", content: json(z.array(TopTovarOut)) },
  },
});
