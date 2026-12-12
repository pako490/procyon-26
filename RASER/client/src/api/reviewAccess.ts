import api from "./axios";

export interface ReviewAccess {
    url: string;
    pin: string;
}

export interface ReviewAccessVerification {
    assignmentId: number;
    complete: boolean;
    ready: boolean;
}

//==== GENERATE REVIEW ACCESS ====//

export async function generateReviewAccess(
    assignmentId: number
): Promise<ReviewAccess> {
    const response = await api.post<ReviewAccess>(
        `/review-assignments/${assignmentId}/access`
    );

    return {
        url: new URL(
            response.data.url,
            window.location.origin
        ).toString(),
        pin: response.data.pin,
    };
}

//==== VERIFY REVIEW ACCESS ====//

export async function verifyReviewAccess(
    accessToken: string,
    pin: string
): Promise<ReviewAccessVerification> {
    const response = await api.post<ReviewAccessVerification>(
        "/review-assignments/verify",
        {
            accessToken,
            pin,
        }
    );

    return response.data;
}