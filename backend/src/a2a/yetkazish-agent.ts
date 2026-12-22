// A2A (Agent2Agent) o'quv demosi: "Tez Yetkazish" kompaniyasining agenti (4000-port).
//
// DIQQAT: bu haqiqiy A2A spetsifikatsiyasi EMAS, uning soddalashtirilgan o'quv versiyasi.
// Bu yerda faqat asosiy g'oya bor: Agent Card → task yuborish → holatini so'rab turish.
// Haqiqiy A2A'da so'rov/javob formatlari boshqacha, yana autentifikatsiya, streaming va boshqalar bor.
//
// Ishga tushirish (backend papkasida): npx tsx src/a2a/yetkazish-agent.ts
import "dotenv/config";
import express from "express";
import { GoogleGenAI, Type } from "@google/genai";

const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) throw new Error("GEMINI_API_KEY .env faylida topilmadi");
const ai = new GoogleGenAI({ apiKey });
const MODEL = "gemini-3.5-flash-lite";
const PORT = 4000;

// ===== 1) TASK: ish birligi, holati vaqt o'tishi bilan o'zgaradi =====
// submitted → working → completed
//          ↘ input-required (manzil yo'q)      ↘ failed (xato chiqdi)
type Holat = "submitted" | "working" | "completed" | "input-required" | "failed";
type Task = { id: string; xabar: string; holat: Holat; manzil: string | null; izoh: string };

const tasklar = new Map<string, Task>();   // demo uchun xotirada: server o'chsa, yo'qoladi

// ===== 2) AGENT CARD: agentning "vizitkasi" =====
// Boshqa agentlar shuni o'qib, bu agent kimligini va nima qila olishini biladi
const agentCard = {
    name: "Tez Yetkazish",
    description: "Buyurtmalarni Toshkent bo'ylab yetkazib beradigan kompaniya agenti",
    url: `http://localhost:${PORT}`,
    skills: [
        { id: "yetkazib_berish", description: "Buyurtmani ko'rsatilgan manzilga yetkazib beradi (POST /tasks)" },
        { id: "holatini_aytish", description: "Yetkazish holatini aytadi (GET /tasks/:id)" },
    ],
};

// ===== 3) GEMINI: xabardan manzilni ajratib oladi =====
async function manzilniAjrat(xabar: string): Promise<string | null> {
    const r = await ai.models.generateContent({
        model: MODEL,
        contents: xabar,
        config: {
            systemInstruction:
                "Foydalanuvchi xabaridan yetkazib berish manzilini ajratib ol. " +
                "Manzilni xabarda yozilganidek qaytar, o'zingdan hech narsa qo'shma. Xabarda manzil bo'lmasa, null qaytar.",
            temperature: 0,
            responseMimeType: "application/json",
            responseSchema: {
                type: Type.OBJECT,
                properties: { manzil: { type: Type.STRING, nullable: true } },
                required: ["manzil"],
            },
        },
    });
    const natija = JSON.parse(r.text ?? "{}") as { manzil?: string | null };
    return natija.manzil?.trim() || null;   // bo'sh matn ham "manzil yo'q" degani
}

// ===== 4) TASKNI BAJARISH: javob yuborilgandan keyin, orqa fonda ishlaydi =====
function holatniOzgartir(task: Task, holat: Holat, izoh: string) {
    task.holat = holat;
    task.izoh = izoh;
    console.log(`[${task.id.slice(0, 8)}] ${holat}: ${izoh}`);
}

async function taskniBajar(task: Task) {
    try {
        task.manzil = await manzilniAjrat(task.xabar);
    } catch (xato) {
        console.error(xato);
        holatniOzgartir(task, "failed", "Xabarni tahlil qilib bo'lmadi");
        return;
    }

    if (!task.manzil) {
        holatniOzgartir(task, "input-required", "Qaysi manzilga yetkazamiz?");
        return;
    }

    // Haqiqiy kuryer yo'q, setTimeout bilan taqlid qilamiz
    setTimeout(() => holatniOzgartir(task, "working", `Kuryer yo'lda: ${task.manzil}`), 3000);
    setTimeout(() => holatniOzgartir(task, "completed", `Yetkazildi: ${task.manzil}`), 8000);
}

// ===== 5) YO'LLAR =====
const app = express();
app.use(express.json());

app.get("/.well-known/agent-card.json", (req, res) => {
    res.json(agentCard);
});

app.post("/tasks", (req, res) => {
    const xabar = req.body?.xabar;
    if (typeof xabar !== "string" || !xabar.trim()) {
        res.status(400).json({ error: "xabar maydoni kerak (matn)" });
        return;
    }
    const task: Task = { id: crypto.randomUUID(), xabar, holat: "submitted", manzil: null, izoh: "Buyurtma qabul qilindi" };
    tasklar.set(task.id, task);
    console.log(`\n[${task.id.slice(0, 8)}] submitted: ${xabar}`);

    // Ish uzoq davom etadi, shuning uchun mijozni kuttirmaymiz: id'ni darhol qaytaramiz
    res.status(201).json(task);
    void taskniBajar(task);
});

app.get("/tasks/:id", (req, res) => {
    const task = tasklar.get(req.params.id);
    if (!task) {
        res.status(404).json({ error: "Bunday task yo'q" });
        return;
    }
    res.json(task);
});

// Express 5 ishga tushirish xatosini (masalan, port band) shu callback'ka beradi
app.listen(PORT, (xato) => {
    if (xato) throw xato;
    console.log(`Tez Yetkazish agenti: http://localhost:${PORT}`);
});
