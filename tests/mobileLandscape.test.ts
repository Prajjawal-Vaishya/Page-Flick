import { describe, expect, it } from 'vitest';
import { LOGICAL_H, LOGICAL_W } from '../src/shared/constants';
import {
  mapClientPointToLogical,
  resizeCanvasToContainer,
} from '../src/client/engine/canvasUtils';

describe('Forced Mobile Landscape Utilities', () => {
  it('sizes canvas from pre-transform container clientWidth/clientHeight and caps DPR at 2', () => {
    const fakeCanvas = {
      style: { width: '', height: '' },
      width: 0,
      height: 0,
    } as unknown as HTMLCanvasElement;

    const fakeContainer = {
      clientWidth: 844,
      clientHeight: 340,
      getBoundingClientRect: () => ({ width: 340, height: 844 }),
    } as unknown as HTMLElement;

    const prevWindow = globalThis.window;
    Object.defineProperty(globalThis, 'window', {
      value: { devicePixelRatio: 3 },
      configurable: true,
    });

    try {
      const result = resizeCanvasToContainer(fakeCanvas, fakeContainer);
      expect(result.dpr).toBe(2);
      expect(result.cssHeight).toBe(340);
      expect(result.cssWidth).toBe(Math.floor(340 * (LOGICAL_W / LOGICAL_H)));
      expect(fakeCanvas.width).toBe(result.cssWidth * 2);
      expect(fakeCanvas.height).toBe(result.cssHeight * 2);
      const sidebarResult = resizeCanvasToContainer(
        fakeCanvas,
        { clientWidth: 622, clientHeight: 385 } as unknown as HTMLElement,
      );
      const topBarResult = resizeCanvasToContainer(
        fakeCanvas,
        { clientWidth: 852, clientHeight: 335 } as unknown as HTMLElement,
      );
      expect(sidebarResult.cssHeight).toBe(385);
      expect(topBarResult.cssHeight).toBe(335);
      const areaGain =
        (sidebarResult.cssWidth * sidebarResult.cssHeight) /
        (topBarResult.cssWidth * topBarResult.cssHeight);
      expect(areaGain).toBeGreaterThan(1.3);
    } finally {
      Object.defineProperty(globalThis, 'window', {
        value: prevWindow,
        configurable: true,
      });
    }
  });

  it('remaps 90deg clockwise forced-landscape pointer coordinates accurately', () => {
    const rect = { left: 20, right: 360, top: 50, width: 340, height: 700 };

    // Top-right of physical portrait screen maps to logical (0, 0)
    const topRight = mapClientPointToLogical(360, 50, rect, true);
    expect(topRight.x).toBeCloseTo(0);
    expect(topRight.y).toBeCloseTo(0);

    // Bottom-left of physical portrait screen maps to logical (LOGICAL_W, LOGICAL_H)
    const bottomLeft = mapClientPointToLogical(20, 750, rect, true);
    expect(bottomLeft.x).toBeCloseTo(LOGICAL_W);
    expect(bottomLeft.y).toBeCloseTo(LOGICAL_H);

    // Standard unrotated mapping
    const normal = mapClientPointToLogical(190, 400, rect, false);
    expect(normal.x).toBeCloseTo(LOGICAL_W * 0.5);
    expect(normal.y).toBeCloseTo(LOGICAL_H * 0.5);
  });
});
