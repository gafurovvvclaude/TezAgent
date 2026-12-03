import "dotenv/config"
import { GoogleGenAI, Type } from "@google/genai";
import { z } from "zod";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY })

const schema = {
    type: Type.OBJECT,
    properties: {
        intent: {
            type: Type.STRING,
            enum: ["mavjudlik_sorash", "narx_sorash", "buyurtma", "boshqa"],
        },
        tovar: { type: Type.STRING, nullable: true },
        razmer: { type: Type.NUMBER, nullable: true },
        ism: { type: Type.STRING, nullable: true },
        telefon: { type: Type.STRING, nullable: true },
    },
    required: ["intent"],
};

const MijozXabari = z.object({
    intent: z.enum(["mavjudlik_sorash", "narx_sorash", "buyurtma", "boshqa"]),
    tovar: z.string().nullable().optional(),
    razmer: z.number().nullable().optional(),
    ism: z.string().nullable().optional(),
    telefon: z.string().nullable().optional(),
});

async function tahlil(xabar) {
    const response = await ai.models.generateContent({
        model: "gemini-3.5-flash-lite",
        contents: xabar,
        config: {
            systemInstruction:
                "Mijoz xabaridan ma'lumot ajrat. Xabarda yo'q narsani o'ylab topma, null qo'y.",
            responseMimeType: "application/json",
            responseSchema: schema,
            temperature: 0,
        }
    })

    const data = JSON.parse(response.text);
    console.log(xabar);
    console.log(data, "\n");
    return data;
}

function tekshir(data) {
    const natija = MijozXabari.safeParse(data);
    if (natija.success) {
        console.log("✅ To'g'ri format");
    } else {
        console.log("❌ Noto'g'ri format:", natija.error.issues[0].message);
    }
}

const d = await tahlil("42 razmerli krossovka bormi?");
tekshir(d);

// Ataylab buzilgan javob: AI o'zidan yangi intent o'ylab topgan deylik
tekshir({ intent: "chegirma_berish", tovar: "olma" });