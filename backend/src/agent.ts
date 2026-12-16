import { config as envniYukla } from "dotenv";
import { GoogleGenAI, Type } from "@google/genai";

// Logda yashiriladigan qiymatlar: .env dagisi ham, amalda ishlatilayotgani ham (tizim o'zgaruvchisi .env dan ustun turadi)
const envQiymatlar = Object.entries(envniYukla({ quiet: true }).parsed ?? {})
    .flatMap(([k, q]) => [q, process.env[k] ?? ""])
    .filter((q) => q.length >= 6);

const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) throw new Error("GEMINI_API_KEY .env faylida topilmadi");
const ai = new GoogleGenAI({ apiKey });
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
        {
            name: "eslab_qol",
            description: "Faqat mijoz aytganini saqla, o'z xulosangni qo'shma. Mijoz haqidagi ma'lumotni butunlay tarixga saqlaydi(mijoz ismi, qayerda yashashi, yaxshi ko'rgan tovarlari va shu kabi muhim va kelajakda kerak bo'lishi mumkin bolgan faktlar). Mijozning kerakmas faktlari, gaplari saqlanmasligi shart(Salomlashish, hayrlashish kabi muloqotlar) ",
            parameters: {
                type: Type.OBJECT,
                properties: {
                    fakt: { type: Type.STRING, description: "Mijoz haqida kerakli va muhim fakt" }
                },
                required: ["fakt"],
            }
        },
        {
            name: "qoidalardan_qidirish",
            description: "Do'kon qoidalaridan ma'no bo'yicha qidiradi: qaytarish, yetkazib berish, to'lov usullari, ish vaqti, chegirmalar. Mijoz shu mavzularda so'rasa ishlat.",
            parameters: {
                type: Type.OBJECT,
                properties: {
                    savol: { type: Type.STRING, description: "Mijozning savoli, o'z so'zlari bilan" },
                },
                required: ["savol"],
            },
        },

    ],
}];

// ===== 2) RBAC: qaysi rol qaysi tool'larni ishlata oladi =====
export type Rol = "mijoz" | "menejer";

const HAMMA_TOOLLAR = tools[0]!.functionDeclarations.map((f) => f.name);

const RUXSATLAR: Record<Rol, readonly string[]> = {
    mijoz: ["hamma_tovarlar", "tovar_olish", "eslab_qol", "qoidalardan_qidirish"],
    menejer: HAMMA_TOOLLAR,
};

function ruxsatBormi(rol: Rol, toolNomi: string): boolean {
    return RUXSATLAR[rol]?.includes(toolNomi) ?? false;   // noma'lum rol → hech narsaga ruxsat yo'q
}

// 1-qatlam: modelga faqat shu rolga ruxsat etilgan tool'larni ko'rsatamiz
function rolUchunToollar(rol: Rol) {
    return [{
        functionDeclarations: tools[0]!.functionDeclarations.filter((f) => ruxsatBormi(rol, f.name)),
    }];
}

// ===== 3) TOOL'NI BAJARISH: AI so'ragan tool'ga qarab API'ni chaqiramiz =====
async function toolniBajar(nomi: string, args: Record<string, any>, mijozId: number, rol: Rol) {
    // 2-qatlam: model ro'yxatda yo'q tool'ni "o'ylab topsa" ham, bu yerda to'xtatiladi
    if (!ruxsatBormi(rol, nomi)) {
        return { error: "Sizda bu amalni bajarishga ruxsat yo'q" };
    }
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
        // 🛡 GUARDRAIL: avval tovarning hozirgi narxini bilib olamiz
        const r0 = await fetch(`${API}/products/${args.id}`);
        const eski = await r0.json();
        if (!r0.ok) return eski;   // tovar topilmasa, xatoni o'zini AI'ga qaytaramiz

        const engKamNarx = eski.narx * 0.8;             // (1) 20% tushirishga ruxsat bor

        if (args.narx < engKamNarx) {                      // (2)
            return { error: "Narxni 20% dan ko'proq tushirib bo'lmaydi. Buning uchun menejer tasdig'i kerak." };
        }

        // ✅ Tekshiruvdan o'tdi, endi yangilaymiz (bu qism avvaldan bor edi)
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
    if (nomi === "eslab_qol") {
        const r = await fetch(`${API}/customers/${mijozId}/memory`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ fakt: args.fakt }),
        });
        return await r.json();
    }
    if (nomi === "qoidalardan_qidirish") {
        const r = await fetch(`${API}/rules/search?q=${encodeURIComponent(args.savol)}`);   // (C)
        return await r.json();
    }

    return { error: `Bunday tool yo'q: ${nomi}` };
}

