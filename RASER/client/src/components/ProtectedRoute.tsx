import { Navigate, Outlet } from "react-router-dom";
import { useUser } from "../hooks/useUser";
import type { UserRole } from "../hooks/useCurrentUser";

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
    } = useUser();

    // Wait for Auth0 to finish initializing
    if (authLoading) {
        return <div>Authenticating...</div>;
    }

    // Redirect unauthenticated users
    if (!isAuthenticated) {
        return <Navigate to="/" replace />;
    }

    // Handle database synchronization errors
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

    // Wait for database synchronization
    if (loadingUser || !isSynced) {
        return <div>Retrieving user information...</div>;
    }

    // Ensure the user has a database role
    if (!role) {
        return <div>User role not found.</div>;
    }

    // Verify the user's role is allowed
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

    // Render the authorized route
    return <Outlet />;
}

export default ProtectedRoute;