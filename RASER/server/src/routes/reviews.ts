import { Router } from "express";
import type { Response } from "express";
import { getReviewerId, requireAuth, requireReviewer } from "../middleware/auth.js";
import { prisma } from "../lib/prisma.js";
import { rubricWithSectionsInclude } from "../lib/rubric.js";

const router = Router();
router.use(requireAuth, requireReviewer);

const MAX_EXPLANATION_LENGTH = 5000;

function parseId(value: unknown): number | null {
    const id = Number(value);
    return Number.isInteger(id) && id > 0 ? id : null;
}

// Loads a review assignment that belongs to the signed-in reviewer
// Responds with 400/404 and returns null when the request can't proceed
// Someone else's assignment is reported as 404 so IDs can't be probed
async function loadOwnedAssignment(req: Parameters<typeof getReviewerId>[0], res: Response) {
    const assignmentId = parseId(req.params.assignmentId);
    if (!assignmentId) {
        res.status(400).json({ error: "Invalid review ID" });
        return null;
    }

    const assignment = await prisma.reviewAssignment.findFirst({
        where: { id: assignmentId, reviewerId: getReviewerId(req) },
        include: {
            paper: {
                select: { id: true, title: true, authors: true, status: true, createdAt: true, rubricId: true },
            },
            reviewer: { select: { email: true } },
        },
    });
    if (!assignment) {
        res.status(404).json({ error: "Review not found" });
        return null;
    }
    return assignment;
}

// Reviews can only be changed while they are open and the paper is still in review
function rejectIfLocked(
    assignment: { complete: boolean; paper: { status: string } },
    res: Response,
) {
    if (assignment.complete) {
        res.status(409).json({ error: "This review is already complete" });
        return true;
    }
    if (assignment.paper.status !== "IN_REVIEW") {
        res.status(409).json({ error: "This paper is no longer in review" });
        return true;
    }
    return false;
}

function rejectIfNoRubric(assignment: { paper: { rubricId: number | null } }, res: Response) {
    if (assignment.paper.rubricId === null) {
        res.status(409).json({ error: "No rubric has been assigned to this paper yet" });
        return true;
    }
    return false;
}

// List the signed-in reviewer's assignments
router.get("/", async (req, res) => {
    try {
        const assignments = await prisma.reviewAssignment.findMany({
            where: { reviewerId: getReviewerId(req) },
            orderBy: { id: "asc" },
            include: {
                paper: { select: { title: true, authors: true, status: true, rubricId: true } },
                _count: { select: { answers: true } },
            },
        });

        // total number of questions per rubric, for the progress column
        const rubricIds = [...new Set(
            assignments.flatMap((a) => (a.paper.rubricId === null ? [] : [a.paper.rubricId])),
        )];
        const questionCounts = await prisma.question.groupBy({
            by: ["assignedSectionId"],
            where: { section: { assignedRubricId: { in: rubricIds } } },
            _count: { _all: true },
        });
        const sections = await prisma.section.findMany({
            where: { assignedRubricId: { in: rubricIds } },
            select: { id: true, assignedRubricId: true },
        });
        const totalByRubric = new Map<number, number>();
        for (const section of sections) {
            const count = questionCounts.find((c) => c.assignedSectionId === section.id)?._count._all ?? 0;
            totalByRubric.set(
                section.assignedRubricId,
                (totalByRubric.get(section.assignedRubricId) ?? 0) + count,
            );
        }

        res.status(200).json(assignments.map((assignment) => ({
            id: assignment.id,
            paperTitle: assignment.paper.title,
            paperStatus: assignment.paper.status,
            deadline: assignment.deadline,
            complete: assignment.complete,
            completedAt: assignment.completedAt,
            answered: assignment._count.answers,
            total: assignment.paper.rubricId === null
                ? 0
                : totalByRubric.get(assignment.paper.rubricId) ?? 0,
        })));
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Failed to get reviews" });
    }
});

