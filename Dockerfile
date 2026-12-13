# VibeLife as a container: docker compose up -d (see docs/container.md).
FROM node:22-alpine

ENV NODE_ENV=production \
    PORT=3000 \
    STATE_FILE=/data/state.json \
    OPEN_BROWSER=0 \
    VIBELIFE_CONTAINER=1

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund && npm cache clean --force
COPY server.js ./
COPY public ./public

# Game state and PIN hash live in /data (mount a volume there). Runs as the unprivileged node user.
RUN mkdir -p /data && chown node:node /data
VOLUME /data
USER node

EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s \
  CMD wget -qO- "http://127.0.0.1:${PORT}/healthz" >/dev/null || exit 1

CMD ["node", "server.js"]
