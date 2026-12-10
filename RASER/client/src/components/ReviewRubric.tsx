import { useParams } from "react-router-dom";
import ViewRubric from "./ViewRubric";

// Access Rubric: the paper's rubric, loaded through the reviewer's own assignment
// (GET /reviews/:assignmentId/rubric) so reviewers can only open the rubric they review with.
function ReviewRubric() {
    const { assignmentId } = useParams();

    return (
        <ViewRubric
            fetchPath={`/reviews/${assignmentId}/rubric`}
            returnPath={`/reviewer/reviews/${assignmentId}`}
            returnLabel="Return to Review"
        />
    );
}

export default ReviewRubric;