import { describe, it, expect } from 'vitest';
import { getContentArea } from '../../src/composer/layout.js';

describe('Page layout', () => {
  it('calculates content area for a right page (odd page number)', () => {
    const area = getContentArea('8.5x11', true, 100, 1);
    expect(area.left).toBeCloseTo(0.5);
    expect(area.right).toBeCloseTo(0.375);
    expect(area.top).toBeCloseTo(0.375);
    expect(area.bottom).toBeCloseTo(0.375);
    expect(area.width).toBeCloseTo(8.75 - 0.5 - 0.375);
    expect(area.height).toBeCloseTo(11.25 - 0.375 - 0.375);
  });

  it('calculates content area for a left page (even page number)', () => {
    const area = getContentArea('8.5x11', true, 100, 2);
    expect(area.left).toBeCloseTo(0.375);
    expect(area.right).toBeCloseTo(0.5);
  });

  it('uses larger inside margin for books with >150 pages', () => {
    const area = getContentArea('8.5x11', true, 200, 1);
    expect(area.left).toBeCloseTo(0.625);
  });
});
