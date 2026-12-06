import { useEffect, useMemo, useState } from 'react';
import { Check, Clock, MapPin, RotateCcw, Route } from 'lucide-react';
import { searchItemsByRoute } from '../lib/supabase';
import {
  doesItemMatchFacility,
  getBuildingLabel,
  INHA_CAMPUS_FACILITIES,
  ITEM_CATEGORIES,
  normalizeBuildingId,
  toDatetimeLocalValue,
  type ItemCategory,
  type ItemPostType,
  type LostFoundItem,
} from '../types/lostFound';
import { InhaCampusMap } from './InhaCampusMap';
import { ItemCard } from './ItemCard';

interface RouteSearchProps {
  refreshTrigger: number;
  onSelectItem: (item: LostFoundItem) => void;
}

export function RouteSearch({ refreshTrigger, onSelectItem }: RouteSearchProps) {
  const [selectedLocations, setSelectedLocations] = useState<string[]>([]);
  const [category, setCategory] = useState<'전체' | ItemCategory>('전체');
  const [postType, setPostType] = useState<'all' | ItemPostType>('found');
  const [enableTimeFilter, setEnableTimeFilter] = useState(false);
  const [afterEventTime, setAfterEventTime] = useState(() => {
    const startOfToday = new Date();
    startOfToday.setHours(9, 0, 0, 0);
    return toDatetimeLocalValue(startOfToday.toISOString());
  });
  const [mapResetSignal, setMapResetSignal] = useState(0);

  const [allFilteredItems, setAllFilteredItems] = useState<LostFoundItem[]>([]);
  const [results, setResults] = useState<LostFoundItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const toggleLocation = (rawBuilding: string) => {
    const canonicalId = normalizeBuildingId(rawBuilding);
    setSelectedLocations((prev) => {
      if (prev.includes(canonicalId)) {
        return prev.filter((item) => item !== canonicalId);
      }
      return [...prev, canonicalId];
    });
  };

  const applyTimePreset = (hoursAgo: number) => {
    const target = new Date(Date.now() - hoursAgo * 3600 * 1000);
    setAfterEventTime(toDatetimeLocalValue(target.toISOString()));
    setEnableTimeFilter(true);
  };

  const handleReset = () => {
    setSelectedLocations([]);
    setCategory('전체');
    setPostType('all');
    setEnableTimeFilter(false);
    setMapResetSignal((v) => v + 1);
  };

  // Load items matching category/postType/time (used both for map building post counts and unfiltered view)
  useEffect(() => {
    let active = true;
    const loadFilteredPool = async () => {
      try {
        const pool = await searchItemsByRoute({
          locations: [],
          category,
          postType,
          afterEventTime: enableTimeFilter ? afterEventTime : undefined,
        });
        if (active) setAllFilteredItems(pool);
      } catch {
        // Handled by primary search effect below
      }
    };
    loadFilteredPool();
    return () => {
      active = false;
    };
  }, [category, postType, enableTimeFilter, afterEventTime, refreshTrigger]);

  // Compute active matching post count per facility for the interactive campus map
  const buildingItemCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const facility of INHA_CAMPUS_FACILITIES) {
      counts[facility.id] = allFilteredItems.filter((item) =>
        doesItemMatchFacility(item.locations, facility.id)
      ).length;
    }
    return counts;
  }, [allFilteredItems]);

  // Primary route search query using selectedLocations + filters
  useEffect(() => {
    let active = true;
    const runSearch = async () => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const data = await searchItemsByRoute({
          locations: selectedLocations,
          category,
          postType,
          afterEventTime: enableTimeFilter ? afterEventTime : undefined,
        });
        if (active) setResults(data);
      } catch (err) {
        if (active) {
          setErrorMsg(err instanceof Error ? err.message : '동선 검색에 실패했습니다.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    runSearch();
    return () => {
      active = false;
    };
  }, [selectedLocations, category, postType, enableTimeFilter, afterEventTime, refreshTrigger]);

  return (
    <div className="space-y-5">
      <div className="rounded-3xl border border-slate-200/80 bg-white p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
              <Route size={20} className="text-[#5B46F6]" />
              <span>내 동선으로 찾기</span>
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              캠퍼스 지도나 아래 건물 버튼에서 방문한 곳을 선택하면 동선 순서가 연결되고 일치하는 분실물을 찾아드려요.
            </p>
          </div>
          <button
            type="button"
            onClick={handleReset}
            className="flex min-h-[38px] shrink-0 items-center gap-1 rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            <RotateCcw size={13} />
            <span>초기화</span>
          </button>
        </div>

        {/* Step 1: Interactive Campus Map + Synced Building Buttons */}
        <div className="mt-4 space-y-3.5">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
              <MapPin size={14} className="text-[#5B46F6]" />
              <span>1. 오늘 들른 건물 선택 (지도 클릭 · 복수 선택)</span>
            </span>
            <span className="text-xs font-medium text-[#5B46F6] tabular-nums">
              {selectedLocations.length > 0 ? `${selectedLocations.length}곳 선택됨` : '전체 건물'}
            </span>
          </div>

          <InhaCampusMap
            selectedLocations={selectedLocations}
            buildingItemCounts={buildingItemCounts}
            resetSignal={mapResetSignal}
            onToggleBuilding={toggleLocation}
          />

          <div className="flex flex-wrap gap-1.5">
            {INHA_CAMPUS_FACILITIES.map((facility) => {
              const orderIndex = selectedLocations.indexOf(facility.id);
              const selected = orderIndex !== -1;
              const itemCount = buildingItemCounts[facility.id] ?? 0;

              return (
                <button
                  key={facility.id}
                  type="button"
                  onClick={() => toggleLocation(facility.id)}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                    selected
                      ? 'border-[#5B46F6] bg-[#5B46F6] text-white'
                      : 'border-slate-200 bg-slate-50/70 text-slate-700 hover:border-[#5B46F6]/40 hover:bg-white'
                  }`}
                >
                  {selected && (
                    <span className="inline-flex items-center gap-0.5 tabular-nums">
                      <Check size={13} strokeWidth={2.5} />
                      <span>{orderIndex + 1}</span>
                    </span>
                  )}
                  <span>{facility.label}</span>
                  {itemCount > 0 && (
                    <span
                      className={`text-[11px] tabular-nums ${
                        selected ? 'text-white/90' : 'text-[#5B46F6]'
                      }`}
                    >
                      {itemCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Step 2: Post Type & Category */}
        <div className="mt-5 grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2">
          <div>
            <span className="mb-2 block text-xs font-bold text-slate-800">2. 찾을 글 유형</span>
            <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1">
              {(
                [
                  { id: 'found', label: '주웠어요' },
                  { id: 'lost', label: '잃어버렸어요' },
                  { id: 'all', label: '전체' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setPostType(item.id)}
                  className={`min-h-[38px] rounded-lg px-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                    postType === item.id
                      ? 'bg-white text-[#5B46F6] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="mb-2 block text-xs font-bold text-slate-800">3. 물건 종류</span>
            <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto">
              {(['전체', ...ITEM_CATEGORIES] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`min-h-[40px] shrink-0 rounded-xl border px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                    category === cat
                      ? 'border-[#5B46F6] bg-[#F1EFFD] text-[#5B46F6]'
                      : 'border-slate-200 bg-white text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Step 3: Event Time Filter */}
        <div className="mt-5 border-t border-slate-100 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex cursor-pointer items-center gap-2 text-xs font-bold text-slate-800">
              <input
                type="checkbox"
                checked={enableTimeFilter}
                onChange={(e) => setEnableTimeFilter(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 accent-[#5B46F6]"
              />
              <Clock size={14} className="text-[#5B46F6]" />
              <span>마지막으로 본 시간 이후 등록/발견만 보기</span>
            </label>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => applyTimePreset(3)}
                className="min-h-[32px] rounded-lg bg-slate-100 px-2.5 text-[11px] font-semibold text-slate-700 hover:bg-[#F1EFFD] hover:text-[#5B46F6]"
              >
                최근 3시간
              </button>
              <button
                type="button"
                onClick={() => applyTimePreset(12)}
                className="min-h-[32px] rounded-lg bg-slate-100 px-2.5 text-[11px] font-semibold text-slate-700 hover:bg-[#F1EFFD] hover:text-[#5B46F6]"
              >
                오늘 중
              </button>
              <button
                type="button"
                onClick={() => applyTimePreset(48)}
                className="min-h-[32px] rounded-lg bg-slate-100 px-2.5 text-[11px] font-semibold text-slate-700 hover:bg-[#F1EFFD] hover:text-[#5B46F6]"
              >
                최근 이틀
              </button>
            </div>
          </div>

          {enableTimeFilter && (
            <div className="mt-3">
              <input
                type="datetime-local"
                value={afterEventTime}
                onChange={(e) => setAfterEventTime(e.target.value)}
                className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 text-sm text-slate-900 tabular-nums focus:border-[#5B46F6] focus:bg-white focus:outline-none sm:max-w-xs"
              />
            </div>
          )}
        </div>
      </div>

      {/* Matching Results */}
      <section className="space-y-3" aria-live="polite">
        <div className="flex items-center justify-between gap-2 px-1">
          <h3 className="text-sm font-bold text-slate-900">
            동선 매칭 결과{' '}
            <span className="ml-1 text-[#5B46F6] tabular-nums">{results.length}건</span>
          </h3>
          {selectedLocations.length > 0 && (
            <span className="truncate text-xs text-slate-500">
              {selectedLocations.map(getBuildingLabel).join(' → ')}
            </span>
          )}
        </div>

        {loading ? (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {[0, 1].map((idx) => (
              <div
                key={idx}
                className="h-32 animate-pulse rounded-2xl border border-slate-200/80 bg-white"
              />
            ))}
          </div>
        ) : errorMsg ? (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-center text-xs font-semibold text-rose-700">
            {errorMsg}
          </div>
        ) : results.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center">
            <p className="text-sm font-bold text-slate-800">
              선택한 동선과 조건에 일치하는 글이 없습니다
            </p>
            <p className="mt-1 text-xs text-slate-500">
              건물을 추가로 선택하거나 시간 조건을 넓혀서 다시 확인해 보세요.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {results.map((item) => (
              <ItemCard key={item.id} item={item} onSelect={onSelectItem} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
