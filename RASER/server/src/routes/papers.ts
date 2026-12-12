import { Router } from "express";
import { getEditorId, requireAuth, requireEditor } from "../middleware/auth.js";
import { prisma } from "../lib/prisma.js";
import { buildReviewResults } from "../lib/reviewResults.js";

const router = Router();
router.use(requireAuth, requireEditor);

// Add a paper to an issue for review
router.post("/add", async (req, res) => {
    const { issueId, title, authors } = req.body;
    const editorId = getEditorId(req);

    if (!Number.isInteger(issueId) || issueId <= 0) {
        res.status(400).json({ error: "Invalid issue ID" });
        return;
    }

    if (typeof title !== "string" || !title.trim()) {
        res.status(400).json({ error: "A paper title is required" });
        return;
    }

    if (authors !== undefined && authors !== null && typeof authors !== "string") {
        res.status(400).json({ error: "Authors must be a string" });
        return;
    }

    try {
        const issue = await prisma.issue.findFirst({
            where: { id: issueId },
            include: {
                journal: { select: { assignedEditorId: true } },
            },
        });

        if (!issue) {
            res.status(404).json({ error: "Issue not found" });
            return;
        }
        if (issue.journal.assignedEditorId !== editorId) {
            res.status(403).json({ error: "Only the assigned editor can manage this issue" });
            return;
        }

        // status defaults to IN_REVIEW in the schema
        const paper = await prisma.paper.create({
            data: {
                issueId,
                title: title.trim(),
                authors: authors?.trim() || null
            }
        });

        res.status(201).json(paper);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Failed to add paper" });
    }
});

// Get all papers for an issue (includes how many reviewers are assigned)
router.get("/issue/:issueId", async (req, res) => {
    const issueId = Number(req.params.issueId);
    const editorId = getEditorId(req);

    if (!Number.isInteger(issueId) || issueId <= 0) {
        res.status(400).json({ error: "Invalid issue ID" });
        return;
    }

    try {
        const issue = await prisma.issue.findFirst({
            where: { id: issueId },
            include: {
                journal: { select: { assignedEditorId: true } },
            },
        });
        if (!issue) {
            res.status(404).json({ error: "Issue not found" });
            return;
        }
        if (issue.journal.assignedEditorId !== editorId) {
            res.status(403).json({ error: "Only the assigned editor can view this issue" });
            return;
        }

        const papers = await prisma.paper.findMany({
            where: { issueId },
            orderBy: { id: "asc" },
            include: { _count: { select: { reviewAssignments: true } } }
        });

        res.status(200).json(
            papers.map(({ _count, ...paper }) => ({
                ...paper,
                reviewerCount: _count.reviewAssignments
            }))
        );
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Failed to get papers" });
    }
});

// Get reviewers assigned to a paper
router.get("/:id/reviewers", async (req, res) => {
    const paperId = Number(req.params.id);
    const editorId = getEditorId(req);

    if (!Number.isInteger(paperId) || paperId <= 0) {
        res.status(400).json({ error: "Invalid paper ID" });
        return;
    }

    // find the specific paper
    try {
        const paper = await prisma.paper.findUnique({
            where: { id: paperId },
            include: {
                issue: {
                    include: {
                        journal: { select: { assignedEditorId: true } },
                    },
                },
            },
        });

        if (!paper) {
            res.status(404).json({ error: "Paper not found" });
            return;
        }
        if (paper.issue.journal.assignedEditorId !== editorId) {
            res.status(403).json({ error: "Only the assigned editor can view this paper" });
            return;
        }

        // find all the reviewer assignments for that paper
        const assignments = await prisma.reviewAssignment.findMany({
            where: { paperId },
            orderBy: { id: "asc" },
            include: {
                reviewer: { select: { name: true, email: true } },
            },
        });

        res.status(200).json(assignments.map((assignment) => ({
            id: assignment.id,
            reviewerName: assignment.reviewer.name,
            reviewerEmail: assignment.reviewer.email,
            deadline: assignment.deadline,
            complete: assignment.complete,
        })));
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Failed to get paper reviewers" });
    }
});

