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

async function vektorla(matnlar, taskType) {
    const response = await ai.models.embedContent({
        model: "gemini-embedding-001",
        contents: matnlar,
        config: { taskType },
    });
    return response.embeddings.map((e) => e.values);
}

// ===== A. INDEXING (3-5) =====
const chunklar = [
    "Mijoz mahsulotni 14 kun ichida qaytarishi mumkin. Chek bo'lishi shart.",
    "Yetkazib berish Toshkent bo'ylab 1 kunda, viloyatlarga 3 kunda amalga oshiriladi.",
    "To'lov naqd, Click, Payme yoki karta orqali qabul qilinadi.",
    "Elektronika uchun kafolat 12 oy. Kafolat chek bilan beriladi.",
    "Operator mijoz bilan xushmuomala gaplashishi shart.",
];
const baza = await vektorla(chunklar, "RETRIEVAL_DOCUMENT"); // bular hujjatlar

// ===== B. QUERY TIME =====
// 7-8: query embedding + retrieval
async function qidir(savol, k = 2) {
    const [savolV] = await vektorla([savol], "RETRIEVAL_QUERY"); // bu savol
    return chunklar
        .map((matn, i) => ({ id: i + 1, ball: cosine(savolV, baza[i]), matn }))
        .sort((a, b) => b.ball - a.ball)
        .slice(0, k);
}

// 9: augmentation
function promptYasa(savol, topilganlar) {
    const kontekst = topilganlar.map((n) => `[${n.id}] ${n.matn}`).join("\n");
    return `Qoidalar:\n${kontekst}\n\nMijoz savoli: ${savol}`;
}

// 10-14: generation + streaming
async function javobBer(savol) {
    const topilganlar = await qidir(savol);
    console.log("\nSAVOL:", savol);
    console.log("Topildi:", topilganlar.map((n) => `[${n.id}] ${n.ball.toFixed(2)}`).join(", "));

    const stream = await ai.models.generateContentStream({
        model: "gemini-3.5-flash-lite",
        contents: promptYasa(savol, topilganlar),
        config: {
            temperature: 0.2,
            systemInstruction:
                "Sen do'kon sotuvchisisan. FAQAT berilgan qoidalarga tayanib javob ber. " +
                "Qoidalarda javob bo'lmasa: 'Bu haqda ma'lumotim yo'q, operatorga ulayman' de. " +
                "Javob oxirida foydalangan qoidang raqamini [raqam] ko'rinishida yoz.",
        },
    });

    process.stdout.write("JAVOB: ");
    for await (const qism of stream) {
        process.stdout.write(qism.text ?? "");
    }
    console.log();
}

await javobBer("Pulimni qaytarib olsam bo'ladimi?");
await javobBer("Telefonim buzilsa nima qilaman?");
await javobBer("Do'koningiz yakshanba kuni ishlaydimi?");