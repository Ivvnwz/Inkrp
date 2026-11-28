import type { ProfileBlock } from "../types/profileBlock";

export type ProfileBlockLayout = {
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex: number;
  rotation: number;
  locked: boolean;
};

function bounded(value: unknown, fallback: number, min: number, max: number) {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(min, Math.min(max, value))
    : fallback;
}

function normalizedColumns(value: number) {
  return value === 2 || value === 3 ? value : 1;
}

function blockColumn(block: ProfileBlock, columns: number) {
  const requested = typeof block.config.column === "number" ? Math.floor(block.config.column) : 1;
  return Math.max(1, Math.min(columns, requested));
}

export function profileCanvasRows(blocks: ProfileBlock[], columnCount: number) {
  const columns = normalizedColumns(columnCount);
  const counts = Array.from({ length: columns }, () => 0);
  for (const block of blocks) counts[blockColumn(block, columns) - 1] += 1;
  return Math.max(4, ...counts);
}

export function resolveProfileBlockLayout(
  block: ProfileBlock,
  index: number,
  blocks: ProfileBlock[],
  columnCount: number,
): ProfileBlockLayout {
  const columns = normalizedColumns(columnCount);
  const column = blockColumn(block, columns);
  const row = blocks.slice(0, index).filter((candidate) => blockColumn(candidate, columns) === column).length;
  const rows = profileCanvasRows(blocks, columns);
  const cellHeight = 100 / rows;
  const defaultWidth = 100 / columns - 4;
  const width = bounded(block.config.layoutWidth, defaultWidth, 4, 100);
  const height = bounded(block.config.layoutHeight, cellHeight * 0.92, 2, 100);

  return {
    x: bounded(block.config.layoutX, (column - 1) * (100 / columns) + 2, 0, 100 - width),
    y: bounded(block.config.layoutY, row * cellHeight + cellHeight * 0.04, 0, 100 - height),
    width,
    height,
    zIndex: bounded(block.config.zIndex, index + 1, 0, 40),
    rotation: bounded(block.config.layoutRotation, 0, -180, 180),
    locked: block.config.layoutLocked === true,
  };
}
