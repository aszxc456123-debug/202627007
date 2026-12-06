import { useEffect, useState, type FormEvent } from 'react';
import { ArrowRight, MessageSquare, Send } from 'lucide-react';
import {
  fetchIncomingClaimsForAuthor,
  fetchMyClaimsWithItems,
  submitLostFoundClaim,
} from '../lib/supabase';
import {
  formatRelativeTime,
  type CampusUser,
  type ClaimWithItem,
  type LostFoundItem,
} from '../types/lostFound';
import { ItemThumbnail } from './ItemThumbnail';

interface ChatTabProps {
  user: CampusUser;
  refreshTrigger: number;
  onSelectItem: (item: LostFoundItem) => void;
  onToast: (message: string) => void;
}

export function ChatTab({
  user,
  refreshTrigger,
  onSelectItem,
  onToast,
}: ChatTabProps) {
  const [box, setBox] = useState<'incoming' | 'sent'>('incoming');
  const [incoming, setIncoming] = useState<ClaimWithItem[]>([]);
  const [sent, setSent] = useState<ClaimWithItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedThread, setSelectedThread] = useState<ClaimWithItem | null>(null);
  const [followUpText, setFollowUpText] = useState('');
  const [sending, setSending] = useState(false);

  const loadThreads = async () => {
    setLoading(true);
    try {
      const [incomingRows, sentRows] = await Promise.all([
        fetchIncomingClaimsForAuthor(user.id),
        fetchMyClaimsWithItems(user.id),
      ]);
      setIncoming(incomingRows);
      setSent(sentRows);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadThreads();
  }, [user.id, refreshTrigger]);

  const activeList = box === 'incoming' ? incoming : sent;

  const handleFollowUpSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedThread?.item || !followUpText.trim()) return;
    setSending(true);
    try {
      const result = await submitLostFoundClaim(
        {
          item: selectedThread.item,
          claimerId: user.id,
          claimerNickname: user.nickname,
          secretFeature: followUpText.trim(),
        },
        Boolean(user.isGuest)
      );
      setFollowUpText('');
      onToast('추가 확인 메시지를 전송했습니다.');
      await loadThreads();
      setSelectedThread({
        ...result.claim,
        item: result.item,
      });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">분실물 확인 채팅</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            ‘제 물건 같아요’ 확인 요청 내역으로 주인 확인과 인계 장소를 조율하세요.
          </p>
        </div>

        <div className="inline-grid grid-cols-2 gap-1 rounded-xl bg-slate-200/70 p-1">
          <button
            type="button"
            onClick={() => {
              setBox('incoming');
              setSelectedThread(null);
            }}
            className={`min-h-[38px] rounded-lg px-3.5 text-xs font-semibold transition-colors whitespace-nowrap tabular-nums ${
              box === 'incoming'
                ? 'bg-white text-[#5B46F6] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            받은 요청 {incoming.length}
          </button>
          <button
            type="button"
            onClick={() => {
              setBox('sent');
              setSelectedThread(null);
            }}
            className={`min-h-[38px] rounded-lg px-3.5 text-xs font-semibold transition-colors whitespace-nowrap tabular-nums ${
              box === 'sent'
                ? 'bg-white text-[#5B46F6] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            보낸 요청 {sent.length}
          </button>
        </div>
      </div>

      {loading ? (
        <div className="space-y-2.5">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="h-24 animate-pulse rounded-2xl border border-slate-200/80 bg-white"
            />
          ))}
        </div>
      ) : activeList.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F1EFFD] text-[#5B46F6]">
            <MessageSquare size={22} />
          </div>
          <h3 className="text-sm font-bold text-slate-900">
            {box === 'incoming'
              ? '아직 받은 확인 요청이 없어요'
              : '아직 보낸 ‘제 물건 같아요’ 요청이 없어요'}
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            분실물 상세 화면에서 ‘제 물건 같아요’를 보내면 이곳에서 바로 확인할 수 있어요.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Thread List */}
          <div className="space-y-2.5 lg:col-span-6">
            {activeList.map((thread) => {
              const isSelected = selectedThread?.id === thread.id;
              const item = thread.item;
              return (
                <button
                  key={thread.id}
                  type="button"
                  onClick={() => setSelectedThread(thread)}
                  className={`flex w-full items-center gap-3.5 rounded-2xl border p-3.5 text-left transition-colors ${
                    isSelected
                      ? 'border-[#5B46F6] bg-[#F1EFFD]/50'
                      : 'border-slate-200/80 bg-white hover:border-[#5B46F6]/40'
                  }`}
                >
                  <ItemThumbnail
                    photoUrl={item?.photo_url}
                    title={item?.title ?? '분실물'}
                    category={item?.category ?? '기타'}
                    className="h-16 w-16 shrink-0 rounded-xl"
                    iconSize={20}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                      <span className="font-bold text-slate-900">
                        {box === 'incoming'
                          ? `${thread.claimer_nickname}님의 확인 요청`
                          : `${item?.author_nickname ?? '등록자'}님에게 보냄`}
                      </span>
                      <span className="shrink-0 tabular-nums">
                        {formatRelativeTime(thread.created_at)}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs font-semibold text-[#5B46F6]">
                      {item ? item.title : '게시글 정보 없음'}
                      {item?.status === 'returned' ? ' · 반환 완료' : ''}
                    </p>
                    <p className="mt-1 line-clamp-1 text-xs text-slate-600">
                      {thread.secret_feature}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected Thread Detail */}
          <div className="lg:col-span-6">
            {selectedThread ? (
              <div className="rounded-3xl border border-slate-200/80 bg-white p-5">
                <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
                  <div>
                    <p className="text-xs font-semibold text-[#5B46F6]">
                      {selectedThread.item?.status === 'returned'
                        ? '반환 완료된 건'
                        : '확인 진행 중'}
                    </p>
                    <h3 className="mt-1 text-base font-bold text-slate-900">
                      {selectedThread.item?.title ?? '분실물 게시글'}
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {selectedThread.item?.locations?.join(', ')}
                      {selectedThread.item?.location_detail
                        ? ` · ${selectedThread.item.location_detail}`
                        : ''}
                    </p>
                  </div>
                  {selectedThread.item && (
                    <button
                      type="button"
                      onClick={() => onSelectItem(selectedThread.item!)}
                      className="inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:border-[#5B46F6]/40 hover:text-[#5B46F6]"
                    >
                      <span>글 보기</span>
                      <ArrowRight size={14} />
                    </button>
                  )}
                </div>

                <div className="my-4 space-y-3">
                  <div className="rounded-2xl bg-slate-50 p-4">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span className="font-bold text-slate-900">
                        {selectedThread.claimer_nickname}
                      </span>
                      <span className="tabular-nums">
                        {formatRelativeTime(selectedThread.created_at)}
                      </span>
                    </div>
                    <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-800">
                      {selectedThread.secret_feature}
                    </p>
                  </div>

                  {selectedThread.item?.storage_method && (
                    <p className="text-xs text-slate-500">
                      보관/인계 방법:{' '}
                      <span className="font-semibold text-slate-700">
                        {selectedThread.item.storage_method}
                      </span>
                    </p>
                  )}
                </div>

                {box === 'sent' &&
                  selectedThread.item &&
                  selectedThread.item.status === 'active' && (
                    <form onSubmit={handleFollowUpSubmit} className="flex items-center gap-2 pt-2">
                      <input
                        type="text"
                        value={followUpText}
                        onChange={(e) => setFollowUpText(e.target.value)}
                        placeholder="추가 확인 특징이나 수령 가능 시간 남기기"
                        className="h-11 flex-1 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#5B46F6] focus:bg-white focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={sending || !followUpText.trim()}
                        className="flex h-11 shrink-0 items-center gap-1 rounded-xl bg-[#5B46F6] px-4 text-xs font-bold text-white hover:bg-[#4A35E0] disabled:opacity-50"
                      >
                        <Send size={14} />
                        <span>전송</span>
                      </button>
                    </form>
                  )}
              </div>
            ) : (
              <div className="hidden h-full min-h-[240px] items-center justify-center rounded-3xl border border-dashed border-slate-200 bg-white/60 p-6 text-center text-xs text-slate-400 lg:flex">
                왼쪽 목록에서 확인 요청을 선택하면 상세 내용을 볼 수 있어요.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
