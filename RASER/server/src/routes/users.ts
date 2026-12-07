import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import { prisma } from "../lib/prisma.js";

const router = Router();

const namespace = "https://raser.example.com";

router.post("/sync", requireAuth, async (req, res) => {
    console.log("[SYNC] Starting user synchronization");

    try {
        // Retrieve verified JWT claims
        const claims = req.verifiedClaims;

        const auth0Id = claims?.sub;
        const email = claims?.[`${namespace}/email`];

        console.log("[SYNC] Claims received:", {
            hasClaims: !!claims,
            hasAuth0Id: typeof auth0Id === "string",
            hasEmail: typeof email === "string" && !!email,
            claimKeys: Object.keys(claims ?? {}),
        });

        // Validate Auth0 identity
        if (typeof auth0Id !== "string" || !auth0Id) {
            console.error("[SYNC] Invalid Auth0 identity");

            return res.status(401).json({
                error: "Invalid Auth0 identity",
            });
        }

        // Check whether the Auth0 account is already linked
        console.log("[SYNC] Searching for existing linked user");

        const existingUser = await prisma.user.findUnique({
            where: { auth0Id },
        });

        if (existingUser) {
            console.log("[SYNC] Existing linked user found");

            return res.status(200).json(existingUser);
        }

        console.log("[SYNC] No linked user found");

        // Ensure the email claim exists
        // Email verification is not required for test accounts
        if (typeof email !== "string" || !email) {
            console.error("[SYNC] Email claim missing");

            return res.status(403).json({
                error: "Email claim missing from access token",
            });
        }

        // Search for the pre-registered RASER user
        console.log("[SYNC] Searching for seeded user");

        const seededUser = await prisma.user.findUnique({
            where: { email },
        });

        if (!seededUser) {
            console.error("[SYNC] Seeded user not found");

            return res.status(403).json({
                error: "User is not registered in RASER",
            });
        }

        console.log("[SYNC] Seeded user found", {
            id: seededUser.id,
            role: seededUser.role,
            alreadyLinked: seededUser.auth0Id !== null,
        });

        // Prevent linking an account that is already linked
        // to a different Auth0 identity
        if (seededUser.auth0Id !== null) {
            console.error("[SYNC] User already linked");

            return res.status(409).json({
                error: "User already linked to an Auth0 account",
            });
        }

        // Link the Auth0 identity to the seeded database user
        console.log("[SYNC] Linking Auth0 account");

        const linkedUserCount = await prisma.user.updateMany({
            where: {
                id: seededUser.id,
                auth0Id: null,
            },
            data: {
                auth0Id,
            },
        });

        // Handle concurrent synchronization requests
        if (linkedUserCount.count === 0) {
            console.warn("[SYNC] No user records updated");

            const alreadyLinkedUser =
                await prisma.user.findUnique({
                    where: { auth0Id },
                });

            if (alreadyLinkedUser) {
                console.log("[SYNC] User already synchronized");

                return res.status(200).json(alreadyLinkedUser);
            }

            return res.status(409).json({
                error: "User already linked to an Auth0 account",
            });
        }

        // Retrieve the newly linked user
        console.log("[SYNC] Retrieving updated user");

        const updatedUser = await prisma.user.findUnique({
            where: {
                id: seededUser.id,
            },
        });

        if (!updatedUser) {
            throw new Error("Linked user could not be retrieved");
        }

        console.log("[SYNC] User synchronization successful", {
            id: updatedUser.id,
            role: updatedUser.role,
        });

        return res.status(200).json(updatedUser);

    } catch (error) {
        console.error("[SYNC] User synchronization failed:", error);

        return res.status(500).json({
            error: "Failed to synchronize user",
        });
    }
});

export default router;