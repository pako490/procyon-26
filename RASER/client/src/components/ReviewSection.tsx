import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import api from "../api/axios";
import { getApiErrorMessage } from "../api/errorMessage";
import ReviewEditor from "./ReviewEditor";
import type { ReviewQuestion, ReviewSection as ReviewSectionData } from "../types/reviews";
import "../App.css";

// "Section X of Y": the reviewer's answers for one section of the rubric.
function ReviewSection() {
    const { assignmentId, sectionId } = useParams();
    const navigate = useNavigate();
    const [section, setSection] = useState<ReviewSectionData | null>(null);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);

    // only one question can be edited at a time
    const [editingQuestionId, setEditingQuestionId] = useState<number | null>(null);

    useEffect(() => {
        let isCurrent = true;

        const loadSection = async () => {
            setLoading(true);
            setEditingQuestionId(null);
            try {
                const response = await api.get<ReviewSectionData>(
                    `/reviews/${assignmentId}/sections/${sectionId}`,
                );
                if (!isCurrent) return;

                setSection(response.data);
                setLoadError(null);
            } catch (error) {
                console.error("Failed to load review section:", error);
                if (isCurrent) setLoadError(getApiErrorMessage(error, "Failed to load section."));
            } finally {
                if (isCurrent) setLoading(false);
            }
        };

        void loadSection();

        return () => {
            isCurrent = false;
        };
    }, [assignmentId, sectionId]);

    function returnToSections() {
        navigate(`/reviewer/reviews/${assignmentId}`);
    }

    // Saves one answer, then updates that row in place with what the server stored.
    // Throws on failure so the editor can show the error and stay open.
    async function saveAnswer(question: ReviewQuestion, rating: number, explanation: string) {
        const response = await api.put<{ questionId: number; rating: number; explanation: string }>(
            `/reviews/${assignmentId}/answers/${question.id}`,
            { rating, explanation },
        );

        setSection((current) => current && {
            ...current,
            questions: current.questions.map((item) =>
                item.id === question.id
                    ? { ...item, rating: response.data.rating, explanation: response.data.explanation }
                    : item,
            ),
        });
        setEditingQuestionId(null);
    }

    if (loading) {
        return (
            <main className="editor-page">
                <section className="editor-card">Loading section...</section>
            </main>
        );
    }

    if (!section) {
        return (
            <main className="editor-page">
                <section className="editor-card">
                    <p className="error-message" role="alert">{loadError ?? "Section not found."}</p>
                    <button type="button" onClick={returnToSections}>Return to Sections</button>
                </section>
            </main>
        );
    }

    return (
        <main className="editor-page">
            <section className="editor-card">
                <header className="editor-page-header">
                    <div>
                        <h1>Section {section.sectionNumber} of {section.sectionCount}</h1>
                        <p className="review-subtitle">{section.heading}</p>
                    </div>
                    <button type="button" onClick={returnToSections}>
                        Return to Sections
                    </button>
                </header>

                <ul className="review-question-list">
                    {section.questions.map((question, index) => {
                        const label = `Q${index + 1}`;
                        const isEditing = editingQuestionId === question.id;

                        return (
                            <li key={question.id} className="review-question-row">
                                {isEditing ? (
                                    <>
                                        <p className="review-question-text">{label}: {question.question}</p>
                                        <ReviewEditor
                                            label={label}
                                            initialRating={question.rating}
                                            initialExplanation={question.explanation}
                                            onSave={(rating, explanation) =>
                                                saveAnswer(question, rating, explanation)}
                                            onCancel={() => setEditingQuestionId(null)}
                                        />
                                    </>
                                ) : (
                                    <div className="review-question-summary">
                                        <div className="review-question-heading">
                                            <strong>
                                                {label}: {question.rating === null ? "Blank" : `Rating ${question.rating}`}
                                            </strong>
                                            <span className="review-question-text">{question.question}</span>
                                        </div>
                                        <p className="review-question-explanation">
                                            Explanation: {question.explanation || "Blank."}
                                        </p>
                                        {!section.complete && (
                                            <button
                                                type="button"
                                                disabled={editingQuestionId !== null}
                                                onClick={() => setEditingQuestionId(question.id)}
                                            >
                                                Edit
                                            </button>
                                        )}
                                    </div>
                                )}
                            </li>
                        );
                    })}
                </ul>
            </section>
        </main>
    );
}

export default ReviewSection;