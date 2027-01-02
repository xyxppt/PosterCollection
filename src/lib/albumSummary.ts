import type { PosterRecord, SharedAlbumItemRecord } from '../types/poster';

export interface SummaryBreakdownItem {
  label: string;
  count: number;
}

export interface OwnerAlbumSummary {
  recordCount: number;
  totalCopies: number;
  dateRange: {
    start: string;
    end: string;
  } | null;
  totalCost: number;
  versions: SummaryBreakdownItem[];
  sizes: SummaryBreakdownItem[];
}

export interface PublicAlbumSummary {
  totalCount: number;
  versions: SummaryBreakdownItem[];
  sizes: SummaryBreakdownItem[];
}

function normalizeLabel(raw: string): string {
  const trimmed = raw.trim();
  return trimmed || '未填寫';
}

function buildSortedBreakdown(
  counts: Map<string, number>,
): SummaryBreakdownItem[] {
  return Array.from(counts.entries())
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => {
      if (a.label === '未填寫') return 1;
      if (b.label === '未填寫') return -1;
      if (b.count !== a.count) return b.count - a.count;
      return a.label.localeCompare(b.label, 'zh-Hant-TW');
    });
}

function formatDateCompact(dateStr: string): string {
  return dateStr.replace(/-/g, '/');
}

export function formatDateRangeLabel(
  dateRange: { start: string; end: string } | null,
): string {
  if (!dateRange) return '未填寫';
  if (dateRange.start === dateRange.end) {
    return formatDateCompact(dateRange.start);
  }
  return `${formatDateCompact(dateRange.start)} – ${formatDateCompact(dateRange.end)}`;
}

export function computeOwnerAlbumSummary(
  posters: PosterRecord[],
): OwnerAlbumSummary {
  let totalCopies = 0;
  let totalCost = 0;
  const dates: string[] = [];
  const versionCounts = new Map<string, number>();
  const sizeCounts = new Map<string, number>();

  for (const poster of posters) {
    const qty = Math.max(1, Number(poster.quantity) || 1);
    totalCopies += qty;
    totalCost += Math.max(0, Number(poster.cost) || 0);

    if (/^\d{4}-\d{2}-\d{2}$/.test(poster.acquiredDate)) {
      dates.push(poster.acquiredDate);
    }

    const verLabel = normalizeLabel(poster.version);
    versionCounts.set(verLabel, (versionCounts.get(verLabel) ?? 0) + qty);

    const sizeLabel = normalizeLabel(poster.size);
    sizeCounts.set(sizeLabel, (sizeCounts.get(sizeLabel) ?? 0) + qty);
  }

  let dateRange: { start: string; end: string } | null = null;
  if (dates.length > 0) {
    dates.sort();
    dateRange = { start: dates[0], end: dates[dates.length - 1] };
  }

  return {
    recordCount: posters.length,
    totalCopies,
    dateRange,
    totalCost,
    versions: buildSortedBreakdown(versionCounts),
    sizes: buildSortedBreakdown(sizeCounts),
  };
}

/**
 * Public-safe summary computed strictly from already-public shared items.
 * Never includes cost, acquired dates, storage locations, notes, or account fields.
 */
export function computePublicAlbumSummary(
  items: SharedAlbumItemRecord[],
): PublicAlbumSummary {
  const versionCounts = new Map<string, number>();
  const sizeCounts = new Map<string, number>();

  for (const item of items) {
    const verLabel = normalizeLabel(item.version);
    versionCounts.set(verLabel, (versionCounts.get(verLabel) ?? 0) + 1);

    const sizeLabel = normalizeLabel(item.size);
    sizeCounts.set(sizeLabel, (sizeCounts.get(sizeLabel) ?? 0) + 1);
  }

  return {
    totalCount: items.length,
    versions: buildSortedBreakdown(versionCounts),
    sizes: buildSortedBreakdown(sizeCounts),
  };
}
