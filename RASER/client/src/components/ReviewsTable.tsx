import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../api/axios";
import type { ReviewSummary } from "../types/reviews";

// Deadlines are stored as a calendar date at UTC midnight, so format in UTC
// (same as the editor's reviewer panel) to avoid shifting the day.
function formatDeadline(deadline: string | null) {
    if (!deadline) return "—";
    return new Date(deadline).toLocaleDateString(undefined, {
        dateStyle: "short",
        timeZone: "UTC",
    });
}

function formatCompletedDate(completedAt: string | null) {
    if (!completedAt) return "";
    return new Date(completedAt).toLocaleDateString(undefined, { dateStyle: "short" });
}

const reviewStatuses = {
    unverified: {
        label: "Awaiting PIN verification",
        action: "Open Review",
        canOpen: false,
    },
    completed: {
        label: "Completed",
        action: "View Review",
        canOpen: true,
    },
    withdrawn: {
        label: "Paper withdrawn",
        action: "Open Review",
        canOpen: false,
    },
    notReady: {
        label: "Not ready yet",
        action: "Open Review",
        canOpen: false,
    },
    inProgress: {
        label: "In progress",
        action: "Open Review",
        canOpen: true,
    },
};


// What the reviewer sees in the Status column and on the action button
function getStatus(review: ReviewSummary) {
    const conditions = {
        unverified: !review.accessVerified,
        completed: review.complete,
        withdrawn: review.paperStatus === "WITHDRAWN",
        notReady: review.total === 0,
        inProgress: true,
    };

    const status = (
        Object.keys(conditions) as (keyof typeof conditions)[]
    ).find(key => conditions[key]) ?? "inProgress";

    return {
        ...reviewStatuses[status],
        label: status === "completed"
            ? `Completed ${formatCompletedDate(review.completedAt)}`.trim()
            : reviewStatuses[status].label,
    };
}

function ReviewsTable() {
    const navigate = useNavigate();
    const [reviews, setReviews] = useState<ReviewSummary[]>([]);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let isCurrent = true;

        const loadReviews = async () => {
            try {
                const response = await api.get<ReviewSummary[]>("/reviews");
                if (!isCurrent) return;

                setReviews(response.data);
                setError(null);
            } catch (fetchError) {
                console.error("Failed to fetch reviews:", fetchError);
                if (isCurrent) setError("Failed to retrieve reviews.");
            } finally {
                if (isCurrent) setLoading(false);
            }
        };

        void loadReviews();

        return () => {
            isCurrent = false;
        };
    }, []);

    return (
        <section className="journal-list-section">
            {error && <p className="error-message" role="alert">{error}</p>}
            <table className="journal-table">
                <thead>
                    <tr>
                        <th scope="col">Paper</th>
                        <th scope="col">Deadline</th>
                        <th scope="col">Progress</th>
                        <th scope="col">Status</th>
                        <th scope="col">Actions</th>
                    </tr>
                </thead>
                <tbody>
                    {reviews.map((review) => {
                        const status = getStatus(review);
                        return (
                            <tr key={review.id}>
                                <td>{review.paperTitle}</td>
                                <td>{formatDeadline(review.deadline)}</td>
                                <td>{review.answered}/{review.total}</td>
                                <td>{status.label}</td>
                                <td className="journal-actions">
                                    <button
                                        type="button"
                                        disabled={!status.canOpen}
                                        onClick={() => navigate(`/reviewer/reviews/${review.id}`)}
                                    >
                                        {status.action}
                                    </button>
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
            {loading && <p className="journal-status-message">Loading reviews...</p>}
            {!loading && !error && reviews.length === 0 && (
                <p className="journal-status-message">Nothing to display. You have no assigned reviews.</p>
            )}
        </section>
    );
}

export default ReviewsTable;
