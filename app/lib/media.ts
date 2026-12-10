export const ALLOWED_IMAGE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  'image/svg+xml',
] as const;

export const ALLOWED_VIDEO_TYPES = ['video/mp4', 'video/webm'] as const;

export const ALLOWED_UPLOAD_TYPES = [
  ...ALLOWED_IMAGE_TYPES,
  ...ALLOWED_VIDEO_TYPES,
] as const;

export const UPLOAD_ACCEPT_ATTRIBUTE = ALLOWED_UPLOAD_TYPES.join(',');

export function isVideoMimeType(mimeType: string): boolean {
  return mimeType.toLowerCase().startsWith('video/');
}

export function isVideoKey(key: string): boolean {
  return /\.(mp4|webm)$/i.test(key);
}

export function isVideoAsset(asset: { key: string; mimeType?: string }): boolean {
  return (asset.mimeType ? isVideoMimeType(asset.mimeType) : false) || isVideoKey(asset.key);
}

export function isAllowedUploadType(mimeType: string): boolean {
  return (ALLOWED_UPLOAD_TYPES as readonly string[]).includes(mimeType.toLowerCase());
}

export function isSupportedUploadFile(file: Pick<File, 'type' | 'name'>): boolean {
  if (file.type && isAllowedUploadType(file.type)) {
    return true;
  }

  return /\.(jpe?g|png|gif|webp|svg|mp4|webm)$/i.test(file.name);
}

export function canCompressImage(file: Pick<File, 'type'>): boolean {
  return (
    file.type.startsWith('image/') &&
    file.type !== 'image/svg+xml' &&
    file.type !== 'image/gif'
  );
}

export function getEmbedSnippet(url: string, mimeType: string, key = ''): {
  label: 'Markdown' | 'HTML';
  shortLabel: 'MD' | '<video>';
  text: string;
} {
  if (isVideoAsset({ key, mimeType })) {
    return {
      label: 'HTML',
      shortLabel: '<video>',
      text: `<video src="${url}" autoplay loop muted playsinline controls preload="metadata" />`,
    };
  }

  return {
    label: 'Markdown',
    shortLabel: 'MD',
    text: `![Image](${url})`,
  };
}

export function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(k)), sizes.length - 1);
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(i === 0 ? 0 : 1))} ${sizes[i]}`;
}
