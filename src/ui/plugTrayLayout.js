// Each pair has a 1px border and two independent 44px touch targets.
const PAIR_HEIGHT = 64;
const PAIR_GAP = 6;
const PAIR_WIDTH = 90;

/** A short landscape screen shares its bottom row with the list and zoom. */
export function plugTrayLayout(width, height, count, zoomTop = height - 58) {
  // Short, narrow windows have too little board height for two rows of tools.
  const stackZoom = height < 350 && width >= 320 && width < 370;
  const inline = stackZoom || (height < 400 && width >= 370);
  const start = inline ? 66 : 6;
  const available = width - start - (stackZoom ? 62 : inline ? 112 : 6);
  const across = Math.floor((available + PAIR_GAP) / (PAIR_WIDTH + PAIR_GAP));
  const maxColumns = Math.max(1, across);
  const maxRows = Math.max(maxColumns === 1 ? 2 : 1, Math.floor((height - 88) / 180));
  const rows = Math.min(Math.ceil(count / maxColumns), maxRows, 4);
  const columns = Math.min(maxColumns, Math.ceil(count / rows));
  const cells = columns * rows;
  // Reserve a fixed cell for the arrows only when the full set won't fit.
  const size = count > cells ? cells - 1 : count;
  const pages = Math.ceil(count / size);
  const pairWidth = Math.min(144, (available - (columns - 1) * PAIR_GAP) / columns);
  const trayWidth = pairWidth * columns + (columns - 1) * PAIR_GAP;
  const left = start + (available - trayWidth) / 2;
  // Anchor to the measured zoom controls, which include the phone's safe area.
  const bottom = inline ? zoomTop + 52 : zoomTop - 8;
  const top = bottom - rows * PAIR_HEIGHT - (rows - 1) * PAIR_GAP;
  const sideInset = stackZoom ? 60 : 10;
  return { inline, stackZoom, sideInset, left, top, columns, rows, size, pages, pairWidth, pairHeight: PAIR_HEIGHT, gap: PAIR_GAP };
}

/** Keep the current group until all its pairs are finished. Wrap past solved groups. */
export function pendingPage(layout, page, solved) {
  const { size, pages } = layout;
  for (let step = 0; step < pages; step++) {
    const candidate = (page + step) % pages;
    const first = candidate * size;
    if (solved.slice(first, first + size).includes(false)) return candidate;
  }
  return page;
}
