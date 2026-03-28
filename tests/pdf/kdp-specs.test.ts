import { describe, it, expect } from 'vitest';
import { KDP_TRIM_SIZES, getInsideMargin, getPageDimensions } from '../../src/pdf/kdp-specs.js';

describe('KDP specs', () => {
  it('has valid trim sizes', () => {
    expect(KDP_TRIM_SIZES['8.5x11']).toEqual({ width: 8.5, height: 11 });
    expect(KDP_TRIM_SIZES['6x9']).toEqual({ width: 6, height: 9 });
  });

  it('returns correct inside margin for page count', () => {
    expect(getInsideMargin(80)).toBe(0.375);
    expect(getInsideMargin(150)).toBe(0.375);
    expect(getInsideMargin(151)).toBe(0.5);
    expect(getInsideMargin(300)).toBe(0.5);
    expect(getInsideMargin(301)).toBe(0.625);
  });

  it('calculates full page dimensions with bleed', () => {
    const dims = getPageDimensions('8.5x11', true);
    expect(dims.pageWidth).toBeCloseTo(8.75);
    expect(dims.pageHeight).toBeCloseTo(11.25);
    expect(dims.bleed).toBe(0.125);
  });

  it('calculates page dimensions without bleed', () => {
    const dims = getPageDimensions('8.5x11', false);
    expect(dims.pageWidth).toBe(8.5);
    expect(dims.pageHeight).toBe(11);
    expect(dims.bleed).toBe(0);
  });
});
