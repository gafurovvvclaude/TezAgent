import "dotenv/config";
import { GoogleGenAI, Type } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
const API = "http://localhost:3000";
const MODEL = "gemini-3.5-flash-lite";

// ===== 1) TELEFON DAFTARI: AI'ga qanday tool'lar borligini aytamiz =====
const tools = [{
    functionDeclarations: [
        {
            name: "hamma_tovarlar",
            description: "Do'kondagi barcha tovarlar ro'yxati: id, nomi, narx (so'm), qoldiq (dona).",
        },
        {
            name: "kam_qolgan_tovarlar",
            description: "Qoldig'i 10 donadan kam bo'lgan tovarlar ro'yxati.",
        },
        {
            name: "tovar_olish",
            description: "Bitta tovar haqida ma'lumot (nomi, narx so'mda, qoldiq donada) id raqami bo'yicha. Topilmasa error qaytaradi.",
            parameters: {
                type: Type.OBJECT,
                properties: {
                    id: { type: Type.NUMBER, description: "Tovarning id raqami" },
                },
                required: ["id"],
            },
        },
        {
            name: "tovar_yangilash",
            description: "Aniq bir tovarni ma'lumotlarini(nomini, narxini so'mda, qoldig'ini donada)o'zgartirish. ",
            parameters: {
                type: Type.OBJECT,
                properties: {
                    id: { type: Type.NUMBER, description: "Tovarning id raqami" },
                    nomi: { type: Type.STRING, description: "Tovarning nomi" },
                    narx: { type: Type.NUMBER, description: "Tovarning narxi (Necha pul turishi)" },
                    qoldiq: { type: Type.NUMBER, description: "Tovarning qancha qolgani" },
                },
                required: ["id", "nomi", "narx", "qoldiq"]
            }
        },
        {
            name: "buyurtma_olish",
            description: "Bitta buyurtmani id bo'yicha ko'rsatadi: mijoz ismi, tovarlar (nomi, soni, narx), jami summa (so'm) va holati. Topilmasa error qaytaradi.",
            parameters: {
                type: Type.OBJECT,
                properties: {
                    id: { type: Type.NUMBER, description: "Buyurtmaning id raqami" },
                },
                required: ["id"],
            },
        },
    ],
}];

// ===== 3) TOOL'NI BAJARISH: AI so'ragan tool'ga qarab API'ni chaqiramiz =====
async function toolniBajar(nomi: string, args: Record<string, any>) {
    if (nomi === "hamma_tovarlar") {
        const r = await fetch(`${API}/products`);
        return await r.json();
    }
    if (nomi === "kam_qolgan_tovarlar") {
        const r = await fetch(`${API}/products/low-stock`);
        return await r.json();
    }
    if (nomi === "tovar_olish") {
        const r = await fetch(`${API}/products/${args.id}`);
        return await r.json()
    }
    if (nomi === "tovar_yangilash") {
        const r = await fetch(`${API}/products/${args.id}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ nomi: args.nomi, narx: args.narx, qoldiq: args.qoldiq }),
        });
        return await r.json();
    }
    if (nomi === "buyurtma_olish") {
        const r = await fetch(`${API}/orders/${args.id}`);
        return await r.json()
    }

    return { error: `Bunday tool yo'q: ${nomi}` };
}
const MAX_QADAM = 5;

async function sora(savol: string) {
    console.log("\n👤", savol);
    const contents: any[] = [{ role: "user", parts: [{ text: savol }] }];
    const config = {
        tools,
        systemInstruction:
            "Sen do'kon yordamchisisan. Tovarlar haqidagi savollarga FAQAT tool'dan kelgan ma'lumot bilan javob ber. Qisqa, o'zbek tilida yoz.",
    };

    for (let qadam = 1; qadam <= MAX_QADAM; qadam++) {
        const javob = await ai.models.generateContent({ model: MODEL, contents, config });
        const chaqiruvlar = javob.functionCalls ?? [];

        // To'xtash sharti: tool so'ralmadi → bu yakuniy javob
        if (chaqiruvlar.length === 0) {
            console.log("🤖", javob.text);
            return;
        }

        // AI'ning "so'rovini" tarixga yozamiz
        contents.push(javob.candidates![0].content);

        // Hamma so'ralgan tool'larni bajaramiz
        const javoblar: any[] = [];
        for (const ch of chaqiruvlar) {
            console.log(`🔧 [${qadam}-qadam] ${ch.name}(${JSON.stringify(ch.args ?? {})})`);
            const natija = await toolniBajar(ch.name!, ch.args ?? {});
            javoblar.push({ functionResponse: { id: ch.id, name: ch.name, response: { result: natija } } });
        }
        contents.push({ role: "user", parts: javoblar });
    }
    console.log("⚠️ Qadamlar chegarasiga yetdi, to'xtatildi.");
}

await sora("1-buyurtmani kim bergan, jami qancha edi va hozir qaysi holatda?");