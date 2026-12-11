import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import api from "../api/axios";
import { getApiErrorMessage } from "../api/errorMessage";
import type { ReviewResults as ReviewResultsData } from "../types/reviews";
import "../App.css";

function formatDate(value: string | null) {
    if (!value) return "—";
    return new Date(value).toLocaleDateString(undefined, { dateStyle: "short" });
}

function formatAnswerLine(answer: ReviewResultsData["sections"][number]["answers"][number]) {
    const rating = answer.rating === null ? "blank" : String(answer.rating);
    return answer.explanation
        ? `Q${answer.questionNumber} (${rating}): ${answer.explanation}`
        : `Q${answer.questionNumber} (${rating})`;
}

// Plain-text version of the results, used by Copy to clipboard
function buildClipboardText(results: ReviewResultsData) {
    const lines = [
        "Review Results",
        `Paper: ${results.paperTitle}`,
        `Review By: ${results.reviewerEmail}`,
        `Review Date: ${formatDate(results.completedAt)}`,
    ];

    for (const section of results.sections) {
        lines.push("", `Section ${section.sectionNumber}: ${section.heading}`);
        for (const answer of section.answers) {
            lines.push(formatAnswerLine(answer));
        }
    }

    return lines.join("\n");
}

// Read-only summary of a completed review.
function ReviewResults() {
    // The editor reaches this page from a paper (paperId in the route); a reviewer from their own review
    const { assignmentId, paperId, journalId } = useParams();
    const isEditorView = paperId !== undefined;
    const navigate = useNavigate();
    const [results, setResults] = useState<ReviewResultsData | null>(null);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "failed">("idle");
    const copyTimeout = useRef<number | undefined>(undefined);

    useEffect(() => {
        let isCurrent = true;

        const loadResults = async () => {
            try {
                const response = await api.get<ReviewResultsData>(
                    isEditorView
                        ? `/papers/${paperId}/reviewers/${assignmentId}/results`
                        : `/reviews/${assignmentId}/results`,
                );
                if (!isCurrent) return;

                setResults(response.data);
                setLoadError(null);
            } catch (error) {
                console.error("Failed to load review results:", error);
                if (isCurrent) setLoadError(getApiErrorMessage(error, "Failed to load review results."));
            } finally {
                if (isCurrent) setLoading(false);
            }
        };

        void loadResults();

        return () => {
            isCurrent = false;
            window.clearTimeout(copyTimeout.current);
        };
    }, [assignmentId, paperId, isEditorView]);

    function returnToReview() {
        navigate(isEditorView
            ? `/your-journals/${journalId}/dashboard`
            : `/reviewer/reviews/${assignmentId}`);
    }

    async function copyToClipboard() {
        if (!results) return;

        try {
            await navigator.clipboard.writeText(buildClipboardText(results));
            setCopyStatus("copied");
        } catch (error) {
            // clipboard access can be blocked by the browser
            console.error("Failed to copy results:", error);
            setCopyStatus("failed");
        }

        window.clearTimeout(copyTimeout.current);
        copyTimeout.current = window.setTimeout(() => setCopyStatus("idle"), 2000);
    }

    if (loading) {
        return (
            <main className="editor-page">
                <section className="editor-card">Loading results...</section>
            </main>
        );
    }

    if (!results) {
        return (
            <main className="editor-page">
                <section className="editor-card">
                    <p className="error-message" role="alert">{loadError ?? "Results not found."}</p>
                    <button type="button" onClick={returnToReview}>Return</button>
                </section>
            </main>
        );
    }

    return (
        <main className="editor-page">
            <section className="editor-card">
                <header className="editor-page-header">
                    <h1>Review Results</h1>
                    <button type="button" onClick={returnToReview}>Return</button>
                </header>

                <div className="review-meta">
                    <div>
                        <p>Paper: {results.paperTitle}</p>
                        <p>Review By: {results.reviewerEmail}</p>
                        <p>Review Date: {formatDate(results.completedAt)}</p>
                    </div>
                    <div className="review-meta-actions">
                        <button type="button" onClick={() => void copyToClipboard()}>
                            {copyStatus === "copied"
                                ? "Copied!"
                                : copyStatus === "failed"
                                    ? "Copy failed"
                                    : "Copy to clipboard"}
                        </button>
                    </div>
                </div>

                <div className="review-results-box" tabIndex={0} aria-label="Review answers">
                    {results.sections.map((section) => (
                        <div key={section.id} className="review-results-section">
                            <strong>Section {section.sectionNumber}: {section.heading}</strong>
                            {section.answers.map((answer) => (
                                <p key={answer.questionNumber}>{formatAnswerLine(answer)}</p>
                            ))}
                        </div>
                    ))}
                </div>
            </section>
        </main>
    );
}

export default ReviewResults;