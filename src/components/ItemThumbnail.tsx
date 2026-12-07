import { useEffect, useState } from 'react';
import { CreditCard, Package, Smartphone, Wallet } from 'lucide-react';
import { isSafeImageUrl } from '../lib/supabase';
import type { ItemCategory } from '../types/lostFound';

interface ItemThumbnailProps {
  photoUrl: string | null | undefined;
  title: string;
  category: ItemCategory;
  className?: string;
  iconSize?: number;
}

function CategoryGlyph({ category, size }: { category: ItemCategory; size: number }) {
  switch (category) {
    case '전자기기':
      return <Smartphone size={size} strokeWidth={1.75} />;
    case '학생증·카드':
      return <CreditCard size={size} strokeWidth={1.75} />;
    case '지갑':
      return <Wallet size={size} strokeWidth={1.75} />;
    default:
      return <Package size={size} strokeWidth={1.75} />;
  }
}

export function ItemThumbnail({
  photoUrl,
  title,
  category,
  className = '',
  iconSize = 26,
}: ItemThumbnailProps) {
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [photoUrl]);

  const canRenderImage = isSafeImageUrl(photoUrl) && !hasError;

  if (canRenderImage && photoUrl) {
    return (
      <div className={`relative overflow-hidden bg-slate-100 ${className}`}>
        <img
          src={photoUrl}
          alt={title}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setHasError(true)}
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`flex flex-col items-center justify-center gap-1 bg-gradient-to-br from-[#F1EFFD] to-[#EAE7FB] text-[#5B46F6]/75 ${className}`}
      aria-label={`${category} 기본 이미지`}
    >
      <CategoryGlyph category={category} size={iconSize} />
      <span className="text-[11px] font-medium text-[#5B46F6]/70">{category}</span>
    </div>
  );
}
