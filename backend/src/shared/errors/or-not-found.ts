import { NotFoundException } from '@nestjs/common';

/** Returns the record, or answers 404 with "<what> not found". */
export function orNotFound<T>(record: T | null | undefined, what: string): T {
  if (record === null || record === undefined) throw new NotFoundException(`${what} not found`);
  return record;
}
