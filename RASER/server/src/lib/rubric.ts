// Shared query shape for loading a rubric with its sections and questions in display order.
// Used by every route that returns a full rubric.
export const rubricWithSectionsInclude = {
    sections: {
        include: {
            questions: {
                orderBy: { id: "asc" as const },
            },
        },
        orderBy: { id: "asc" as const },
    },
};
