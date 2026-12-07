import { useAuth0 } from "@auth0/auth0-react";
import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import api from "../api/axios";

export type UserRole = "DESIGNER" | "EDITOR" | "REVIEWER";

export type DatabaseUser = {
    id: number;
    email: string;
    role: UserRole;
    auth0Id: string;
};

export function useCurrentUser(autoSync = false) {
    const {
        user,
        isAuthenticated,
        isLoading: authLoading,
    } = useAuth0();

    const [dbUser, setDbUser] =
        useState<DatabaseUser | null>(null);

    const [loadingUser, setLoadingUser] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const syncUser = useCallback(async () => {
        // Wait for Auth0 to authenticate the user
        if (authLoading || !isAuthenticated || !user?.sub) {
            return;
        }

        setLoadingUser(true);
        setError(null);

        try {
            console.log("[SYNC] Synchronizing database user");

            // ApiTokenProvider handles bearer token attachment
            const response = await api.post<DatabaseUser>(
                "/users/sync",
                undefined,
                {
                    timeout: 10000,
                }
            );

            if (response.data.auth0Id !== user.sub) {
                throw new Error(
                    "Database user does not match authenticated user"
                );
            }

            setDbUser(response.data);

            console.log("[SYNC] User synchronized successfully", {
                id: response.data.id,
                role: response.data.role,
            });

        } catch (err) {
            if (axios.isAxiosError(err)) {
                console.error("[SYNC] Request failed", {
                    status: err.response?.status,
                    response: err.response?.data,
                    message: err.message,
                });

                setError(
                    err.response
                        ? `User sync failed: ${err.response.status}`
                        : err.message
                );
            } else {
                console.error("[SYNC] Failed:", err);

                setError(
                    err instanceof Error
                        ? err.message
                        : "Failed to synchronize user"
                );
            }
        } finally {
            setLoadingUser(false);
        }
    }, [
        authLoading,
        isAuthenticated,
        user?.sub,
    ]);

    // Reset database state when authenticated identity changes
    useEffect(() => {
        setDbUser(null);
        setError(null);
    }, [isAuthenticated, user?.sub]);

    // Only synchronize automatically when explicitly enabled
    useEffect(() => {
        if (autoSync && !authLoading && isAuthenticated) {
            void syncUser();
        }
    }, [
        autoSync,
        authLoading,
        isAuthenticated,
        syncUser,
    ]);

    const isSynced =
        !authLoading &&
        isAuthenticated &&
        !!user?.sub &&
        dbUser !== null &&
        dbUser.auth0Id === user.sub;

    return {
        user,
        dbUser: isSynced ? dbUser : null,
        role: isSynced ? dbUser?.role ?? null : null,

        // Authentication state
        isAuthenticated,
        isLoading: authLoading || loadingUser,
        authLoading,

        // Database synchronization state
        loadingUser,
        isSynced,
        error,

        // Manual synchronization
        syncUser,
    };
}