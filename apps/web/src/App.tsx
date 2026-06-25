import { useEffect } from "react";
import { Route, Routes, useNavigate } from "react-router";

import { useAuth } from "./hooks/useAuth";
import TopPage from "./pages/TopPage";
import HomePage from "./pages/HomePage";
import NicknamePage from "./pages/NicknamePage";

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
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
