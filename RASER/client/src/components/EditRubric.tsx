import { Fragment, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import api from "../api/axios";
import QuestionModal from "./QuestionModal";
import RubricURL from "./RubricURL";

interface RubricQuestion {
    id: number;
    question: string;
    criteria: string;
    rating1Description: string;
    rating2Description: string;
    rating3Description: string;
    rating4Description: string;
    rating5Description: string;
}

interface RubricSection {
    id: number;
    heading: string;
    questions: RubricQuestion[];
}

interface Rubric {
    id: number;
    title: string;
    lowQualThreshold: number | null;
    highQualThreshold: number | null;
    sampleURL: string | null;
    publishDate: string | null;
    sections: RubricSection[];
}


type editable = "title" | "lowQualThreshold" | "highQualThreshold";

const rubricSectionHeadings = [
    "Introduction",
    "Materials and Sourcing",
    "Methodology and Reproducibility",
    "Replication, risk of bias and Statistics",
    "Reporting and Transparency",
];

function EditRubric() {
    const { rubricId } = useParams();
    const navigate = useNavigate();
    const [rubric, setRubric] = useState<Rubric | null>(null);
    const [title, setTitle] = useState("");
    const [lowQualThreshold, setLowQualThreshold] = useState("");
    const [highQualThreshold, setHighQualThreshold] = useState("");
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [deletingId, setDeletingId] = useState<number | null>(null);
    
    // section the Add Question popup is open for, null when closed
    const [addingToSection, setAddingToSection] = useState<{ id: number; heading: string } | null>(null);
    
    // question the Edit Question popup is open for, null when closed
    const [editingQuestion, setEditingQuestion] = useState<{
        question: RubricQuestion;
        sectionId: number;
        heading: string;
    } | null>(null);



    
    const [saveMessage, setSaveMessage] = useState("");
    const saving = useRef<Promise<void>>(Promise.resolve());

    // loads up the current rubric's info based on id
    useEffect(() => {
        // flag that looking at same rubric
        let isCurrent = true;
        const loadRubric = async () => {
            try {
                const response = await api.get<Rubric>(`/rubrics/${rubricId}`);
                if (!isCurrent) return;
                setRubric(response.data);
                setTitle(response.data.title);
                setLowQualThreshold(response.data.lowQualThreshold?.toString() ?? "");
                setHighQualThreshold(response.data.highQualThreshold?.toString() ?? "");
            } catch (error) {
                console.error("Failed to load rubric:", error);
                if (isCurrent) setLoadError("Failed to load this rubric.");
            } finally {
                if (isCurrent) setLoading(false);
            }
        };

        void loadRubric();
        // cleanup if we switch to diff rubric
        return () => {
            isCurrent = false;
        };
    }, [rubricId]);

    // computes max score by multiplying # of questions by 5
    const maxScore = (rubric?.sections ?? []).reduce(
        (total, section) => total + section.questions.length * 5,
        0,
    );

    // returns an error message if the threshold is invalid
    function validateThreshold(field: "lowQualThreshold" | "highQualThreshold", value: string) {
        const label = field === "lowQualThreshold" ? "Low" : "High";

        if (value.trim() === "") {
            return `${label} quality threshold is required.`;
        }

        const threshold = Number(value);

        if (threshold < 0) {
            return `${label} quality threshold cannot be less than 0.`;
        }
        if (lowQualThreshold > highQualThreshold) {
            return "Low quality threshold cannot exceed high quality threshold.";
        }
        if (field === "highQualThreshold" && threshold > maxScore) {
            return `High quality threshold cannot exceed the maximum score (${maxScore}).`;
        }
        return null;
    }

    // saving the editable fields
    function saveField(field: editable, value: string) {
        // validations for editing title and thresholds
        const error = field === "title"
            ? (value.trim() === "" ? "Title cannot be empty." : null)
            : validateThreshold(field, value);

        if (error) {
            setSaveMessage(error);
            return;
        }

        const patchValue = field === "title" ? value.trim() : Number(value);

        // edits applied in order
        saving.current = saving.current.then(async () => {
            setSaveMessage("Saving...");
            try {
                await api.post(`/rubrics/edit/${rubricId}`, { [field]: patchValue });
                setSaveMessage("Changes saved.");
            } catch (error) {
                console.error(`Failed to update rubric ${field}:`, error);
                setSaveMessage("Could not save this change. Try again.");
            }
        });
    }

    // return to list of rubrics
    async function returnToRubrics() {
        await saving.current;

        // title and thresholds must be set before leaving a draft
        if (!rubric?.publishDate) {
            const error =
                (title.trim() === "" ? "Title cannot be empty." : null) ??
                validateThreshold("lowQualThreshold", lowQualThreshold) ??
                validateThreshold("highQualThreshold", highQualThreshold);
            if (error) {
                setSaveMessage(error);
                return;
            }
        }

        navigate("/your-rubrics");
    }

    // if loading (still waiting on API request), display message
    if (loading) {
        return <main className="your-rubrics edit-rubric-page">Loading rubric...</main>;
    }

    // API request finished, and we either have rubric or we don't. If we don't, display load error
    if (!rubric) {
        return (
            <main className="your-rubrics edit-rubric-page">
                <p className="error-message" role="alert">
                    {loadError ?? "Rubric not found."}
                </p>
                <button type="button" onClick={() => void returnToRubrics()}>
                    Return to Rubrics
                </button>
            </main>
        );
    }


    const sectionsByHeading = new Map(
        rubric.sections.map((section) => [section.heading, section]),
    );

    const handleDelete = async (id: number) => {
        const confirmation = window.confirm(`Delete this question? Action cannot be undone.`);

        if (!confirmation) return;
        setDeletingId(id);
        
        try {
            await api.delete(`question/delete/${id}`);
            // refresh display by copying new states for rubric/section and
            // filtering questions whose id does not match the one that was just deleted
            setRubric((current) => current && ({
                ...current,
                sections: current.sections.map((section) => ({
                    ...section,
                    questions: section.questions.filter(
                        (question) => question.id !== id
                    ),
                })),
            }));

        } catch (error) {
            console.error(`Failed to delete question ${id}:`, error);
            setSaveMessage("Could not delete this question, try again.");
        } finally {
            setDeletingId(null);
        }
    }


    return (
        <main className="your-rubrics edit-rubric-page">
            <header className="edit-rubric-header">
                <div className="edit-rubric-title">
                    <label htmlFor="rubric-title">Rubric Name:</label>
                    <input
                        id="rubric-title"
                        type="text"
                        value={title}
                        disabled={Boolean(rubric.publishDate)}
                        onChange={(event) => {
                            setTitle(event.target.value);
                        }}
                        onBlur={(event) => saveField("title", event.target.value)}
                    />
                    <p><strong>Status:</strong> {rubric.publishDate ? "Published" : "Draft"}</p>
                    <RubricURL key={rubric.sampleURL} url={rubric.sampleURL} published={Boolean(rubric.publishDate)} />
                </div>
                <div className="edit-rubric-thresholds">
                    <label htmlFor="low-threshold">Low Quality Threshold:</label>
                    <input
                        id="low-threshold"
                        type="text"
                        value={lowQualThreshold}
                        disabled={Boolean(rubric.publishDate)}
                        onChange={(event) => {
                            setLowQualThreshold(event.target.value);
                        }}
                        onBlur={(event) => saveField("lowQualThreshold", event.target.value)}
                    />
                    <label htmlFor="high-threshold">High Quality Threshold:</label>
                    <input
                        id="high-threshold"
                        type="text"
                        placeholder={`0 to ${maxScore}`}
                        value={highQualThreshold}
                        disabled={Boolean(rubric.publishDate)}
                        onChange={(event) => {
                            setHighQualThreshold(event.target.value);
                        }}
                        onBlur={(event) => saveField("highQualThreshold", event.target.value)}
                    />
                </div>
                <button type="button" onClick={() => void returnToRubrics()}>
                    Return to Rubrics
                </button>
            </header>

            <p className="save-status">
                {saveMessage}
            </p>

            <table className="rubric-grid edit-rubric-sections">
                <colgroup>
                    <col className="col-question" />
                    <col className="col-criteria" />
                    <col className="col-actions" />
                </colgroup>
                <thead>
                    <tr>
                        <th>Question</th>
                        <th>Criteria</th>
                        <th>Actions</th>
                    </tr>
                </thead>
                <tbody>
                    {rubricSectionHeadings.map((heading, index) => {
                        const section = sectionsByHeading.get(heading);
                        return (
                            <Fragment key={heading}>
                                <tr className="rubric-section-heading">
                                    <th colSpan={3}>Section {index + 1}: {heading}</th>
                                </tr>
                                {section?.questions.map((question) => (
                                    <tr key={question.id}>
                                        <td>{question.question}</td>
                                        <td>{question.criteria}</td>
                                        <td>
                                            <button
                                                type="button"
                                                disabled={Boolean(rubric.publishDate)}
                                                onClick={() => {
                                                    if (section) {
                                                        setEditingQuestion({ question, sectionId: section.id, heading });
                                                    }
                                                }}
                                            >
                                                Edit
                                            </button>
                                            <button
                                                type="button"
                                                disabled={Boolean(rubric.publishDate)}
                                                onClick={() => void handleDelete(question.id)}
                                            >
                                                {deletingId === question.id ? "Deleting..." : "Delete"}
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                                <tr className="edit-rubric-add-question">
                                    <td colSpan={3}>
                                        <button
                                            type="button"
                                            disabled={Boolean(rubric.publishDate) || !section}
                                            onClick={() => {
                                                if (section) {
                                                    setAddingToSection({ id: section.id, heading });
                                                }
                                            }}
                                        >
                                            Add Question
                                        </button>
                                    </td>
                                </tr>
                            </Fragment>
                        );
                    })}
                </tbody>
            </table>

            {addingToSection && (
                <QuestionModal
                    sectionId={addingToSection.id}
                    sectionHeading={addingToSection.heading}
                    onSaved={(newQuestion) => {
                        // show the new row right away, no refetch needed
                        setRubric((current) => current && {
                            ...current,
                            sections: current.sections.map((section) =>
                                section.id === addingToSection.id
                                    ? { ...section, questions: [...section.questions, newQuestion] }
                                    : section,
                            ),
                        });
                    }}
                    onClose={() => setAddingToSection(null)}
                />
            )}

            {editingQuestion && (
                <QuestionModal
                    sectionId={editingQuestion.sectionId}
                    sectionHeading={editingQuestion.heading}
                    existingQuestion={editingQuestion.question}
                    onSaved={(updatedQuestion) => {
                        // swap the row in place, no refetch needed
                        setRubric((current) => current && {
                            ...current,
                            sections: current.sections.map((section) =>
                                section.id === editingQuestion.sectionId
                                    ? {
                                        ...section,
                                        questions: section.questions.map((existing) =>
                                            existing.id === updatedQuestion.id ? updatedQuestion : existing,
                                        ),
                                    }
                                    : section,
                            ),
                        });
                    }}
                    onClose={() => setEditingQuestion(null)}
                />
            )}
        </main>
    );
}

export default EditRubric;
