// One frame of the PDF magnifier. Reader owns pointer state, frame scheduling
// and visibility. This module never loads a PDF or changes a selection.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ROWS = 32;
const band = y => clamp(Math.floor(y * ROWS), 0, ROWS - 1);
const indexByList = new WeakMap();

// Page mark lists are replaced by drawAllMarks on edits. Page-relative boxes
// remain valid through zoom and rotation, and disappear with the old list.
function indexMarks(list) {
  let index = indexByList.get(list);
  if (index) return index;
  const colors = new Map(), lines = [];
  for (const mark of list) {
    if (!mark.rects || mark.del) continue;
    if (mark.kind !== 'hl') { lines.push(mark); continue; }
    let rows = colors.get(mark.color);
    if (!rows) colors.set(mark.color, rows = []);
    for (const box of mark.rects) {
      const last = band(box[1] + box[3]);
      for (let i = band(box[1]); i <= last; i++) (rows[i] ||= []).push(box);
    }
  }
  index = { colors, lines };
  indexByList.set(list, index);
  return index;
}

export function drawLoupeMarks(ctx, page, view, marks, selection) {
  const { left, top, width, height } = page;
  const x0 = (view.left - left) / width, x1 = (view.right - left) / width;
  const y0 = (view.top - top) / height, y1 = (view.bottom - top) / height;
  const visible = b => b[0] < x1 && b[0] + b[2] > x0 && b[1] < y1 && b[1] + b[3] > y0;
  const add = box => ctx.rect(left + box[0] * width, top + box[1] * height - 1,
    box[2] * width, box[3] * height + 2);
  const fill = (color, alpha) => {
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  };
  if (marks?.length) {
    const { colors, lines } = indexMarks(marks);
    const first = band(y0), last = band(y1);
    for (const [color, rows] of colors) {
      // Combine overlapping highlights of one color into a single coat.
      let any = false;
      ctx.beginPath();
      for (let i = first; i <= last; i++) {
        if (!rows[i]) continue;
        for (const box of rows[i]) {
          if (i !== first && band(box[1]) !== i) continue;
          if (visible(box)) { add(box); any = true; }
        }
      }
      if (any) fill(color, .45);
    }
    for (const line of lines) {
      ctx.fillStyle = line.color;
      for (const box of line.rects) {
        if (!visible(box)) continue;
        const stroke = Math.max(1.5, box[3] * height * .08);
        ctx.fillRect(left + box[0] * width, top + (box[1] + box[3]) * height - stroke,
          box[2] * width, stroke);
      }
    }
  }
  // Live ranges change during the drag. Do not retain or index them.
  if (selection?.length) {
    ctx.beginPath();
    let any = false;
    for (const box of selection) {
      if (visible(box)) { add(box); any = true; }
    }
    if (any) fill('#2F6FEB', .26);
  }
}

function source(canvas, area, requireFull) {
  if (!canvas?.width || !canvas.height) return null;
  const r = canvas.getBoundingClientRect();
  if (!r.width || !r.height) return null;
  if (requireFull && (r.left > area.left || r.top > area.top ||
      r.right < area.right || r.bottom < area.bottom)) return null;
  const x = Math.max(area.left, r.left), y = Math.max(area.top, r.top);
  const w = Math.min(area.right, r.right) - x, h = Math.min(area.bottom, r.bottom) - y;
  if (w <= 0 || h <= 0) return null;
  const kx = canvas.width / r.width, ky = canvas.height / r.height;
  return [canvas, (x - r.left) * kx, (y - r.top) * ky, w * kx, h * ky, x, y, w, h];
}

function copy(ctx, args) {
  if (!args) return false;
  try {
    ctx.drawImage(...args);
    return true;
  } catch (error) {
    // Safari may release the sharp crop between layout and drawImage.
    if (error?.name !== 'InvalidStateError') throw error;
    return false;
  }
}

