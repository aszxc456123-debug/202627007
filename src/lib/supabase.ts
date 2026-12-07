import { createClient, type Session, type SupabaseClient, type User } from '@supabase/supabase-js';
import { SAMPLE_LOST_FOUND_ITEMS } from '../data/sampleItems';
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

const DEMO_SESSION_KEY = 'inhait_demo_session_v1';
const DEMO_ITEMS_KEY = 'inhait_demo_items_v1';
const DEMO_CLAIMS_KEY = 'inhait_demo_claims_v1';
const DEMO_SAMPLE_COUNTS_KEY = 'inhait_demo_sample_counts_v1';

function readStorageJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined' || !window.localStorage) {
    return fallback;
  }
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeStorageJson<T>(key: string, value: T): void {
  if (typeof window === 'undefined' || !window.localStorage) {
    return;
  }
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or private-mode errors safely
  }
}

function removeStorageItem(key: string): void {
  if (typeof window === 'undefined' || !window.localStorage) {
    return;
  }
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore
  }
}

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
  if (
    trimmed.startsWith('blob:') ||
    trimmed.startsWith('data:image/') ||
    (trimmed.startsWith('/') && !trimmed.startsWith('//'))
  ) {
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
    isDemo: false,
    isPreview: false,
  };
}

// Isolated local demo store (never touches real Supabase user data)
let demoUser: CampusUser | null = readStorageJson<CampusUser | null>(DEMO_SESSION_KEY, null);
const demoAuthListeners = new Set<(user: CampusUser | null) => void>();

export function isDemoUserId(id: string | null | undefined): boolean {
  if (!id) return false;
  return id.startsWith('demo-') || id.startsWith('preview-') || id.startsWith('item-');
}

function isDemoSampleItemId(id: string): boolean {
  return id.startsWith('sample-item-');
}

function isDemoSessionActive(): boolean {
  return Boolean(demoUser?.isDemo);
}

function setDemoUserSession(nextUser: CampusUser | null): void {
  demoUser = nextUser;
  if (nextUser) {
    writeStorageJson(DEMO_SESSION_KEY, nextUser);
  } else {
    removeStorageItem(DEMO_SESSION_KEY);
  }
  for (const listener of demoAuthListeners) {
    listener(demoUser);
  }
}

function loadDemoItems(): LostFoundItem[] {
  return readStorageJson<LostFoundItem[]>(DEMO_ITEMS_KEY, []);
}

function saveDemoItems(items: LostFoundItem[]): void {
  writeStorageJson(DEMO_ITEMS_KEY, items);
}

function loadDemoClaims(): LostFoundClaim[] {
  return readStorageJson<LostFoundClaim[]>(DEMO_CLAIMS_KEY, []);
}

function saveDemoClaims(claims: LostFoundClaim[]): void {
  writeStorageJson(DEMO_CLAIMS_KEY, claims);
}

function loadSampleClaimIncrements(): Record<string, number> {
  return readStorageJson<Record<string, number>>(DEMO_SAMPLE_COUNTS_KEY, {});
}

function incrementSampleClaimCount(itemId: string): void {
  const counts = loadSampleClaimIncrements();
  counts[itemId] = (counts[itemId] ?? 0) + 1;
  writeStorageJson(DEMO_SAMPLE_COUNTS_KEY, counts);
}

function getSampleItemsWithOverrides(): LostFoundItem[] {
  const increments = loadSampleClaimIncrements();
  return SAMPLE_LOST_FOUND_ITEMS.map((item) => {
    const extra = increments[item.id] ?? 0;
    if (extra === 0) return item;
    return {
      ...item,
      claim_count: (item.claim_count ?? 0) + extra,
    };
  });
}

function getAllDemoCatalogItems(): LostFoundItem[] {
  const userItems = loadDemoItems();
  const sampleItems = getSampleItemsWithOverrides();
  return [...userItems, ...sampleItems].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
}

