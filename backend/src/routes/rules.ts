import express from "express";
import { z } from "zod";
import { GoogleGenAI } from "@google/genai";
import { pool } from "../db.js";
import { registry, json, XatoSchema } from "../openapi.js";

export const rulesRouter = express.Router();

const apiKey = process.env.GEMINI_API_KEY;  
if (!apiKey) throw new Error("GEMINI_API_KEY .env faylida topilmadi");
const ai = new GoogleGenAI({ apiKey });

// --- GET /rules/search?q= : savolga ma'nosi eng yaqin do'kon qoidalari ---
rulesRouter.get("/rules/search", async (req, res) => {
  const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
  if (q === "") {
    res.status(400).json({ error: "q parametri bo'sh bo'lmasligi kerak" });
    return;
  }

  // 1) Savolni vektorga aylantiramiz
  const javob = await ai.models.embedContent({
    model: "gemini-embedding-001",
    contents: q,                                   // (A)
    config: { outputDimensionality: 768 },
  });
  const vektor = JSON.stringify(javob.embeddings![0].values!);

  // 2) Eng yaqin 3 ta qoida
  const { rows } = await pool.query(
    `SELECT matn, embedding <=> $1 AS masofa
       FROM dokon_qoidalari
      ORDER BY masofa
      LIMIT 3`,
    [vektor]                                            // (B)
  );
  res.json(rows);
});
registry.registerPath({
  method: "get",
  path: "/rules/search",
  summary: "Do'kon qoidalaridan ma'no bo'yicha qidirish (RAG)",
  request: { query: z.object({ q: z.string() }) },
  responses: {
    200: {
      description: "Eng yaqin qoidalar",
      content: json(z.array(z.object({ matn: z.string(), masofa: z.number() }))),
    },
    400: { description: "q berilmagan", content: json(XatoSchema) },
  },
});