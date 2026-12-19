# Production image for a single server / VPS.
FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production PORT=3000 PGLITE_DIR=/app/.data/pglite
COPY --from=build /app ./
# Embedded database lives here — mount a volume to keep it.
VOLUME ["/app/.data"]
EXPOSE 3000
CMD ["npx", "next", "start", "-p", "3000"]
