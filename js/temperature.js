import "dotenv/config";
import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

async function sora(savol, temp) {
  const response = await ai.models.generateContent({
    model: "gemini-3.5-flash-lite",
    contents: savol,
    config: { temperature: temp },
  });
  console.log(`[t=${temp}] ${response.text}\n`);
}

for (const t of [0, 1.5]) {
  for (let i = 0; i < 3; i++) {
    await sora("Do'kon uchun 1 gaplik reklama yoz", t);
  }
}