# syntax=docker/dockerfile:1

# Stage 1: install all workspace dependencies.
# The layer is reused while the manifests stay unchanged. This makes builds fast.
FROM node:24-alpine AS deps
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
WORKDIR /app
RUN corepack enable
COPY package.json .yarnrc.yml yarn.lock ./
COPY apps/quote-api/package.json apps/quote-api/package.json
COPY apps/vendor-api/package.json apps/vendor-api/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/shared/package.json packages/shared/package.json
RUN yarn install --immutable

# Stage 2: build the shared contract, then this service.
FROM deps AS build
COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/vendor-api apps/vendor-api
RUN yarn workspace @cqa/shared build && yarn workspace @cqa/vendor-api build

# Stage 3: run with the compiled output only.
FROM node:24-alpine AS runtime
ENV NODE_ENV=production
# Compose does not publish this port. The quote API reaches this process on the Compose network.
ENV VENDOR_API_HOST=0.0.0.0
WORKDIR /app/apps/vendor-api
COPY --from=deps /app/node_modules /app/node_modules
COPY --from=build /app/packages/shared/package.json /app/packages/shared/package.json
COPY --from=build /app/packages/shared/dist /app/packages/shared/dist
COPY --from=build /app/apps/vendor-api/package.json ./package.json
COPY --from=build /app/apps/vendor-api/dist ./dist
EXPOSE 3002
CMD ["node", "dist/main.js"]
