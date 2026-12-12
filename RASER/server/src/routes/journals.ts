import { Router } from "express";
import { getEditorId, requireAuth, requireEditor } from "../middleware/auth.js";
import { prisma } from "../lib/prisma.js";

const router = Router();

router.use(requireAuth, requireEditor);

// Register Journal
router.post("/register", async (req, res) => {
    const { name } = req.body;
    const editorId = getEditorId(req);

    if (typeof name !== "string" || !name.trim()) {
        res.status(400).json({ error: "A journal name is required" });
        return;
    }

    try {
        const journal = await prisma.journal.create({
            data: {
                name: name.trim(),
                assignedEditorId: editorId,
            },
        });
        res.status(201).json(journal);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Failed to register journal" });
    }
});

// Get all journals
router.get("/all", async (req, res) => {
    const editorId = getEditorId(req);
    try {
        const journals = await prisma.journal.findMany({
            where: { assignedEditorId: editorId },
            orderBy: { id: "asc" },
        });
        res.status(200).json(journals);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Failed to retrieve journals" });
    }
});

// Show Journal Dashboard
router.get("/dashboard/:id", async (req, res) => {
    const id = Number(req.params.id);
    const editorId = getEditorId(req);
    if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: "Invalid journal ID" });
        return;
    }

    try {
        const journal = await prisma.journal.findFirst({
            where: { id, assignedEditorId: editorId },
        });
        if (!journal) {
            res.status(404).json({ error: "Journal not found" });
            return;
        }
        res.status(200).json(journal);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Failed to get journal dashboard" });
    }
});

// List published and assigned rubrics
router.get("/:id/rubrics", async (req, res) => {
    const journalId = Number(req.params.id);
    const editorId = getEditorId(req);
    const view = req.query.view ?? "assigned";

    if (!Number.isInteger(journalId) || journalId <= 0) {
        res.status(400).json({ error: "Invalid journal ID" });
        return;
    }

    if (view !== "assigned" && view !== "published") {
        res.status(400).json({ error: "Invalid rubric view" });
        return;
    }

    try {
        const journal = await prisma.journal.findFirst({
            where: { id: journalId, assignedEditorId: editorId },
            select: { id: true },
        });
        if (!journal) {
            res.status(404).json({ error: "Journal not found" });
            return;
        }

        // find published rubrics
        const rubrics = await prisma.rubric.findMany({
            where: {
                publishDate: { not: null },
                // if looking for assigned rubrics, also filter for those where this journal's id is assigned
                ...(view === "assigned" && {
                    assignedJournalIds: { has: journalId },
                }),
            },
            orderBy: { id: "asc" },
            select: { id: true, title: true, publishDate: true, assignedJournalIds: true },
        });

        res.status(200).json(rubrics.map((rubric) => ({
            id: rubric.id,
            title: rubric.title,
            publishDate: rubric.publishDate,
            assignedToJournal: rubric.assignedJournalIds.includes(journalId),
        })));
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Failed to retrieve journal rubrics" });
    }
});

// Assign a published rubric to a journal
//==== ASSIGN RUBRIC TO JOURNAL ====//
router.post("/:id/assign-rubric/:rubricId", async (req, res) => {
    const journalId = Number(req.params.id);
    const rubricId = Number(req.params.rubricId);
    const editorId = getEditorId(req);

    if (!Number.isInteger(journalId) || journalId <= 0) {
        res.status(400).json({ error: "Invalid journal ID" });
        return;
    }

    if (!Number.isInteger(rubricId) || rubricId <= 0) {
        res.status(400).json({ error: "Invalid rubric ID" });
        return;
    }

    try {
        const journal = await prisma.journal.findFirst({
            where: { id: journalId, assignedEditorId: editorId },
        });

        if (!journal) {
            res.status(404).json({ error: "Journal not found" });
            return;
        }

        //==== RUBRIC VALIDATION ====//
        const rubric = await prisma.rubric.findUnique({
            where: { id: rubricId },
            include: {
                sections: {
                    include: {
                        questions: true,
                    },
                },
            },
        });

        if (!rubric) {
            res.status(404).json({ error: "Rubric not found" });
            return;
        }

        if (!rubric.publishDate) {
            res.status(403).json({
                error: "Only published rubrics can be assigned",
            });
            return;
        }

        const questionCount = rubric.sections.reduce(
            (total, section) => total + section.questions.length,
            0
        );

        if (questionCount === 0) {
            res.status(400).json({
                error: "Cannot assign a rubric with no questions",
            });
            return;
        }

        //==== ASSIGN RUBRIC ====//
        await prisma.$executeRaw`
            UPDATE "Rubric"
            SET "assignedJournalIds" = array_append(
                "assignedJournalIds", ${journalId}
            )
            WHERE "id" = ${rubricId}
              AND "publishDate" IS NOT NULL
              AND NOT (${journalId} = ANY("assignedJournalIds"))
        `;

        res.status(200).json({
            journalId,
            rubricId,
            assigned: true,
        });

    } catch (error) {
        console.error(error);
        res.status(500).json({
            error: "Failed to assign rubric to journal",
        });
    }
});

