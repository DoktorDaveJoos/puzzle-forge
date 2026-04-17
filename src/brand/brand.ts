import type { AgeRange } from '../schemas/book-config.js';

// P1 Hearth & Honey — six locked brand colors. Within a single book, only
// 3–4 are used; the age tier picks the subset.
export const BRAND_PALETTE = {
  CREAM: '#f3ebd9',
  HONEY: '#e8b34c',
  PEACH: '#e8a07a',
  TERRA: '#c64b3c',
  SAGE:  '#7a9d6e',
  SLATE: '#3d4a52',
} as const;

export type BrandColor = keyof typeof BRAND_PALETTE;

const PALETTE_BY_TIER: Record<AgeRange, BrandColor[]> = {
  '4-6':  ['CREAM', 'HONEY', 'PEACH', 'TERRA', 'SAGE'],
  '6-8':  ['CREAM', 'HONEY', 'TERRA', 'SAGE', 'SLATE'],
  '8-12': ['CREAM', 'TERRA', 'SAGE', 'SLATE'],
};

export function getPaletteSubset(ageRange: AgeRange): BrandColor[] {
  return PALETTE_BY_TIER[ageRange];
}

export function getPaletteHexList(ageRange: AgeRange): string {
  return getPaletteSubset(ageRange)
    .map(name => `${name.toLowerCase()} ${BRAND_PALETTE[name]}`)
    .join(', ');
}

interface TierCues {
  strokeWeight: string;
  characterRules: string;
  decorationDensity: string;
}

const TIER_CUES: Record<AgeRange, TierCues> = {
  '4-6': {
    strokeWeight: 'thick, chunky and confident (think felt-tip marker)',
    characterRules:
      'chubby proportions, big round heads, oversized round eyes, rosy-cheek dots, occasional belly hearts',
    decorationDensity:
      'HIGH — many small motifs scattered, scalloped borders, dotted lines, small flowers',
  },
  '6-8': {
    strokeWeight: 'medium, balanced (think fine-liner pen)',
    characterRules:
      'balanced proportions, medium eyes, no rosy cheeks, no hearts',
    decorationDensity:
      'MEDIUM — folk patterns, dashed lines, triangle motifs, occasional flowers',
  },
  '8-12': {
    strokeWeight: 'thin, fine and elegant (think technical pen)',
    characterRules:
      'lean angular bodies, minimal facial features (line eyes), no babyish cues',
    decorationDensity:
      'LOW — single-dot or thin-line accents only, lots of empty space',
  },
};

export function getTierCues(ageRange: AgeRange): TierCues {
  return TIER_CUES[ageRange];
}

// Single source of truth for B&W interior line-art prompts.
export function getBrandBlock(ageRange: AgeRange): string {
  const cues = getTierCues(ageRange);
  return `BRAND IDENTITY — must be respected in every illustration:

Style: Whimsical Folk — stylized animals, slightly geometric body construction, decorative folk motifs (dots, dashes, triangles, scallops, geometric chest patterns). Echoes Carson Ellis and vintage European folk children's books.

Line quality: HOLLOW BLACK OUTLINES on PURE WHITE. Smooth, confident strokes. Stroke weight: ${cues.strokeWeight}. NEVER fill character bodies with black or gray.

Character anatomy: ${cues.characterRules}.

Decoration density: ${cues.decorationDensity}.

Allowed decorative motifs: small dots, dashed lines, triangles, scallops, simple geometric chest/border patterns, small flowers (3–5 petals max), small mountains. NEVER use: realistic textures, crosshatching, shading, gradients.

NO TEXT. NO LETTERS. NO NUMBERS.`;
}

// Brand block + cover-specific palette + composition rules.
export function getCoverBrandBlock(ageRange: AgeRange): string {
  return `${getBrandBlock(ageRange)}

Color palette — use ONLY these named colors, no others: ${getPaletteHexList(ageRange)}.
Background of the illustration must be CREAM ${BRAND_PALETTE.CREAM}.
Use TERRA ${BRAND_PALETTE.TERRA} as the dominant character color.
Composition: leave the upper 35% as a calmer area where the cover title will be placed — the AI does NOT draw the title; the PDF compositor will overlay it.`;
}

