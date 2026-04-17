import { describe, it, expect } from 'vitest';
import {
  BRAND_PALETTE,
  getPaletteSubset,
  getPaletteHexList,
  getTierCues,
  getBrandBlock,
  getInteriorLineArtBlock,
  getBorderLayoutRules,
  getCoverBrandBlock,
  getCoverTitleColor,
} from '../../src/brand/brand.js';
import {
  triDotSvg,
  djMonogramSvg,
} from '../../src/brand/overlays.js';

describe('BRAND_PALETTE', () => {
  it('locks the six brand hex values', () => {
    expect(BRAND_PALETTE.CREAM).toBe('#f3ebd9');
    expect(BRAND_PALETTE.TERRA).toBe('#c64b3c');
    expect(BRAND_PALETTE.SLATE).toBe('#3d4a52');
  });
});

describe('getPaletteSubset', () => {
  it('uses the warm subset (no SLATE) for 4–6', () => {
    const subset = getPaletteSubset('4-6');
    expect(subset).toContain('PEACH');
    expect(subset).not.toContain('SLATE');
  });

  it('drops PEACH and adds SLATE for 6–8', () => {
    const subset = getPaletteSubset('6-8');
    expect(subset).not.toContain('PEACH');
    expect(subset).toContain('SLATE');
    expect(subset).toContain('HONEY');
  });

  it('drops HONEY for 8–12 (denser, more dramatic)', () => {
    const subset = getPaletteSubset('8-12');
    expect(subset).not.toContain('HONEY');
    expect(subset).not.toContain('PEACH');
    expect(subset).toContain('SLATE');
  });

  it('always includes CREAM and TERRA across every tier', () => {
    for (const tier of ['4-6', '6-8', '8-12'] as const) {
      const subset = getPaletteSubset(tier);
      expect(subset).toContain('CREAM');
      expect(subset).toContain('TERRA');
    }
  });
});

describe('getPaletteHexList', () => {
  it('formats the subset as "name #hex" tokens', () => {
    const list = getPaletteHexList('4-6');
    expect(list).toContain('cream #f3ebd9');
    expect(list).toContain('terra #c64b3c');
    expect(list).not.toContain('slate');
  });
});

describe('getTierCues', () => {
  it('uses felt-tip language for the youngest', () => {
    expect(getTierCues('4-6').strokeWeight).toMatch(/felt-tip/);
    expect(getTierCues('4-6').characterRules).toMatch(/chubby/);
    expect(getTierCues('4-6').decorationDensity).toMatch(/^HIGH/);
  });

  it('uses fine-liner language for the middle tier', () => {
    expect(getTierCues('6-8').strokeWeight).toMatch(/fine-liner/);
    expect(getTierCues('6-8').characterRules).toMatch(/no rosy cheeks/);
    expect(getTierCues('6-8').decorationDensity).toMatch(/^MEDIUM/);
  });

  it('uses technical-pen language for the oldest', () => {
    expect(getTierCues('8-12').strokeWeight).toMatch(/technical pen/);
    expect(getTierCues('8-12').characterRules).toMatch(/lean/);
    expect(getTierCues('8-12').decorationDensity).toMatch(/^LOW/);
  });
});

describe('getBrandBlock', () => {
  it.each(['4-6', '6-8', '8-12'] as const)('always asserts the brand identity (tier %s)', (tier) => {
    const block = getBrandBlock(tier);
    expect(block).toMatch(/Whimsical Folk/);
    expect(block).toMatch(/HOLLOW BLACK OUTLINES/);
    expect(block).toMatch(/PURE WHITE/);
    expect(block).toMatch(/NO TEXT/);
  });

  it('embeds the per-tier stroke weight phrase', () => {
    expect(getBrandBlock('4-6')).toMatch(/felt-tip/);
    expect(getBrandBlock('8-12')).toMatch(/technical pen/);
  });

  it('does NOT mention hearts in the universal NEVER list (heart use is per-tier)', () => {
    const block = getBrandBlock('6-8');
    const neverLine = block.split('\n').find(l => l.includes('NEVER use'));
    expect(neverLine).toBeDefined();
    expect(neverLine).not.toMatch(/hearts/);
  });
});

