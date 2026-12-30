import { Injectable } from '@nestjs/common';
import { PrismaService, type Tx } from '../database/prisma.service';

/**
 * Atomic, gap-tolerant counters for human-readable codes. Unlike "array length + 1"
 * this never hands out the same number twice, even under concurrent requests.
 */
@Injectable()
export class SequenceService {
  constructor(private readonly prisma: PrismaService) {}

  async next(scope: string, key: string, tx?: Tx | PrismaService['unscoped']): Promise<number> {
    const client = (tx ?? this.prisma.unscoped) as PrismaService['unscoped'];
    const row = await client.codeSequence.upsert({
      where: { scope_key: { scope, key } },
      create: { scope, key, next: 2 },
      update: { next: { increment: 1 } },
    });
    return row.next - 1;
  }

  /** e.g. code(companyId, 'EMP', 4) → "EMP-0151"; code(companyId, 'LV', 4, 2026) → "LV-2026-0313" */
  async code(scope: string, prefix: string, width = 4, year?: number, tx?: Tx): Promise<string> {
    const key = year ? `${prefix}-${year}` : prefix;
    const n = await this.next(scope, key, tx);
    const num = String(n).padStart(width, '0');
    return year ? `${prefix}-${year}-${num}` : `${prefix}-${num}`;
  }
}
