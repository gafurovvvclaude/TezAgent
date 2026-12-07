import express from "express";
import { z } from "zod";
import { pool, type Db } from "../db.js";
import { registry, json, IdParam, XatoSchema, butunSon } from "../openapi.js";

export const ordersRouter = express.Router();

// ================= SXEMALAR =================
const PG_INT_MAX = 2147483647; // INTEGER ustunining yuqori chegarasi
const HOLATLAR = ["yangi", "tasdiqlangan", "yetkazildi", "bekor"] as const;
const HolatEnum = z.enum(HOLATLAR);

const BuyurtmaInput = registry.register("BuyurtmaInput", z.object({
  mijoz_id: z.number().int().positive().max(PG_INT_MAX),
  qatorlar: z.array(z.object({
    tovar_id: z.number().int().positive().max(PG_INT_MAX),
    soni: z.number().int().positive().max(PG_INT_MAX),
  })).min(1),
}));
const HolatInput = registry.register("HolatInput", z.object({ holat: HolatEnum }));

export const BuyurtmaQisqa = registry.register("BuyurtmaQisqa", z.object({
  id: z.number(),
  mijoz_id: z.number(),
  mijoz_ismi: z.string(),
  holat: HolatEnum,
  yaratilgan: z.string(),
  jami: z.number(),
}));
const BuyurtmaTafsilot = registry.register("Buyurtma", BuyurtmaQisqa.extend({
  qatorlar: z.array(z.object({
    id: z.number(),
    tovar_id: z.number(),
    tovar_nomi: z.string(),
    soni: z.number(),
    narx: z.number(),
    summa: z.number(),
  })),
}));

// Ruxsat etilgan holat o'tishlari: yangi → tasdiqlangan → yetkazildi
// ('bekor' faqat POST /orders/:id/cancel orqali — chunki qoldiqni qaytarish kerak)
const KEYINGI_HOLAT: Record<string, string> = {
  yangi: "tasdiqlangan",
  tasdiqlangan: "yetkazildi",
};

// ================= YORDAMCHILAR =================

// Buyurtmalar ro'yxati (jami summa bilan). /orders va /customers/:id/orders ikkalasi ishlatadi.
// Filtr qiymatlari FAQAT $n parametr sifatida beriladi; SQL matniga faqat "$1", "$2" qo'shiladi.
export async function buyurtmalarRoyxati(filtr: { holat?: string | undefined; mijoz_id?: number | undefined }) {
  const shartlar: string[] = [];
  const qiymatlar: unknown[] = [];
  if (filtr.holat !== undefined) {
    qiymatlar.push(filtr.holat);
    shartlar.push(`b.holat = $${qiymatlar.length}`);
  }
  if (filtr.mijoz_id !== undefined) {
    qiymatlar.push(filtr.mijoz_id);
    shartlar.push(`b.mijoz_id = $${qiymatlar.length}`);
  }
  const where = shartlar.length > 0 ? `WHERE ${shartlar.join(" AND ")}` : "";
  const { rows } = await pool.query(
    `SELECT b.id, b.mijoz_id, m.ism AS mijoz_ismi, b.holat, b.yaratilgan,
            COALESCE(SUM(q.soni::bigint * q.narx), 0) AS jami
       FROM buyurtmalar b
       JOIN mijozlar m ON m.id = b.mijoz_id
       LEFT JOIN buyurtma_qatorlari q ON q.buyurtma_id = b.id
       ${where}
      GROUP BY b.id, m.ism
      ORDER BY b.id DESC`,
    qiymatlar
  );
  // SUM(bigint) pg'dan string bo'lib keladi → songa aylantiramiz
  return rows.map((r) => ({ ...r, jami: Number(r.jami) }));
}

