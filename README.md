# CloudPilot — Multi-Cloud Deployment Manager

**CloudPilot** is a self-hostable, full-stack multi-cloud deployment platform (inspired by Vercel, Railway, and Render) that lets developers connect their GitHub repositories, automatically build Docker images, provision cloud infrastructure with Terraform, deploy applications locally or to AWS ECS Fargate, stream live logs in real time, manage encrypted environment variables, and roll back to previous versions.

---

## Live UI Preview

### Overview Dashboard
![CloudPilot Overview Dashboard](frontend/public/screenshots/Home.jpeg)

### Infrastructure Management
![CloudPilot Infrastructure Management](frontend/public/screenshots/infra.jpeg)

### Projects & Repositories
![CloudPilot Projects](frontend/public/screenshots/Projects.jpeg)

### New Deployment Wizard
![CloudPilot New Deployment Wizard](frontend/public/screenshots/new_deployment.jpeg)

---

## What CloudPilot Does

1. **GitHub Integration & Auto-Deploy Webhooks**
   - Connects via **GitHub OAuth** to list your accessible repositories and branches.
   - Automatically detects the application framework (**Next.js**, **React/Vite**, **Node.js**, **Python**, **Static HTML**, or **Dockerfile**).
   - Supports **GitHub Push Webhooks** (verified with HMAC-SHA256 `X-Hub-Signature-256`) to trigger automatic deployments when a configured branch receives new commits.

2. **8-Step Deployment Wizard**
   - Guides you through selecting a project/repository, branch, target environment (`DEVELOPMENT`, `STAGING`, `PRODUCTION`), build/start commands, exposed port, cloud provider, and environment variables.

3. **Real Docker Build & Runtime Engine**
   - Clones the repository securely, uses an existing `Dockerfile` or auto-generates a production `Dockerfile` for the detected framework, builds and tags the Docker image, allocates an available host port, injects decrypted environment variables via a temporary `--env-file`, enforces memory/CPU limits, and runs HTTP health checks.

4. **AWS ECS Fargate Provisioning via Terraform**
   - Validates AWS IAM credentials via **AWS STS (`GetCallerIdentity`)**.
   - Logs into **AWS ECR**, pushes the built Docker image, and runs modular **Terraform** (`networking`, `iam`, `ecs`) to provision a VPC, Application Load Balancer (ALB), CloudWatch Log Group, and ECS Fargate Service—returning the live application URL.

5. **Real-Time Deployment Logs (Socket.IO + Redis Pub/Sub)**
   - Streams build, push, Terraform provisioning, and health check logs to the browser in real time with timestamps, stage tags, and automatic secret/token redaction.

6. **Versioned Rollbacks**
   - Every deployment snapshots a versioned `DeploymentConfiguration` (commit SHA, Docker image tag/digest, port, CPU/memory, and encrypted env snapshot). Rolling back redeploys the exact previous image and configuration.

7. **Encrypted Environment Variables & Credentials**
   - All environment variables, GitHub OAuth tokens, and AWS credentials are encrypted at rest using **AES-256-GCM** and are never exposed in API responses or logs.

8. **Infrastructure Management & Light/Dark UI**
   - View running containers/services, CPU & memory usage, and destroy provisioned infrastructure with explicit confirmation dialogs.
   - Features a clean SaaS dashboard with **Light Mode** (default) and **Black & White Dark Mode**.

---

## How CloudPilot Works (Architecture & Flow)

```mermaid
flowchart LR
  UI["Frontend (React + Vite)"] -->|REST + Socket.IO| API["Backend API (Express + Prisma)"]
  API -->|Persist State & Logs| DB[("PostgreSQL")]
  API -->|Enqueue Jobs| Q[("Redis / BullMQ")]
  Q -->|Consume Jobs| W["Dedicated Worker"]
  W -->|Clone| GH["GitHub"]
  W -->|Build & Run| DK["Docker Engine"]
  W -->|Push Image & Provision| AWS["AWS ECR + Terraform + ECS Fargate"]
  W -->|Publish Live Logs| Q
  Q -->|Stream Events| API
```

### Step-by-Step Deployment Lifecycle

1. **Trigger**: You start a deployment from the **New Deployment Wizard** (or via a GitHub webhook push).
2. **Configuration Snapshot**: The **Backend API** (`backend/`) snapshots your project settings and encrypted environment variables into a versioned `DeploymentConfiguration` record in **PostgreSQL**, creates a `Deployment` with status `QUEUED`, and pushes a job onto the **BullMQ** queue in **Redis**.
3. **Clone & Detect**: The **Worker** (`worker/`) picks up the job, clones the target branch from GitHub using your decrypted OAuth token (without logging credentials), and records the commit SHA.
4. **Build**: If no `Dockerfile` is found, the worker detects the framework and generates an optimized `Dockerfile`, then builds the image (`docker build`) while streaming output to **PostgreSQL** and **Redis Pub/Sub**.
5. **Deploy**:
   - **Local Docker**: Allocates an open port (`10000–19999`), starts the container with resource limits (`--memory`, `--cpus`) and `--env-file`, and verifies health.
   - **AWS ECS**: Authenticates with **ECR**, pushes the tagged image, runs `terraform init` and `terraform apply` using `infrastructure/terraform/aws`, and retrieves the ALB endpoint URL.
