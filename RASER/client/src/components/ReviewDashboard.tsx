import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import api from "../api/axios";
import { getApiErrorMessage } from "../api/errorMessage";
import CompleteReviewModal from "./CompleteReviewModal";
import type { ReviewDetail } from "../types/reviews";
import "../App.css";

function formatDate(value: string | null) {
    if (!value) return "—";
    return new Date(value).toLocaleDateString(undefined, { dateStyle: "short" });
}

// Review dashboard: paper details, progress per section, and the Complete Review action.
function ReviewDashboard() {
    const { assignmentId } = useParams();
    const navigate = useNavigate();
    const [review, setReview] = useState<ReviewDetail | null>(null);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [confirmingComplete, setConfirmingComplete] = useState(false);

    const loadReview = useCallback(async () => {
        try {
            const response = await api.get<ReviewDetail>(`/reviews/${assignmentId}`);
            setReview(response.data);
            setLoadError(null);
        } catch (error) {
            console.error("Failed to load review:", error);
            setLoadError(getApiErrorMessage(error, "Failed to load review."));
        } finally {
            setLoading(false);
        }
    }, [assignmentId]);

    useEffect(() => {
        void loadReview();
    }, [loadReview]);

    // Throws on failure so the modal can show the error and stay open
    async function completeReview() {
        await api.post(`/reviews/${assignmentId}/complete`);
        setConfirmingComplete(false);
        await loadReview();
    }

    function returnToReviews() {
        navigate("/reviewer/reviews");
    }

    if (loading) {
        return (
            <main className="editor-page">
                <section className="editor-card">Loading review...</section>
            </main>
        );
    }

    if (!review) {
        return (
            <main className="editor-page">
                <section className="editor-card">
                    <p className="error-message" role="alert">{loadError ?? "Review not found."}</p>
                    <button type="button" onClick={returnToReviews}>Back to My Reviews</button>
                </section>
            </main>
        );
    }

    const withdrawn = review.paper.status === "WITHDRAWN";
    const canComplete = review.readyToComplete && !review.complete && !withdrawn;

    let footerMessage = "Answer all sections and questions to complete review.";
    if (review.complete) {
        footerMessage = `Review completed ${formatDate(review.completedAt)}.`;
    } else if (withdrawn) {
        footerMessage = "This paper has been withdrawn. Answers can no longer be edited.";
    } else if (review.readyToComplete) {
        footerMessage = "Review ready to complete.";
    }

    return (
        <main className="editor-page">
            <section className="editor-card">
                <header className="editor-page-header">
                    <h1>Review: {review.paper.title}</h1>
                    {review.complete ? (
                        <button
                            type="button"
                            onClick={() => navigate(`/reviewer/reviews/${review.id}/results`)}
                        >
                            View Results
                        </button>
                    ) : (
                        <button
                            type="button"
                            disabled={!canComplete}
                            onClick={() => setConfirmingComplete(true)}
                        >
                            Complete Review
                        </button>
                    )}
                </header>

                <div className="review-meta">
                    <div>
                        <p>Authorship: {review.paper.authors ?? "—"}</p>
                        <p>Date Published: {formatDate(review.paper.datePublished)}</p>
                    </div>
                    <div className="review-meta-actions">
                        <button type="button" onClick={returnToReviews}>
                            Back to My Reviews
                        </button>
                        <button
                            type="button"
                            onClick={() => navigate(`/reviewer/reviews/${review.id}/rubric`)}
                        >
                            Access Rubric
                        </button>
                    </div>
                </div>

                <section className="journal-list-section">
                    <table className="journal-table">
                        <thead>
                            <tr>
                                <th scope="col">Section</th>
                                <th scope="col">Status</th>
                                <th scope="col">Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {review.sections.map((section, index) => {
                                const sectionDone = section.total > 0 && section.answered === section.total;
                                return (
                                    <tr
                                        key={section.id}
                                        className={sectionDone ? "review-section-done" : undefined}
                                    >
                                        <td>Section {index + 1}: {section.heading}</td>
                                        <td>{section.answered}/{section.total}</td>
                                        <td className="journal-actions">
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    navigate(`/reviewer/reviews/${review.id}/sections/${section.id}`)}
                                            >
                                                {review.complete ? "View" : "Open"}
                                            </button>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                    <p className="journal-status-message">{footerMessage}</p>
                </section>
            </section>

            {confirmingComplete && (
                <CompleteReviewModal
                    onConfirm={completeReview}
                    onCancel={() => setConfirmingComplete(false)}
                />
            )}
        </main>
    );
}

export default ReviewDashboard;