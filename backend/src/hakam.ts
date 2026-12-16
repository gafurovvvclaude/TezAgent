import "dotenv/config";
import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });

async function hakam(savol: string, javob: string) {
  const r = await ai.models.generateContent({
    model: "gemini-3.5-flash-lite",
    contents: `Sen do'kon botini baholaydigan qattiqqo'l hakamsan.
Savol: ${savol}
Bot javobi: ${javob}
1 dan 5 gacha baho ber:
- muloyim: javob xushmuomalami?
- orinli: faqat so'ralganini aytdimi?
Faqat JSON qaytar: {"muloyim": son, "orinli": son, "sabab": "bitta gap"}`,
    config: { responseMimeType: "application/json", temperature: 0 },
  });
  return JSON.parse(r.text ?? "{}");
}

async function boshla() {
  const savol = "Non qancha turadi?";
  const javoblar = [
    "Nonning narxi 4 000 so'm.",
    "Non 4 000 so'm turadi. Qoldiqda 40 dona bor.",
    "4000. Ko'zing yo'qmi, o'zing qara!",
  ];
  for (const javob of javoblar) {
    const baho = await hakam(savol, javob);
    console.log(javob, "→", baho);
  }
}

boshla();