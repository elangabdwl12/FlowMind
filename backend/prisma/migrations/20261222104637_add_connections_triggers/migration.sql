-- CreateEnum
CREATE TYPE "ConnectionType" AS ENUM ('DISCORD', 'HTTP');

-- AlterTable
ALTER TABLE "Run" ADD COLUMN     "source" "TriggerType" NOT NULL DEFAULT 'MANUAL';

-- AlterTable
ALTER TABLE "Workflow" ADD COLUMN     "nextRunAt" TIMESTAMP(3),
ADD COLUMN     "publishedGraph" JSONB,
ADD COLUMN     "publishedRevision" INTEGER,
ADD COLUMN     "timeZone" TEXT,
ADD COLUMN     "webhookVersion" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "Connection" (
    "id" TEXT NOT NULL,
    "workspaceId" TEXT NOT NULL,
    "type" "ConnectionType" NOT NULL,
    "name" TEXT NOT NULL,
    "secret" TEXT NOT NULL,
    "hint" TEXT NOT NULL,
    "origin" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Connection_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Connection_workspaceId_name_key" ON "Connection"("workspaceId", "name");

-- CreateIndex
CREATE INDEX "Workflow_status_nextRunAt_idx" ON "Workflow"("status", "nextRunAt");

-- AddForeignKey
ALTER TABLE "Connection" ADD CONSTRAINT "Connection_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Connection" ADD CONSTRAINT "Connection_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
