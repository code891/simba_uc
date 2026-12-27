FROM node:24-bookworm-slim AS build

WORKDIR /app
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0

RUN corepack enable && corepack prepare pnpm@10.34.7 --activate

COPY . .

RUN pnpm install --frozen-lockfile
RUN pnpm run build:railway

FROM node:24-bookworm-slim AS runtime

WORKDIR /app
ENV NODE_ENV=production
ENV PORT=8080

COPY --from=build /app/artifacts/api-server/dist ./artifacts/api-server/dist
COPY --from=build /app/artifacts/uc-market/dist/public ./artifacts/uc-market/dist/public
COPY --from=build /app/lib/db/drizzle ./lib/db/drizzle

EXPOSE 8080

CMD ["node", "--enable-source-maps", "artifacts/api-server/dist/index.mjs"]
