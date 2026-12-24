FROM node:22-alpine
WORKDIR /app/backend
COPY backend/package*.json ./
RUN npm ci || npm install
COPY backend/prisma ./prisma
RUN npx prisma generate
COPY backend/tsconfig.json ./
COPY backend/src ./src
RUN npm run build
EXPOSE 4000
CMD ["sh", "-c", "npx prisma db push && npm start"]
