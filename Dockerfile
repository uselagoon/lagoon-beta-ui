# Node builder image
FROM uselagoon/node-22-builder:latest AS builder

WORKDIR /app
COPY package.json yarn.lock ./
RUN yarn install --frozen-lockfile --network-timeout 300000

# Config files change rarely; copy before source so source edits keep them cached
COPY tsconfig.json next.config.mjs postcss.config.mjs next-env.d.ts overrides.json extensions.json plugins.json .env.defaults ./
COPY scripts ./scripts
COPY utils ./utils
COPY public ./public
COPY src ./src
# Run next build directly to skip the uilib:update upgrade step (yarn build)
# which makes an extra network call and bypasses the frozen lockfile
RUN yarn next build

# Production image
FROM uselagoon/node-22:latest

WORKDIR /app

# Ordered from least to most frequently changing to maximise layer cache hits
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json /app/yarn.lock /app/next.config.mjs /app/tsconfig.json /app/postcss.config.mjs /app/overrides.json /app/extensions.json ./
COPY --from=builder /app/scripts ./scripts
COPY --from=builder /app/utils ./utils
COPY --from=builder /app/public ./public
# Standalone output bundles only the necessary server-side dependencies
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/src ./src

COPY auth-entrypoint.sh /lagoon/entrypoints/99-auth-entrypoint.sh

LABEL org.opencontainers.image.title="lagoon-beta-ui" \
      org.opencontainers.image.description="The Lagoon UI - a Next.js interface for managing Lagoon projects and environments" \
      org.opencontainers.image.source="https://github.com/uselagoon/lagoon-beta-ui" \
      org.opencontainers.image.url="https://github.com/uselagoon/lagoon-beta-ui" \
      org.opencontainers.image.licenses="MIT" \
      repository="https://github.com/uselagoon/lagoon-beta-ui"

ENV PORT=3000
EXPOSE 3000
CMD ["node", "server.js"]
