// A2A (Agent2Agent) o'quv demosi: TezAgent tomoni (mijoz).
//
// DIQQAT: bu haqiqiy A2A spetsifikatsiyasi EMAS, uning soddalashtirilgan o'quv versiyasi.
//
// Ishga tushirish (backend papkasida), 2 ta terminal kerak:
//   1-terminal: npx tsx src/a2a/yetkazish-agent.ts
//   2-terminal: npx tsx src/a2a/tezagent-mijoz.ts

// Oldindan faqat shu manzilni bilamiz, qolganini Agent Card aytadi
const AGENT_MANZILI = "http://localhost:4000";
const KUTISH_MS = 2000;
const MAX_SOROV = 30;   // agent javob bermay qolsa, abadiy aylanmaslik uchun (~1 daqiqa)

type AgentCard = { name: string; description: string; url: string; skills: { id: string; description: string }[] };
type Task = { id: string; holat: string; izoh: string };

// Bu holatlardan keyin so'rashni to'xtatamiz.
// input-required aslida tugash emas, agent bizdan ma'lumot kutyapti. Lekin bu demoda javob yubormaymiz.
const OXIRGI_HOLATLAR = ["completed", "failed", "input-required"];

// fetch 404/500 da xato tashlamaydi, shuning uchun o'zimiz tekshiramiz
async function sorov<T>(url: string, sozlama?: RequestInit): Promise<T> {
    const r = await fetch(url, sozlama);
    if (!r.ok) throw new Error(`${url} → ${r.status}: ${await r.text()}`);
    return (await r.json()) as T;
}

// ===== 1) TANISHUV: Agent Card'ni o'qiymiz =====
async function kartaniOqi(): Promise<AgentCard> {
    const karta = await sorov<AgentCard>(`${AGENT_MANZILI}/.well-known/agent-card.json`);
    console.log(`📇 ${karta.name}: ${karta.description}`);
    console.log("Skills:");
    for (const s of karta.skills) console.log(`  - ${s.id}: ${s.description}`);
    return karta;
}

// ===== 2) TASK YUBORISH va holatini kuzatish (polling) =====
async function taskYubor(agentUrl: string, xabar: string) {
    console.log(`\n👤 ${xabar}`);
    let task = await sorov<Task>(`${agentUrl}/tasks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ xabar }),
    });
    console.log(`📦 task id: ${task.id}`);
    console.log(`   ${task.holat}: ${task.izoh}`);

    for (let i = 0; i < MAX_SOROV && !OXIRGI_HOLATLAR.includes(task.holat); i++) {
        await new Promise((tayyor) => setTimeout(tayyor, KUTISH_MS));
        task = await sorov<Task>(`${agentUrl}/tasks/${task.id}`);
        console.log(`   ${task.holat}: ${task.izoh}`);
    }

    if (OXIRGI_HOLATLAR.includes(task.holat)) console.log(`🏁 Oxirgi holat: ${task.holat}`);
    else console.log("⏱️ Agent vaqtida tugatmadi, so'rashni to'xtatdik");
}

// ===== 3) SINOV =====
const karta = await kartaniOqi();
await taskYubor(karta.url, "2 ta non, ertaga Chilonzor 5-kvartalga yetkaz");
await taskYubor(karta.url, "2 ta non yetkazib ber");   // manzil yo'q → input-required