6. **Live Updates**: The **Backend** subscribes to Redis Pub/Sub and forwards log lines and status transitions (`CLONING` → `BUILDING` → `DEPLOYING` → `RUNNING`) over **Socket.IO** directly to the Deployment Detail console.

---

## Multi-Cloud Provider Design

CloudPilot uses a unified `CloudProvider` interface (`backend/src/modules/providers/provider.interface.ts`):
- **`LOCAL_DOCKER`**: Fully implemented via the worker's Docker Engine integration.
- **`AWS_ECS`**: Fully implemented via AWS SDK (STS/ECR) + Terraform modules (`VPC`, `ALB`, `IAM`, `ECS Fargate`, `CloudWatch`).
- **`AZURE_CONTAINER_APPS` & `GCP_CLOUD_RUN`**: Documented adapter contracts (`Coming Soon`) ready for future implementation without changing the core deployment engine.

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 18, TypeScript, Vite, Tailwind CSS, TanStack Query, React Router, Recharts, Lucide Icons, Socket.IO Client |
| **Backend** | Node.js, Express.js, TypeScript, Prisma ORM, PostgreSQL, Redis, BullMQ, Socket.IO, Zod, JWT |
| **Worker & Infra** | Dedicated Node.js Worker, Docker CLI/Engine, Git, Terraform, AWS SDK (`STS`, `ECR`, `ECS`, `IAM`, `CloudWatch`) |

---

## Project Structure

```text
cloudpilot/
├── backend/                  # Express API, Prisma schema, Auth, GitHub, Queues, Socket.IO
├── frontend/                 # React + Vite SaaS Dashboard (Light & Black/White Dark theme)
├── worker/                   # BullMQ worker: Git clone, framework detection, Docker & Terraform runner
├── infrastructure/
│   └── terraform/
│       ├── aws/              # Reusable AWS modules (networking, iam, ecs)
│       ├── azure/            # Azure Container Apps contract placeholder
│       └── gcp/              # Google Cloud Run contract placeholder
├── docker/                   # Dockerfiles for backend, worker, and frontend
├── docker-compose.yml        # Full local stack (postgres, redis, backend, worker, frontend)
└── .env.example              # Environment variable template
```

---

## Security Highlights

- **Encryption at Rest**: GitHub tokens, AWS credentials, and environment variables are encrypted with **AES-256-GCM**.
- **No Shell Injection**: All Git, Docker, and Terraform commands run via `spawn(..., { shell: false })` with explicit argument arrays.
- **Automatic Log Redaction**: Known secrets, GitHub tokens (`ghp_...`), and AWS access keys (`AKIA...`) are stripped before logs are saved or streamed.
- **Isolated Worker**: Only the dedicated `worker` service mounts `/var/run/docker.sock`.
- **Webhook Verification**: Incoming GitHub webhooks are verified using HMAC-SHA256 signatures.

---

## Local Development Setup

### 1. Configure Environment Variables

```bash
cp .env.example .env
```

Update `.env` with your `JWT_SECRET`, `ENCRYPTION_KEY` (64 hex chars), and optional GitHub OAuth credentials (`GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, callback URL: `http://localhost:4000/api/github/callback`).

### 2. Start with Docker Compose (Recommended)

```bash
docker compose up --build
```

Services:
- **Frontend**: http://localhost:5173
- **Backend API**: http://localhost:4000
- **PostgreSQL**: `localhost:5432`
- **Redis**: `localhost:6379`

Seed the default admin user (`admin@cloudpilot.dev` / `CloudPilot123!`):

```bash
docker compose exec backend npx prisma db seed
```

### 3. Manual Local Development (Without Docker Compose)

Ensure PostgreSQL and Redis are running locally, then run in 3 separate terminals:

```bash
# Terminal 1 — Backend
cd backend && npm install && npx prisma db push && npx prisma db seed && npm run dev

# Terminal 2 — Worker
cd worker && npm install && npx prisma generate --schema=../backend/prisma/schema.prisma && npm run dev

# Terminal 3 — Frontend
cd frontend && npm install && npm run dev
```

---

## AWS ECS Fargate Deployment Notes

- AWS deployments require valid IAM credentials configured under **Cloud Providers**.
- Credentials are verified via AWS STS (`GetCallerIdentity`) and encrypted at rest using AES-256-GCM.
- **Cost Warning**: Provisioning AWS ECS Fargate tasks, Application Load Balancers, and ECR repositories incurs standard AWS charges on your AWS account.
- **Status Note**: Azure Container Apps and Google Cloud Run are currently documented adapter contracts (`Coming Soon`).
