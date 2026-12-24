FROM node:22-alpine
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm ci || npm install
COPY frontend ./
EXPOSE 5173
CMD ["npm", "run", "dev"]
