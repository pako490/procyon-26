import { useEffect } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useUser } from "../hooks/useUser";

export default function AuthRedirect() {
    const location = useLocation();

    const {
        isAuthenticated,
        authLoading,
        loadingUser,
        isSynced,
        role,
        error,
        syncUser,
    } = useUser();

    const returnTo = (
        location.state as { returnTo?: string } | null
    )?.returnTo ?? sessionStorage.getItem("reviewReturnTo");

    const validReviewPath =
        typeof returnTo === "string" &&
        /^\/reviewer\/access\/[A-Za-z0-9_-]{32}$/.test(returnTo);

    //==== CLEAR INVITATION AFTER SYNCHRONIZATION ====//

    useEffect(() => {
        if (
            isAuthenticated &&
            isSynced &&
            !authLoading &&
            !loadingUser &&
            !error &&
            role
        ) {
            sessionStorage.removeItem("reviewReturnTo");
        }
    }, [
        isAuthenticated,
        isSynced,
        authLoading,
        loadingUser,
        error,
        role,
    ]);

    //==== AUTHENTICATION CHECKS ====//

    if (authLoading) {
        return <div>Authenticating...</div>;
    }

    if (!isAuthenticated) {
        return <Navigate to="/" replace />;
    }

    if (error) {
        return (
            <div>
                <p>User synchronization failed: {error}</p>

                <button
                    onClick={() => void syncUser()}
                    disabled={loadingUser}
                >
                    {loadingUser ? "Synchronizing..." : "Retry"}
                </button>
            </div>
        );
    }

    if (loadingUser || !isSynced) {
        return <div>Retrieving user information...</div>;
    }

    if (!role) {
        return <div>User role cannot be found.</div>;
    }

    //==== ROLE REDIRECTION ====//

    switch (role) {
        case "DESIGNER":
            return <Navigate to="/your-rubrics" replace />;

        case "EDITOR":
            return <Navigate to="/your-journals" replace />;

        case "REVIEWER":
            return (
                <Navigate
                    to={validReviewPath ? returnTo! : "/reviewer/reviews"}
                    replace
                />
            );

        default:
            return <div>Invalid user role.</div>;
    }
}