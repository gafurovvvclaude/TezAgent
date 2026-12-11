import express from "express";
import type { ErrorRequestHandler } from "express";
import { z } from "zod";
import { OpenApiGeneratorV3 } from "@asteasolutions/zod-to-openapi";
import swaggerUi from "swagger-ui-express";
import { pgKod } from "./db.js";
import { registry, json } from "./openapi.js";
// Router importlari registry.registerPath'larni bajaradi — /docs generatsiyasidan OLDIN bo'lishi shart
import { productsRouter } from "./routes/products.js";
import { categoriesRouter } from "./routes/categories.js";
import { customersRouter } from "./routes/customers.js";
import { ordersRouter } from "./routes/orders.js";
import { statsRouter } from "./routes/stats.js";
import { memoryRouter } from "./routes/memory.js";
import { rulesRouter } from "./routes/rules.js"

const app = express();
app.use(express.json());
app.use(memoryRouter);
app.use(rulesRouter);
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

// ================= ROUTER'LAR =================
// Har router ichida yo'llar to'liq yozilgan ("/products/...") — shuning uchun prefikssiz ulaymiz
app.use(productsRouter);
app.use(categoriesRouter);
app.use(customersRouter);
app.use(ordersRouter);
app.use(statsRouter);

// ================= SWAGGER MENYUSI =================
const doc = new OpenApiGeneratorV3(registry.definitions).generateDocument({
  openapi: "3.0.0",
  info: { title: "TezAgent API", version: "1.0.0" },
});
app.use("/docs", swaggerUi.serve, swaggerUi.setup(doc));

// ================= XATOLARNI USHLASH =================
// Express 5 async handler'dagi xatoni shu yerga yuboradi
const xatoUshlagich: ErrorRequestHandler = (err, req, res, next) => {
  if (res.headersSent) {
    next(err);
    return;
  }
  // Buzuq JSON body (express.json)
  if (err?.type === "entity.parse.failed") {
    res.status(400).json({ error: "Body JSON formatida emas" });
    return;
  }
  // 22P02: "abc" ni songa aylantirib bo'lmadi (/products/abc); 22003: son juda katta
  const kod = pgKod(err);
  if (kod === "22P02" || kod === "22003") {
    res.status(400).json({ error: "Noto'g'ri format (id butun son bo'lishi kerak)" });
    return;
  }
  console.error(err);
  res.status(500).json({ error: "Serverda xatolik" });
};
app.use(xatoUshlagich);

const PORT = 3000;
app.listen(PORT, () => console.log(`Server: http://localhost:${PORT}  |  Docs: http://localhost:${PORT}/docs`));
