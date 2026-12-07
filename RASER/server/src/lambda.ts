import serverless from "serverless-http";
import app from "./app.js";

export const handler = serverless(app, {
    request: (req, event) => {
        const claims =
            event.requestContext?.authorizer?.jwt?.claims;

        req.gatewayClaims = claims ?? null;

        console.log("[GATEWAY AUTH]", {
            hasClaims: !!claims,
            hasSubject: !!claims?.sub,
        });
    },
});