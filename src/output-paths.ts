import { readdirSync, existsSync, statSync, symlinkSync, unlinkSync, lstatSync } from 'node:fs';
import { join } from 'node:path';
import { execSync } from 'node:child_process';
import type { BookConfig, PuzzleSection } from './schemas/book-config.js';

// ─── Edition slug ─────────────────────────────────────────────────────────────

// Builds a human-readable slug that uniquely identifies an edition:
//   <theme>_age<range>_<counts>
// Counts join per-section contributions with "+": e.g. "30maze+20wordsearch".
export function editionSlug(config: BookConfig): string {
  const theme = config.theme;
  const age = `age${config.meta.age_range}`;

  const sections = config.content.filter(
    (item): item is PuzzleSection => item.type === 'puzzle-section',
  );
  const countsPart = sections.length
    ? sections.map(s => `${s.count}${s.engine}`).join('+')
    : 'empty';

  return `${theme}_${age}_${countsPart}`;
}

// ─── Version resolution ───────────────────────────────────────────────────────

export interface ResolveVersionOptions {
  requested?: string;
  force: boolean;
}

const VERSION_PATTERN = /^v\d+$/;

function listVersions(editionDir: string): number[] {
  if (!existsSync(editionDir)) return [];
  return readdirSync(editionDir)
    .filter(name => VERSION_PATTERN.test(name))
    .filter(name => {
      try {
        return statSync(join(editionDir, name)).isDirectory();
      } catch {
        return false;
      }
    })
    .map(name => parseInt(name.slice(1), 10))
    .filter(n => Number.isFinite(n));
}

export function nextVersion(editionDir: string): string {
  const versions = listVersions(editionDir);
  return versions.length === 0 ? 'v1' : `v${Math.max(...versions) + 1}`;
}

// Picks the version folder name to use. Caller handles mkdir.
// - If `requested` is given, validates format and checks collisions.
// - Otherwise auto-increments past the highest existing vN.
export function resolveVersion(editionDir: string, opts: ResolveVersionOptions): string {
  if (opts.requested) {
    if (!VERSION_PATTERN.test(opts.requested)) {
      throw new Error(`Invalid version "${opts.requested}". Expected format: v1, v2, …`);
    }
    const dir = join(editionDir, opts.requested);
    if (existsSync(dir) && !opts.force) {
      throw new Error(
        `Version ${opts.requested} already exists at ${dir}. Use --force to overwrite.`,
      );
    }
    return opts.requested;
  }
  return nextVersion(editionDir);
}

// ─── run.json ─────────────────────────────────────────────────────────────────

function currentGitSha(): string | null {
  try {
    return execSync('git rev-parse HEAD', { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
  } catch {
    return null;
  }
}

export interface RunMetadataInput {
  version: string;
  seed: number;
  config: BookConfig;
}

export function buildRunJson(input: RunMetadataInput): Record<string, unknown> {
  const sections = input.config.content.filter(
    (item): item is PuzzleSection => item.type === 'puzzle-section',
  );
  return {
    version: input.version,
    createdAt: new Date().toISOString(),
    gitSha: currentGitSha(),
    seed: input.seed,
    edition: {
      theme: input.config.theme,
      ageRange: input.config.meta.age_range,
      sections: sections.map(s => ({ engine: s.engine, count: s.count })),
    },
    config: input.config,
  };
}

// ─── latest symlink ───────────────────────────────────────────────────────────

// Repoints `<editionDir>/latest` at the given version (stored as a relative
// symlink so the link stays valid across machines). Best-effort: any failure
// is non-fatal since the symlink is a convenience, not a correctness concern.
export function updateLatestSymlink(editionDir: string, version: string): void {
  const link = join(editionDir, 'latest');
  try {
    if (existsSync(link) || lstatSync(link).isSymbolicLink()) {
      unlinkSync(link);
    }
  } catch {
    /* missing link is fine */
  }
  try {
    symlinkSync(version, link, 'dir');
  } catch {
    /* non-fatal */
  }
}
