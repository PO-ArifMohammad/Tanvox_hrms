/**
 * "Ishita Bose" must find firstName Ishita + lastName Bose, so every word has to match
 * at least one of the fields. Returns Prisma AND conditions (empty when there is no search).
 */
export function matchAllWords<W>(search: string | undefined, fields: (contains: { contains: string; mode: 'insensitive' }) => W[]): Array<{ OR: W[] }> {
  const words = (search ?? '').trim().split(/\s+/).filter(Boolean).slice(0, 6);
  return words.map((w) => ({ OR: fields({ contains: w, mode: 'insensitive' }) }));
}
