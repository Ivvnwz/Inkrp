import { useEffect, useRef, useState } from "react";
import { safeImageUrl } from "../../utils/url";

type ImageUrlFieldProps = {
  label: string;
  value: string;
  onChange(value: string): void;
};

type ImageUrlStatus = "empty" | "checking" | "loaded" | "invalid" | "failed";

export function ImageUrlField({ label, value, onChange }: ImageUrlFieldProps) {
  const [status, setStatus] = useState<ImageUrlStatus>("empty");

  useEffect(() => {
    const source = safeImageUrl(value.trim());
    if (!value.trim()) {
      setStatus("empty");
      return;
    }
    if (!source) {
      setStatus("invalid");
      return;
    }

    let active = true;
    let image: HTMLImageElement | undefined;
    setStatus("checking");
    const timer = window.setTimeout(() => {
      image = new Image();
      image.onload = () => {
        if (active) setStatus("loaded");
      };
      image.onerror = () => {
        if (active) setStatus("failed");
      };
      image.src = source;
    }, 300);

    return () => {
      active = false;
      window.clearTimeout(timer);
      if (image) {
        image.onload = null;
        image.onerror = null;
      }
    };
  }, [value]);

  const statusText = {
    empty: "",
    checking: "Checking image URL...",
    loaded: "Image loaded. Preview it before saving.",
    invalid: "Enter a direct HTTP or HTTPS image URL.",
    failed: "Could not load an image. Use a direct link to an image file.",
  }[status];

  return (
    <label>
      {label}
      <input aria-label={label} value={value} maxLength={2048} onChange={(event) => onChange(event.target.value)} />
      {statusText && (
        <span
          className={`image-url-status${status === "invalid" || status === "failed" ? " image-url-status--error" : ""}`}
          role={status === "invalid" || status === "failed" ? "alert" : "status"}
        >
          {statusText}
        </span>
      )}
    </label>
  );
}

type UploadButtonProps = {
  label?: string;
  disabled?: boolean;
  multiple?: boolean;
  onFiles(files: File[]): void;
};

export function ImageUploadButton({
  label = "Upload image or GIF",
  disabled = false,
  multiple = false,
  onFiles,
}: UploadButtonProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  return (
    <div
      className={`image-upload-zone${dragging ? " image-upload-zone--active" : ""}`}
      onDragOver={(event) => {
        event.preventDefault();
        if (!disabled) setDragging(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        if (!disabled && event.dataTransfer.files.length) onFiles(Array.from(event.dataTransfer.files));
      }}
    >
      <input
        ref={inputRef}
        className="sr-only"
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        multiple={multiple}
        disabled={disabled}
        onChange={(event) => {
          const files = Array.from(event.currentTarget.files ?? []);
          event.currentTarget.value = "";
          if (files.length) onFiles(files);
        }}
      />
      <button
        className="secondary-button image-upload-button"
        type="button"
        disabled={disabled}
        onClick={() => inputRef.current?.click()}
      >
        {label}
      </button>
      <span className="image-upload-hint">or drop image files here</span>
    </div>
  );
}

type ImagePositionControlsProps = {
  label: string;
  x: number;
  y: number;
  onChange(axis: "X" | "Y", value: number): void;
};

export function ImagePositionControls({ label, x, y, onChange }: ImagePositionControlsProps) {
  return (
    <fieldset className="image-position-controls">
      <legend>{label}</legend>
      <label>
        Horizontal
        <input type="range" min="0" max="100" value={x} onChange={(event) => onChange("X", Number(event.target.value))} />
      </label>
      <label>
        Vertical
        <input type="range" min="0" max="100" value={y} onChange={(event) => onChange("Y", Number(event.target.value))} />
      </label>
    </fieldset>
  );
}
