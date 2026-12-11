import { useState } from "react";
import { getApiErrorMessage } from "../api/errorMessage";

interface CompleteReviewModalProps {
    // Reject to show an error and keep the dialog open
    onConfirm: () => Promise<void>;
    onCancel: () => void;
}

// "Complete Review?" confirmation. Completing is permanent, so it asks first.
function CompleteReviewModal({ onConfirm, onCancel }: CompleteReviewModalProps) {
    const [completing, setCompleting] = useState(false);
    const [error, setError] = useState("");

    async function handleConfirm() {
        setCompleting(true);
        setError("");
        try {
            await onConfirm();
        } catch (completeError) {
            console.error("Failed to complete review:", completeError);
            setError(getApiErrorMessage(completeError, "Failed to complete review. Try again."));
            setCompleting(false);
        }
    }

    return (
        <div
            className="modal-backdrop"
            onClick={() => {
                if (!completing) onCancel();
            }}
        >
            <div
                className="modal modal--confirm"
                role="dialog"
                aria-modal="true"
                aria-labelledby="complete-review-title"
                onClick={(event) => event.stopPropagation()}
            >
                <h2 id="complete-review-title">Complete Review?</h2>
                <p className="modal-hint">Answers can't be edited afterward.</p>

                {error && <p className="error-message" role="alert">{error}</p>}

                <div className="modal-actions">
                    <button type="button" disabled={completing} onClick={onCancel}>
                        Cancel
                    </button>
                    <button type="button" disabled={completing} onClick={() => void handleConfirm()}>
                        {completing ? "Completing..." : "Confirm"}
                    </button>
                </div>
            </div>
        </div>
    );
}

export default CompleteReviewModal;