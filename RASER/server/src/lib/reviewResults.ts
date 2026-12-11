import { prisma } from "./prisma.js";

// builds the read-only results of a completed review
// shared by the reviewer's results view and the editor's read-review view
export async function buildReviewResults(assignment: {
    id: number;
    completedAt: Date | null;
    paper: { title: string; rubricId: number | null };
    reviewer: { email: string };
}) {
    const sections = await prisma.section.findMany({
        where: { assignedRubricId: assignment.paper.rubricId! },
        orderBy: { id: "asc" },
        include: { questions: { orderBy: { id: "asc" } } },
    });

    const answers = await prisma.answer.findMany({
        where: { assignmentId: assignment.id },
    });
    
    const answerByQuestion = new Map(answers.map((answer) => [answer.questionId, answer]));

    return {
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
    };
}