// Bitta buyurtma: mijoz ismi + qatorlar (tovar nomi bilan) + jami summa. Topilmasa null.
// db = pool yoki transaction ichidagi client (shunda COMMIT'dan oldin ham o'qiy oladi).
async function buyurtmaTafsiloti(db: Db, id: number | string) {
  const { rows } = await db.query(
    `SELECT b.id, b.mijoz_id, m.ism AS mijoz_ismi, b.holat, b.yaratilgan
       FROM buyurtmalar b
       JOIN mijozlar m ON m.id = b.mijoz_id
      WHERE b.id = $1`,
    [id]
  );
  if (rows.length === 0) return null;
  const { rows: qatorlar } = await db.query(
    `SELECT q.id, q.tovar_id, t.nomi AS tovar_nomi, q.soni, q.narx,
            q.soni::bigint * q.narx AS summa
       FROM buyurtma_qatorlari q
       JOIN tovarlar t ON t.id = q.tovar_id
      WHERE q.buyurtma_id = $1
      ORDER BY q.id`,
    [id]
  );
  const qatorlarSon = qatorlar.map((q) => ({ ...q, summa: Number(q.summa) }));
  const jami = qatorlarSon.reduce((s, q) => s + q.summa, 0);
  return { ...rows[0], jami, qatorlar: qatorlarSon };
}

// ================= ENDPOINT'LAR =================

// --- POST /orders --- (TRANSACTION)
ordersRouter.post("/orders", async (req, res) => {
  const natija = BuyurtmaInput.safeParse(req.body);
  if (!natija.success) {
    res.status(400).json({ error: natija.error.issues });
    return;
  }
  const { mijoz_id, qatorlar } = natija.data;

  // Bir xil tovar bir necha qatorda kelsa — bitta qatorga jamlaymiz
  const sorovlar = new Map<number, number>(); // tovar_id → soni
  for (const q of qatorlar) sorovlar.set(q.tovar_id, (sorovlar.get(q.tovar_id) ?? 0) + q.soni);
  const tovarIdlar = [...sorovlar.keys()];

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // Mijoz bormi? FOR SHARE — transaction tugaguncha mijozni hech kim o'chira olmaydi
    const mijoz = await client.query("SELECT id FROM mijozlar WHERE id = $1 FOR SHARE", [mijoz_id]);
    if (mijoz.rowCount === 0) {
      await client.query("ROLLBACK");
      res.status(404).json({ error: "Mijoz topilmadi" });
      return;
    }

    // Tovarlarni qulflab o'qiymiz: boshqa buyurtma shu tovarlarning qoldig'ini
    // biz COMMIT qilgunimizcha o'zgartira olmaydi. ORDER BY id — deadlock bo'lmasligi uchun
    // hamma transaction'lar qatorlarni bir xil tartibda qulflaydi.
    const { rows: tovarlar } = await client.query(
      "SELECT id, nomi, narx, qoldiq FROM tovarlar WHERE id = ANY($1::int[]) ORDER BY id FOR UPDATE",
      [tovarIdlar]
    );

    const topilmagan = tovarIdlar.filter((id) => !tovarlar.some((t) => t.id === id));
    if (topilmagan.length > 0) {
      await client.query("ROLLBACK");
      res.status(404).json({ error: `Tovar topilmadi: id ${topilmagan.join(", ")}` });
      return;
    }

    const yetmaydi = tovarlar
      .filter((t) => t.qoldiq < sorovlar.get(t.id)!)
      .map((t) => `${t.nomi}: so'ralgan ${sorovlar.get(t.id)}, bor ${t.qoldiq}`);
    if (yetmaydi.length > 0) {
      await client.query("ROLLBACK");
      res.status(409).json({ error: yetmaydi.join("; ") });
      return;
    }

    const { rows: [buyurtma] } = await client.query(
      "INSERT INTO buyurtmalar (mijoz_id) VALUES ($1) RETURNING id",
      [mijoz_id]
    );

    for (const t of tovarlar) {
      const soni = sorovlar.get(t.id)!;
      // narx — tovarning HOZIRGI narxi (snapshot): keyin narx o'zgarsa ham buyurtma summasi o'zgarmaydi
      await client.query(
        "INSERT INTO buyurtma_qatorlari (buyurtma_id, tovar_id, soni, narx) VALUES ($1, $2, $3, $4)",
        [buyurtma.id, t.id, soni, t.narx]
      );
      await client.query("UPDATE tovarlar SET qoldiq = qoldiq - $1 WHERE id = $2", [soni, t.id]);
    }

    const tafsilot = await buyurtmaTafsiloti(client, buyurtma.id);
    await client.query("COMMIT");
    res.status(201).json(tafsilot);
  } catch (e) {
    await client.query("ROLLBACK").catch(() => { });
    throw e;
  } finally {
    client.release();
  }
});
registry.registerPath({
  method: "post",
  path: "/orders",
  summary: "Yangi buyurtma (qoldiq tekshiriladi va kamaytiriladi)",
  request: { body: { content: json(BuyurtmaInput) } },
  responses: {
    201: { description: "Yaratildi", content: json(BuyurtmaTafsilot) },
    400: { description: "Validatsiya xatosi", content: json(XatoSchema) },
    404: { description: "Mijoz yoki tovar topilmadi", content: json(XatoSchema) },
    409: { description: "Qoldiq yetarli emas", content: json(XatoSchema) },
  },
});

