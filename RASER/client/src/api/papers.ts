import api from "./axios";

//==== ASSIGN PAPER RUBRIC ====//

export async function assignPaperRubric(
    paperId: number,
    rubricId: number
) {
    const response = await api.patch<{
        id: number;
        rubricId: number;
    }>(`/papers/${paperId}/rubric`, {
        rubricId,
    });

    return response.data;
}