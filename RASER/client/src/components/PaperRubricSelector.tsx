import { useEffect, useState } from "react";
import { assignPaperRubric } from "../api/papers";
import { getApiErrorMessage } from "../api/errorMessage";

interface RubricOption {
    id: number;
    title: string;
}

interface PaperRubricSelectorProps {
    paperId: number;
    rubricId: number | null;
    rubrics: RubricOption[];
    onAssigned: (rubricId: number) => void;
}

function PaperRubricSelector({
    paperId,
    rubricId,
    rubrics,
    onAssigned,
}: PaperRubricSelectorProps) {
    const [selected, setSelected] = useState(
        rubricId === null ? "" : String(rubricId)
    );

    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");

    useEffect(() => {
        setSelected(rubricId === null ? "" : String(rubricId));
    }, [paperId, rubricId]);

    async function handleAssign() {
        if (!selected) return;

        setSaving(true);
        setError("");

        try {
            const result = await assignPaperRubric(
                paperId,
                Number(selected)
            );

            onAssigned(result.rubricId);
        } catch (error) {
            setError(
                getApiErrorMessage(error, "Failed to assign rubric.")
            );
        } finally {
            setSaving(false);
        }
    }

    return (
        <section className="paper-rubric-section">
            <h3>Assigned Rubric</h3>

            <select
                value={selected}
                disabled={saving}
                onChange={event => setSelected(event.target.value)}
            >
                <option value="">Select a rubric</option>

                {rubrics.map(rubric => (
                    <option key={rubric.id} value={rubric.id}>
                        {rubric.title}
                    </option>
                ))}
            </select>

            <button
                type="button"
                disabled={
                    saving ||
                    !selected ||
                    Number(selected) === rubricId
                }
                onClick={() => void handleAssign()}
            >
                {saving ? "Assigning..." : "Assign Rubric"}
            </button>

            {error && (
                <p className="error-message">{error}</p>
            )}

            {rubrics.length === 0 && (
                <p>No rubrics assigned to this journal.</p>
            )}
        </section>
    );
}

export default PaperRubricSelector;