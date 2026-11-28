import { useRef, useState } from "react";
import type { PointerEvent } from "react";
import type { ProfileBlock } from "../../types/profileBlock";
import { profileCanvasRows, resolveProfileBlockLayout, type ProfileBlockLayout } from "../../utils/profileLayout";
import { ProfileBlockContent } from "./ProfileRenderer";

type Interaction = {
  index: number;
  mode: "move" | "resize";
  pointerId: number;
  startX: number;
  startY: number;
  startLayout: ProfileBlockLayout;
  canvasWidth: number;
  canvasHeight: number;
};

function snap(value: number, enabled: boolean) {
  return enabled ? Math.round(value / 2) * 2 : value;
}

export function FreeformLayoutEditor({
  blocks,
  onChange,
  columnCount = 1,
  overlay = false,
  selectedIndex: selectedIndexProp,
  onSelect,
  canvasHeight,
}: {
  blocks: ProfileBlock[];
  onChange(index: number, patch: Record<string, unknown>): void;
  columnCount?: number;
  overlay?: boolean;
  selectedIndex?: number | null;
  onSelect?(index: number | null): void;
  canvasHeight?: string;
}) {
  const canvasRef = useRef<HTMLDivElement>(null);
  const [internalSelectedIndex, setInternalSelectedIndex] = useState<number | null>(null);
  const controlled = selectedIndexProp !== undefined;
  const selectedIndex = controlled ? selectedIndexProp ?? null : internalSelectedIndex;
  const [interaction, setInteraction] = useState<Interaction | null>(null);
  const [snapEnabled, setSnapEnabled] = useState(false);
  const [guidesEnabled, setGuidesEnabled] = useState(true);
  const [gridEnabled, setGridEnabled] = useState(false);

  function select(index: number | null) {
    if (!controlled) setInternalSelectedIndex(index);
    onSelect?.(index);
  }

  function startInteraction(event: PointerEvent<HTMLElement>, index: number, mode: Interaction["mode"]) {
    const canvas = canvasRef.current;
    const block = blocks[index];
    if (!canvas || !block) return;
    select(index);
    if (block.config.layoutLocked === true) return;
    const rect = canvas.getBoundingClientRect();
    event.currentTarget.setPointerCapture(event.pointerId);
    setInteraction({
      index,
      mode,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startLayout: resolveProfileBlockLayout(block, index, blocks, columnCount),
      canvasWidth: rect.width,
      canvasHeight: rect.height,
    });
  }

  function moveInteraction(event: PointerEvent<HTMLDivElement>) {
    if (!interaction || event.pointerId !== interaction.pointerId) return;
    const deltaX = (event.clientX - interaction.startX) / interaction.canvasWidth * 100;
    const deltaY = (event.clientY - interaction.startY) / interaction.canvasHeight * 100;
    const current = interaction.startLayout;
    if (interaction.mode === "move") {
      const x = snap(Math.max(0, Math.min(100 - current.width, current.x + deltaX)), snapEnabled);
      const y = snap(Math.max(0, Math.min(100 - current.height, current.y + deltaY)), snapEnabled);
      onChange(interaction.index, { layoutX: Math.min(x, 100 - current.width), layoutY: Math.min(y, 100 - current.height) });
      return;
    }
    const width = snap(Math.max(4, Math.min(100 - current.x, current.width + deltaX)), snapEnabled);
    const height = snap(Math.max(2, Math.min(100 - current.y, current.height + deltaY)), snapEnabled);
    onChange(interaction.index, { layoutWidth: Math.min(width, 100 - current.x), layoutHeight: Math.min(height, 100 - current.y) });
  }

  function finishInteraction(event: PointerEvent<HTMLDivElement>) {
    if (interaction?.pointerId === event.pointerId) setInteraction(null);
  }

  const selected = selectedIndex === null ? undefined : blocks[selectedIndex];
  const selectedLayout = selected && selectedIndex !== null
    ? resolveProfileBlockLayout(selected, selectedIndex, blocks, columnCount)
    : undefined;
  const selectedTitle = selected && typeof selected.config.title === "string" && selected.config.title
    ? selected.config.title
    : selected?.type.replace("Block", "");
  const rows = profileCanvasRows(blocks, columnCount);

  return (
    <div className={`freeform-layout-editor${overlay ? " freeform-layout-editor--overlay" : ""}`}>
      <div className="freeform-layout-toolbar">
        <span>
          {selected && selectedLayout
            ? `${selectedTitle} · X ${selectedLayout.x.toFixed(1)}% Y ${selectedLayout.y.toFixed(1)}% · ${selectedLayout.width.toFixed(1)} × ${selectedLayout.height.toFixed(1)}%`
            : "Select a profile object"}
        </span>
        <div>
          <button type="button" aria-pressed={snapEnabled} onClick={() => setSnapEnabled((enabled) => !enabled)}>Snap {snapEnabled ? "on" : "off"}</button>
          <button type="button" aria-pressed={guidesEnabled} onClick={() => setGuidesEnabled((enabled) => !enabled)}>Guides {guidesEnabled ? "on" : "off"}</button>
          <button type="button" aria-pressed={gridEnabled} onClick={() => setGridEnabled((enabled) => !enabled)}>Grid {gridEnabled ? "on" : "off"}</button>
          <button type="button" disabled={!selected || selectedIndex === null} onClick={() => selected && selectedIndex !== null && onChange(selectedIndex, { zIndex: Math.min(40, resolveProfileBlockLayout(selected, selectedIndex, blocks, columnCount).zIndex + 1) })}>Bring forward</button>
          <button type="button" disabled={!selected || selectedIndex === null} onClick={() => selected && selectedIndex !== null && onChange(selectedIndex, { zIndex: Math.max(0, resolveProfileBlockLayout(selected, selectedIndex, blocks, columnCount).zIndex - 1) })}>Send back</button>
          <button type="button" disabled={!selected || selectedIndex === null} onClick={() => selected && selectedIndex !== null && onChange(selectedIndex, { layoutLocked: !resolveProfileBlockLayout(selected, selectedIndex, blocks, columnCount).locked })}>{selectedLayout?.locked ? "Unlock" : "Lock"}</button>
        </div>
        {selected && selectedIndex !== null && (
          <label className="freeform-rotation-control">
            Rotation ({selectedLayout?.rotation ?? 0}°)
            <input
              type="range"
              min="-180"
              max="180"
              value={selectedLayout?.rotation ?? 0}
              onChange={(event) => onChange(selectedIndex, { layoutRotation: Number(event.target.value) })}
            />
          </label>
        )}
      </div>
      <div
        ref={canvasRef}
        className={`freeform-layout-canvas${gridEnabled ? " has-grid" : ""}`}
        style={overlay
          ? { height: canvasHeight ?? `max(calc(100vh - var(--topbar-height)), ${rows * 160}px)` }
          : { aspectRatio: `700 / ${rows * 160}` }}
        onPointerMove={moveInteraction}
        onPointerDown={(event) => {
          if (event.target === event.currentTarget) select(null);
        }}
        onPointerUp={finishInteraction}
        onPointerCancel={finishInteraction}
      >
        {guidesEnabled && (
          <>
            <span className="freeform-alignment-guide freeform-alignment-guide--vertical" aria-hidden="true" />
            <span className="freeform-alignment-guide freeform-alignment-guide--horizontal" aria-hidden="true" />
          </>
        )}
        {blocks.map((block, index) => {
          const layout = resolveProfileBlockLayout(block, index, blocks, columnCount);
          const title = typeof block.config.title === "string" && block.config.title
            ? block.config.title
            : block.type.replace("Block", "");
          return (
            <div
              key={block.id ?? `${block.type}-${index}`}
              className={`freeform-layout-item${selectedIndex === index ? " is-selected" : ""}${layout.locked ? " is-locked" : ""}`}
              style={{
                left: `${layout.x}%`,
                top: `${layout.y}%`,
                width: `${layout.width}%`,
                height: `${layout.height}%`,
                zIndex: layout.zIndex,
                transform: `rotate(${layout.rotation}deg)`,
              }}
              onPointerDown={(event) => startInteraction(event, index, "move")}
            >
              <span className="freeform-layout-label">{title}{layout.locked ? " · locked" : ""}</span>
              {block.visible && (
                <div className="freeform-layout-content">
                  <ProfileBlockContent block={block} />
                </div>
              )}
              {selectedIndex === index && !layout.locked && (
                <button
                  type="button"
                  className="freeform-layout-resize"
                  aria-label={`Resize ${title}`}
                  onPointerDown={(event) => {
                    event.stopPropagation();
                    startInteraction(event, index, "resize");
                  }}
                  onClick={(event) => event.stopPropagation()}
                />
              )}
            </div>
          );
        })}
        {blocks.length === 0 && <span className="freeform-layout-empty">Add profile blocks to arrange them here.</span>}
      </div>
      <p className="editor-help">Drag blocks to move, use the lower-right handle to resize, and use the center guides for alignment. The layout scales to fit smaller screens.</p>
    </div>
  );
}