function measurePages(pages, center, scale, view) {
  const slices = [];
  for (let i = Math.max(0, center - 1); i <= Math.min(pages.length - 1, center + 1); i++) {
    const p = pages[i];
    if (!p?.el) continue;
    const r = p.el.getBoundingClientRect();
    const area = {
      left: Math.max(view.left, r.left), right: Math.min(view.right, r.right),
      top: Math.max(view.top, r.top), bottom: Math.min(view.bottom, r.bottom)
    };
    if (area.left >= area.right || area.top >= area.bottom) continue;
    const detail = p.detail?.scale === scale ? p.detail.el : null;
    slices.push({ page: p.n, r, area, sharp: source(detail, area, true), base: source(p.canvas, area, false) });
  }
  return slices;
}

// Measure all inputs before touching the output canvas. A missing frame is
// reported to the caller so stale pixels cannot remain above the finger.
export function paintLoupe(lens, { root, pagesTop, pages, pageAtY, scale, paper, marks, selection }) {
  const L = lens, ctx = L.ctx;
  if (ctx.isContextLost?.() || !root.width || !root.height) return null;
  const end = selection?.ends?.[L.end];
  const r = end && pages[end.p]?.el?.getBoundingClientRect();
  const caret = r && { x: r.left + end.x * r.width, y: r.top + end.y * r.height, h: end.h * r.height };
  const sw = L.w / L.k, sh = L.h / L.k;
  let sx = L.tx - sw / 2;
  const held = caret && Math.abs(caret.y + caret.h / 2 - L.ty) < sh / 2;
  const mid = held ? caret.y + caret.h / 2 : L.ty, sy = mid - sh / 2;
  if (held) {
    const margin = Math.min(sw * .2, 24);
    sx = clamp(sx, caret.x - sw + margin, caret.x - margin);
  }
  const view = { left: sx, top: sy, right: sx + sw, bottom: sy + sh };
  const slices = measurePages(pages, pageAtY(mid - pagesTop), scale, view);
  if (!slices.length) return null;
  const z = L.k * L.dpr;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = L.desk;
  ctx.fillRect(0, 0, L.cv.width, L.cv.height);
  ctx.setTransform(z, 0, 0, z, -sx * z, -sy * z);
  let painted = false;
  for (const { page, r, area, sharp, base } of slices) {
    const { left, top } = area, w = area.right - left, h = area.bottom - top;
    ctx.fillStyle = paper;
    ctx.fillRect(left, top, w, h);
    if (!copy(ctx, sharp) && !copy(ctx, base)) continue;
    painted = true;
    ctx.save();
    try {
      ctx.beginPath();
      ctx.rect(left, top, w, h);
      ctx.clip();
      const boxes = selection?.boxes?.find(m => m.p === page)?.rects;
      drawLoupeMarks(ctx, r, view, marks?.get(page), boxes);
    } finally {
      ctx.restore();
    }
  }
  if (!painted || ctx.isContextLost?.()) return null;
  if (caret) {
    ctx.setTransform(L.dpr, 0, 0, L.dpr, 0, 0);
    const cx = (caret.x - sx) * L.k, y0 = (caret.y - sy) * L.k, y1 = y0 + caret.h * L.k;
    ctx.fillStyle = '#2F6FEB';
    ctx.fillRect(cx - 1, y0 - 1, 2, y1 - y0 + 2);
    ctx.beginPath();
    ctx.arc(cx, L.end === 'a' ? y0 - 4 : y1 + 4, 4, 0, 2 * Math.PI);
    ctx.fill();
  }
  // Hysteresis avoids flicker when a handle crosses the toolbar boundary.
  const top = root.top + L.inset + 4, up = Math.min(L.y, L.ty) - 30 - L.h;
  const below = up < top + (L.below ? 14 : 0);
  const x = clamp(L.x - L.w / 2, root.left + 6, root.right - L.w - 6);
  const y = clamp(below ? Math.max(L.y, L.ty) + 46 : up, top, root.bottom - L.h - 6);
  return { below, x: Math.round(x - root.left), y: Math.round(y - root.top) };
}