// ===== 4) TRACE: har bir LLM va tool chaqiruvini logga yozamiz =====
const MAXFIY_KALIT = /parol|password|token|secret|api_?key|telefon|phone/i;
const TELEFON = /(?<!\d)(?:\+?998[\s().-]*)?\d{2}[\s().-]*\d{3}[\s().-]*\d{2}[\s().-]*\d{2}(?!\d)|\+\d[\d\s().-]{7,}\d/g;
const PAROL_YOKI_TOKEN = /((?:parol|password|token|secret|api[_ ]?key)[\p{L}'’]*["']?(?:\s*[:=]\s*|\s+))[^\s,;]+/giu;
const TAYYOR_TOKEN = /\d{8,10}:[\w-]{30,}|AIza[\w-]{30,}|AQ\.[\w-]{30,}/g;   // Telegram va Google kalitlari

// 🙈 Matndagi .env qiymatlari, token, parol va telefon raqamlarini *** ga almashtiradi
function matnniYashir(matn: string): string {
    for (const q of envQiymatlar) matn = matn.replaceAll(q, "***");
    return matn.replace(TAYYOR_TOKEN, "***").replace(PAROL_YOKI_TOKEN, "$1***").replace(TELEFON, "***");
}

// JSON.stringify uchun replacer: maxfiy kalitlarni va har bir qiymatni tekshiradi
function yashir(kalit: string, qiymat: unknown): unknown {
    if (MAXFIY_KALIT.test(kalit)) return "***";
    if (typeof qiymat === "string") return matnniYashir(qiymat);
    if (typeof qiymat === "number" && matnniYashir(String(qiymat)) !== String(qiymat)) return "***";
    return qiymat;
}

type TraceInfo = { traceId: string; mijozId: number; qadam: number; tur: "llm" | "tool"; nom: string; args: unknown };

// Ishni bajaradi va natija ham, xato ham bo'lsa bitta JSON qator log yozadi. Xatoni o'zgartirmay qayta otadi.
// console.error: stdout'ga yozmaydi, shuning uchun MCP (stdio) ichida ham xavfsiz.
async function kuzat<T>(info: TraceInfo, ish: () => Promise<T>, logUchun: (r: T) => unknown = (r) => r): Promise<T> {
    const vaqt = new Date();
    const boshi = performance.now();
    let natija: unknown;
    try {
        const r = await ish();
        natija = logUchun(r);
        return r;
    } catch (e) {
        natija = `XATO: ${e}${e instanceof Error && e.cause ? ` (${e.cause})` : ""}`;
        throw e;
    } finally {
        const { args, ...qolgani } = info;
        // Avval yashiramiz, keyin qisqartiramiz: aks holda kesilgan token yashirilmay qolishi mumkin
        const matn = typeof natija === "string" ? matnniYashir(natija) : JSON.stringify(natija, yashir) ?? "";
        console.error(JSON.stringify({
            ...qolgani,
            vaqt: vaqt.toISOString(),
            args: JSON.parse(JSON.stringify(args, yashir)),
            natija: matn.length > 200 ? matn.slice(0, 199) + "…" : matn,
            ms: Math.round(performance.now() - boshi),
        }));
    }
}

