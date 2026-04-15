import { z } from 'zod';

export const AgeRangeSchema = z.enum(['4-6', '6-8', '8-12']);
export type AgeRange = z.infer<typeof AgeRangeSchema>;

export const LanguageSchema = z.enum(['de', 'en']);
export type Language = z.infer<typeof LanguageSchema>;

const TrimSizeSchema = z.enum(['5x8', '5.25x8', '5.5x8.5', '6x9', '7x10', '8x10', '8.5x11']);

const MetaSchema = z.object({
  title: z.string().min(1),
  subtitle: z.string().optional().default(''),
  author: z.string().min(1),
  language: LanguageSchema.default('de'),
  isbn: z.string().optional().default(''),
  age_range: AgeRangeSchema,
});

const FormatSchema = z.object({
  trim_size: TrimSizeSchema,
  bleed: z.boolean().default(true),
  paper_color: z.enum(['white', 'cream']).default('white'),
  ink_type: z.enum(['bw']).default('bw'),
});

const TitlePageSchema = z.object({ type: z.literal('title-page') });
const InstructionsSchema = z.object({ type: z.literal('instructions'), text: z.string().min(1) });
const PuzzleSectionSchema = z.object({
  type: z.literal('puzzle-section'),
  engine: z.string().min(1),
  count: z.number().int().positive().default(10),
  heading: z.string().optional(),
  options: z.record(z.string(), z.unknown()).optional(),
});
const SolutionsSchema = z.object({
  type: z.literal('solutions'),
  layout: z.enum(['grid']).default('grid'),
  heading: z.string().optional(),
});

const ContentItemSchema = z.discriminatedUnion('type', [
  TitlePageSchema, InstructionsSchema, PuzzleSectionSchema, SolutionsSchema,
]);

export const BookConfigSchema = z.object({
  meta: MetaSchema,
  format: FormatSchema,
  theme: z.string().default('minimal'),
  seed: z.number().int().optional(),
  content: z.array(ContentItemSchema)
    .refine(
      items => items.some(item => item.type === 'puzzle-section'),
      { message: 'Book must contain at least one puzzle-section' },
    ),
});

export type BookConfig = z.infer<typeof BookConfigSchema>;
export type ContentItem = z.infer<typeof ContentItemSchema>;
export type PuzzleSection = z.infer<typeof PuzzleSectionSchema>;
