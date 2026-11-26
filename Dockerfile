FROM node:20-bookworm-slim
# Fontes usadas na renderização das artes geradas
RUN apt-get update && apt-get install -y --no-install-recommends fonts-dejavu-core fonts-liberation fontconfig \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY . .
ENV NODE_ENV=production DATA_DIR=/app/data PORT=3000 TZ=America/Sao_Paulo
RUN mkdir -p /app/data/uploads
VOLUME ["/app/data"]
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "src/server.js"]
