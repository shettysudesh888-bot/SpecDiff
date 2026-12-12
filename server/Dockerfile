# Multi-stage production build for SpecDiff API (Express 5 + Engine 1.5.0)
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
COPY --from=deps /app/node_modules ./node_modules
COPY package.json ./
COPY src ./src
COPY bin ./bin
COPY samples ./samples
USER node
EXPOSE 5000
CMD ["node", "src/server.js"]
