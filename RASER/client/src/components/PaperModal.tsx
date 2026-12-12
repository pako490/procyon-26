import { useEffect, useState } from "react";
import axios from "axios";
import { useNavigate, useParams } from "react-router-dom";
import api from "../api/axios";
import ReviewerPanel, { type ReviewerAssignment } from "./ReviewerPanel";
import PaperRubricSelector from "./PaperRubricSelector";

export interface Paper {
    id: number;
    title: string;
    authors: string | null;
    status: "IN_REVIEW" | "WITHDRAWN";
    issueId: number;
    reviewerCount: number;
    rubricId: number | null;
}

interface PaperModalProps {
    paper: Paper;
    onWithdrawn: (paper: Paper) => void;
    onPaperClosed: (paper: Paper) => void;
    onClose: () => void;
    rubrics: { id: number; title: string }[];
    onRubricAssigned: (rubricId: number) => void;
}

function PaperModal({ paper, onWithdrawn, onPaperClosed, onClose, onRubricAssigned, rubrics}: PaperModalProps) {
    const navigate = useNavigate();
    const { journalId } = useParams();
    const [withdrawing, setWithdrawing] = useState(false);
    const [closingPaper, setClosingPaper] = useState(false);
    const [error, setError] = useState("");
    const [reviewers, setReviewers] = useState<ReviewerAssignment[]>([]);
    const [reviewerCount, setReviewerCount] = useState(paper.reviewerCount);
    const [loadingReviewers, setLoadingReviewers] = useState(true);
    const [reviewersError, setReviewersError] = useState("");

    const hasReviewers = reviewerCount > 0;
    const canClose = paper.status === "IN_REVIEW" && reviewers.length > 0 && reviewers.every((reviewer) => reviewer.complete);

    // refetch assignments when this modal opens or switches to another paper
    useEffect(() => {
        let active = true;

        api.get<ReviewerAssignment[]>(`/papers/${paper.id}/reviewers`)
            .then(({ data }) => {
                if (!active) return;
                setReviewers(data);
                setReviewerCount(data.length);
            })
            .catch((reviewersFetchError) => {
                console.error("Failed to load paper reviewers:", reviewersFetchError);
                if (active) setReviewersError("Failed to load reviewers.");
            })
            .finally(() => {
                if (active) setLoadingReviewers(false);
            });

        return () => { active = false; };
    }, [paper.id]);

    // escape closes the popup, unless a withdraw is in flight
    useEffect(() => {
        function handleKeyDown(event: KeyboardEvent) {
            if (event.key === "Escape" && !withdrawing) onClose();
        }
        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [withdrawing, onClose]);

    async function handleWithdraw() {
        setWithdrawing(true);
        setError("");
        try {
            await api.post(`/papers/${paper.id}/withdraw`);
            onWithdrawn(paper);
            onClose();
        } catch (withdrawError) {
            console.error("Failed to withdraw paper:", withdrawError);
            // the server explains why (e.g. reviewers were assigned since this loaded)
            const serverMessage = axios.isAxiosError(withdrawError)
                ? withdrawError.response?.data?.error
                : undefined;
            setError(serverMessage ?? "Could not withdraw this paper. Try again.");
            setWithdrawing(false);
        }
    }

    async function handleClosePaper() {
        setClosingPaper(true);
        setError("");
        
        try {
            await api.post(`/papers/${paper.id}/close`);
            onPaperClosed(paper);
            onClose();
        } catch (closeError) {
            console.error("Failed to close paper:", closeError);
            const serverMessage = axios.isAxiosError(closeError)
                ? closeError.response?.data?.error
                : undefined;
            setError(serverMessage ?? "Could not close this paper. Try again.");
            setClosingPaper(false);
        }
    }

    // Update modal state in setReviewers after the request so the table changes without extra API call to refetch
    async function handleAssignReviewer(input: { email: string; deadline: string; }) {
        const response = await api.post<ReviewerAssignment>(`/papers/${paper.id}/reviewers`, input);
        setReviewers((current) => [...current, response.data]);
        setReviewerCount((current) => current + 1);
    }

    async function handleUnassignReviewer(assignment: ReviewerAssignment) {
        await api.delete(`/papers/${paper.id}/reviewers/${assignment.id}`);
        setReviewers((current) => current.filter((reviewer) => reviewer.id !== assignment.id));
        setReviewerCount((current) => current - 1);
    }

    return (
        <div
            className="modal-backdrop"
            onClick={() => {
                if (!withdrawing) onClose();
            }}
        >
            <div
                className="modal modal--wide"
                role="dialog"
                aria-modal="true"
                aria-labelledby="paper-title"
                onClick={(event) => event.stopPropagation()}
            >
                <h2 id="paper-title">{paper.title}</h2>
                {paper.authors && <p className="modal-hint">By {paper.authors}</p>}

                <p>
                    Status: <strong>{paper.status === "IN_REVIEW" ? "In review" : "Withdrawn"}</strong>
                </p>
                <p>Reviewers assigned: {reviewerCount}</p>

                {paper.status === "IN_REVIEW" && (
                    <PaperRubricSelector
                        paperId={paper.id}
                        rubricId={paper.rubricId}
                        rubrics={rubrics}
                        onAssigned={onRubricAssigned}
                    />
                )}

                {loadingReviewers
                    ? <p className="modal-hint">Loading reviewers...</p>
                    : reviewersError
                        ? <p className="error-message" role="alert">
                            {reviewersError}
                        </p>
                        : paper.status === "IN_REVIEW" && (
                            <ReviewerPanel
                                rubricAssigned={paper.rubricId !== null}
                                reviewers={reviewers}
                                onAssign={handleAssignReviewer}
                                onUnassign={handleUnassignReviewer}
                                onViewReview={(assignment) => navigate(
                                    `/your-journals/${journalId}/papers/${paper.id}/reviews/${assignment.id}`,
                                )}
                            />
                        )}

                {hasReviewers && (
                    <p className="modal-hint">
                        A paper can only be withdrawn before reviewers are assigned.
                    </p>
                )}

                {error && (
                    <p className="error-message" role="alert">
                        {error}
                    </p>
                )}

                <div className="modal-actions">
                    <button type="button" disabled={withdrawing} onClick={onClose}>
                        Close Window
                    </button>
                    <button
                        type="button"
                        disabled={withdrawing || closingPaper || loadingReviewers || hasReviewers}
                        onClick={() => void handleWithdraw()}
                    >
                        {withdrawing ? "Withdrawing..." : "Withdraw"}
                    </button>
                    <button
                        type="button"
                        disabled={withdrawing || closingPaper || loadingReviewers || !canClose}
                        onClick={() => void handleClosePaper()}
                    >
                        {closingPaper ? "Closing..." : "Close Paper"}
                    </button>
                </div>
            </div>
        </div>
    );
}

export default PaperModal;
