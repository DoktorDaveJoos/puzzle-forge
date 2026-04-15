import type { ZodType } from 'zod';

// Parses and validates the free-form `options` bag that engines accept from
// book configs. Throws a clear error prefixed with the engine name so a bad
// YAML field surfaces at build time instead of deep inside a generator.
export function parseEngineOptions<T>(
  engine: string,
  schema: ZodType<T>,
  options: Record<string, unknown> | undefined,
): T {
  const result = schema.safeParse(options ?? {});
  if (!result.success) {
    const issues = result.error.issues
      .map(i => `${i.path.join('.') || '<root>'}: ${i.message}`)
      .join('; ');
    throw new Error(`Invalid options for engine "${engine}": ${issues}`);
  }
  return result.data;
}
