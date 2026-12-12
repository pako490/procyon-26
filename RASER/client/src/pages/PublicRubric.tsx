import { useParams } from "react-router-dom";
import ViewRubric from "../components/ViewRubric";

function PublicRubric() {
    const { token } = useParams();

    if (!token) {
        return <p>Invalid rubric URL.</p>;
    }

    return (
        <ViewRubric
            fetchPath={`/rubrics/public/${token}`}
            returnPath="/"
            returnLabel="Return to Home"
            isPublic={true}
        />
    );
}

export default PublicRubric;