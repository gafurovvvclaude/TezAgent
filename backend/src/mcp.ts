import { McpServer } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import * as z from "zod/v4";

const API = "http://localhost:3000";

// Yordamchi: API'ni chaqiradi va javobni MCP formatiga o'raydi
async function apiGa(yol: string) {
    const r = await fetch(`${API}${yol}`);
    const data = await r.json();
    return {
        content: [{ type: "text" as const, text: JSON.stringify(data) }],
        isError: !r.ok, // 404/409 bo'lsa AI "bu xato" deb biladi
    };
}

function createServer() {
    const server = new McpServer({ name: "tezagent", version: "1.0.0" });

    // Tool 1: parametrsiz
    server.registerTool(
        "kam_qolgan_tovarlar",
        {
            description: "Qoldig'i 10 donadan kam bo'lgan tovarlar: id, nomi, narx (so'm), qoldiq (dona).",
            inputSchema: z.object({}),
        },
        async () => apiGa("/products/low-stock"),
    );

    // Tool 2: parametrli. Claude Code yozgan /products/search endpoint'idan foydalanamiz
    server.registerTool(
        "tovar_qidirish",
        {
            description: "Tovarni nomi bo'yicha qidiradi (qisman moslik). Har bir natija: id, nomi, narx, qoldiq.",
            inputSchema: z.object({
                q: z.string().min(1).describe("Qidiriladigan so'z, masalan 'olma'"),
            }),
        },
        async ({ q }) => apiGa(`/products/search?q=${encodeURIComponent(q)}`),
    );

    // Tool 3: buyurtma_olish. BUNI O'ZING YOZ 👇
    server.registerTool(
        "buyurtma_olish", {
        description: "Bitta buyurtmani id bo'yicha ko'rsatadi: mijoz ismi, tovarlar (nomi, soni, narx), jami summa (so'm) va holati. Topilmasa error qaytaradi.",
        inputSchema: z.object({
            id: z.number().int().describe("Buyurtmaning id raqami")
        })
    },
        async ({ id }) => apiGa(`/orders/${id}`)
    )
    return server;
}

void serveStdio(createServer);
console.error("TezAgent MCP server ishga tushdi"); // console.log EMAS!