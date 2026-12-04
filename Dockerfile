# syntax=docker/dockerfile:1
# Многоступенчатая сборка: зависимости → сборка сайта → образ для запуска.
# Образ содержит и devDependencies: миграции (drizzle-kit, tsx) запускаются при старте контейнера.

FROM node:22-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM deps AS build
COPY . .
RUN npm run build

FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    DATABASE_URL=file:/data/app.db \
    RECEIPTS_DIR=/data/receipts \
    TRUST_PROXY=1
# sqlite3 — резервная копия, openssl — шифрование копии, awscli — отправка копии в S3-совместимое хранилище,
# curl — healthcheck
RUN apt-get update \
 && apt-get install -y --no-install-recommends sqlite3 openssl awscli curl ca-certificates \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/.next ./.next
COPY --from=build /app/src ./src
COPY --from=build /app/content ./content
COPY --from=build /app/scripts ./scripts
COPY --from=build /app/package.json /app/package-lock.json /app/drizzle.config.ts /app/tsconfig.json /app/next.config.ts ./
COPY docker/entrypoint.sh /app/docker/entrypoint.sh
RUN chmod +x /app/docker/entrypoint.sh /app/scripts/backup.sh /app/scripts/restore.sh /app/scripts/backup-verify.sh \
 && mkdir -p /data && chown -R node:node /data /app
USER node
VOLUME ["/data"]
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD curl -fsS http://127.0.0.1:3000/api/health || exit 1
ENTRYPOINT ["/app/docker/entrypoint.sh"]
CMD ["npx", "next", "start", "-H", "0.0.0.0", "-p", "3000"]
