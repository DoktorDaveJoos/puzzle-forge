import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync, readlinkSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  editionSlug,
  nextVersion,
  resolveVersion,
  buildRunJson,
  updateLatestSymlink,
} from '../src/output-paths.js';
import type { BookConfig } from '../src/schemas/book-config.js';

const baseConfig: BookConfig = {
  meta: {
    title: 'Test',
    subtitle: '',
    author: 'Tester',
    language: 'de',
    isbn: '',
    age_range: '4-6',
  },
  format: {
    trim_size: '8.5x11',
    bleed: true,
    paper_color: 'white',
    ink_type: 'bw',
  },
  theme: 'dinosaurs',
  seed: 42,
  content: [
    { type: 'title-page' },
    { type: 'instructions', text: 'hi' },
    { type: 'puzzle-section', engine: 'maze', count: 50 },
    { type: 'solutions', layout: 'grid' },
  ],
};

describe('editionSlug', () => {
  it('builds slug from theme, age, and single puzzle section', () => {
    expect(editionSlug(baseConfig)).toBe('dinosaurs_age4-6_50maze');
  });

  it('joins multiple puzzle sections with +', () => {
    const multi: BookConfig = {
      ...baseConfig,
      theme: 'space',
      meta: { ...baseConfig.meta, age_range: '6-8' },
      content: [
        { type: 'puzzle-section', engine: 'maze', count: 30 },
        { type: 'puzzle-section', engine: 'wordsearch', count: 20 },
      ],
    };
    expect(editionSlug(multi)).toBe('space_age6-8_30maze+20wordsearch');
  });
});

describe('version resolution', () => {
  let tmp: string;

  beforeEach(() => {
    tmp = mkdtempSync(join(tmpdir(), 'pf-versions-'));
  });

  afterEach(() => {
    rmSync(tmp, { recursive: true, force: true });
  });

  it('returns v1 when edition dir is missing', () => {
    expect(nextVersion(join(tmp, 'missing'))).toBe('v1');
  });

  it('returns v1 when edition dir is empty', () => {
    const dir = join(tmp, 'edition');
    mkdirSync(dir);
    expect(nextVersion(dir)).toBe('v1');
  });

  it('picks one past the max existing vN', () => {
    const dir = join(tmp, 'edition');
    mkdirSync(join(dir, 'v1'), { recursive: true });
    mkdirSync(join(dir, 'v3'), { recursive: true });
    mkdirSync(join(dir, 'v10'), { recursive: true });
    expect(nextVersion(dir)).toBe('v11');
  });

  it('ignores non-version directory names', () => {
    const dir = join(tmp, 'edition');
    mkdirSync(join(dir, 'v2'), { recursive: true });
    mkdirSync(join(dir, 'latest'), { recursive: true });
    mkdirSync(join(dir, 'notes'), { recursive: true });
    writeFileSync(join(dir, 'v99'), 'not a dir');
    expect(nextVersion(dir)).toBe('v3');
  });

  it('resolveVersion honors requested version when free', () => {
    const dir = join(tmp, 'edition');
    mkdirSync(dir);
    expect(resolveVersion(dir, { requested: 'v5', force: false })).toBe('v5');
  });

  it('resolveVersion rejects occupied requested version without force', () => {
    const dir = join(tmp, 'edition');
    mkdirSync(join(dir, 'v2'), { recursive: true });
    expect(() => resolveVersion(dir, { requested: 'v2', force: false })).toThrow(/already exists/);
  });

  it('resolveVersion allows occupied version with force', () => {
    const dir = join(tmp, 'edition');
    mkdirSync(join(dir, 'v2'), { recursive: true });
    expect(resolveVersion(dir, { requested: 'v2', force: true })).toBe('v2');
  });

  it('resolveVersion rejects malformed version strings', () => {
    const dir = join(tmp, 'edition');
    mkdirSync(dir);
    expect(() => resolveVersion(dir, { requested: 'version-2', force: false })).toThrow(/Invalid version/);
  });
});

describe('buildRunJson', () => {
  it('includes version, seed, edition summary, and full config', () => {
    const payload = buildRunJson({ version: 'v4', seed: 123, config: baseConfig });
    expect(payload.version).toBe('v4');
    expect(payload.seed).toBe(123);
    expect(payload.edition).toEqual({
      theme: 'dinosaurs',
      ageRange: '4-6',
      sections: [{ engine: 'maze', count: 50 }],
    });
    expect(payload.config).toEqual(baseConfig);
    expect(typeof payload.createdAt).toBe('string');
    expect('gitSha' in payload).toBe(true);
  });
});

describe('updateLatestSymlink', () => {
  let tmp: string;

  beforeEach(() => {
    tmp = mkdtempSync(join(tmpdir(), 'pf-symlink-'));
  });

  afterEach(() => {
    rmSync(tmp, { recursive: true, force: true });
  });

  it('creates a relative symlink to the given version', () => {
    mkdirSync(join(tmp, 'v1'));
    updateLatestSymlink(tmp, 'v1');
    expect(readlinkSync(join(tmp, 'latest'))).toBe('v1');
  });

  it('repoints an existing symlink at the new version', () => {
    mkdirSync(join(tmp, 'v1'));
    mkdirSync(join(tmp, 'v2'));
    updateLatestSymlink(tmp, 'v1');
    updateLatestSymlink(tmp, 'v2');
    expect(readlinkSync(join(tmp, 'latest'))).toBe('v2');
    expect(existsSync(join(tmp, 'v1'))).toBe(true);
  });
});
