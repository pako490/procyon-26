import api from "./axios";

export interface ReviewAccess {
    url: string;
    pin: string;
}

export interface ReviewAccessVerification {
    assignmentId: number;
}

//==== GENERATE REVIEW ACCESS ====//

export async function generateReviewAccess(
    assignmentId: number
): Promise<ReviewAccess> {
    const response = await api.post<ReviewAccess>(
        `/review-assignments/${assignmentId}/access`
    );

    return response.data;
}

//==== VERIFY REVIEW ACCESS ====//

export async function verifyReviewAccess(
    accessToken: string,
    pin: string
): Promise<ReviewAccessVerification> {
    const response = await api.post<ReviewAccessVerification>(
        "/review-access/verify",
        { accessToken, pin }
    );

    return response.data;
}