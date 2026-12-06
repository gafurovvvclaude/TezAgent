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
    return { error: `Bunday tool yo'q: ${nomi}` };
}

async function sora(savol: string) {
    console.log("\n👤", savol);
    const contents: any[] = [{ role: "user", parts: [{ text: savol }] }];
    const config = {
        tools,
        systemInstruction:
            "Sen do'kon yordamchisisan. Tovarlar haqidagi savollarga FAQAT tool'dan kelgan ma'lumot bilan javob ber. Qisqa, o'zbek tilida yoz.",
    };

    // ===== 2) AI qaror qiladi: tool kerakmi? =====
    const javob1 = await ai.models.generateContent({ model: MODEL, contents, config });
    const chaqiruv = javob1.functionCalls?.[0];

    if (!chaqiruv) {
        console.log("🤖 (tool'siz):", javob1.text);
        return;
    }
    console.log(`🔧 AI so'radi: ${chaqiruv.name}(${JSON.stringify(chaqiruv.args ?? {})})`);

    // ===== 3) Biz bajaramiz =====
    const natija = await toolniBajar(chaqiruv.name!, chaqiruv.args ?? {});
    console.log("📦 API javobi:", JSON.stringify(natija));

    // ===== 4) Natijani AI'ga qaytaramiz, u odamcha javob yozadi =====
    contents.push(javob1.candidates![0].content);
    contents.push({
        role: "user",
        parts: [{ functionResponse: { id: chaqiruv.id, name: chaqiruv.name, response: { result: natija } } }],
    });
    const javob2 = await ai.models.generateContent({ model: MODEL, contents, config });
    console.log("🤖", javob2.text);
}

await sora("Qaysi tovarlar tugab qolyapti?");
await sora("Sut qancha turadi?");
await sora("Salom, qalaysan?");
await sora("3-raqamli tovar haqida ma'lumot ber");
await sora("99-raqamli tovar bormi?");