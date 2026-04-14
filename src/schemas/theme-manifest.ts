import { z } from 'zod';

const CutoutSchema = z.object({
  x: z.number().min(0).max(100),
  y: z.number().min(0).max(100),
  width: z.number().min(0).max(100),
  height: z.number().min(0).max(100),
});

const BackgroundsSchema = z.object({
  cutout: CutoutSchema,
  files: z.array(z.string()).min(1),
});

export const ThemeManifestSchema = z.object({
  name: z.string(),
  slug: z.string(),
  assets: z.record(z.unknown()).default({}),
  backgrounds: BackgroundsSchema.optional(),
});

export type ThemeManifest = z.infer<typeof ThemeManifestSchema>;
export type Cutout = z.infer<typeof CutoutSchema>;
export type Backgrounds = z.infer<typeof BackgroundsSchema>;
