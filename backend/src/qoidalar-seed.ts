import "dotenv/config";
import { GoogleGenAI } from "@google/genai";
import { pool } from "./db.js";

const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) {
    throw new Error("GEMINI_API_KEY .env faylida topilmadi");
}
const ai = new GoogleGenAI({ apiKey });

const qoidalar = [
    "Tovarni 14 kun ichida qaytarish mumkin, agar qadog'i ochilmagan bo'lsa.",
    "Toshkent bo'ylab yetkazib berish 1-2 kun, 300 000 so'mdan oshsa bepul.",
    "To'lov: naqd, Click, Payme yoki karta orqali.",
    "Chegirma faqat menejer tasdig'i bilan beriladi.",
    "Do'kon har kuni 9:00 dan 21:00 gacha ishlaydi.",
];

async function main() {
    // Qayta ishga tushirganda dublikat bo'lmasligi uchun eski qoidalarni tozalaymiz
    await pool.query("DELETE FROM dokon_qoidalari");

    for (const matn of qoidalar) {
        const javob = await ai.models.embedContent({
            model: "gemini-embedding-001",
            contents: matn,
            config: { outputDimensionality: 768 },          // (1)
        });

        const sonlar = javob.embeddings?.[0]?.values;
        if (!sonlar) throw new Error("Embedding kelmadi");
        const vektor = JSON.stringify(sonlar);            // (2)

        await pool.query(
            "INSERT INTO dokon_qoidalari (matn, embedding) VALUES ($1, $2)",
            [matn, vektor]                                    // (3)
        );
        console.log("✅ Saqlandi:", matn);
    }

    await pool.end();
}

main();