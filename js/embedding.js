import "dotenv/config";
import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });


function cosine(a, b) {
    let dot = 0, na = 0, nb = 0;
    for (let i = 0; i < a.length; i++) {
        dot += a[i] * b[i];
        na += a[i] * a[i];
        nb += b[i] * b[i];
    }
    return dot / (Math.sqrt(na) * Math.sqrt(nb));
}


async function vektorla(matnlar) {
    const response = await ai.models.embedContent({
        model: "gemini-embedding-001",
        contents: matnlar,
        config: { taskType: "SEMANTIC_SIMILARITY" },
    });
    return response.embeddings.map((e) => e.values);
}

const gaplar = [
    "Men futbol o'ynashni yaxshi ko'raman",
    "Basketbol — qiziqarli sport",
    "JavaScript'da kod yozyapman",
    "Python dasturlash tili",
    "Olma — foydali meva",
    "Banan shirin bo'ladi",
];

const v = await vektorla(gaplar);
console.log("Bitta vektorda nechta son bor:", v[0].length, "\n");

for (let i = 0; i < gaplar.length; i++) {
    for (let j = i + 1; j < gaplar.length; j++) {
        console.log(cosine(v[i], v[j]).toFixed(2), "|", gaplar[i], "↔", gaplar[j]);
    }
}

const chunklar = [
    "Mijoz mahsulotni 14 kun ichida qaytarishi mumkin. Chek bo'lishi shart.",
    "Yetkazib berish Toshkent bo'ylab 1 kunda, viloyatlarga 3 kunda amalga oshiriladi.",
    "To'lov naqd, Click, Payme yoki karta orqali qabul qilinadi.",
    "Elektronika uchun kafolat 12 oy. Kafolat chek bilan beriladi.",
    "Operator mijoz bilan xushmuomala gaplashishi shart.",
]
const baza = await vektorla(chunklar);

async function qidir(savol, k = 2) {
    const [savolV] = await vektorla([savol]);
    const natijalar = chunklar.map((matn, i) => ({
        ball: cosine(savolV, baza[i]).toFixed(2),
        matn,
    }));
    natijalar.sort((a, b) => b.ball - a.ball);
    return natijalar.slice(0, k);
}

console.log("\n---Retrieval---");
console.log(await qidir("Pulimni qaytarib olsam boladimi?"));

