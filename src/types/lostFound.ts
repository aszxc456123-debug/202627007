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
  is_sample?: boolean;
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
  isDemo?: boolean;
  isPreview?: boolean;
}

export interface CampusBuildingInfo {
  id: string;
  label: string;
  shortLabel: string;
  code: string;
  aliases: string[];
}

export const INHA_CAMPUS_FACILITIES: readonly CampusBuildingInfo[] = [
  {
    id: '본관',
    label: '본관',
    shortLabel: '본관',
    code: '0',
    aliases: ['본관'],
  },
  {
    id: '1호관',
    label: '1호관',
    shortLabel: '1호관',
    code: '1',
    aliases: ['1호관'],
  },
  {
    id: '2호관',
    label: '2호관',
    shortLabel: '2호관',
    code: '2',
    aliases: ['2호관'],
  },
  {
    id: '3호관',
    label: '3호관',
    shortLabel: '3호관',
    code: '3',
    aliases: ['3호관'],
  },
  {
    id: '4호관',
    label: '4호관',
    shortLabel: '4호관',
    code: '4',
    aliases: ['4호관'],
  },
  {
    id: '5호관',
    label: '5호관',
    shortLabel: '5호관',
    code: '5',
    aliases: ['5호관'],
  },
  {
    id: '6호관',
    label: '6호관',
    shortLabel: '6호관',
    code: '6',
    aliases: ['6호관'],
  },
  {
    id: '7호관',
    label: '7호관 (도서관)',
    shortLabel: '7호관·도서관',
    code: '7',
    aliases: ['7호관', '도서관', '7호관 (도서관)', '7호관(도서관)'],
  },
  {
    id: '8호관',
    label: '8호관',
    shortLabel: '8호관',
    code: '8',
    aliases: ['8호관'],
  },
  {
    id: '9호관',
    label: '9호관',
    shortLabel: '9호관',
    code: '9',
    aliases: ['9호관'],
  },
  {
    id: '10호관',
    label: '10호관',
    shortLabel: '10호관',
    code: '10',
    aliases: ['10호관'],
  },
  {
    id: '11호관',
    label: '11호관 (종합실습관)',
    shortLabel: '11호관·실습',
    code: '11',
    aliases: ['11호관', '종합실습관', '종합관', '실습실', '11호관 (종합실습관)', '11호관(종합실습관)'],
  },
  {
    id: '생활관',
    label: '생활관 (다온관)',
    shortLabel: '생활관',
    code: '12',
    aliases: ['생활관', '생활관 (다온관)', '다온관'],
  },
  {
    id: '동아리관',
    label: '동아리관',
    shortLabel: '동아리관',
    code: '14',
    aliases: ['동아리관', '학생회관', '학생식당'],
  },
  {
    id: '운동장',
    label: '운동장',
    shortLabel: '운동장',
    code: '20',
    aliases: ['운동장', '운동장·정문', '테니스장', '농구장', '풋살경기장'],
  },
  {
    id: '정문',
    label: '정문',
    shortLabel: '정문',
    code: '21',
    aliases: ['정문', '운동장·정문'],
  },
  {
    id: '후문',
    label: '후문',
    shortLabel: '후문',
    code: '22',
    aliases: ['후문'],
  },
] as const;

export const CAMPUS_BUILDINGS: readonly string[] = INHA_CAMPUS_FACILITIES.map(
  (f) => f.id
);

const ALIAS_TO_CANONICAL = new Map<string, string>();
for (const facility of INHA_CAMPUS_FACILITIES) {
  ALIAS_TO_CANONICAL.set(facility.id, facility.id);
  ALIAS_TO_CANONICAL.set(facility.label, facility.id);
  for (const alias of facility.aliases) {
    if (!ALIAS_TO_CANONICAL.has(alias)) {
      ALIAS_TO_CANONICAL.set(alias, facility.id);
    }
  }
}

export function normalizeBuildingId(rawLocation: string): string {
  const trimmed = rawLocation.trim();
  return ALIAS_TO_CANONICAL.get(trimmed) ?? trimmed;
}

export function getBuildingLabel(idOrAlias: string): string {
  const canonical = normalizeBuildingId(idOrAlias);
  const found = INHA_CAMPUS_FACILITIES.find((f) => f.id === canonical);
  return found ? found.label : idOrAlias;
}

export function expandLocationAliases(selectedIds: string[]): string[] {
  const expanded = new Set<string>();
  for (const rawId of selectedIds) {
    const canonical = normalizeBuildingId(rawId);
    const facility = INHA_CAMPUS_FACILITIES.find((f) => f.id === canonical);
    if (facility) {
      expanded.add(facility.id);
      expanded.add(facility.label);
      for (const alias of facility.aliases) {
        expanded.add(alias);
      }
    } else {
      expanded.add(rawId);
    }
  }
  return Array.from(expanded);
}

export function doesItemMatchFacility(
  itemLocations: string[] | null | undefined,
  facilityId: string
): boolean {
  if (!itemLocations || itemLocations.length === 0) return false;
  const facility = INHA_CAMPUS_FACILITIES.find((f) => f.id === facilityId);
  if (!facility) return itemLocations.includes(facilityId);
  const aliasSet = new Set([facility.id, facility.label, ...facility.aliases]);
  return itemLocations.some((loc) => aliasSet.has(loc));
}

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
