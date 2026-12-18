# VibeLife as a container: docker compose up -d (see docs/container.md).

# Install the production dependencies and keep only the files the server really uses
# (and their license files), see scripts/prune-deps.mjs.
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund
COPY server.js ./
COPY server ./server
COPY public ./public
COPY gamemodes ./gamemodes
COPY scripts/runtime-files.mjs scripts/prune-deps.mjs /tmp/scripts/
RUN node /tmp/scripts/prune-deps.mjs /app

FROM node:22-alpine
# Local name in the network (http://<name>.local:3000, see docs/container.md). Off by default: it
# only works with host networking. Set it here, at build time (--build-arg MDNS_NAME=vibelife), at
# run time (-e MDNS_NAME=vibelife) or in the game master console.
ARG MDNS_NAME=0
ENV NODE_ENV=production \
    PORT=3000 \
    STATE_FILE=/data/state.json \
    OPEN_BROWSER=0 \
    VIBELIFE_CONTAINER=1 \
    MDNS_NAME=${MDNS_NAME}
WORKDIR /app
COPY --from=build /app/package.json /app/server.js ./
COPY --from=build /app/server ./server
COPY --from=build /app/public ./public
# Game modes: one JSON file each; your own folder can be mounted and set with GAMEMODES_DIR.
COPY --from=build /app/gamemodes ./gamemodes
COPY --from=build /app/node_modules ./node_modules

# Game state and PIN hash live in /data (mount a volume there). Runs as the unprivileged node user.
RUN mkdir -p /data && chown node:node /data
VOLUME /data
USER node

EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s \
  CMD wget -qO- "http://127.0.0.1:${PORT}/healthz" >/dev/null || exit 1

CMD ["node", "server.js"]
