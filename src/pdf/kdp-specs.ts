export const BLEED = 0.125;

export const KDP_TRIM_SIZES = {
  '5x8':    { width: 5,    height: 8 },
  '5.25x8': { width: 5.25, height: 8 },
  '5.5x8.5':{ width: 5.5,  height: 8.5 },
  '6x9':    { width: 6,    height: 9 },
  '7x10':   { width: 7,    height: 10 },
  '8x10':   { width: 8,    height: 10 },
  '8.5x11': { width: 8.5,  height: 11 },
} as const;

export type TrimSize = keyof typeof KDP_TRIM_SIZES;

export const MARGINS = {
  outside: 0.25,
  top: 0.25,
  bottom: 0.25,
} as const;

export function getInsideMargin(pageCount: number): number {
  if (pageCount <= 150) return 0.375;
  if (pageCount <= 300) return 0.5;
  if (pageCount <= 500) return 0.625;
  if (pageCount <= 600) return 0.75;
  return 0.875;
}

export interface PageDimensions {
  trimWidth: number;
  trimHeight: number;
  pageWidth: number;
  pageHeight: number;
  bleed: number;
}

export function getPageDimensions(trimSize: TrimSize, hasBleed: boolean): PageDimensions {
  const trim = KDP_TRIM_SIZES[trimSize];
  const bleed = hasBleed ? BLEED : 0;
  return {
    trimWidth: trim.width,
    trimHeight: trim.height,
    pageWidth: trim.width + 2 * bleed,
    pageHeight: trim.height + 2 * bleed,
    bleed,
  };
}
