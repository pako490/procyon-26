import { auth } from "express-oauth2-jwt-bearer";
import type { Request, RequestHandler } from "express";
import { prisma } from "../lib/prisma.js";

//==== TYPES ====//

export type UserRole = "DESIGNER" | "EDITOR" | "REVIEWER";

export type AuthenticatedUser = {
    id: number;
    role: UserRole;
};

declare global {
    namespace Express {
        interface Request {
            gatewayClaims?: Record<string, unknown> | null;
            verifiedClaims?: Record<string, unknown>;
            raserUser?: AuthenticatedUser;
        }
    }
}

//==== ENVIRONMENT CONFIGURATION ====//

const isLambda = Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME);

const localAuth = isLambda
    ? null
    : auth({
        audience: process.env.AUTH0_AUDIENCE,
        issuerBaseURL: process.env.AUTH0_ISSUER_BASE_URL,
        tokenSigningAlg: "RS256",
    });

//==== AUTHENTICATION ====//

export const requireAuth: RequestHandler = (req, res, next) => {
    console.log("[AUTH] Environment:", isLambda ? "AWS" : "LOCAL");

    // AWS authentication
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

    // Local authentication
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

        const claims = req.auth?.payload;

        if (!claims || typeof claims.sub !== "string" || !claims.sub) {
            res.status(401).json({
                error: "Invalid Auth0 identity",
            });
            return;
        }

        req.verifiedClaims = claims;

        console.log("[AUTH] Local authentication successful");

        next();
    });
};

export const checkJwt = requireAuth;

//==== ROLE AUTHORIZATION ====//

export function requireRole(
    ...allowedRoles: UserRole[]
): RequestHandler {
    return async (req, res, next) => {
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

            if (!user) {
                res.status(403).json({
                    error: "User not registered",
                });
                return;
            }

            if (!allowedRoles.includes(user.role)) {
                console.warn("[AUTH] Access denied", {
                    userId: user.id,
                    currentRole: user.role,
                    allowedRoles,
                });

                res.status(403).json({
                    error: "Insufficient permissions",
                });
                return;
            }

            req.raserUser = {
                id: user.id,
                role: user.role,
            };

            console.log("[AUTH] Authorization successful", {
                userId: user.id,
                role: user.role,
            });

            next();

        } catch (error) {
            console.error("[AUTH] Failed to verify user access:", error);

            res.status(500).json({
                error: "Failed to verify user permissions",
            });
        }
    };
}

//==== USER HELPERS ====//

export function getCurrentUser(req: Request): AuthenticatedUser {
    if (!req.raserUser) {
        throw new Error(
            "Role authorization middleware was not applied"
        );
    }

    return req.raserUser;
}

export function getUserId(req: Request): number {
    return getCurrentUser(req).id;
}

export function getUserRole(req: Request): UserRole {
    return getCurrentUser(req).role;
}

//==== ROLE-SPECIFIC MIDDLEWARE ====//

export const requireDesigner = requireRole("DESIGNER");
export const requireEditor = requireRole("EDITOR");
export const requireReviewer = requireRole("REVIEWER");

export const requireDesignerOrEditor = requireRole(
    "DESIGNER",
    "EDITOR"
);

//==== ROLE-SPECIFIC ID HELPERS ====//

export function getDesignerId(req: Request): number {
    const user = getCurrentUser(req);

    if (user.role !== "DESIGNER") {
        throw new Error("Designer authorization required");
    }

    return user.id;
}

export function getEditorId(req: Request): number {
    const user = getCurrentUser(req);

    if (user.role !== "EDITOR") {
        throw new Error("Editor authorization required");
    }

    return user.id;
}

export function getReviewerId(req: Request): number {
    const user = getCurrentUser(req);

    if (user.role !== "REVIEWER") {
        throw new Error("Reviewer authorization required");
    }

    return user.id;
}