FROM node:22-slim

WORKDIR /app

ENV NODE_ENV=production

# Install only the dependencies required by the Voice Relay so Render builds
# stay lightweight and fast within the free-tier 512 MB memory limit.
COPY deploy/relay/package.json deploy/relay/package-lock.json ./
RUN npm ci --omit=dev --no-fund --no-audit

COPY server ./server
COPY src/lib ./src/lib

EXPOSE 8767

CMD ["./node_modules/.bin/tsx", "server/start-interview-voice.ts"]
