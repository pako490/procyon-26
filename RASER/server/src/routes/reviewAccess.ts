import { Router } from "express";
import {
    requireAuth,
    requireEditor,
    requireReviewer,
    getEditorId,
    getReviewerId,
} from "../middleware/auth.js";
import { prisma } from "../lib/prisma.js";
import {
    generateAccessToken,
    generatePin,
    hashPin,
    verifyPin,
} from "../lib/reviewAccess.js";

const router = Router();

//==== GENERATE REVIEW ACCESS ====//

router.post(
    "/:assignmentId/access",
    requireAuth,
    requireEditor,
    async (req, res) => {
        const assignmentId = Number(req.params.assignmentId);
        const editorId = getEditorId(req);

        if (!Number.isInteger(assignmentId) || assignmentId <= 0) {
            return res.status(400).json({
                error: "Invalid assignment ID",
            });
        }

        try {
            const assignment = await prisma.reviewAssignment.findFirst({
                where: {
                    id: assignmentId,
                    paper: {
                        issue: {
                            journal: {
                                assignedEditorId: editorId,
                            },
                        },
                    },
                },
                include: {
                    paper: true,
                },
            });

            if (!assignment) {
                return res.status(404).json({
                    error: "Review assignment not found",
                });
            }

            if (assignment.complete) {
                return res.status(409).json({
                    error: "Review is already complete",
                });
            }

            if (assignment.paper.status !== "IN_REVIEW") {
                return res.status(409).json({
                    error: "Paper is no longer in review",
                });
            }

            const accessToken = generateAccessToken();
            const pin = generatePin();
            const pinHash = await hashPin(pin);

            const result = await prisma.reviewAssignment.updateMany({
                where: {
                    id: assignmentId,
                    complete: false,
                    paper: {
                        status: "IN_REVIEW",
                        issue: {
                            journal: {
                                assignedEditorId: editorId,
                            },
                        },
                    },
                },
                data: {
                    accessToken,
                    pinHash,
                    accessVerifiedAt: null,
                },
            });

            if (result.count === 0) {
                return res.status(409).json({
                    error: "Review assignment is no longer available",
                });
            }

            res.set("Cache-Control", "no-store");

            return res.status(200).json({
                url: `/reviewer/access/${accessToken}`,
                pin,
            });

        } catch (error) {
            console.error("[GENERATE REVIEW ACCESS]", error);

            return res.status(500).json({
                error: "Failed to generate review access",
            });
        }
    }
);

//==== VERIFY REVIEW ACCESS ====//

router.post(
    "/verify",
    requireAuth,
    requireReviewer,
    async (req, res) => {
        const reviewerId = getReviewerId(req);
        const { accessToken, pin } = req.body ?? {};

        res.set("Cache-Control", "no-store");

        if (
            typeof accessToken !== "string" ||
            !/^[A-Za-z0-9_-]{32}$/.test(accessToken) ||
            typeof pin !== "string" ||
            !/^\d{6}$/.test(pin)
        ) {
            return res.status(400).json({
                error: "Invalid access credentials",
            });
        }

        try {
            const assignment = await prisma.reviewAssignment.findFirst({
                where: {
                    accessToken,
                    reviewerId,
                },
                include: {
                    paper: true,
                },
            });

            if (!assignment || !assignment.pinHash) {
                return res.status(403).json({
                    error: "Invalid review access",
                });
            }

            const validPin = await verifyPin(
                pin,
                assignment.pinHash
            );

            if (!validPin) {
                return res.status(403).json({
                    error: "Incorrect PIN",
                });
            }

            if (assignment.paper.status === "WITHDRAWN") {
                return res.status(409).json({
                    error: "Paper has been withdrawn",
                });
            }

            //==== ACTIVATE REVIEW ACCESS ====//

            const result = await prisma.reviewAssignment.updateMany({
                where: {
                    id: assignment.id,
                    reviewerId,
                    accessToken,
                    pinHash: assignment.pinHash,
                    paper: {
                        status: "IN_REVIEW",
                    },
                },
                data: {
                    accessVerifiedAt:
                        assignment.accessVerifiedAt ?? new Date(),
                },
            });

            if (result.count === 0) {
                return res.status(409).json({
                    error: "Review access has changed. Please try again.",
                });
            }

            return res.status(200).json({
                assignmentId: assignment.id,
                complete: assignment.complete,
                ready: assignment.paper.rubricId !== null,
            });

        } catch (error) {
            console.error("[VERIFY REVIEW ACCESS]", error);

            return res.status(500).json({
                error: "Failed to verify review access",
            });
        }
    }
);

export default router;