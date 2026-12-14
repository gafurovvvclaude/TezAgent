import "dotenv/config";
import { Bot } from "grammy";
import { sora, type Rol } from "./agent.js";

const token = process.env.TELEGRAM_BOT_TOKEN;
if (!token) {
    throw new Error("TELEGRAM_BOT_TOKEN .env faylida topilmadi");
}

const API = "http://localhost:3000";

type Mijoz = { id: number; rol: Rol };

// API'dan kelgan javobni { id, rol } ga aylantiradi.
// Rol noma'lum yoki yo'q bo'lsa — eng kam huquqli "mijoz" deb olamiz (hech qachon menejer emas).
function mijozniAjrat(m: any): Mijoz {
    const rol: Rol = m.rol === "menejer" ? "menejer" : "mijoz";
    return { id: m.id, rol };
}

// 🪪 IDENTITY: Telegram foydalanuvchisini bazadagi mijozga bog'laydi (yo'q bo'lsa yaratadi)
async function mijozIdniTop(telegramId: number, ism: string): Promise<Mijoz> {
    const r = await fetch(`${API}/customers/telegram/${telegramId}`);
    if (r.status === 200) {
        return mijozniAjrat(await r.json());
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
                return mijozniAjrat(await qayta.json());
            }
            throw new Error(`409 dan keyin mijoz topilmadi: ${qayta.status} ${await qayta.text()}`);
        }
        if (!yangi.ok) {
            throw new Error(`Mijoz yaratilmadi: ${yangi.status} ${await yangi.text()}`);
        }
        return mijozniAjrat(await yangi.json());
    }
    throw new Error(`Mijozni topishda xato: ${r.status} ${await r.text()}`);
}

const bot = new Bot(token);

bot.on("message:text", async (ctx) => {
    const { id: mijozId, rol } = await mijozIdniTop(ctx.from.id, ctx.from.first_name);
    const javob = await sora(mijozId, ctx.message.text, rol);
    await ctx.reply(javob || "Kechirasiz, javob tayyorlay olmadim.");
});

bot.catch((err) => {
    console.error("❌ Bot xatosi:", err.error);
});

bot.start();
console.log("🤖 Bot ishga tushdi");