const MAX_QADAM = 5;
const tarixlar = new Map<number, any[]>();
// 📖 Mijozning uzoq xotirasini bazadan o'qiydi
async function xotiraniOl(mijozId: number): Promise<string[]> {
    const r = await fetch(`${API}/customers/${mijozId}/memory`);
    if (!r.ok) return [];
    const faktlar = await r.json();
    return faktlar.map((f: any) => f.fakt);
}
export async function sora(mijozId: number, savol: string, rol: Rol): Promise<string> {
    const traceId = crypto.randomUUID();   // bitta mijoz xabari = bitta traceId
    console.log(`\n👤 [${rol}]`, matnniYashir(savol));
    if (!tarixlar.has(mijozId)) tarixlar.set(mijozId, []);   // yangi mijoz → bo'sh karta
    const tarix = tarixlar.get(mijozId)!;                    // o'z kartasini ol
    tarix.push({ role: "user", parts: [{ text: savol }] });
    const faktlar = await xotiraniOl(mijozId);
    const config = {
        tools: rolUchunToollar(rol),
        systemInstruction:
            "Sen do'kon yordamchisisan. Tovarlar haqidagi savollarga FAQAT tool'dan kelgan ma'lumot bilan javob ber. Qisqa, o'zbek tilida yoz. " +
            "Mijoz o'zi haqida muhim va doimiy narsa aytsa (sevimli tovari, manzili), uni eslab_qol tool'i bilan saqla." +
            "Do'kon qoidalari (qaytarish, yetkazib berish, to'lov, ish vaqti, chegirma) haqidagi savollarga FAQAT qoidalardan_qidirish natijasiga tayanib javob ber. " +
            `Foydalanuvchi roli: ${rol}. ` +
            `Faqat so'ralgan narsaga javob ber, ortiqcha ma'lumot qo'shma.`+
            (rol === "mijoz" ? "Mijoz narx va qoldiqni o'zgartira olmaydi. Bunday so'rovni muloyim rad et va menejerga murojaat qilishni maslahat ber. " : "") +
            (faktlar.length > 0 ? `\nMijoz haqida eslab qolinganlar:\n- ${faktlar.join("\n- ")}` : ""),

    };

    for (let qadam = 1; qadam <= MAX_QADAM; qadam++) {
        const javob = await kuzat(
            { traceId, mijozId, qadam, tur: "llm", nom: MODEL, args: { savol, xabarlarSoni: tarix.length } },
            () => ai.models.generateContent({ model: MODEL, contents: tarix, config }),
            (j) => j.functionCalls?.map((c) => ({ tool: c.name, args: c.args })) ?? j.text,
        );
        const chaqiruvlar = javob.functionCalls ?? [];

        // To'xtash sharti: tool so'ralmadi → bu yakuniy javob
        if (chaqiruvlar.length === 0) {
            tarix.push(javob.candidates![0]!.content);   // 🤖 o'z javobini ham eslab qoladi
            console.log("🤖", matnniYashir(javob.text ?? ""));
            console.log(`📏 Modelga yuborilgan tokenlar: ${javob.usageMetadata?.promptTokenCount}`);
            return javob.text ?? "";
        }

        // AI'ning "so'rovini" tarixga yozamiz
        tarix.push(javob.candidates![0]!.content);

        // Hamma so'ralgan tool'larni bajaramiz
        const javoblar: any[] = [];
        for (const ch of chaqiruvlar) {
            console.log(`🔧 [${qadam}-qadam] ${ch.name}(${JSON.stringify(ch.args ?? {}, yashir)})`);
            const natija = await kuzat(
                { traceId, mijozId, qadam, tur: "tool", nom: ch.name!, args: ch.args ?? {} },
                () => toolniBajar(ch.name!, ch.args ?? {}, mijozId, rol),
            );
            javoblar.push({ functionResponse: { id: ch.id, name: ch.name, response: { result: natija } } });
        }
        tarix.push({ role: "user", parts: javoblar });
    }
    console.log("⚠️ Qadamlar chegarasiga yetdi, to'xtatildi.");
    return "Kechirasiz, so'rovingizni hozir yakunlay olmadim. Iltimos, savolingizni soddaroq qilib qaytadan yozing.";
}