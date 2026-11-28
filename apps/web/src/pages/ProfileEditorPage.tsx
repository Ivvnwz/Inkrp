import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Plus, Trash2, ChevronUp, ChevronDown, Eye, EyeOff } from "lucide-react";
import { ProfileRenderer } from "../components/profile/ProfileRenderer";
import { ImagePositionControls, ImageUploadButton, ImageUrlField } from "../components/profile/ProfileImageControls";
import { MediaLibraryDialog } from "../components/profile/MediaLibraryDialog";
import { ImageEditorDialog, type ImageEditSettings } from "../components/profile/ImageEditorDialog";
import { ProfileModal } from "../components/profile/ProfileModal";
import { FreeformLayoutEditor } from "../components/profile/FreeformLayoutEditor";
import { ProfileElementLibrary, ProfileLayersPanel, profileElements } from "../components/profile/ProfileEditorPanels";
import { ProfileEditorToolbar } from "../components/profile/ProfileEditorToolbar";
import { resolveProfileBlockLayout } from "../utils/profileLayout";
import type { Interest, ProfileBlock, ProfileData } from "../types/profileBlock";

type MediaTarget =
  | { kind: "avatar" }
  | { kind: "cover" }
  | { kind: "background" }
  | { kind: "block"; index: number }
  | { kind: "gallery"; index: number };
type EditableImageTarget =
  | { kind: "avatar" }
  | { kind: "cover" }
  | { kind: "background" }
  | { kind: "block"; index: number };
type EditingImage = {
  target: EditableImageTarget;
  source: string;
  sourceFile?: File;
  previousUrl: string | null;
};
type BackgroundDraft = {
  mode: "solid" | "gradient";
  color: string;
  start: string;
  end: string;
  angle: number;
  imageUrl: string;
  positionX: number;
  positionY: number;
  size: "cover" | "contain";
  showContent: boolean;
  imageEdit: ImageEditSettings | null;
};
type TextEditorDraft = {
  title: string;
  text: string;
  align: "left" | "center" | "right";
  fontFamily: "system" | "serif" | "monospace";
  fontSize: number;
  fontWeight: "normal" | "bold";
  italic: boolean;
  listStyle: "none" | "unordered" | "ordered";
  linkUrl: string;
  linkText: string;
};
type EditorHistory = {
  past: ProfileData[];
  future: ProfileData[];
  current: ProfileData | null;
};

const maxImageBytes = 8 * 1024 * 1024;
const allowedImageTypes = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
const blockTypes = profileElements.map((element) => element.type);

function profileSignature(data: ProfileData) {
  return JSON.stringify({
    displayName: data.user.displayName,
    bio: data.user.bio,
    avatarUrl: data.user.avatarUrl,
    coverUrl: data.user.coverUrl,
    theme: data.profile.theme,
    isPrivate: data.profile.isPrivate,
    blocks: data.profile.blocks,
  });
}

function positionValue(theme: ProfileData["profile"]["theme"], field: string) {
  const value = theme[field];
  return typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 50;
}

