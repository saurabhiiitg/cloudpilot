import fs from 'fs';
import path from 'path';

export function detectLocalFramework(repoDir: string): string {
  if (fs.existsSync(path.join(repoDir, 'Dockerfile'))) {
    return 'DOCKERFILE';
  }
  const pkgPath = path.join(repoDir, 'package.json');
  if (fs.existsSync(pkgPath)) {
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
      const deps = { ...pkg.dependencies, ...pkg.devDependencies };
      if (deps['next']) return 'NEXTJS';
      if (deps['react'] || deps['vite']) return 'REACT';
      return 'NODEJS';
    } catch {
      return 'NODEJS';
    }
  }
  if (fs.existsSync(path.join(repoDir, 'requirements.txt')) || fs.existsSync(path.join(repoDir, 'app.py'))) {
    return 'PYTHON';
  }
  if (fs.existsSync(path.join(repoDir, 'index.html'))) {
    return 'STATIC';
  }
  return 'NODEJS';
}

export function generateDockerfileForFramework(
  framework: string,
  port: number,
  buildCommand?: string | null,
  startCommand?: string | null
): string {
  switch (framework) {
    case 'NEXTJS':
      return `FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci || npm install
COPY . .
RUN ${buildCommand || 'npm run build'}
EXPOSE ${port}
ENV PORT=${port}
CMD ["sh", "-c", "${startCommand || 'npm start'}"]
`;
    case 'REACT':
      return `FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci || npm install
COPY . .
RUN ${buildCommand || 'npm run build'}

FROM nginx:alpine
COPY --from=builder /app/dist /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
`;
    case 'PYTHON':
      return `FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt* ./
RUN if [ -f requirements.txt ]; then pip install --no-cache-dir -r requirements.txt; fi
COPY . .
EXPOSE ${port}
ENV PORT=${port}
CMD ["sh", "-c", "${startCommand || 'python app.py'}"]
`;
    case 'STATIC':
      return `FROM nginx:alpine
COPY . /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
`;
    case 'NODEJS':
    default:
      return `FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev || npm install --omit=dev
COPY . .
${buildCommand ? `RUN ${buildCommand}` : ''}
EXPOSE ${port}
ENV PORT=${port}
CMD ["sh", "-c", "${startCommand || 'npm start'}"]
`;
  }
}
