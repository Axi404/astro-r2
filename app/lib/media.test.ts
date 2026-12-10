import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  canCompressImage,
  formatFileSize,
  getEmbedSnippet,
  isAllowedUploadType,
  isSupportedUploadFile,
  isVideoAsset,
} from './media.ts';

describe('media helpers', () => {
  it('allows supported image and video mime types', () => {
    assert.equal(isAllowedUploadType('image/webp'), true);
    assert.equal(isAllowedUploadType('image/png'), true);
    assert.equal(isAllowedUploadType('video/mp4'), true);
    assert.equal(isAllowedUploadType('video/webm'), true);
    assert.equal(isAllowedUploadType('application/pdf'), false);
  });

  it('detects videos by mime type or extension', () => {
    assert.equal(isVideoAsset({ key: 'clip.mp4', mimeType: 'video/mp4' }), true);
    assert.equal(isVideoAsset({ key: 'demo.webm', mimeType: 'application/octet-stream' }), true);
    assert.equal(isVideoAsset({ key: 'photo.webp', mimeType: 'image/webp' }), false);
  });

  it('skips WebP compression for videos, gifs, and svgs', () => {
    assert.equal(canCompressImage({ type: 'image/png' }), true);
    assert.equal(canCompressImage({ type: 'image/gif' }), false);
    assert.equal(canCompressImage({ type: 'image/svg+xml' }), false);
    assert.equal(canCompressImage({ type: 'video/mp4' }), false);
  });

  it('generates markdown for images and video tags for videos', () => {
    const img = getEmbedSnippet('https://cdn.example.com/a.webp', 'image/webp', 'a.webp');
    assert.equal(img.shortLabel, 'MD');
    assert.equal(img.text, '![Image](https://cdn.example.com/a.webp)');

    const vid = getEmbedSnippet('https://cdn.example.com/b.mp4', 'video/mp4', 'b.mp4');
    assert.equal(vid.shortLabel, '<video>');
    assert.equal(
      vid.text,
      '<video src="https://cdn.example.com/b.mp4" autoplay loop muted playsinline controls preload="metadata" />'
    );
  });

  it('validates upload files by mime type or filename fallback', () => {
    assert.equal(isSupportedUploadFile({ type: '', name: 'clip.mp4' }), true);
    assert.equal(isSupportedUploadFile({ type: 'video/webm', name: 'blob' }), true);
    assert.equal(isSupportedUploadFile({ type: 'text/plain', name: 'notes.txt' }), false);
  });

  it('formats byte sizes compactly', () => {
    assert.equal(formatFileSize(0), '0 B');
    assert.equal(formatFileSize(1536), '1.5 KB');
    assert.equal(formatFileSize(1186638), '1.1 MB');
  });
});
