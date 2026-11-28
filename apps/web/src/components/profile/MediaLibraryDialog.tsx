import { useEffect, useState } from "react";
import { ProfileModal } from "./ProfileModal";

type MediaItem = {
  id: string;
  url: string;
  mimeType: string;
  size: number;
  createdAt: string;
};

type MediaLibraryDialogProps = {
  open: boolean;
  onClose(): void;
  onSelect(url: string): void;
};

export function MediaLibraryDialog({ open, onClose, onSelect }: MediaLibraryDialogProps) {
  const [items, setItems] = useState<MediaItem[]>([]);
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setLoading(true);
    setStatus("");
    fetch("/api/media", { credentials: "include", signal: controller.signal })
      .then(async (response) => {
        const body = await response.json() as { media?: MediaItem[]; error?: string };
        if (!response.ok) throw new Error(body.error ?? "Unable to load uploaded images.");
        setItems(body.media ?? []);
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setStatus(cause instanceof Error ? cause.message : "Unable to load uploaded images.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [open]);

  async function deleteItem(item: MediaItem) {
    setBusyId(item.id);
    setStatus("");
    try {
      const response = await fetch(`/api/media/${encodeURIComponent(item.id)}`, {
        method: "DELETE",
        credentials: "include",
      });
      const body = response.status === 204 ? {} : await response.json() as { error?: string };
      if (!response.ok) throw new Error(body.error ?? "Unable to delete image.");
      setItems((current) => current.filter(({ id }) => id !== item.id));
      setConfirmingId(null);
      setStatus("Image deleted.");
    } catch (cause: unknown) {
      setStatus(cause instanceof Error ? cause.message : "Unable to delete image.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <ProfileModal title="Uploaded images" open={open} onClose={onClose}>
      {loading ? (
        <p className="editor-help" role="status">Loading uploaded images...</p>
      ) : items.length ? (
        <div className="media-library-grid">
          {items.map((item) => (
            <article className="media-library-item" key={item.id}>
              <img src={item.url} alt="" />
              <span>{item.mimeType} · {(item.size / 1024).toFixed(0)} KB</span>
              {confirmingId === item.id ? (
                <div className="media-library-confirm">
                  <span>Delete this image permanently?</span>
                  <button type="button" className="secondary-button" onClick={() => setConfirmingId(null)}>Cancel</button>
                  <button
                    type="button"
                    className="danger-button"
                    disabled={busyId === item.id}
                    onClick={() => void deleteItem(item)}
                  >
                    {busyId === item.id ? "Deleting..." : "Delete"}
                  </button>
                </div>
              ) : (
                <div className="media-library-actions">
                  <button type="button" className="secondary-button" onClick={() => onSelect(item.url)}>Use image</button>
                  <button type="button" className="secondary-button" onClick={() => setConfirmingId(item.id)}>Delete</button>
                </div>
              )}
            </article>
          ))}
        </div>
      ) : (
        <p className="editor-help" role={status ? "alert" : "status"}>{status || "No uploaded images yet."}</p>
      )}
      {status && items.length > 0 && <p className="editor-status" role="status">{status}</p>}
    </ProfileModal>
  );
}
