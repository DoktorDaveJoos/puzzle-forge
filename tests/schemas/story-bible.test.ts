import { describe, it, expect } from 'vitest';
import { StoryBibleSchema, type StoryBible } from '../../src/schemas/story-bible.js';

function makeValid(overrides: Partial<StoryBible> = {}): unknown {
  const base: StoryBible = {
    theme: 'dinosaurs',
    age_range: '4-6',
    title: 'Dino-Labyrinthe',
    subtitle: 'Rätsel für kleine Entdecker von 4 bis 6 Jahren',
    premise: 'Rex und Trixie erkunden das Urzeit-Tal.',
    cast: [
      {
        name: 'Rex',
        silhouette: 'Small cheerful T-Rex with rounded body, short arms, big expressive eyes, tiny explorer hat.',
        color: 'Pale green skin, cream belly, brown hat.',
      },
      {
        name: 'Trixie',
        silhouette: 'Curious triceratops with three frills around the face and a stocky body.',
        color: 'Dusty pink frills, soft tan body.',
      },
    ],
    style: {
      art_direction: 'Soft rounded cartoon, thick outlines, big expressive eyes.',
      palette: ['soft green', 'warm cream', 'dusty pink'],
      mood: 'cheerful, cozy',
    },
    beats: [
      { index: 1, scene: 'Top: Rex peeks from nest. Corners: ferns. Center empty.' },
      { index: 2, scene: 'Bottom: Trixie among flowers. Sides: trees. Center empty.' },
    ],
    cover: {
      scene: 'Rex and Trixie stand on a grassy hilltop waving hello.',
      backColor: '#FFE8D6',
    },
  };
  return { ...base, ...overrides };
}

describe('StoryBibleSchema', () => {
  it('accepts a fully-populated valid bible', () => {
    const result = StoryBibleSchema.safeParse(makeValid());
    expect(result.success).toBe(true);
  });

  it('rejects a title longer than 60 characters', () => {
    const result = StoryBibleSchema.safeParse(makeValid({ title: 'x'.repeat(61) }));
    expect(result.success).toBe(false);
  });

  it('rejects a subtitle longer than 80 characters', () => {
    const result = StoryBibleSchema.safeParse(makeValid({ subtitle: 'x'.repeat(81) }));
    expect(result.success).toBe(false);
  });

  it('rejects cast with zero members', () => {
    const result = StoryBibleSchema.safeParse(makeValid({ cast: [] }));
    expect(result.success).toBe(false);
  });

  it('rejects cast with more than three members', () => {
    const result = StoryBibleSchema.safeParse(
      makeValid({
        cast: [
          { name: 'A', silhouette: 'a', color: 'a' },
          { name: 'B', silhouette: 'b', color: 'b' },
          { name: 'C', silhouette: 'c', color: 'c' },
          { name: 'D', silhouette: 'd', color: 'd' },
        ],
      }),
    );
    expect(result.success).toBe(false);
  });

  it('rejects cast missing silhouette field', () => {
    const result = StoryBibleSchema.safeParse(
      makeValid({
        cast: [{ name: 'Rex', color: 'green' } as never],
      }),
    );
    expect(result.success).toBe(false);
  });

  it('rejects cast missing color field', () => {
    const result = StoryBibleSchema.safeParse(
      makeValid({
        cast: [{ name: 'Rex', silhouette: 'small T-Rex' } as never],
      }),
    );
    expect(result.success).toBe(false);
  });

  it('rejects palette with fewer than three colors', () => {
    const result = StoryBibleSchema.safeParse(
      makeValid({
        style: {
          art_direction: 'x',
          palette: ['red', 'blue'],
          mood: 'happy',
        },
      }),
    );
    expect(result.success).toBe(false);
  });

  it('rejects palette with more than six colors', () => {
    const result = StoryBibleSchema.safeParse(
      makeValid({
        style: {
          art_direction: 'x',
          palette: ['a', 'b', 'c', 'd', 'e', 'f', 'g'],
          mood: 'happy',
        },
      }),
    );
    expect(result.success).toBe(false);
  });

  it('rejects empty beats array', () => {
    const result = StoryBibleSchema.safeParse(makeValid({ beats: [] }));
    expect(result.success).toBe(false);
  });

  it('rejects non-hex backColor', () => {
    const result = StoryBibleSchema.safeParse(
      makeValid({
        cover: { scene: 'x', backColor: 'pastel-pink' },
      }),
    );
    expect(result.success).toBe(false);
  });

  it('rejects shorthand 3-digit hex backColor', () => {
    const result = StoryBibleSchema.safeParse(
      makeValid({
        cover: { scene: 'x', backColor: '#FED' },
      }),
    );
    expect(result.success).toBe(false);
  });

  it('rejects unsupported age_range', () => {
    const result = StoryBibleSchema.safeParse(
      makeValid({ age_range: '2-4' as never }),
    );
    expect(result.success).toBe(false);
  });

  it('rejects non-positive beat index', () => {
    const result = StoryBibleSchema.safeParse(
      makeValid({
        beats: [{ index: 0, scene: 'x' }],
      }),
    );
    expect(result.success).toBe(false);
  });
});
