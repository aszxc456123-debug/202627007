import { createClient, type Session, type SupabaseClient, type User } from '@supabase/supabase-js';
import {
  expandLocationAliases,
  type CampusUser,
  type ClaimWithItem,
  type ItemCategory,
  type ItemPostType,
  type LostFoundClaim,
  type LostFoundItem,
} from '../types/lostFound';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? '';
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ?? '';

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export const isSupabaseConfigured: boolean =
  Boolean(supabaseUrl) &&
  Boolean(supabaseAnonKey) &&
  supabaseUrl !== 'YOUR_SUPABASE_URL' &&
  supabaseAnonKey !== 'YOUR_SUPABASE_ANON_KEY' &&
  isValidHttpUrl(supabaseUrl);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

const BUCKET_NAME = 'lost-found-photos';
const ITC_DOMAIN = '@itc.ac.kr';

export function normalizeItcEmail(rawInput: string): string {
  const trimmed = rawInput.trim().toLowerCase();
  if (!trimmed) return '';
  return trimmed.includes('@') ? trimmed : `${trimmed}${ITC_DOMAIN}`;
}

export function isValidItcEmail(email: string): boolean {
  return /^[a-z0-9._-]+@itc\.ac\.kr$/i.test(email.trim());
}

export function isSafeImageUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (trimmed.startsWith('blob:') || trimmed.startsWith('data:image/')) {
    return true;
  }
  return isValidHttpUrl(trimmed);
}

export function mapSupabaseUser(user: User | null): CampusUser | null {
  if (!user) return null;
  const metaNickname =
    typeof user.user_metadata?.nickname === 'string'
      ? user.user_metadata.nickname.trim()
      : '';
  const fallbackNickname = user.email ? user.email.split('@')[0] : '인하학우';
  return {
    id: user.id,
    email: user.email ?? '',
    nickname: metaNickname || fallbackNickname,
    isPreview: false,
  };
}

// In-memory preview fallback strictly for use when VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY are not yet configured.
let previewUser: CampusUser | null = null;
let previewItems: LostFoundItem[] = [];
let previewClaims: LostFoundClaim[] = [];
const previewAuthListeners = new Set<(user: CampusUser | null) => void>();

function isLocalPreviewId(id: string): boolean {
  return id.startsWith('preview-') || id.startsWith('item-');
}

function notifyPreviewAuth(): void {
  for (const listener of previewAuthListeners) {
    listener(previewUser);
  }
}

export async function getInitialSessionUser(): Promise<CampusUser | null> {
  if (!supabase) {
    return previewUser;
  }
  const { data, error } = await supabase.auth.getSession();
  if (error) {
    throw error;
  }
  return mapSupabaseUser(data.session?.user ?? null);
}

export function subscribeToAuthChanges(
  callback: (user: CampusUser | null, session: Session | null) => void
): () => void {
  if (!supabase) {
    const listener = (user: CampusUser | null) => callback(user, null);
    previewAuthListeners.add(listener);
    return () => {
      previewAuthListeners.delete(listener);
    };
  }

  const {
    data: { subscription },
  } = supabase.auth.onAuthStateChange((_event, session) => {
    callback(mapSupabaseUser(session?.user ?? null), session);
  });

  return () => {
    subscription.unsubscribe();
  };
}

function formatKoreanAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('invalid login credentials')) {
    return '아이디(이메일) 또는 비밀번호가 일치하지 않습니다. Supabase Authentication → Users에 계정이 등록되어 있는지 확인해 주세요.';
  }
  if (lower.includes('email not confirmed')) {
    return '이메일 인증이 아직 완료되지 않았습니다. 메일함의 인증 링크를 누르거나 Supabase에서 Confirm email을 해제해 주세요.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return '인증 메일 발송 한도를 초과했습니다. 잠시 후 다시 시도하거나 Supabase Users에서 계정을 직접 추가해 주세요.';
  }
  return message;
}

