# ------------------------------------------------------------------------------
# Stage 1: Install Dependencies
# ------------------------------------------------------------------------------
FROM node:20-bookworm-slim AS deps
ARG NPM_REGISTRY=https://registry.npmjs.org
WORKDIR /app

# Copy package descriptors and lockfiles
COPY package.json package-lock.json* yarn.lock* pnpm-lock.yaml* ./

# Install dependencies based on preferred package manager
RUN npm config set registry "${NPM_REGISTRY}" && \
  npm config set maxsockets 3 && \
  if [ -f yarn.lock ]; then yarn --frozen-lockfile; \
  elif [ -f package-lock.json ]; then npm ci --no-audit --no-fund --fetch-timeout=30000 --fetch-retries=3; \
  elif [ -f pnpm-lock.yaml ]; then corepack enable pnpm && pnpm i --frozen-lockfile; \
  else npm install --no-audit --no-fund --fetch-timeout=30000 --fetch-retries=3 --loglevel=info; \
  fi


# ------------------------------------------------------------------------------
# Stage 2: Development Runtime (Dedicated for Hot-Reload Overlay)
# ------------------------------------------------------------------------------
FROM node:20-bookworm-slim AS dev
ARG NPM_REGISTRY=https://registry.npmjs.org
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_ENV=development

COPY package.json package-lock.json* yarn.lock* pnpm-lock.yaml* ./
RUN npm config set registry "${NPM_REGISTRY}" && \
  npm config set maxsockets 3 && \
  if [ -f yarn.lock ]; then yarn; \
  elif [ -f package-lock.json ]; then npm ci --no-audit --no-fund --fetch-timeout=30000 --fetch-retries=3; \
  elif [ -f pnpm-lock.yaml ]; then corepack enable pnpm && pnpm install; \
  else npm install --no-audit --no-fund --fetch-timeout=30000 --fetch-retries=3 --loglevel=info; \
  fi

COPY . .
EXPOSE 3000
CMD ["npm", "run", "dev"]


# ------------------------------------------------------------------------------
# Stage 3: Build Application
# ------------------------------------------------------------------------------
FROM node:20-bookworm-slim AS builder
WORKDIR /app

ARG NEXT_PUBLIC_API_BASE_URL
ENV NEXT_PUBLIC_API_BASE_URL=${NEXT_PUBLIC_API_BASE_URL}

COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Ensure public/ directory exists in builder to avoid COPY failure in runner
RUN mkdir -p /app/public

# Disable Next.js telemetry collection during build
ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_ENV=production

# Build standalone Next.js production bundle
RUN \
  if [ -f yarn.lock ]; then yarn build; \
  elif [ -f package-lock.json ]; then npm run build; \
  elif [ -f pnpm-lock.yaml ]; then corepack enable pnpm && pnpm run build; \
  else npm run build; \
  fi


# ------------------------------------------------------------------------------
# Stage 4: Minimal Production Runtime
# ------------------------------------------------------------------------------
FROM node:20-bookworm-slim AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

# Create non-root system group and user (UID/GID 1001)
RUN groupadd --system --gid 1001 nodejs && \
    useradd --system --uid 1001 --gid nodejs --no-create-home --shell /bin/false nextjs

# Copy static assets and standalone server from builder stage
COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

USER nextjs

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD node -e "fetch('http://localhost:3000/').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server.js"]
