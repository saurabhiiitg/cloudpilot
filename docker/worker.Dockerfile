FROM hashicorp/terraform:1.9 AS terraform
FROM node:22-alpine
RUN apk add --no-cache git docker-cli
COPY --from=terraform /bin/terraform /usr/local/bin/terraform
WORKDIR /app
COPY infrastructure ./infrastructure
WORKDIR /app/worker
COPY worker/package*.json ./
RUN npm ci || npm install
COPY backend/prisma ./prisma
RUN npx prisma generate --schema=./prisma/schema.prisma
COPY worker/tsconfig.json ./
COPY worker/src ./src
RUN npm run build
CMD ["npm", "start"]
