-- CreateTable
CREATE TABLE "checkout_attempts" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER,
    "ipAddress" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "checkout_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "checkout_attempts_userId_createdAt_idx" ON "checkout_attempts"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "checkout_attempts_ipAddress_createdAt_idx" ON "checkout_attempts"("ipAddress", "createdAt");
