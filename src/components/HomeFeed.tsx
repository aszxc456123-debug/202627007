import { useEffect, useState } from 'react';
import { Compass, Plus, RefreshCw, Route, Search } from 'lucide-react';
import { fetchActiveItems } from '../lib/supabase';
import {
  ITEM_CATEGORIES,
  type ItemCategory,
  type ItemPostType,
  type LostFoundItem,
} from '../types/lostFound';
import { ItemCard } from './ItemCard';

interface HomeFeedProps {
  refreshTrigger: number;
  onSelectItem: (item: LostFoundItem) => void;
  onOpenRouteSearch: () => void;
  onOpenCreate: () => void;
}

export function HomeFeed({
  refreshTrigger,
  onSelectItem,
  onOpenRouteSearch,
  onOpenCreate,
}: HomeFeedProps) {
  const [postType, setPostType] = useState<'all' | ItemPostType>('all');
  const [category, setCategory] = useState<'전체' | ItemCategory>('전체');
  const [keyword, setKeyword] = useState('');
  const [items, setItems] = useState<LostFoundItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [manualRefresh, setManualRefresh] = useState(0);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const data = await fetchActiveItems({ postType, category, keyword });
        if (active) {
          setItems(data);
        }
      } catch (err) {
        if (active) {
          setErrorMsg(err instanceof Error ? err.message : '목록을 불러오지 못했습니다.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    const timer = window.setTimeout(load, keyword ? 180 : 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [postType, category, keyword, refreshTrigger, manualRefresh]);

  return (
    <div className="space-y-5">
      {/* Compact Hero Action Banner */}
      <section className="rounded-3xl bg-[#5B46F6] p-5 text-white shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-medium text-white/80">인하공전 교내 분실물 플랫폼</p>
            <h2 className="mt-1 text-xl font-bold tracking-tight" style={{ textWrap: 'balance' }}>
              오늘 캠퍼스에서 물건을 잃어버리셨나요?
            </h2>
            <p className="mt-1 text-xs text-white/85">
              지나간 건물 동선과 시간으로 내 물건을 빠르게 찾아보세요.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={onOpenRouteSearch}
              className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-white px-4 text-xs font-bold text-[#5B46F6] transition-colors hover:bg-[#F1EFFD] whitespace-nowrap"
            >
              <Route size={16} />
              <span>내 동선으로 찾기</span>
            </button>
          </div>
        </div>
      </section>

      {/* Search & Filter Controls */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search
              size={17}
              className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-slate-400"
            />
            <input
              type="search"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="물건 이름, 건물명, 세부 장소 검색 (예: 이어폰, 7호관)"
              className="h-11 w-full rounded-xl border border-slate-200 bg-white pr-4 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#5B46F6] focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => setManualRefresh((v) => v + 1)}
            aria-label="새로고침"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition-colors hover:border-[#5B46F6]/40 hover:text-[#5B46F6]"
          >
            <RefreshCw size={17} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>

        {/* Post Type Segmented Control */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-grid grid-cols-3 gap-1 rounded-xl bg-slate-200/70 p-1">
            {(
              [
                { id: 'all', label: '전체' },
                { id: 'found', label: '주웠어요' },
                { id: 'lost', label: '잃어버렸어요' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setPostType(tab.id)}
                className={`min-h-[38px] rounded-lg px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  postType === tab.id
                    ? 'bg-white text-[#5B46F6] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <span className="text-xs font-medium text-slate-500 tabular-nums">
            진행 중인 글 {items.length}건
          </span>
        </div>

        {/* Category Filter Buttons */}
        <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
          {(['전체', ...ITEM_CATEGORIES] as const).map((cat) => {
            const active = category === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`min-h-[38px] shrink-0 rounded-xl border px-3.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'border-[#5B46F6] bg-[#F1EFFD] text-[#5B46F6]'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </section>

      {/* Active Items Feed */}
      <section aria-live="polite">
        {loading ? (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {[0, 1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="flex h-32 animate-pulse items-center gap-3.5 rounded-2xl border border-slate-200/80 bg-white p-3.5"
              >
                <div className="h-24 w-24 shrink-0 rounded-xl bg-slate-100" />
                <div className="flex-1 space-y-2.5">
                  <div className="h-3 w-24 rounded bg-slate-100" />
                  <div className="h-4 w-3/4 rounded bg-slate-100" />
                  <div className="h-3 w-1/2 rounded bg-slate-100" />
                </div>
              </div>
            ))}
          </div>
        ) : errorMsg ? (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center">
            <p className="text-sm font-semibold text-rose-700">{errorMsg}</p>
            <button
              type="button"
              onClick={() => setManualRefresh((v) => v + 1)}
              className="mt-3 min-h-[40px] rounded-xl bg-rose-600 px-4 text-xs font-semibold text-white hover:bg-rose-700"
            >
              다시 불러오기
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F1EFFD] text-[#5B46F6]">
              <Compass size={24} />
            </div>
            <h3 className="text-base font-bold text-slate-900">
              {keyword || category !== '전체' || postType !== 'all'
                ? '조건에 맞는 분실물이 아직 없어요'
                : '등록된 진행 중 분실물이 아직 없어요'}
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              캠퍼스에서 물건을 줍거나 잃어버렸다면 첫 글을 등록해 보세요.
            </p>
            <button
              type="button"
              onClick={onOpenCreate}
              className="mt-4 inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#5B46F6] px-4 text-xs font-semibold text-white hover:bg-[#4A35E0]"
            >
              <Plus size={16} />
              <span>물건 등록하기</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {items.map((item) => (
              <ItemCard key={item.id} item={item} onSelect={onSelectItem} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
