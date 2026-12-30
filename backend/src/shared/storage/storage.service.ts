import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { createReadStream, promises as fs } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import type { Readable } from 'node:stream';
import { recogniseFile } from './file-type';

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

/**
 * File storage behind a tiny interface (put / stream / remove). This is the local-disk
 * driver; an S3 driver only needs to implement the same three methods.
 */
@Injectable()
export class StorageService {
  private readonly root = resolve(process.env.STORAGE_DIR ?? './storage');

  async put(prefix: string, file: { originalname: string; mimetype: string; size: number; buffer: Buffer }): Promise<string> {
    const kind = recogniseFile(file);
    if (!kind) throw new BadRequestException('Upload a real PDF, Word, CSV, PNG, JPG or WEBP file');
    if (file.size > MAX_UPLOAD_BYTES) throw new BadRequestException('File is larger than 10 MB');
    const key = `${prefix}/${randomUUID()}${kind.extension}`;
    const path = this.pathFor(key);
    await fs.mkdir(resolve(path, '..'), { recursive: true });
    await fs.writeFile(path, file.buffer);
    return key;
  }

  async stream(key: string): Promise<Readable> {
    const path = this.pathFor(key);
    try {
      await fs.access(path);
    } catch {
      throw new NotFoundException('File not found');
    }
    return createReadStream(path);
  }

  async remove(key: string): Promise<void> {
    await fs.rm(this.pathFor(key), { force: true });
  }

  /** Resolves a key inside the storage root, rejecting path traversal. */
  private pathFor(key: string): string {
    const path = resolve(join(this.root, key));
    if (!path.startsWith(this.root + sep)) throw new BadRequestException('Invalid file key');
    return path;
  }
}
