import { Navigate, Outlet } from "react-router-dom";
import {
    useCurrentUser,
    type UserRole,
} from "../hooks/useCurrentUser";

interface ProtectedRouteProps {
    allowedRoles?: UserRole[];
}

function ProtectedRoute({ allowedRoles }: ProtectedRouteProps) {
    const {
        role,
        isAuthenticated,
        authLoading,
        loadingUser,
        isSynced,
        error,
        syncUser,
    } = useCurrentUser(true);

    // Wait for Auth0 to finish initializing
    if (authLoading) {
        return <div>Authenticating...</div>;
    }

    // Redirect unauthenticated users to the homepage
    if (!isAuthenticated) {
        return <Navigate to="/" replace />;
    }

    // Handle errors retrieving the database user
    if (error) {
        return (
            <div>
                <p>Error retrieving user information: {error}</p>

                <button
                    onClick={() => void syncUser()}
                    disabled={loadingUser}
                >
                    {loadingUser ? "Synchronizing..." : "Retry"}
                </button>
            </div>
        );
    }

    // Wait for database synchronization to complete
    if (loadingUser || !isSynced) {
        return <div>Retrieving user information...</div>;
    }

    // Ensure the synchronized user has a database role
    if (!role) {
        return <div>User role not found.</div>;
    }

    // Verify that the user's role is allowed
    if (allowedRoles && !allowedRoles.includes(role)) {
        return (
            <div>
                <h2>Access Denied</h2>
                <p>You do not have permission to access this page.</p>

                <p>Current role: {role}</p>
                <p>Required roles: {allowedRoles.join(", ")}</p>
            </div>
        );
    }

    // Render the matching nested route after authorization
    return <Outlet />;
}

export default ProtectedRoute;