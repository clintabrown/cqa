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
# The official entrypoint substitutes ${QUOTE_API_KEY} and leaves nginx variables alone.
FROM nginx:alpine AS runtime
ENV NGINX_ENVSUBST_FILTER=^QUOTE_API_KEY$
COPY apps/web/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY apps/web/docker-entrypoint.sh /docker-entrypoint-auth.sh
RUN chmod +x /docker-entrypoint-auth.sh
COPY --from=build /app/apps/web/dist /usr/share/nginx/html
EXPOSE 80
ENTRYPOINT ["/docker-entrypoint-auth.sh"]
CMD ["nginx", "-g", "daemon off;"]
