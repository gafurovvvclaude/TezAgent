-- =====================================================================
-- TezAgent: kategoriyalar, mijozlar, buyurtmalar sxemasi
-- Neon SQL Editor'da butun faylni bir marta ishga tushiring.
-- Qayta ishga tushirsa ham xavfsiz (IF NOT EXISTS), mavjud ma'lumot o'chmaydi.
-- Shart: "tovarlar" jadvali (id, nomi, narx, qoldiq) allaqachon mavjud.
-- =====================================================================

BEGIN;  -- hammasi bitta transaction: biror qadam xato bersa, hech narsa o'zgarmaydi

-- Kategoriyalar: tovarlarni guruhlash uchun (Ichimliklar, Mevalar, ...)
CREATE TABLE IF NOT EXISTS kategoriyalar (
  id   SERIAL PRIMARY KEY,
  nomi TEXT NOT NULL UNIQUE          -- bir xil nomli ikkita kategoriya bo'lmaydi
);

-- Tovarlarga kategoriya bog'lanishi.
-- NULL bo'lishi mumkin (kategoriyasiz tovar). ON DELETE yozilmagan = NO ACTION:
-- tovari bor kategoriyani o'chirishga baza yo'l qo'ymaydi (API 409 qaytaradi).
ALTER TABLE tovarlar
  ADD COLUMN IF NOT EXISTS kategoriya_id INTEGER REFERENCES kategoriyalar(id);

-- Mijozlar: Telegram bot orqali keladigan xaridorlar
CREATE TABLE IF NOT EXISTS mijozlar (
  id          SERIAL PRIMARY KEY,
  telegram_id BIGINT UNIQUE NOT NULL,     -- Telegram user id (INTEGER'ga sig'maydi, shuning uchun BIGINT)
  ism         TEXT NOT NULL,
  telefon     TEXT,                       -- ixtiyoriy
  rol         TEXT NOT NULL DEFAULT 'mijoz'
              CHECK (rol IN ('mijoz', 'menejer')),  -- RBAC: API orqali o'zgartirilmaydi, faqat bazada
  yaratilgan  TIMESTAMPTZ DEFAULT now()
);

-- Buyurtmalar: kim buyurtma berdi va hozir qaysi bosqichda
CREATE TABLE IF NOT EXISTS buyurtmalar (
  id         SERIAL PRIMARY KEY,
  mijoz_id   INTEGER NOT NULL REFERENCES mijozlar(id) ON DELETE RESTRICT,  -- buyurtmasi bor mijoz o'chirilmaydi
  holat      TEXT NOT NULL DEFAULT 'yangi'
             CHECK (holat IN ('yangi', 'tasdiqlangan', 'yetkazildi', 'bekor')),  -- faqat shu 4 holat
  yaratilgan TIMESTAMPTZ DEFAULT now()
);

-- Buyurtma qatorlari: buyurtmadagi har bir tovar va uning soni
CREATE TABLE IF NOT EXISTS buyurtma_qatorlari (
  id          SERIAL PRIMARY KEY,
  buyurtma_id INTEGER NOT NULL REFERENCES buyurtmalar(id) ON DELETE CASCADE,  -- buyurtma o'chsa, qatorlari ham o'chadi
  tovar_id    INTEGER NOT NULL REFERENCES tovarlar(id),                       -- sotilgan tovarni o'chirib bo'lmaydi
  soni        INTEGER NOT NULL CHECK (soni > 0),
  narx        INTEGER NOT NULL CHECK (narx >= 0)  -- sotilgan paytdagi narx (snapshot): keyin tovar narxi o'zgarsa ham buyurtma summasi o'zgarmaydi
);

CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS dokon_qoidalari (
  id SERIAL PRIMARY KEY,
  matn TEXT NOT NULL,
  embedding VECTOR(768)
);
-- Indekslar: tez-tez ishlatiladigan filtr va JOIN'lar uchun
CREATE INDEX IF NOT EXISTS tovarlar_kategoriya_id_idx           ON tovarlar (kategoriya_id);
CREATE INDEX IF NOT EXISTS buyurtmalar_mijoz_id_idx              ON buyurtmalar (mijoz_id);
CREATE INDEX IF NOT EXISTS buyurtmalar_holat_idx                 ON buyurtmalar (holat);
CREATE INDEX IF NOT EXISTS buyurtma_qatorlari_buyurtma_id_idx    ON buyurtma_qatorlari (buyurtma_id);
CREATE INDEX IF NOT EXISTS buyurtma_qatorlari_tovar_id_idx       ON buyurtma_qatorlari (tovar_id);
CREATE TABLE IF NOT EXISTS mijoz_xotira (
  id         SERIAL PRIMARY KEY,
  mijoz_id   INTEGER NOT NULL REFERENCES mijozlar(id) ON DELETE CASCADE,
  fakt       TEXT NOT NULL,
  yaratilgan TIMESTAMPTZ DEFAULT now()
);
COMMIT;
