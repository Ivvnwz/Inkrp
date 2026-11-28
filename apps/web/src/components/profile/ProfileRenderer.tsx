import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import type { ProfileBlock, ProfileData } from "../../types/profileBlock";
import { profileCanvasRows, resolveProfileBlockLayout } from "../../utils/profileLayout";
import { safeExternalUrl, safeImageUrl, safeProfileBackground } from "../../utils/url";

function imagePosition(value: unknown) {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(0, Math.min(100, value))
    : 50;
}

function layoutValue(block: ProfileBlock, field: string, fallback: number, min: number, max: number) {
  const value = block.config[field];
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(min, Math.min(max, value))
    : fallback;
}

function imageEditStyle(value: unknown): CSSProperties {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return {};
  const edit = value as Record<string, unknown>;
  const numberValue = (key: string, fallback: number, min: number, max: number) => {
    const item = edit[key];
    return typeof item === "number" && Number.isFinite(item) ? Math.max(min, Math.min(max, item)) : fallback;
  };
  const filter = edit.filter === "grayscale" ? "grayscale(100%)" : edit.filter === "sepia" ? "sepia(100%)" : "";
  const positionX = numberValue("positionX", 50, 0, 100);
  const positionY = numberValue("positionY", 50, 0, 100);
  const zoom = numberValue("zoom", 100, 100, 300);
  const rotation = numberValue("rotation", 0, 0, 270);
  const brightness = numberValue("brightness", 100, 50, 150);
  const contrast = numberValue("contrast", 100, 50, 150);
  const saturation = numberValue("saturation", 100, 0, 200);
  return {
    objectPosition: `${positionX}% ${positionY}%`,
    transform: `scale(${zoom / 100}) rotate(${rotation}deg) scaleX(${edit.flipHorizontal === true ? -1 : 1}) scaleY(${edit.flipVertical === true ? -1 : 1})`,
    transformOrigin: "center",
    filter: `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%) ${filter}`,
  };
}

function ProfileImage({
  src,
  alt,
  className,
  style,
}: {
  src: string | undefined;
  alt: string;
  className?: string;
  style?: CSSProperties;
}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  if (!src || failed) {
    return <div className={`block-placeholder image-unavailable${className ? ` ${className}` : ""}`}>{failed ? "Image could not be loaded" : "Image"}</div>;
  }
  return <img className={className} src={src} alt={alt} style={style} onError={() => setFailed(true)} />;
}

function youtubeStartTime(value: string | null) {
  if (!value) return null;
  if (/^\d+$/.test(value)) return Math.min(Number(value), 86400);
  const match = value.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/i);
  if (!match || !match[0]) return null;
  const seconds = Number(match[1] ?? 0) * 3600 + Number(match[2] ?? 0) * 60 + Number(match[3] ?? 0);
  return seconds > 0 ? Math.min(seconds, 86400) : null;
}

