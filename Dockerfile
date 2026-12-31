FROM node:20-slim AS base
WORKDIR /app

# Install OpenSSL libraries, PostgreSQL client, netcat, and iputils-ping for connection testing
RUN apt-get update && apt-get install -y openssl postgresql-client netcat-openbsd iputils-ping && rm -rf /var/lib/apt/lists/*

# Install dependencies
COPY package.json package-lock.json* ./
RUN if [ -f package-lock.json ]; then npm ci; else npm install; fi

# Copy Prisma schema before generating client
COPY prisma ./prisma

RUN npx prisma generate

EXPOSE 3000


