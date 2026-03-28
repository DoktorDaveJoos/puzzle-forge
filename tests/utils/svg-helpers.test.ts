import { describe, it, expect } from 'vitest';
import { svgLine, svgRect, svgCircle, svgText, svgStar, svgGroup, svgDoc } from '../../src/utils/svg-helpers.js';

describe('SVG helpers', () => {
  it('svgLine renders a line element', () => {
    const result = svgLine(0, 0, 100, 100, { stroke: 'black', strokeWidth: 2 });
    expect(result).toContain('<line');
    expect(result).toContain('x1="0"');
    expect(result).toContain('y1="0"');
    expect(result).toContain('x2="100"');
    expect(result).toContain('y2="100"');
    expect(result).toContain('stroke="black"');
    expect(result).toContain('stroke-width="2"');
  });

  it('svgRect renders a rect element', () => {
    const result = svgRect(10, 20, 100, 50, { fill: 'white', stroke: 'black' });
    expect(result).toContain('<rect');
    expect(result).toContain('x="10"');
    expect(result).toContain('width="100"');
  });

  it('svgCircle renders a circle element', () => {
    const result = svgCircle(50, 50, 10, { fill: 'black' });
    expect(result).toContain('<circle');
    expect(result).toContain('cx="50"');
    expect(result).toContain('r="10"');
  });

  it('svgText renders a text element with font-family', () => {
    const result = svgText(10, 20, 'Hello', { fontFamily: 'Nunito', fontSize: 14, fill: 'black' });
    expect(result).toContain('<text');
    expect(result).toContain('font-family="Nunito"');
    expect(result).toContain('>Hello</text>');
  });

  it('svgStar renders a 5-pointed star polygon', () => {
    const result = svgStar(50, 50, 20, 8, { fill: 'black' });
    expect(result).toContain('<polygon');
    expect(result).toContain('points="');
  });

  it('svgGroup wraps children in a g element', () => {
    const result = svgGroup([svgCircle(0, 0, 5, {}), svgCircle(10, 10, 5, {})]);
    expect(result).toContain('<g>');
    expect(result).toContain('</g>');
    expect(result.match(/<circle/g)?.length).toBe(2);
  });

  it('svgDoc wraps content in a full SVG document', () => {
    const result = svgDoc(200, 300, '<rect/>');
    expect(result).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(result).toContain('viewBox="0 0 200 300"');
    expect(result).toContain('<rect/>');
  });
});
