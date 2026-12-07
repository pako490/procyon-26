import { createContext, type ReactNode } from "react";
import { useCurrentUser } from "../hooks/useCurrentUser";

type UserContextType = ReturnType<typeof useCurrentUser>;

export const UserContext =
    createContext<UserContextType | null>(null);

export function UserProvider({ children }: { children: ReactNode }) {

    // Automatically synchronize the database user after authentication
    const currentUser = useCurrentUser(true);

    // Share user information with all child components
    return (
        <UserContext.Provider value={currentUser}>
            {children}
        </UserContext.Provider>
    );
}