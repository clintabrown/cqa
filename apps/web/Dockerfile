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

# Stage 2: build the shared contract, then the web bundle.
FROM deps AS build
COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/web apps/web
RUN yarn workspace @cqa/shared build && yarn workspace @cqa/web build

# Stage 3: serve the static bundle. Proxy the API calls to the quote API.
FROM nginx:alpine AS runtime
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/web/dist /usr/share/nginx/html
EXPOSE 80
