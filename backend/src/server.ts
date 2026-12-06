import express from "express";
import { z } from "zod";
import { extendZodWithOpenApi, OpenAPIRegistry, OpenApiGeneratorV3 } from "@asteasolutions/zod-to-openapi";
import swaggerUi from "swagger-ui-express";

extendZodWithOpenApi(z);
const registry = new OpenAPIRegistry(); // menyu daftari
const app = express();
app.use(express.json());

// ================= SXEMALAR (anketalar) =================
const TovarSchema = registry.register("TovarInput", z.object({
  nomi: z.string().min(1),
  narx: z.number().min(0),
  qoldiq: z.number().min(0),
}));
const TovarOut = registry.register("Tovar", TovarSchema.extend({ id: z.number() }));
const IdParam = z.object({ id: z.string() });

// Yordamchi: menyuda "JSON qaytaradi" deb yozishni qisqartiradi
const json = (schema: z.ZodType) => ({ "application/json": { schema } });

// TypeScript turi ham Zod'dan olinadi (single source of truth)
type Tovar = z.infer<typeof TovarOut>;

// ================= MA'LUMOT =================
const tovarlar: Tovar[] = [
  { id: 1, nomi: "Olma", narx: 12000, qoldiq: 5 },
  { id: 2, nomi: "Non", narx: 4000, qoldiq: 40 },
  { id: 3, nomi: "Sut", narx: 11000, qoldiq: 15 },
];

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
app.get("/products", (req, res) => {
  res.json(tovarlar);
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
app.get("/products/low-stock", (req, res) => {
  res.json(tovarlar.filter((t) => t.qoldiq < 10));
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
app.get("/products/:id", (req, res) => {
  const id = Number(req.params.id);
  const tovar = tovarlar.find((t) => t.id === id);
  if (!tovar) {
    res.status(404).json({ error: "Tovar topilmadi" });
    return;
  }
  res.json(tovar);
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
app.post("/products", (req, res) => {
  const natija = TovarSchema.safeParse(req.body);
  if (!natija.success) {
    res.status(400).json({ error: natija.error.issues });
    return;
  }
  const yangiId = Math.max(...tovarlar.map((t) => t.id)) + 1;
  const yangi: Tovar = { id: yangiId, ...natija.data };
  tovarlar.push(yangi);
  res.status(201).json(yangi);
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
app.put("/products/:id", (req, res) => {
  const id = Number(req.params.id);
  const index = tovarlar.findIndex((t) => t.id === id);
  if (index === -1) {
    res.status(404).json({ error: "Tovar topilmadi" });
    return;
  }
  const natija = TovarSchema.safeParse(req.body);
  if (!natija.success) {
    res.status(400).json({ error: natija.error.issues });
    return;
  }
  tovarlar[index] = { id, ...natija.data };
  res.json(tovarlar[index]);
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
app.delete("/products/:id", (req, res) => {
  const id = Number(req.params.id);
  const index = tovarlar.findIndex((t) => t.id === id);
  if (index === -1) {
    res.status(404).json({ error: "Tovar topilmadi" });
    return;
  }
  tovarlar.splice(index, 1);
  res.status(204).send();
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