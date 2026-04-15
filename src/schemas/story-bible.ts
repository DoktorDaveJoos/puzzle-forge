import { z } from 'zod';
import { AgeRangeSchema } from './book-config.js';

const CastMemberSchema = z.object({
  name: z.string().min(1),
  silhouette: z.string().min(1),
  color: z.string().min(1),
});

const StyleSchema = z.object({
  art_direction: z.string().min(1),
  palette: z.array(z.string().min(1)).min(3).max(6),
  mood: z.string().min(1),
});

const BeatSchema = z.object({
  index: z.number().int().positive(),
  scene: z.string().min(1),
});

const CoverSchema = z.object({
  scene: z.string().min(1),
  backColor: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'backColor must be a 6-digit hex color'),
});

export const StoryBibleSchema = z.object({
  theme: z.string().min(1),
  age_range: AgeRangeSchema,
  title: z.string().min(1).max(60),
  subtitle: z.string().min(1).max(80),
  premise: z.string().min(1),
  cast: z.array(CastMemberSchema).min(1).max(3),
  style: StyleSchema,
  beats: z.array(BeatSchema).min(1),
  cover: CoverSchema,
});

export type StoryBible = z.infer<typeof StoryBibleSchema>;
export type CastMember = z.infer<typeof CastMemberSchema>;

export function formatCastSilhouettes(bible: StoryBible): string {
  return bible.cast.map(c => `- ${c.name}: ${c.silhouette}`).join('\n');
}

export function formatCastFull(bible: StoryBible): string {
  return bible.cast
    .map(c => `- ${c.name}: ${c.silhouette} — colors: ${c.color}`)
    .join('\n');
}
