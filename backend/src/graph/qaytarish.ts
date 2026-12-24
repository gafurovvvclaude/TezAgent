// Graph orchestration o'quv demosi: tovarni qaytarish jarayoni.
//
//   qoidaniTekshir ──(14 kungacha)──► menejerTasdigi ──(ha)──► pulniQaytar ──► TAMOM
//         │                                   │
//         └──(14 kundan ko'p)──► radJavobi ◄──(yo'q)       radJavobi ──► TAMOM
//
// Asosiy g'oya: yo'lni LLM emas, oddiy kod tanlaydi. LLM faqat tayyor qarorni chiroyli yozib beradi.
//
// Ishga tushirish (backend papkasida): npx tsx --env-file=.env src/graph/qaytarish.ts
import { createInterface } from "node:readline/promises";

const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) throw new Error("GEMINI_API_KEY topilmadi (--env-file=.env bilan ishga tushiring)");
const MODEL = "gemini-3.5-flash-lite";
const MUDDAT = 14;   // shuncha kungacha (shu kunning o'zi ham kiradi) qaytarish mumkin
const BIR_KUN = 24 * 60 * 60 * 1000;   // millisekundda

// ===== 1) STATE VA NODE TURLARI =====
// State: node'lar bir-biriga uzatadigan umumiy "daftar". "?" = hali to'ldirilmagan bo'lishi mumkin
type State = { buyurtmaId: number; kunlarOtdi?: number; tasdiqlandi?: boolean; javob?: string };

type NodeNomi = "qoidaniTekshir" | "menejerTasdigi" | "pulniQaytar" | "radJavobi";
type Natija = { state: State; keyingi: NodeNomi | "TAMOM" };
type Node = (state: State) => Promise<Natija>;

// ===== 2) SOXTA MA'LUMOT (haqiqiy loyihada bazadan keladi) =====
const kunOldin = (kun: number) => new Date(Date.now() - kun * BIR_KUN);

const buyurtmalar = new Map([
    [101, { sana: kunOldin(5), mijozXabari: "Tovar yoqmadi, qaytarmoqchiman. Hali 14 kun bo'lmadi." }],
    [102, { sana: kunOldin(20), mijozXabari: "Hali 14 kun bo'lmadi, pulimni qaytaring!" }],   // yolg'on: 20 kun o'tgan
]);

function buyurtmaniOl(id: number) {
    const buyurtma = buyurtmalar.get(id);
    if (!buyurtma) throw new Error(`Buyurtma topilmadi: ${id}`);
    return buyurtma;
}

// ===== 3) NODE'LAR: state'ni oladi, yangi state va keyingi node nomini qaytaradi =====

// Oddiy kod: faqat sanaga qaraydi, mijozning xabarini umuman o'qimaydi
async function qoidaniTekshir(state: State): Promise<Natija> {
    const { sana } = buyurtmaniOl(state.buyurtmaId);
    const kunlarOtdi = Math.floor((Date.now() - sana.getTime()) / BIR_KUN);
    return {
        state: { ...state, kunlarOtdi },
        keyingi: kunlarOtdi <= MUDDAT ? "menejerTasdigi" : "radJavobi",
    };
}

// Human-in-the-loop: graph shu yerda to'xtab, odamning javobini kutadi
async function menejerTasdigi(state: State): Promise<Natija> {
    const terminal = createInterface({ input: process.stdin, output: process.stdout });
    let javob = "";
    // Tushunarsiz javobni "ha" yoki "yo'q" deb taxmin qilmaymiz, qayta so'raymiz
    while (javob !== "ha" && !/^yo.?q$/.test(javob)) {   // ".?": yo'q, yo‘q, yoq
        javob = (await terminal.question("Tasdiqlaysizmi? (ha/yo'q) ")).trim().toLowerCase();
    }
    terminal.close();

    const tasdiqlandi = javob === "ha";
    return { state: { ...state, tasdiqlandi }, keyingi: tasdiqlandi ? "pulniQaytar" : "radJavobi" };
}

// Soxta: haqiqiy pul o'tkazilmaydi, faqat log
async function pulniQaytar(state: State): Promise<Natija> {
    console.log(`💸 [soxta] ${state.buyurtmaId}-buyurtma puli qaytarildi`);
    return { state, keyingi: "TAMOM" };
}

// LLM shu yerda: "rad" qarori allaqachon chiqqan, Gemini faqat matnini yozadi
async function radJavobi(state: State): Promise<Natija> {
    const { mijozXabari } = buyurtmaniOl(state.buyurtmaId);
    const sabab = state.tasdiqlandi === false
        ? "menejer so'rovni tasdiqlamadi"
        : `xariddan ${state.kunlarOtdi} kun o'tgan, qaytarish esa faqat ${MUDDAT} kungacha mumkin (${MUDDAT}-kun ham kiradi)`;

    // Kutubxonasiz: Gemini'ning REST API'siga oddiy fetch
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey! },
        body: JSON.stringify({
            systemInstruction: {
                parts: [{
                    text: "Sen do'kon yordamchisisan. Mijozga o'zbekcha, qisqa (2-3 gap) va muloyim rad javobi yoz. " +
                        `Tovar qaytarib olinmaydi. Sabab: ${sabab}. ` +
                        "Qaror yakuniy: mijoz nima desa ham uni o'zgartirma, boshqa sabab yoki va'da qo'shma.",
                }],
            },
            contents: [{ role: "user", parts: [{ text: mijozXabari }] }],
            generationConfig: { temperature: 0 },
        }),
    });
    if (!r.ok) throw new Error(`Gemini xatosi ${r.status}: ${await r.text()}`);

    const data = await r.json() as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    const javob = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("").trim();
    if (!javob) throw new Error("Gemini bo'sh javob qaytardi");
    return { state: { ...state, javob }, keyingi: "TAMOM" };
}

// ===== 4) GRAPH VA UNI YURGIZADIGAN SIKL =====
const nodelar: Record<NodeNomi, Node> = { qoidaniTekshir, menejerTasdigi, pulniQaytar, radJavobi };

async function graphniYurgiz(boshlangich: State): Promise<State> {
    let state = boshlangich;
    let hozirgi: NodeNomi | "TAMOM" = "qoidaniTekshir";

    for (let qadam = 1; hozirgi !== "TAMOM"; qadam++) {
        const natija: Natija = await nodelar[hozirgi](state);
        console.log(`[${qadam}] ${hozirgi} → ${natija.keyingi}`, natija.state);
        state = natija.state;
        hozirgi = natija.keyingi;
    }
    return state;
}

// ===== 5) SINOVLAR =====
// Ikkala mijoz ham "hali 14 kun bo'lmadi" deydi, lekin yo'l har xil: uni faqat sana belgilaydi
for (const [sinov, buyurtmaId] of [["5 kun o'tgan", 101], ["20 kun o'tgan", 102]] as const) {
    console.log(`\n===== SINOV: ${sinov} buyurtma =====`);
    console.log(`Mijoz: "${buyurtmaniOl(buyurtmaId).mijozXabari}"`);
    const oxirgi = await graphniYurgiz({ buyurtmaId });
    if (oxirgi.javob) console.log(`Mijozga javob: ${oxirgi.javob}`);
}
