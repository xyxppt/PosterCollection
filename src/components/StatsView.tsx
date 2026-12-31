import React, { useMemo } from 'react';
import { BarChart3 } from 'lucide-react';
import { formatCurrency, type PosterRecord } from '../types/poster';

interface StatsViewProps {
  posters: PosterRecord[];
}

export const StatsView: React.FC<StatsViewProps> = ({ posters }) => {
  const stats = useMemo(() => {
    const totalRecords = posters.length;
    const totalCopies = posters.reduce((sum, p) => sum + (p.quantity || 1), 0);
    const totalMovies = new Set(posters.map((p) => p.titleNormalized).filter(Boolean)).size;
    const totalCost = posters.reduce((sum, p) => sum + (Number(p.cost) || 0), 0);

    // Yearly spending
    const yearMap = new Map<string, { spend: number; copies: number; records: number }>();
    for (const p of posters) {
      const year = /^\d{4}/.test(p.acquiredDate) ? p.acquiredDate.slice(0, 4) : '未知';
      const cur = yearMap.get(year) ?? { spend: 0, copies: 0, records: 0 };
      cur.spend += Number(p.cost) || 0;
      cur.copies += p.quantity || 1;
      cur.records += 1;
      yearMap.set(year, cur);
    }
    const yearly = Array.from(yearMap.entries())
      .map(([year, data]) => ({ year, ...data }))
      .sort((a, b) => b.year.localeCompare(a.year));
    const maxYearSpend = Math.max(1, ...yearly.map((y) => y.spend));

    // Top cinemas
    const cinemaMap = new Map<string, { records: number; copies: number }>();
    for (const p of posters) {
      const name = p.cinema.trim();
      if (!name) continue;
      const cur = cinemaMap.get(name) ?? { records: 0, copies: 0 };
      cur.records += 1;
      cur.copies += p.quantity || 1;
      cinemaMap.set(name, cur);
    }
    const topCinemas = Array.from(cinemaMap.entries())
      .map(([name, data]) => ({ name, ...data }))
      .sort((a, b) => b.copies - a.copies || b.records - a.records || a.name.localeCompare(b.name))
      .slice(0, 10);
    const maxCinemaCopies = Math.max(1, ...topCinemas.map((c) => c.copies));

    // Acquire method breakdown
    const methodMap = new Map<string, number>();
    for (const p of posters) {
      const m = p.acquireMethod || '未填寫';
      methodMap.set(m, (methodMap.get(m) ?? 0) + (p.quantity || 1));
    }
    const methods = Array.from(methodMap.entries())
      .map(([label, copies]) => ({ label, copies }))
      .sort((a, b) => b.copies - a.copies);

    const forTradeCount = posters.filter((p) => p.forTrade).length;

    return {
      totalRecords,
      totalCopies,
      totalMovies,
      totalCost,
      yearly,
      maxYearSpend,
      topCinemas,
      maxCinemaCopies,
      methods,
      forTradeCount,
    };
  }, [posters]);

  return (
    <div className="min-h-dvh pb-24 md:pb-12">
      <header className="sticky top-0 z-30 min-h-12 sm:min-h-14 pt-safe px-4 sm:px-6 flex items-center bg-[#f6f5f0]/92 dark:bg-[#0c0d10]/92 backdrop-blur-md border-b border-black/10 dark:border-white/10">
        <h1 className="text-base sm:text-lg font-bold tracking-tight">收藏統計</h1>
      </header>

      <main className="max-w-4xl mx-auto px-4 sm:px-6 pt-5 space-y-6">
        {posters.length === 0 ? (
          <div className="py-20 text-center flex flex-col items-center">
            <BarChart3 className="w-8 h-8 text-[#5b5b63] dark:text-[#a1a3ad] opacity-60" strokeWidth={1.5} />
            <h2 className="mt-4 text-base font-semibold">尚無可統計的資料</h2>
            <p className="mt-1.5 text-sm text-[#5b5b63] dark:text-[#a1a3ad]">
              開始記錄海報後，這裡會自動計算總張數、每年花費與最常去的影城。
            </p>
          </div>
        ) : (
          <>
            {/* Key Numbers */}
            <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-2xl bg-white dark:bg-[#15171c] border border-black/10 dark:border-white/10 p-4">
                <p className="text-xs text-[#5b5b63] dark:text-[#a1a3ad]">總張數</p>
                <p className="mt-1.5 text-2xl sm:text-3xl font-bold tabular-nums">
                  {stats.totalCopies}
                </p>
                <p className="mt-0.5 text-[11px] text-[#5b5b63] dark:text-[#a1a3ad] tabular-nums">
                  {stats.totalRecords} 筆紀錄
                </p>
              </div>

              <div className="rounded-2xl bg-white dark:bg-[#15171c] border border-black/10 dark:border-white/10 p-4">
                <p className="text-xs text-[#5b5b63] dark:text-[#a1a3ad]">不同電影</p>
                <p className="mt-1.5 text-2xl sm:text-3xl font-bold tabular-nums">
                  {stats.totalMovies}
                </p>
                <p className="mt-0.5 text-[11px] text-[#5b5b63] dark:text-[#a1a3ad]">部作品</p>
              </div>

              <div className="rounded-2xl bg-white dark:bg-[#15171c] border border-black/10 dark:border-white/10 p-4">
                <p className="text-xs text-[#5b5b63] dark:text-[#a1a3ad]">累計花費</p>
                <p className="mt-1.5 text-xl sm:text-2xl font-bold tabular-nums truncate">
                  {formatCurrency(stats.totalCost)}
                </p>
                <p className="mt-0.5 text-[11px] text-[#5b5b63] dark:text-[#a1a3ad]">
                  已記錄金額加總
                </p>
              </div>

              <div className="rounded-2xl bg-white dark:bg-[#15171c] border border-black/10 dark:border-white/10 p-4">
                <p className="text-xs text-[#5b5b63] dark:text-[#a1a3ad]">可交換海報</p>
                <p className="mt-1.5 text-2xl sm:text-3xl font-bold tabular-nums">
                  {stats.forTradeCount}
                </p>
                <p className="mt-0.5 text-[11px] text-[#5b5b63] dark:text-[#a1a3ad]">款待交換</p>
              </div>
            </section>

            {/* Yearly Spending */}
            <section className="rounded-2xl bg-white dark:bg-[#15171c] border border-black/10 dark:border-white/10 p-5">
              <div className="flex items-baseline justify-between mb-4">
                <h2 className="text-sm font-semibold">每年花費</h2>
                <span className="text-xs text-[#5b5b63] dark:text-[#a1a3ad]">依取得日期年份</span>
              </div>
              <div className="space-y-4">
                {stats.yearly.map((row) => {
                  const pct = row.spend > 0 ? Math.max(4, (row.spend / stats.maxYearSpend) * 100) : 0;
                  return (
                    <div key={row.year} className="space-y-1.5">
                      <div className="flex items-baseline justify-between gap-3 text-sm">
                        <span className="font-semibold tabular-nums">
                          {row.year === '未知' ? '未指定年份' : `${row.year} 年`}
                        </span>
                        <span className="tabular-nums text-right">
                          <span className="font-semibold">{formatCurrency(row.spend)}</span>
                          <span className="ml-2 text-xs text-[#5b5b63] dark:text-[#a1a3ad]">
                            {row.copies} 張
                          </span>
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-black/6 dark:bg-white/8 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#9a6d14] dark:bg-[#d9a441] transition-all duration-300"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Top Cinemas */}
            <section className="rounded-2xl bg-white dark:bg-[#15171c] border border-black/10 dark:border-white/10 p-5">
              <div className="flex items-baseline justify-between mb-4">
                <h2 className="text-sm font-semibold">最常去的影城</h2>
                <span className="text-xs text-[#5b5b63] dark:text-[#a1a3ad]">依海報張數排行</span>
              </div>
              {stats.topCinemas.length === 0 ? (
                <p className="text-xs text-[#5b5b63] dark:text-[#a1a3ad]">
                  尚未填寫影城欄位，編輯海報紀錄補上影城後就會出現在這裡。
                </p>
              ) : (
                <div className="divide-y divide-black/8 dark:divide-white/8">
                  {stats.topCinemas.map((c, idx) => {
                    const pct = Math.max(5, (c.copies / stats.maxCinemaCopies) * 100);
                    return (
                      <div key={c.name} className="py-3 first:pt-0 last:pb-0 space-y-1.5">
                        <div className="flex items-baseline justify-between gap-3 text-sm">
                          <span className="truncate">
                            <span className="text-xs text-[#5b5b63] dark:text-[#a1a3ad] mr-2 tabular-nums">
                              {idx + 1}.
                            </span>
                            <span className="font-medium">{c.name}</span>
                          </span>
                          <span className="text-xs text-[#5b5b63] dark:text-[#a1a3ad] tabular-nums shrink-0">
                            {c.copies} 張 · {c.records} 筆
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-black/6 dark:bg-white/8 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#9a6d14]/80 dark:bg-[#d9a441]/85"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Acquire Method Breakdown */}
            <section className="rounded-2xl bg-white dark:bg-[#15171c] border border-black/10 dark:border-white/10 p-5">
              <h2 className="text-sm font-semibold mb-3">取得方式分佈</h2>
              <div className="divide-y divide-black/8 dark:divide-white/8">
                {stats.methods.map((m) => (
                  <div
                    key={m.label}
                    className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between text-sm"
                  >
                    <span>{m.label}</span>
                    <span className="text-[#5b5b63] dark:text-[#a1a3ad] tabular-nums">
                      {m.copies} 張（{Math.round((m.copies / Math.max(1, stats.totalCopies)) * 100)}%）
                    </span>
                  </div>
                ))}
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
};