// Review dashboard: paper details plus per-section progress
router.get("/:assignmentId", async (req, res) => {
    try {
        const assignment = await loadOwnedAssignment(req, res);
        if (!assignment || rejectIfNoRubric(assignment, res)) return;

        const sections = await prisma.section.findMany({
            where: { assignedRubricId: assignment.paper.rubricId! },
            orderBy: { id: "asc" },
            include: { questions: { select: { id: true } } },
        });
        const answers = await prisma.answer.findMany({
            where: { assignmentId: assignment.id },
            select: { questionId: true },
        });
        const answeredIds = new Set(answers.map((answer) => answer.questionId));

        const sectionSummaries = sections.map((section) => ({
            id: section.id,
            heading: section.heading,
            answered: section.questions.filter((q) => answeredIds.has(q.id)).length,
            total: section.questions.length,
        }));
        const totalQuestions = sectionSummaries.reduce((sum, s) => sum + s.total, 0);
        const totalAnswered = sectionSummaries.reduce((sum, s) => sum + s.answered, 0);

        res.status(200).json({
            id: assignment.id,
            paper: {
                title: assignment.paper.title,
                authors: assignment.paper.authors,
                status: assignment.paper.status,
                datePublished: assignment.paper.createdAt,
            },
            rubricId: assignment.paper.rubricId,
            deadline: assignment.deadline,
            complete: assignment.complete,
            completedAt: assignment.completedAt,
            sections: sectionSummaries,
            readyToComplete: totalQuestions > 0 && totalAnswered === totalQuestions,
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Failed to get review" });
    }
});

// One section's questions with the reviewer's current answers
router.get("/:assignmentId/sections/:sectionId", async (req, res) => {
    const sectionId = parseId(req.params.sectionId);
    if (!sectionId) {
        res.status(400).json({ error: "Invalid section ID" });
        return;
    }

    try {
        const assignment = await loadOwnedAssignment(req, res);
        if (!assignment || rejectIfNoRubric(assignment, res)) return;

        const sections = await prisma.section.findMany({
            where: { assignedRubricId: assignment.paper.rubricId! },
            orderBy: { id: "asc" },
            select: { id: true },
        });
        const index = sections.findIndex((section) => section.id === sectionId);
        if (index === -1) {
            res.status(404).json({ error: "Section not found" });
            return;
        }

        const section = await prisma.section.findUniqueOrThrow({
            where: { id: sectionId },
            include: { questions: { orderBy: { id: "asc" } } },
        });
        const answers = await prisma.answer.findMany({
            where: {
                assignmentId: assignment.id,
                questionId: { in: section.questions.map((q) => q.id) },
            },
        });
        const answerByQuestion = new Map(answers.map((answer) => [answer.questionId, answer]));

        res.status(200).json({
            id: section.id,
            heading: section.heading,
            sectionNumber: index + 1,
            sectionCount: sections.length,
            complete: assignment.complete,
            questions: section.questions.map((question) => {
                const answer = answerByQuestion.get(question.id);
                return {
                    id: question.id,
                    question: question.question,
                    criteria: question.criteria,
                    rating: answer?.rating ?? null,
                    explanation: answer?.explanation ?? "",
                };
            }),
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Failed to get review section" });
    }
});

// Save (create or replace) the reviewer's answer to one question
router.put("/:assignmentId/answers/:questionId", async (req, res) => {
    const questionId = parseId(req.params.questionId);
    const { rating, explanation } = req.body ?? {};

    if (!questionId) {
        res.status(400).json({ error: "Invalid question ID" });
        return;
    }
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
        res.status(400).json({ error: "Rating must be a whole number from 1 to 5" });
        return;
    }
    if (explanation !== undefined && typeof explanation !== "string") {
        res.status(400).json({ error: "Explanation must be text" });
        return;
    }
    const trimmedExplanation = (explanation ?? "").trim();
    if (trimmedExplanation.length > MAX_EXPLANATION_LENGTH) {
        res.status(400).json({
            error: `Explanation must be ${MAX_EXPLANATION_LENGTH} characters or fewer`,
        });
        return;
    }

    try {
        const assignment = await loadOwnedAssignment(req, res);
        if (!assignment || rejectIfLocked(assignment, res) || rejectIfNoRubric(assignment, res)) return;

        // the question must belong to this paper's rubric
        const question = await prisma.question.findFirst({
            where: {
                id: questionId,
                section: { assignedRubricId: assignment.paper.rubricId! },
            },
            select: { id: true },
        });
        if (!question) {
            res.status(404).json({ error: "Question not found in this review" });
            return;
        }

        const answer = await prisma.answer.upsert({
            where: {
                assignmentId_questionId: { assignmentId: assignment.id, questionId },
            },
            update: { rating, explanation: trimmedExplanation },
            create: {
                assignmentId: assignment.id,
                questionId,
                rating,
                explanation: trimmedExplanation,
            },
        });

        res.status(200).json({
            questionId: answer.questionId,
            rating: answer.rating,
            explanation: answer.explanation,
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Failed to save answer" });
    }
});

// Mark the review complete. Every question must be answered; after this, answers are read-only.
router.post("/:assignmentId/complete", async (req, res) => {
    try {
        const assignment = await loadOwnedAssignment(req, res);
        if (!assignment || rejectIfLocked(assignment, res) || rejectIfNoRubric(assignment, res)) return;

        const rubricId = assignment.paper.rubricId!;
        const completedAt = await prisma.$transaction(async (tx) => {
            const total = await tx.question.count({
                where: { section: { assignedRubricId: rubricId } },
            });
            const answered = await tx.answer.count({
                where: {
                    assignmentId: assignment.id,
                    question: { section: { assignedRubricId: rubricId } },
                },
            });
            if (total === 0 || answered < total) return null;

            // only flips an open review, so a double submit completes it once
            const now = new Date();
            const result = await tx.reviewAssignment.updateMany({
                where: { id: assignment.id, complete: false },
                data: { complete: true, completedAt: now },
            });
            return result.count === 1 ? now : undefined;
        });

        if (completedAt === null) {
            res.status(409).json({ error: "Answer every question before completing the review" });
            return;
        }
        if (completedAt === undefined) {
            res.status(409).json({ error: "This review is already complete" });
            return;
        }

        res.status(200).json({ complete: true, completedAt });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Failed to complete review" });
    }
});

// The rubric for this paper, scoped to the reviewer's assignment
router.get("/:assignmentId/rubric", async (req, res) => {
    try {
        const assignment = await loadOwnedAssignment(req, res);
        if (!assignment || rejectIfNoRubric(assignment, res)) return;

        const rubric = await prisma.rubric.findUnique({
            where: { id: assignment.paper.rubricId! },
            include: rubricWithSectionsInclude,
        });
        if (!rubric || !rubric.publishDate) {
            res.status(404).json({ error: "Rubric not found" });
            return;
        }

        res.status(200).json(rubric);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Failed to get rubric" });
    }
});

// Results of a completed review, grouped by section
router.get("/:assignmentId/results", async (req, res) => {
    try {
        const assignment = await loadOwnedAssignment(req, res);
        if (!assignment || rejectIfNoRubric(assignment, res)) return;

        if (!assignment.complete) {
            res.status(409).json({ error: "Results are available once the review is complete" });
            return;
        }

        const sections = await prisma.section.findMany({
            where: { assignedRubricId: assignment.paper.rubricId! },
            orderBy: { id: "asc" },
            include: { questions: { orderBy: { id: "asc" } } },
        });
        const answers = await prisma.answer.findMany({
            where: { assignmentId: assignment.id },
        });
        const answerByQuestion = new Map(answers.map((answer) => [answer.questionId, answer]));

        res.status(200).json({
            paperTitle: assignment.paper.title,
            reviewerEmail: assignment.reviewer.email,
            completedAt: assignment.completedAt,
            sections: sections.map((section, sectionIndex) => ({
                id: section.id,
                heading: section.heading,
                sectionNumber: sectionIndex + 1,
                answers: section.questions.map((question, questionIndex) => {
                    const answer = answerByQuestion.get(question.id);
                    return {
                        questionNumber: questionIndex + 1,
                        question: question.question,
                        rating: answer?.rating ?? null,
                        explanation: answer?.explanation ?? "",
                    };
                }),
            })),
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Failed to get review results" });
    }
});

export default router;