export async function signInWithCampusPassword(
  rawEmail: string,
  password: string
): Promise<CampusUser> {
  const email = normalizeItcEmail(rawEmail);
  const isBasicEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  if (!isBasicEmail) {
    throw new Error('학번, admin 또는 @itc.ac.kr 이메일을 올바르게 입력해 주세요.');
  }
  if (password.length < 6) {
    throw new Error('비밀번호는 6자 이상 입력해 주세요.');
  }
  if (!supabase) {
    const localPart = email.split('@')[0];
    previewUser = {
      id: `preview-${localPart}`,
      email,
      nickname: localPart === 'admin' ? '관리자' : localPart,
      isPreview: true,
    };
    notifyPreviewAuth();
    return previewUser;
  }

  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });
  if (error) {
    throw new Error(formatKoreanAuthError(error.message));
  }
  const mapped = mapSupabaseUser(data.user);
  if (!mapped) throw new Error('로그인 사용자 정보를 불러오지 못했습니다.');
  return mapped;
}

export async function signUpWithCampusPassword(
  rawEmail: string,
  password: string,
  nickname: string
): Promise<{ user: CampusUser | null; needsEmailConfirmation: boolean }> {
  const email = normalizeItcEmail(rawEmail);
  const cleanNickname = nickname.trim();
  if (!isValidItcEmail(email)) {
    throw new Error('인하공전 웹메일(@itc.ac.kr) 또는 학번을 올바르게 입력해 주세요.');
  }
  if (!cleanNickname) {
    throw new Error('사용할 닉네임을 입력해 주세요.');
  }
  if (password.length < 6) {
    throw new Error('비밀번호는 6자 이상으로 입력해 주세요.');
  }

  if (!supabase) {
    previewUser = {
      id: `preview-${email.split('@')[0]}`,
      email,
      nickname: cleanNickname,
      isPreview: true,
    };
    notifyPreviewAuth();
    return { user: previewUser, needsEmailConfirmation: false };
  }

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        nickname: cleanNickname,
      },
      emailRedirectTo: window.location.origin,
    },
  });
  if (error) throw error;

  const hasSession = Boolean(data.session);
  return {
    user: hasSession ? mapSupabaseUser(data.user) : null,
    needsEmailConfirmation: !hasSession,
  };
}

export async function sendCampusOtp(rawEmail: string, nickname: string): Promise<string> {
  const email = normalizeItcEmail(rawEmail);
  const cleanNickname = nickname.trim();
  if (!isValidItcEmail(email)) {
    throw new Error('인하공전 웹메일(@itc.ac.kr) 또는 학번을 올바르게 입력해 주세요.');
  }
  if (!supabase) {
    return email;
  }

  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      shouldCreateUser: true,
      data: cleanNickname ? { nickname: cleanNickname } : undefined,
      emailRedirectTo: window.location.origin,
    },
  });
  if (error) throw error;
  return email;
}

export async function verifyCampusOtp(
  rawEmail: string,
  token: string,
  nickname?: string
): Promise<CampusUser> {
  const email = normalizeItcEmail(rawEmail);
  const cleanToken = token.trim();
  if (!isValidItcEmail(email)) {
    throw new Error('유효한 @itc.ac.kr 이메일이 아닙니다.');
  }
  if (!cleanToken) {
    throw new Error('이메일로 받은 인증번호를 입력해 주세요.');
  }

  if (!supabase) {
    previewUser = {
      id: `preview-${email.split('@')[0]}`,
      email,
      nickname: nickname?.trim() || email.split('@')[0],
      isPreview: true,
    };
    notifyPreviewAuth();
    return previewUser;
  }

  const { data, error } = await supabase.auth.verifyOtp({
    email,
    token: cleanToken,
    type: 'email',
  });
  if (error) throw error;

  if (nickname?.trim()) {
    const { data: updated, error: updateError } = await supabase.auth.updateUser({
      data: { nickname: nickname.trim() },
    });
    if (!updateError && updated.user) {
      const mapped = mapSupabaseUser(updated.user);
      if (mapped) return mapped;
    }
  }

  const mapped = mapSupabaseUser(data.user);
  if (!mapped) throw new Error('인증 후 사용자 정보를 확인하지 못했습니다.');
  return mapped;
}

export async function enterPreviewSession(
  rawEmail: string,
  nickname: string,
  isGuest = false
): Promise<CampusUser> {
  const email = normalizeItcEmail(rawEmail || 'guest@itc.ac.kr');
  previewUser = {
    id: `preview-${email.split('@')[0]}`,
    email,
    nickname: nickname.trim() || '인하방문자',
    isPreview: true,
    isGuest,
  };
  notifyPreviewAuth();
  return previewUser;
}

