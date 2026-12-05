import { useAuth0 } from "@auth0/auth0-react";
import { useCallback, useEffect, useState } from "react";

export type UserRole = "DESIGNER" | "EDITOR" | "REVIEWER";

export type DatabaseUser = {
    id: number;
    email: string;
    name: string | null;
    role: UserRole;
    auth0Id: string;
};

export function useCurrentUser(autoSync = false) {
    const {
        user,
        isAuthenticated,
        isLoading: authLoading,
        getAccessTokenSilently,
    } = useAuth0();

    useEffect(() => {
        console.log("[AUTH STATE]", {
            isAuthenticated,
            authLoading,
            hasUser: !!user,
        });
    }, [isAuthenticated, authLoading, user]);

    const [dbUser, setDbUser] = useState<DatabaseUser | null>(null);
    const [loadingUser, setLoadingUser] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const syncUser = useCallback(async () => {
        // Do not communicate with AWS until Auth0 is ready
        if (authLoading || !isAuthenticated || !user?.sub) {
            return;
        }

        setLoadingUser(true);
        setError(null);

        try {
            console.log("[AUTH] Retrieving access token");

            const token = await getAccessTokenSilently();

            if (!token) {
                throw new Error("Auth0 did not return an access token");
            }

            const parts = token.split(".");

            if (parts.length === 3) {
                const payload = JSON.parse(
                    atob(parts[1].replace(/-/g, "+").replace(/_/g, "/"))
                );

                console.log("[TOKEN DETAILS]", {
                    issuer: payload.iss,
                    audience: payload.aud,
                    hasSubject: !!payload.sub,
                    scope: payload.scope,
                    expires: new Date(payload.exp * 1000),
                });
            } else {
                console.error("[TOKEN] Not a signed JWT");
            }

            console.log("[AUTH] Access token retrieved");

            const baseURL = import.meta.env.PROD
                ? "/api"
                : import.meta.env.VITE_API_URL;

            console.log("[SYNC] Synchronizing database user");

            const response = await fetch(
                `${baseURL}/users/sync`,
                {
                    method: "POST",
                    headers: {
                        Authorization: `Bearer ${token}`,
                    },
                    signal: AbortSignal.timeout(10000),
                }
            );

            console.log("[SYNC] Response received", {
                status: response.status,
                statusText: response.statusText,
                body: await response.clone().text(),
            });

            if (!response.ok) {
                throw new Error(
                    `User sync failed: ${response.status}`
                );
            }

            const data: DatabaseUser = await response.json();

            console.log("[SYNC RESULT]", {
                id: data.id,
                role: data.role,
                hasAuth0Id: !!data.auth0Id,
            });

            setDbUser(data);

            console.log("[SYNC] User synchronized successfully");

        } catch (err) {
            console.error("[SYNC] Failed:", err);

            setError(
                err instanceof Error
                    ? err.message
                    : "Failed to synchronize user"
            );
        } finally {
            setLoadingUser(false);
        }
    }, [
        authLoading,
        isAuthenticated,
        user?.sub,
        getAccessTokenSilently,
    ]);

    // Reset database state when the authenticated identity changes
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

    return {
        user,
        dbUser,
        role: dbUser?.role ?? null,

        // Auth0 authentication state
        isAuthenticated,
        isLoading: authLoading,
        authLoading,

        // Database synchronization state
        loadingUser,
        isSynced: dbUser !== null && dbUser.auth0Id === user?.sub,
        error,

        // Manual synchronization
        syncUser,
    };
}