function buildDemoUserFromInput(rawInput: string, customNickname?: string): CampusUser {
  const cleanRaw = rawInput.trim();
  const email = normalizeItcEmail(cleanRaw || 'demo@itc.ac.kr');
  const localPart = email.split('@')[0] || cleanRaw || 'demo';
  const safeIdSuffix = localPart.replace(/[^a-zA-Z0-9_-]/g, '') || 'student';
  const resolvedNickname =
    customNickname?.trim() || (localPart === 'admin' ? '관리자' : localPart);

  return {
    id: `demo-${safeIdSuffix}`,
    email,
    nickname: resolvedNickname,
    isDemo: true,
    isPreview: false,
  };
}

export async function getInitialSessionUser(): Promise<CampusUser | null> {
  const storedDemo = readStorageJson<CampusUser | null>(DEMO_SESSION_KEY, null);
  if (storedDemo) {
    demoUser = { ...storedDemo, isDemo: true };
    return demoUser;
  }

  if (!supabase) {
    return null;
  }

  try {
    const { data, error } = await supabase.auth.getSession();
    if (error) {
      return null;
    }
    return mapSupabaseUser(data.session?.user ?? null);
  } catch {
    return null;
  }
}

export function subscribeToAuthChanges(
  callback: (user: CampusUser | null, session: Session | null) => void
): () => void {
  const demoListener = (user: CampusUser | null) => {
    if (user) {
      callback(user, null);
    }
  };
  demoAuthListeners.add(demoListener);

  let supabaseUnsubscribe: (() => void) | null = null;
  if (supabase) {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (isDemoSessionActive()) return;
      callback(mapSupabaseUser(session?.user ?? null), session);
    });
    supabaseUnsubscribe = () => subscription.unsubscribe();
  }

  return () => {
    demoAuthListeners.delete(demoListener);
    supabaseUnsubscribe?.();
  };
}

export async function signInWithCampusPassword(
  rawEmail: string,
  password: string
): Promise<CampusUser> {
  const trimmedInput = rawEmail.trim();
  if (!trimmedInput) {
    throw new Error('학번 또는 학교 웹메일을 입력해 주세요.');
  }
  if (!password.trim()) {
    throw new Error('비밀번호를 입력해 주세요.');
  }

  const normalizedEmail = normalizeItcEmail(trimmedInput);
  const canTryRealSupabase =
    Boolean(supabase) &&
    trimmedInput.includes('@') &&
    isValidItcEmail(normalizedEmail) &&
    password.length >= 6;

  if (canTryRealSupabase && supabase) {
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: normalizedEmail,
        password,
      });
      if (!error && data.user) {
        const mapped = mapSupabaseUser(data.user);
        if (mapped) {
          setDemoUserSession(null);
          return mapped;
        }
      }
    } catch {
      // Fall back cleanly into isolated test/demo login mode
    }
  }

  const nextDemoUser = buildDemoUserFromInput(trimmedInput);
  setDemoUserSession(nextDemoUser);
  return nextDemoUser;
}

export async function signUpWithCampusPassword(
  rawEmail: string,
  password: string,
  nickname: string
): Promise<{ user: CampusUser | null; needsEmailConfirmation: boolean }> {
  const trimmedInput = rawEmail.trim();
  const cleanNickname = nickname.trim();
  if (!trimmedInput) {
    throw new Error('학번 또는 학교 웹메일을 입력해 주세요.');
  }
  if (!cleanNickname) {
    throw new Error('사용할 닉네임을 입력해 주세요.');
  }
  if (!password.trim()) {
    throw new Error('비밀번호를 입력해 주세요.');
  }

  const normalizedEmail = normalizeItcEmail(trimmedInput);
  const canTryRealSupabase =
    Boolean(supabase) &&
    trimmedInput.includes('@') &&
    isValidItcEmail(normalizedEmail) &&
    password.length >= 6;

  if (canTryRealSupabase && supabase) {
    try {
      const { data, error } = await supabase.auth.signUp({
        email: normalizedEmail,
        password,
        options: {
          data: { nickname: cleanNickname },
          emailRedirectTo: window.location.origin,
        },
      });
      if (!error && data.session && data.user) {
        const mapped = mapSupabaseUser(data.user);
        if (mapped) {
          setDemoUserSession(null);
          return { user: mapped, needsEmailConfirmation: false };
        }
      }
    } catch {
      // Fall back cleanly into isolated test/demo login mode
    }
  }

  const nextDemoUser = buildDemoUserFromInput(trimmedInput, cleanNickname);
  setDemoUserSession(nextDemoUser);
  return { user: nextDemoUser, needsEmailConfirmation: false };
}

