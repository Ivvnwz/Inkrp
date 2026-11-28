import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ProfileRenderer } from "../components/profile/ProfileRenderer";
import { ProfileSocialPanel } from "../components/social/ProfileSocialPanel";
import type { ProfileData } from "../types/profileBlock";

export function MySpacePage() {
  const [data, setData] = useState<ProfileData | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/profile/me", { credentials: "include", signal: controller.signal })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error ?? "Unable to load your profile.");
        return body as ProfileData;
      })
      .then(setData)
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setError(cause instanceof Error ? cause.message : "Unable to load your profile.");
        }
      });
    return () => controller.abort();
  }, []);

  if (error) return <div className="page"><div className="empty-state" role="alert">{error}</div></div>;
  if (!data) return <div className="page"><div className="empty-state" role="status">Loading your profile...</div></div>;

  return (
    <div className="page profile-page personal-space-page">
      <Link className="primary-button profile-owner-edit" to="/space/edit">Editar perfil</Link>
      <ProfileRenderer data={data} />
      <ProfileSocialPanel username={data.user.username} profileOwnerId={data.user.id} />
    </div>
  );
}