function colorValue(value: unknown, fallback = "#151819") {
  if (typeof value !== "string") return fallback;
  if (/^#[\da-f]{6}$/i.test(value)) return value;
  if (/^#[\da-f]{3}$/i.test(value)) return `#${value[1]}${value[1]}${value[2]}${value[2]}${value[3]}${value[3]}`;
  return fallback;
}

function boundedConfigValue(value: unknown, fallback: number, min: number, max: number) {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(min, Math.min(max, value))
    : fallback;
}

function gradientParts(value: unknown) {
  if (typeof value !== "string") return null;
  const match = value.match(/^linear-gradient\(((?:[0-9]|[1-9]\d|[12]\d\d|3[0-5]\d|360)deg),\s*(#[\da-f]{6}),\s*(#[\da-f]{6})\)$/i);
  return match
    ? { angle: Number.parseInt(match[1], 10), start: colorValue(match[2]), end: colorValue(match[3]) }
    : null;
}

function draftBackgroundValue(draft: BackgroundDraft) {
  return draft.mode === "gradient"
    ? `linear-gradient(${draft.angle}deg, ${draft.start}, ${draft.end})`
    : draft.color;
}

function imageEditValue(value: unknown): ImageEditSettings | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const edit = value as Record<string, unknown>;
  const numeric = (key: keyof ImageEditSettings, fallback: number, min: number, max: number) => {
    const item = edit[key];
    return typeof item === "number" && Number.isFinite(item) ? Math.max(min, Math.min(max, item)) : fallback;
  };
  const allowedFilters = new Set(["none", "grayscale", "sepia"]);
  return {
    positionX: numeric("positionX", 50, 0, 100),
    positionY: numeric("positionY", 50, 0, 100),
    zoom: numeric("zoom", 100, 100, 300),
    width: numeric("width", 0, 0, 2048),
    height: numeric("height", 0, 0, 2048),
    rotation: numeric("rotation", 0, 0, 270),
    flipHorizontal: edit.flipHorizontal === true,
    flipVertical: edit.flipVertical === true,
    brightness: numeric("brightness", 100, 50, 150),
    contrast: numeric("contrast", 100, 50, 150),
    saturation: numeric("saturation", 100, 0, 200),
    filter: allowedFilters.has(String(edit.filter)) ? edit.filter as ImageEditSettings["filter"] : "none",
  };
}

export function ProfileEditorPage() {
  const [data, setData] = useState<ProfileData | null>(null);
  const [availableInterests, setAvailableInterests] = useState<Interest[]>([]);
  const [customInterest, setCustomInterest] = useState("");
  const [status, setStatus] = useState("");
  const [interestBusy, setInterestBusy] = useState(false);
  const [uploading, setUploading] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saveState, setSaveState] = useState<"saved" | "unsaved" | "error">("saved");
  const [historyState, setHistoryState] = useState({ canUndo: false, canRedo: false });
  const [selectedBlockIndex, setSelectedBlockIndex] = useState<number | null>(null);
  const [editorPanelOpen, setEditorPanelOpen] = useState(true);
  const [zoom, setZoom] = useState(100);
  const [viewport, setViewport] = useState<"desktop" | "mobile">("desktop");
  const [previewMode, setPreviewMode] = useState(false);
  const [mediaTarget, setMediaTarget] = useState<MediaTarget | null>(null);
  const [editingImage, setEditingImage] = useState<EditingImage | null>(null);
  const [backgroundEditorOpen, setBackgroundEditorOpen] = useState(false);
  const [backgroundDraft, setBackgroundDraft] = useState<BackgroundDraft | null>(null);
  const [editingTextBlockIndex, setEditingTextBlockIndex] = useState<number | null>(null);
  const [textEditorDraft, setTextEditorDraft] = useState<TextEditorDraft | null>(null);
  const previewUrls = useRef(new Set<string>());
  const selectedBlockEditorRef = useRef<HTMLElement | null>(null);
  const loadedRef = useRef(false);
  const latestDataRef = useRef<ProfileData | null>(null);
  const uploadingRef = useRef(uploading);
  const lastSavedSignatureRef = useRef("");
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveInFlightRef = useRef(false);
  const saveAgainRef = useRef(false);
  const historyRef = useRef<EditorHistory>({ past: [], future: [], current: null });
  const skipHistoryRef = useRef(false);
  latestDataRef.current = data;
  uploadingRef.current = uploading;

  async function load() {
    const [profileResponse, interestsResponse] = await Promise.all([
      fetch("/api/profile/me", { credentials: "include" }),
      fetch("/api/interests"),
    ]);
    if (!profileResponse.ok) throw new Error("Unable to load profile.");
    if (!interestsResponse.ok) throw new Error("Unable to load interests.");
    const profileData = await profileResponse.json() as ProfileData;
    const normalizedData: ProfileData = {
      ...profileData,
      profile: {
        ...profileData.profile,
        theme: { ...profileData.profile.theme, layoutMode: "freeform" },
      },
    };
    loadedRef.current = true;
    latestDataRef.current = normalizedData;
    historyRef.current.current = normalizedData;
    lastSavedSignatureRef.current = profileSignature(normalizedData);
    setData(normalizedData);
    setAvailableInterests((await interestsResponse.json()).interests);
  }

  useEffect(() => { load().catch((error: unknown) => setStatus(error instanceof Error ? error.message : "Unable to load profile.")); }, []);
  useEffect(() => {
    if (!data) return;
    if (skipHistoryRef.current) {
      skipHistoryRef.current = false;
      historyRef.current.current = data;
      return;
    }
    const previous = historyRef.current.current;
    if (previous && previous !== data) {
      historyRef.current.past.push(previous);
      if (historyRef.current.past.length > 100) historyRef.current.past.shift();
      historyRef.current.future = [];
    }
    historyRef.current.current = data;
    syncHistoryState();
  }, [data]);
  useEffect(() => {
    if (selectedBlockIndex !== null) selectedBlockEditorRef.current?.scrollIntoView({ block: "start" });
  }, [selectedBlockIndex]);
  useEffect(() => () => {
    previewUrls.current.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  function patchUser(field: "displayName" | "bio" | "avatarUrl" | "coverUrl", value: string | null) {
    setData((current) => current
      ? {
          ...current,
          user: {
            ...current.user,
            [field]: field === "displayName" ? value ?? "" : value || null,
          },
        }
      : current);
  }

  function patchTheme(field: string, value: unknown) {
    setData((current) => {
      if (!current) return current;
      const theme = { ...current.profile.theme, [field]: value };
      return { ...current, profile: { ...current.profile, theme } };
    });
  }

  async function uploadImage(
    file: File,
    setImageUrl: (url: string | null) => void,
    previousUrl: string | null,
    imagePreviewUrl?: string,
    onUploaded?: (url: string) => void,
  ): Promise<boolean> {
    if (!allowedImageTypes.has(file.type)) {
      setStatus("Choose a JPEG, PNG, WebP, or GIF image.");
      return false;
    }
    if (file.size > maxImageBytes) {
      setStatus("Images must be 8 MB or smaller.");
      return false;
    }

    const previewUrl = imagePreviewUrl ?? URL.createObjectURL(file);
    previewUrls.current.add(previewUrl);
    setImageUrl(previewUrl);
    setUploading((count) => count + 1);
    setStatus("");
    try {
      const response = await fetch("/api/media", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": file.type },
        body: file,
      });
      const body = await response.json() as { media?: { url?: string }; error?: string };
      if (!response.ok || !body.media?.url) {
        throw new Error(body.error ?? "Unable to upload image.");
      }
      setImageUrl(body.media.url);
      onUploaded?.(body.media.url);
      setStatus("Image uploaded. Save changes to publish it.");
      return true;
    } catch (cause: unknown) {
      setImageUrl(previousUrl);
      setStatus(cause instanceof Error ? cause.message : "Unable to upload image.");
      return false;
    } finally {
      previewUrls.current.delete(previewUrl);
      URL.revokeObjectURL(previewUrl);
      setUploading((count) => Math.max(0, count - 1));
    }
  }

  function appendGalleryImage(index: number, url: string) {
    setData((current) => {
      if (!current) return current;
      const block = current.profile.blocks[index];
      if (!block) return current;
      const images = Array.isArray(block.config.images)
        ? block.config.images.filter((image): image is string => typeof image === "string")
        : [];
      const blocks = current.profile.blocks.map((item, blockIndex) =>
        blockIndex === index
          ? { ...item, config: { ...item.config, images: [...images, url] } }
          : item,
      );
      return { ...current, profile: { ...current.profile, blocks } };
    });
  }

  function replaceGalleryImage(index: number, previousUrl: string, nextUrl: string | null) {
    setData((current) => {
      if (!current) return current;
      const block = current.profile.blocks[index];
      if (!block || !Array.isArray(block.config.images)) return current;
      const images = block.config.images
        .filter((image): image is string => typeof image === "string")
        .flatMap((image) => image === previousUrl ? nextUrl ? [nextUrl] : [] : [image]);
      const blocks = current.profile.blocks.map((item, blockIndex) =>
        blockIndex === index ? { ...item, config: { ...item.config, images } } : item,
      );
      return { ...current, profile: { ...current.profile, blocks } };
    });
  }

  async function uploadGalleryImages(index: number, files: File[]) {
    const existing = data?.profile.blocks[index]?.config.images;
    const count = Array.isArray(existing) ? existing.length : 0;
    if (count + files.length > 12) {
      setStatus("A gallery can contain at most 12 images.");
      return;
    }
    for (const file of files) {
      if (!allowedImageTypes.has(file.type) || file.size > maxImageBytes) {
        setStatus(allowedImageTypes.has(file.type)
          ? "Images must be 8 MB or smaller."
          : "Choose a JPEG, PNG, WebP, or GIF image.");
        continue;
      }
      const previewUrl = URL.createObjectURL(file);
      appendGalleryImage(index, previewUrl);
      await uploadImage(file, (url) => replaceGalleryImage(index, previewUrl, url), null, previewUrl);
    }
  }

  function addBlock(type: string) {
    if (!data) return;
    const position = data.profile.blocks.length;
    const element = profileElements.find((candidate) => candidate.type === type);
    const baseConfig = type === "TextBlock"
      ? { title: "Text", text: "Add your text", align: "left" }
      : type === "HeaderBlock"
        ? { title: "Heading", text: "Your heading" }
      : type === "ImageBlock"
        ? { title: "Image", url: "", positionX: 50, positionY: 50, fit: "cover" }
        : type === "GalleryBlock"
          ? { title: "Gallery", images: [] }
          : type === "MusicBlock"
            ? { title: "Music", songName: "", artist: "", url: "" }
          : type === "LinkBlock"
            ? { title: "Link", text: "", url: "" }
          : type === "InterestBlock"
            ? { title: "Interests", items: data.interests.map(({ name }) => name) }
          : type.includes("Collection")
            ? { title: element?.label ?? "Collection", text: "", items: [] }
          : type === "DividerBlock"
            ? { title: "Divider" }
          : type === "CardBlock"
            ? { title: "Card", text: "Add card content" }
          : { title: type.replace("Block", "") };
    const rows = Math.max(4, Math.ceil((position + 1) / 2));
    const cellHeight = 100 / rows;
    const config = {
      ...baseConfig,
      layerName: element?.label ?? type,
      layoutX: position % 2 === 0 ? 2 : 52,
      layoutY: Math.floor(position / 2) * cellHeight + cellHeight * 0.04,
      layoutWidth: 46,
      layoutHeight: cellHeight * 0.92,
      layoutRotation: 0,
      layoutLocked: false,
      zIndex: position + 1,
    };
    setData({
      ...data,
      profile: {
        ...data.profile,
        blocks: [...data.profile.blocks, { type, position, visible: true, config }],
      },
    });
    setSelectedBlockIndex(position);
    setEditorPanelOpen(true);
  }

  function duplicateBlock(index: number) {
    const block = data?.profile.blocks[index];
    if (!data || !block) return;
    const position = data.profile.blocks.length;
    const originalName = typeof block.config.layerName === "string"
      ? block.config.layerName
      : typeof block.config.title === "string" ? block.config.title : block.type;
    const clone: ProfileBlock = { ...block, id: undefined, config: { ...block.config } };
    const columns = data.profile.theme.columns === 2 || data.profile.theme.columns === 3 ? data.profile.theme.columns : 1;
    const layout = resolveProfileBlockLayout(block, index, data.profile.blocks, columns);
    const config = {
      ...clone.config,
      layerName: `${originalName} copy`,
      layoutX: Math.min(100 - layout.width, layout.x + 3),
      layoutY: Math.min(100 - layout.height, layout.y + 3),
      zIndex: Math.min(40, data.profile.blocks.length),
    };
    setData({
      ...data,
      profile: {
        ...data.profile,
        blocks: [...data.profile.blocks, { ...clone, position, config }],
      },
    });
    setSelectedBlockIndex(position);
    setEditorPanelOpen(true);
  }

  function reorderLayers(fromBlockIndex: number, toBlockIndex: number) {
    if (!data || fromBlockIndex === toBlockIndex) return;
    const ordered = data.profile.blocks
      .map((block, index) => ({ block, index, zIndex: resolveProfileBlockLayout(block, index, data.profile.blocks, data.profile.theme.columns === 2 || data.profile.theme.columns === 3 ? data.profile.theme.columns : 1).zIndex }))
      .sort((a, b) => b.zIndex - a.zIndex);
    const from = ordered.findIndex(({ index }) => index === fromBlockIndex);
    const to = ordered.findIndex(({ index }) => index === toBlockIndex);
    if (from < 0 || to < 0) return;
    const [moved] = ordered.splice(from, 1);
    ordered.splice(to, 0, moved);
    const zIndices = new Map(ordered.map(({ index }, layerIndex) => [index, ordered.length - layerIndex - 1]));
    setData({
      ...data,
      profile: {
        ...data.profile,
        blocks: data.profile.blocks.map((block, index) => ({
          ...block,
          config: { ...block.config, zIndex: zIndices.get(index) ?? 0 },
        })),
      },
    });
  }

  function removeBlock(index: number) {
    setData((current) => {
      if (!current) return current;
      const blocks = current.profile.blocks
        .filter((_, blockIndex) => blockIndex !== index)
        .map((block, position) => ({ ...block, position }));
      return { ...current, profile: { ...current.profile, blocks } };
    });
    setSelectedBlockIndex((current) => current === index ? null : current !== null && current > index ? current - 1 : current);
  }

  function moveBlock(index: number, offset: number) {
    const target = index + offset;
    if (!data || target < 0 || target >= data.profile.blocks.length) return;
    setSelectedBlockIndex((selected) => selected === index ? target : selected === target ? index : selected);
    setData((current) => {
      if (!current) return current;
      const blocks = [...current.profile.blocks];
      [blocks[index], blocks[target]] = [blocks[target], blocks[index]];
      return {
        ...current,
        profile: { ...current.profile, blocks: blocks.map((block, position) => ({ ...block, position })) },
      };
    });
  }

  function updateBlock(index: number, patch: Partial<ProfileBlock>) {
    setData((current) => {
      if (!current) return current;
      const blocks = current.profile.blocks.map((block, blockIndex) =>
        blockIndex === index ? { ...block, ...patch } : block,
      );
      return { ...current, profile: { ...current.profile, blocks } };
    });
  }

  function updateBlockConfig(index: number, patch: Record<string, unknown>) {
    setData((current) => {
      if (!current) return current;
      const blocks = current.profile.blocks.map((block, blockIndex) =>
        blockIndex === index ? { ...block, config: { ...block.config, ...patch } } : block,
      );
      return { ...current, profile: { ...current.profile, blocks } };
    });
  }

  function updateNumericBlockConfig(index: number, field: string, value: string, min: number, max: number) {
    const numericValue = Number(value);
    if (!Number.isFinite(numericValue)) return;
    updateBlockConfig(index, { [field]: Math.max(min, Math.min(max, numericValue)) });
  }

  function setBlockColorsEnabled(index: number, enabled: boolean) {
    setData((current) => {
      if (!current) return current;
      const blocks = current.profile.blocks.map((block, blockIndex) => {
        if (blockIndex !== index) return block;
        if (enabled) {
          return {
            ...block,
            config: {
              ...block.config,
              backgroundColor: typeof block.config.backgroundColor === "string" ? block.config.backgroundColor : "#252b2e",
              textColor: typeof block.config.textColor === "string" ? block.config.textColor : "#e5e7eb",
            },
          };
        }
        const config = { ...block.config };
        delete config.backgroundColor;
        delete config.textColor;
        return { ...block, config };
      });
      return { ...current, profile: { ...current.profile, blocks } };
    });
  }

  function openTextEditor(index: number) {
    const config = data?.profile.blocks[index]?.config;
    if (!config) return;
    const fontSize = typeof config.fontSize === "number" && Number.isFinite(config.fontSize)
      ? Math.max(12, Math.min(36, config.fontSize))
      : 16;
    setTextEditorDraft({
      title: typeof config.title === "string" ? config.title : "",
      text: typeof config.text === "string" ? config.text : "",
      align: config.align === "center" || config.align === "right" ? config.align : "left",
      fontFamily: config.fontFamily === "serif" || config.fontFamily === "monospace" ? config.fontFamily : "system",
      fontSize,
      fontWeight: config.fontWeight === "bold" ? "bold" : "normal",
      italic: config.italic === true,
      listStyle: config.listStyle === "unordered" || config.listStyle === "ordered" ? config.listStyle : "none",
      linkUrl: typeof config.linkUrl === "string" ? config.linkUrl : "",
      linkText: typeof config.linkText === "string" ? config.linkText : "",
    });
    setEditingTextBlockIndex(index);
  }

  function closeTextEditor() {
    setEditingTextBlockIndex(null);
    setTextEditorDraft(null);
  }

  function applyTextEditor() {
    if (editingTextBlockIndex === null || !textEditorDraft) return;
    updateBlockConfig(editingTextBlockIndex, textEditorDraft);
    closeTextEditor();
  }

  function openBackgroundEditor() {
    const currentBackground = typeof data?.profile.theme.background === "string"
      ? data.profile.theme.background
      : "#151819";
    const gradient = gradientParts(currentBackground);
    setBackgroundDraft({
      mode: gradient ? "gradient" : "solid",
      color: colorValue(currentBackground),
      start: gradient?.start ?? "#151819",
      end: gradient?.end ?? "#4b6580",
      angle: gradient?.angle ?? 135,
      imageUrl: typeof data?.profile.theme.backgroundImageUrl === "string" ? data.profile.theme.backgroundImageUrl : "",
      positionX: data ? positionValue(data.profile.theme, "backgroundPositionX") : 50,
      positionY: data ? positionValue(data.profile.theme, "backgroundPositionY") : 50,
      size: data?.profile.theme.backgroundSize === "contain" ? "contain" : "cover",
      showContent: true,
      imageEdit: imageEditValue(data?.profile.theme.backgroundEdit),
    });
    setBackgroundEditorOpen(true);
  }

  function saveBackgroundDraft() {
    if (!backgroundDraft) return;
    setData((current) => current
      ? {
          ...current,
          profile: {
            ...current.profile,
            theme: {
              ...current.profile.theme,
              background: draftBackgroundValue(backgroundDraft),
              backgroundImageUrl: backgroundDraft.imageUrl || null,
              backgroundPositionX: backgroundDraft.positionX,
              backgroundPositionY: backgroundDraft.positionY,
              backgroundSize: backgroundDraft.size,
              backgroundEdit: backgroundDraft.imageEdit,
            },
          },
        }
      : current);
    setBackgroundEditorOpen(false);
    setBackgroundDraft(null);
  }

  function cancelBackgroundDraft() {
    setBackgroundEditorOpen(false);
    setBackgroundDraft(null);
  }

  function targetImageUrl(target: EditableImageTarget) {
    if (!data) return null;
    switch (target.kind) {
      case "avatar":
        return data.user.avatarUrl;
      case "cover":
        return data.user.coverUrl;
      case "background":
        if (backgroundEditorOpen && backgroundDraft) return backgroundDraft.imageUrl || null;
        return typeof data.profile.theme.backgroundImageUrl === "string" ? data.profile.theme.backgroundImageUrl : null;
      case "block": {
        const url = data.profile.blocks[target.index]?.config.url;
        return typeof url === "string" ? url : null;
      }
    }
  }

  function openImageEditor(target: EditableImageTarget, source: string, sourceFile?: File) {
    const previewSource = sourceFile ? URL.createObjectURL(sourceFile) : source;
    if (sourceFile) previewUrls.current.add(previewSource);
    setEditingImage({
      target,
      source: previewSource,
      sourceFile,
      previousUrl: targetImageUrl(target),
    });
  }

  function setTargetImageUrl(target: EditableImageTarget, url: string | null) {
    switch (target.kind) {
      case "avatar":
        patchUser("avatarUrl", url);
        break;
      case "cover":
        patchUser("coverUrl", url);
        break;
      case "background":
        if (backgroundEditorOpen) {
          setBackgroundDraft((current) => current ? { ...current, imageUrl: url ?? "" } : current);
        } else {
          patchTheme("backgroundImageUrl", url);
        }
        break;
      case "block":
        updateBlockConfig(target.index, { url });
        break;
    }
  }

  function setTargetImage(target: EditableImageTarget, url: string | null, edits: ImageEditSettings | null) {
    setTargetImageUrl(target, url);
    switch (target.kind) {
      case "avatar":
        patchTheme("avatarEdit", edits);
        break;
      case "cover":
        patchTheme("coverEdit", edits);
        break;
      case "background":
        if (backgroundEditorOpen) {
          setBackgroundDraft((current) => current ? { ...current, imageEdit: edits } : current);
        } else {
          patchTheme("backgroundEdit", edits);
        }
        break;
      case "block":
        updateBlockConfig(target.index, { imageEdit: edits });
        break;
    }
  }

  function cancelImageEdit() {
    if (editingImage?.source.startsWith("blob:")) {
      previewUrls.current.delete(editingImage.source);
      URL.revokeObjectURL(editingImage.source);
    }
    setEditingImage(null);
  }

  async function applyImageEdit(settings: ImageEditSettings, editedFile?: File) {
    const current = editingImage;
    if (!current) return;
    setEditingImage(null);

    if (!editedFile) {
      setTargetImage(current.target, current.source, settings);
      return;
    }

    if (current.sourceFile && editedFile !== current.sourceFile) {
      const originalSaved = await uploadImage(current.sourceFile, () => undefined, null);
      if (!originalSaved) {
        cancelImagePreview(current.source);
        return;
      }
    }

    const savedEdits = editedFile.type === "image/gif" ? settings : null;
    const saved = await uploadImage(
      editedFile,
      (url) => setTargetImageUrl(current.target, url),
      current.previousUrl,
      undefined,
      (url) => setTargetImage(current.target, url, savedEdits),
    );
    if (current.source.startsWith("blob:")) cancelImagePreview(current.source);
    if (!saved) setStatus("The edited image was not saved.");
  }

  function cancelImagePreview(source: string) {
    if (!source.startsWith("blob:")) return;
    previewUrls.current.delete(source);
    URL.revokeObjectURL(source);
  }

  function selectMedia(url: string) {
    if (!mediaTarget) return;
    if (mediaTarget.kind === "gallery") {
      appendGalleryImage(mediaTarget.index, url);
    } else {
      openImageEditor(mediaTarget, url);
    }
    setMediaTarget(null);
  }

  function syncHistoryState() {
    setHistoryState({
      canUndo: historyRef.current.past.length > 0,
      canRedo: historyRef.current.future.length > 0,
    });
  }

  function undo() {
    const history = historyRef.current;
    const previous = history.past.pop();
    if (!previous || !history.current) return;
    history.future.push(history.current);
    history.current = previous;
    skipHistoryRef.current = true;
    setData(previous);
    syncHistoryState();
  }

  function redo() {
    const history = historyRef.current;
    const next = history.future.pop();
    if (!next || !history.current) return;
    history.past.push(history.current);
    history.current = next;
    skipHistoryRef.current = true;
    setData(next);
    syncHistoryState();
  }

  async function persistProfile(snapshot: ProfileData) {
    if (uploadingRef.current > 0) {
      saveAgainRef.current = true;
      return;
    }
    if (saveInFlightRef.current) {
      saveAgainRef.current = true;
      return;
    }
    saveInFlightRef.current = true;
    setSaving(true);
    setSaveState("unsaved");
    const signature = profileSignature(snapshot);
    try {
      const response = await fetch("/api/profile/me", {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName: snapshot.user.displayName,
          bio: snapshot.user.bio,
          avatarUrl: snapshot.user.avatarUrl,
          coverUrl: snapshot.user.coverUrl,
          theme: snapshot.profile.theme,
          isPrivate: snapshot.profile.isPrivate,
          blocks: snapshot.profile.blocks,
        }),
      });
      const body = await response.json();
      if (!response.ok) {
        throw new Error(body.error ?? "Unable to save profile.");
      }
      lastSavedSignatureRef.current = signature;
      setSaveState("saved");
      setStatus("");
    } catch (cause: unknown) {
      setStatus(cause instanceof Error ? cause.message : "Unable to save.");
      setSaveState("error");
    } finally {
      saveInFlightRef.current = false;
      setSaving(false);
      const current = latestDataRef.current;
      const needsSave = saveAgainRef.current ||
        (current !== null && profileSignature(current) !== lastSavedSignatureRef.current);
      saveAgainRef.current = false;
      if (needsSave && current && uploadingRef.current === 0) {
        saveTimerRef.current = setTimeout(() => void persistProfile(current), 300);
      }
    }
  }

  function save() {
    if (!data || uploading > 0) return;
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = null;
    void persistProfile(data);
  }

  useEffect(() => {
    if (!loadedRef.current || !data || uploading > 0) return;
    const signature = profileSignature(data);
    if (signature === lastSavedSignatureRef.current) return;
    setSaveState("unsaved");
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      saveTimerRef.current = null;
      void persistProfile(data);
    }, 1200);
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, [data, uploading]);

  useEffect(() => {
    function handleEditorShortcut(event: KeyboardEvent) {
      const target = event.target;
      const isTyping = target instanceof HTMLElement &&
        (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
      const modifier = event.ctrlKey || event.metaKey;
      if (isTyping) {
        if (modifier && event.key.toLowerCase() === "s") {
          event.preventDefault();
          save();
        }
        return;
      }
      if (modifier && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
      } else if (modifier && event.key.toLowerCase() === "d" && selectedBlockIndex !== null) {
        event.preventDefault();
        duplicateBlock(selectedBlockIndex);
      } else if (modifier && event.key.toLowerCase() === "s") {
        event.preventDefault();
        save();
      } else if ((event.key === "Delete" || event.key === "Backspace") && selectedBlockIndex !== null) {
        event.preventDefault();
        removeBlock(selectedBlockIndex);
      }
    }
    window.addEventListener("keydown", handleEditorShortcut);
    return () => window.removeEventListener("keydown", handleEditorShortcut);
  }, [selectedBlockIndex, data, uploading]);

  useEffect(() => () => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
  }, []);

  async function toggleInterest(interest: Interest) {
    if (!data || interestBusy) return;
    const selected = data.interests.some(({ id }) => id === interest.id);
    const interests = selected ? data.interests.filter(({ id }) => id !== interest.id) : [...data.interests, interest];
    setData({ ...data, interests });
    setInterestBusy(true);
    setStatus("");
    try {
      const response = await fetch("/api/profile/me/interests", {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ interestIds: interests.map(({ id }) => id) }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Unable to update interests.");
    } catch (cause: unknown) {
      setData((current) => current ? { ...current, interests: data.interests } : current);
      setStatus(cause instanceof Error ? cause.message : "Unable to update interests.");
    } finally {
      setInterestBusy(false);
    }
  }

  async function addCustomInterest() {
    if (!customInterest.trim() || interestBusy) return;
    setStatus("");
    try {
      const response = await fetch("/api/interests/custom", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: customInterest }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Unable to add interest.");
      setAvailableInterests((current) => [...current, body.interest].sort((a, b) => a.name.localeCompare(b.name)));
      await toggleInterest(body.interest);
      setCustomInterest("");
    } catch (cause: unknown) {
      setStatus(cause instanceof Error ? cause.message : "Unable to add interest.");
    }
  }

  if (!data) return <div className="page"><div className="empty-state">{status || "Loading profile..."}</div></div>;
  const selectedBlock = selectedBlockIndex === null ? undefined : data.profile.blocks[selectedBlockIndex];
  const columns = data.profile.theme.columns === 2 || data.profile.theme.columns === 3 ? data.profile.theme.columns : 1;
  const selectedLayout = selectedBlock && selectedBlockIndex !== null
    ? resolveProfileBlockLayout(selectedBlock, selectedBlockIndex, data.profile.blocks, columns)
    : undefined;
  const canvasHeight = "calc(100vh - var(--topbar-height) - var(--profile-editor-toolbar-height))";
  const toolbarStatus = status || (saving ? "Guardando…" : saveState === "unsaved" ? "Cambios pendientes" : saveState === "error" ? "Error al guardar" : "Guardado");

  return (
    <div className={`page profile-editor-page${previewMode ? " is-preview-mode" : ""}`}>
      <ProfileEditorToolbar
        status={toolbarStatus}
        saving={saving || uploading > 0}
        onSave={save}
        onUndo={undo}
        onRedo={redo}
        canUndo={historyState.canUndo}
        canRedo={historyState.canRedo}
        zoom={zoom}
        onZoomChange={setZoom}
        viewport={viewport}
        onViewportChange={setViewport}
        preview={previewMode}
        onPreviewChange={setPreviewMode}
      />

      <div className={`profile-editor-workspace${editorPanelOpen ? "" : " profile-editor-workspace--inspector-hidden"}`}>
        <aside className="profile-editor-left">
          <ProfileElementLibrary onAdd={addBlock} />
          <ProfileLayersPanel
            blocks={data.profile.blocks}
            selectedIndex={selectedBlockIndex}
            onSelect={(index) => {
              setSelectedBlockIndex(index);
              setEditorPanelOpen(true);
            }}
            onRename={(index, name) => updateBlockConfig(index, { layerName: name })}
            onToggleVisible={(index) => updateBlock(index, { visible: !data.profile.blocks[index]?.visible })}
            onToggleLock={(index) => updateBlockConfig(index, { layoutLocked: data.profile.blocks[index]?.config.layoutLocked !== true })}
            onDuplicate={duplicateBlock}
            onDelete={removeBlock}
            onReorder={reorderLayers}
          />
        </aside>

        <div className={`editor-preview${viewport === "mobile" ? " editor-preview--mobile" : ""}`}>
          <div
            className="profile-editor-canvas-surface"
            style={{
              width: viewport === "mobile" ? "390px" : "100%",
              height: canvasHeight,
              transform: `scale(${zoom / 100})`,
            }}
          >
            <ProfileRenderer
              data={backgroundDraft
                ? {
                    ...data,
                    profile: {
                      ...data.profile,
                      theme: {
                        ...data.profile.theme,
                        background: draftBackgroundValue(backgroundDraft),
                        backgroundImageUrl: backgroundDraft.imageUrl || null,
                        backgroundPositionX: backgroundDraft.positionX,
                        backgroundPositionY: backgroundDraft.positionY,
                        backgroundSize: backgroundDraft.size,
                        backgroundEdit: backgroundDraft.imageEdit,
                      },
                    },
                  }
                : data}
              hideContent={Boolean(backgroundEditorOpen && backgroundDraft && !backgroundDraft.showContent)}
              hideBlocks={!previewMode}
              canvasHeight={canvasHeight}
            />
            {!previewMode && !(backgroundEditorOpen && backgroundDraft && !backgroundDraft.showContent) && (
              <FreeformLayoutEditor
                blocks={data.profile.blocks}
                onChange={updateBlockConfig}
                columnCount={columns}
                selectedIndex={selectedBlockIndex}
                onSelect={setSelectedBlockIndex}
                canvasHeight={canvasHeight}
                overlay
              />
            )}
          </div>
        </div>

        <aside
          id="profile-editor-controls"
          className={`editor-controls${editorPanelOpen ? "" : " editor-controls--hidden"}`}
          aria-hidden={!editorPanelOpen || previewMode}
        >
          {!selectedBlock && (
            <>
          <section className="editor-panel">
            <h2>Identity</h2>
            <label>Display name<input value={data.user.displayName} onChange={(event) => patchUser("displayName", event.target.value)} /></label>
            <label>Bio<textarea value={data.user.bio ?? ""} onChange={(event) => patchUser("bio", event.target.value)} maxLength={500} /></label>
            <ImageUrlField
              label="Avatar URL"
              value={data.user.avatarUrl ?? ""}
              onChange={(value) => patchUser("avatarUrl", value)}
            />
            <button type="button" className="secondary-button image-editor-trigger" disabled={!data.user.avatarUrl} onClick={() => data.user.avatarUrl && openImageEditor({ kind: "avatar" }, data.user.avatarUrl)}>Edit avatar</button>
            <ImageUploadButton
              label="Upload avatar"
              disabled={uploading > 0}
              onFiles={(files) => files[0] && openImageEditor({ kind: "avatar" }, "", files[0])}
            />
            <button type="button" className="secondary-button" onClick={() => setMediaTarget({ kind: "avatar" })}>Choose uploaded avatar</button>
            <ImagePositionControls
              label="Adjust avatar crop"
              x={positionValue(data.profile.theme, "avatarPositionX")}
              y={positionValue(data.profile.theme, "avatarPositionY")}
              onChange={(axis, value) => patchTheme(`avatarPosition${axis}`, value)}
            />
            <ImageUrlField
              label="Cover URL"
              value={data.user.coverUrl ?? ""}
              onChange={(value) => patchUser("coverUrl", value)}
            />
            <button type="button" className="secondary-button image-editor-trigger" disabled={!data.user.coverUrl} onClick={() => data.user.coverUrl && openImageEditor({ kind: "cover" }, data.user.coverUrl)}>Edit cover</button>
            <ImageUploadButton
              label="Upload cover"
              disabled={uploading > 0}
              onFiles={(files) => files[0] && openImageEditor({ kind: "cover" }, "", files[0])}
            />
            <button type="button" className="secondary-button" onClick={() => setMediaTarget({ kind: "cover" })}>Choose uploaded cover</button>
            <ImagePositionControls
              label="Adjust cover crop"
              x={positionValue(data.profile.theme, "coverPositionX")}
              y={positionValue(data.profile.theme, "coverPositionY")}
              onChange={(axis, value) => patchTheme(`coverPosition${axis}`, value)}
            />
            <label className="checkbox-label"><input type="checkbox" checked={data.profile.isPrivate} onChange={(event) => setData({ ...data, profile: { ...data.profile, isPrivate: event.target.checked } })} /> Private profile</label>
          </section>

          <section className="editor-panel">
            <h2>Profile design</h2>
            <p className="editor-help">Set a solid color or gradient, add an image or GIF, and preview the background without profile content.</p>
            <button type="button" className="secondary-button" onClick={openBackgroundEditor}>Edit profile background</button>
          </section>

          <section className="editor-panel">
            <h2>Interests</h2>
            <div className="editor-interest-list">
              {availableInterests.map((interest) => (
                <button key={interest.id} disabled={interestBusy} className={data.interests.some(({ id }) => id === interest.id) ? "chip active" : "chip"} onClick={() => void toggleInterest(interest)}>{interest.name}</button>
              ))}
            </div>
            <div className="custom-interest"><input value={customInterest} onChange={(event) => setCustomInterest(event.target.value)} placeholder="Custom interest" /><button className="secondary-button" onClick={() => void addCustomInterest()} disabled={interestBusy}><Plus size={14} /></button></div>
          </section>
            </>
          )}

          {data.profile.blocks.map((block, index) => (
            selectedBlockIndex === index && (
            <section
              className="editor-panel block-editor"
              key={block.id ?? `${block.type}-${index}`}
              ref={selectedBlockEditorRef}
            >
              <span className="eyebrow">Selected card</span>
              <div className="block-editor-heading">
                <strong>{typeof block.config.layerName === "string" ? block.config.layerName : block.type.replace("Block", "")}</strong>
                <div>
                  <button onClick={() => moveBlock(index, -1)} aria-label="Move up"><ChevronUp size={15} /></button>
                  <button onClick={() => moveBlock(index, 1)} aria-label="Move down"><ChevronDown size={15} /></button>
                  <button onClick={() => updateBlock(index, { visible: !block.visible })} aria-label={block.visible ? "Hide" : "Show"}>{block.visible ? <Eye size={15} /> : <EyeOff size={15} />}</button>
                  <button onClick={() => removeBlock(index)} aria-label="Remove"><Trash2 size={15} /></button>
                </div>
              </div>
              <label>
                Nombre de capa
                <input
                  value={typeof block.config.layerName === "string" ? block.config.layerName : ""}
                  onChange={(event) => updateBlockConfig(index, { layerName: event.target.value })}
                />
              </label>
              <div className="profile-transform-grid">
                <label>X (%)<input type="number" min="0" max={100 - (selectedLayout?.width ?? 4)} step="0.5" value={selectedLayout?.x ?? 0} onChange={(event) => updateNumericBlockConfig(index, "layoutX", event.target.value, 0, 100 - (selectedLayout?.width ?? 4))} /></label>
                <label>Y (%)<input type="number" min="0" max={100 - (selectedLayout?.height ?? 2)} step="0.5" value={selectedLayout?.y ?? 0} onChange={(event) => updateNumericBlockConfig(index, "layoutY", event.target.value, 0, 100 - (selectedLayout?.height ?? 2))} /></label>
                <label>Ancho (%)<input type="number" min="4" max={100 - (selectedLayout?.x ?? 0)} step="0.5" value={selectedLayout?.width ?? 46} onChange={(event) => updateNumericBlockConfig(index, "layoutWidth", event.target.value, 4, 100 - (selectedLayout?.x ?? 0))} /></label>
                <label>Alto (%)<input type="number" min="2" max={100 - (selectedLayout?.y ?? 0)} step="0.5" value={selectedLayout?.height ?? 20} onChange={(event) => updateNumericBlockConfig(index, "layoutHeight", event.target.value, 2, 100 - (selectedLayout?.y ?? 0))} /></label>
              </div>
              <label>
                Rotación ({selectedLayout?.rotation ?? 0}°)
                <input type="range" min="-180" max="180" value={selectedLayout?.rotation ?? 0} onChange={(event) => updateBlockConfig(index, { layoutRotation: Number(event.target.value) })} />
              </label>
              <label>
                Opacidad ({Math.round(boundedConfigValue(block.config.opacity, 1, 0, 1) * 100)}%)
                <input type="range" min="0" max="100" value={Math.round(boundedConfigValue(block.config.opacity, 1, 0, 1) * 100)} onChange={(event) => updateBlockConfig(index, { opacity: Number(event.target.value) / 100 })} />
              </label>
              <label className="checkbox-label"><input type="checkbox" checked={block.visible} onChange={() => updateBlock(index, { visible: !block.visible })} /> Visible</label>
              <label className="checkbox-label"><input type="checkbox" checked={block.config.layoutLocked === true} onChange={() => updateBlockConfig(index, { layoutLocked: block.config.layoutLocked !== true })} /> Bloqueado</label>
              <label>Title<input value={typeof block.config.title === "string" ? block.config.title : ""} onChange={(event) => updateBlockConfig(index, { title: event.target.value })} /></label>
              <details className="block-appearance-editor">
                <summary>Block appearance</summary>
                <label className="checkbox-label">
                  <input
                    type="checkbox"
                    checked={typeof block.config.backgroundColor === "string" || typeof block.config.textColor === "string"}
                    onChange={(event) => setBlockColorsEnabled(index, event.target.checked)}
                  />
                  Customize colors
                </label>
                {(typeof block.config.backgroundColor === "string" || typeof block.config.textColor === "string") && (
                  <>
                    <label>Block background<input type="color" value={colorValue(block.config.backgroundColor)} onChange={(event) => updateBlockConfig(index, { backgroundColor: event.target.value })} /></label>
                    <label>Text color<input type="color" value={colorValue(block.config.textColor, "#e5e7eb")} onChange={(event) => updateBlockConfig(index, { textColor: event.target.value })} /></label>
                  </>
                )}
                <label>
                  Padding ({typeof block.config.padding === "number" ? block.config.padding : 16}px)
                  <input type="range" min="0" max="40" value={typeof block.config.padding === "number" ? Math.max(0, Math.min(40, block.config.padding)) : 16} onChange={(event) => updateBlockConfig(index, { padding: Number(event.target.value) })} />
                </label>
                <label>
                  Corner radius ({typeof block.config.borderRadius === "number" ? block.config.borderRadius : 6}px)
                  <input type="range" min="0" max="24" value={typeof block.config.borderRadius === "number" ? Math.max(0, Math.min(24, block.config.borderRadius)) : 6} onChange={(event) => updateBlockConfig(index, { borderRadius: Number(event.target.value) })} />
                </label>
                <label>Shadow
                  <select value={typeof block.config.shadow === "string" ? block.config.shadow : "none"} onChange={(event) => updateBlockConfig(index, { shadow: event.target.value })}>
                    <option value="none">None</option><option value="soft">Soft</option><option value="strong">Strong</option>
                  </select>
                </label>
              </details>
              {(block.type === "TextBlock" || block.type === "QuoteBlock" || block.type === "HeaderBlock" || block.type === "CardBlock" || block.type.includes("Collection")) && (
                <label>Content<textarea value={typeof block.config.text === "string" ? block.config.text : ""} onChange={(event) => updateBlockConfig(index, { text: event.target.value })} /></label>
              )}
              {block.type === "TextBlock" && (
                <>
                  <label>Font
                    <select value={typeof block.config.fontFamily === "string" ? block.config.fontFamily : "system"} onChange={(event) => updateBlockConfig(index, { fontFamily: event.target.value })}>
                      <option value="system">System</option><option value="serif">Serif</option><option value="monospace">Monospace</option>
                    </select>
                  </label>
                  <label>Font size ({boundedConfigValue(block.config.fontSize, 16, 12, 36)}px)
                    <input type="range" min="12" max="36" value={boundedConfigValue(block.config.fontSize, 16, 12, 36)} onChange={(event) => updateBlockConfig(index, { fontSize: Number(event.target.value) })} />
                  </label>
                  <div className="profile-transform-grid">
                    <label>Line height<input type="number" min="0.8" max="3" step="0.1" value={boundedConfigValue(block.config.lineHeight, 1.55, 0.8, 3)} onChange={(event) => updateNumericBlockConfig(index, "lineHeight", event.target.value, 0.8, 3)} /></label>
                    <label>Letter spacing<input type="number" min="-2" max="10" step="0.1" value={boundedConfigValue(block.config.letterSpacing, 0, -2, 10)} onChange={(event) => updateNumericBlockConfig(index, "letterSpacing", event.target.value, -2, 10)} /></label>
                  </div>
                  <label>Text alignment
                    <select value={block.config.align === "center" || block.config.align === "right" ? block.config.align : "left"} onChange={(event) => updateBlockConfig(index, { align: event.target.value })}>
                      <option value="left">Left</option><option value="center">Center</option><option value="right">Right</option>
                    </select>
                  </label>
                </>
              )}
              {(block.type === "TextBlock" || block.type === "QuoteBlock") && (
                <button type="button" className="secondary-button" onClick={() => openTextEditor(index)}>Edit text style</button>
              )}
              {block.type === "ImageBlock" && (
                <>
                  <ImageUrlField
                    label="Image URL"
                    value={typeof block.config.url === "string" ? block.config.url : ""}
                    onChange={(value) => updateBlockConfig(index, { url: value })}
                  />
                  <button type="button" className="secondary-button image-editor-trigger" disabled={typeof block.config.url !== "string" || !block.config.url} onClick={() => typeof block.config.url === "string" && openImageEditor({ kind: "block", index }, block.config.url)}>Edit image</button>
                  <ImageUploadButton
                    disabled={uploading > 0}
                    onFiles={(files) => files[0] && openImageEditor({ kind: "block", index }, "", files[0])}
                  />
                  <button type="button" className="secondary-button" onClick={() => setMediaTarget({ kind: "block", index })}>Choose uploaded image</button>
                  <ImagePositionControls
                    label="Adjust image crop"
                    x={positionValue(block.config, "positionX")}
                    y={positionValue(block.config, "positionY")}
                    onChange={(axis, value) => updateBlockConfig(index, { [`position${axis}`]: value })}
                  />
                  <label>
                    Image fit
                    <select value={block.config.fit === "contain" ? "contain" : "cover"} onChange={(event) => updateBlockConfig(index, { fit: event.target.value })}>
                      <option value="cover">Fill frame</option>
                      <option value="contain">Fit whole image</option>
                    </select>
                  </label>
                </>
              )}
              {block.type === "GalleryBlock" && (
                <>
                  <label>
                    Image URLs (one per line)
                    <textarea
                      value={Array.isArray(block.config.images) ? block.config.images.filter((image): image is string => typeof image === "string").join("\n") : ""}
                      onChange={(event) => {
                        const images = event.target.value.split(/\r?\n/).map((image) => image.trim()).filter(Boolean);
                        if (images.length > 12) {
                          setStatus("A gallery can contain at most 12 images.");
                          return;
                        }
                        updateBlockConfig(index, { images });
                      }}
                    />
                  </label>
                  <ImageUploadButton
                    label="Add photos or GIFs"
                    multiple
                    disabled={uploading > 0}
                    onFiles={(files) => void uploadGalleryImages(index, files)}
                  />
                  <button type="button" className="secondary-button" onClick={() => setMediaTarget({ kind: "gallery", index })}>Choose from uploads</button>
                </>
              )}
              {block.type === "MusicBlock" && (
                <>
                  <label>Song / playlist<input value={typeof block.config.songName === "string" ? block.config.songName : ""} onChange={(event) => updateBlockConfig(index, { songName: event.target.value })} /></label>
                  <label>Artist<input value={typeof block.config.artist === "string" ? block.config.artist : ""} onChange={(event) => updateBlockConfig(index, { artist: event.target.value })} /></label>
                </>
              )}
              {block.type.includes("Collection") && (
                <label>Items (one per line)
                  <textarea
                    value={Array.isArray(block.config.items) ? block.config.items.filter((item): item is string => typeof item === "string").join("\n") : ""}
                    onChange={(event) => updateBlockConfig(index, { items: event.target.value.split(/\r?\n/).map((item) => item.trim()).filter(Boolean).slice(0, 40) })}
                  />
                </label>
              )}
              {block.type === "InterestBlock" && (
                <div className="editor-interest-list">
                  {availableInterests.map((interest) => {
                    const items = Array.isArray(block.config.items)
                      ? block.config.items.filter((item): item is string => typeof item === "string")
                      : [];
                    const included = items.includes(interest.name);
                    return (
                      <button
                        key={interest.id}
                        type="button"
                        className={included ? "chip active" : "chip"}
                        onClick={() => updateBlockConfig(index, { items: included ? items.filter((item) => item !== interest.name) : [...items, interest.name] })}
                      >
                        {interest.name}
                      </button>
                    );
                  })}
                </div>
              )}
              {["VideoBlock", "MusicBlock", "LinkBlock", "SocialLinksBlock"].includes(block.type) && (
                <>
                  <label>URL<input value={typeof block.config.url === "string" ? block.config.url : ""} onChange={(event) => updateBlockConfig(index, { url: event.target.value })} /></label>
                  {block.type === "VideoBlock" && <p className="editor-help">Embeds supported YouTube and Vimeo links, or plays direct MP4, WebM, and OGV files.</p>}
                  {block.type === "MusicBlock" && <p className="editor-help">Embeds Spotify tracks, albums, playlists, episodes, and shows, or plays direct audio files.</p>}
                </>
              )}
            </section>
            )
          ))}
          {status && <p className="editor-status">{status}</p>}
        </aside>
        <button
          type="button"
          className={`editor-controls-toggle${editorPanelOpen ? " is-open" : ""}${previewMode ? " is-preview-hidden" : ""}`}
          aria-expanded={editorPanelOpen}
          aria-controls="profile-editor-controls"
          onClick={() => setEditorPanelOpen((open) => !open)}
        >
          {editorPanelOpen ? "Hide inspector" : "Show inspector"}
        </button>
      </div>
      <ProfileModal
        title="Profile background"
        open={backgroundEditorOpen && backgroundDraft !== null}
        onClose={cancelBackgroundDraft}
        footer={
          <>
            <button type="button" className="secondary-button" onClick={cancelBackgroundDraft}>Cancel</button>
            <button type="button" className="primary-button" onClick={saveBackgroundDraft}>Apply background</button>
          </>
        }
      >
        {backgroundDraft && (
          <div className="background-editor-controls">
            <label>
              Background type
              <select
                value={backgroundDraft.mode}
                onChange={(event) => setBackgroundDraft({ ...backgroundDraft, mode: event.target.value as BackgroundDraft["mode"] })}
              >
                <option value="solid">Solid color</option>
                <option value="gradient">Gradient</option>
              </select>
            </label>
            {backgroundDraft.mode === "solid" ? (
              <label className="editor-color-field">
                Background color
                <input
                  type="color"
                  value={backgroundDraft.color}
                  onChange={(event) => setBackgroundDraft({ ...backgroundDraft, color: event.target.value })}
                />
              </label>
            ) : (
              <div className="background-gradient-controls">
                <label>Start color<input type="color" value={backgroundDraft.start} onChange={(event) => setBackgroundDraft({ ...backgroundDraft, start: event.target.value })} /></label>
                <label>End color<input type="color" value={backgroundDraft.end} onChange={(event) => setBackgroundDraft({ ...backgroundDraft, end: event.target.value })} /></label>
                <label>
                  Angle ({backgroundDraft.angle}°)
                  <input type="range" min="0" max="360" value={backgroundDraft.angle} onChange={(event) => setBackgroundDraft({ ...backgroundDraft, angle: Number(event.target.value) })} />
                </label>
              </div>
            )}
            <ImageUrlField
              label="Background image or GIF URL"
              value={backgroundDraft.imageUrl}
              onChange={(value) => setBackgroundDraft({ ...backgroundDraft, imageUrl: value })}
            />
            <div className="background-editor-actions">
              <button type="button" className="secondary-button image-editor-trigger" disabled={!backgroundDraft.imageUrl} onClick={() => backgroundDraft.imageUrl && openImageEditor({ kind: "background" }, backgroundDraft.imageUrl)}>Edit background image</button>
              <ImageUploadButton
                label="Upload background image or GIF"
                disabled={uploading > 0}
                onFiles={(files) => files[0] && openImageEditor({ kind: "background" }, "", files[0])}
              />
              <button type="button" className="secondary-button" onClick={() => setMediaTarget({ kind: "background" })}>Choose from uploads</button>
            </div>
            <label>
              Image fit
              <select
                value={backgroundDraft.size}
                onChange={(event) => setBackgroundDraft({ ...backgroundDraft, size: event.target.value as BackgroundDraft["size"] })}
              >
                <option value="cover">Fill background</option>
                <option value="contain">Fit whole image</option>
              </select>
            </label>
            <ImagePositionControls
              label="Adjust background image position"
              x={backgroundDraft.positionX}
              y={backgroundDraft.positionY}
              onChange={(axis, value) => setBackgroundDraft((current) => current
                ? { ...current, [axis === "X" ? "positionX" : "positionY"]: value }
                : current)}
            />
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={!backgroundDraft.showContent}
                onChange={(event) => setBackgroundDraft({ ...backgroundDraft, showContent: !event.target.checked })}
              />
              Show only the background in preview
            </label>
            <p className="editor-help">Apply this draft, then use “Save changes” to save it to your profile. Cancel discards the background changes.</p>
          </div>
        )}
      </ProfileModal>
      <ProfileModal
        title="Text and typography"
        open={editingTextBlockIndex !== null && textEditorDraft !== null}
        onClose={closeTextEditor}
        footer={
          <>
            <button type="button" className="secondary-button" onClick={closeTextEditor}>Cancel</button>
            <button type="button" className="primary-button" onClick={applyTextEditor}>Apply text style</button>
          </>
        }
      >
        {textEditorDraft && (
          <div className="text-editor-controls">
            <label>Block title<input value={textEditorDraft.title} onChange={(event) => setTextEditorDraft({ ...textEditorDraft, title: event.target.value })} /></label>
            <label>Text<textarea value={textEditorDraft.text} onChange={(event) => setTextEditorDraft({ ...textEditorDraft, text: event.target.value })} /></label>
            <div className="text-editor-grid">
              <label>
                Alignment
                <select value={textEditorDraft.align} onChange={(event) => setTextEditorDraft({ ...textEditorDraft, align: event.target.value as TextEditorDraft["align"] })}>
                  <option value="left">Left</option><option value="center">Center</option><option value="right">Right</option>
                </select>
              </label>
              <label>
                Font
                <select value={textEditorDraft.fontFamily} onChange={(event) => setTextEditorDraft({ ...textEditorDraft, fontFamily: event.target.value as TextEditorDraft["fontFamily"] })}>
                  <option value="system">System</option><option value="serif">Serif</option><option value="monospace">Monospace</option>
                </select>
              </label>
              <label>
                Font size
                <input type="number" min="12" max="36" value={textEditorDraft.fontSize} onChange={(event) => setTextEditorDraft({ ...textEditorDraft, fontSize: Math.max(12, Math.min(36, Number(event.target.value) || 12)) })} />
              </label>
              <label>
                Weight
                <select value={textEditorDraft.fontWeight} onChange={(event) => setTextEditorDraft({ ...textEditorDraft, fontWeight: event.target.value as TextEditorDraft["fontWeight"] })}>
                  <option value="normal">Regular</option><option value="bold">Bold</option>
                </select>
              </label>
              <label>
                Text layout
                <select value={textEditorDraft.listStyle} onChange={(event) => setTextEditorDraft({ ...textEditorDraft, listStyle: event.target.value as TextEditorDraft["listStyle"] })}>
                  <option value="none">Paragraph</option><option value="unordered">Bulleted list</option><option value="ordered">Numbered list</option>
                </select>
              </label>
              <label className="checkbox-label"><input type="checkbox" checked={textEditorDraft.italic} onChange={(event) => setTextEditorDraft({ ...textEditorDraft, italic: event.target.checked })} /> Italic</label>
            </div>
            <label>Link URL<input value={textEditorDraft.linkUrl} onChange={(event) => setTextEditorDraft({ ...textEditorDraft, linkUrl: event.target.value })} placeholder="https://example.com" /></label>
            <label>Link label<input value={textEditorDraft.linkText} onChange={(event) => setTextEditorDraft({ ...textEditorDraft, linkText: event.target.value })} placeholder="Optional link text" /></label>
            <p className="editor-help">Text is rendered safely as plain text; only valid HTTP(S) links are shown.</p>
          </div>
        )}
      </ProfileModal>
      <MediaLibraryDialog
        open={mediaTarget !== null}
        onClose={() => setMediaTarget(null)}
        onSelect={selectMedia}
      />
      <ImageEditorDialog
        source={editingImage?.source ?? ""}
        sourceFile={editingImage?.sourceFile}
        open={editingImage !== null}
        onClose={cancelImageEdit}
        onApply={applyImageEdit}
      />
    </div>
  );
}
