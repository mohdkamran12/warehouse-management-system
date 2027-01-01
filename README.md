<div align="center">

# 📦 Warehouse

### A 3-tier e-commerce app, deployed on AWS with a CI/CD pipeline

![Next.js](https://img.shields.io/badge/Next.js_14-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express.js-404D59?style=for-the-badge&logo=express&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL_15-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-2496ED?style=for-the-badge&logo=docker&logoColor=white)
![GitHub Actions](https://img.shields.io/badge/GitHub_Actions-2088FF?style=for-the-badge&logo=githubactions&logoColor=white)
![AWS](https://img.shields.io/badge/AWS_ECS_Fargate-232F3E?style=for-the-badge)

**[🌐 Live Demo](https://d6saq54076otq.cloudfront.net)**

</div>

---

## 🏗️ Architecture

```mermaid
flowchart LR
    U([👤 User]) --> CF[CloudFront]
    CF --> ALB[Application Load Balancer]
    ALB -->|"everything else"| WEB["Next.js<br/>ECS :3000"]
    ALB -->|"/api/*"| API["Express API<br/>ECS :3001"]
    API --> DB[(RDS PostgreSQL)]
    SM[Secrets Manager] -.-> API
    SM -.-> WEB
```

## 🔄 CI/CD Pipeline

```mermaid
flowchart LR
    A[Push to main] --> B[GitHub Actions] --> C[Build Docker images] --> D[Push to ECR] --> E[Deploy to ECS] --> F[✅ Services stable]
```

## ✨ Features

- 🔐 JWT login
- 📦 Add, edit and delete products
- 🔍 Search and filter by category and price
- 📱 Responsive design

> 💳 Payments (Stripe) are disabled in this demo.

## 🧰 AWS Services

| Service | Purpose |
|---|---|
| **ECR** | Stores the web and API images |
| **ECS Fargate** | Runs the containers without servers to manage |
| **RDS** | PostgreSQL database, no public access |
| **ALB** | Routes `/api/*` to the API, everything else to the web app |
| **CloudFront** | HTTPS and caching of static files |
| **Secrets Manager** | Database URL and JWT secret |
| **CloudWatch** | Container logs |
| **IAM** | Permissions for ECS and GitHub Actions |

## 🚀 Deployment Steps

Region: `ap-southeast-2` (Sydney)

1. **ECR:** create `warehouse-api` and `warehouse-web`.
2. **Security groups:** internet → ALB (80) → app (3000, 3001) → database (5432).
3. **RDS:** create PostgreSQL 15 with a `warehouse` database.
4. **Secrets and IAM:** store the secrets and let `ecsTaskExecutionRole` read them.
5. **Load balancer:** two target groups (health checks `/` and `/api/products`) and an `/api/*` rule.
6. **CloudFront:** point to the ALB; cache only `/_next/static/*`.
7. **GitHub Actions:** add `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY` as repository secrets.
8. **ECS:** create the cluster, task definitions and two services.
9. **Database:** run one-off tasks with `npx prisma migrate deploy`, then `npm run create-user` with `USER_EMAIL`, `USER_PASSWORD` and `USER_NAME`.

📄 Pipeline file: [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml)

## 🛠️ Challenges Solved

| Problem | Solution |
|---|---|
| The Dockerfile was for development only | Added `Dockerfile.web` and `Dockerfile.server` |
| Stripe version caused a type error | Pinned `stripe` to `20.0.0` |
| Type errors blocked the Next.js build | Skipped build-time type checks (to be fixed later) |

## 📸 Screenshots

### 🏠 Homepage
![Warehouse Homepage](./home-page.png)

_Add your screenshots here: website, GitHub Actions run, ECS services, target groups and CloudFront._

<!-- Example: ![Website](screenshots/website.png) -->

## 🔮 Future Improvements

- Fix the TypeScript errors and re-enable type checks
- Use GitHub OIDC instead of long-lived AWS keys
- Tag images with the commit ID for easy rollback
- Manage the infrastructure with Terraform

---

<div align="center">

Deployed by **Kamran** as a DevOps course project

⭐ Star this repo if you found it useful

</div>
