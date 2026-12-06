import express from "express";
import { z } from "zod";
import { extendZodWithOpenApi, OpenAPIRegistry, OpenApiGeneratorV3 } from "@asteasolutions/zod-to-openapi";
import swaggerUi from "swagger-ui-express";
import "dotenv/config";
import pg from "pg";

extendZodWithOpenApi(z);
const registry = new OpenAPIRegistry(); // menyu daftari
const app = express();
app.use(express.json());
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
// ================= SXEMALAR (anketalar) =================
const TovarSchema = registry.register("TovarInput", z.object({
  nomi: z.string().min(1),
  narx: z.number().int().min(0),
  qoldiq: z.number().int().min(0),
}));
const TovarOut = registry.register("Tovar", TovarSchema.extend({ id: z.number() }));
const IdParam = z.object({ id: z.string() });

// Yordamchi: menyuda "JSON qaytaradi" deb yozishni qisqartiradi
const json = (schema: z.ZodType) => ({ "application/json": { schema } });

// ================= ENDPOINT'LAR =================

// --- GET /health ---
app.get("/health", (req, res) => {
  res.json({ status: "ok" });
});
registry.registerPath({
  method: "get",
  path: "/health",
  summary: "Server ishlayaptimi?",
  responses: {
    200: { description: "Ishlayapti", content: json(z.object({ status: z.string() })) },
  },
});

// --- GET /products ---
app.get("/products", async (req, res) => {
  const { rows } = await pool.query("SELECT * FROM tovarlar ORDER BY id");
  res.json(rows);
});
registry.registerPath({
  method: "get",
  path: "/products",
  summary: "Hamma tovarlar",
  responses: {
    200: { description: "Tovarlar ro'yxati", content: json(z.array(TovarOut)) },
  },
});

// --- GET /products/low-stock --- (/:id dan TEPADA bo'lishi shart!)
app.get("/products/low-stock", async (req, res) => {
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

// --- GET /products/:id ---
app.get("/products/:id", async (req, res) => {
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
    404: { description: "Tovar topilmadi" },
  },
});

// --- POST /products ---
app.post("/products", async (req, res) => {
  const natija = TovarSchema.safeParse(req.body);
  if (!natija.success) {
    res.status(400).json({ error: natija.error.issues });
    return;
  }
  const { nomi, narx, qoldiq } = natija.data;
  const { rows } = await pool.query(
    "INSERT INTO tovarlar (nomi, narx, qoldiq) VALUES ($1, $2, $3) RETURNING *",
    [nomi, narx, qoldiq]
  );
  res.status(201).json(rows[0]);
});
registry.registerPath({
  method: "post",
  path: "/products",
  summary: "Yangi tovar qo'shish",
  request: { body: { content: json(TovarSchema) } },
  responses: {
    201: { description: "Yaratildi", content: json(TovarOut) },
    400: { description: "Validatsiya xatosi" },
  },
});

// --- PUT /products/:id ---
app.put("/products/:id", async (req, res) => {
  const natija = TovarSchema.safeParse(req.body);
  if (!natija.success) {
    res.status(400).json({ error: natija.error.issues });
    return;
  }
  const { nomi, narx, qoldiq } = natija.data;
  const { rows } = await pool.query("UPDATE tovarlar SET nomi = $1, narx = $2, qoldiq = $3 WHERE id = $4 RETURNING *", [nomi, narx, qoldiq, req.params.id])
  if (rows.length === 0) {
    res.status(404).json({ error: "Tovar topilmadi" });
  }
  else {
    res.json(rows[0])
  }

});
registry.registerPath({
  method: "put",
  path: "/products/{id}",
  summary: "Tovarni tahrirlash",
  request: { params: IdParam, body: { content: json(TovarSchema) } },
  responses: {
    200: { description: "Yangilandi", content: json(TovarOut) },
    400: { description: "Validatsiya xatosi" },
    404: { description: "Tovar topilmadi" },
  },
});

// --- DELETE /products/:id ---
app.delete("/products/:id", async (req, res) => {
  const result = await pool.query("DELETE FROM tovarlar WHERE id = $1", [req.params.id]);
  if (result.rowCount === 0) {
    res.status(404).json({ error: "Tovar topilmadi" });
  }
  else {
    res.status(204).send()
  }
});
registry.registerPath({
  method: "delete",
  path: "/products/{id}",
  summary: "Tovarni o'chirish",
  request: { params: IdParam },
  responses: {
    204: { description: "O'chirildi" },
    404: { description: "Tovar topilmadi" },
  },
});

// ================= SWAGGER MENYUSI =================
const doc = new OpenApiGeneratorV3(registry.definitions).generateDocument({
  openapi: "3.0.0",
  info: { title: "TezAgent API", version: "1.0.0" },
});
app.use("/docs", swaggerUi.serve, swaggerUi.setup(doc));

const PORT = 3000;
app.listen(PORT, () => console.log(`Server: http://localhost:${PORT}  |  Docs: http://localhost:${PORT}/docs`));