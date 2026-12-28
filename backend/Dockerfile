FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production

COPY package*.json ./
COPY gateway/package*.json gateway/
COPY services/auth/package*.json services/auth/
COPY services/chat/package*.json services/chat/
COPY services/billing/package*.json services/billing/
COPY services/agent/package*.json services/agent/
RUN --mount=type=cache,target=/root/.npm npm run build

COPY . .
RUN mkdir -p temp && chown node:node temp
USER node
EXPOSE 10000
CMD ["node", "start.js"]
