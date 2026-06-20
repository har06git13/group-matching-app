import { useState } from "react";
import {
  Box,
  Button,
  Container,
  Heading,
  Stack,
  Text,
} from "@chakra-ui/react";
import {
  Link,
  Route,
  Routes,
  useNavigate,
} from "react-router";
import {
  signInWithPopup,
  signOut,
  type User,
} from "firebase/auth";

import { auth, googleProvider } from "./lib/firebase";

function HomePage() {
  const navigate = useNavigate();
  const [user, setUser] = useState<User | null>(auth.currentUser);
  const [errorMessage, setErrorMessage] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const handleLogin = async () => {
    setIsLoading(true);
    setErrorMessage("");

    try {
      const result = await signInWithPopup(auth, googleProvider);
      const idToken = await result.user.getIdToken();

      const response = await fetch("/api/auth/me", {
        headers: {
          Authorization: `Bearer ${idToken}`,
        },
      });

      if (!response.ok) {
        throw new Error(`Authentication API failed: ${response.status}`);
      }

      const authenticatedUser = await response.json();

      console.log("Authenticated user:", authenticatedUser);

      setUser(result.user);
      navigate("/events");
    } catch (error) {
      console.error("Google login failed:", error);
      setErrorMessage("GoogleログインまたはAPI認証に失敗しました。");
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
      setUser(null);
    } catch (error) {
      console.error("Logout failed:", error);
      setErrorMessage("ログアウトに失敗しました。");
    }
  };

  return (
    <Container maxW="xl" py="16">
      <Stack gap="6">
        <Heading>グループ生成アプリ</Heading>

        <Text>
          Firebase AuthenticationとGoogleログインの動作確認画面です。
        </Text>

        {user ? (
          <Box>
            <Text>ログイン中：{user.email}</Text>
            <Button mt="4" onClick={handleLogout}>
              ログアウト
            </Button>
          </Box>
        ) : (
          <Button
            onClick={handleLogin}
            loading={isLoading}
            width="fit-content"
          >
            Googleでログイン
          </Button>
        )}

        {errorMessage && (
          <Text color="red.600">{errorMessage}</Text>
        )}

        <Link to="/events">イベント一覧へ</Link>
      </Stack>
    </Container>
  );
}

function EventsPage() {
  return (
    <Container maxW="xl" py="16">
      <Stack gap="6">
        <Heading>イベント一覧</Heading>
        <Text>今後、Firestoreのイベント一覧を表示します。</Text>
        <Link to="/">トップへ戻る</Link>
      </Stack>
    </Container>
  );
}

function NotFoundPage() {
  return (
    <Container maxW="xl" py="16">
      <Stack gap="6">
        <Heading>ページが見つかりません</Heading>
        <Link to="/">トップへ戻る</Link>
      </Stack>
    </Container>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/events" element={<EventsPage />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
