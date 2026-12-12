import { useState } from "react";
import { generateReviewAccess, type ReviewAccess  } from "../api/reviewAccess";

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
            console.error("Failed to generate review access:", error);
            setError("Failed to generate review access.");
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