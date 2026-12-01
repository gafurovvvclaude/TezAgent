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

## Papkalar
- `tasks/p1.py` — Python P1 mashqlari