import express from "express";
import cors from "cors";
import rubricsRoutes from "./routes/rubrics.js";
import questionRoutes from "./routes/question.js";
import userRoutes from "./routes/users.js";
import journalRoutes from "./routes/journals.js"
import issueRoutes from "./routes/issues.js";
import paperRoutes from "./routes/papers.js";
import reviewRoutes from "./routes/reviews.js";
import { prisma } from "./lib/prisma.js";
import publicRubricsRouter from "./routes/publicRubrics.js";
import reviewAccessRouter from "./routes/reviewAccess.js";

const app = express();

app.get("/api/debug/health", (req, res) => {
    res.json({ status: "ok" });
});


app.get("/api/debug/network", async (req, res) => {
    const urls = [
        "https://www.google.com",
        "https://aws.amazon.com",
        `${process.env.AUTH0_ISSUER_BASE_URL?.replace(/\/+$/, "")}/.well-known/openid-configuration`,
    ];

    const results = await Promise.all(
        urls.map(async (url) => {
            try {
                const response = await fetch(url, {
                    signal: AbortSignal.timeout(5000),
                });

                return {
                    url,
                    reachable: true,
                    status: response.status,
                };
            } catch (error) {
                console.error("[NETWORK]", url, error);

                return {
                    url,
                    reachable: false,
                    error: String(error),
                };
            }
        })
    );

    res.json(results);
});


app.get("/api/debug/db", async (req, res) => {
    console.log("[DB] Starting database test");

    try {
        await prisma.$queryRaw`SELECT 1`;

        console.log("[DB] Connection successful");

        res.json({ connected: true });
    } catch (error) {
        console.error("[DB] Connection failed:", error);

        res.status(500).json({ connected: false });
    }
});

app.get("/api/debug/auth", (req, res) => {
    console.log("[DEBUG] Auth test endpoint reached");

    res.json({
        authenticated: true,
        message: "Successfully passed API Gateway authentication",
    });
});

app.use(cors({ origin: process.env.CORS_ORIGIN ?? "http://localhost:5173" }));
app.use(express.json());


app.use("/api/rubrics", rubricsRoutes);
app.use("/api/question", questionRoutes);
app.use("/api/users", userRoutes);
app.use("/api/journals", journalRoutes)
app.use("/api/issues", issueRoutes);
app.use("/api/papers", paperRoutes);
app.use("/api/reviews", reviewRoutes);
app.use("/api/rubrics/public", publicRubricsRouter);
app.use("/api/review-assignments", reviewAccessRouter);

export default app;
