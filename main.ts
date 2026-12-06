// World News Summary for Sunday, 6 December 2026
// Copies pre-rendered ./entry.png to the Makefun output directory.

import { copyFileSync, existsSync, mkdirSync, openSync, readSync, closeSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function resolveEntryPath(): string {
  const localPath = join(dirname(fileURLToPath(import.meta.url)), 'entry.png');
  if (existsSync(localPath)) {
    return localPath;
  }

  const botDir = process.env.MAKEFUN_BOT_DIR || '/bot';
  const fallbackPath = join(botDir, 'entry.png');
  if (existsSync(fallbackPath)) {
    return fallbackPath;
  }

  throw new Error(`entry.png not found at ${localPath} or ${fallbackPath}`);
}

function verifyPngHeader(filePath: string): void {
  const header = Buffer.alloc(PNG_SIGNATURE.length);
  const fd = openSync(filePath, 'r');
  try {
    const bytesRead = readSync(fd, header, 0, PNG_SIGNATURE.length, 0);
    if (bytesRead < PNG_SIGNATURE.length || !header.equals(PNG_SIGNATURE)) {
      throw new Error(`Invalid PNG header in ${filePath}`);
    }
  } finally {
    closeSync(fd);
  }
}

function main(): void {
  const srcPath = resolveEntryPath();
  verifyPngHeader(srcPath);

  const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
  mkdirSync(outputDir, { recursive: true });

  const outPath = join(outputDir, 'entry.png');
  copyFileSync(srcPath, outPath);
  verifyPngHeader(outPath);
}

main();