export async function enterGuestBrowseSession(): Promise<CampusUser> {
  if (supabase) {
    try {
      const { data, error } = await supabase.auth.signInAnonymously({
        options: {
          data: { nickname: '인하방문자' },
        },
      });
      if (!error && data.user) {
        const mapped = mapSupabaseUser(data.user);
        if (mapped) {
          return { ...mapped, nickname: mapped.nickname || '인하방문자', isGuest: true };
        }
      }
    } catch {
      // Anonymous sign-in disabled in Supabase; fall back cleanly to local browse session
    }
  }
  return enterPreviewSession('guest@itc.ac.kr', '인하방문자', true);
}

export async function updateUserNickname(nickname: string, currentUserId?: string): Promise<CampusUser> {
  const cleanNickname = nickname.trim();
  if (!cleanNickname) {
    throw new Error('닉네임을 입력해 주세요.');
  }

  if (!supabase || (currentUserId && isLocalPreviewId(currentUserId)) || previewUser) {
    if (!previewUser) throw new Error('로그인이 필요합니다.');
    previewUser = { ...previewUser, nickname: cleanNickname };
    notifyPreviewAuth();
    return previewUser;
  }

  const { data, error } = await supabase.auth.updateUser({
    data: { nickname: cleanNickname },
  });
  if (error) throw error;
  const mapped = mapSupabaseUser(data.user);
  if (!mapped) throw new Error('프로필 업데이트에 실패했습니다.');
  return mapped;
}

export async function signOutCampusUser(): Promise<void> {
  if (previewUser) {
    previewUser = null;
    notifyPreviewAuth();
  }
  if (!supabase) {
    return;
  }
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('이미지를 읽는 중 오류가 발생했습니다.'));
    reader.readAsDataURL(file);
  });
}

export async function uploadItemPhoto(
  file: File,
  userId: string,
  allowGuestFallback = false
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('이미지 파일(JPG, PNG, WEBP 등)만 업로드할 수 있습니다.');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('사진 파일 크기는 10MB 이하만 업로드할 수 있습니다.');
  }

  if (!supabase || isLocalPreviewId(userId)) {
    return readFileAsDataUrl(file);
  }

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const filePath = `${userId}/${Date.now()}_${safeName}`;

  const { error: uploadError } = await supabase.storage
    .from(BUCKET_NAME)
    .upload(filePath, file, {
      cacheControl: '3600',
      upsert: false,
    });

  if (uploadError) {
    if (allowGuestFallback) {
      return readFileAsDataUrl(file);
    }
    throw uploadError;
  }

  const { data } = supabase.storage.from(BUCKET_NAME).getPublicUrl(filePath);
  if (!data?.publicUrl) {
    throw new Error('업로드된 사진의 공개 URL을 가져오지 못했습니다.');
  }
  return data.publicUrl;
}

export interface FetchActiveItemsOptions {
  postType?: 'all' | ItemPostType;
  category?: '전체' | ItemCategory;
  keyword?: string;
}

export async function fetchActiveItems(
  options: FetchActiveItemsOptions = {}
): Promise<LostFoundItem[]> {
  const { postType = 'all', category = '전체', keyword = '' } = options;

  let localRows = previewItems.filter((item) => item.status === 'active');
  if (postType !== 'all') {
    localRows = localRows.filter((item) => item.post_type === postType);
  }
  if (category !== '전체') {
    localRows = localRows.filter((item) => item.category === category);
  }

  let remoteRows: LostFoundItem[] = [];
  if (supabase) {
    let query = supabase
      .from('items')
      .select('*')
      .eq('status', 'active')
      .order('created_at', { ascending: false });

    if (postType !== 'all') {
      query = query.eq('post_type', postType);
    }
    if (category !== '전체') {
      query = query.eq('category', category);
    }

    const { data, error } = await query;
    if (error) {
      if (localRows.length === 0) throw error;
    } else {
      remoteRows = (data ?? []) as LostFoundItem[];
    }
  }

  const rows = [...localRows, ...remoteRows].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );

  const trimmedKeyword = keyword.trim().toLowerCase();
  if (!trimmedKeyword) return rows;

  return rows.filter((item) => {
    const haystack = [
      item.title,
      item.location_detail,
      item.description,
      item.author_nickname,
      item.category,
      ...(item.locations ?? []),
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(trimmedKeyword);
  });
}

