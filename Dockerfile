# syntax=docker/dockerfile:1.7

FROM node:22-bookworm AS build
WORKDIR /src/server
COPY server/package.json server/package-lock.json ./
RUN npm ci
COPY server/ ./
RUN npm run build \
    && npm prune --omit=dev

FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production \
    PORT=8080 \
    DATA_DIR=/data \
    COOKIE_SECURE=false \
    STATIC_DIR=/app/server/public

WORKDIR /app
RUN useradd --create-home --uid 10001 --shell /usr/sbin/nologin appuser \
    && mkdir -p /data \
    && chown appuser:appuser /data

COPY --from=build /src/server/package.json /app/server/package.json
COPY --from=build /src/server/node_modules /app/server/node_modules
COPY --from=build /src/server/dist /app/server/dist
COPY --from=build /src/server/public /app/server/public

RUN chown -R appuser:appuser /app
USER appuser
EXPOSE 8080
VOLUME ["/data"]
WORKDIR /app/server
CMD ["node", "--experimental-sqlite", "dist/index.js"]
