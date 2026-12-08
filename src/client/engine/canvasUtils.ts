import { LOGICAL_H, LOGICAL_W } from '../../shared/constants';

export const LOGICAL_WIDTH = LOGICAL_W;
export const LOGICAL_HEIGHT = LOGICAL_H;

export function mapClientPointToLogical(
  clientX: number,
  clientY: number,
  rect: { left: number; right: number; top: number; width: number; height: number },
  forcedLandscape: boolean,
): { x: number; y: number } {
  const w = Math.max(1, rect.width);
  const h = Math.max(1, rect.height);

  if (forcedLandscape) {
    // 90deg CW rotation:
    // +clientY (down physical phone) -> +X (left-to-right across book)
    // -clientX (right-to-left across phone) -> +Y (top-to-bottom of desk)
    return {
      x: ((clientY - rect.top) / h) * LOGICAL_W,
      y: ((rect.right - clientX) / w) * LOGICAL_H,
    };
  }

  return {
    x: ((clientX - rect.left) / w) * LOGICAL_W,
    y: ((clientY - rect.top) / h) * LOGICAL_H,
  };
}

export function getClampedDpr(): number {
  if (typeof window === 'undefined') return 1;
  return Math.min(window.devicePixelRatio || 1, 2);
}

/**
 * Sizes the canvas using pre-transform container clientWidth / clientHeight
 * so CSS-rotated landscape viewports on mobile remain crisp and properly proportioned.
 */
export function resizeCanvasToContainer(
  canvas: HTMLCanvasElement,
  container: HTMLElement,
): { cssWidth: number; cssHeight: number; dpr: number; scaleX: number; scaleY: number } {
  const dpr = getClampedDpr();

  // Pre-transform layout dimensions remain landscape inside rotated .game-shell
  const availW = Math.max(260, container.clientWidth);
  const availH = Math.max(180, container.clientHeight);
  const aspect = LOGICAL_W / LOGICAL_H;

  let cssW = availW;
  let cssH = cssW / aspect;

  if (cssH > availH) {
    cssH = availH;
    cssW = cssH * aspect;
  }

  const cssWidth = Math.floor(cssW);
  const cssHeight = Math.floor(cssH);

  canvas.style.width = `${cssWidth}px`;
  canvas.style.height = `${cssHeight}px`;
  canvas.width = Math.round(cssWidth * dpr);
  canvas.height = Math.round(cssHeight * dpr);

  return {
    cssWidth,
    cssHeight,
    dpr,
    scaleX: canvas.width / LOGICAL_W,
    scaleY: canvas.height / LOGICAL_H,
  };
}

export function createOffscreenLayer(
  logicalW: number,
  logicalH: number,
  dpr = getClampedDpr(),
): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; dpr: number } {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(logicalW * dpr);
  canvas.height = Math.round(logicalH * dpr);
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { canvas, ctx, dpr };
}

export function roundRectPath(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.min(r, w / 2, h / 2);
  c.beginPath();
  c.moveTo(x + rad, y);
  c.arcTo(x + w, y, x + w, y + h, rad);
  c.arcTo(x + w, y + h, x, y + h, rad);
  c.arcTo(x, y + h, x, y, rad);
  c.arcTo(x, y, x + w, y, rad);
  c.closePath();
}
