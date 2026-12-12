import { useState } from "react";
import { useReviewAccess } from "../hooks/useReviewAccess";

interface GenerateReviewAccessProps {
    assignmentId: number;
    disabled?: boolean;
}

function GenerateReviewAccess({
    assignmentId,
    disabled = false
}: GenerateReviewAccessProps) {
    const {
        credentials,
        loading,
        error,
        generate,
        clear
    } = useReviewAccess();

    const [copied, setCopied] = useState(false);

    //==== COPY CREDENTIALS ====//

    const handleCopy = async () => {
        if (!credentials) return;

        try {
            await navigator.clipboard.writeText(
                `Review URL: ${credentials.url}\n` +
                `PIN: ${credentials.pin}`
            );

            setCopied(true);
        } catch (error) {
            console.error("Failed to copy credentials:", error);
            setCopied(false);
        }
    };

    //==== RENDER ====//

    return (
        <div className="review-access">
            <button
                type="button"
                className="action-button"
                disabled={disabled || loading}
                onClick={() => {
                    setCopied(false);
                    void generate(assignmentId);
                }}
            >
                {loading
                    ? "Generating..."
                    : "Generate Rubric URL"}
            </button>

            {error && (
                <p className="error-message" role="alert">
                    {error}
                </p>
            )}

            {credentials && (
                <div className="review-access-details">
                    <label>Review URL</label>

                    <input
                        type="text"
                        value={credentials.url}
                        readOnly
                    />

                    <p>PIN: {credentials.pin}</p>

                    <button
                        type="button"
                        onClick={() => void handleCopy()}
                    >
                        {copied ? "Copied!" : "Copy URL and PIN"}
                    </button>

                    <button
                        type="button"
                        onClick={clear}
                    >
                        Close
                    </button>
                </div>
            )}
        </div>
    );
}

export default GenerateReviewAccess;