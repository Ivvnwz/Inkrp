import { ArrowUpRight, Users } from "lucide-react";
import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import type { DiscoveryProfile } from "../../types/discovery";
import { safeImageUrl, safeProfileBackground } from "../../utils/url";

type ProfileCardProps = {
  profile: DiscoveryProfile;
};

export function ProfileCard({ profile }: ProfileCardProps) {
  const [failedImages, setFailedImages] = useState<Set<string>>(() => new Set());
  const coverImage = safeImageUrl(profile.coverUrl);
  const previewBackgroundImage = safeImageUrl(profile.profilePreview?.backgroundImageUrl);
  const featuredImage = safeImageUrl(profile.profilePreview?.featuredBlock?.imageUrl);
  const avatarImage = safeImageUrl(profile.avatarUrl);
  useEffect(() => setFailedImages(new Set()), [coverImage, previewBackgroundImage, featuredImage, avatarImage]);

  const availableImage = (source: string | undefined) =>
    source && !failedImages.has(source) ? source : undefined;
  const markImageFailed = (source: string) =>
    setFailedImages((current) => new Set(current).add(source));
  const coverSource = availableImage(coverImage);
  const previewSource = coverSource ? undefined : availableImage(previewBackgroundImage);
  const coverOrPreviewSource = coverSource ?? previewSource;
  const featuredSource = availableImage(featuredImage);
  const avatarSource = availableImage(avatarImage);
  const previewBackground = safeProfileBackground(profile.profilePreview?.background);
  const featuredBlock = profile.profilePreview?.featuredBlock;
  const hasProfileContent = Boolean(
    avatarSource ||
    profile.bio?.trim() ||
    profile.interests.length ||
    previewBackground ||
    previewSource ||
    featuredBlock?.title ||
    featuredBlock?.text ||
    featuredSource ||
    profile.profilePreview?.layoutMode === "freeform" ||
    (profile.profilePreview?.columns ?? 1) > 1,
  );
  const initials = profile.displayName
    .split(" ")
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
  const coverTone = [...profile.id].reduce((total, character) => total + character.charCodeAt(0), 0) % 6 + 1;
  const coverClassName = [
    "profile-cover",
    !coverSource && !previewSource && !previewBackground ? `profile-cover--${coverTone}` : "",
    profile.profilePreview?.layoutMode === "freeform" ? "profile-cover--freeform" : "profile-cover--columns",
  ].filter(Boolean).join(" ");

  return (
    <article className="profile-card">
      <div className={coverClassName} style={!coverSource && !previewSource && previewBackground ? { background: previewBackground } : undefined}>
        {coverOrPreviewSource && (
          <img
            className="profile-cover-image"
            src={coverOrPreviewSource}
            alt=""
            aria-hidden="true"
            loading="lazy"
            onError={() => markImageFailed(coverOrPreviewSource)}
          />
        )}
        {!coverSource && featuredSource && (
          <img
            className="profile-cover-featured-image"
            src={featuredSource}
            alt=""
            aria-hidden="true"
            loading="lazy"
            onError={() => markImageFailed(featuredSource)}
          />
        )}
        <span className="profile-cover-kicker">
          {coverSource ? "PORTADA" : hasProfileContent ? "VISTA PREVIA" : "ESPACIO PERSONAL"}
        </span>
        {!coverSource && !featuredSource && (
          <span className="profile-cover-monogram" aria-hidden="true">{initials}</span>
        )}
        {!coverSource && !featuredSource && hasProfileContent && (
          <span
            className={`profile-cover-layout profile-cover-layout--${profile.profilePreview?.layoutMode ?? "columns"} profile-cover-layout--${profile.profilePreview?.columns ?? 1}`}
            aria-hidden="true"
          >
            {Array.from({ length: profile.profilePreview?.columns ?? 1 }, (_, index) => <i key={index} />)}
          </span>
        )}
        {!coverSource && (featuredBlock?.title || featuredBlock?.text) && (
          <span className="profile-cover-featured-copy">
            {featuredBlock.title && <strong>{featuredBlock.title}</strong>}
            {featuredBlock.text && <span>{featuredBlock.text}</span>}
          </span>
        )}
        {profile.isNew && <span className="profile-new-badge">Perfil nuevo</span>}
        <Link className="profile-cover-link" to={`/profile/${profile.username}`}>
          Conocer <ArrowUpRight size={14} />
        </Link>
      </div>
      <div className="profile-card-body">
        <div className="profile-card-heading">
          <div className="profile-card-identity">
            <Link className="profile-card-avatar" to={`/profile/${profile.username}`} aria-label={`Perfil de ${profile.displayName}`}>
              {avatarSource && (
                <img
                  src={avatarSource}
                  alt=""
                  loading="lazy"
                  onError={() => markImageFailed(avatarSource)}
                />
              )}
              {!avatarSource && <span>{initials}</span>}
            </Link>
            <div className="profile-card-name">
              <h3><Link to={`/profile/${profile.username}`}>{profile.displayName}</Link></h3>
              <p className="profile-username">@{profile.username}</p>
            </div>
          </div>
          <span className="profile-card-arrow" aria-hidden="true">
            <ArrowUpRight size={17} />
          </span>
        </div>
        <p className="profile-description">{profile.bio || "Aún no agregó una descripción."}</p>
        <div className="interest-tags">
          {profile.interests.slice(0, 3).map((interest) => (
            <span className={profile.sharedInterests.includes(interest) ? "shared" : undefined} key={interest}>{interest}</span>
          ))}
        </div>
        <div className="profile-footer">
          <span><Users size={14} /> {profile.followers.toLocaleString()} seguidores</span>
          {profile.compatibility !== null && (
            <span className="profile-match" title="Coincidencia orientativa basada en intereses compartidos">
              {profile.compatibility}% en común
            </span>
          )}
        </div>
      </div>
    </article>
  );
}
