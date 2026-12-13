# --- build ---
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY nest-cli.json tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npm run build

# --- runtime ---
FROM node:24-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
COPY scripts ./scripts
# Yuklangan fayllar uchun papka (docker-compose'da doimiy hajm ulanadi); node foydalanuvchisi yoza olishi kerak.
RUN mkdir -p /data/uploads && chown -R node:node /data/uploads
ENV UPLOAD_DIR=/data/uploads
USER node
EXPOSE 4000
HEALTHCHECK --interval=15s --timeout=5s --start-period=30s --retries=5 \
  CMD wget -qO- "http://127.0.0.1:${PORT:-4000}/${API_PREFIX:-api}/health" || exit 1
# Avval yangi migratsiyalarni qo'llaydi, keyin serverni ishga tushiradi.
CMD ["sh", "-c", "npm run migration:run:prod && node dist/main"]
