import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { ProfileRenderer } from "../components/profile/ProfileRenderer";
import { ProfileSocialPanel } from "../components/social/ProfileSocialPanel";
import type { ProfileData } from "../types/profileBlock";

export function ProfilePage() {
  const { username } = useParams();
  const [data, setData] = useState<ProfileData | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    setData(null);
    setError("");
    fetch(`/api/users/${encodeURIComponent(username ?? "")}/profile`, { signal: controller.signal })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error ?? "Unable to load profile.");
        return body as ProfileData;
      })
      .then(setData)
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setError(cause instanceof Error ? cause.message : "Unable to load profile.");
        }
      });
    return () => controller.abort();
  }, [username]);

  if (error) return <div className="page"><div className="empty-state">{error}</div></div>;
  if (!data) return <div className="page"><div className="empty-state">Loading profile...</div></div>;
  return (
    <div className="page profile-page">
      <ProfileRenderer data={data} />
      <ProfileSocialPanel username={data.user.username} profileOwnerId={data.user.id} />
    </div>
  );
}
