import { useEffect } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth0 } from "@auth0/auth0-react";
import "../App.css";
import LoginButton from "../components/LoginButton";

function ReviewerLogin() {
    const { isAuthenticated, isLoading } = useAuth0();
    const location = useLocation();

    const returnTo = (
        location.state as { returnTo?: string } | null
    )?.returnTo;

    //==== PRESERVE REVIEW INVITATION ====//

    useEffect(() => {
        if (
            returnTo &&
            /^\/reviewer\/access\/[A-Za-z0-9_-]{32}$/.test(returnTo)
        ) {
            sessionStorage.setItem("reviewReturnTo", returnTo);
        }
    }, [returnTo]);

    if (isLoading) {
        return <div>Loading...</div>;
    }

    if (isAuthenticated) {
        return (
            <Navigate
                to="/auth-redirect"
                state={{ returnTo }}
                replace
            />
        );
    }

    return (
        <main className="designer-login">
            <section className="login-section">
                <h1>Welcome, Reviewer</h1>

                {returnTo && (
                    <p>
                        Log in to access your assigned review.
                    </p>
                )}

                <LoginButton />
            </section>
        </main>
    );
}

export default ReviewerLogin;