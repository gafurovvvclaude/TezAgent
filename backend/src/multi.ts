// Kichkina multi-agent demo: boshliq savolni kerakli agentga yo'naltiradi.
// Ishga tushirish: avval server (npm run dev), keyin: npx tsx src/multi.ts
import { GoogleGenAI, Type, type FunctionDeclaration } from "@google/genai";
import { kuzat } from "./trace.js";   // trace.ts .env'ni ham yuklaydi

const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) throw new Error("GEMINI_API_KEY .env faylida topilmadi");
const ai = new GoogleGenAI({ apiKey });
const API = "http://localhost:3000";
const MODEL = "gemini-3.5-flash-lite";
const MAX_QADAM = 5;

// ===== 1) AGENT NIMA: nomi + ko'rsatmasi + o'z tool'lari =====
type Tool = {
    tavsif: FunctionDeclaration;                                       // modelga ko'rsatiladi
    bajar: (args: Record<string, any>, traceId: string) => Promise<unknown>;   // kod bajaradi
};
type Agent = { nomi: string; systemInstruction: string; toollar: Tool[] };

// ===== 2) ISHCHI AGENTLAR: har biriga faqat bitta tool (least privilege) =====
const sotuvAgenti: Agent = {
    nomi: "sotuv",
    systemInstruction:
        "Sen do'konning sotuv agentisan. Tovar, narx va qoldiq haqidagi savollarga FAQAT hamma_tovarlar natijasiga tayanib javob ber. " +
        "Faqat so'ralgan narsani ayt. Qisqa, muloyim, o'zbek tilida yoz.",
    toollar: [{
        tavsif: {
            name: "hamma_tovarlar",
            description: "Do'kondagi barcha tovarlar ro'yxati: id, nomi, narx (so'm), qoldiq (dona).",
        },
        bajar: async () => (await fetch(`${API}/products`)).json(),
    }],
};

const qoidalarAgenti: Agent = {
    nomi: "qoidalar",
    systemInstruction:
        "Sen do'konning qoidalar agentisan. Savollarga FAQAT qoidalardan_qidirish natijasiga tayanib javob ber. " +
        "Natijada javob bo'lmasa, bilmasligingni ayt. Faqat so'ralgan narsani ayt. Qisqa, muloyim, o'zbek tilida yoz.",
    toollar: [{
        tavsif: {
            name: "qoidalardan_qidirish",
            description: "Do'kon qoidalaridan ma'no bo'yicha qidiradi: qaytarish, yetkazib berish, to'lov usullari, ish vaqti, chegirmalar.",
            parameters: {
                type: Type.OBJECT,
                properties: { savol: { type: Type.STRING, description: "Mijozning savoli" } },
                required: ["savol"],
            },
        },
        bajar: async (args) => (await fetch(`${API}/rules/search?q=${encodeURIComponent(args.savol)}`)).json(),
    }],
};

// ===== 3) BOSHLIQ: uning tool'lari — boshqa agentlar =====
// Boshliqning tool'i bazaga bormaydi, u savolni ishchi agentga beradi
function agentgaBer(toolNomi: string, tavsif: string, agent: Agent): Tool {
    return {
        tavsif: {
            name: toolNomi,
            description: tavsif,
            parameters: {
                type: Type.OBJECT,
                properties: { savol: { type: Type.STRING, description: "Mijozning savoli, o'z so'zlari bilan" } },
                required: ["savol"],
            },
        },
        bajar: (args, traceId) => agentniIshlat(agent, args.savol, traceId),
    };
}

const boshliq: Agent = {
    nomi: "boshliq",
    systemInstruction:
        "Sen boshliq agentsan. O'zing javob to'qima, savolni mos agentga yo'naltir. " +
        "Savol ikkala mavzuga tegishli bo'lsa, ikkala agentga ham ber. " +
        "Agentdan kelgan javobni ma'nosini o'zgartirmay, o'zbek tilida mijozga yetkaz.",
    toollar: [
        agentgaBer("sotuv_agentiga_ber", "Tovarlar, narx va qoldiq haqidagi savollar uchun.", sotuvAgenti),
        agentgaBer("qoidalar_agentiga_ber", "Do'kon qoidalari uchun: qaytarish, yetkazib berish, to'lov, ish vaqti, chegirma.", qoidalarAgenti),
    ],
};

// ===== 4) AGENT SIKLI: uchala agent ham shu bitta funksiyada ishlaydi =====
async function agentniIshlat(agent: Agent, savol: string, traceId: string): Promise<string> {
    const xabarlar: any[] = [{ role: "user", parts: [{ text: savol }] }];
    const config = {
        systemInstruction: agent.systemInstruction,
        tools: [{ functionDeclarations: agent.toollar.map((t) => t.tavsif) }],   // faqat o'z tool'lari
    };

    for (let qadam = 1; qadam <= MAX_QADAM; qadam++) {
        const javob = await kuzat(
            { traceId, agent: agent.nomi, qadam, tur: "llm", nom: MODEL, args: { savol } },
            () => ai.models.generateContent({ model: MODEL, contents: xabarlar, config }),
            (j) => j.functionCalls?.map((c) => ({ tool: c.name, args: c.args })) ?? j.text,
        );
        const chaqiruvlar = javob.functionCalls ?? [];
        if (chaqiruvlar.length === 0) return javob.text ?? "";   // tool so'ralmadi → yakuniy javob

        xabarlar.push(javob.candidates![0]!.content);            // modelning so'rovi

        const natijalar: any[] = [];
        for (const ch of chaqiruvlar) {
            const natija = await kuzat(
                { traceId, agent: agent.nomi, qadam, tur: "tool", nom: ch.name!, args: ch.args ?? {} },
                async () => {
                    // Tool faqat shu agentning ro'yxatidan qidiriladi, begonasi ishlamaydi
                    const tool = agent.toollar.find((t) => t.tavsif.name === ch.name);
                    return tool ? tool.bajar(ch.args ?? {}, traceId) : { error: `Bunday tool yo'q: ${ch.name}` };
                },
            );
            natijalar.push({ functionResponse: { id: ch.id, name: ch.name, response: { result: natija } } });
        }
        xabarlar.push({ role: "user", parts: natijalar });       // tool natijalari
    }
    return "Kechirasiz, so'rovingizni hozir yakunlay olmadim.";
}

// ===== 5) SINOV =====
for (const savol of ["Non qancha turadi?", "Tovarni qaytarsa bo'ladimi?"]) {
    console.log("\n👤", savol);
    const javob = await agentniIshlat(boshliq, savol, crypto.randomUUID());   // bitta savol = bitta traceId
    console.log("🤖", javob);
}
