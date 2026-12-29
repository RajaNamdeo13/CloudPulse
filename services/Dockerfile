FROM node:22-alpine
WORKDIR /app
COPY demo-service.js ./demo-service.js
USER node
EXPOSE 4101
HEALTHCHECK --interval=5s --timeout=3s --retries=10 CMD wget -qO- http://localhost:4101/health || exit 1
CMD ["node", "demo-service.js"]
