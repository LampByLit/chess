FROM node:22-bookworm-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends stockfish ca-certificates \
  && rm -rf /var/lib/apt/lists/* \
  && ln -sf "$(command -v stockfish)" /usr/local/bin/stockfish

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev

ENV NODE_ENV=production \
    STOCKFISH_PATH=/usr/local/bin/stockfish \
    PORT=8080
EXPOSE 8080
RUN chown -R node:node /app
USER node
CMD ["node", "server/start.mjs"]
