interface LineAttrs {
  stroke?: string;
  strokeWidth?: number;
  strokeLinecap?: string;
}

interface RectAttrs {
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  rx?: number;
}

interface CircleAttrs {
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
}

interface TextAttrs {
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: string;
  fill?: string;
  textAnchor?: string;
  dominantBaseline?: string;
}

interface StarAttrs {
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
}

export function svgLine(x1: number, y1: number, x2: number, y2: number, attrs: LineAttrs): string {
  const a = [
    `x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"`,
    attrs.stroke ? `stroke="${attrs.stroke}"` : '',
    attrs.strokeWidth ? `stroke-width="${attrs.strokeWidth}"` : '',
    attrs.strokeLinecap ? `stroke-linecap="${attrs.strokeLinecap}"` : '',
  ].filter(Boolean).join(' ');
  return `<line ${a}/>`;
}

export function svgRect(x: number, y: number, width: number, height: number, attrs: RectAttrs): string {
  const a = [
    `x="${x}" y="${y}" width="${width}" height="${height}"`,
    attrs.fill ? `fill="${attrs.fill}"` : '',
    attrs.stroke ? `stroke="${attrs.stroke}"` : '',
    attrs.strokeWidth ? `stroke-width="${attrs.strokeWidth}"` : '',
    attrs.rx ? `rx="${attrs.rx}"` : '',
  ].filter(Boolean).join(' ');
  return `<rect ${a}/>`;
}

export function svgCircle(cx: number, cy: number, r: number, attrs: CircleAttrs): string {
  const a = [
    `cx="${cx}" cy="${cy}" r="${r}"`,
    attrs.fill ? `fill="${attrs.fill}"` : '',
    attrs.stroke ? `stroke="${attrs.stroke}"` : '',
    attrs.strokeWidth ? `stroke-width="${attrs.strokeWidth}"` : '',
  ].filter(Boolean).join(' ');
  return `<circle ${a}/>`;
}

export function svgText(x: number, y: number, content: string, attrs: TextAttrs): string {
  const a = [
    `x="${x}" y="${y}"`,
    attrs.fontFamily ? `font-family="${attrs.fontFamily}"` : '',
    attrs.fontSize ? `font-size="${attrs.fontSize}"` : '',
    attrs.fontWeight ? `font-weight="${attrs.fontWeight}"` : '',
    attrs.fill ? `fill="${attrs.fill}"` : '',
    attrs.textAnchor ? `text-anchor="${attrs.textAnchor}"` : '',
    attrs.dominantBaseline ? `dominant-baseline="${attrs.dominantBaseline}"` : '',
  ].filter(Boolean).join(' ');
  return `<text ${a}>${content}</text>`;
}

export function svgStar(cx: number, cy: number, outerR: number, innerR: number, attrs: StarAttrs): string {
  const points: string[] = [];
  for (let i = 0; i < 5; i++) {
    const outerAngle = (i * 72 - 90) * Math.PI / 180;
    const innerAngle = ((i * 72 + 36) - 90) * Math.PI / 180;
    points.push(`${cx + outerR * Math.cos(outerAngle)},${cy + outerR * Math.sin(outerAngle)}`);
    points.push(`${cx + innerR * Math.cos(innerAngle)},${cy + innerR * Math.sin(innerAngle)}`);
  }
  const a = [
    `points="${points.join(' ')}"`,
    attrs.fill ? `fill="${attrs.fill}"` : '',
    attrs.stroke ? `stroke="${attrs.stroke}"` : '',
    attrs.strokeWidth ? `stroke-width="${attrs.strokeWidth}"` : '',
  ].filter(Boolean).join(' ');
  return `<polygon ${a}/>`;
}

export function svgGroup(children: string[], attrs?: { transform?: string }): string {
  const a = attrs?.transform ? ` transform="${attrs.transform}"` : '';
  return `<g${a}>${children.join('')}</g>`;
}

export function svgDoc(width: number, height: number, content: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">${content}</svg>`;
}
