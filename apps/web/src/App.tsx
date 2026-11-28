import { Navigate, Route, Routes } from "react-router-dom";
import { ProtectedRoute } from "./components/auth/ProtectedRoute";
import { MainLayout } from "./components/layout/MainLayout";
import { CommunitiesPage } from "./pages/CommunitiesPage";
import { ExplorePage } from "./pages/ExplorePage";
import { HomePage } from "./pages/HomePage";
import { PlaceholderPage } from "./pages/PlaceholderPage";
import { LoginPage } from "./pages/LoginPage";
import { RegisterPage } from "./pages/RegisterPage";
import { ProfilePage } from "./pages/ProfilePage";
import { ProfileEditorPage } from "./pages/ProfileEditorPage";
import { MySpacePage } from "./pages/MySpacePage";
import { FollowingPage } from "./pages/FollowingPage";
import { FollowListPage } from "./pages/FollowListPage";

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route element={<ProtectedRoute />}>
        <Route element={<MainLayout />}>
          <Route index element={<Navigate to="/home" replace />} />
          <Route path="/home" element={<HomePage />} />
          <Route path="/explore" element={<ExplorePage />} />
          <Route path="/discover" element={<PlaceholderPage title="Discover" />} />
          <Route path="/communities" element={<CommunitiesPage />} />
          <Route path="/following" element={<FollowingPage />} />
          <Route path="/messages" element={<PlaceholderPage title="Messages" />} />
          <Route path="/space" element={<MySpacePage />} />
          <Route path="/space/edit" element={<ProfileEditorPage />} />
          <Route path="/profile/:username/followers" element={<FollowListPage relation="followers" />} />
          <Route path="/profile/:username/following" element={<FollowListPage relation="following" />} />
          <Route path="/profile/:username" element={<ProfilePage />} />
          <Route path="/settings" element={<PlaceholderPage title="Settings" />} />
          <Route path="*" element={<Navigate to="/home" replace />} />
        </Route>
      </Route>
    </Routes>
  );
}
