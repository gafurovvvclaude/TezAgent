import express from "express";
import { z } from "zod";
const app = express();
app.use(express.json());

// TypeScript: tovar qanday ko'rinishda bo'lishini oldindan aytamiz
type Tovar = { id: number; nomi: string; narx: number; qoldiq: number };

const tovarlar: Tovar[] = [
  { id: 1, nomi: "Olma", narx: 12000, qoldiq: 5 },
  { id: 2, nomi: "Non", narx: 4000, qoldiq: 40 },
  { id: 3, nomi: "Sut", narx: 11000, qoldiq: 15 },
];

// 1-oyna: do'kon ishlayaptimi?
app.get("/health", (req, res) => {
  res.json({ status: "ok" });
});

// 2-oyna: hamma tovarlar
app.get("/products", (req, res) => {
  res.json(tovarlar);
});


app.get("/products/low-stock", (req, res) => {
  const tovar = tovarlar.filter((t) => t.qoldiq < 10);

  res.json(tovar);
});

// 3-oyna: bitta tovar, id bo'yicha
app.get("/products/:id", (req, res) => {
  const id = Number(req.params.id);
  const tovar = tovarlar.find((t) => t.id === id);
  if (!tovar) {
    res.status(404).json({ error: "Tovar topilmadi" });
    return;
  }
  res.json(tovar);
});



const TovarSchema = z.object({
  nomi: z.string().min(1),       // bo'sh bo'lmasin
  narx: z.number().min(0),       // manfiy bo'lmasin
  qoldiq: z.number().min(0),    // bu ham manfiy bo'lmasin
});

app.post("/products", (req, res) => {
  const natija = TovarSchema.safeParse(req.body);   // tekshirish

  if (!natija.success) {
    res.status(400).json({ error: natija.error.issues });   // "xato yubording"
    return;
  }

  const yangiId = Math.max(...tovarlar.map((t) => t.id)) + 1;
  const yangi: Tovar = { id: yangiId, ...natija.data };
  tovarlar.push(yangi);

  res.status(201).json(yangi);   // "yaratildi"
});


app.put("/products/:id", (req, res) => {
  // 1) id ni ol (GET /products/:id dagi qatorga qara)
  const id = Number(req.params.id);

  // 2) tovarning o'rnini top
  const index = tovarlar.findIndex((t) => t.id === id);

  // 3) topilmasa → 404
  if (index === -1) {
    res.status(404).json({ error: "Tovar topilmadi." });
    return;
  }

  // 4) body'ni Zod bilan tekshir → xato bo'lsa 400 (POST'dagi blokni esla)
  const natija = TovarSchema.safeParse(req.body);

  if (!natija.success) {
    res.status(400).json({ error: natija.error.issues });   // "xato yubording"
    return;
  }
  // 5) eski tovar o'rniga yangisini qo'y
  tovarlar[index] = { id, ...natija.data };
  res.json(tovarlar[index]);
});



app.delete("/products/:id", (req, res) => {
  const id = Number(req.params.id);
  const index = tovarlar.findIndex((t) => t.id === id);
  if (index === -1) {
    res.status(404).json({ error: "Tovar topilmadi." });
    return;
  }

  tovarlar.splice(index, 1);
  res.status(204).send()
})

const PORT = 3000;
app.listen(PORT, () => console.log(`Server ishlayapti: http://localhost:${PORT}`));