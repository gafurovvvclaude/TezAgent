// ===== TRACE: har bir LLM va tool chaqiruvini logga yozamiz (agent.ts va multi.ts uchun umumiy) =====
import { config as envniYukla } from "dotenv";

// Logda yashiriladigan qiymatlar: .env dagisi ham, amalda ishlatilayotgani ham (tizim o'zgaruvchisi .env dan ustun turadi)
// Shu yerda .env yuklanadi: bu fayl import qilinganda process.env ham to'ladi.
const envQiymatlar = Object.entries(envniYukla({ quiet: true }).parsed ?? {})
    .flatMap(([k, q]) => [q, process.env[k] ?? ""])
    .filter((q) => q.length >= 6);

const MAXFIY_KALIT = /parol|password|token|secret|api_?key|telefon|phone/i;
const TELEFON = /(?<!\d)(?:\+?998[\s().-]*)?\d{2}[\s().-]*\d{3}[\s().-]*\d{2}[\s().-]*\d{2}(?!\d)|\+\d[\d\s().-]{7,}\d/g;
const PAROL_YOKI_TOKEN = /((?:parol|password|token|secret|api[_ ]?key)[\p{L}'’]*["']?(?:\s*[:=]\s*|\s+))[^\s,;]+/giu;
const TAYYOR_TOKEN = /\d{8,10}:[\w-]{30,}|AIza[\w-]{30,}|AQ\.[\w-]{30,}/g;   // Telegram va Google kalitlari

// 🙈 Matndagi .env qiymatlari, token, parol va telefon raqamlarini *** ga almashtiradi
export function matnniYashir(matn: string): string {
    for (const q of envQiymatlar) matn = matn.replaceAll(q, "***");
    return matn.replace(TAYYOR_TOKEN, "***").replace(PAROL_YOKI_TOKEN, "$1***").replace(TELEFON, "***");
}

// JSON.stringify uchun replacer: maxfiy kalitlarni va har bir qiymatni tekshiradi
export function yashir(kalit: string, qiymat: unknown): unknown {
    if (MAXFIY_KALIT.test(kalit)) return "***";
    if (typeof qiymat === "string") return matnniYashir(qiymat);
    if (typeof qiymat === "number" && matnniYashir(String(qiymat)) !== String(qiymat)) return "***";
    return qiymat;
}

// Kim uchun yozilgani: agent.ts'da mijozId, multi.ts'da agent nomi
export type TraceInfo = {
    traceId: string;
    qadam: number;
    tur: "llm" | "tool";
    nom: string;
    args: unknown;
} & ({ mijozId: number } | { agent: string });

// Ishni bajaradi va natija ham, xato ham bo'lsa bitta JSON qator log yozadi. Xatoni o'zgartirmay qayta otadi.
// console.error: stdout'ga yozmaydi, shuning uchun MCP (stdio) ichida ham xavfsiz.
export async function kuzat<T>(info: TraceInfo, ish: () => Promise<T>, logUchun: (r: T) => unknown = (r) => r): Promise<T> {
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