function videoEmbedUrl(value: string | undefined) {
  if (!value) return undefined;
  const url = new URL(value);
  const host = url.hostname.toLowerCase();
  let id: string | undefined;
  if (host === "youtu.be") {
    id = url.pathname.split("/").filter(Boolean)[0];
  } else if (["youtube.com", "www.youtube.com", "m.youtube.com", "youtube-nocookie.com", "www.youtube-nocookie.com"].includes(host)) {
    id = url.searchParams.get("v") ?? url.pathname.match(/^\/(?:embed|shorts)\/([a-z\d_-]+)\/?$/i)?.[1];
  } else if (host === "vimeo.com" || host === "www.vimeo.com") {
    id = url.pathname.match(/^\/(\d+)\/?$/)?.[1];
    if (id) return `https://player.vimeo.com/video/${id}`;
  } else if (host === "player.vimeo.com") {
    id = url.pathname.match(/^\/video\/(\d+)\/?$/)?.[1];
    if (id) return `https://player.vimeo.com/video/${id}`;
  }
  if (!id || !/^[a-z\d_-]{6,20}$/i.test(id)) return undefined;
  const fragmentTime = url.hash.match(/^#t=(.+)$/i)?.[1] ?? null;
  const start = youtubeStartTime(url.searchParams.get("start") ?? url.searchParams.get("t") ?? fragmentTime);
  return `https://www.youtube-nocookie.com/embed/${id}${start ? `?start=${start}` : ""}`;
}

function spotifyEmbedUrl(value: string | undefined) {
  if (!value) return undefined;
  const url = new URL(value);
  if (url.hostname.toLowerCase() !== "open.spotify.com") return undefined;
  const match = url.pathname.match(/^\/(track|album|playlist|episode|show)\/([a-z\d]{1,64})\/?$/i);
  return match ? `https://open.spotify.com/embed/${match[1].toLowerCase()}/${match[2]}` : undefined;
}

function directMediaUrl(value: string | undefined, type: "audio" | "video") {
  if (!value) return undefined;
  const path = new URL(value).pathname.toLowerCase();
  const extension = type === "video" ? /\.(?:mp4|webm|ogv)$/ : /\.(?:mp3|m4a|ogg|oga|wav|aac|flac)$/;
  return extension.test(path) ? value : undefined;
}

function blockAppearance(config: Record<string, unknown>): CSSProperties {
  const style: CSSProperties & { "--profile-block-text"?: string } = {};
  const background = safeProfileBackground(config.backgroundColor);
  const color = safeProfileBackground(config.textColor);
  if (background) style.background = background;
  if (color && !/^linear-gradient\(/i.test(color)) {
    style.color = color;
    style["--profile-block-text"] = color;
  }
  if (typeof config.padding === "number" && Number.isFinite(config.padding)) {
    style.padding = `${Math.max(0, Math.min(40, config.padding))}px`;
  }
  if (typeof config.borderRadius === "number" && Number.isFinite(config.borderRadius)) {
    style.borderRadius = `${Math.max(0, Math.min(24, config.borderRadius))}px`;
  }
  if (typeof config.opacity === "number" && Number.isFinite(config.opacity)) {
    style.opacity = Math.max(0, Math.min(1, config.opacity));
  }
  if (config.shadow === "soft") style.boxShadow = "0 6px 18px rgba(0,0,0,.24)";
  if (config.shadow === "strong") style.boxShadow = "0 12px 32px rgba(0,0,0,.42)";
  return style;
}

export function ProfileBlockContent({ block }: { block: ProfileBlock }) {
  if (!block.visible) return null;
  const title = typeof block.config.title === "string" ? block.config.title : "";
  const text = typeof block.config.text === "string" ? block.config.text : "";
  const url = safeExternalUrl(typeof block.config.url === "string" ? block.config.url : "");
  const imageUrl = safeImageUrl(typeof block.config.url === "string" ? block.config.url : "");
  const align = block.config.align === "center" ? "center" : block.config.align === "right" ? "right" : "left";
  const imageStyle: CSSProperties = {
    objectFit: block.config.fit === "contain" ? "contain" : "cover",
    objectPosition: `${imagePosition(block.config.positionX)}% ${imagePosition(block.config.positionY)}%`,
    ...imageEditStyle(block.config.imageEdit),
  };
  const appearanceStyle = blockAppearance(block.config);
  const fontSize = typeof block.config.fontSize === "number" && Number.isFinite(block.config.fontSize)
    ? Math.max(12, Math.min(36, block.config.fontSize))
    : 16;
  const textStyle: CSSProperties = {
    textAlign: align,
    fontFamily: block.config.fontFamily === "serif"
      ? "Georgia, serif"
      : block.config.fontFamily === "monospace" ? "ui-monospace, monospace" : "system-ui, sans-serif",
    fontSize: `${fontSize}px`,
    fontWeight: block.config.fontWeight === "bold" ? 700 : 400,
    fontStyle: block.config.italic === true ? "italic" : "normal",
    lineHeight: typeof block.config.lineHeight === "number" ? Math.max(0.8, Math.min(3, block.config.lineHeight)) : undefined,
    letterSpacing: typeof block.config.letterSpacing === "number" ? `${Math.max(-2, Math.min(10, block.config.letterSpacing))}px` : undefined,
  };
  const textLines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const textLink = safeExternalUrl(typeof block.config.linkUrl === "string" ? block.config.linkUrl : "");
  const textLinkLabel = typeof block.config.linkText === "string" && block.config.linkText
    ? block.config.linkText
    : textLink;
  const textContent = block.config.listStyle === "unordered" || block.config.listStyle === "ordered"
    ? block.config.listStyle === "ordered"
      ? <ol className="formatted-text-list" style={textStyle}>{textLines.map((line, index) => <li key={index}>{line}</li>)}</ol>
      : <ul className="formatted-text-list" style={textStyle}>{textLines.map((line, index) => <li key={index}>{line}</li>)}</ul>
    : <p className="formatted-text-paragraph" style={textStyle}>{text || "Write something about yourself."}</p>;
  const items = Array.isArray(block.config.items)
    ? block.config.items.filter((item): item is string => typeof item === "string")
    : [];

  switch (block.type) {
    case "ProfileHeader":
    case "HeaderBlock":
      return <section className="profile-block profile-header-block" style={appearanceStyle}><h2 style={textStyle}>{text || title || "Your heading"}</h2></section>;
    case "TextBlock":
      return <section className="profile-block text-block" style={appearanceStyle}>{title && <h3>{title}</h3>}{textContent}{textLink && <a className="block-link" href={textLink} target="_blank" rel="noreferrer">{textLinkLabel}</a>}</section>;
    case "CardBlock":
      return <section className="profile-block custom-profile-card" style={appearanceStyle}>{title && <h3>{title}</h3>}<p style={textStyle}>{text || "Add card content."}</p></section>;
    case "DividerBlock":
      return <hr className="profile-block profile-block-divider" style={{ borderColor: typeof block.config.backgroundColor === "string" ? block.config.backgroundColor : undefined, opacity: typeof block.config.opacity === "number" ? Math.max(0, Math.min(1, block.config.opacity)) : 1 }} />;
    case "QuoteBlock":
      return <section className="profile-block quote-block" style={appearanceStyle}>{title && <h3>{title}</h3>}<blockquote style={textStyle}>{text || "A thought worth keeping."}</blockquote>{textLink && <a className="block-link" href={textLink} target="_blank" rel="noreferrer">{textLinkLabel}</a>}</section>;
    case "ImageBlock":
      return <section className="profile-block image-block" style={appearanceStyle}><ProfileImage src={imageUrl} alt={title} style={imageStyle} /></section>;
    case "GalleryBlock": {
      const images = Array.isArray(block.config.images)
        ? block.config.images.filter((image): image is string => typeof image === "string").map(safeImageUrl).filter((image): image is string => Boolean(image))
        : [];
      return (
        <section className="profile-block gallery-block" style={appearanceStyle}>
          <h3>{title || "Gallery"}</h3>
          {images.length > 0 ? (
            <div className="profile-gallery">
              {images.map((image, index) => <ProfileImage key={`${image}-${index}`} src={image} alt={`${title || "Gallery"} ${index + 1}`} />)}
            </div>
          ) : <div className="block-placeholder">Add photos to your gallery</div>}
        </section>
      );
    }
    case "VideoBlock": {
      const directVideo = directMediaUrl(url, "video");
      const embed = videoEmbedUrl(url);
      return (
        <section className="profile-block" style={appearanceStyle}>
          <h3>{title || "Video"}</h3>
          {directVideo
            ? <video className="profile-media-player" src={directVideo} controls preload="metadata">Your browser does not support video playback.</video>
            : embed
              ? <iframe className="profile-media-embed" src={embed} title={title || "Video"} loading="lazy" referrerPolicy="strict-origin-when-cross-origin" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen />
              : url ? <a className="block-link" href={url} target="_blank" rel="noreferrer">Open video</a> : <div className="block-placeholder">Video</div>}
        </section>
      );
    }
    case "MusicBlock": {
      const directAudio = directMediaUrl(url, "audio");
      const embed = spotifyEmbedUrl(url);
      const musicCaption = [block.config.songName, block.config.artist]
        .filter((value): value is string => typeof value === "string" && value.trim().length > 0)
        .join(" · ");
      return (
        <section className="profile-block" style={appearanceStyle}>
          <h3>{title || "Music"}</h3>
          {musicCaption && <p className="profile-music-caption">{musicCaption}</p>}
          {directAudio
            ? <audio className="profile-media-player" src={directAudio} controls preload="metadata">Your browser does not support audio playback.</audio>
            : embed
              ? <iframe className="profile-media-embed profile-media-embed--music" src={embed} title={title || "Music"} loading="lazy" referrerPolicy="strict-origin-when-cross-origin" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" />
              : url ? <a className="block-link" href={url} target="_blank" rel="noreferrer">Open music</a> : <p>{text || "Add a favorite track or playlist."}</p>}
        </section>
      );
    }
    case "GameCollectionBlock":
    case "AnimeCollectionBlock":
    case "MovieCollectionBlock":
      return <section className="profile-block" style={appearanceStyle}><h3>{title || block.type.replace("CollectionBlock", "")}</h3>{text && <p>{text}</p>}{items.length ? <ul className="profile-collection-items">{items.map((item, index) => <li key={`${item}-${index}`}>{item}</li>)}</ul> : !text && <p>Add items to this collection.</p>}</section>;
    case "LinkBlock":
      return <section className="profile-block" style={appearanceStyle}><h3>{title || "Link"}</h3>{url ? <a className="block-link" href={url} target="_blank" rel="noreferrer">{text || url}</a> : <p>No link added.</p>}</section>;
    case "InterestBlock":
      return <section className="profile-block" style={appearanceStyle}><h3>{title || "Interests"}</h3>{items.length ? <div className="personal-profile-interests">{items.map((item, index) => <span key={`${item}-${index}`}>{item}</span>)}</div> : <p>Add interest labels in the inspector.</p>}</section>;
    case "SocialLinksBlock":
      return <section className="profile-block" style={appearanceStyle}><h3>{title || "Social links"}</h3>{url ? <a className="block-link" href={url} target="_blank" rel="noreferrer">{text || url}</a> : <p>Add a social profile.</p>}</section>;
    default:
      return null;
  }
}

export function ProfileRenderer({
  data,
  hideContent = false,
  hideBlocks = false,
  canvasHeight: canvasHeightOverride,
}: {
  data: ProfileData;
  hideContent?: boolean;
  hideBlocks?: boolean;
  canvasHeight?: string;
}) {
  const coverUrl = safeImageUrl(data.user.coverUrl);
  const avatarUrl = safeImageUrl(data.user.avatarUrl);
  const backgroundUrl = safeImageUrl(
    typeof data.profile.theme.backgroundImageUrl === "string" ? data.profile.theme.backgroundImageUrl : undefined,
  );
  const backgroundColor = safeProfileBackground(data.profile.theme.background);
  const columns = data.profile.theme.columns === 2 || data.profile.theme.columns === 3
    ? data.profile.theme.columns
    : 1;
  const [coverFailed, setCoverFailed] = useState(false);
  const [backgroundFailed, setBackgroundFailed] = useState(false);
  useEffect(() => {
    setCoverFailed(false);
    setBackgroundFailed(false);
  }, [coverUrl, backgroundUrl]);
  const initials = data.user.displayName
    .split(" ")
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
  const freeformRows = profileCanvasRows(data.profile.blocks, columns);
  const freeformBlocks = data.profile.blocks
    .map((block, index) => ({ block, index, layout: resolveProfileBlockLayout(block, index, data.profile.blocks, columns) }))
    .filter(({ block }) => block.visible)
    .sort((a, b) => a.layout.zIndex - b.layout.zIndex);
  const canvasHeight = canvasHeightOverride ?? `max(calc(100vh - var(--topbar-height)), ${freeformRows * 160}px)`;

  return (
    <div
      className="personal-profile personal-profile--freeform"
      style={{
        background: backgroundColor,
        minHeight: hideContent ? 360 : undefined,
        ...(!hideContent ? { height: canvasHeight } : {}),
      }}
    >
      {backgroundUrl && !backgroundFailed && (
        <img
          className="personal-profile-background"
          src={backgroundUrl}
          alt=""
          aria-hidden="true"
          style={{
            objectPosition: `${imagePosition(data.profile.theme.backgroundPositionX)}% ${imagePosition(data.profile.theme.backgroundPositionY)}%`,
            objectFit: data.profile.theme.backgroundSize === "contain" ? "contain" : "cover",
            ...imageEditStyle(data.profile.theme.backgroundEdit),
          }}
          onError={() => setBackgroundFailed(true)}
        />
      )}
      {!hideContent && (
        <>
          <div className={`personal-profile-cover personal-profile-cover--canvas${!coverUrl || coverFailed ? " has-no-cover" : ""}`}>
            {coverUrl && !coverFailed && (
              <img
                src={coverUrl}
                alt=""
                style={{
                  objectPosition: `${imagePosition(data.profile.theme.coverPositionX)}% ${imagePosition(data.profile.theme.coverPositionY)}%`,
                  ...imageEditStyle(data.profile.theme.coverEdit),
                }}
                onError={() => setCoverFailed(true)}
              />
            )}
          </div>
          <div className="profile-identity-layer">
            <header className="personal-profile-header">
              {avatarUrl
                ? <ProfileImage
                    src={avatarUrl}
                    alt={data.user.displayName}
                    className="personal-profile-avatar"
                    style={{
                      objectPosition: `${imagePosition(data.profile.theme.avatarPositionX)}% ${imagePosition(data.profile.theme.avatarPositionY)}%`,
                      ...imageEditStyle(data.profile.theme.avatarEdit),
                    }}
                  />
                : <span className="profile-avatar-fallback" aria-hidden="true">{initials}</span>}
              <div><h1>{data.user.displayName}</h1><p>@{data.user.username}</p></div>
            </header>
            {data.user.bio && <p className="personal-profile-bio">{data.user.bio}</p>}
            {data.interests.length > 0 && (
              <section className="personal-profile-interests">
                {data.interests.map((interest) => <span key={interest.id}>{interest.name}</span>)}
              </section>
            )}
          </div>
          {!hideBlocks && (
            <div className="profile-block-canvas" style={{ height: canvasHeight }}>
              {freeformBlocks.map(({ block, index, layout }) => (
                <div
                  className="freeform-block-shell"
                  key={block.id ?? `${block.type}-${index}`}
                  style={{
                    left: `${layout.x}%`,
                    top: `${layout.y}%`,
                    width: `${layout.width}%`,
                    height: `${layout.height}%`,
                    zIndex: layout.zIndex,
                    transform: `rotate(${layout.rotation}deg)`,
                  }}
                >
                  <ProfileBlockContent block={block} />
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
