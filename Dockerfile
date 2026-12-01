# syntax=docker/dockerfile:1

ARG NODE_VERSION=26.13.1

# Use the same Node release for dependency resolution, development, and builds.
FROM node:${NODE_VERSION}-bookworm-slim AS base
WORKDIR /app
RUN chown node:node /app
USER node

# Cache the locked dependencies without running the app's source-dependent prepare.
FROM base AS deps
COPY --chown=node:node package.json package-lock.json ./
RUN --mount=type=cache,target=/home/node/.npm,uid=1000,gid=1000 \
    npm pkg delete scripts.prepare && npm ci --include=dev --include=optional

# Nuxt loads the source at startup and watches it for updates.
FROM deps AS dev
COPY --chown=node:node . .
EXPOSE 3000
CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0", "--port", "3000"]

FROM deps AS build
COPY --chown=node:node . .
RUN npm run build && npm run check:client-bundle

FROM base AS prod
COPY --chown=node:node --from=build /app/.output/ ./.output/
ENV NODE_ENV=production NITRO_HOST=0.0.0.0 NITRO_PORT=8080
EXPOSE 8080
CMD ["node", ".output/server/index.mjs"]
