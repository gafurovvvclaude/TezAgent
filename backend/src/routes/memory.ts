import express from "express";
import { z } from "zod";
import { pool, pgKod } from "../db.js";
import { registry, json, IdParam, XatoSchema } from "../openapi.js";

export const memoryRouter = express.Router();

const FaktInput = registry.register("FaktInput", z.object({
    fakt: z.string().trim().min(1).max(300),
}));
const FaktOut = registry.register("Fakt", z.object({
    id: z.number(), mijoz_id: z.number(), fakt: z.string(), yaratilgan: z.string(),
}));

// --- GET /customers/:id/memory: mijozning hamma faktlari ---
memoryRouter.get("/customers/:id/memory", async (req, res) => {
    const { rows } = await pool.query(
        "SELECT * FROM mijoz_xotira WHERE mijoz_id = $1 ORDER BY id", // 1) mijoz_xotira dan shu mijozning faktlari, ORDER BY id
        [req.params.id]
    );
    res.json(rows);
});
registry.registerPath({
    method: "get",
    path: "/customers/{id}/memory",
    summary: "Mijoz haqidagi eslab qolingan faktlar",
    request: { params: IdParam },
    responses: { 200: { description: "Faktlar", content: json(z.array(FaktOut)) } },
});

// --- POST /customers/:id/memory: yangi fakt ---
memoryRouter.post("/customers/:id/memory", async (req, res) => {
    const natija = FaktInput.safeParse(req.body);
    // 2) natija muvaffaqiyatsiz bo'lsa → 400 (boshqa endpoint'lardan nusxala, lekin tekshir!)
    if (!natija.success) {
        res.status(400).json({ error: natija.error.issues });
        return;
    }

    try {
        const { rows } = await pool.query(
            "INSERT INTO mijoz_xotira (mijoz_id, fakt) VALUES ($1, $2) RETURNING *",
            [req.params.id, natija.data.fakt]
        );
        res.status(201).json(rows[0]);   // 3) "yaratildi" kodi
    } catch (e) {
        if (pgKod(e) === "23503") {      // foreign key buzildi = bunday mijoz yo'q
            res.status(404).json({ error: "Mijoz topilmadi" });
            return;
        }
        throw e;
    }
});
registry.registerPath({
    method: "post",
    path: "/customers/{id}/memory",
    summary: "Mijoz haqida yangi fakt saqlash",
    request: { params: IdParam, body: { content: json(FaktInput) } },
    responses: {
        201: { description: "Saqlandi", content: json(FaktOut) },
        400: { description: "Validatsiya xatosi", content: json(XatoSchema) },
        404: { description: "Mijoz topilmadi", content: json(XatoSchema) },
    },
});