export interface RouteSearchParams {
  locations: string[];
  category?: '전체' | ItemCategory;
  postType?: 'all' | ItemPostType;
  afterEventTime?: string;
}

export async function searchItemsByRoute(
  params: RouteSearchParams
): Promise<LostFoundItem[]> {
  const { locations, category = '전체', postType = 'all', afterEventTime } = params;
  const expandedLocations = locations.length > 0 ? expandLocationAliases(locations) : [];

  let localRows = previewItems.filter((item) => item.status === 'active');
  if (expandedLocations.length > 0) {
    localRows = localRows.filter((item) =>
      (item.locations ?? []).some((loc) => expandedLocations.includes(loc))
    );
  }
  if (category !== '전체') {
    localRows = localRows.filter((item) => item.category === category);
  }
  if (postType !== 'all') {
    localRows = localRows.filter((item) => item.post_type === postType);
  }
  if (afterEventTime) {
    const targetMs = new Date(afterEventTime).getTime();
    if (!Number.isNaN(targetMs)) {
      localRows = localRows.filter((item) => new Date(item.event_time).getTime() >= targetMs);
    }
  }

  let remoteRows: LostFoundItem[] = [];
  if (supabase) {
    let query = supabase
      .from('items')
      .select('*')
      .eq('status', 'active')
      .order('event_time', { ascending: false });

    if (expandedLocations.length > 0) {
      query = query.overlaps('locations', expandedLocations);
    }
    if (category !== '전체') {
      query = query.eq('category', category);
    }
    if (postType !== 'all') {
      query = query.eq('post_type', postType);
    }
    if (afterEventTime) {
      const parsed = new Date(afterEventTime);
      if (!Number.isNaN(parsed.getTime())) {
        query = query.gte('event_time', parsed.toISOString());
      }
    }

    const { data, error } = await query;
    if (error) {
      if (localRows.length === 0) throw error;
    } else {
      remoteRows = (data ?? []) as LostFoundItem[];
    }
  }

  return [...localRows, ...remoteRows].sort(
    (a, b) => new Date(b.event_time).getTime() - new Date(a.event_time).getTime()
  );
}

export interface CreateItemInput {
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
}

export async function createLostFoundItem(
  input: CreateItemInput,
  allowGuestFallback = false
): Promise<LostFoundItem> {
  const nowIso = new Date().toISOString();

  const createLocalItem = (): LostFoundItem => {
    const created: LostFoundItem = {
      id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      ...input,
      claim_count: 0,
      status: 'active',
      returned_at: null,
      created_at: nowIso,
      updated_at: nowIso,
    };
    previewItems = [created, ...previewItems];
    return created;
  };

  if (!supabase || isLocalPreviewId(input.author_id)) {
    return createLocalItem();
  }

  const { data, error } = await supabase
    .from('items')
    .insert({
      author_id: input.author_id,
      post_type: input.post_type,
      title: input.title,
      category: input.category,
      locations: input.locations,
      location_detail: input.location_detail,
      event_time: new Date(input.event_time).toISOString(),
      photo_url: input.photo_url,
      author_nickname: input.author_nickname,
      storage_method: input.storage_method,
      description: input.description,
      claim_count: 0,
      status: 'active',
      returned_at: null,
    })
    .select()
    .single();

  if (error) {
    if (allowGuestFallback) {
      return createLocalItem();
    }
    throw error;
  }
  return data as LostFoundItem;
}

export interface UpdateItemInput {
  post_type: ItemPostType;
  title: string;
  category: ItemCategory;
  locations: string[];
  location_detail: string;
  event_time: string;
  photo_url: string | null;
  storage_method: string;
  description: string;
}

export async function updateLostFoundItem(
  itemId: string,
  authorId: string,
  input: UpdateItemInput
): Promise<LostFoundItem> {
  const nowIso = new Date().toISOString();

  if (!supabase || isLocalPreviewId(itemId) || isLocalPreviewId(authorId)) {
    let updatedItem: LostFoundItem | null = null;
    previewItems = previewItems.map((item) => {
      if (item.id === itemId && item.author_id === authorId) {
        updatedItem = {
          ...item,
          ...input,
          updated_at: nowIso,
        };
        return updatedItem;
      }
      return item;
    });
    if (!updatedItem) throw new Error('수정할 게시글을 찾지 못했거나 권한이 없습니다.');
    return updatedItem;
  }

  const { data, error } = await supabase
    .from('items')
    .update({
      post_type: input.post_type,
      title: input.title,
      category: input.category,
      locations: input.locations,
      location_detail: input.location_detail,
      event_time: new Date(input.event_time).toISOString(),
      photo_url: input.photo_url,
      storage_method: input.storage_method,
      description: input.description,
      updated_at: nowIso,
    })
    .eq('id', itemId)
    .eq('author_id', authorId)
    .select()
    .single();

  if (error) throw error;
  return data as LostFoundItem;
}

