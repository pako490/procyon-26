import { auth } from "express-oauth2-jwt-bearer";
import type { Request, RequestHandler } from "express";
import { prisma } from "../lib/prisma.js";

declare global {
    namespace Express {
        interface Request {
            raserDesignerId?: number;
            raserEditorId?: number;
            gatewayClaims?: Record<string, unknown> | null;
            verifiedClaims?: Record<string, unknown>;
        }
    }
}

const isLambda = Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME);

// Local JWT verification
const localAuth = isLambda
    ? null
    : auth({
        audience: process.env.AUTH0_AUDIENCE,
        issuerBaseURL: process.env.AUTH0_ISSUER_BASE_URL,
        tokenSigningAlg: "RS256",
    });

// Authentication middleware
export const requireAuth: RequestHandler = (req, res, next) => {
    console.log("[AUTH] Environment:", isLambda ? "AWS" : "LOCAL");

    // AWS authentication through API Gateway
    if (isLambda) {
        const claims = req.gatewayClaims;

        if (!claims || typeof claims.sub !== "string" || !claims.sub) {
            console.error("[AUTH] Missing verified API Gateway claims");

            res.status(401).json({
                error: "Missing verified API Gateway identity",
            });
            return;
        }

        req.verifiedClaims = claims;

        console.log("[AUTH] API Gateway authentication successful");

        next();
        return;
    }

    // Local authentication through Auth0
    if (!localAuth) {
        res.status(500).json({
            error: "Authentication middleware unavailable",
        });
        return;
    }

    localAuth(req, res, (err) => {
        if (err) {
            console.error("[AUTH] Local verification failed:", err);
            return next(err);
        }

        req.verifiedClaims = req.auth?.payload;

        console.log("[AUTH] Local authentication successful");

        next();
    });
};

export const checkJwt = requireAuth;

// Designer authorization
export const requireDesigner: RequestHandler = async (
    req,
    res,
    next
) => {
    const auth0Id = req.verifiedClaims?.sub;

    if (typeof auth0Id !== "string" || !auth0Id) {
        res.status(401).json({
            error: "Invalid Auth0 identity",
        });
        return;
    }

    try {
        const user = await prisma.user.findUnique({
            where: { auth0Id },
            select: {
                id: true,
                role: true,
            },
        });

        if (!user || user.role !== "DESIGNER") {
            res.status(403).json({
                error: "Designer access required",
            });
            return;
        }

        req.raserDesignerId = user.id;

        next();
    } catch (error) {
        console.error("Failed to verify designer access:", error);

        res.status(500).json({
            error: "Failed to verify designer access",
        });
    }
};

export const requireDesignerOrEditor: RequestHandler = async (req, res, next) => {
    const auth0Id = req.auth?.payload.sub;
    if (typeof auth0Id !== "string") {
        res.status(401).json({ error: "Invalid Auth0 identity" });
        return;
    }

    try {
        const user = await prisma.user.findUnique({
            where: { auth0Id },
            select: { role: true },
        });

        if (!user || (user.role !== "DESIGNER" && user.role !== "EDITOR")) {
            res.status(403).json({ error: "Designer or editor access required" });
            return;
        }

        next();
    } catch (error) {
        console.error("Failed to verify rubric-view access:", error);
        res.status(500).json({ error: "Failed to verify rubric-view access" });
    }
};

export const requireDesignerOrEditor: RequestHandler = async (req, res, next) => {
    const auth0Id = req.auth?.payload.sub;
    if (typeof auth0Id !== "string") {
        res.status(401).json({ error: "Invalid Auth0 identity" });
        return;
    }

    try {
        const user = await prisma.user.findUnique({
            where: { auth0Id },
            select: { role: true },
        });

        if (!user || (user.role !== "DESIGNER" && user.role !== "EDITOR")) {
            res.status(403).json({ error: "Designer or editor access required" });
            return;
        }

        next();
    } catch (error) {
        console.error("Failed to verify rubric-view access:", error);
        res.status(500).json({ error: "Failed to verify rubric-view access" });
    }
};

export function getDesignerId(req: Request): number {
    // fail if a route tries to read the ID without requireDesigner
    if (typeof req.raserDesignerId !== "number") {
        throw new Error("Designer authorization middleware was not applied");
    }

    return req.raserDesignerId;
}

// verifies token's sub against a user row and requires the EDITOR role
export const requireEditor: RequestHandler = async (req, res, next) => {
    // requireAuth must run first; it populates req.auth from the verified token
    const auth0Id = req.auth?.payload.sub;
    if (typeof auth0Id !== "string") {
        res.status(401).json({ error: "Invalid Auth0 identity" });
        return;
    }

    try {
        const user = await prisma.user.findUnique({
            where: { auth0Id },
            select: { id: true, role: true },
        });

        if (!user || user.role !== "EDITOR") {
            res.status(403).json({
                error: "Editor access required",
            });
            return;
        }

        req.raserEditorId = user.id;

        next();
    } catch (error) {
        console.error("Failed to verify editor access:", error);

        res.status(500).json({
            error: "Failed to verify editor access",
        });
    }
};

// Retrieve authenticated designer's database ID
export function getDesignerId(req: Request): number {
    if (typeof req.raserDesignerId !== "number") {
        throw new Error(
            "Designer authorization middleware was not applied"
        );
    }

    return req.raserDesignerId;
}

// Retrieve authenticated editor's database ID
export function getEditorId(req: Request): number {
    if (typeof req.raserEditorId !== "number") {
        throw new Error(
            "Editor authorization middleware was not applied"
        );
    }

    return req.raserEditorId;
}