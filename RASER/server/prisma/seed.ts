
import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "../generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

// Verify DATABASE_URL exists
const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
    throw new Error("DATABASE_URL is missing");
}

const url = new URL(connectionString);
const sslMode = process.env.DATABASE_SSL_MODE?.toLowerCase()
    ?? url.searchParams.get("sslmode")?.toLowerCase();
const localHosts = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);
const useTls = sslMode
    ? sslMode !== "disable"
    : !localHosts.has(url.hostname);

if (process.env.DATABASE_SSL_MODE &&
    !["disable", "require", "verify-full"].includes(process.env.DATABASE_SSL_MODE.toLowerCase())) {
    throw new Error("DATABASE_SSL_MODE must be one of: disable, require, verify-full");
}

// Prevent URL parameters from overriding the SSL configuration
url.searchParams.delete("sslmode");
url.searchParams.delete("sslrootcert");

// Load the AWS RDS CA only when TLS is enabled.
const ssl = useTls
    ? {
        ca: fs.readFileSync(
            process.env.DATABASE_SSL_ROOT_CERT
                ?? path.resolve(process.cwd(), "certs/us-east-2-bundle.pem"),
            "utf8",
        ),
        rejectUnauthorized: true,
    }
    : false;

const adapter = new PrismaPg({
    connectionString: url.toString(),
    ssl,
});

const prisma = new PrismaClient({ adapter });

// Seed users
async function main() {
    const users = [
    {
        email: "designer1234@raser.com",
        name: "the designer",
        role: "DESIGNER" as const,
    },
    // TODO: add other designers to Auth0
    {
        email: "designer2@raser.com",
        name: "trial second designer",
        role: "DESIGNER" as const
    },
    // TODO: add editor(s) to Auth0
    {
        email: "editor@raser.com",
        name: "the editor",
        role: "EDITOR" as const
    },

    {
        email: "reviewer@raser.com",
        name: "reviewer",
        role: "REVIEWER" as const
    }

    
    ];    

    for (const user of users) {
    await prisma.user.upsert({
        where: {
        email: user.email,
        },
        update: {
        name: user.name,
        role: user.role,
        },
        create: user,
    });
    }

    console.log("Users seeded successfully");

    await seedReviewData();
}

// Dev data for the reviewer view: a published rubric, a paper that uses it,
// and a review assignment for the seeded reviewer. Safe to re-run.
// This function is temporary while generateURL is pending - this block can be deleted
// once the reviewer view is fully implemented and seeded data is no longer needed.
async function seedReviewData() {
    const designer = await prisma.user.findUniqueOrThrow({ where: { email: "designer1234@raser.com" } });
    const editor = await prisma.user.findUniqueOrThrow({ where: { email: "editor@raser.com" } });
    const reviewer = await prisma.user.findUniqueOrThrow({ where: { email: "reviewer@raser.com" } });

    let journal = await prisma.journal.findFirst({
        where: { name: "Seed Journal", assignedEditorId: editor.id },
    });
    journal ??= await prisma.journal.create({
        data: { name: "Seed Journal", assignedEditorId: editor.id },
    });

    let issue = await prisma.issue.findFirst({ where: { journalId: journal.id } });
    issue ??= await prisma.issue.create({
        data: { journalId: journal.id, assignedEditorId: editor.id, volumeNumber: 1, issueNumber: 1 },
    });

    const headings = [
        "Introduction",
        "Materials and Sourcing",
        "Methodology and Reproducibility",
        "Replication, risk of bias and Statistics",
        "Reporting and Transparency",
    ];
    const questionsPerSection = [3, 2, 5, 3, 4];

    let rubric = await prisma.rubric.findFirst({ where: { title: "Seed Rubric" } });
    if (!rubric) {
        rubric = await prisma.rubric.create({
            data: {
                title: "Seed Rubric",
                assignedDesignerId: designer.id,
                publishDate: new Date(),
                lowQualThreshold: 30,
                highQualThreshold: 55,
                maxScoreComputed: questionsPerSection.reduce((total, n) => total + n * 5, 0),
                assignedJournalIds: [journal.id],
                sections: {
                    create: headings.map((heading, sectionIndex) => ({
                        heading,
                        questions: {
                            create: Array.from({ length: questionsPerSection[sectionIndex] }, (_, i) => ({
                                question: `${heading}: question ${i + 1}`,
                                criteria: "Seed criteria",
                                rating1Description: "Poor",
                                rating2Description: "Weak",
                                rating3Description: "Adequate",
                                rating4Description: "Good",
                                rating5Description: "Excellent",
                            })),
                        },
                    })),
                },
            },
        });
    }

    let paper = await prisma.paper.findFirst({ where: { title: "ML Techniques", issueId: issue.id } });
    paper ??= await prisma.paper.create({
        data: {
            title: "ML Techniques",
            authors: "Author1, Author2",
            issueId: issue.id,
            rubricId: rubric.id,
        },
    });

    await prisma.reviewAssignment.upsert({
        where: { paperId_reviewerId: { paperId: paper.id, reviewerId: reviewer.id } },
        update: {},
        create: {
            paperId: paper.id,
            reviewerId: reviewer.id,
            deadline: new Date("2027-01-31T00:00:00.000Z"),
        },
    });

    console.log("Review data seeded successfully");
}

main()
    .catch((error) => {
    console.error("Seeding failed:", error);
    process.exitCode = 1;
    })
    .finally(async () => {
    await prisma.$disconnect();
    });