// Unassign a rubric from a journal
router.delete("/:id/unassign-rubric/:rubricId", async (req, res) => {
    const journalId = Number(req.params.id);
    const rubricId = Number(req.params.rubricId);
    const editorId = getEditorId(req);

    if (!Number.isInteger(journalId) || journalId <= 0) {
        res.status(400).json({ error: "Invalid journal ID" });
        return;
    }
    if (!Number.isInteger(rubricId) || rubricId <= 0) {
        res.status(400).json({ error: "Invalid rubric ID" });
        return;
    }

    try {
        const journal = await prisma.journal.findFirst({
            where: { id: journalId, assignedEditorId: editorId },
        });
        if (!journal) {
            res.status(404).json({ error: "Journal not found" });
            return;
        }

        const rubric = await prisma.rubric.findUnique({ where: { id: rubricId } });
        if (!rubric) {
            res.status(404).json({ error: "Rubric not found" });
            return;
        }

        // remove the journal id from that rubric's assignedJournalIds
        await prisma.$executeRaw`
            UPDATE "Rubric"
            SET "assignedJournalIds" = array_remove("assignedJournalIds", ${journalId})
            WHERE "id" = ${rubricId}
        `;
        res.status(200).json({ journalId, rubricId, assigned: false });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Failed to unassign rubric from journal" });
    }
});


//==== WITHDRAW JOURNAL ====//

router.delete("/:id/withdraw", async (req, res) => {
    const journalId = Number(req.params.id);
    const editorId = getEditorId(req);

    if (!Number.isInteger(journalId) || journalId <= 0) {
        return res.status(400).json({
            error: "Invalid journal ID",
        });
    }

    try {
        const result = await prisma.$transaction(async (tx) => {
            const journal = await tx.journal.findFirst({
                where: {
                    id: journalId,
                    assignedEditorId: editorId,
                },
            });

            if (!journal) {
                return { status: "not-found" } as const;
            }

            const paperFilter = {
                issue: { journalId },
            };

            const assignmentFilter = {
                paper: paperFilter,
            };

            //==== CHECK ONGOING REVIEWS ====//

            const ongoingReviews = await tx.reviewAssignment.count({
                where: {
                    ...assignmentFilter,
                    complete: false,
                },
            });

            if (ongoingReviews > 0) {
                return {
                    status: "ongoing-reviews",
                    journalName: journal.name,
                    ongoingReviews,
                } as const;
            }

            //==== DELETE JOURNAL DEPENDENCIES ====//

            await tx.answer.deleteMany({
                where: {
                    assignment: assignmentFilter,
                },
            });

            await tx.reviewAssignment.deleteMany({
                where: assignmentFilter,
            });

            await tx.paper.deleteMany({
                where: paperFilter,
            });

            await tx.issue.deleteMany({
                where: { journalId },
            });

            //==== UNASSIGN RUBRICS ====//

            await tx.$executeRaw`
                UPDATE "Rubric"
                SET "assignedJournalIds" =
                    array_remove("assignedJournalIds", ${journalId})
                WHERE ${journalId} = ANY("assignedJournalIds")
            `;

            await tx.journal.delete({
                where: { id: journalId },
            });

            return { status: "withdrawn" } as const;

        }, {
            isolationLevel: "Serializable",
        });

        //==== HANDLE RESPONSE ====//

        if (result.status === "not-found") {
            return res.status(404).json({
                error: "Journal not found",
            });
        }

        if (result.status === "ongoing-reviews") {
            return res.status(409).json({
                error: `Cannot withdraw "${result.journalName}" because it has ${result.ongoingReviews} ongoing ${result.ongoingReviews === 1 ? "review" : "reviews"}.`,
            });
        }

        return res.status(204).send();

    } catch (error) {
        console.error("[WITHDRAW JOURNAL]", error);

        return res.status(500).json({
            error: "Failed to withdraw journal",
        });
    }
});

export default router;