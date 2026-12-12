import { useState } from "react";

interface RubricURLProps {
    url: string | null;
    published?: boolean;
}

function RubricURL({ url, published = true }: RubricURLProps) {
    const [copied, setCopied] = useState(false);
    const [error, setError] = useState<string | null>(null);

    //==== COPY URL ====//

    const handleCopy = async () => {
        if (!url) return;

        try {
            await navigator.clipboard.writeText(url);
            setCopied(true);
            setError(null);
        } catch (error) {
            console.error("Failed to copy URL:", error);
            setCopied(false);
            setError("Failed to copy URL.");
        }
    };

    //==== RENDER ====//

    return (
        <div className="rubric-url">
            <strong>URL: </strong>

            {url ? (
                <>
                    <a
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                    >
                        {url}
                    </a>

                    <button
                        type="button"
                        className="action-button"
                        onClick={() => void handleCopy()}
                    >
                        {copied ? "Copied!" : "Copy URL"}
                    </button>
                </>
            ) : (
                <span>
                    {published
                        ? "Public URL not available."
                        : "URL will be generated upon publication."}
                </span>
            )}

            {error && (
                <p className="error-message" role="alert">
                    {error}
                </p>
            )}
        </div>
    );
}

export default RubricURL;