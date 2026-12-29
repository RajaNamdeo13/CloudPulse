FROM node:22-alpine
WORKDIR /app
COPY . .
RUN npm ci && npm run build
ENV NODE_ENV=production
USER node
CMD ["node","backend/src/server.ts"]
