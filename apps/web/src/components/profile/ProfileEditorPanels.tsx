import { useState } from "react";
import {
  AlignLeft,
  Clapperboard,
  Eye,
  EyeOff,
  Film,
  Gamepad2,
  Heading,
  Image as ImageIcon,
  Images,
  Link as LinkIcon,
  Lock,
  Music2,
  Quote,
  Share2,
  Square,
  Unlock,
  Video,
  Type,
  Minus,
  Copy,
  Trash2,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { ProfileBlock } from "../../types/profileBlock";

export type ProfileElementDefinition = {
  type: string;
  label: string;
  icon: LucideIcon;
};

export const profileElements: ProfileElementDefinition[] = [
  { type: "TextBlock", label: "Texto", icon: Type },
  { type: "HeaderBlock", label: "Encabezado", icon: Heading },
  { type: "ImageBlock", label: "Imagen", icon: ImageIcon },
  { type: "GalleryBlock", label: "Galería", icon: Images },
  { type: "VideoBlock", label: "Vídeo", icon: Video },
  { type: "MusicBlock", label: "Música", icon: Music2 },
  { type: "LinkBlock", label: "Enlace", icon: LinkIcon },
  { type: "InterestBlock", label: "Intereses", icon: AlignLeft },
  { type: "GameCollectionBlock", label: "Videojuegos", icon: Gamepad2 },
  { type: "AnimeCollectionBlock", label: "Anime", icon: Clapperboard },
  { type: "MovieCollectionBlock", label: "Películas", icon: Film },
  { type: "QuoteBlock", label: "Cita", icon: Quote },
  { type: "SocialLinksBlock", label: "Redes sociales", icon: Share2 },
  { type: "DividerBlock", label: "Separador", icon: Minus },
  { type: "CardBlock", label: "Tarjeta", icon: Square },
];

function layerTitle(block: ProfileBlock) {
  if (typeof block.config.layerName === "string" && block.config.layerName.trim()) return block.config.layerName;
  if (typeof block.config.title === "string" && block.config.title.trim()) return block.config.title;
  return profileElements.find((element) => element.type === block.type)?.label ?? block.type;
}

export function ProfileElementLibrary({ onAdd }: { onAdd(type: string): void }) {
  return (
    <section className="profile-side-section profile-element-library" aria-labelledby="profile-library-heading">
      <h2 id="profile-library-heading">Elementos</h2>
      <div className="profile-element-grid">
        {profileElements.map(({ type, label, icon: Icon }) => (
          <button key={type} type="button" onClick={() => onAdd(type)} title={`Añadir ${label}`}>
            <Icon size={16} />
            <span>{label}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

export function ProfileLayersPanel({
  blocks,
  selectedIndex,
  onSelect,
  onRename,
  onToggleVisible,
  onToggleLock,
  onDuplicate,
  onDelete,
  onReorder,
}: {
  blocks: ProfileBlock[];
  selectedIndex: number | null;
  onSelect(index: number): void;
  onRename(index: number, name: string): void;
  onToggleVisible(index: number): void;
  onToggleLock(index: number): void;
  onDuplicate(index: number): void;
  onDelete(index: number): void;
  onReorder(fromIndex: number, toIndex: number): void;
}) {
  const [renamingIndex, setRenamingIndex] = useState<number | null>(null);
  const [draftName, setDraftName] = useState("");
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const layerOrder = blocks
    .map((block, index) => ({ block, index }))
    .sort((a, b) => {
      const aZ = typeof a.block.config.zIndex === "number" ? a.block.config.zIndex : a.index + 1;
      const bZ = typeof b.block.config.zIndex === "number" ? b.block.config.zIndex : b.index + 1;
      return bZ - aZ;
    });

  function commitRename(index: number) {
    const name = draftName.trim();
    if (name) onRename(index, name);
    setRenamingIndex(null);
  }

  return (
    <section className="profile-side-section profile-layers-panel" aria-labelledby="profile-layers-heading">
      <div className="profile-side-heading">
        <h2 id="profile-layers-heading">Capas</h2>
        <span>{blocks.length}</span>
      </div>
      {layerOrder.length === 0 ? (
        <p className="profile-layers-empty">Añade elementos para crear capas.</p>
      ) : (
        <div className="profile-layer-list" role="list">
          {layerOrder.map(({ block, index }) => {
            const Icon = profileElements.find((element) => element.type === block.type)?.icon ?? Square;
            const locked = block.config.layoutLocked === true;
            return (
              <div
                key={block.id ?? `${block.type}-${index}`}
                className={`profile-layer-row${selectedIndex === index ? " is-selected" : ""}${!block.visible ? " is-hidden" : ""}`}
                role="listitem"
                draggable
                onDragStart={(event) => {
                  setDraggedIndex(index);
                  event.dataTransfer.setData("text/plain", String(index));
                  event.dataTransfer.effectAllowed = "move";
                }}
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => {
                  event.preventDefault();
                  const sourceIndex = Number(event.dataTransfer.getData("text/plain"));
                  if (Number.isInteger(sourceIndex) && sourceIndex !== index) onReorder(sourceIndex, index);
                  setDraggedIndex(null);
                }}
                onDragEnd={() => {
                  setDraggedIndex(null);
                }}
                data-dragging={draggedIndex === index || undefined}
              >
                {renamingIndex === index ? (
                  <input
                    className="profile-layer-name-input"
                    aria-label="Nombre de la capa"
                    value={draftName}
                    autoFocus
                    onChange={(event) => setDraftName(event.target.value)}
                    onBlur={() => commitRename(index)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") commitRename(index);
                      if (event.key === "Escape") setRenamingIndex(null);
                    }}
                  />
                ) : (
                  <button
                    className="profile-layer-select"
                    type="button"
                    aria-current={selectedIndex === index ? "true" : undefined}
                    onClick={() => onSelect(index)}
                    onDoubleClick={() => {
                      setDraftName(layerTitle(block));
                      setRenamingIndex(index);
                    }}
                    title="Seleccionar; doble clic para renombrar"
                  >
                    <Icon size={14} />
                    <span>{layerTitle(block)}</span>
                  </button>
                )}
                <div className="profile-layer-actions">
                  <button type="button" aria-label={block.visible ? "Ocultar capa" : "Mostrar capa"} onClick={() => onToggleVisible(index)}>
                    {block.visible ? <Eye size={13} /> : <EyeOff size={13} />}
                  </button>
                  <button type="button" aria-label={locked ? "Desbloquear capa" : "Bloquear capa"} onClick={() => onToggleLock(index)}>
                    {locked ? <Lock size={13} /> : <Unlock size={13} />}
                  </button>
                  <button type="button" aria-label="Duplicar capa" onClick={() => onDuplicate(index)}><Copy size={13} /></button>
                  <button type="button" aria-label="Eliminar capa" onClick={() => onDelete(index)}><Trash2 size={13} /></button>
                </div>
              </div>
            );
          })}
        </div>
      )}
      <p className="profile-layers-hint">Arrastra las capas para cambiar su profundidad. Doble clic para renombrar.</p>
    </section>
  );
}
