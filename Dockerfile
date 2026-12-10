# syntax=docker/dockerfile:1
# One build, two images: `api` (Node) and `web` (static files behind nginx).
#   docker build --target api .
#   docker build --target web .

FROM node:26-alpine AS build
RUN npm install --global pnpm@12.28.0
WORKDIR /repo
# Manifests first, so dependencies are reinstalled only when they change.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/domain/package.json packages/domain/
COPY content/package.json content/
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm --filter @small-bridges/api build && pnpm --filter @small-bridges/web build

FROM node:26-alpine AS api
ENV NODE_ENV=production PORT=8787 CONTENT_DIR=/app/content MIGRATIONS_DIR=/app/drizzle
WORKDIR /app
# The API is bundled into one file; the image carries no node_modules.
COPY --from=build /repo/apps/api/dist/server.cjs ./server.cjs
# Beside it: the migrations it applies at start, and the curriculum it seals lessons from.
COPY --from=build /repo/apps/api/drizzle ./drizzle
COPY --from=build /repo/content/books ./content/books
COPY --from=build /repo/content/objects ./content/objects
USER node
EXPOSE 8787
HEALTHCHECK --interval=10s --timeout=3s --start-period=5s --retries=5 \
  CMD wget -q -O /dev/null http://127.0.0.1:8787/health || exit 1
CMD ["node", "server.cjs"]

FROM nginx:stable-alpine AS web
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY deploy/csp.conf /etc/nginx/snippets/csp.conf
COPY --from=build /repo/apps/web/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=10s --timeout=3s --start-period=5s --retries=5 \
  CMD wget -q -O /dev/null http://127.0.0.1/ || exit 1
