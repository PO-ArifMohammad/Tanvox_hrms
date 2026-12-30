/**
 * Enforces the modular-monolith boundaries:
 *  1. A module may import another module only through that module's public index.ts.
 *  2. The shared kernel must not depend on any feature module.
 *  3. Domain code is framework-free: no NestJS imports and no database access in domain/.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';

const SRC = resolve(__dirname, '..', 'src');
const MODULES = join(SRC, 'modules');

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return name === 'generated' || name === '__tests__' ? [] : files(p);
    return p.endsWith('.ts') && !p.endsWith('.spec.ts') ? [p] : [];
  });
}

function imports(file: string): string[] {
  const src = readFileSync(file, 'utf8');
  return [...src.matchAll(/(?:import|export)\s[^'"]*?from\s+['"]([^'"]+)['"]/g)].map((m) => m[1]).filter((s) => s.startsWith('.'));
}

const moduleOf = (abs: string) => {
  const rel = relative(MODULES, abs);
  return rel.startsWith('..') ? null : rel.split(sep)[0];
};

describe('architecture', () => {
  it('modules only import other modules through their index.ts', () => {
    const violations: string[] = [];
    for (const file of files(MODULES)) {
      const own = moduleOf(file);
      for (const spec of imports(file)) {
        const target = resolve(dirname(file), spec);
        const other = moduleOf(target);
        if (!other || other === own) continue;
        if (target !== join(MODULES, other) && target !== join(MODULES, other, 'index')) {
          violations.push(`${relative(SRC, file)} → ${spec}`);
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it('shared kernel does not depend on feature modules', () => {
    const violations = files(join(SRC, 'shared')).flatMap((file) =>
      imports(file).filter((spec) => moduleOf(resolve(dirname(file), spec))).map((spec) => `${relative(SRC, file)} → ${spec}`),
    );
    expect(violations).toEqual([]);
  });

  it('domain layers do not touch the database or the DI container', () => {
    const violations = files(MODULES)
      .filter((f) => f.split(sep).includes('domain'))
      .filter((f) => /PrismaService|@Injectable|from '@nestjs\/(core|event-emitter)'/.test(readFileSync(f, 'utf8')))
      .map((f) => relative(SRC, f));
    expect(violations).toEqual([]);
  });

  it('every module exposes a public index.ts', () => {
    const missing = readdirSync(MODULES).filter((m) => statSync(join(MODULES, m)).isDirectory()).filter((m) => {
      try { return !statSync(join(MODULES, m, 'index.ts')).isFile(); } catch { return true; }
    });
    expect(missing).toEqual([]);
  });
});
