import { Eye, Monitor, Redo2, Save, Smartphone, Undo2, X, ZoomIn, ZoomOut } from "lucide-react";
import { Link } from "react-router-dom";

export function ProfileEditorToolbar({
  status,
  saving,
  onSave,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  zoom,
  onZoomChange,
  viewport,
  onViewportChange,
  preview,
  onPreviewChange,
}: {
  status: string;
  saving: boolean;
  onSave(): void;
  onUndo(): void;
  onRedo(): void;
  canUndo: boolean;
  canRedo: boolean;
  zoom: number;
  onZoomChange(zoom: number): void;
  viewport: "desktop" | "mobile";
  onViewportChange(viewport: "desktop" | "mobile"): void;
  preview: boolean;
  onPreviewChange(preview: boolean): void;
}) {
  return (
    <header className="profile-editor-toolbar">
      <div className="profile-editor-project">
        <Link className="profile-editor-exit" to="/space" aria-label="Volver a mi espacio"><X size={15} /></Link>
        <div><strong>Mi perfil</strong><span>Editor visual</span></div>
      </div>
      <div className="profile-editor-history" aria-label="Historial">
        <button type="button" disabled={!canUndo} onClick={onUndo} aria-label="Deshacer" title="Deshacer (Ctrl+Z)"><Undo2 size={15} /></button>
        <button type="button" disabled={!canRedo} onClick={onRedo} aria-label="Rehacer" title="Rehacer (Ctrl+Shift+Z)"><Redo2 size={15} /></button>
      </div>
      <div className="profile-editor-view-controls">
        <button type="button" onClick={() => onZoomChange(Math.max(50, zoom - 10))} aria-label="Alejar"><ZoomOut size={14} /></button>
        <input aria-label="Zoom" type="range" min="50" max="150" step="10" value={zoom} onChange={(event) => onZoomChange(Number(event.target.value))} />
        <span>{zoom}%</span>
        <button type="button" onClick={() => onZoomChange(Math.min(150, zoom + 10))} aria-label="Acercar"><ZoomIn size={14} /></button>
        <span className="profile-editor-toolbar-divider" />
        <button type="button" className={viewport === "desktop" ? "is-active" : ""} onClick={() => onViewportChange("desktop")} aria-label="Vista de escritorio"><Monitor size={15} /></button>
        <button type="button" className={viewport === "mobile" ? "is-active" : ""} onClick={() => onViewportChange("mobile")} aria-label="Vista móvil"><Smartphone size={15} /></button>
      </div>
      <div className="profile-editor-save">
        <span role="status">{status}</span>
        <button type="button" className={preview ? "secondary-button is-active" : "secondary-button"} onClick={() => onPreviewChange(!preview)}>
          <Eye size={14} />{preview ? "Editar" : "Vista previa"}
        </button>
        <button type="button" className="primary-button" onClick={onSave} disabled={saving}>
          <Save size={14} />{saving ? "Guardando..." : "Guardar"}
        </button>
      </div>
    </header>
  );
}
