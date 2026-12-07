import { useAuth0 } from "@auth0/auth0-react";
import { useEffect, useRef } from "react";

export default function Logout() {
    const { logout, isLoading } = useAuth0();
    const logoutStarted = useRef(false);

    useEffect(() => {
        if (isLoading || logoutStarted.current) {
            return;
        }

        logoutStarted.current = true;

        void logout({
            logoutParams: {
                returnTo: window.location.origin,
            },
        });
    }, [logout, isLoading]);

    return <div>Logging out...</div>;
}