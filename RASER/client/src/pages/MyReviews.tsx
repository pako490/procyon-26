import ReviewsTable from "../components/ReviewsTable";
import LogoutButton from "../components/LogoutButton";
import "../App.css";

// Reviewer landing page. Uses the same card layout as the editor's "Your Journals".
function MyReviews() {
    return (
        <main className="editor-page">
            <section className="editor-card">
                <header className="editor-page-header">
                    <h1>My Reviews</h1>
                    <LogoutButton />
                </header>

                <ReviewsTable />
            </section>
        </main>
    );
}

export default MyReviews;
