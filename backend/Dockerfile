# Asos sifatida Node 26 (loyihadagi @types/node ^26 ga mos) ning yengil Alpine versiyasi
FROM node:26-alpine

# Konteyner ichidagi ishchi papka
WORKDIR /app

# Avval faqat paket fayllarini nusxalaymiz (kod o'zgarsa ham kesh saqlanib qoladi)
COPY package.json package-lock.json ./

# Lock fayl bo'yicha aniq versiyalarni o'rnatamiz (tsc uchun dev paketlar ham kerak)
RUN npm ci

# Qolgan manba kodni nusxalaymiz (.dockerignore'dagilar kirmaydi)
COPY . .

# TypeScript'ni JavaScript'ga build qilamiz (natija dist/ papkasiga tushadi)
RUN npm run build

# Build tugagach, keraksiz dev paketlarni o'chirib, image hajmini kamaytirami   z
RUN npm prune --omit=dev

# Production rejimida ishlaymiz
ENV NODE_ENV=production

# Server 3000-portni tinglaydi
EXPOSE 3000

# Serverni oddiy node bilan ishga tushiramiz
CMD ["node", "dist/server.js"]
