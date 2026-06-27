import { useEffect } from "react";
import { Route, Routes, useNavigate } from "react-router";

import { useAuth } from "./hooks/useAuth";
import TopPage from "./pages/TopPage";
import HomePage from "./pages/HomePage";
import NicknamePage from "./pages/NicknamePage";
import NewOrganizationPage from "./pages/NewOrganizationPage";
import AdminTopPage from "./pages/AdminTopPage";
import OrganizationDetailPage from "./pages/OrganizationDetailPage";
import OrganizationEditPage from "./pages/OrganizationEditPage";
import OrganizationMembersPage from "./pages/OrganizationMembersPage";
import NewEventPage from "./pages/NewEventPage";
import AdminEventDetailPage from "./pages/AdminEventDetailPage";
import AdminEventParticipantsPage from "./pages/AdminEventParticipantsPage";
import AdminEventSetupPage from "./pages/AdminEventSetupPage";
import ParticipantQuestionsPage from "./pages/ParticipantQuestionsPage";
import ParticipantResultPage from "./pages/ParticipantResultPage";
import AdminEventGroupsPage from "./pages/AdminEventGroupsPage";

function RequireAuth({ children }: { children: React.ReactNode }) {
  const authState = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (authState.status === "unauthenticated") {
      navigate("/", { replace: true });
    }
  }, [authState.status, navigate]);

  if (authState.status === "loading") {
    return (
      <div
        style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#FBFAFD",
          fontSize: "16px",
          color: "#6B7285",
        }}
      >
        読み込み中...
      </div>
    );
  }

  if (authState.status === "unauthenticated") return null;

  return <>{children}</>;
}

function NotFoundPage() {
  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        background: "#FBFAFD",
        gap: "16px",
      }}
    >
      <h1 style={{ fontSize: "24px", color: "#283142", margin: 0 }}>
        ページが見つかりませんでした
      </h1>
      <a href="/" style={{ color: "#5961D8", fontSize: "14px" }}>
        トップページへ戻る
      </a>
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<TopPage />} />
      <Route
        path="/home"
        element={
          <RequireAuth>
            <HomePage />
          </RequireAuth>
        }
      />
      <Route
        path="/nickname"
        element={
          <RequireAuth>
            <NicknamePage />
          </RequireAuth>
        }
      />
      <Route
        path="/organizations/new"
        element={
          <RequireAuth>
            <NewOrganizationPage />
          </RequireAuth>
        }
      />
      <Route
        path="/admin"
        element={
          <RequireAuth>
            <AdminTopPage />
          </RequireAuth>
        }
      />
      <Route
        path="/admin/organizations/:organizationId"
        element={
          <RequireAuth>
            <OrganizationDetailPage />
          </RequireAuth>
        }
      />
      <Route
        path="/admin/organizations/:organizationId/edit"
        element={
          <RequireAuth>
            <OrganizationEditPage />
          </RequireAuth>
        }
      />
      <Route
        path="/admin/organizations/:organizationId/members"
        element={
          <RequireAuth>
            <OrganizationMembersPage />
          </RequireAuth>
        }
      />
      <Route
        path="/admin/organizations/:organizationId/events/new"
        element={
          <RequireAuth>
            <NewEventPage />
          </RequireAuth>
        }
      />
      <Route
        path="/admin/events/:eventId"
        element={
          <RequireAuth>
            <AdminEventDetailPage />
          </RequireAuth>
        }
      />
      <Route
        path="/admin/events/:eventId/participants"
        element={
          <RequireAuth>
            <AdminEventParticipantsPage />
          </RequireAuth>
        }
      />
      <Route
        path="/admin/events/:eventId/setup"
        element={
          <RequireAuth>
            <AdminEventSetupPage />
          </RequireAuth>
        }
      />
      <Route
        path="/participant/events/:eventId/questions"
        element={
          <RequireAuth>
            <ParticipantQuestionsPage />
          </RequireAuth>
        }
      />
      <Route
        path="/admin/events/:eventId/groups"
        element={
          <RequireAuth>
            <AdminEventGroupsPage />
          </RequireAuth>
        }
      />
      <Route
        path="/participant/events/:eventId/result"
        element={
          <RequireAuth>
            <ParticipantResultPage />
          </RequireAuth>
        }
      />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
