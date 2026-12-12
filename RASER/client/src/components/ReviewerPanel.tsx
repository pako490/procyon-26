import { useState } from "react";
import type { FormEvent } from "react";
import axios from "axios";
import GenerateReviewAccess from "./GenerateReviewAccess";

// These fields describe a paper-to-reviewer assignment, not the reviewer account.
export interface ReviewerAssignment {
    id: number;
    reviewerName: string;
    reviewerEmail: string;
    deadline: string | null;
    complete: boolean;
}

export interface AssignReviewerInput {
    email: string;
    deadline: string;
}

interface ReviewerPanelProps {
    reviewers: ReviewerAssignment[];

    // When provided, the form can assign reviewers. Reject to show an error.
    onAssign?: (input: AssignReviewerInput) => Promise<void>;

    // When provided, the row can be unassigned. Reject to show an error.
    onUnassign?: (assignment: ReviewerAssignment) => Promise<void>;

    // Opens a completed review when review viewing is implemented.
    onViewReview?: (assignment: ReviewerAssignment) => void;

    rubricAssigned: boolean;
}

function formatDeadline(deadline: string | null) {
    if (!deadline) return "—";
    return new Date(deadline).toLocaleDateString(undefined, {
        dateStyle: "short",
        timeZone: "UTC",
    });
}

function getErrorMessage(error: unknown) {
    if (axios.isAxiosError<{ error?: string }>(error)) {
        return error.response?.data?.error ?? "The request failed. Try again.";
    }
    return "The request failed. Try again.";
}

function ReviewerPanel({ reviewers, onAssign, onUnassign, onViewReview, rubricAssigned }: ReviewerPanelProps) {
    const [updating, setUpdating] = useState(false);
    const [error, setError] = useState("");
    const canAssign = onAssign !== undefined;

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!onAssign) return;

        const form = event.currentTarget;
        const formData = new FormData(form);
        const email = String(formData.get("reviewer-email") ?? "").trim();
        const deadline = String(formData.get("reviewer-deadline") ?? "");

        setUpdating(true);
        setError("");
        try {
            await onAssign({ email, deadline });
            form.reset();
        } catch (assignError) {
            console.error("Failed to assign reviewer:", assignError);
            setError(getErrorMessage(assignError));
        } finally {
            setUpdating(false);
        }
    }

    async function handleUnassign(reviewer: ReviewerAssignment) {
        if (!onUnassign) return;

        setUpdating(true);
        setError("");
        try {
            await onUnassign(reviewer);
        } catch (unassignError) {
            console.error("Failed to unassign reviewer:", unassignError);
            setError(getErrorMessage(unassignError));
        } finally {
            setUpdating(false);
        }
    }

    return (
        <section className="reviewer-panel" aria-label="Reviewers">
            <h3>Reviewers</h3>
            {!rubricAssigned && (
                <p className="modal-hint">
                    Assign a rubric to this paper before reviewers can begin.
                </p>
            )}
            <form className="reviewer-form" onSubmit={(event) => void handleSubmit(event)}>
                <label className="visually-hidden" htmlFor="reviewer-email">Reviewer email</label>
                <input
                    id="reviewer-email"
                    name="reviewer-email"
                    type="email"
                    required
                    disabled={!canAssign || updating}
                    placeholder="Reviewer email"
                />
                <label className="visually-hidden" htmlFor="reviewer-deadline">Review deadline</label>
                <input
                    id="reviewer-deadline"
                    name="reviewer-deadline"
                    type="date"
                    required
                    disabled={!canAssign || updating}
                    aria-label="Review deadline"
                />
                <button type="submit" disabled={!canAssign || updating}>
                    {updating ? "Saving..." : "Assign"}
                </button>
            </form>

            {error && <p className="error-message" role="alert">{error}</p>}

            <table className="reviewer-table">
                <thead>
                    <tr>
                        <th scope="col">Assigned Reviewer</th>
                        <th scope="col">Deadline</th>
                        <th scope="col">Status</th>
                        <th scope="col">Review</th>
                        <th scope="col">Rubric Access</th>
                        <th scope="col">Actions</th>
                    </tr>
                </thead>
                <tbody>
                    {reviewers.map((reviewer) => (
                        <tr key={reviewer.id}>
                            <td>
                                {reviewer.reviewerName === reviewer.reviewerEmail
                                    ? reviewer.reviewerEmail
                                    : (
                                        <>
                                            {reviewer.reviewerName}
                                            <br />
                                            <span className="modal-hint">
                                                {reviewer.reviewerEmail}
                                            </span>
                                        </>
                                    )}
                            </td>

                            <td>{formatDeadline(reviewer.deadline)}</td>

                            <td>{reviewer.complete ? "Complete" : "Pending"}</td>

                            <td>
                                {reviewer.complete ? (
                                    <button
                                        type="button"
                                        disabled={!onViewReview || updating}
                                        onClick={() => onViewReview?.(reviewer)}
                                    >
                                        View
                                    </button>
                                ) : "—"}
                            </td>

                            <td>
                                {reviewer.complete ? "—" : (
                                    <GenerateReviewAccess
                                        assignmentId={reviewer.id}
                                        disabled={updating}
                                    />
                                )}
                            </td>

                            <td>
                                <button
                                    type="button"
                                    disabled={!onUnassign || updating}
                                    onClick={() => void handleUnassign(reviewer)}
                                >
                                    Unassign
                                </button>
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
            {reviewers.length === 0 && (
                <p className="modal-hint reviewer-empty">Nothing to display. Assign a reviewer to get started.</p>
            )}
        </section>
    );
}

export default ReviewerPanel;