// --- GET /orders (?holat=, ?mijoz_id=) ---
ordersRouter.get("/orders", async (req, res) => {
  let holat: string | undefined;
  if (req.query.holat !== undefined) {
    const h = HolatEnum.safeParse(req.query.holat);
    if (!h.success) {
      res.status(400).json({ error: `holat quyidagilardan biri bo'lishi kerak: ${HOLATLAR.join(", ")}` });
      return;
    }
    holat = h.data;
  }
  let mijozId: number | undefined;
  if (req.query.mijoz_id !== undefined) {
    const m = butunSon(req.query.mijoz_id);
    if (m === null) {
      res.status(400).json({ error: "mijoz_id musbat butun son bo'lishi kerak" });
      return;
    }
    mijozId = m;
  }
  res.json(await buyurtmalarRoyxati({ holat, mijoz_id: mijozId }));
});
registry.registerPath({
  method: "get",
  path: "/orders",
  summary: "Buyurtmalar ro'yxati (holat va mijoz bo'yicha filtr ixtiyoriy)",
  request: { query: z.object({ holat: HolatEnum.optional(), mijoz_id: z.string().optional() }) },
  responses: {
    200: { description: "Buyurtmalar", content: json(z.array(BuyurtmaQisqa)) },
    400: { description: "Filtr noto'g'ri", content: json(XatoSchema) },
  },
});

// --- GET /orders/:id ---
ordersRouter.get("/orders/:id", async (req, res) => {
  const tafsilot = await buyurtmaTafsiloti(pool, req.params.id);
  if (tafsilot === null) {
    res.status(404).json({ error: "Buyurtma topilmadi" });
    return;
  }
  res.json(tafsilot);
});
registry.registerPath({
  method: "get",
  path: "/orders/{id}",
  summary: "Bitta buyurtma: mijoz, qatorlar, jami summa",
  request: { params: IdParam },
  responses: {
    200: { description: "Topildi", content: json(BuyurtmaTafsilot) },
    404: { description: "Buyurtma topilmadi", content: json(XatoSchema) },
  },
});

