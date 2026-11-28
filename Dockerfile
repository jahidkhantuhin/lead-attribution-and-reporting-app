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

# Public mode and API settings are baked into the generated static files.
FROM deps AS build
COPY --chown=node:node . .
ARG SHOWCASE_MODE=true
ARG BASE_URL_PRODUCTION=
RUN npm run generate

# Serve only the generated site. A future server build would use a Node runtime here.
FROM ghcr.io/nginx/nginx-unprivileged:1.31.8-alpine AS prod
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/.output/public/ /srv/leadlens/
EXPOSE 8080
