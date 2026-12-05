FROM node:20-slim

WORKDIR /app

ENV NODE_ENV=production

# Install only the dependencies required by the Voice Relay so Render builds
# stay lightweight and fast within the free-tier 512 MB memory limit.
RUN npm init -y >/dev/null 2>&1 \
  && npm install --no-save \
    dotenv@^17.3.1 \
    tsx@^4.21.0 \
    ws@^8.19.0 \
    zod@^4.3.6 \
    bufferutil@^4.1.0 \
    utf-8-validate@^6.0.6

COPY server ./server
COPY src/lib ./src/lib

EXPOSE 8767

CMD ["npx", "tsx", "server/start-interview-voice.ts"]
