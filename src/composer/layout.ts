import { getPageDimensions, getInsideMargin, MARGINS, type TrimSize } from '../pdf/kdp-specs.js';

export interface ContentArea {
  left: number;
  right: number;
  top: number;
  bottom: number;
  width: number;
  height: number;
}

export function getContentArea(
  trimSize: TrimSize,
  hasBleed: boolean,
  totalPageCount: number,
  pageNumber: number,
): ContentArea {
  const dims = getPageDimensions(trimSize, hasBleed);
  const insideMargin = getInsideMargin(totalPageCount);
  const isRightPage = pageNumber % 2 === 1;

  const left = dims.bleed + (isRightPage ? insideMargin : MARGINS.outside);
  const right = dims.bleed + (isRightPage ? MARGINS.outside : insideMargin);
  const top = dims.bleed + MARGINS.top;
  const bottom = dims.bleed + MARGINS.bottom;

  return {
    left,
    right,
    top,
    bottom,
    width: dims.pageWidth - left - right,
    height: dims.pageHeight - top - bottom,
  };
}
