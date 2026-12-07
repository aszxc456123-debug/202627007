import { useEffect, useState, type FormEvent } from 'react';
import { Check, CheckCircle2, Edit2, LogOut, ShieldCheck } from 'lucide-react';
import {
  fetchMyClaimsWithItems,
  fetchMyItems,
  signOutCampusUser,
  updateUserNickname,
} from '../lib/supabase';
import {
  formatDateTimeLabel,
  formatRelativeTime,
  type CampusUser,
  type ClaimWithItem,
  type LostFoundItem,
} from '../types/lostFound';
import { ItemCard } from './ItemCard';
import { ItemThumbnail } from './ItemThumbnail';

interface MyActivityTabProps {
  user: CampusUser;
  refreshTrigger: number;
  onUserUpdated: (user: CampusUser) => void;
  onSignedOut: () => void;
  onSelectItem: (item: LostFoundItem) => void;
  onToast: (message: string) => void;
}

export function MyActivityTab({
  user,
  refreshTrigger,
  onUserUpdated,
  onSignedOut,
  onSelectItem,
  onToast,
}: MyActivityTabProps) {
  const [subTab, setSubTab] = useState<'posts' | 'returned' | 'claims'>('posts');
  const [myItems, setMyItems] = useState<LostFoundItem[]>([]);
  const [myClaims, setMyClaims] = useState<ClaimWithItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [editingNickname, setEditingNickname] = useState(false);
  const [nicknameInput, setNicknameInput] = useState(user.nickname);
  const [savingNickname, setSavingNickname] = useState(false);

  useEffect(() => {
    setNicknameInput(user.nickname);
  }, [user.nickname]);

  useEffect(() => {
    let active = true;
    const loadActivity = async () => {
      setLoading(true);
      try {
        const [itemsRows, claimsRows] = await Promise.all([
          fetchMyItems(user.id),
          fetchMyClaimsWithItems(user.id),
        ]);
        if (active) {
          setMyItems(itemsRows);
          setMyClaims(claimsRows);
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    loadActivity();
    return () => {
      active = false;
    };
  }, [user.id, refreshTrigger]);

  const activePosts = myItems.filter((item) => item.status === 'active');
  const returnedPosts = myItems.filter((item) => item.status === 'returned');

  const handleSaveNickname = async (e: FormEvent) => {
    e.preventDefault();
    if (!nicknameInput.trim()) return;
    setSavingNickname(true);
    try {
      const updated = await updateUserNickname(nicknameInput.trim(), user.id);
      onUserUpdated(updated);
      setEditingNickname(false);
      onToast('닉네임을 변경했습니다.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : '닉네임 변경에 실패했습니다.');
    } finally {
      setSavingNickname(false);
    }
  };

  const handleLogout = async () => {
    await signOutCampusUser();
    onSignedOut();
  };

  return (
    <div className="space-y-5">
      {/* Profile Card */}
      <section className="rounded-3xl border border-slate-200/80 bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#F1EFFD] text-lg font-extrabold text-[#5B46F6]">
              {user.nickname.slice(0, 1)}
            </div>
            <div>
              {editingNickname ? (
                <form onSubmit={handleSaveNickname} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={nicknameInput}
                    onChange={(e) => setNicknameInput(e.target.value)}
                    maxLength={20}
                    className="h-9 w-36 rounded-lg border border-[#5B46F6] px-2.5 text-sm font-bold text-slate-900 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={savingNickname}
                    className="flex h-9 items-center gap-1 rounded-lg bg-[#5B46F6] px-2.5 text-xs font-semibold text-white"
                  >
                    <Check size={14} />
                    <span>저장</span>
                  </button>
                </form>
              ) : (
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-bold text-slate-900">{user.nickname}</h2>
                  <button
                    type="button"
                    onClick={() => setEditingNickname(true)}
                    aria-label="닉네임 수정"
                    className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  >
                    <Edit2 size={13} />
                  </button>
                </div>
              )}
              <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                <ShieldCheck size={13} className="text-[#5B46F6]" />
                <span>
                  {user.email}
                  {user.isDemo ? ' · 테스트 로그인' : ''}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 hover:text-slate-900"
          >
            <LogOut size={14} />
            <span>로그아웃</span>
          </button>
        </div>

        {/* Summary Metrics */}
        <div className="mt-5 grid grid-cols-3 gap-2.5 border-t border-slate-100 pt-4">
          <div className="rounded-2xl bg-slate-50 p-3 text-center">
            <p className="text-[11px] font-medium text-slate-500">진행 중 글</p>
            <p className="mt-1 text-xl font-extrabold text-slate-900 tabular-nums">
              {activePosts.length}
            </p>
          </div>
          <div className="rounded-2xl bg-[#F1EFFD] p-3 text-center">
            <p className="text-[11px] font-medium text-[#4A35E0]">반환 완료</p>
            <p className="mt-1 text-xl font-extrabold text-[#5B46F6] tabular-nums">
              {returnedPosts.length}
            </p>
          </div>
          <div className="rounded-2xl bg-slate-50 p-3 text-center">
            <p className="text-[11px] font-medium text-slate-500">내 확인 요청</p>
            <p className="mt-1 text-xl font-extrabold text-slate-900 tabular-nums">
              {myClaims.length}
            </p>
          </div>
        </div>
      </section>

      {/* Activity Tabs */}
      <div className="inline-grid w-full grid-cols-3 gap-1 rounded-xl bg-slate-200/70 p-1 sm:w-auto">
        <button
          type="button"
          onClick={() => setSubTab('posts')}
          className={`min-h-[40px] rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap tabular-nums ${
            subTab === 'posts'
              ? 'bg-white text-[#5B46F6] shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          내가 쓴 글 {myItems.length}
        </button>
        <button
          type="button"
          onClick={() => setSubTab('returned')}
          className={`min-h-[40px] rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap tabular-nums ${
            subTab === 'returned'
              ? 'bg-white text-[#5B46F6] shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          반환 완료 기록 {returnedPosts.length}
        </button>
        <button
          type="button"
          onClick={() => setSubTab('claims')}
          className={`min-h-[40px] rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap tabular-nums ${
            subTab === 'claims'
              ? 'bg-white text-[#5B46F6] shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          내 확인 요청 {myClaims.length}
        </button>
      </div>

      {/* Tab Content */}
      {loading ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {[0, 1].map((idx) => (
            <div
              key={idx}
              className="h-28 animate-pulse rounded-2xl border border-slate-200/80 bg-white"
            />
          ))}
        </div>
      ) : subTab === 'posts' ? (
        myItems.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center text-xs text-slate-500">
            아직 등록한 분실물 · 습득물 게시글이 없습니다.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {myItems.map((item) => (
              <div key={item.id} className="relative">
                {item.status === 'returned' ? (
                  <button
                    type="button"
                    onClick={() => onSelectItem(item)}
                    className="flex w-full items-center gap-3.5 rounded-2xl border border-emerald-200/80 bg-white p-3.5 text-left transition-colors hover:border-emerald-400"
                  >
                    <ItemThumbnail
                      photoUrl={item.photo_url}
                      title={item.title}
                      category={item.category}
                      className="h-20 w-20 shrink-0 rounded-xl opacity-80"
                      iconSize={22}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 text-xs text-emerald-700">
                        <CheckCircle2 size={13} />
                        <span className="font-bold">반환 완료</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {item.returned_at
                            ? formatRelativeTime(item.returned_at)
                            : formatRelativeTime(item.updated_at)}
                        </span>
                      </div>
                      <h3 className="mt-1 truncate text-sm font-bold text-slate-900">
                        {item.title}
                      </h3>
                      <p className="mt-1 truncate text-xs text-slate-500">
                        {item.locations?.join(', ')} · {item.location_detail}
                      </p>
                    </div>
                  </button>
                ) : (
                  <ItemCard item={item} onSelect={onSelectItem} />
                )}
              </div>
            ))}
          </div>
        )
      ) : subTab === 'returned' ? (
        returnedPosts.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center text-xs text-slate-500">
            아직 반환 완료 처리된 기록이 없습니다. 상세 화면에서 ‘반환 완료’를 누르면 이곳에 기록됩니다.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {returnedPosts.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectItem(item)}
                className="flex w-full items-center gap-3.5 rounded-2xl border border-emerald-200 bg-white p-3.5 text-left transition-colors hover:border-emerald-400"
              >
                <ItemThumbnail
                  photoUrl={item.photo_url}
                  title={item.title}
                  category={item.category}
                  className="h-20 w-20 shrink-0 rounded-xl"
                  iconSize={22}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                    <CheckCircle2 size={14} />
                    <span>반환 완료</span>
                  </div>
                  <h3 className="mt-1 truncate text-sm font-bold text-slate-900">
                    {item.title}
                  </h3>
                  <p className="mt-1 text-xs text-slate-500 tabular-nums">
                    반환 일시: {item.returned_at ? formatDateTimeLabel(item.returned_at) : '-'}
                  </p>
                </div>
              </button>
            ))}
          </div>
        )
      ) : myClaims.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center text-xs text-slate-500">
          아직 ‘제 물건 같아요’ 확인 요청을 보낸 내역이 없습니다.
        </div>
      ) : (
        <div className="space-y-2.5">
          {myClaims.map((claim) => (
            <button
              key={claim.id}
              type="button"
              onClick={() => claim.item && onSelectItem(claim.item)}
              disabled={!claim.item}
              className="flex w-full items-center gap-3.5 rounded-2xl border border-slate-200/80 bg-white p-3.5 text-left transition-colors hover:border-[#5B46F6]/40 disabled:cursor-default"
            >
              <ItemThumbnail
                photoUrl={claim.item?.photo_url}
                title={claim.item?.title ?? '분실물'}
                category={claim.item?.category ?? '기타'}
                className="h-16 w-16 shrink-0 rounded-xl"
                iconSize={20}
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                  <span className="font-semibold text-[#5B46F6]">
                    {claim.item?.status === 'returned' ? '반환 완료됨' : '확인 요청 진행 중'}
                  </span>
                  <span className="tabular-nums">{formatRelativeTime(claim.created_at)}</span>
                </div>
                <p className="mt-0.5 truncate text-sm font-bold text-slate-900">
                  {claim.item?.title ?? '게시글을 확인할 수 없습니다'}
                </p>
                <p className="mt-1 line-clamp-1 text-xs text-slate-600">
                  보낸 특징: {claim.secret_feature}
                </p>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
