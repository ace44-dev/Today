# --- build ---
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Ixtiyoriy: subdomen manzillari (masalan VITE_ADMIN_URL=https://admin.example.uz)
ARG VITE_API_URL=/api
ARG VITE_ADMIN_URL
ARG VITE_QABUL_URL
ARG VITE_TEACHER_URL
ARG VITE_PUBLISHER_URL
ARG VITE_AUTH_COOKIE_DOMAIN
ENV VITE_API_URL=$VITE_API_URL \
    VITE_ADMIN_URL=$VITE_ADMIN_URL \
    VITE_QABUL_URL=$VITE_QABUL_URL \
    VITE_TEACHER_URL=$VITE_TEACHER_URL \
    VITE_PUBLISHER_URL=$VITE_PUBLISHER_URL \
    VITE_AUTH_COOKIE_DOMAIN=$VITE_AUTH_COOKIE_DOMAIN
RUN npm run build

# --- runtime ---
FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY security-headers.conf /etc/nginx/security-headers.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=15s --timeout=3s CMD wget -qO- http://127.0.0.1/healthz || exit 1