// Cover title color: TERRA for the youngest, SLATE once kids are reading age.
export function getCoverTitleColor(ageRange: AgeRange): string {
  return ageRange === '4-6' ? BRAND_PALETTE.TERRA : BRAND_PALETTE.SLATE;
}

// Appended to the brand block for tiers where kids still color the page.
const CORE_COLORABILITY_RULES = `COLORABILITY RULES — this page will be colored by a child:

  • HOLLOW OUTLINES ON EVERYTHING. Every decorative motif (triangles, flowers, leaves, plants, hats, hearts, stars, scallops, mountains, berries, chest patterns) is drawn as a LINE OUTLINE ONLY. No solid black shapes anywhere.
  • Solid ink is PERMITTED ONLY for: eye pupils (small filled circles) and a single small nose dot on characters. Nothing else is filled.
  • Every enclosed region must be wide enough for a child's crayon to fill without precision. Do not draw shapes, stripes, or gaps narrower than a child's fingernail on the printed page.
  • Dashed lines and small dots (as folk accents) are allowed, but the dots must read as small outlined circles, not filled blobs.`;

// Appended only for the youngest tier on top of the core rules.
const PLAYFUL_EXTRAS = `PLAYFUL RULES (youngest tier only):

  • Element count: aim for roughly 15–25 distinct motifs on this page, well spaced with clear white between them. Do not crowd the page with many tiny fillers; each motif should feel intentional and colorable.
  • Keep shapes big and generous so small hands can fill them.`;

// Brand block + age-appropriate colorability rules for interior B&W line-art
// (border frames + full-page coloring pages). The cover generator does NOT
// use this — covers are already colored and use getCoverBrandBlock instead.
export function getInteriorLineArtBlock(ageRange: AgeRange): string {
  const base = getBrandBlock(ageRange);
  if (ageRange === '4-6') {
    return `${base}\n\n${CORE_COLORABILITY_RULES}\n\n${PLAYFUL_EXTRAS}`;
  }
  if (ageRange === '6-8') {
    return `${base}\n\n${CORE_COLORABILITY_RULES}`;
  }
  return base;
}

// Layout guidance for puzzle-border-frame prompts. Tier-gated: 4-6 gets
// larger colorable characters plus a warmer "generous shapes" closing; 6-8
// and 8-12 keep the original small-and-delicate rule.
export function getBorderLayoutRules(ageRange: AgeRange): string {
  const intro = `Layout — IMPORTANT: This image is a frame for a puzzle. After you draw it, an OPAQUE puzzle illustration 75% wide by 80% tall will be PASTED OVER THE CENTER of your image. Anything you draw inside that center zone will be COMPLETELY HIDDEN in the final book.
  • Keep a generous PURE WHITE safety zone covering the central 75% × 80% of the page — no lines, no elements, no decoration anywhere inside it.
  • EVERY character, prop, and decoration must live in a NARROW 12–15% border strip along the top, bottom, left, right, and the four corners.`;

  const tail = `  • DO NOT draw large characters that sprawl into the middle half of the page — they will be hidden by the puzzle. If a scene implies a big creature, draw just its head peeking in from a corner.`;

  if (ageRange === '4-6') {
    return `${intro}
  • Draw characters LARGE ENOUGH TO COLOR: each character or prop should be roughly 18–22% of the page height — readable as a colorable character, not lost as a tiny decoration.
${tail}
  • The border is the only visible canvas. Make it warm and inviting with a handful of generous colorable shapes rather than packed with tiny fillers.`;
  }

  // 6-8 and 8-12: shared small-and-delicate rule (older tiers are puzzle-solvers, not colorers)
  return `${intro}
  • Draw characters SMALL AND DELICATE: each character or prop should be no larger than ~15% of the page height. Many small, finely drawn elements at the borders look better than a few large ones that overflow toward the center.
${tail}
  • The border is the only visible canvas. Make it rich with small, fine details that frame the empty center; do not let any single element dominate.`;
}
