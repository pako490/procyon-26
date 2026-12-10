import { useState } from "react";
import type { FormEvent } from "react";
import { getApiErrorMessage } from "../api/errorMessage";

const RATINGS = [1, 2, 3, 4, 5];
const MAX_EXPLANATION_LENGTH = 5000;

interface ReviewEditorProps {
    label: string;          // e.g "Q2" is shown as "Q2 Rating"
    initialRating: number | null;
    initialExplanation: string;

    // Reject to show an error and keep the editor open
    onSave: (rating: number, explanation: string) => Promise<void>;
    onCancel: () => void;
}

// Inline editor for one question: pick a rating 1-5, optionally explain it.
function ReviewEditor({ label, initialRating, initialExplanation, onSave, onCancel }: ReviewEditorProps) {
    const [rating, setRating] = useState<number | null>(initialRating);
    const [explanation, setExplanation] = useState(initialExplanation);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        // a rating is required; the Save button is also disabled without one
        if (rating === null) return;

        setSaving(true);
        setError("");
        try {
            await onSave(rating, explanation);
        } catch (saveError) {
            console.error("Failed to save answer:", saveError);
            setError(getApiErrorMessage(saveError, "Failed to save answer. Try again."));
            setSaving(false);
        }
    }

    return (
        <form className="review-editor" onSubmit={handleSubmit}>
            <div className="review-editor-rating">
                <span id={`${label}-rating-label`} className="review-editor-label">{label} Rating</span>
                <div className="rating-options" role="radiogroup" aria-labelledby={`${label}-rating-label`}>
                    {RATINGS.map((value) => (
                        <button
                            key={value}
                            type="button"
                            role="radio"
                            aria-checked={rating === value}
                            className="rating-option"
                            disabled={saving}
                            onClick={() => setRating(value)}
                        >
                            {value}
                        </button>
                    ))}
                </div>
            </div>

            <div className="review-editor-body">
                <textarea
                    aria-label={`${label} explanation`}
                    placeholder="Explanation..."
                    rows={3}
                    maxLength={MAX_EXPLANATION_LENGTH}
                    value={explanation}
                    disabled={saving}
                    onChange={(event) => setExplanation(event.target.value)}
                />
                <div className="review-editor-actions">
                    <button type="submit" disabled={saving || rating === null}>
                        {saving ? "Saving..." : "Save"}
                    </button>
                    <button type="button" disabled={saving} onClick={onCancel}>
                        Cancel
                    </button>
                </div>
            </div>

            {error && <p className="error-message" role="alert">{error}</p>}
        </form>
    );
}

export default ReviewEditor;