FROM node:22-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
# sharp ставит бинарник под linux-x64 glibc: slim подходит, alpine — нет
RUN npm ci --omit=dev

FROM node:22-slim
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=8787 \
    DATA_DIR=/data
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY package.json ./
COPY src ./src
RUN mkdir -p /data && chown -R node:node /data /app
USER node
EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD node -e "fetch('http://127.0.0.1:8787/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
# Node 22.18+ запускает TypeScript сам: сборки нет, шаг сборки не нужен
CMD ["node", "src/main.ts"]
