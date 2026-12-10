# TezAgent

TezCode AI Engineer tayyorgarligi uchun loyiha: Telegram'dagi "AI omborchi".

## 1-kun: AI xaritasi

### AI, ML, DL, LLM
- **AI** — aqlli xatti-harakat qiladigan mashina; eng katta, umumiy tushuncha.
- **ML** — mashina ko'p misol (dataset) ko'rib, qoidani o'zi topadigan usul. Bolaga ko'p marta "bu mushuk, bu kuchuk" deb ko'rsatilsa, yangi mushukni o'zi taniydi. Yoki kimdir "bopti", kimdir "bopdi" deb yozsa ham, ikkalasini tushunib oladi.
- **DL** — ML'ning ko'p qavatli, "katta miyali" turi. Rasm va ovoz kabi qiyin vazifalar uchun ishlatiladi: mushukning boshi, qulog'ini tahlil qilib, uning mushuk ekanini aniqlaydi.
- **LLM** — Gemini, ChatGPT, Claude. Men yozgan matndan keyin eng ehtimoliy davomini taxmin qiladi. U bilmaydi, taxmin qiladi, shuning uchun ba'zan xato qiladi (hallucination).
- **Munosabat:** DL ⊂ ML ⊂ AI. LLM DL yordamida qurilgan.

### Training va inference
- **Training** — AI'ni o'rgatish. Oshpaz shogirdi osh pishirishni o'rganadi: xato qiladi (loss), xatosini tuzatadi, ko'p marta mashq qiladi.
- **Inference** — o'rganib bo'lgan model bilimini ishlatadi: oshpaz restoranda mijozga osh pishirib beradi. Bu paytda u o'rganmaydi.
- Gemini'ga savol yuborsam, bu **inference**. Training'ni Google qilgan.
- AI engineer oshpazni o'rgatmaydi, uning atrofida restoran quradi: tizim, ruxsatlar, tekshiruv.

### Parameter va hyperparameter
- **Parameter** — model o'zi o'rganadigan narsa: oshpazning "hissi" (qancha tuz, qancha olov).
- **Hyperparameter** — oldindan qo'yilgan tartib: ustoz "1 yil o'qiysan, kuniga 3 marta pishirasan" deydi.

### AI tizimi qanday ishlaydi
Choyxonadagi buyurtma misolida:
1. **Input** — mijoz buyurtma aytadi.
2. **Preprocessing** — ofitsiant buyurtmani tushunarli qilib yozib oladi.
3. **Tokenization** — buyurtma oshxona tiliga (sonlarga) o'giriladi.
4. **Inference** — oshpaz pishiradi.
5. **Decoding** — sonlar yana so'zga aylanadi.
6. **Post-processing** — ofitsiant tekshiradi: buyurtma to'g'rimi?
7. **Output** — mijoz javobni oladi.

### AIOS nima
AIOS tizimni boshqaradi: kim qaysi ishni qilishini belgilaydi va ruxsatlarni nazorat qiladi. Kassir kassada, oshpaz oshxonada ishlaydi; xavfli ishga esa tasdiq kerak.

## O'rganish jurnali

### 2-kun: Python funksiyalari va tokenlar
- Funksiyalar, return, list comprehension; `kam_qolganlar(ombor, chegara)` — birinchi tool.
- `tiktoken` bilan o'lchov: bir xil gap EN 11 / RU 10 / UZ 18 token.
- Topilma: tokenizer o'zbekcha "o'" harfini ikkiga bo'ladi → preprocessing'da normalizatsiya kerak.

### 3-kun: LLM API va structured output (JavaScript, Gemini)
- `js/salom.js` — birinchi so'rov va token hisobi (usageMetadata).
- `js/omborchi.js` — systemInstruction bilan "AI omborchi"; prompt injection'ga sinov.
- `js/temperature.js` — temperature tajribasi.
- `js/structured.js` — mijoz xabaridan JSON (intent, tovar, razmer, ism, telefon) + Zod validatsiya.

### 4-kun: Embedding va retrieval
- `js/embedding.js` — matn → 3072 o'lchamli vektor, cosine similarity bilan solishtirish.
- Chunking + overlap, vector DB, top-k retrieval; ballning absolyut qiymati emas, tartib va farq muhim.

