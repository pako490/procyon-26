import axios from "axios";

// Turns a failed API call into text for the user. Prefers the server's own
// message (e.g. "This review is already complete") over a generic one.
export function getApiErrorMessage(error: unknown, fallback = "The request failed. Try again.") {
    if (axios.isAxiosError<{ error?: string }>(error)) {
        return error.response?.data?.error ?? fallback;
    }
    return fallback;
}