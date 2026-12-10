import { randomUUID } from 'node:crypto';
import type { DeleteImagesResult, ImageInfo, ListImagesResult, UploadOptions } from './r2.server';

export function isDemoMode(): boolean {
  return process.env.DEMO_MODE === '1';
}

function makePlaceholderSvg(label: string, tone: string, fg: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="500" viewBox="0 0 800 500"><rect width="800" height="500" fill="${tone}"/><rect x="36" y="36" width="728" height="428" rx="16" fill="none" stroke="${fg}" stroke-opacity="0.14" stroke-width="2"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="${fg}" fill-opacity="0.45" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="22">${label}</text></svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
}

const PALETTES: ReadonlyArray<[string, string]> = [
  ['#f4f4f5', '#18181b'],
  ['#eceef2', '#18181b'],
  ['#e4e4e7', '#18181b'],
  ['#f1f5f9', '#0f172a'],
];

const DEMO_SEED: ImageInfo[] = Array.from({ length: 28 }, (_, idx) => {
  const [tone, fg] = PALETTES[idx % PALETTES.length];
  const num = String(idx + 1).padStart(2, '0');
  const key = `sample-${num}.webp`;
  return {
    key,
    url: makePlaceholderSvg(key, tone, fg),
    size: 84_000 + idx * 14_320,
    mimeType: 'image/webp',
    uploadedAt: new Date(Date.UTC(2026, 11, 10 - Math.floor(idx / 2), 12 - (idx % 6), 15, 0)),
  };
});

let demoStore: ImageInfo[] = DEMO_SEED.map((item) => ({ ...item }));

export function listDemoImages(
  prefix = '',
  maxKeys = 60,
  cursor?: string | null
): ListImagesResult {
  const filtered = prefix
    ? demoStore.filter((item) => item.key.startsWith(prefix))
    : demoStore;
  const offset = cursor ? Number.parseInt(cursor, 10) || 0 : 0;
  const slice = filtered.slice(offset, offset + maxKeys);
  const nextOffset = offset + slice.length;
  const hasMore = nextOffset < filtered.length;

  return {
    images: slice,
    nextCursor: hasMore ? String(nextOffset) : null,
    hasMore,
  };
}

export async function uploadDemoMedia(
  file: File,
  options: UploadOptions = {}
): Promise<ImageInfo> {
  const ext = file.name.includes('.') ? file.name.split('.').pop() || 'bin' : 'bin';
  const key = options.useHashName
    ? `${randomUUID().replace(/-/g, '')}.${ext}`
    : `${Date.now()}_${file.name.replace(/[^a-zA-Z0-9.-]/g, '_')}`;
  const buffer = Buffer.from(await file.arrayBuffer());
  const mimeType = file.type || 'application/octet-stream';
  const dataUrl = `data:${mimeType};base64,${buffer.toString('base64')}`;

  const item: ImageInfo = {
    key,
    url: dataUrl,
    size: buffer.length,
    mimeType,
    uploadedAt: new Date(),
  };

  demoStore = [item, ...demoStore];
  return item;
}

export function deleteDemoImages(keys: string[]): DeleteImagesResult {
  const keySet = new Set(keys);
  const deleted: string[] = [];

  demoStore = demoStore.filter((item) => {
    if (keySet.has(item.key)) {
      deleted.push(item.key);
      return false;
    }
    return true;
  });

  return { deleted, failed: [] };
}
