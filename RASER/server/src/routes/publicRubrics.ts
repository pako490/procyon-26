import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { rubricWithSectionsInclude } from "../lib/rubric.js";

const router = Router();

//==== GET PUBLIC RUBRIC ====//

router.get("/:token", async (req, res) => {
    try {
        const { token } = req.params;

        const validToken =
            /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

        if (!validToken.test(token)) {
            res.status(400).json({
                error: "Invalid rubric URL",
            });
            return;
        }

        const rubric = await prisma.rubric.findFirst({
            where: {
                sampleURL: {
                    endsWith: `/rubric/${token}`,
                },
                publishDate: {
                    not: null,
                },
            },
            include: rubricWithSectionsInclude,
        });

        if (!rubric) {
            res.status(404).json({
                error: "Published rubric not found",
            });
            return;
        }

        res.status(200).json({
            id: rubric.id,
            title: rubric.title,
            lowQualThreshold: rubric.lowQualThreshold,
            highQualThreshold: rubric.highQualThreshold,
            sampleURL: rubric.sampleURL,
            publishDate: rubric.publishDate,
            sections: rubric.sections.map(section => ({
                id: section.id,
                heading: section.heading,
                questions: section.questions.map(question => ({
                    id: question.id,
                    question: question.question,
                    criteria: question.criteria,
                    rating1Description: question.rating1Description,
                    rating2Description: question.rating2Description,
                    rating3Description: question.rating3Description,
                    rating4Description: question.rating4Description,
                    rating5Description: question.rating5Description,
                })),
            })),
        });

    } catch (error) {
        console.error("[PUBLIC RUBRIC]", error);

        res.status(500).json({
            error: "Failed to retrieve rubric",
        });
    }
});

export default router;