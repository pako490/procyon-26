-- AlterTable
ALTER TABLE "Paper" ADD COLUMN     "rubricId" INTEGER;

-- AlterTable
ALTER TABLE "ReviewAssignment" ADD COLUMN     "accessToken" TEXT,
ADD COLUMN     "completedAt" TIMESTAMP(3),
ADD COLUMN     "pinHash" TEXT;

-- CreateTable
CREATE TABLE "Answer" (
    "id" SERIAL NOT NULL,
    "assignmentId" INTEGER NOT NULL,
    "questionId" INTEGER NOT NULL,
    "rating" INTEGER NOT NULL,
    "explanation" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Answer_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Answer_assignmentId_questionId_key" ON "Answer"("assignmentId", "questionId");

-- CreateIndex
CREATE UNIQUE INDEX "ReviewAssignment_accessToken_key" ON "ReviewAssignment"("accessToken");

-- AddForeignKey
ALTER TABLE "Paper" ADD CONSTRAINT "Paper_rubricId_fkey" FOREIGN KEY ("rubricId") REFERENCES "Rubric"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Answer" ADD CONSTRAINT "Answer_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "ReviewAssignment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Answer" ADD CONSTRAINT "Answer_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

