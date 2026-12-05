import { Navigate } from "react-router-dom";
import { useCurrentUser } from "../hooks/useCurrentUser";

export default function AuthRedirect() {
    const {
        isAuthenticated,
        authLoading,
        loadingUser,
        isSynced,
        role,
        error,
    } = useCurrentUser(true);

    console.log("[AUTH REDIRECT]", {
        isAuthenticated,
        authLoading,
        loadingUser,
        isSynced,
        role,
        error,
    });

    // 1. Wait for Auth0 to initialize
    if (authLoading) {
        return <div>Authenticating...</div>;
    }

    // 2. Confirm the user is authenticated
    if (!isAuthenticated) {
        return <Navigate to="/" replace />;
    }

    // 3. Check for database synchronization errors
    if (error) {
        return <div>User synchronization failed: {error}</div>;
    }

    // 4. Wait for the database user
    if (loadingUser || !isSynced) {
        return <div>Retrieving user information...</div>;
    }

    // 5. Only check the role after synchronization
    if (!role) {
        return <div>User role cannot be found.</div>;
    }

    // 6. Redirect based on role
    switch (role) {
        case "DESIGNER":
            return <Navigate to="/your-rubrics" replace />;

        case "EDITOR":
            return <Navigate to="/your-journals" replace />;

        case "REVIEWER":
            return <div>Reviewer dashboard</div>;

        default:
            return <div>Invalid user role.</div>;
    }
}