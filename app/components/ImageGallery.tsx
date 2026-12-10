import { useEffect, useMemo, useState } from 'react';

import { formatFileSize, getEmbedSnippet, isVideoAsset } from '~/lib/media';
import { useToast } from '../hooks/useToast';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  CodeIcon,
  CopyIcon,
  ExternalLinkIcon,
  GridIcon,
  ListIcon,
  RefreshIcon,
  SearchIcon,
  TrashIcon,
  VideoIcon,
} from './Icons';
import SlidingSegmented from './SlidingSegmented';
import { ToastManager } from './Toast';

interface MediaInfo {
  key: string;
  url: string;
  size: number;
  mimeType: string;
  uploadedAt: string;
}

interface DeleteFailure {
  key: string;
  error: string;
}

interface ImagesResponse {
  success: boolean;
  data?: MediaInfo[];
  error?: string;
  details?: string;
  pagination?: {
    nextCursor: string | null;
    hasMore: boolean;
  };
}

interface DeleteImagesResponse {
  success: boolean;
  deleted?: string[];
  failed?: DeleteFailure[];
  error?: string;
  details?: string;
}

type SortOrder = 'time-desc' | 'time-asc';
type BrowseMode = 'page' | 'all';
type ViewMode = 'grid' | 'list';
type PageSize = 12 | 24 | 48 | 96;
type GridCols = 2 | 3 | 4 | 5;

const PAGE_SIZE_OPTIONS: ReadonlyArray<{ value: PageSize; label: string }> = [
  { value: 12, label: '12' },
  { value: 24, label: '24' },
  { value: 48, label: '48' },
  { value: 96, label: '96' },
];

const GRID_COL_OPTIONS: ReadonlyArray<{ value: GridCols; label: string }> = [
  { value: 2, label: '2' },
  { value: 3, label: '3' },
  { value: 4, label: '4' },
  { value: 5, label: '5' },
];

const GRID_COL_CLASSES: Record<GridCols, string> = {
  2: 'grid-cols-1 sm:grid-cols-2',
  3: 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3',
  4: 'grid-cols-1 sm:grid-cols-2 md:grid-cols-4',
  5: 'grid-cols-2 sm:grid-cols-3 md:grid-cols-5',
};

const ALL_MODE_BATCH_SIZE = 100;

function getLoginPath(): string {
  return `/login?next=${encodeURIComponent('/gallery')}`;
}

function getDisplayName(key: string): string {
  return key.split('/').pop() || key;
}

function getFormatLabel(item: MediaInfo): string {
  const match = getDisplayName(item.key).match(/\.([^.]+)$/);
  if (match) return match[1].toUpperCase();
  return item.mimeType.split('/').pop()?.toUpperCase() || 'FILE';
}

function formatShortDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export default function ImageGallery() {
  const [items, setItems] = useState<MediaInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingAll, setLoadingAll] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [browseMode, setBrowseMode] = useState<BrowseMode>('page');
  const [pageSize, setPageSize] = useState<PageSize>(24);
  const [gridCols, setGridCols] = useState<GridCols>(3);
  const [prefsHydrated, setPrefsHydrated] = useState(false);
  const [pageIndex, setPageIndex] = useState(0);
  const [cursorHistory, setCursorHistory] = useState<Array<string | null>>([null]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [activeItem, setActiveItem] = useState<MediaInfo | null>(null);
  const [loadedCount, setLoadedCount] = useState(0);
  const [sortOrder, setSortOrder] = useState<SortOrder>('time-desc');
  const [searchQuery, setSearchQuery] = useState('');
  const { toasts, removeToast, showSuccess, showError, showInfo } = useToast();

  const currentCursor = cursorHistory[pageIndex] ?? null;

  useEffect(() => {
    try {
      const savedSize = Number(localStorage.getItem('lf-page-size'));
      if (savedSize === 12 || savedSize === 24 || savedSize === 48 || savedSize === 96) {
        setPageSize(savedSize);
      }
      const savedCols = Number(localStorage.getItem('lf-grid-cols'));
      if (savedCols === 2 || savedCols === 3 || savedCols === 4 || savedCols === 5) {
        setGridCols(savedCols);
      }
    } catch {
      // Ignore storage access errors
    } finally {
      setPrefsHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!prefsHydrated || browseMode !== 'page') {
      return;
    }

    void loadPage(currentCursor, pageSize);
  }, [prefsHydrated, browseMode, currentCursor, pageSize]);

  useEffect(() => {
    if (!activeItem) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setActiveItem(null);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [activeItem]);

  const fetchPage = async (cursor: string | null, limit: number) => {
    const params = new URLSearchParams({
      limit: limit.toString(),
    });

    if (cursor) {
      params.set('cursor', cursor);
    }

    const response = await fetch(`/api/images?${params.toString()}`);
    if (response.status === 401) {
      window.location.assign(getLoginPath());
      throw new Error('登录已过期');
    }

    const result = (await response.json().catch(() => ({}))) as ImagesResponse;

    if (!response.ok || !result.success || !result.data) {
      throw new Error(result.error || result.details || '加载失败');
    }

    return {
      items: result.data,
      nextCursor: result.pagination?.nextCursor || null,
      hasMore: Boolean(result.pagination?.hasMore),
    };
  };

  const loadPage = async (cursor: string | null = currentCursor, limit: number = pageSize) => {
    try {
      setLoading(true);
      const result = await fetchPage(cursor, limit);

      setItems(result.items);
      setNextCursor(result.nextCursor);
      setLoadedCount(result.items.length);
      setSelectedKeys(new Set());
      setError(null);
    } catch (err) {
      console.error('加载失败:', err);
      setError(err instanceof Error ? err.message : '网络错误');
    } finally {
      setLoading(false);
    }
  };

  const loadAllItems = async () => {
    if (loadingAll) return;

    try {
      setBrowseMode('all');
      setLoading(true);
      setLoadingAll(true);
      setSelectedKeys(new Set());

      let cursor: string | null = null;
      let collected: MediaInfo[] = [];

      while (true) {
        const result = await fetchPage(cursor, ALL_MODE_BATCH_SIZE);
        collected = [...collected, ...result.items];
        setItems(collected);
        setLoadedCount(collected.length);

        if (!result.nextCursor) {
          setNextCursor(null);
          break;
        }

        cursor = result.nextCursor;
      }

      setError(null);
      showSuccess(`已加载全部 ${collected.length} 项`);
    } catch (err) {
      console.error('全量加载失败:', err);
      setError(err instanceof Error ? err.message : '网络错误');
    } finally {
      setLoading(false);
      setLoadingAll(false);
    }
  };

  const handleBrowseModeChange = (nextMode: BrowseMode) => {
    if (nextMode === browseMode || actionLoading) return;
    if (nextMode === 'all') {
      void loadAllItems();
      return;
    }

    setBrowseMode('page');
    setPageIndex(0);
    setCursorHistory([null]);
    setNextCursor(null);
  };

  const handlePageSizeChange = (nextSize: PageSize) => {
    if (nextSize === pageSize) return;
    setPageSize(nextSize);
    setPageIndex(0);
    setCursorHistory([null]);
    setNextCursor(null);
    try {
      localStorage.setItem('lf-page-size', String(nextSize));
    } catch {
      // Ignore storage access errors
    }
  };

  const handleGridColsChange = (nextCols: GridCols) => {
    if (nextCols === gridCols) return;
    setGridCols(nextCols);
    try {
      localStorage.setItem('lf-grid-cols', String(nextCols));
    } catch {
      // Ignore storage access errors
    }
  };

  const deleteByKeys = async (keys: string[]) => {
    if (keys.length === 0) {
      showInfo('请先选择文件');
      return;
    }

    try {
      setActionLoading(true);

      const payload = keys.length === 1 ? { key: keys[0] } : { keys };
      const response = await fetch('/api/images', {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      if (response.status === 401) {
        window.location.assign(getLoginPath());
        return;
      }

      const result = (await response.json().catch(() => ({}))) as DeleteImagesResponse;

      if (!response.ok) {
        showError(result.error || '删除失败');
        return;
      }

      const deletedCount = result.deleted?.length || 0;
      const failedCount = result.failed?.length || 0;

      if (deletedCount > 0) {
        showSuccess(deletedCount === 1 ? '已删除' : `已删除 ${deletedCount} 项`);
        if (activeItem && result.deleted?.includes(activeItem.key)) {
          setActiveItem(null);
        }
      }

      if (failedCount > 0) {
        showError(
          failedCount === 1
            ? `删除失败: ${result.failed?.[0].error || '未知错误'}`
            : `${failedCount} 项删除失败`
        );
      }

      if (browseMode === 'all') {
        await loadAllItems();
      } else {
        await loadPage(currentCursor, pageSize);
      }
    } catch (err) {
      console.error('删除失败:', err);
      showError('删除失败');
    } finally {
      setActionLoading(false);
    }
  };

  const deleteSingle = async (key: string) => {
    if (!window.confirm(`确定删除 ${getDisplayName(key)} ？`)) {
      return;
    }

    await deleteByKeys([key]);
  };

  const deleteSelected = async () => {
    if (selectedKeys.size === 0) {
      return;
    }

    if (!window.confirm(`确定删除选中的 ${selectedKeys.size} 项？`)) {
      return;
    }

    await deleteByKeys(Array.from(selectedKeys));
  };

  const toggleSelection = (key: string) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  const toggleSelectAll = () => {
    const visibleKeys = visibleItems.map((item) => item.key);
    if (visibleKeys.length === 0) {
      return;
    }

    setSelectedKeys((prev) => {
      const next = new Set(prev);
      const shouldClear = visibleKeys.every((key) => next.has(key));

      visibleKeys.forEach((key) => {
        if (shouldClear) {
          next.delete(key);
        } else {
          next.add(key);
        }
      });

      return next;
    });
  };

  const goToPreviousPage = () => {
    setPageIndex((prev) => Math.max(0, prev - 1));
  };

  const goToNextPage = () => {
    if (!nextCursor) {
      return;
    }

    setCursorHistory((prev) => {
      const nextHistory = prev.slice(0, pageIndex + 1);
      nextHistory.push(nextCursor);
      return nextHistory;
    });
    setPageIndex((prev) => prev + 1);
  };

  const copyToClipboard = async (text: string, label: '链接' | 'Markdown' | 'HTML' = '链接') => {
    try {
      await navigator.clipboard.writeText(text);
      showSuccess(`已复制 ${label}`, 1800);
    } catch (copyError) {
      console.error('复制失败:', copyError);
      showError('复制失败');
    }
  };

  const handleRefresh = async () => {
    if (browseMode === 'all') {
      await loadAllItems();
      return;
    }

    await loadPage(currentCursor, pageSize);
  };

  const normalizedSearch = searchQuery.trim().toLowerCase();
  const visibleItems = useMemo(() => {
    const filtered = normalizedSearch
      ? items.filter((item) =>
          getDisplayName(item.key).toLowerCase().includes(normalizedSearch)
        )
      : items;

    const sorted = [...filtered];
    sorted.sort((a, b) => {
      const aTime = Date.parse(a.uploadedAt);
      const bTime = Date.parse(b.uploadedAt);
      const safeATime = Number.isNaN(aTime) ? 0 : aTime;
      const safeBTime = Number.isNaN(bTime) ? 0 : bTime;
      return sortOrder === 'time-asc' ? safeATime - safeBTime : safeBTime - safeATime;
    });

    return sorted;
  }, [items, normalizedSearch, sortOrder]);

  const scopeOptions = useMemo(
    () => [
      { value: 'page' as const, label: '分页', disabled: actionLoading },
      { value: 'all' as const, label: '全部', disabled: actionLoading },
    ],
    [actionLoading]
  );

  const sortOptions = useMemo(
    () => [
      { value: 'time-desc' as const, label: '最新' },
      { value: 'time-asc' as const, label: '最早' },
    ],
    []
  );

  const viewOptions = useMemo(
    () => [
      {
        value: 'grid' as const,
        label: <GridIcon className="h-3.5 w-3.5" />,
        title: '网格视图',
        ariaLabel: '网格视图',
      },
      {
        value: 'list' as const,
        label: <ListIcon className="h-3.5 w-3.5" />,
        title: '列表视图',
        ariaLabel: '列表视图',
      },
    ],
    []
  );

  const isAllSelected =
    visibleItems.length > 0 &&
    visibleItems.every((item) => selectedKeys.has(item.key));
  const hasSelection = selectedKeys.size > 0;
  const isCompactCard = gridCols >= 4;

  if (loading && items.length === 0) {
    return (
      <div className="pt-2">
        <div className="card flex flex-col items-center justify-center gap-3 py-20 text-center">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-[hsl(var(--border))] border-t-[hsl(var(--fg))]" />
          <p className="font-mono text-[13px] text-[hsl(var(--muted-fg))]">
            {loadingAll ? `加载中 · ${loadedCount}` : '加载中...'}
          </p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="pt-2">
        <div className="card p-6">
          <p className="text-[15px] font-bold text-[hsl(var(--fg))]">加载失败</p>
          <p className="mt-1.5 font-mono text-[13px] text-[hsl(var(--danger))]">{error}</p>
          <button
            type="button"
            onClick={() => void handleRefresh()}
            className="btn btn-primary mt-4"
          >
            重试
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="space-y-4 pt-2">
        {/* Primary toolbar with sliding indicators */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[200px] flex-1 sm:max-w-[280px]">
            <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[hsl(var(--faint))]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="搜索文件名"
              className="input-field w-full pl-9 pr-8"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded text-[hsl(var(--faint))] hover:text-[hsl(var(--fg))]"
                aria-label="清空搜索"
              >
                <CloseIcon className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
            <SlidingSegmented
              options={scopeOptions}
              value={browseMode}
              onChange={handleBrowseModeChange}
              ariaLabel="加载范围"
              equalWidth
            />

            <SlidingSegmented
              options={sortOptions}
              value={sortOrder}
              onChange={setSortOrder}
              ariaLabel="排序"
              equalWidth
            />

            <SlidingSegmented
              options={viewOptions}
              value={viewMode}
              onChange={setViewMode}
              ariaLabel="视图"
              equalWidth
            />

            <button
              type="button"
              onClick={() => void handleRefresh()}
              disabled={loading || actionLoading || loadingAll}
              className="btn btn-icon"
              title="刷新"
              aria-label="刷新"
            >
              <RefreshIcon className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Quiet status + density + batch bar */}
        <div className="flex min-h-[32px] flex-wrap items-center justify-between gap-x-4 gap-y-2 text-[13px] text-[hsl(var(--muted-fg))]">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[12.5px]">
            <span>
              {browseMode === 'all' ? '全部' : `第 ${pageIndex + 1} 页`} · {visibleItems.length}
              {normalizedSearch ? ` / ${items.length}` : ''}
            </span>
            {loadingAll ? (
              <span className="text-[hsl(var(--faint))]">抓取中 {loadedCount}</span>
            ) : null}
            {hasSelection ? (
              <span className="text-[hsl(var(--fg))]">已选 {selectedKeys.size}</span>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            {browseMode === 'page' ? (
              <div className="flex items-center gap-1.5">
                <span className="text-[12px] text-[hsl(var(--faint))]">每页</span>
                <SlidingSegmented
                  options={PAGE_SIZE_OPTIONS}
                  value={pageSize}
                  onChange={handlePageSizeChange}
                  ariaLabel="每页数量"
                  size="sm"
                  equalWidth
                />
              </div>
            ) : null}

            {viewMode === 'grid' ? (
              <div className="hidden items-center gap-1.5 sm:flex">
                <span className="text-[12px] text-[hsl(var(--faint))]">列数</span>
                <SlidingSegmented
                  options={GRID_COL_OPTIONS}
                  value={gridCols}
                  onChange={handleGridColsChange}
                  ariaLabel="网格列数"
                  size="sm"
                  equalWidth
                />
              </div>
            ) : null}

            {visibleItems.length > 0 ? (
              <button
                type="button"
                onClick={toggleSelectAll}
                disabled={actionLoading}
                className="btn btn-sm btn-ghost"
              >
                {isAllSelected ? '取消全选' : '全选'}
              </button>
            ) : null}

            {hasSelection ? (
              <button
                type="button"
                onClick={() => void deleteSelected()}
                disabled={actionLoading}
                className="btn btn-sm btn-danger-soft"
              >
                <TrashIcon className="h-3.5 w-3.5" />
                <span>{actionLoading ? '删除中...' : `删除 (${selectedKeys.size})`}</span>
              </button>
            ) : null}
          </div>
        </div>

        {/* Content */}
        {items.length === 0 ? (
          <div className="card py-16 text-center">
            <p className="text-[15px] font-medium text-[hsl(var(--fg))]">暂无文件</p>
            <a href="/" className="btn btn-primary mt-4">
              去上传
            </a>
          </div>
        ) : visibleItems.length === 0 ? (
          <div className="card py-16 text-center">
            <p className="text-[15px] font-medium text-[hsl(var(--fg))]">无匹配结果</p>
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="btn mt-4"
            >
              清空搜索
            </button>
          </div>
        ) : viewMode === 'grid' ? (
          <div className={`grid w-full gap-4 ${GRID_COL_CLASSES[gridCols]}`}>
            {visibleItems.map((item) => {
              const selected = selectedKeys.has(item.key);
              const isVideo = isVideoAsset(item);
              const fileName = getDisplayName(item.key);
              const formatLabel = getFormatLabel(item);
              const embed = getEmbedSnippet(item.url, item.mimeType, item.key);

              return (
                <article
                  key={item.key}
                  className={`card group overflow-hidden transition-colors ${
                    selected
                      ? 'border-[hsl(var(--fg))] ring-1 ring-[hsl(var(--fg))]'
                      : 'hover:border-[hsl(var(--border-strong))]'
                  }`}
                >
                  <div className="relative aspect-[16/10] overflow-hidden bg-[hsl(var(--secondary))]">
                    <button
                      type="button"
                      onClick={() => setActiveItem(item)}
                      className="block h-full w-full cursor-zoom-in text-left"
                    >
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
                          loading="lazy"
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                        />
                      )}
                    </button>

                    <label
                      className={`absolute left-2.5 top-2.5 flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-[hsl(var(--border))] bg-[hsl(var(--card)/0.92)] backdrop-blur transition-opacity ${
                        selected || hasSelection
                          ? 'opacity-100'
                          : 'opacity-0 group-hover:opacity-100'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={selected}
                        onChange={() => toggleSelection(item.key)}
                        className="check-mono"
                        aria-label={`选择 ${fileName}`}
                      />
                    </label>

                    {isVideo ? (
                      <span className="pointer-events-none absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-md border border-[hsl(var(--border))] bg-[hsl(var(--card)/0.9)] px-2 py-0.5 font-mono text-[11px] font-medium text-[hsl(var(--fg))] backdrop-blur">
                        <VideoIcon className="h-3 w-3" />
                        <span>{formatLabel}</span>
                      </span>
                    ) : null}
                  </div>

                  <div className={isCompactCard ? 'p-2.5' : 'p-3.5'}>
                    <p
                      className={`truncate font-mono font-medium text-[hsl(var(--fg))] ${
                        isCompactCard ? 'text-[12px]' : 'text-[13px]'
                      }`}
                      title={fileName}
                    >
                      {fileName}
                    </p>
                    <p
                      className={`mt-1 truncate font-mono text-[hsl(var(--faint))] ${
                        isCompactCard ? 'text-[11px]' : 'text-[11.5px]'
                      }`}
                    >
                      {formatFileSize(item.size)} · {formatShortDate(item.uploadedAt)}
                      {!isCompactCard ? ` · ${formatLabel}` : ''}
                    </p>

                    <div className={`flex items-center gap-1.5 ${isCompactCard ? 'mt-2' : 'mt-3'}`}>
                      <button
                        type="button"
                        onClick={() => void copyToClipboard(item.url, '链接')}
                        className={`btn flex-1 ${isCompactCard ? 'btn-xs px-1.5' : 'btn-sm'}`}
                      >
                        {!isCompactCard ? <CopyIcon className="h-3.5 w-3.5" /> : null}
                        <span>链接</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void copyToClipboard(embed.text, embed.label)}
                        className={`btn flex-1 ${isCompactCard ? 'btn-xs px-1.5' : 'btn-sm'}`}
                      >
                        {!isCompactCard ? <CodeIcon className="h-3.5 w-3.5" /> : null}
                        <span>{embed.shortLabel}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void deleteSingle(item.key)}
                        className={`btn btn-ghost text-[hsl(var(--muted-fg))] hover:bg-[hsl(var(--danger-bg))] hover:text-[hsl(var(--danger))] ${
                          isCompactCard ? 'btn-icon-xs' : 'btn-icon-sm'
                        }`}
                        title="删除"
                        aria-label={`删除 ${fileName}`}
                      >
                        <TrashIcon className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="card w-full divide-y divide-[hsl(var(--border))] overflow-hidden">
            {visibleItems.map((item) => {
              const selected = selectedKeys.has(item.key);
              const isVideo = isVideoAsset(item);
              const fileName = getDisplayName(item.key);
              const formatLabel = getFormatLabel(item);
              const embed = getEmbedSnippet(item.url, item.mimeType, item.key);

              return (
                <article
                  key={item.key}
                  className={`flex flex-wrap items-center gap-3 px-4 py-3 sm:flex-nowrap ${
                    selected ? 'bg-[hsl(var(--secondary)/0.7)]' : ''
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={selected}
                    onChange={() => toggleSelection(item.key)}
                    className="check-mono shrink-0"
                    aria-label={`选择 ${fileName}`}
                  />

                  <button
                    type="button"
                    onClick={() => setActiveItem(item)}
                    className="relative h-11 w-11 shrink-0 cursor-zoom-in overflow-hidden rounded-lg border border-[hsl(var(--border))] bg-[hsl(var(--secondary))]"
                  >
                    {isVideo ? (
                      <>
                        <video
                          src={item.url}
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
                        src={item.url}
                        alt={fileName}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    )}
                  </button>

                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => setActiveItem(item)}
                      className="block max-w-full truncate text-left font-mono text-[13px] font-medium text-[hsl(var(--fg))] hover:underline"
                      title={fileName}
                    >
                      {fileName}
                    </button>
                    <p className="mt-0.5 font-mono text-[11.5px] text-[hsl(var(--faint))] sm:hidden">
                      {formatFileSize(item.size)} · {formatShortDate(item.uploadedAt)} · {formatLabel}
                    </p>
                  </div>

                  <span className="hidden w-20 shrink-0 text-right font-mono text-[12.5px] text-[hsl(var(--muted-fg))] sm:block">
                    {formatFileSize(item.size)}
                  </span>
                  <span className="hidden w-24 shrink-0 text-right font-mono text-[12.5px] text-[hsl(var(--faint))] md:block">
                    {formatShortDate(item.uploadedAt)}
                  </span>
                  <span className="hidden w-14 shrink-0 text-center font-mono text-[11px] text-[hsl(var(--muted-fg))] lg:block">
                    {formatLabel}
                  </span>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void copyToClipboard(item.url, '链接')}
                      className="btn btn-sm w-[54px] px-0"
                    >
                      链接
                    </button>
                    <button
                      type="button"
                      onClick={() => void copyToClipboard(embed.text, embed.label)}
                      className="btn btn-sm w-[68px] px-0"
                    >
                      {embed.shortLabel}
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteSingle(item.key)}
                      className="btn btn-icon-sm btn-ghost text-[hsl(var(--muted-fg))] hover:bg-[hsl(var(--danger-bg))] hover:text-[hsl(var(--danger))]"
                      title="删除"
                      aria-label={`删除 ${fileName}`}
                    >
                      <TrashIcon className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Minimal pagination */}
        {browseMode === 'page' && items.length > 0 && (pageIndex > 0 || nextCursor) ? (
          <div className="flex items-center justify-center gap-2 pt-2">
            <button
              type="button"
              onClick={goToPreviousPage}
              disabled={pageIndex === 0 || loading}
              className="btn btn-sm"
            >
              <ChevronLeftIcon className="h-3.5 w-3.5" />
              <span>上一页</span>
            </button>
            <span className="px-2 font-mono text-[12.5px] text-[hsl(var(--muted-fg))]">
              {pageIndex + 1}
            </span>
            <button
              type="button"
              onClick={goToNextPage}
              disabled={!nextCursor || loading}
              className="btn btn-sm"
            >
              <span>下一页</span>
              <ChevronRightIcon className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : null}

        <ToastManager toasts={toasts} removeToast={removeToast} />
      </div>

      {/* Monochrome Lightbox */}
      {activeItem ? (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm sm:p-6"
          onClick={() => setActiveItem(null)}
        >
          <div
            className="card grid max-h-[90vh] w-full max-w-5xl overflow-hidden lg:grid-cols-[minmax(0,1fr)_300px]"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex min-h-[280px] items-center justify-center bg-[hsl(var(--secondary))] p-4 sm:p-6">
              {isVideoAsset(activeItem) ? (
                <video
                  src={activeItem.url}
                  controls
                  autoPlay
                  loop
                  muted
                  playsInline
                  className="max-h-[74vh] w-full rounded-lg bg-black"
                />
              ) : (
                <img
                  src={activeItem.url}
                  alt={getDisplayName(activeItem.key)}
                  className="max-h-[74vh] w-auto max-w-full rounded-lg object-contain"
                />
              )}
            </div>

            <aside className="flex flex-col justify-between gap-6 border-t border-[hsl(var(--border))] bg-[hsl(var(--card))] p-5 lg:border-l lg:border-t-0">
              <div className="min-w-0">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-mono text-[11.5px] uppercase tracking-[0.08em] text-[hsl(var(--faint))]">
                    {getFormatLabel(activeItem)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveItem(null)}
                    className="btn btn-icon-sm btn-ghost"
                    aria-label="关闭预览"
                  >
                    <CloseIcon className="h-4 w-4" />
                  </button>
                </div>

                <h3 className="mt-3 break-all font-mono text-[14px] font-semibold leading-snug text-[hsl(var(--fg))]">
                  {getDisplayName(activeItem.key)}
                </h3>

                <dl className="mt-5 space-y-2.5 border-t border-[hsl(var(--border))] pt-4 text-[13px]">
                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-[hsl(var(--muted-fg))]">大小</dt>
                    <dd className="font-mono text-[hsl(var(--fg))]">
                      {formatFileSize(activeItem.size)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-[hsl(var(--muted-fg))]">类型</dt>
                    <dd className="font-mono text-[hsl(var(--fg))]">{activeItem.mimeType}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-[hsl(var(--muted-fg))]">时间</dt>
                    <dd className="font-mono text-[hsl(var(--fg))]">
                      {formatDateTime(activeItem.uploadedAt)}
                    </dd>
                  </div>
                </dl>
              </div>

              {(() => {
                const embed = getEmbedSnippet(
                  activeItem.url,
                  activeItem.mimeType,
                  activeItem.key
                );
                return (
                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() => void copyToClipboard(activeItem.url, '链接')}
                      className="btn btn-primary w-full"
                    >
                      <CopyIcon className="h-4 w-4" />
                      <span>复制链接</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void copyToClipboard(embed.text, embed.label)}
                      className="btn w-full"
                    >
                      <CodeIcon className="h-4 w-4" />
                      <span>复制 {embed.shortLabel}</span>
                    </button>
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <a
                        href={activeItem.url}
                        target="_blank"
                        rel="noreferrer"
                        className="btn btn-sm"
                      >
                        <ExternalLinkIcon className="h-3.5 w-3.5" />
                        <span>原文件</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => void deleteSingle(activeItem.key)}
                        className="btn btn-sm btn-danger-soft"
                      >
                        <TrashIcon className="h-3.5 w-3.5" />
                        <span>删除</span>
                      </button>
                    </div>
                  </div>
                );
              })()}
            </aside>
          </div>
        </div>
      ) : null}
    </>
  );
}