// --- PATCH /orders/:id/status ---
ordersRouter.patch("/orders/:id/status", async (req, res) => {
  const natija = HolatInput.safeParse(req.body);
  if (!natija.success) {
    res.status(400).json({ error: natija.error.issues });
    return;
  }
  const yangiHolat = natija.data.holat;

  const { rows } = await pool.query("SELECT holat FROM buyurtmalar WHERE id = $1", [req.params.id]);
  if (rows.length === 0) {
    res.status(404).json({ error: "Buyurtma topilmadi" });
    return;
  }
  const joriy: string = rows[0].holat;
  if (KEYINGI_HOLAT[joriy] !== yangiHolat) {
    const maslahat = yangiHolat === "bekor" ? " (bekor qilish uchun POST /orders/:id/cancel)" : "";
    res.status(409).json({ error: `'${joriy}' → '${yangiHolat}' o'tishi mumkin emas${maslahat}` });
    return;
  }

  // "AND holat = $3" — o'qish va yozish orasida boshqa so'rov holatni o'zgartirgan bo'lsa, yangilamaymiz
  const yangilandi = await pool.query(
    "UPDATE buyurtmalar SET holat = $1 WHERE id = $2 AND holat = $3",
    [yangiHolat, req.params.id, joriy]
  );
  if (yangilandi.rowCount === 0) {
    res.status(409).json({ error: "Buyurtma holati hozirgina o'zgardi, qayta urinib ko'ring" });
    return;
  }
  res.json(await buyurtmaTafsiloti(pool, req.params.id));
});
registry.registerPath({
  method: "patch",
  path: "/orders/{id}/status",
  summary: "Buyurtma holatini o'zgartirish (yangi → tasdiqlangan → yetkazildi)",
  request: { params: IdParam, body: { content: json(HolatInput) } },
  responses: {
    200: { description: "Yangilandi", content: json(BuyurtmaTafsilot) },
    400: { description: "Validatsiya xatosi", content: json(XatoSchema) },
    404: { description: "Buyurtma topilmadi", content: json(XatoSchema) },
    409: { description: "Bunday o'tish mumkin emas", content: json(XatoSchema) },
  },
});

// --- POST /orders/:id/cancel --- (TRANSACTION)
ordersRouter.post("/orders/:id/cancel", async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // Buyurtmani qulflaymiz: bir vaqtda ikki marta bekor qilinib, qoldiq ikki marta qaytmasin
    const { rows } = await client.query("SELECT holat FROM buyurtmalar WHERE id = $1 FOR UPDATE", [req.params.id]);
    if (rows.length === 0) {
      await client.query("ROLLBACK");
      res.status(404).json({ error: "Buyurtma topilmadi" });
      return;
    }
    const joriy: string = rows[0].holat;
    if (joriy === "yetkazildi" || joriy === "bekor") {
      await client.query("ROLLBACK");
      res.status(409).json({ error: `'${joriy}' holatidagi buyurtmani bekor qilib bo'lmaydi` });
      return;
    }

    // Qoldiqlarni qaytarish: har tovar bo'yicha jami sonini qo'shamiz
    await client.query(
      `UPDATE tovarlar t
          SET qoldiq = t.qoldiq + s.jami
         FROM (SELECT tovar_id, SUM(soni) AS jami
                 FROM buyurtma_qatorlari
                WHERE buyurtma_id = $1
                GROUP BY tovar_id) s
        WHERE t.id = s.tovar_id`,
      [req.params.id]
    );
    await client.query("UPDATE buyurtmalar SET holat = 'bekor' WHERE id = $1", [req.params.id]);

    const tafsilot = await buyurtmaTafsiloti(client, req.params.id);
    await client.query("COMMIT");
    res.json(tafsilot);
  } catch (e) {
    await client.query("ROLLBACK").catch(() => { });
    throw e;
  } finally {
    client.release();
  }
});
registry.registerPath({
  method: "post",
  path: "/orders/{id}/cancel",
  summary: "Buyurtmani bekor qilish (qoldiqlar qaytariladi)",
  request: { params: IdParam },
  responses: {
    200: { description: "Bekor qilindi", content: json(BuyurtmaTafsilot) },
    404: { description: "Buyurtma topilmadi", content: json(XatoSchema) },
    409: { description: "Yetkazilgan yoki allaqachon bekor qilingan", content: json(XatoSchema) },
  },
});