### 5-kun: RAG va Express + TypeScript backend
- `js/rag.js` — Retrieval → Augmented → Generation: `RETRIEVAL_QUERY`/`RETRIEVAL_DOCUMENT` embedding, `generateContentStream`, kontekstda javob bo'lmasa "ma'lumotim yo'q".
- `backend/src/server.ts` — `GET /health`, `/products`, `/products/low-stock`, `/products/:id`; `POST /products` + Zod (201).
- Aniq route'lar `:param` dan oldin; ma'lumot hozircha in-memory (persistence keyingi bosqich).

### 6-kun: CRUD, Swagger, PostgreSQL va Tool Calling
- `backend/src/server.ts` — `PUT` (`findIndex`) va `DELETE` (`splice`), status kodlar 200/201/204/400/404; Swagger `zod-to-openapi` orqali (`registry.registerPath`, `type Tovar = z.infer`).
- PostgreSQL (Neon): `SERIAL PRIMARY KEY`, `NOT NULL`, `CHECK`; `pg` Pool, `$1` parametrlar (SQL injection himoyasi), `RETURNING *`, `rowCount`.
- `backend/src/agent.ts` — Gemini tool calling: `functionDeclarations` + `toolniBajar`; tool'lar `hamma_tovarlar`, `kam_qolgan_tovarlar`, `tovar_olish(id)`.

### 7-kun: Agent Loop, DB dizayn va Transaction
- `backend/src/agent.ts` — agent loop: `MAX_QADAM` chegarasi, `functionCalls` har qadamda parallel bajariladi, bo'sh bo'lsa to'xtaydi (zanjir: `tovar_olish` → `tovar_yangilash`); yangi tool `buyurtma_olish`.
- `backend/db/schema.sql` — `mijozlar` (`telegram_id BIGINT UNIQUE`), `buyurtmalar` (`holat CHECK`), `buyurtma_qatorlari` (narx snapshot), `kategoriyalar`; foreign key'lar `CASCADE`/`RESTRICT` bilan.
- `backend/src/routes/` — 27 ta endpoint; buyurtma `BEGIN`/`COMMIT`/`ROLLBACK` transaction ichida, `SELECT ... FOR UPDATE` (race condition), `finally client.release()`.

### 9-kun: MCP server va Tool Engineering
- `backend/src/mcp.ts` — stdio MCP server (`@modelcontextprotocol/server` v2): `McpServer`, `registerTool` + Zod `inputSchema`, `serveStdio`; JSON-RPC oqimi `initialize` → `tools/list` → `tools/call`, log faqat `console.error` (stdout protokolga band).
- 7 ta tool REST API ustida: `kam_qolgan_tovarlar`, `tovar_qidirish`, `buyurtma_olish`, `statistika`, `mijozni_topish`, `buyurtmalar_royxati`, `mijoz_olish`; MCP Inspector bilan sinov, `claude mcp add tezagent -- cmd /c npx tsx src/mcp.ts`.
- Tool zanjiri tuzatildi: buyurtmadagi `mijoz_id` ni `telegram_id` bo'yicha qidirib bo'lmasdi → `mijoz_olish` (ichki ID) qo'shildi; tavsiflarda nima qiladi / nima qaytaradi / qachon xato / qachon ishlatiladi.

### 10-kun: State va Memory
- `backend/src/agent.ts` — LLM stateless, shuning uchun tarix har so'rovda yuboriladi: har mijozga `Map<number, any[]>`; token o'sishi (514 → 871) loglandi → sliding window / summary / memory kerak.
- `backend/db/schema.sql` — `mijoz_xotira` (`mijoz_id` FK → `mijozlar` `ON DELETE CASCADE`); `backend/src/routes/memory.ts` — `GET`/`POST /customers/:id/memory`.
- `eslab_qol` tool'i + `xotiraniOl()` faktlarni system prompt'ga qo'shadi; `mijozId` AI'dan emas, sessiyadan olinadi. Sinov: `Map` bo'sh bo'lsa ham agent mijoz faktlarini esladi.

## Papkalar
- `tasks/` — Python mashqlari:
  - `p1.py` — Python P1 mashqlari
  - `takror.py` — 1-kun takrori va funksiyalar mashqlari
  - `tokens.py` — `tiktoken` bilan token o'lchovi
- `js/` — Gemini API va structured output (Node.js): `salom.js`, `omborchi.js`, `temperature.js`, `structured.js`