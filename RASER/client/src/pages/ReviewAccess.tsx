import { useState } from "react";
import type { FormEvent } from "react";
import { useNavigate, useParams } from "react-router-dom";
import axios from "axios";
import { verifyReviewAccess } from "../api/reviewAccess";

function ReviewAccess() {
    const { accessToken } = useParams();
    const navigate = useNavigate();

    const [pin, setPin] = useState("");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

//==== VERIFY REVIEW ACCESS ====//

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();

        if (!accessToken) {
            setError("Invalid review URL.");
            return;
        }

        if (!/^\d{6}$/.test(pin)) {
            setError("Enter a valid six-digit PIN.");
            return;
        }

        setLoading(true);
        setError("");

        try {
            const result = await verifyReviewAccess(
                accessToken,
                pin
            );
            
            navigate(
                result.ready
                    ? `/reviewer/reviews/${result.assignmentId}`
                    : "/reviewer/reviews",
                { replace: true }
            );

        } catch (error) {
            const message = axios.isAxiosError<{ error?: string }>(error)
                ? error.response?.data?.error
                : undefined;

            setError(message ?? "Failed to verify review access.");
        } finally {
            setLoading(false);
        }
    }

//==== RENDER ====//

    return (
        <main className="editor-page">
            <section className="editor-card review-access-page">
                <h1>Access Review</h1>

                <p>
                    Enter the six-digit PIN provided by your editor.
                </p>

                <form onSubmit={handleSubmit}>
                    <label htmlFor="review-pin">
                        Review PIN
                    </label>

                    <input
                        id="review-pin"
                        type="password"
                        inputMode="numeric"
                        maxLength={6}
                        value={pin}
                        required
                        disabled={loading}
                        placeholder="Enter PIN"
                        onChange={(event) =>
                            setPin(
                                event.target.value.replace(/\D/g, "")
                            )
                        }
                    />

                    <button
                        type="submit"
                        disabled={loading || pin.length !== 6}
                    >
                        {loading ? "Verifying..." : "Access Review"}
                    </button>
                </form>

                {error && (
                    <p className="error-message" role="alert">
                        {error}
                    </p>
                )}
            </section>
        </main>
    );
}

export default ReviewAccess;