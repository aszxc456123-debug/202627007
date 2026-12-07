import { MapPin, MessageCircle } from 'lucide-react';
import { formatRelativeTime, getBuildingLabel, type LostFoundItem } from '../types/lostFound';
import { ItemThumbnail } from './ItemThumbnail';

interface ItemCardProps {
  item: LostFoundItem;
  onSelect: (item: LostFoundItem) => void;
}

export function ItemCard({ item, onSelect }: ItemCardProps) {
  const isFound = item.post_type === 'found';
  const isReturned = item.status === 'returned';
  const locationsText =
    item.locations && item.locations.length > 0
      ? Array.from(new Set(item.locations.map(getBuildingLabel))).join(', ')
      : '교내';

  return (
    <button
      type="button"
      onClick={() => onSelect(item)}
      className="group flex w-full items-stretch gap-3.5 rounded-2xl border border-slate-200/80 bg-white p-3.5 text-left transition-all duration-150 hover:border-[#5B46F6]/45 hover:shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5B46F6] active:scale-[0.99]"
    >
      <ItemThumbnail
        photoUrl={item.photo_url}
        title={item.title}
        category={item.category}
        className="h-24 w-24 shrink-0 rounded-xl"
        iconSize={24}
      />

      <div className="flex min-w-0 flex-1 flex-col justify-between py-0.5">
        <div>
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
            <span className={`font-semibold ${isFound ? 'text-[#5B46F6]' : 'text-rose-600'}`}>
              {isFound ? '주웠어요' : '잃어버렸어요'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="truncate">{item.category}</span>
            <span aria-hidden="true">·</span>
            <span className={isReturned ? 'font-semibold text-emerald-700' : 'text-slate-600'}>
              {isReturned ? '반환 완료' : '주인 찾는 중'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="shrink-0 tabular-nums">{formatRelativeTime(item.event_time)}</span>
          </div>

          <h3 className="mt-1 truncate text-[15px] font-bold text-slate-900 group-hover:text-[#5B46F6]">
            {item.title}
          </h3>

          <div className="mt-1 flex items-center gap-1 text-xs text-slate-600">
            <MapPin size={13} className="shrink-0 text-slate-400" />
            <span className="truncate">
              {locationsText}
              {item.location_detail ? ` · ${item.location_detail}` : ''}
            </span>
          </div>
        </div>

        <div className="mt-2 flex items-center justify-between gap-2 text-xs text-slate-500">
          <span className="truncate">
            {item.author_nickname}
            {item.is_sample ? ' · 샘플' : ''}
            {item.storage_method ? ` · ${item.storage_method}` : ''}
          </span>
          <span className="inline-flex shrink-0 items-center gap-1 font-medium text-slate-600 tabular-nums">
            <MessageCircle size={13} className="text-[#5B46F6]" />
            확인 {item.claim_count ?? 0}
          </span>
        </div>
      </div>
    </button>
  );
}
