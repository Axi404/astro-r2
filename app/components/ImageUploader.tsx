import {
  type ChangeEvent,
  type DragEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';

import {
  canCompressImage,
  formatFileSize,
  getEmbedSnippet,
  isSupportedUploadFile,
  isVideoAsset,
  UPLOAD_ACCEPT_ATTRIBUTE,
} from '~/lib/media';
import { useToast } from '../hooks/useToast';
import {
  CloseIcon,
  CodeIcon,
  CopyIcon,
  ExternalLinkIcon,
  UploadIcon,
  VideoIcon,
} from './Icons';
import { ToastManager } from './Toast';

interface UploadedMedia {
  key: string;
  url: string;
  size: number;
  mimeType: string;
  uploadedAt: string;
}

interface UploadResponse {
  success: boolean;
  data?: UploadedMedia;
  error?: string;
  details?: string;
}

interface PreviewMedia {
  id: string;
  file: File;
  preview: string;
  originalSize: number;
  isVideo: boolean;
  compressedSize?: number;
  compressedPreview?: string;
  compressedFile?: File;
  isProcessing: boolean;
}

const PREVIEW_CONCURRENCY = 2;
const UPLOAD_CONCURRENCY = 3;

function revokePreviewUrls(media: PreviewMedia): void {
  URL.revokeObjectURL(media.preview);
  if (media.compressedPreview) {
    URL.revokeObjectURL(media.compressedPreview);
  }
}

async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  mapper: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let currentIndex = 0;

  const worker = async () => {
    while (true) {
      const index = currentIndex;
      currentIndex += 1;

      if (index >= items.length) {
        return;
      }

      results[index] = await mapper(items[index], index);
    }
  };

  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, () => worker())
  );

  return results;
}