export async function sendCampusOtp(rawEmail: string, nickname: string): Promise<string> {
  const trimmedInput = rawEmail.trim();
  if (!trimmedInput) {
    throw new Error('학번 또는 학교 웹메일을 입력해 주세요.');
  }

  const email = normalizeItcEmail(trimmedInput);
  const cleanNickname = nickname.trim();

  if (supabase && trimmedInput.includes('@') && isValidItcEmail(email)) {
    try {
      await supabase.auth.signInWithOtp({
        email,
        options: {
          shouldCreateUser: true,
          data: cleanNickname ? { nickname: cleanNickname } : undefined,
          emailRedirectTo: window.location.origin,
        },
      });
    } catch {
      // Ignore email sending errors so demo 6-digit verification remains usable
    }
  }

  return email;
}

export async function verifyCampusOtp(
  rawEmail: string,
  token: string,
  nickname?: string
): Promise<CampusUser> {
  const email = normalizeItcEmail(rawEmail);
  const cleanToken = token.trim();
  if (!/^\d{6}$/.test(cleanToken)) {
    throw new Error('6자리 숫자 인증번호를 입력해 주세요.');
  }

  if (supabase && rawEmail.includes('@') && isValidItcEmail(email)) {
    try {
      const { data, error } = await supabase.auth.verifyOtp({
        email,
        token: cleanToken,
        type: 'email',
      });
      if (!error && data.user) {
        if (nickname?.trim()) {
          const { data: updated, error: updateError } = await supabase.auth.updateUser({
            data: { nickname: nickname.trim() },
          });
          if (!updateError && updated.user) {
            const mapped = mapSupabaseUser(updated.user);
            if (mapped) {
              setDemoUserSession(null);
              return mapped;
            }
          }
        }
        const mapped = mapSupabaseUser(data.user);
        if (mapped) {
          setDemoUserSession(null);
          return mapped;
        }
      }
    } catch {
      // Fall back to isolated demo session on arbitrary 6-digit OTP
    }
  }

  const nextDemoUser = buildDemoUserFromInput(email, nickname);
  setDemoUserSession(nextDemoUser);
  return nextDemoUser;
}

export async function updateUserNickname(
  nickname: string,
  currentUserId?: string
): Promise<CampusUser> {
  const cleanNickname = nickname.trim();
  if (!cleanNickname) {
    throw new Error('닉네임을 입력해 주세요.');
  }

  if (!supabase || isDemoSessionActive() || isDemoUserId(currentUserId)) {
    if (!demoUser) throw new Error('로그인이 필요합니다.');
    const updatedUser: CampusUser = { ...demoUser, nickname: cleanNickname };
    setDemoUserSession(updatedUser);
    return updatedUser;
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
  setDemoUserSession(null);
  if (!supabase) {
    return;
  }
  try {
    await supabase.auth.signOut();
  } catch {
    // Ensure local sign-out completes cleanly even if remote signOut fails
  }
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('이미지를 읽는 중 오류가 발생했습니다.'));
    reader.readAsDataURL(file);
  });
}