// Assign a reviewer to a paper
router.post("/:id/reviewers", async (req, res) => {
    const paperId = Number(req.params.id);
    const editorId = getEditorId(req);
    const { email, deadline } = req.body;

    if (!Number.isInteger(paperId) || paperId <= 0) {
        res.status(400).json({ error: "Invalid paper ID" });
        return;
    }

    if (typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        res.status(400).json({ error: "A valid reviewer email is required" });
        return;
    }

    const parsedDeadline = typeof deadline === "string" && /^\d{4}-\d{2}-\d{2}$/.test(deadline)
        ? new Date(`${deadline}T00:00:00.000Z`)
        : null;
    if (
        !parsedDeadline ||
        Number.isNaN(parsedDeadline.getTime()) ||
        parsedDeadline.toISOString().slice(0, 10) !== deadline
    ) {
        res.status(400).json({ error: "A valid review deadline is required" });
        return;
    }

    try {
        // find the paper
        const paper = await prisma.paper.findUnique({
            where: { id: paperId },
            include: {
                issue: {
                    include: {
                        journal: { select: { assignedEditorId: true } },
                    },
                },
            },
        });

        if (!paper) {
            res.status(404).json({ error: "Paper not found" });
            return;
        }
        if (paper.issue.journal.assignedEditorId !== editorId) {
            res.status(403).json({ error: "Only the assigned editor can assign reviewers to this paper" });
            return;
        }
        if (paper.status !== "IN_REVIEW") {
            res.status(409).json({ error: "Cannot assign reviewers to a withdrawn paper" });
            return;
        }

        const trimmedEmail = email.trim().toLowerCase();
        // see if this reviewer already exists
        const existingReviewer = await prisma.user.findFirst({
            where: { email: { equals: trimmedEmail, mode: "insensitive" } },
        });

        if (existingReviewer && existingReviewer.role !== "REVIEWER") {
            res.status(409).json({ error: "This email belongs to a user who is not a reviewer" });
            return;
        }

        // the reviewer either already exists or we have to create a new one
        const reviewer = existingReviewer ?? await prisma.user.create({
            data: {
                name: trimmedEmail,
                email: trimmedEmail,
                role: "REVIEWER",
            },
        });

        // determine if this reviewer has already been assigned to this paper (meaning existingReviewer would be the current reviewer and be linked to this paper)
        const existingAssignment = await prisma.reviewAssignment.findUnique({
            where: {
                paperId_reviewerId: { paperId, reviewerId: reviewer.id },
            },
        });
        if (existingAssignment) {
            res.status(409).json({ error: "This reviewer is already assigned to the paper" });
            return;
        }

        // else, create new assignment
        const assignment = await prisma.reviewAssignment.create({
            data: {
                paperId,
                reviewerId: reviewer.id,
                deadline: parsedDeadline,
            },
            include: {
                reviewer: { select: { name: true, email: true } },
            },
        });

        res.status(201).json({
            id: assignment.id,
            reviewerName: assignment.reviewer.name,
            reviewerEmail: assignment.reviewer.email,
            deadline: assignment.deadline,
            complete: assignment.complete,
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Failed to assign reviewer" });
    }
});

// Unassign a reviewer from a paper
router.delete("/:id/reviewers/:assignmentId", async (req, res) => {
    const paperId = Number(req.params.id);
    const assignmentId = Number(req.params.assignmentId);
    const editorId = getEditorId(req);

    if (!Number.isInteger(paperId) || paperId <= 0) {
        res.status(400).json({ error: "Invalid paper ID" });
        return;
    }
    if (!Number.isInteger(assignmentId) || assignmentId <= 0) {
        res.status(400).json({ error: "Invalid reviewer assignment ID" });
        return;
    }

    try {
        // find paper
        const paper = await prisma.paper.findUnique({
            where: { id: paperId },
            include: {
                issue: {
                    include: {
                        journal: { select: { assignedEditorId: true } },
                    },
                },
            },
        });

        if (!paper) {
            res.status(404).json({ error: "Paper not found" });
            return;
        }
        if (paper.issue.journal.assignedEditorId !== editorId) {
            res.status(403).json({ error: "Only the assigned editor can unassign reviewers from this paper" });
            return;
        }

        // for whoever implements reviews: also delete this reviewer's review?

        // delete the assignments for this paper and reviewer
        const result = await prisma.reviewAssignment.deleteMany({
            where: { id: assignmentId, paperId },
        });
        if (result.count === 0) {
            res.status(404).json({ error: "Reviewer assignment not found" });
            return;
        }

        res.status(204).send();
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Failed to unassign reviewer" });
    }
});

// Withdraw a paper from review (only allowed while no reviewers are assigned)
router.post("/:id/withdraw", async (req, res) => {
    const paperId = Number(req.params.id);
    const editorId = getEditorId(req);

    if (!Number.isInteger(paperId) || paperId <= 0) {
        res.status(400).json({ error: "Invalid paper ID" });
        return;
    }

    try {
        const paperForEditor = await prisma.paper.findUnique({
            where: { id: paperId },
            include: {
                issue: {
                    include: {
                        journal: { select: { assignedEditorId: true } },
                    },
                },
            },
        });
        if (!paperForEditor) {
            res.status(404).json({ error: "Paper not found" });
            return;
        }
        if (
            paperForEditor.issue.journal.assignedEditorId !== editorId
        ) {
            res.status(403).json({ error: "Only the assigned editor can withdraw this paper" });
            return;
        }

        // The rules live in the WHERE clause so the check and the update happen
        // as one atomic statement (no gap for a reviewer to be assigned in between).
        const result = await prisma.paper.updateMany({
            where: {
                id: paperId,
                status: "IN_REVIEW",
                reviewAssignments: { none: {} }
            },
            data: { status: "WITHDRAWN" }
        });

        if (result.count === 1) {
            const paper = await prisma.paper.findUnique({ where: { id: paperId } });
            res.status(200).json(paper);
            return;
        }

        // Nothing was updated, so work out why in order to return a useful error
        const paper = await prisma.paper.findUnique({ where: { id: paperId } });

        if (!paper) {
            res.status(404).json({ error: "Paper not found" });
            return;
        }

        if (paper.status === "WITHDRAWN") {
            res.status(409).json({ error: "Paper has already been withdrawn" });
            return;
        }

        res.status(409).json({ error: "Paper cannot be withdrawn because reviewers have already been assigned" });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Failed to withdraw paper" });
    }
});

// read a completed review (editor only, and only once the reviewer has completed it)
router.get("/:id/reviewers/:assignmentId/results", async (req, res) => {
    const paperId = Number(req.params.id);
    const assignmentId = Number(req.params.assignmentId);
    const editorId = getEditorId(req);

    if (!Number.isInteger(paperId) || paperId <= 0) {
        res.status(400).json({ error: "Invalid paper ID" });
        return;
    }

    if (!Number.isInteger(assignmentId) || assignmentId <= 0) {
        res.status(400).json({ error: "Invalid reviewer assignment ID" });
        return;
    }

    try {
        const assignment = await prisma.reviewAssignment.findFirst({
            where: { id: assignmentId, paperId },
            include: {
                reviewer: { select: { email: true } },
                paper: {
                    select: {
                        title: true,
                        rubricId: true,
                        issue: {
                            select: { journal: { select: { assignedEditorId: true } } },
                        },
                    },
                },
            },
        });

        if (!assignment) {
            res.status(404).json({ error: "Review not found" });
            return;
        }
        if (assignment.paper.issue.journal.assignedEditorId !== editorId) {
            res.status(403).json({ error: "Only the assigned editor can see the review" });
            return;
        }
        if (!assignment.complete) {
            res.status(409).json({ error: "Can only see review once the reviewer has completed it" });
            return;
        }
        if (assignment.paper.rubricId === null) {
            res.status(409).json({ error: "No rubric has been assigned to this paper" });
            return;
        }

        res.status(200).json(await buildReviewResults(assignment));
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Failed to get review" });
    }
});

// Close paper once all reviews are complete (deletes the paper)
router.post("/:id/close", async (req, res) => {
    const paperId = Number(req.params.id);
    const editorId = getEditorId(req);

    if (!Number.isInteger(paperId) || paperId <= 0) {
        res.status(400).json({ error: "Invalid paper ID" });
        return;
    }

    try {
        const paper = await prisma.paper.findUnique({
            where: { id: paperId },
            include: {
                issue: {
                    include: {
                        journal: { select: { assignedEditorId: true } },
                    },
                },
            },
        });

        if (!paper) {
            res.status(404).json({ error: "Paper not found" });
            return;
        }
        if (paper.issue.journal.assignedEditorId !== editorId) {
            res.status(403).json({ error: "Only the assigned editor can close this paper" });
            return;
        }
        if (paper.status !== "IN_REVIEW") {
            res.status(409).json({ error: "Only reviewed papers can be closed" });
            return;
        }

        // check review completion and delete
        const closed = await prisma.$transaction(async (tx) => {
            const total = await tx.reviewAssignment.count({ where: { paperId } }); // num reviewers assigned
            const incomplete = await tx.reviewAssignment.count({ 
                where: { paperId, complete: false },
            });
            if (total === 0) return "no-reviews" as const;
            if (incomplete > 0) return "incomplete" as const;

            // delete the submitted reviews (answers), then the assignments, then the paper
            await tx.answer.deleteMany({ where: { assignment: { paperId } } });
            await tx.reviewAssignment.deleteMany({ where: { paperId } });
            await tx.paper.delete({ where: { id: paperId } });
            return "closed" as const;
        });

        if (closed === "no-reviews") {
            res.status(409).json({ error: "Can't close paper because no reviewers have been assigned" });
            return;
        }
        if (closed === "incomplete") {
            res.status(409).json({ error: "Can't close paper until all reviews are complete" });
            return;
        }

        res.status(204).send();
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Failed to close paper" });
    }
});

//==== ASSIGN RUBRIC TO PAPER ====//

router.patch("/:id/rubric", async (req, res) => {
    const paperId = Number(req.params.id);
    const { rubricId } = req.body;
    const editorId = getEditorId(req);

    if (
        !Number.isInteger(paperId) || paperId <= 0 ||
        !Number.isInteger(rubricId) || rubricId <= 0
    ) {
        return res.status(400).json({
            error: "Invalid paper or rubric ID",
        });
    }

    try {
        const paper = await prisma.paper.findFirst({
            where: {
                id: paperId,
                issue: {
                    journal: {
                        assignedEditorId: editorId,
                    },
                },
            },
            include: {
                issue: true,
            },
        });

        if (!paper) {
            return res.status(404).json({
                error: "Paper not found",
            });
        }

        if (paper.status !== "IN_REVIEW") {
            return res.status(409).json({
                error: "Paper is no longer in review",
            });
        }

        const rubric = await prisma.rubric.findFirst({
            where: {
                id: rubricId,
                publishDate: { not: null },
                assignedJournalIds: {
                    has: paper.issue.journalId,
                },
            },
        });

        if (!rubric) {
            return res.status(400).json({
                error: "Rubric is not assigned to this journal",
            });
        }

        if (paper.rubricId === rubricId) {
            return res.status(200).json({
                id: paperId,
                rubricId,
            });
        }

        const result = await prisma.paper.updateMany({
            where: {
                id: paperId,
                rubricId: paper.rubricId,
                status: "IN_REVIEW",
                issue: {
                    journal: {
                        assignedEditorId: editorId,
                    },
                },
                reviewAssignments: {
                    none: {
                        OR: [
                            { complete: true },
                            { accessVerifiedAt: { not: null } },
                            { answers: { some: {} } },
                        ],
                    },
                },
            },
            data: { rubricId },
        });

        if (result.count === 0) {
            return res.status(409).json({
                error: "Rubric cannot be changed after review activation",
            });
        }

        return res.status(200).json({
            id: paperId,
            rubricId,
        });

    } catch (error) {
        console.error("[ASSIGN PAPER RUBRIC]", error);

        return res.status(500).json({
            error: "Failed to assign rubric to paper",
        });
    }
});

export default router;
