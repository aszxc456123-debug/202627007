export type ItemPostType = 'lost' | 'found';

export type ItemCategory = '전자기기' | '학생증·카드' | '지갑' | '기타';

export type ItemStatus = 'active' | 'returned';

export interface LostFoundItem {
  id: string;
  author_id: string;
  post_type: ItemPostType;
  title: string;
  category: ItemCategory;
  locations: string[];
  location_detail: string;
  event_time: string;
  photo_url: string | null;
  author_nickname: string;
  storage_method: string;
  description: string;
  claim_count: number;
  status: ItemStatus;
  returned_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface LostFoundClaim {
  id: string;
  item_id: string;
  claimer_id: string;
  claimer_nickname: string;
  secret_feature: string;
  created_at: string;
}

export interface ClaimWithItem extends LostFoundClaim {
  item: LostFoundItem | null;
}

export interface CampusUser {
  id: string;
  email: string;
  nickname: string;
  isPreview?: boolean;
  isGuest?: boolean;
}

export const CAMPUS_BUILDINGS: readonly string[] = [
  '도서관',
  '7호관',
  '학생회관',
  '본관',
  '4호관',
  '5호관',
  '2호관',
  '3호관',
  '종합실습관',
  '운동장·정문',
] as const;

export const ITEM_CATEGORIES: readonly ItemCategory[] = [
  '전자기기',
  '학생증·카드',
  '지갑',
  '기타',
] as const;

export const STORAGE_METHOD_PRESETS: readonly string[] = [
  '직접 보관 중',
  '7호관 학생회실 맡김',
  '도서관 안내데스크 보관',
  '본관 분실물센터 인계',
  '학과 사무실 보관',
] as const;

export function formatRelativeTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';

  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return '방금 전';
  if (diffMin < 60) return `${diffMin}분 전`;

  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour}시간 전`;

  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 7) return `${diffDay}일 전`;

  return date.toLocaleDateString('ko-KR', {
    month: 'short',
    day: 'numeric',
  });
}

export function formatDateTimeLabel(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleString('ko-KR', {
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function toDatetimeLocalValue(isoString?: string): string {
  const date = isoString ? new Date(isoString) : new Date();
  if (Number.isNaN(date.getTime())) return '';
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}
