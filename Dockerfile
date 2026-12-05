# syntax=docker/dockerfile:1

# ---------- build stage ----------
FROM node:22-bookworm-slim AS build
WORKDIR /app

# Copy only package files first, so "npm ci" is cached when only code changes.
COPY package.json package-lock.json ./
COPY verify-lib/package.json verify-lib/
COPY auth-service/package.json auth-service/
COPY demo-events/package.json demo-events/
COPY demo-admin/package.json demo-admin/
COPY web/package.json web/
RUN npm ci --workspaces --include-workspace-root

COPY tsconfig.base.json ./
COPY verify-lib verify-lib
COPY auth-service auth-service
COPY demo-events demo-events
COPY demo-admin demo-admin

RUN npm run build -w verify-lib -w auth-service -w demo-events -w demo-admin
RUN npm prune --omit=dev --workspaces --include-workspace-root

# ---------- runtime stage ----------
FROM node:22-bookworm-slim
ARG SERVICE
ENV NODE_ENV=production
WORKDIR /app

COPY --from=build /app ./

# Never run as root.
USER node
WORKDIR /app/${SERVICE}
CMD ["node", "dist/server.js"]