export async function markItemReturned(
  itemId: string,
  authorId: string
): Promise<LostFoundItem> {
  const nowIso = new Date().toISOString();

  if (!supabase || isLocalPreviewId(itemId) || isLocalPreviewId(authorId)) {
    let updatedItem: LostFoundItem | null = null;
    previewItems = previewItems.map((item) => {
      if (item.id === itemId && item.author_id === authorId) {
        updatedItem = {
          ...item,
          status: 'returned',
          returned_at: nowIso,
          updated_at: nowIso,
        };
        return updatedItem;
      }
      return item;
    });
    if (!updatedItem) throw new Error('반환 처리 권한이 없거나 게시글을 찾지 못했습니다.');
    return updatedItem;
  }

  const { data, error } = await supabase
    .from('items')
    .update({
      status: 'returned',
      returned_at: nowIso,
      updated_at: nowIso,
    })
    .eq('id', itemId)
    .eq('author_id', authorId)
    .select()
    .single();

  if (error) throw error;
  return data as LostFoundItem;
}

export async function fetchItemById(itemId: string): Promise<LostFoundItem | null> {
  if (!supabase || isLocalPreviewId(itemId)) {
    return previewItems.find((item) => item.id === itemId) ?? null;
  }
  const { data, error } = await supabase
    .from('items')
    .select('*')
    .eq('id', itemId)
    .maybeSingle();
  if (error) throw error;
  return (data as LostFoundItem | null) ?? null;
}

export async function fetchClaimsForItem(itemId: string): Promise<LostFoundClaim[]> {
  const localClaims = previewClaims
    .filter((claim) => claim.item_id === itemId)
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  if (!supabase || isLocalPreviewId(itemId)) {
    return localClaims;
  }

  const { data, error } = await supabase
    .from('lost_found_claims')
    .select('*')
    .eq('item_id', itemId)
    .order('created_at', { ascending: false });

  if (error) throw error;
  return [...localClaims, ...((data ?? []) as LostFoundClaim[])];
}

export interface SubmitClaimInput {
  item: LostFoundItem;
  claimerId: string;
  claimerNickname: string;
  secretFeature: string;
}

