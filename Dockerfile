FROM node:22-bookworm-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates curl \
  && curl -fsSL -o /tmp/stockfish.tar.gz \
    https://github.com/official-stockfish/Stockfish/releases/download/sf_19/stockfish-linux-x86-64-universal.tar.gz \
  && mkdir -p /tmp/stockfish \
  && tar -xzf /tmp/stockfish.tar.gz -C /tmp/stockfish \
  && bin="$(find /tmp/stockfish -type f -size +20M | head -n 1)" \
  && test -n "$bin" \
  && cp "$bin" /usr/local/bin/stockfish \
  && chmod 755 /usr/local/bin/stockfish \
  && rm -rf /tmp/stockfish /tmp/stockfish.tar.gz /var/lib/apt/lists/*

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
