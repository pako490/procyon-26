// Response shapes for the /api/reviews endpoints 
// Dates arrive as ISO strings

// One row of "My reviews": GET /reviews
export interface ReviewSummary {
    id: number;
    paperTitle: string;
    paperStatus: "IN_REVIEW" | "WITHDRAWN";
    deadline: string | null;
    complete: boolean;
    completedAt: string | null;
    answered: number;
    total: number;
    accessVerified: boolean;
}

// Progress for one rubric section on the review dashboard
export interface ReviewSectionSummary {
    id: number;
    heading: string;
    answered: number;
    total: number;
}

// Review dashboard: GET /reviews/:assignmentId
export interface ReviewDetail {
    id: number;
    paper: {
        title: string;
        authors: string | null;
        status: "IN_REVIEW" | "WITHDRAWN";
        datePublished: string;
    };
    rubricId: number;
    deadline: string | null;
    complete: boolean;
    completedAt: string | null;
    sections: ReviewSectionSummary[];
    readyToComplete: boolean;
}

// A question and the reviewer's current answer (rating is null while blank)
export interface ReviewQuestion {
    id: number;
    question: string;
    criteria: string;
    rating: number | null;
    explanation: string;
}

// One section of the review: GET /reviews/:assignmentId/sections/:sectionId
export interface ReviewSection {
    id: number;
    heading: string;
    sectionNumber: number;
    sectionCount: number;
    complete: boolean;
    questions: ReviewQuestion[];
}

// Completed review: GET /reviews/:assignmentId/results
export interface ReviewResults {
    paperTitle: string;
    reviewerEmail: string;
    completedAt: string | null;
    sections: {
        id: number;
        heading: string;
        sectionNumber: number;
        answers: {
            questionNumber: number;
            question: string;
            rating: number | null;
            explanation: string;
        }[];
    }[];
}