describe('getCoverBrandBlock', () => {
  it('appends the cover palette + composition rules', () => {
    const block = getCoverBrandBlock('4-6');
    expect(block).toMatch(/Whimsical Folk/);
    expect(block).toMatch(/use ONLY these named colors/);
    expect(block).toMatch(/CREAM #f3ebd9/);
    expect(block).toMatch(/TERRA #c64b3c/);
    expect(block).toMatch(/upper 35%/);
  });

  it('uses tier-specific palette in the named-colors line', () => {
    expect(getCoverBrandBlock('4-6')).toContain('peach #e8a07a');
    expect(getCoverBrandBlock('8-12')).not.toContain('peach');
  });
});

describe('getCoverTitleColor', () => {
  it('returns TERRA for the youngest tier', () => {
    expect(getCoverTitleColor('4-6')).toBe(BRAND_PALETTE.TERRA);
  });

  it('returns SLATE once the kid is reading age', () => {
    expect(getCoverTitleColor('6-8')).toBe(BRAND_PALETTE.SLATE);
    expect(getCoverTitleColor('8-12')).toBe(BRAND_PALETTE.SLATE);
  });
});

describe('overlays', () => {
  it('triDotSvg returns an SVG with three filled circles in the brand color by default', () => {
    const svg = triDotSvg();
    expect(svg).toMatch(/^<svg/);
    expect(svg.match(/<circle /g)?.length).toBe(3);
    expect(svg).toContain(BRAND_PALETTE.TERRA);
  });

  it('triDotSvg accepts a color override (e.g., black for B&W interior)', () => {
    expect(triDotSvg({ color: '#000' })).toContain('#000');
  });

  it('djMonogramSvg renders DJ inside a TERRA circle by default', () => {
    const svg = djMonogramSvg();
    expect(svg).toMatch(/^<svg/);
    expect(svg).toContain(BRAND_PALETTE.TERRA);
    expect(svg).toContain(BRAND_PALETTE.CREAM);
    expect(svg).toContain('>DJ<');
  });
});

describe('getInteriorLineArtBlock', () => {
  it('embeds the full brand block for 4-6 and appends CORE + PLAYFUL rules', () => {
    const block = getInteriorLineArtBlock('4-6');
    expect(block).toContain(getBrandBlock('4-6'));
    expect(block).toContain('COLORABILITY RULES');
    expect(block).toMatch(/HOLLOW OUTLINES ON EVERYTHING/);
    expect(block).toContain('PLAYFUL RULES');
    expect(block).toMatch(/15[–-]25/);
  });

  it('embeds the full brand block for 6-8 and appends CORE rules only (no PLAYFUL)', () => {
    const block = getInteriorLineArtBlock('6-8');
    expect(block).toContain(getBrandBlock('6-8'));
    expect(block).toContain('COLORABILITY RULES');
    expect(block).toMatch(/HOLLOW OUTLINES ON EVERYTHING/);
    expect(block).not.toContain('PLAYFUL RULES');
  });

  it('is a pass-through of getBrandBlock for 8-12', () => {
    expect(getInteriorLineArtBlock('8-12')).toBe(getBrandBlock('8-12'));
    expect(getInteriorLineArtBlock('8-12')).not.toContain('COLORABILITY RULES');
    expect(getInteriorLineArtBlock('8-12')).not.toContain('PLAYFUL RULES');
  });

  it('preserves the per-tier stroke weight from the base brand block', () => {
    expect(getInteriorLineArtBlock('4-6')).toMatch(/felt-tip/);
    expect(getInteriorLineArtBlock('6-8')).toMatch(/fine-liner/);
    expect(getInteriorLineArtBlock('8-12')).toMatch(/technical pen/);
  });
});

describe('getBorderLayoutRules', () => {
  it('uses 18–22% character size for 4-6 (large enough for small hands to color)', () => {
    const rules = getBorderLayoutRules('4-6');
    expect(rules).toMatch(/18[–-]22%/);
    expect(rules).toMatch(/LARGE ENOUGH TO COLOR/);
  });

  it('keeps the existing ~15% small-and-delicate rule for 6-8', () => {
    const rules = getBorderLayoutRules('6-8');
    expect(rules).toMatch(/~15%/);
    expect(rules).toMatch(/SMALL AND DELICATE/);
    expect(rules).not.toMatch(/18[–-]22%/);
  });

  it('keeps the existing ~15% small-and-delicate rule for 8-12', () => {
    const rules = getBorderLayoutRules('8-12');
    expect(rules).toMatch(/~15%/);
    expect(rules).toMatch(/SMALL AND DELICATE/);
    expect(rules).not.toMatch(/18[–-]22%/);
  });

  it('always enforces the central 75% × 80% safety zone across tiers', () => {
    for (const tier of ['4-6', '6-8', '8-12'] as const) {
      expect(getBorderLayoutRules(tier)).toMatch(/75% × 80%/);
    }
  });
});
