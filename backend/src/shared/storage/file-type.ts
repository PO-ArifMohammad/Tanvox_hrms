/** Allowed uploads: the file ending each is stored with, and how its real content is recognised. */
const startsWith = (...bytes: number[]) => (b: Buffer) => b.length > bytes.length && bytes.every((byte, i) => b[i] === byte);
const isWebp = (b: Buffer) => b.length > 12 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP';
/** Text holds no zero bytes; programs and pictures do. */
const isText = (b: Buffer) => b.length > 0 && !b.includes(0);

interface FileKind { extension: string; endings: string[]; matches: (content: Buffer) => boolean }

export const FILE_KINDS: Record<string, FileKind> = {
  'application/pdf': { extension: '.pdf', endings: ['.pdf'], matches: (b) => b.subarray(0, 1024).includes('%PDF-') },
  'image/png': { extension: '.png', endings: ['.png'], matches: startsWith(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a) },
  'image/jpeg': { extension: '.jpg', endings: ['.jpg', '.jpeg', '.jfif'], matches: startsWith(0xff, 0xd8, 0xff) },
  'image/webp': { extension: '.webp', endings: ['.webp'], matches: isWebp },
  'application/msword': { extension: '.doc', endings: ['.doc'], matches: startsWith(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1) },
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': { extension: '.docx', endings: ['.docx'], matches: startsWith(0x50, 0x4b, 0x03, 0x04) },
  'text/csv': { extension: '.csv', endings: ['.csv'], matches: isText },
};

/**
 * The browser only claims what a file is. Returns the kind when the claim, the name's ending and the
 * content all agree, so a program renamed to "certificate.pdf" is refused.
 */
export function recogniseFile(file: { originalname: string; mimetype: string; buffer: Buffer }): FileKind | null {
  const kind = Object.hasOwn(FILE_KINDS, file.mimetype) ? FILE_KINDS[file.mimetype] : undefined;
  if (!kind) return null;
  const name = file.originalname.toLowerCase();
  return kind.endings.some((ending) => name.endsWith(ending)) && kind.matches(file.buffer) ? kind : null;
}
