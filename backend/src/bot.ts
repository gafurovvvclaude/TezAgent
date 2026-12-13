import "dotenv/config";
import { Bot } from "grammy";
import { sora } from "./agent.js";

const token = process.env.TELEGRAM_BOT_TOKEN;
if (!token) {
    throw new Error("TELEGRAM_BOT_TOKEN .env faylida topilmadi");
}

const API = "http://localhost:3000";

// 🪪 IDENTITY: Telegram foydalanuvchisini bazadagi mijozga bog'laydi (yo'q bo'lsa yaratadi)
async function mijozIdniTop(telegramId: number, ism: string): Promise<number> {
    const r = await fetch(`${API}/customers/telegram/${telegramId}`);
    if (r.status === 200) {
        const mijoz = await r.json();
        return mijoz.id;
    }
    if (r.status === 404) {
        const yangi = await fetch(`${API}/customers`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ telegram_id: String(telegramId), ism }),
        });
        // 🏁 RACE CONDITION: bir vaqtda 2 ta xabar kelsa, ikkinchisi yaratishga ulgurmay qoladi → 409.
        // Demak mijoz bir lahza oldin yaratilgan: uni qayta o'qib, id sini qaytaramiz.
        if (yangi.status === 409) {
            const qayta = await fetch(`${API}/customers/telegram/${telegramId}`);
            if (qayta.ok) {
                const mijoz = await qayta.json();
                return mijoz.id;
            }
            throw new Error(`409 dan keyin mijoz topilmadi: ${qayta.status} ${await qayta.text()}`);
        }
        if (!yangi.ok) {
            throw new Error(`Mijoz yaratilmadi: ${yangi.status} ${await yangi.text()}`);
        }
        const mijoz = await yangi.json();
        return mijoz.id;
    }
    throw new Error(`Mijozni topishda xato: ${r.status} ${await r.text()}`);
}

const bot = new Bot(token);

bot.on("message:text", async (ctx) => {
    const mijozId = await mijozIdniTop(ctx.from.id, ctx.from.first_name);
    const javob = await sora(mijozId, ctx.message.text);
    await ctx.reply(javob || "Kechirasiz, javob tayyorlay olmadim.");
});

bot.catch((err) => {
    console.error("❌ Bot xatosi:", err.error);
});

bot.start();
console.log("🤖 Bot ishga tushdi");
