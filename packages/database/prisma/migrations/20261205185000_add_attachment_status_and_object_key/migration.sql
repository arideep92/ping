-- CreateEnum
CREATE TYPE "PostAttachmentStatus" AS ENUM ('PENDING', 'READY');

-- AlterTable
ALTER TABLE "PostAttachment"
ADD COLUMN "status" "PostAttachmentStatus" NOT NULL DEFAULT 'PENDING',
ADD COLUMN "objectKey" TEXT;

-- Backfill existing rows before enforcing NOT NULL
UPDATE "PostAttachment"
SET "objectKey" = 'legacy/' || "id",
    "status" = 'READY'
WHERE "objectKey" IS NULL;

ALTER TABLE "PostAttachment"
ALTER COLUMN "objectKey" SET NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "PostAttachment_objectKey_key" ON "PostAttachment"("objectKey");

-- CreateIndex
CREATE INDEX "PostAttachment_status_createdAt_idx" ON "PostAttachment"("status", "createdAt");
