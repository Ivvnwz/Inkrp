export type DiscoveryProfilePreview = {
  background: string | null;
  backgroundImageUrl: string | null;
  layoutMode: "columns" | "freeform";
  columns: 1 | 2 | 3;
  featuredBlock: {
    type: string;
    title: string | null;
    text: string | null;
    imageUrl: string | null;
  } | null;
};

type PreviewSource = {
  theme: unknown;
  blocks: Array<{ type: string; config: unknown }>;
} | null;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function excerpt(value: unknown, limit: number) {
  return typeof value === "string" ? value.trim().slice(0, limit) || null : null;
}

export function buildDiscoveryProfilePreview(profile: PreviewSource): DiscoveryProfilePreview | null {
  if (!profile) return null;

  const theme = isRecord(profile.theme) ? profile.theme : {};
  const block = profile.blocks[0];
  const config = block && isRecord(block.config) ? block.config : {};
  const galleryImages = Array.isArray(config.images) ? config.images : [];
  const imageUrl = block?.type === "ImageBlock" && typeof config.url === "string"
    ? config.url.slice(0, 2048)
    : block?.type === "GalleryBlock" && typeof galleryImages[0] === "string"
      ? galleryImages[0].slice(0, 2048)
      : null;
  const columns = theme.columns === 2 || theme.columns === 3 ? theme.columns : 1;
  const featuredBlock = block
    ? {
        type: block.type,
        title: excerpt(config.title, 80),
        text: excerpt(config.text, 140),
        imageUrl,
      }
    : null;

  return {
    background: excerpt(theme.background, 160),
    backgroundImageUrl: excerpt(theme.backgroundImageUrl, 2048),
    layoutMode: theme.layoutMode === "freeform" ? "freeform" : "columns",
    columns,
    featuredBlock,
  };
}
