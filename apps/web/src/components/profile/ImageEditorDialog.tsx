import { useEffect, useState } from "react";
import { ProfileModal } from "./ProfileModal";

export type ImageEditSettings = {
  positionX: number;
  positionY: number;
  zoom: number;
  width: number;
  height: number;
  rotation: number;
  flipHorizontal: boolean;
  flipVertical: boolean;
  brightness: number;
  contrast: number;
  saturation: number;
  filter: "none" | "grayscale" | "sepia";
};

type ImageEditorDialogProps = {
  source: string;
  sourceFile?: File;
  open: boolean;
  onClose(): void;
  onApply(settings: ImageEditSettings, editedFile?: File): void | Promise<void>;
};

const initialSettings: ImageEditSettings = {
  positionX: 50,
  positionY: 50,
  zoom: 100,
  width: 0,
  height: 0,
  rotation: 0,
  flipHorizontal: false,
  flipVertical: false,
  brightness: 100,
  contrast: 100,
  saturation: 100,
  filter: "none",
};

function loadImage(source: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("This image could not be opened for editing."));
    image.src = source;
  });
}

async function createEditedFile(file: File, source: string, settings: ImageEditSettings) {
  if (file.type === "image/gif") return file;
  const image = await loadImage(source);
  const width = Math.max(64, Math.min(2048, Math.round(settings.width || image.naturalWidth)));
  const height = Math.max(64, Math.min(2048, Math.round(settings.height || image.naturalHeight)));
  const zoom = Math.max(1, settings.zoom / 100);
  const cropWidth = image.naturalWidth / zoom;
  const cropHeight = image.naturalHeight / zoom;
  const cropX = (image.naturalWidth - cropWidth) * settings.positionX / 100;
  const cropY = (image.naturalHeight - cropHeight) * settings.positionY / 100;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Image editing is unavailable in this browser.");
  context.filter = `brightness(${settings.brightness}%) contrast(${settings.contrast}%) saturate(${settings.saturation}%) ${
    settings.filter === "grayscale" ? "grayscale(100%)" : settings.filter === "sepia" ? "sepia(100%)" : ""
  }`;
  context.translate(width / 2, height / 2);
  context.rotate(settings.rotation * Math.PI / 180);
  context.scale(settings.flipHorizontal ? -1 : 1, settings.flipVertical ? -1 : 1);
  context.drawImage(
    image,
    cropX,
    cropY,
    cropWidth,
    cropHeight,
    -width / 2,
    -height / 2,
    width,
    height,
  );
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (result) => result ? resolve(result) : reject(new Error("Unable to create the edited image.")),
      file.type,
    );
  });
  return new File([blob], file.name, { type: blob.type, lastModified: Date.now() });
}

export function ImageEditorDialog({ source, sourceFile, open, onClose, onApply }: ImageEditorDialogProps) {
  const [settings, setSettings] = useState(initialSettings);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [previewReady, setPreviewReady] = useState(false);

  useEffect(() => {
    if (open) {
      setSettings(initialSettings);
      setStatus("");
      setPreviewReady(false);
    }
  }, [open, source]);

  function update<K extends keyof ImageEditSettings>(key: K, value: ImageEditSettings[K]) {
    setSettings((current) => ({ ...current, [key]: value }));
  }

  async function apply() {
    setBusy(true);
    setStatus("");
    try {
      const editedFile = sourceFile
        ? await createEditedFile(sourceFile, source, settings)
        : undefined;
      await onApply(settings, editedFile);
    } catch (cause: unknown) {
      setStatus(cause instanceof Error ? cause.message : "Unable to edit image.");
    } finally {
      setBusy(false);
    }
  }

  const previewStyle = {
    objectPosition: `${settings.positionX}% ${settings.positionY}%`,
    transform: `scale(${settings.zoom / 100}) rotate(${settings.rotation}deg) scaleX(${settings.flipHorizontal ? -1 : 1}) scaleY(${settings.flipVertical ? -1 : 1})`,
    filter: `brightness(${settings.brightness}%) contrast(${settings.contrast}%) saturate(${settings.saturation}%) ${
      settings.filter === "grayscale" ? "grayscale(100%)" : settings.filter === "sepia" ? "sepia(100%)" : ""
    }`,
  };

  return (
    <ProfileModal
      title="Edit image"
      open={open}
      onClose={onClose}
      footer={(
        <>
          <button type="button" className="secondary-button" disabled={busy} onClick={onClose}>Cancel</button>
          <button type="button" className="primary-button" disabled={busy || !previewReady} onClick={() => void apply()}>
            {busy ? "Applying..." : "Apply"}
          </button>
        </>
      )}
    >
      <div className="image-editor-layout">
        <div className="image-editor-preview">
          <img
            src={open ? source : undefined}
            alt="Image editing preview"
            style={previewStyle}
            onLoad={(event) => {
              const { naturalWidth, naturalHeight } = event.currentTarget;
              setPreviewReady(true);
              setSettings((current) => ({
                ...current,
                width: current.width || Math.min(2048, naturalWidth),
                height: current.height || Math.min(2048, naturalHeight),
              }));
            }}
            onError={() => {
              setPreviewReady(false);
              setStatus("This image could not be loaded for editing.");
            }}
          />
        </div>
        <div className="image-editor-controls">
          <label>Crop horizontal<input type="range" min="0" max="100" value={settings.positionX} onChange={(event) => update("positionX", Number(event.target.value))} /></label>
          <label>Crop vertical<input type="range" min="0" max="100" value={settings.positionY} onChange={(event) => update("positionY", Number(event.target.value))} /></label>
          <label>Zoom<input type="range" min="100" max="300" value={settings.zoom} onChange={(event) => update("zoom", Number(event.target.value))} /></label>
          <div className="image-editor-dimensions">
            <label>Width<input type="number" min="64" max="2048" value={settings.width || ""} onChange={(event) => update("width", Number(event.target.value))} /></label>
            <label>Height<input type="number" min="64" max="2048" value={settings.height || ""} onChange={(event) => update("height", Number(event.target.value))} /></label>
          </div>
          <label>Rotation<select value={settings.rotation} onChange={(event) => update("rotation", Number(event.target.value))}>
            {[0, 90, 180, 270].map((degrees) => <option key={degrees} value={degrees}>{degrees}°</option>)}
          </select></label>
          <div className="image-editor-flips">
            <label><input type="checkbox" checked={settings.flipHorizontal} onChange={(event) => update("flipHorizontal", event.target.checked)} /> Flip horizontally</label>
            <label><input type="checkbox" checked={settings.flipVertical} onChange={(event) => update("flipVertical", event.target.checked)} /> Flip vertically</label>
          </div>
          <label>Brightness<input type="range" min="50" max="150" value={settings.brightness} onChange={(event) => update("brightness", Number(event.target.value))} /></label>
          <label>Contrast<input type="range" min="50" max="150" value={settings.contrast} onChange={(event) => update("contrast", Number(event.target.value))} /></label>
          <label>Saturation<input type="range" min="0" max="200" value={settings.saturation} onChange={(event) => update("saturation", Number(event.target.value))} /></label>
          <label>Filter<select value={settings.filter} onChange={(event) => update("filter", event.target.value as ImageEditSettings["filter"])}>
            <option value="none">Original</option>
            <option value="grayscale">Grayscale</option>
            <option value="sepia">Sepia</option>
          </select></label>
          {sourceFile?.type === "image/gif" && <p className="editor-help">GIF animation is preserved; image adjustments are saved as display settings.</p>}
          {status && <p className="editor-status" role="alert">{status}</p>}
        </div>
      </div>
    </ProfileModal>
  );
}
