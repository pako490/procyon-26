
import { Route, Routes, Navigate } from "react-router-dom";

import HomePage from "./pages/HomePage";
import DesignerLogin from "./pages/DesignerLogin";
import YourRubrics from "./pages/YourRubrics";
import EditRubric from "./components/EditRubric";
// import Profile from "./components/Profile";
import ProtectedRoute from "./components/ProtectedRoute";
import EditorLogin from "./pages/EditorLogin";
import YourJournals from "./pages/YourJournals";
import JournalDashboard from "./components/JournalDashboard";
import ViewRubric from "./components/ViewRubric";
import ReviewerLogin from "./pages/ReviewerLogin";
import MyReviews from "./pages/MyReviews";
import ReviewDashboard from "./components/ReviewDashboard";
import ReviewSection from "./components/ReviewSection";
import ReviewRubric from "./components/ReviewRubric";
import ReviewResults from "./components/ReviewResults";
import AuthRedirect from "./components/AuthRedirect";
import Logout from "./pages/Logout";
// import { useAuth0 } from "@auth0/auth0-react";
import PublicRubric from "./pages/PublicRubric";
import ReviewAccess from "./pages/ReviewAccess";

function App() {
  return (
      <Routes>
        {/* Public Routes */}
        <Route path="/" element={<HomePage />} />
        <Route path="/designer-login" element={<DesignerLogin />} />
        <Route path="/editor-login" element={<EditorLogin />} />
        <Route path="/reviewer-login" element={<ReviewerLogin/>} />
        <Route path="/rubric/:token" element={<PublicRubric />} />

        {/* Redirect users to their respective dashboard after login */}
        <Route path="/auth-redirect" element={<AuthRedirect />} />

        {/* Designer Protected Routes */}
        <Route element={<ProtectedRoute allowedRoles={["DESIGNER"]} />}>
          <Route path="/your-rubrics" element={<YourRubrics />} />
          <Route path="/your-rubrics/:rubricId/edit" element={<EditRubric />} />
        </Route>

        <Route element={<ProtectedRoute allowedRoles={["DESIGNER", "EDITOR"]} />}>
          <Route path="/your-rubrics/:rubricId/view" element={<ViewRubric />} />
        </Route>

        {/* Editor Protected Routes */}
        <Route element={<ProtectedRoute allowedRoles={["EDITOR"]} />}>
          <Route path="/your-journals" element={<YourJournals />} />
          <Route
            path="/your-journals/:journalId/dashboard"
            element={<JournalDashboard />}
          />
          <Route
            path="/your-journals/:journalId/papers/:paperId/reviews/:assignmentId"
            element={<ReviewResults />}
          />
        </Route>

        {/* Reviewer Protected Routes */}
        <Route element={<ProtectedRoute allowedRoles={["REVIEWER"]} />}>
          <Route path="/reviewer/access/:accessToken" element={<ReviewAccess/>} />
          <Route path="/reviewer/reviews" element={<MyReviews />} />
          <Route path="/reviewer/reviews/:assignmentId" element={<ReviewDashboard />} />
          <Route
            path="/reviewer/reviews/:assignmentId/sections/:sectionId"
            element={<ReviewSection />}
          />
          <Route path="/reviewer/reviews/:assignmentId/rubric" element={<ReviewRubric />} />
          <Route path="/reviewer/reviews/:assignmentId/results" element={<ReviewResults />} />
        </Route>

        {/* Default Route */}
        <Route path="*" element={<Navigate to="/" replace />} />

        <Route path="/logout" element={<Logout />} />
      </Routes>
  );
}

export default App;
