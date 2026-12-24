# --- build ---
FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY nest-cli.json tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npm run build

# --- runtime ---
# Debian (glibc): onnxruntime-node (yuz tanish) Alpine (musl) da ishlamaydi.
FROM node:24-slim
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
COPY scripts ./scripts
# Yuklangan fayllar uchun papka (docker-compose'da doimiy hajm ulanadi); node foydalanuvchisi yoza olishi kerak.
RUN mkdir -p /data/uploads /data/recordings && chown -R node:node /data/uploads /data/recordings
ENV UPLOAD_DIR=/data/uploads
# O'quvchilarning Speaking ovoz yozuvlari (ochiq /uploads dan alohida, faqat imtihonchi API orqali tinglaydi).
ENV RECORDINGS_DIR=/data/recordings
USER node
EXPOSE 4000
HEALTHCHECK --interval=15s --timeout=5s --start-period=30s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||4000)+'/'+(process.env.API_PREFIX||'api')+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
# Avval yangi migratsiyalarni qo'llaydi, keyin serverni ishga tushiradi.
CMD ["sh", "-c", "npm run migration:run:prod && node dist/main"]