export default function ImageUploader() {
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadedItems, setUploadedItems] = useState<UploadedMedia[]>([]);
  const [previewItems, setPreviewItems] = useState<PreviewMedia[]>([]);
  const [quality, setQuality] = useState(80);
  const [useHashName, setUseHashName] = useState(false);
  const [enableWebpCompression, setEnableWebpCompression] = useState(true);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewItemsRef = useRef<PreviewMedia[]>([]);
  const compressionRunIdRef = useRef(0);
  const { toasts, removeToast, showSuccess, showError, showInfo } = useToast();

  useEffect(() => {
    previewItemsRef.current = previewItems;
  }, [previewItems]);

  const createCompressedPreview = async (
    file: File,
    nextQuality: number
  ): Promise<{ blob: Blob; url: string }> => {
    return new Promise((resolve, reject) => {
      const canvas = document.createElement('canvas');
      const context = canvas.getContext('2d');
      const image = new Image();
      const sourceUrl = URL.createObjectURL(file);

      image.onload = () => {
        canvas.width = image.width;
        canvas.height = image.height;
        context?.drawImage(image, 0, 0);
        URL.revokeObjectURL(sourceUrl);

        canvas.toBlob(
          (blob) => {
            if (!blob) {
              reject(new Error('Failed to create compressed preview'));
              return;
            }

            resolve({
              blob,
              url: URL.createObjectURL(blob),
            });
          },
          'image/webp',
          nextQuality / 100
        );
      };

      image.onerror = () => {
        URL.revokeObjectURL(sourceUrl);
        reject(new Error('Failed to load image'));
      };

      image.src = sourceUrl;
    });
  };

  const redirectToLogin = () => {
    window.location.assign(`/login?next=${encodeURIComponent('/')}`);
  };

  const syncCompressionState = useCallback(
    async (
      items: PreviewMedia[],
      nextQuality: number,
      compressionEnabled: boolean
    ) => {
      const runId = compressionRunIdRef.current + 1;
      compressionRunIdRef.current = runId;

      if (!compressionEnabled) {
        setPreviewItems((prev) =>
          prev.map((item) => {
            if (item.compressedPreview) {
              URL.revokeObjectURL(item.compressedPreview);
            }

            return {
              ...item,
              compressedPreview: undefined,
              compressedSize: undefined,
              compressedFile: undefined,
              isProcessing: false,
            };
          })
        );
        return;
      }

      const compressibleIds = new Set(
        items.filter((item) => canCompressImage(item.file)).map((item) => item.id)
      );

      setPreviewItems((prev) =>
        prev.map((item) => {
          if (!compressibleIds.has(item.id)) {
            if (item.compressedPreview) {
              URL.revokeObjectURL(item.compressedPreview);
            }

            return {
              ...item,
              compressedPreview: undefined,
              compressedSize: undefined,
              compressedFile: undefined,
              isProcessing: false,
            };
          }

          return {
            ...item,
            isProcessing: true,
          };
        })
      );

      await mapWithConcurrency(
        items.filter((item) => compressibleIds.has(item.id)),
        PREVIEW_CONCURRENCY,
        async (item) => {
          try {
            const compressed = await createCompressedPreview(item.file, nextQuality);
            if (compressionRunIdRef.current !== runId) {
              URL.revokeObjectURL(compressed.url);
              return;
            }

            setPreviewItems((prev) =>
              prev.map((entry) => {
                if (entry.id !== item.id) {
                  return entry;
                }

                if (entry.compressedPreview && entry.compressedPreview !== compressed.url) {
                  URL.revokeObjectURL(entry.compressedPreview);
                }

                return {
                  ...entry,
                  compressedSize: compressed.blob.size,
                  compressedPreview: compressed.url,
                  compressedFile: new File(
                    [compressed.blob],
                    entry.file.name.replace(/\.[^/.]+$/, '') + '.webp',
                    { type: 'image/webp' }
                  ),
                  isProcessing: false,
                };
              })
            );
          } catch (error) {
            console.error('Failed to create compressed preview:', error);
            if (compressionRunIdRef.current !== runId) {
              return;
            }

            setPreviewItems((prev) =>
              prev.map((entry) =>
                entry.id === item.id
                  ? {
                      ...entry,
                      isProcessing: false,
                    }
                  : entry
              )
            );
          }
        }
      );
    },
    []
  );

  useEffect(() => {
    if (previewItems.length === 0) {
      return;
    }

    const timer = window.setTimeout(() => {
      void syncCompressionState(previewItemsRef.current, quality, enableWebpCompression);
    }, 180);

    return () => window.clearTimeout(timer);
  }, [enableWebpCompression, quality, syncCompressionState]);

  useEffect(() => {
    return () => {
      compressionRunIdRef.current += 1;
      previewItemsRef.current.forEach(revokePreviewUrls);
    };
  }, []);

  const appendPreviews = (items: PreviewMedia[]) => {
    const nextItems = [...previewItemsRef.current, ...items];
    previewItemsRef.current = nextItems;
    setPreviewItems(nextItems);
    return nextItems;
  };

  const handleDragEnter = useCallback((event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(false);
  }, []);

  const handleDragOver = useCallback((event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
  }, []);

  const handleFiles = async (files: FileList | File[]) => {
    const supportedFiles = Array.from(files).filter((file) => isSupportedUploadFile(file));

    if (supportedFiles.length === 0) {
      showError('仅支持图片或 MP4 / WebM 视频');
      return;
    }

    const nextPreviewItems = supportedFiles.map<PreviewMedia>((file, index) => {
      const isVideo = isVideoAsset({ key: file.name, mimeType: file.type });
      return {
        id: `${file.name}-${file.lastModified}-${file.size}-${index}-${crypto.randomUUID()}`,
        file,
        preview: URL.createObjectURL(file),
        originalSize: file.size,
        isVideo,
        isProcessing: enableWebpCompression && canCompressImage(file),
      };
    });

    const mergedPreviewItems = appendPreviews(nextPreviewItems);
    await syncCompressionState(mergedPreviewItems, quality, enableWebpCompression);

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const uploadFile = async (file: File): Promise<UploadResponse> => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('useHashName', useHashName.toString());

    const response = await fetch('/api/upload', {
      method: 'POST',
      body: formData,
    });

    if (response.status === 401) {
      redirectToLogin();
      throw new Error('登录已过期');
    }

    const result = (await response.json().catch(() => ({}))) as UploadResponse;
    if (!response.ok) {
      throw new Error(result.error || result.details || '上传失败');
    }

    return result;
  };

  const uploadPreviewItems = async () => {
    if (previewItems.length === 0) {
      showInfo('暂无待上传文件');
      return;
    }

    setIsUploading(true);

    try {
      const snapshots = [...previewItemsRef.current];
      const results = await mapWithConcurrency(
        snapshots,
        UPLOAD_CONCURRENCY,
        async (item) => {
          const fileToUpload =
            enableWebpCompression && canCompressImage(item.file) && item.compressedFile
              ? item.compressedFile
              : item.file;

          try {
            const result = await uploadFile(fileToUpload);
            return {
              id: item.id,
              fileName: fileToUpload.name,
              result,
            };
          } catch (error) {
            return {
              id: item.id,
              fileName: item.file.name,
              error: error instanceof Error ? error.message : '上传失败',
            };
          }
        }
      );

      const successfulIds = new Set<string>();
      const nextUploaded: UploadedMedia[] = [];
      const failedFiles: string[] = [];

      results.forEach((item) => {
        if (item.result?.success && item.result.data) {
          successfulIds.add(item.id);
          nextUploaded.push(item.result.data);
          return;
        }

        failedFiles.push(`${item.fileName}: ${item.error || item.result?.error || '上传失败'}`);
      });

      if (nextUploaded.length > 0) {
        setUploadedItems((prev) => [...nextUploaded.reverse(), ...prev].slice(0, 12));
        showSuccess(
          nextUploaded.length === 1 ? '已上传' : `已上传 ${nextUploaded.length} 个文件`
        );
      }

      if (failedFiles.length > 0) {
        showError(
          failedFiles.length === 1
            ? failedFiles[0]
            : `${failedFiles.length} 个文件上传失败`
        );
      }

      if (successfulIds.size > 0) {
        setPreviewItems((prev) => {
          const remaining = prev.filter((item) => !successfulIds.has(item.id));
          prev
            .filter((item) => successfulIds.has(item.id))
            .forEach(revokePreviewUrls);
          return remaining;
        });
      }
    } finally {
      setIsUploading(false);
    }
  };

  const removePreviewItem = async (id: string) => {
    const currentItems = previewItemsRef.current;
    const itemToRemove = currentItems.find((item) => item.id === id);
    if (!itemToRemove) {
      return;
    }

    revokePreviewUrls(itemToRemove);
    const remainingItems = currentItems.filter((item) => item.id !== id);
    compressionRunIdRef.current += 1;
    setPreviewItems(remainingItems);

    if (remainingItems.length > 0) {
      await syncCompressionState(remainingItems, quality, enableWebpCompression);
    }
  };

  const clearPreviews = () => {
    compressionRunIdRef.current += 1;
    setPreviewItems((prev) => {
      prev.forEach(revokePreviewUrls);
      return [];
    });
  };

  const handleDrop = useCallback(
    async (event: DragEvent<HTMLDivElement>) => {
      event.preventDefault();
      event.stopPropagation();
      setIsDragging(false);

      await handleFiles(event.dataTransfer.files);
    },
    [enableWebpCompression, quality]
  );

  const handleFileInput = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files) {
      return;
    }

    await handleFiles(files);
  };

  const handlePaste = useCallback(
    async (event: ClipboardEvent) => {
      const items = event.clipboardData?.items;
      if (!items) {
        return;
      }

      const files: File[] = [];
      for (let index = 0; index < items.length; index += 1) {
        const item = items[index];
        if (!item.type.startsWith('image/') && !item.type.startsWith('video/')) {
          continue;
        }

        const file = item.getAsFile();
        if (file && isSupportedUploadFile(file)) {
          files.push(file);
        }
      }

      if (files.length > 0) {
        await handleFiles(files);
      }
    },
    [enableWebpCompression, quality]
  );

  useEffect(() => {
    document.addEventListener('paste', handlePaste);
    return () => {
      document.removeEventListener('paste', handlePaste);
    };
  }, [handlePaste]);

  const copyToClipboard = async (text: string, label: '链接' | 'Markdown' | 'HTML' = '链接') => {
    try {
      await navigator.clipboard.writeText(text);
      showSuccess(`已复制 ${label}`, 1800);
    } catch (error) {
      console.error('复制失败:', error);
      showError('复制失败');
    }
  };

  const totalOriginalSize = previewItems.reduce((total, item) => total + item.originalSize, 0);
  const totalUploadSize = previewItems.reduce((total, item) => {
    if (enableWebpCompression && canCompressImage(item.file) && item.compressedSize) {
      return total + item.compressedSize;
    }

    return total + item.originalSize;
  }, 0);
  const canUpload =
    previewItems.length > 0 &&
    !isUploading &&
    previewItems.every((item) => !item.isProcessing);

  return (
    <div className="grid gap-6 pt-2 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
      <div className="min-w-0 space-y-5">
        <section className="card overflow-hidden">
          <div className="p-5 sm:p-6">
            <div
              className={`rounded-xl border border-dashed px-6 py-11 text-center transition-colors ${
                isDragging
                  ? 'border-[hsl(var(--fg))] bg-[hsl(var(--secondary))]'
                  : 'border-[hsl(var(--border-strong))] bg-[hsl(var(--bg))] hover:border-[hsl(var(--fg)/0.45)]'
              }`}
              onDragEnter={handleDragEnter}
              onDragLeave={handleDragLeave}
              onDragOver={handleDragOver}
              onDrop={handleDrop}
            >
              <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full border border-[hsl(var(--border))] bg-[hsl(var(--card))] text-[hsl(var(--fg))]">
                <UploadIcon className="h-[18px] w-[18px]" />
              </div>

              <p className="mt-4 text-[15px] font-medium text-[hsl(var(--fg))]">
                {isDragging ? '松开添加到队列' : '拖拽、粘贴或选择文件'}
              </p>
              <p className="mt-1 font-mono text-[12px] text-[hsl(var(--faint))]">
                JPG · PNG · WebP · GIF · SVG · MP4 · WebM
              </p>

              <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className={previewItems.length === 0 ? 'btn btn-primary' : 'btn'}
                  disabled={isUploading}
                >
                  选择文件
                </button>
                {previewItems.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => void uploadPreviewItems()}
                    disabled={!canUpload}
                    className="btn btn-primary"
                  >
                    {isUploading ? '上传中...' : `上传 (${previewItems.length})`}
                  </button>
                ) : null}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-[hsl(var(--border))] bg-[hsl(var(--muted)/0.55)] px-5 py-3.5 sm:px-6">
            <label className="inline-flex cursor-pointer select-none items-center gap-2 text-[13.5px] text-[hsl(var(--fg))]">
              <input
                type="checkbox"
                checked={useHashName}
                onChange={(event) => setUseHashName(event.target.checked)}
                className="check-mono"
              />
              <span>随机文件名</span>
            </label>

            <label className="inline-flex cursor-pointer select-none items-center gap-2 text-[13.5px] text-[hsl(var(--fg))]">
              <input
                type="checkbox"
                checked={enableWebpCompression}
                onChange={(event) => setEnableWebpCompression(event.target.checked)}
                className="check-mono"
              />
              <span>WebP 压缩</span>
            </label>

            {enableWebpCompression ? (
              <div className="flex flex-1 items-center gap-3 sm:min-w-[180px] sm:max-w-[240px]">
                <span className="shrink-0 text-[12.5px] text-[hsl(var(--muted-fg))]">质量</span>
                <input
                  type="range"
                  min="10"
                  max="100"
                  value={quality}
                  onChange={(event) => setQuality(Number.parseInt(event.target.value, 10))}
                  className="range-mono w-full"
                  aria-label="WebP 压缩质量"
                />
                <span className="w-9 shrink-0 text-right font-mono text-[12.5px] text-[hsl(var(--fg))]">
                  {quality}%
                </span>
              </div>
            ) : null}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept={UPLOAD_ACCEPT_ATTRIBUTE}
            onChange={handleFileInput}
            className="hidden"
          />
        </section>

        {previewItems.length > 0 ? (
          <section className="card overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b border-[hsl(var(--border))] px-5 py-3">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <h2 className="text-[14px] font-bold text-[hsl(var(--fg))]">
                  待上传
                  <span className="ml-1.5 font-mono text-[12.5px] font-normal text-[hsl(var(--muted-fg))]">
                    {previewItems.length}
                  </span>
                </h2>
                <span className="font-mono text-[12px] text-[hsl(var(--faint))]">
                  {formatFileSize(totalOriginalSize)}
                  {totalUploadSize !== totalOriginalSize
                    ? ` → ${formatFileSize(totalUploadSize)}`
                    : ''}
                </span>
              </div>
              <button
                type="button"
                onClick={clearPreviews}
                disabled={isUploading}
                className="btn btn-sm btn-ghost"
              >
                清空
              </button>
            </div>

            <div className="divide-y divide-[hsl(var(--border))]">
              {previewItems.map((item) => {
                const useCompressedPreview =
                  enableWebpCompression && Boolean(item.compressedPreview);
                const uploadSize = useCompressedPreview
                  ? item.compressedSize || item.originalSize
                  : item.originalSize;
                const deltaPercent = item.compressedSize
                  ? Math.round(
                      ((item.originalSize - item.compressedSize) / item.originalSize) * 100
                    )
                  : null;

                return (
                  <article
                    key={item.id}
                    className="flex items-center gap-3.5 px-5 py-3"
                  >
                    <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-[hsl(var(--border))] bg-[hsl(var(--secondary))]">
                      {item.isVideo ? (
                        <>
                          <video
                            src={item.preview}
                            muted
                            playsInline
                            preload="metadata"
                            className="h-full w-full object-cover"
                          />
                          <span className="absolute bottom-0.5 right-0.5 flex h-4 w-4 items-center justify-center rounded bg-[hsl(var(--fg)/0.8)] text-[hsl(var(--bg))]">
                            <VideoIcon className="h-2.5 w-2.5" />
                          </span>
                        </>
                      ) : (
                        <img
                          src={useCompressedPreview ? item.compressedPreview : item.preview}
                          alt={item.file.name}
                          className="h-full w-full object-cover"
                        />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <p
                        className="truncate font-mono text-[13px] font-medium text-[hsl(var(--fg))]"
                        title={item.file.name}
                      >
                        {item.file.name}
                      </p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[12px] text-[hsl(var(--muted-fg))]">
                        <span className="font-mono">{formatFileSize(item.originalSize)}</span>
                        {item.compressedSize ? (
                          <>
                            <span>→</span>
                            <span className="font-mono">{formatFileSize(uploadSize)}</span>
                            {deltaPercent !== null ? (
                              <span className="font-mono text-[hsl(var(--faint))]">
                                {deltaPercent >= 0
                                  ? `-${deltaPercent}%`
                                  : `+${Math.abs(deltaPercent)}%`}
                              </span>
                            ) : null}
                          </>
                        ) : item.isProcessing ? (
                          <span>压缩中...</span>
                        ) : item.isVideo ? (
                          <span>原样上传</span>
                        ) : null}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => void removePreviewItem(item.id)}
                      className="btn btn-icon-sm btn-ghost"
                      title="移除"
                      aria-label={`移除 ${item.file.name}`}
                    >
                      <CloseIcon className="h-3.5 w-3.5" />
                    </button>
                  </article>
                );
              })}
            </div>
          </section>
        ) : null}
      </div>

      <aside className="card overflow-hidden lg:sticky lg:top-[84px] lg:max-h-[calc(100vh-108px)] lg:overflow-y-auto">
        <div className="flex items-center justify-between border-b border-[hsl(var(--border))] px-4 py-3">
          <h2 className="text-[14px] font-bold text-[hsl(var(--fg))]">最近上传</h2>
          <span className="font-mono text-[12px] text-[hsl(var(--faint))]">
            {uploadedItems.length}
          </span>
        </div>

        {uploadedItems.length === 0 ? (
          <div className="px-4 py-10 text-center text-[13px] text-[hsl(var(--faint))]">
            暂无记录
          </div>
        ) : (
          <div className="divide-y divide-[hsl(var(--border))]">
            {uploadedItems.map((item, index) => {
              const isVideo = isVideoAsset(item);
              const embed = getEmbedSnippet(item.url, item.mimeType, item.key);
              const fileName = item.key.split('/').pop() || item.key;

              return (
                <article key={`${item.key}-${index}`} className="p-3.5">
                  <div className="flex items-center gap-3">
                    <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-[hsl(var(--border))] bg-[hsl(var(--secondary))]">
                      {isVideo ? (
                        <video
                          src={item.url}
                          muted
                          playsInline
                          preload="metadata"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <img
                          src={item.url}
                          alt={fileName}
                          className="h-full w-full object-cover"
                        />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p
                        className="truncate font-mono text-[12.5px] font-medium text-[hsl(var(--fg))]"
                        title={fileName}
                      >
                        {fileName}
                      </p>
                      <p className="mt-0.5 font-mono text-[11.5px] text-[hsl(var(--faint))]">
                        {formatFileSize(item.size)}
                      </p>
                    </div>
                  </div>

                  <div className="mt-2.5 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void copyToClipboard(item.url, '链接')}
                      className="btn btn-sm flex-1"
                    >
                      <CopyIcon className="h-3.5 w-3.5" />
                      <span>链接</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void copyToClipboard(embed.text, embed.label)}
                      className="btn btn-sm flex-1"
                    >
                      <CodeIcon className="h-3.5 w-3.5" />
                      <span>{embed.shortLabel}</span>
                    </button>
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noreferrer"
                      className="btn btn-icon-sm btn-ghost"
                      title="打开原文件"
                      aria-label="打开原文件"
                    >
                      <ExternalLinkIcon className="h-3.5 w-3.5" />
                    </a>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </aside>

      <ToastManager toasts={toasts} removeToast={removeToast} />
    </div>
  );
}
