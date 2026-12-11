import { Navigate } from "react-router-dom";
import { useUser } from "../hooks/useUser";

export default function AuthRedirect() {
    const {
        isAuthenticated,
        authLoading,
        loadingUser,
        isSynced,
        role,
        error,
        syncUser,
    } = useUser();

    // Wait for Auth0 to initialize
    if (authLoading) {
        return <div>Authenticating...</div>;
    }

    // Confirm the user is authenticated
    if (!isAuthenticated) {
        return <Navigate to="/" replace />;
    }

    // Handle database synchronization errors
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

    // Wait for database synchronization
    if (loadingUser || !isSynced) {
        return <div>Retrieving user information...</div>;
    }

    // Verify the user has a role
    if (!role) {
        return <div>User role cannot be found.</div>;
    }

    // Redirect based on the user's role
    switch (role) {
        case "DESIGNER":
            return <Navigate to="/your-rubrics" replace />;

        case "EDITOR":
            return <Navigate to="/your-journals" replace />;

        case "REVIEWER":
            return <Navigate to="/reviewer/reviews" replace />;

        default:
            return <div>Invalid user role.</div>;
    }
}