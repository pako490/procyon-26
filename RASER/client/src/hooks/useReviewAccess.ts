import { useState } from "react";
import axios from "axios";
import {
    generateReviewAccess,
    type ReviewAccess
} from "../api/reviewAccess";

export function useReviewAccess() {
    const [credentials, setCredentials] =
        useState<ReviewAccess | null>(null);

    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    //==== GENERATE CREDENTIALS ====//

    const generate = async (assignmentId: number) => {
        setLoading(true);
        setError(null);
        setCredentials(null);

        try {
            const result = await generateReviewAccess(assignmentId);
            setCredentials(result);

        } catch (error) {
            const message = axios.isAxiosError<{ error?: string }>(error)
                ? error.response?.data?.error
                : undefined;

            console.error("[REVIEW ACCESS]", message ?? error);

            setError(message ?? "Failed to generate review access.");
        } finally {
            setLoading(false);
        }
    };

    const clear = () => {
        setCredentials(null);
        setError(null);
    };

    return {
        credentials,
        loading,
        error,
        generate,
        clear
    };
}