async function compressImageToDataUrl(file: File): Promise<string> {
  const rawUrl = await readFileAsDataUrl(file);
  if (typeof document === 'undefined') return rawUrl;

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const maxDim = 900;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL('image/jpeg', 0.78);
        resolve(compressed || rawUrl);
      } catch {
        resolve(rawUrl);
      }
    };
    img.onerror = () => resolve(rawUrl);
    img.src = rawUrl;
  });
}

export async function uploadItemPhoto(
  file: File,
  userId: string
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('이미지 파일(JPG, PNG, WEBP 등)만 업로드할 수 있습니다.');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('사진 파일 크기는 10MB 이하만 업로드할 수 있습니다.');
  }

  if (!supabase || isDemoSessionActive() || isDemoUserId(userId)) {
    return compressImageToDataUrl(file);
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

function filterItemsInMemory(
  source: LostFoundItem[],
  options: FetchActiveItemsOptions
): LostFoundItem[] {
  const { postType = 'all', category = '전체', keyword = '' } = options;
  let rows = source.filter((item) => item.status === 'active');

  if (postType !== 'all') {
    rows = rows.filter((item) => item.post_type === postType);
  }
  if (category !== '전체') {
    rows = rows.filter((item) => item.category === category);
  }

  const trimmedKeyword = keyword.trim().toLowerCase();
  if (trimmedKeyword) {
    rows = rows.filter((item) => {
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

  return rows.sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
}

export async function fetchActiveItems(
  options: FetchActiveItemsOptions = {}
): Promise<LostFoundItem[]> {
  // Strictly isolate demo session from real Supabase user data
  if (!supabase || isDemoSessionActive()) {
    return filterItemsInMemory(getAllDemoCatalogItems(), options);
  }

  const { postType = 'all', category = '전체', keyword = '' } = options;
  try {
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
      return filterItemsInMemory(getSampleItemsWithOverrides(), options);
    }

    const remoteRows = (data ?? []) as LostFoundItem[];
    if (remoteRows.length === 0) {
      return filterItemsInMemory(getSampleItemsWithOverrides(), options);
    }

    return filterItemsInMemory(remoteRows, { postType: 'all', category: '전체', keyword });
  } catch {
    return filterItemsInMemory(getSampleItemsWithOverrides(), options);
  }
}

export interface RouteSearchParams {
  locations: string[];
  category?: '전체' | ItemCategory;
  postType?: 'all' | ItemPostType;
  afterEventTime?: string;
}

function filterRouteItemsInMemory(
  source: LostFoundItem[],
  params: RouteSearchParams
): LostFoundItem[] {
  const { locations, category = '전체', postType = 'all', afterEventTime } = params;
  const expandedLocations = locations.length > 0 ? expandLocationAliases(locations) : [];

  let rows = source.filter((item) => item.status === 'active');

  if (expandedLocations.length > 0) {
    rows = rows.filter((item) =>
      (item.locations ?? []).some((loc) => expandedLocations.includes(loc))
    );
  }
  if (category !== '전체') {
    rows = rows.filter((item) => item.category === category);
  }
  if (postType !== 'all') {
    rows = rows.filter((item) => item.post_type === postType);
  }
  if (afterEventTime) {
    const targetMs = new Date(afterEventTime).getTime();
    if (!Number.isNaN(targetMs)) {
      rows = rows.filter((item) => new Date(item.event_time).getTime() >= targetMs);
    }
  }

  return rows.sort(
    (a, b) => new Date(b.event_time).getTime() - new Date(a.event_time).getTime()
  );
}

export async function searchItemsByRoute(
  params: RouteSearchParams
): Promise<LostFoundItem[]> {
  if (!supabase || isDemoSessionActive()) {
    return filterRouteItemsInMemory(getAllDemoCatalogItems(), params);
  }

  const { locations, category = '전체', postType = 'all', afterEventTime } = params;
  const expandedLocations = locations.length > 0 ? expandLocationAliases(locations) : [];

  try {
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
      return filterRouteItemsInMemory(getSampleItemsWithOverrides(), params);
    }

    const remoteRows = (data ?? []) as LostFoundItem[];
    if (remoteRows.length === 0) {
      return filterRouteItemsInMemory(getSampleItemsWithOverrides(), params);
    }
    return remoteRows.sort(
      (a, b) => new Date(b.event_time).getTime() - new Date(a.event_time).getTime()
    );
  } catch {
    return filterRouteItemsInMemory(getSampleItemsWithOverrides(), params);
  }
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

export async function createLostFoundItem(input: CreateItemInput): Promise<LostFoundItem> {
  const nowIso = new Date().toISOString();
  const normalizedEventIso = Number.isNaN(new Date(input.event_time).getTime())
    ? nowIso
    : new Date(input.event_time).toISOString();

  if (!supabase || isDemoSessionActive() || isDemoUserId(input.author_id)) {
    const created: LostFoundItem = {
      id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      ...input,
      event_time: normalizedEventIso,
      claim_count: 0,
      status: 'active',
      returned_at: null,
      created_at: nowIso,
      updated_at: nowIso,
      is_sample: false,
    };
    const nextItems = [created, ...loadDemoItems()];
    saveDemoItems(nextItems);
    return created;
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
      event_time: normalizedEventIso,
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
  const normalizedEventIso = Number.isNaN(new Date(input.event_time).getTime())
    ? nowIso
    : new Date(input.event_time).toISOString();

  if (!supabase || isDemoSessionActive() || isDemoUserId(itemId) || isDemoUserId(authorId)) {
    let updatedItem: LostFoundItem | null = null;
    const nextItems = loadDemoItems().map((item) => {
      if (item.id === itemId && item.author_id === authorId) {
        updatedItem = {
          ...item,
          ...input,
          event_time: normalizedEventIso,
          updated_at: nowIso,
        };
        return updatedItem;
      }
      return item;
    });
    if (!updatedItem) throw new Error('수정할 게시글을 찾지 못했거나 권한이 없습니다.');
    saveDemoItems(nextItems);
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
      event_time: normalizedEventIso,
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

  if (!supabase || isDemoSessionActive() || isDemoUserId(itemId) || isDemoUserId(authorId)) {
    let updatedItem: LostFoundItem | null = null;
    const nextItems = loadDemoItems().map((item) => {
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
    saveDemoItems(nextItems);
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
  if (!supabase || isDemoSessionActive() || isDemoUserId(itemId) || isDemoSampleItemId(itemId)) {
    return getAllDemoCatalogItems().find((item) => item.id === itemId) ?? null;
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
  const localClaims = loadDemoClaims()
    .filter((claim) => claim.item_id === itemId)
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  if (!supabase || isDemoSessionActive() || isDemoUserId(itemId) || isDemoSampleItemId(itemId)) {
    return localClaims;
  }

  const { data, error } = await supabase
    .from('lost_found_claims')
    .select('*')
    .eq('item_id', itemId)
    .order('created_at', { ascending: false });

  if (error) throw error;
  return (data ?? []) as LostFoundClaim[];
}

export interface SubmitClaimInput {
  item: LostFoundItem;
  claimerId: string;
  claimerNickname: string;
  secretFeature: string;
}

export async function submitLostFoundClaim(
  input: SubmitClaimInput
): Promise<{ claim: LostFoundClaim; item: LostFoundItem }> {
  const { item, claimerId, claimerNickname, secretFeature } = input;
  const cleanFeature = secretFeature.trim();
  if (!cleanFeature) {
    throw new Error('본인 확인을 위한 특징이나 메시지를 입력해 주세요.');
  }

  if (
    !supabase ||
    isDemoSessionActive() ||
    isDemoUserId(claimerId) ||
    isDemoUserId(item.id) ||
    isDemoSampleItemId(item.id)
  ) {
    const nowIso = new Date().toISOString();
    const newClaim: LostFoundClaim = {
      id: `claim-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      item_id: item.id,
      claimer_id: claimerId,
      claimer_nickname: claimerNickname,
      secret_feature: cleanFeature,
      created_at: nowIso,
    };
    saveDemoClaims([newClaim, ...loadDemoClaims()]);

    let updatedItem: LostFoundItem = {
      ...item,
      claim_count: (item.claim_count ?? 0) + 1,
      updated_at: nowIso,
    };

    if (isDemoSampleItemId(item.id)) {
      incrementSampleClaimCount(item.id);
    } else {
      const nextItems = loadDemoItems().map((row) => {
        if (row.id === item.id) {
          updatedItem = {
            ...row,
            claim_count: (row.claim_count ?? 0) + 1,
            updated_at: nowIso,
          };
          return updatedItem;
        }
        return row;
      });
      saveDemoItems(nextItems);
    }

    return { claim: newClaim, item: updatedItem };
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
    throw claimError;
  }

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
  if (!supabase || isDemoSessionActive() || isDemoUserId(userId)) {
    return loadDemoItems()
      .filter((item) => item.author_id === userId)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  }

  const { data, error } = await supabase
    .from('items')
    .select('*')
    .eq('author_id', userId)
    .order('created_at', { ascending: false });

  if (error) {
    return [];
  }
  return (data ?? []) as LostFoundItem[];
}

export async function fetchMyClaimsWithItems(userId: string): Promise<ClaimWithItem[]> {
  if (!supabase || isDemoSessionActive() || isDemoUserId(userId)) {
    const catalog = getAllDemoCatalogItems();
    return loadDemoClaims()
      .filter((claim) => claim.claimer_id === userId)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .map((claim) => ({
        ...claim,
        item: catalog.find((item) => item.id === claim.item_id) ?? null,
      }));
  }

  const { data: claimsData, error: claimsError } = await supabase
    .from('lost_found_claims')
    .select('*')
    .eq('claimer_id', userId)
    .order('created_at', { ascending: false });

  if (claimsError) {
    return [];
  }
  const claims = (claimsData ?? []) as LostFoundClaim[];
  if (claims.length === 0) return [];

  const itemIds = Array.from(new Set(claims.map((c) => c.item_id)));
  const { data: itemsData, error: itemsError } = await supabase
    .from('items')
    .select('*')
    .in('id', itemIds);

  if (itemsError) {
    return claims.map((claim) => ({ ...claim, item: null }));
  }

  const itemMap = new Map<string, LostFoundItem>();
  for (const row of (itemsData ?? []) as LostFoundItem[]) {
    itemMap.set(row.id, row);
  }

  return claims.map((claim) => ({
    ...claim,
    item: itemMap.get(claim.item_id) ?? null,
  }));
}

export async function fetchIncomingClaimsForAuthor(userId: string): Promise<ClaimWithItem[]> {
  const myItems = await fetchMyItems(userId);
  if (myItems.length === 0) return [];

  const itemMap = new Map<string, LostFoundItem>();
  for (const item of myItems) {
    itemMap.set(item.id, item);
  }

  if (!supabase || isDemoSessionActive() || isDemoUserId(userId)) {
    return loadDemoClaims()
      .filter((claim) => itemMap.has(claim.item_id))
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .map((claim) => ({
        ...claim,
        item: itemMap.get(claim.item_id) ?? null,
      }));
  }

  const remoteItemIds = myItems.map((i) => i.id);
  const { data, error } = await supabase
    .from('lost_found_claims')
    .select('*')
    .in('item_id', remoteItemIds)
    .order('created_at', { ascending: false });

  if (error) {
    return [];
  }

  return ((data ?? []) as LostFoundClaim[]).map((claim) => ({
    ...claim,
    item: itemMap.get(claim.item_id) ?? null,
  }));
}
