import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import api from "../api/axios";
import PaperModal, { type Paper } from "./PaperModal";
import "../App.css";

interface Journal {
    id: number;
    name: string;
}

interface Rubric {
    id: number;
    title: string;
    publishDate: string;
    assignedToJournal: boolean;
}

interface Issue {
    id: number;
    volumeNumber: number;
    issueNumber: number;
    journalId: number;
}

type RubricView = "assigned" | "published";

function JournalDashboard() {
    const { journalId } = useParams();
    const navigate = useNavigate();
    const [journal, setJournal] = useState<Journal | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [rubrics, setRubrics] = useState<Rubric[]>([]);
    const [view, setView] = useState<RubricView>("assigned");
    const [rubricsError, setRubricsError] = useState<string | null>(null);
    const [rubricsLoading, setRubricsLoading] = useState(true);
    const [updatingAssignmentId, setUpdatingAssignmentId] = useState<number | null>(null);
    const [issues, setIssues] = useState<Issue[]>([]);
    const [issuesError, setIssuesError] = useState<string | null>(null);
    const [issuesSuccess, setIssuesSuccess] = useState<string | null>(null);
    const [papersByIssue, setPapersByIssue] = useState<Record<number, Paper[]>>({});
    const [selectedPaper, setSelectedPaper] = useState<Paper | null>(null);

    const fetchRubrics = useCallback(async (selectedView: RubricView) => {
        if (!journalId) {
            setRubricsError("Invalid journal.");
            setRubricsLoading(false);
            return;
        }

        setRubricsLoading(true);

        try {
            const response = await api.get<Rubric[]>(
                `/journals/${journalId}/rubrics`,
                { params: { view: selectedView } },
            );

            console.log("HTTP Status:", response.status);
            console.log("Received rubrics:", response.data);

            setRubrics(response.data);
            setRubricsError(null);
        } catch (fetchError) {
            console.error("Failed to fetch journal rubrics:", fetchError);
            setRubricsError("Failed to load rubrics.");
        } finally {
            setRubricsLoading(false);
        }
    }, [journalId]);

    const refreshRubrics = useCallback(
        () => fetchRubrics(view),
        [fetchRubrics, view],
    );

    const handleAssign = async (rubricId: number) => {
        if (!journalId) return;

        setUpdatingAssignmentId(rubricId);
        setRubricsError(null);
        try {
            await api.post(`/journals/${journalId}/assign-rubric/${rubricId}`);
            await refreshRubrics();
        } catch (assignError) {
            console.error(`Failed to assign rubric ${rubricId}:`, assignError);
            setRubricsError("Could not assign the rubric to this journal.");
        } finally {
            setUpdatingAssignmentId(null);
        }
    };

    const handleUnassign = async (rubricId: number) => {
        if (!journalId) return;

        setUpdatingAssignmentId(rubricId);
        setRubricsError(null);
        try {
            await api.delete(`/journals/${journalId}/unassign-rubric/${rubricId}`);
            await refreshRubrics();
        } catch (unassignError) {
            console.error(`Failed to unassign rubric ${rubricId}:`, unassignError);
            setRubricsError("Could not unassign the rubric from this journal.");
        } finally {
            setUpdatingAssignmentId(null);
        }
    };

    const fetchPapers = useCallback(async (issueId: number) => {
        try {
            const response = await api.get<Paper[]>(`/papers/issue/${issueId}`);
            // withdrawn papers are no longer shown on the dashboard
            const inReview = response.data.filter((paper) => paper.status === "IN_REVIEW");
            setPapersByIssue((current) => ({ ...current, [issueId]: inReview }));
        } catch (fetchError) {
            console.error(`Failed to load papers for issue ${issueId}:`, fetchError);
            setIssuesError("Failed to load papers.");
        }
    }, []);

    const fetchIssues = useCallback(async () => {
        if (!journalId) return;

        try {
            const response = await api.get<Issue[]>(`/issues/${journalId}`);
            setIssues(response.data);
            await Promise.all(response.data.map((issue) => fetchPapers(issue.id)));
        } catch (fetchError) {
            console.error("Failed to load issues:", fetchError);
            setIssuesError("Failed to load issues.");
        }
    }, [journalId, fetchPapers]);

    const handleAddPaper = async (evt: React.FormEvent<HTMLFormElement>, issueId: number) => {
        evt.preventDefault();
        setIssuesError(null);
        setIssuesSuccess(null);

        const form = evt.currentTarget;
        const title = String(new FormData(form).get("paper-title") ?? "").trim();

        if (!title) {
            setIssuesError("A paper name is required.");
            return;
        }

        try {
            await api.post("/papers/add", { issueId, title });
            form.reset();
            setIssuesSuccess(`Added paper "${title}".`);
            await fetchPapers(issueId);
        } catch (error) {
            console.error("Failed to add paper:", error);
            setIssuesError("Failed to add paper.");
        }
    };

    const handlePaperWithdrawn = async (paper: Paper) => {
        setIssuesError(null);
        setIssuesSuccess(`Withdrew paper "${paper.title}".`);
        await fetchPapers(paper.issueId);
    };

    const handlePaperClosed = async (paper: Paper) => {
        setIssuesError(null);
        setIssuesSuccess(`Closed paper "${paper.title}".`);
        await fetchPapers(paper.issueId);
    };

    const handleAddIssue = async (evt: React.FormEvent<HTMLFormElement>) => {
        evt.preventDefault();
        setIssuesError(null);
        setIssuesSuccess(null);

        if (!journalId) return;

        const form = evt.currentTarget;
        const formData = new FormData(form);
        const volumeNumber = Number(formData.get("issue-volume"));
        const issueNumber = Number(formData.get("issue-number"));

        if (
            !Number.isInteger(volumeNumber) || volumeNumber <= 0 ||
            !Number.isInteger(issueNumber) || issueNumber <= 0
        ) {
            setIssuesError("Volume and issue number must be positive whole numbers.");
            return;
        }

        try {
            await api.post("/issues/add", {
                journalId: Number(journalId),
                volumeNumber,
                issueNumber,
            });

            form.reset();
            setIssuesSuccess(`Added Volume ${volumeNumber}, Issue ${issueNumber}.`);
            await fetchIssues();
        } catch (error) {
            console.error("Failed to add issue:", error);
            setIssuesError("Failed to add issue.");
        }
    };

    const handleDeleteIssue = async (issueId: number) => {
        setIssuesError(null);
        setIssuesSuccess(null);
        
        try {
            await api.delete(`/issues/${issueId}`);
            await fetchIssues();
        } catch (error) {
            console.error(`Failed to delete issue ${issueId}:`, error);
            setIssuesError("Failed to delete issue.");
        }
    };

    useEffect(() => {
        let active = true;
        const loadJournal = async () => {
            if (!journalId) {
                setError("Invalid journal.");
                setLoading(false);
                return;
            }

            try {
                const response = await api.get<Journal>(`/journals/dashboard/${journalId}`);
                if (active) {
                    setJournal(response.data);
                    setError(null);
                }
            } catch (fetchError) {
                console.error("Failed to fetch journal dashboard:", fetchError);
                if (active) setError("Failed to load journal dashboard.");
            } finally {
                if (active) setLoading(false);
            }
        };

        void loadJournal();
        return () => { active = false; };
    }, [journalId]);

    useEffect(() => {
        void fetchIssues();
    }, [fetchIssues]);

    useEffect(() => {
        void fetchRubrics(view);
    }, [fetchRubrics, view]);

    return (
        <main className="editor-page">
            <section className="editor-card journal-dashboard">
                <header className="editor-page-header">
                    <h1>{journal ? `${journal.name} Dashboard` : "Journal Dashboard"}</h1>
                    <button type="button" className="secondary-button" onClick={() => navigate("/your-journals")}>
                        Return to All Journals
                    </button>
                </header>

                {loading && <p className="journal-status-message">Loading journal...</p>}
                {error && <p className="error-message" role="alert">{error}</p>}

                {!loading && journal && (
                    <>
                        <form className="issue-form" onSubmit={(event) => void handleAddIssue(event)}>
                            <label className="visually-hidden" htmlFor="issue-volume">Issue volume number</label>
                            <input id="issue-volume" name="issue-volume" type="number" min="1" step="1" required placeholder="Enter Issue Volume Number" />
                            <label className="visually-hidden" htmlFor="issue-number">Issue number</label>
                            <input id="issue-number" name="issue-number" type="number" min="1" step="1" required placeholder="Enter Issue Number" />
                            <button type="submit">Add Issue</button>
                        </form>

                        {issuesError && <p className="error-message" role="alert">{issuesError}</p>}
                        {issuesSuccess && <p className="journal-status-message" role="status">{issuesSuccess}</p>}

                        <table className="journal-table issue-table">
                            <thead>
                                <tr>
                                    <th scope="col">Issue</th>
                                    <th scope="col">Issue Actions</th>
                                    <th scope="col">Papers</th>
                                    <th scope="col">Paper Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {issues.map((issue) => (
                                    <tr key={issue.id}>
                                        <td>Volume {issue.volumeNumber}, Issue {issue.issueNumber}</td>
                                        <td>
                                            <button
                                                type="button"
                                                className="action-button"
                                                onClick={() => void handleDeleteIssue(issue.id)}
                                            >
                                                Delete Issue
                                            </button>
                                            <form
                                                className="paper-form"
                                                onSubmit={(event) => void handleAddPaper(event, issue.id)}
                                            >
                                                <label className="visually-hidden" htmlFor={`paper-title-${issue.id}`}>
                                                    Paper name
                                                </label>
                                                <input
                                                    id={`paper-title-${issue.id}`}
                                                    name="paper-title"
                                                    type="text"
                                                    required
                                                    placeholder="Enter Paper Name"
                                                />
                                                <button type="submit" className="action-button">Add Paper</button>
                                            </form>
                                        </td>
                                        <td>
                                            {(papersByIssue[issue.id] ?? []).length === 0 ? (
                                                <span className="journal-status-message">Add a paper to get started.</span>
                                            ) : (
                                                <ul className="paper-list">
                                                    {papersByIssue[issue.id].map((paper) => (
                                                        <li key={paper.id}>{paper.title}</li>
                                                    ))}
                                                </ul>
                                            )}
                                        </td>
                                        <td>
                                            <ul className="paper-list">
                                                {(papersByIssue[issue.id] ?? []).map((paper) => (
                                                    <li key={paper.id}>
                                                        <button
                                                            type="button"
                                                            className="action-button"
                                                            onClick={() => setSelectedPaper(paper)}
                                                        >
                                                            View Details
                                                        </button>
                                                    </li>
                                                ))}
                                            </ul>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                        {issues.length === 0 && (
                            <p className="journal-status-message">Nothing to display. Add an issue to get started.</p>
                        )}

                        {/* Rendering for rubrics table */}

                        <section className="rubrics-list-section">
                            <h2>Journal Rubrics</h2>
                            <div className="rubrics-table-controls">
                                <div className="rubrics-view-slider" role="group" aria-label="Rubric view">
                                    <button
                                        type="button"
                                        className={view === "assigned" ? "active" : ""}
                                        aria-pressed={view === "assigned"}
                                        onClick={() => setView("assigned")}
                                    >
                                        Assigned Rubrics
                                    </button>
                                    <button
                                        type="button"
                                        className={view === "published" ? "active" : ""}
                                        aria-pressed={view === "published"}
                                        onClick={() => setView("published")}
                                    >
                                        Published Rubrics
                                    </button>
                                </div>
                                <button
                                    type="button"
                                    className="refresh-button"
                                    onClick={() => void refreshRubrics()}
                                    disabled={rubricsLoading}
                                >
                                    {rubricsLoading ? "Refreshing..." : "Refresh"}
                                </button>
                            </div>

                            {rubricsError && <p className="error-message" role="alert">{rubricsError}</p>}

                            <table className="rubrics-table">
                                <thead>
                                    <tr>
                                        <th>Title</th>
                                        <th>Status</th>
                                        <th>Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {rubrics.map((rubric) => (
                                        <tr key={rubric.id}>
                                            <td>{rubric.title}</td>
                                            <td>{rubric.assignedToJournal? (
                                                <span> Assigned </span>) : (<span> Unassigned</span>)}</td>
                                            <td>
                                                <button
                                                    type="button"
                                                    onClick={() => navigate(
                                                        `/your-rubrics/${rubric.id}/view`,
                                                        { state: { returnTo: `/your-journals/${journalId}/dashboard` } },
                                                    )}
                                                    className="action-button"
                                                >
                                                    View Rubric
                                                </button>
                                                {rubric.assignedToJournal ? (
                                                     <button
                                                        type="button"
                                                        onClick={() => void handleUnassign(rubric.id)}
                                                        className="action-button"
                                                        disabled={updatingAssignmentId !== null}
                                                    >
                                                        {updatingAssignmentId === rubric.id ? "Unassigning..." : "Unassign"}
                                                    </button>
                                                ) : (
                                                    <button
                                                        type="button"
                                                        onClick={() => void handleAssign(rubric.id)}
                                                        className="action-button"
                                                        disabled={updatingAssignmentId !== null}
                                                    >
                                                        {updatingAssignmentId === rubric.id ? "Assigning..." : "Assign"}
                                                    </button>
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>

                            {rubricsLoading && <p>Loading rubrics...</p>}
                            {!rubricsLoading && !rubricsError && rubrics.length === 0 && (
                                <p className="no-rubrics-message">
                                    {view === "assigned"
                                        ? "No published rubrics have been assigned to this journal."
                                        : "No published rubrics to display."}
                                </p>
                            )}
                        </section>
                    </>
                )}
            </section>

            {selectedPaper && (
                <PaperModal
                paper={selectedPaper}
                rubrics={rubrics.filter(r => r.assignedToJournal)}
                onRubricAssigned={(rubricId) => {
                    setSelectedPaper(current =>
                        current ? { ...current, rubricId } : current
                    );
        
                    void fetchPapers(selectedPaper.issueId);
                }}
                onWithdrawn={(paper) => void handlePaperWithdrawn(paper)}
                onPaperClosed={(paper) => void handlePaperClosed(paper)}
                onClose={() => setSelectedPaper(null)}
                />
            )}
        </main>
    );
}

export default JournalDashboard;