export async function submitLostFoundClaim(
  input: SubmitClaimInput,
  allowGuestFallback = false
): Promise<{ claim: LostFoundClaim; item: LostFoundItem }> {
  const { item, claimerId, claimerNickname, secretFeature } = input;
  const cleanFeature = secretFeature.trim();
  if (!cleanFeature) {
    throw new Error('본인 확인을 위한 특징이나 메시지를 입력해 주세요.');
  }

  const createLocalClaim = (): { claim: LostFoundClaim; item: LostFoundItem } => {
    const newClaim: LostFoundClaim = {
      id: `claim-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      item_id: item.id,
      claimer_id: claimerId,
      claimer_nickname: claimerNickname,
      secret_feature: cleanFeature,
      created_at: new Date().toISOString(),
    };
    previewClaims = [newClaim, ...previewClaims];
    let updatedItem = item;
    previewItems = previewItems.map((row) => {
      if (row.id === item.id) {
        updatedItem = {
          ...row,
          claim_count: (row.claim_count ?? 0) + 1,
          updated_at: new Date().toISOString(),
        };
        return updatedItem;
      }
      return row;
    });
    return { claim: newClaim, item: updatedItem };
  };

  if (!supabase || isLocalPreviewId(claimerId) || isLocalPreviewId(item.id)) {
    return createLocalClaim();
  }

  const previousClaimCount = item.claim_count ?? 0;

  const { data: claimData, error: claimError } = await supabase
    .from('lost_found_claims')
    .insert({
      item_id: item.id,
      claimer_id: claimerId,
      claimer_nickname: claimerNickname,
      secret_feature: cleanFeature,
    })
    .select()
    .single();

  if (claimError) {
    if (allowGuestFallback) {
      return createLocalClaim();
    }
    throw claimError;
  }

  // Check if a DB trigger already incremented claim_count; if not, increment via update.
  let latestItem = await fetchItemById(item.id);
  if (latestItem && (latestItem.claim_count ?? 0) <= previousClaimCount) {
    const { data: updatedData, error: updateError } = await supabase
      .from('items')
      .update({
        claim_count: previousClaimCount + 1,
        updated_at: new Date().toISOString(),
      })
      .eq('id', item.id)
      .select()
      .maybeSingle();

    if (!updateError && updatedData) {
      latestItem = updatedData as LostFoundItem;
    } else {
      latestItem = {
        ...latestItem,
        claim_count: Math.max(latestItem.claim_count ?? 0, previousClaimCount + 1),
      };
    }
  }

  return {
    claim: claimData as LostFoundClaim,
    item: latestItem ?? {
      ...item,
      claim_count: previousClaimCount + 1,
    },
  };
}

export async function fetchMyItems(userId: string): Promise<LostFoundItem[]> {
  const localMyItems = previewItems
    .filter((item) => item.author_id === userId)
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  if (!supabase || isLocalPreviewId(userId)) {
    return localMyItems;
  }

  const { data, error } = await supabase
    .from('items')
    .select('*')
    .eq('author_id', userId)
    .order('created_at', { ascending: false });

  if (error) {
    if (localMyItems.length > 0) return localMyItems;
    throw error;
  }
  return [...localMyItems, ...((data ?? []) as LostFoundItem[])];
}

export async function fetchMyClaimsWithItems(userId: string): Promise<ClaimWithItem[]> {
  const localMyClaims = previewClaims
    .filter((claim) => claim.claimer_id === userId)
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .map((claim) => ({
      ...claim,
      item: previewItems.find((item) => item.id === claim.item_id) ?? null,
    }));

  if (!supabase || isLocalPreviewId(userId)) {
    return localMyClaims;
  }

  const { data: claimsData, error: claimsError } = await supabase
    .from('lost_found_claims')
    .select('*')
    .eq('claimer_id', userId)
    .order('created_at', { ascending: false });

  if (claimsError) {
    if (localMyClaims.length > 0) return localMyClaims;
    throw claimsError;
  }
  const claims = (claimsData ?? []) as LostFoundClaim[];
  if (claims.length === 0) return localMyClaims;

  const itemIds = Array.from(new Set(claims.map((c) => c.item_id)));
  const { data: itemsData, error: itemsError } = await supabase
    .from('items')
    .select('*')
    .in('id', itemIds);

  if (itemsError) throw itemsError;
  const itemMap = new Map<string, LostFoundItem>();
  for (const row of (itemsData ?? []) as LostFoundItem[]) {
    itemMap.set(row.id, row);
  }

  const remoteMyClaims = claims.map((claim) => ({
    ...claim,
    item: itemMap.get(claim.item_id) ?? null,
  }));

  return [...localMyClaims, ...remoteMyClaims];
}

export async function fetchIncomingClaimsForAuthor(userId: string): Promise<ClaimWithItem[]> {
  const myItems = await fetchMyItems(userId);
  if (myItems.length === 0) return [];

  const itemMap = new Map<string, LostFoundItem>();
  for (const item of myItems) {
    itemMap.set(item.id, item);
  }

  const localIncoming = previewClaims
    .filter((claim) => itemMap.has(claim.item_id))
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .map((claim) => ({
      ...claim,
      item: itemMap.get(claim.item_id) ?? null,
    }));

  const remoteItemIds = myItems.filter((i) => !isLocalPreviewId(i.id)).map((i) => i.id);

  if (!supabase || isLocalPreviewId(userId) || remoteItemIds.length === 0) {
    return localIncoming;
  }

  const { data, error } = await supabase
    .from('lost_found_claims')
    .select('*')
    .in('item_id', remoteItemIds)
    .order('created_at', { ascending: false });

  if (error) {
    if (localIncoming.length > 0) return localIncoming;
    throw error;
  }

  const remoteIncoming = ((data ?? []) as LostFoundClaim[]).map((claim) => ({
    ...claim,
    item: itemMap.get(claim.item_id) ?? null,
  }));

  return [...localIncoming, ...remoteIncoming];
}
