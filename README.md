# CloudPilot — Multi-Cloud Deployment Manager

CloudPilot is a self-hostable multi-cloud deployment platform where developers can connect GitHub repositories, build Docker images automatically, deploy locally via Docker Engine or to AWS ECS Fargate via Terraform, monitor real-time logs over Socket.IO, manage encrypted environment variables, and roll back to previous deployments.

## Architecture

- **Frontend** (`frontend/`): React 18, TypeScript, Vite, Tailwind CSS, TanStack Query, Recharts, Socket.IO Client (Dark mode default + Light mode toggle)
- **Backend** (`backend/`): Node.js, Express, TypeScript, Prisma ORM, PostgreSQL, Redis, BullMQ, Socket.IO, Zod
- **Worker** (`worker/`): Dedicated BullMQ worker with safe `spawn` (`shell: false`) execution for Git, Docker Engine, and Terraform
- **Infrastructure** (`infrastructure/terraform/`): Reusable Terraform modules for AWS (VPC, ALB, IAM, CloudWatch, ECS Fargate) + documented Azure & GCP contracts

## Local Development Setup

### 1. Configure Environment Variables

```bash
cp .env.example .env
```

Update `.env` with your `JWT_SECRET`, `ENCRYPTION_KEY` (64 hex chars), and optional GitHub OAuth credentials (`GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`).

### 2. Start with Docker Compose (Recommended)

```bash
docker compose up --build
```

Services:
- **Frontend**: http://localhost:5173
- **Backend API**: http://localhost:4000
- **PostgreSQL**: `localhost:5432`
- **Redis**: `localhost:6379`

### 3. Manual Local Development (Without Docker Compose)

Ensure PostgreSQL and Redis are running locally, then:

```bash
# Backend
cd backend
npm install
npx prisma db push
npx prisma db seed
npm run dev

# Worker (in a separate terminal)
cd worker
npm install
npm run dev

# Frontend (in a separate terminal)
cd frontend
npm install
npm run dev
```

Default seeded account: `admin@cloudpilot.dev` / `CloudPilot123!`

## AWS ECS Fargate Deployment Notes

- AWS deployments require valid IAM credentials configured in **Cloud Providers**.
- Credentials are verified via AWS STS (`GetCallerIdentity`) and encrypted at rest using AES-256-GCM.
- **Cost Warning**: Provisioning AWS ECS Fargate tasks, Application Load Balancers, and ECR repositories incurs standard AWS charges on your AWS account.
- **Important**: Live AWS, Azure, and GCP deployments require valid cloud account credentials and Terraform/Docker CLI on the worker; Azure Container Apps and Google Cloud Run are currently documented adapter contracts (`Coming Soon`).
