import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Edit3,
  MapPin,
  MessageSquare,
  PackageCheck,
  Send,
  ShieldCheck,
  User,
} from 'lucide-react';
import {
  fetchClaimsForItem,
  markItemReturned,
  submitLostFoundClaim,
} from '../lib/supabase';
import {
  formatDateTimeLabel,
  formatRelativeTime,
  type CampusUser,
  type LostFoundClaim,
  type LostFoundItem,
} from '../types/lostFound';
import { ItemThumbnail } from './ItemThumbnail';

interface ItemDetailViewProps {
  item: LostFoundItem;
  user: CampusUser;
  onBack: () => void;
  onEdit: (item: LostFoundItem) => void;
  onItemUpdated: (updated: LostFoundItem) => void;
  onToast: (message: string) => void;
}

export function ItemDetailView({
  item,
  user,
  onBack,
  onEdit,
  onItemUpdated,
  onToast,
}: ItemDetailViewProps) {
  const isAuthor = user.id === item.author_id;
  const isFound = item.post_type === 'found';
  const isReturned = item.status === 'returned';

  const [claims, setClaims] = useState<LostFoundClaim[]>([]);
  const [claimsLoading, setClaimsLoading] = useState(true);
  const [showClaimForm, setShowClaimForm] = useState(false);
  const [secretFeature, setSecretFeature] = useState('');
  const [submittingClaim, setSubmittingClaim] = useState(false);

  const [confirmReturnOpen, setConfirmReturnOpen] = useState(false);
  const [markingReturned, setMarkingReturned] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const loadClaims = async () => {
      setClaimsLoading(true);
      try {
        const rows = await fetchClaimsForItem(item.id);
        if (active) setClaims(rows);
      } catch {
        // Ignore if RLS restricts reading other users' claims when non-author
      } finally {
        if (active) setClaimsLoading(false);
      }
    };
    loadClaims();
    return () => {
      active = false;
    };
  }, [item.id]);

  const myExistingClaims = claims.filter((c) => c.claimer_id === user.id);
  const displayedClaimCount = Math.max(item.claim_count ?? 0, claims.length);

  const handleClaimSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!secretFeature.trim()) {
      setErrorMsg('본인 확인을 위한 물건 특징 또는 연락 내용을 입력해 주세요.');
      return;
    }

    setErrorMsg(null);
    setSubmittingClaim(true);
    try {
      const result = await submitLostFoundClaim({
        item,
        claimerId: user.id,
        claimerNickname: user.nickname,
        secretFeature: secretFeature.trim(),
      });
      setClaims((prev) => [result.claim, ...prev]);
      onItemUpdated(result.item);
      setSecretFeature('');
      setShowClaimForm(false);
      onToast('확인 요청을 등록했습니다. 작성자가 내역에서 확인할 수 있어요.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : '확인 요청 등록에 실패했습니다.'
      );
    } finally {
      setSubmittingClaim(false);
    }
  };

  const handleConfirmReturned = async () => {
    setErrorMsg(null);
    setMarkingReturned(true);
    try {
      const updated = await markItemReturned(item.id, user.id);
      onItemUpdated(updated);
      setConfirmReturnOpen(false);
      onToast('반환 완료 처리되었습니다. 내 활동 기록에서 확인할 수 있어요.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : '반환 완료 처리 중 오류가 발생했습니다.'
      );
    } finally {
      setMarkingReturned(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl pb-12">
      {/* Top Bar */}
      <div className="mb-4 flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-2 text-sm font-semibold text-slate-700 hover:bg-white hover:text-slate-900"
        >
          <ArrowLeft size={19} />
          <span>목록으로</span>
        </button>

        {isAuthor && !isReturned && (
          <button
            type="button"
            onClick={() => onEdit(item)}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:border-[#5B46F6]/40 hover:text-[#5B46F6]"
          >
            <Edit3 size={14} />
            <span>글 수정</span>
          </button>
        )}
      </div>

      {/* Main Detail Card */}
      <article className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white">
        <ItemThumbnail
          photoUrl={item.photo_url}
          title={item.title}
          category={item.category}
          className="h-64 w-full sm:h-80"
          iconSize={40}
        />

        <div className="space-y-5 p-5 sm:p-6">
          {/* Status Notice if Returned */}
          {isReturned && (
            <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
              <CheckCircle2 size={16} className="shrink-0 text-emerald-600" />
              <span>
                반환 완료된 물건입니다
                {item.returned_at ? ` · ${formatDateTimeLabel(item.returned_at)}` : ''}
              </span>
            </div>
          )}

          {/* Header Metadata & Title */}
          <div>
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
              <span className={`font-bold ${isFound ? 'text-[#5B46F6]' : 'text-rose-600'}`}>
                {isFound ? '주웠어요' : '잃어버렸어요'}
              </span>
              <span aria-hidden="true">·</span>
              <span>{item.category}</span>
              <span aria-hidden="true">·</span>
              <span className={isReturned ? 'font-semibold text-emerald-700' : 'text-slate-700'}>
                {isReturned ? '반환 완료' : '주인 찾는 중'}
              </span>
              {item.is_sample && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>샘플 데이터</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{formatRelativeTime(item.created_at)}</span>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-slate-700 tabular-nums">
                확인 요청 {displayedClaimCount}건
              </span>
            </div>

            <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
              {item.title}
            </h1>
          </div>

          {/* Info Grid */}
          <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200/70 bg-slate-50/50 px-4">
            <div className="flex items-start gap-3 py-3.5">
              <MapPin size={17} className="mt-0.5 shrink-0 text-[#5B46F6]" />
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-semibold text-slate-500">
                  {isFound ? '발견 건물 및 세부 장소' : '예상 분실 동선 및 장소'}
                </p>
                <p className="mt-0.5 text-sm font-semibold text-slate-900">
                  {item.locations && item.locations.length > 0
                    ? item.locations.join(', ')
                    : '교내'}
                </p>
                {item.location_detail && (
                  <p className="mt-0.5 text-xs text-slate-600">{item.location_detail}</p>
                )}
              </div>
            </div>

            <div className="flex items-start gap-3 py-3.5">
              <Clock size={17} className="mt-0.5 shrink-0 text-[#5B46F6]" />
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-semibold text-slate-500">
                  {isFound ? '발견 시간' : '마지막으로 본 시간'}
                </p>
                <p className="mt-0.5 text-sm font-semibold text-slate-900 tabular-nums">
                  {formatDateTimeLabel(item.event_time)}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 py-3.5">
              <PackageCheck size={17} className="mt-0.5 shrink-0 text-[#5B46F6]" />
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-semibold text-slate-500">
                  {isFound ? '현재 보관 방법' : '희망 수령 / 연락 방법'}
                </p>
                <p className="mt-0.5 text-sm font-semibold text-slate-900">
                  {item.storage_method || '직접 보관 중'}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 py-3.5">
              <User size={17} className="mt-0.5 shrink-0 text-[#5B46F6]" />
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-semibold text-slate-500">등록자</p>
                <p className="mt-0.5 text-sm font-semibold text-slate-900">
                  {item.author_nickname}
                  {isAuthor && (
                    <span className="ml-1.5 text-xs font-medium text-[#5B46F6]">(내 게시글)</span>
                  )}
                </p>
              </div>
            </div>
          </div>

          {/* Description */}
          <div>
            <h2 className="text-xs font-bold text-slate-500">상세 설명</h2>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-800">
              {item.description || '추가 설명이 등록되지 않았습니다.'}
            </p>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700"
            >
              {errorMsg}
            </div>
          )}

          {/* Author Actions: Mark Returned + Claims Received */}
          {isAuthor ? (
            <div className="space-y-5 border-t border-slate-100 pt-5">
              {!isReturned && (
                <div>
                  {!confirmReturnOpen ? (
                    <button
                      type="button"
                      onClick={() => setConfirmReturnOpen(true)}
                      className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#5B46F6] text-sm font-bold text-white transition-colors hover:bg-[#4A35E0]"
                    >
                      <CheckCircle2 size={18} />
                      <span>반환 완료 처리하기</span>
                    </button>
                  ) : (
                    <div className="rounded-2xl border border-[#5B46F6]/30 bg-[#F1EFFD] p-4">
                      <p className="text-xs font-bold text-slate-900">
                        물건이 주인에게 무사히 돌아갔나요?
                      </p>
                      <p className="mt-1 text-xs text-slate-600">
                        반환 완료로 변경하면 기본 찾기 목록에서 내려가고 내 활동의 반환 완료 기록에 남습니다.
                      </p>
                      <div className="mt-3 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmReturnOpen(false)}
                          className="h-10 flex-1 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
                        >
                          취소
                        </button>
                        <button
                          type="button"
                          disabled={markingReturned}
                          onClick={handleConfirmReturned}
                          className="h-10 flex-1 rounded-xl bg-[#5B46F6] text-xs font-bold text-white hover:bg-[#4A35E0] disabled:opacity-60"
                        >
                          {markingReturned ? '처리 중...' : '네, 반환 완료할게요'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Author Incoming Claims */}
              <div>
                <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                  <MessageSquare size={16} className="text-[#5B46F6]" />
                  <span>접수된 ‘제 물건 같아요’ 요청</span>
                  <span className="text-[#5B46F6] tabular-nums">{claims.length}</span>
                </h3>
                {claimsLoading ? (
                  <p className="mt-2 text-xs text-slate-500">요청 내역을 불러오는 중...</p>
                ) : claims.length === 0 ? (
                  <p className="mt-2 rounded-2xl border border-slate-100 bg-slate-50 p-4 text-xs text-slate-500">
                    아직 접수된 확인 요청이 없습니다.
                  </p>
                ) : (
                  <div className="mt-2.5 space-y-2.5">
                    {claims.map((claim) => (
                      <div
                        key={claim.id}
                        className="rounded-2xl border border-slate-200/80 bg-slate-50/60 p-3.5"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-slate-900">{claim.claimer_nickname}</span>
                          <span className="text-slate-500 tabular-nums">
                            {formatRelativeTime(claim.created_at)}
                          </span>
                        </div>
                        <p className="mt-1.5 text-xs leading-relaxed text-slate-700">
                          {claim.secret_feature}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* Non-author Action: '제 물건 같아요' */
            !isReturned && (
              <div className="space-y-4 border-t border-slate-100 pt-5">
                {myExistingClaims.length > 0 && (
                  <div className="rounded-2xl border border-[#5B46F6]/25 bg-[#F1EFFD]/70 p-4">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[#4A35E0]">
                      <ShieldCheck size={15} />
                      <span>내가 보낸 확인 요청 ({myExistingClaims.length}건)</span>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-700">
                      최근 특징 메모: “{myExistingClaims[0].secret_feature}”
                    </p>
                  </div>
                )}

                {!showClaimForm ? (
                  <button
                    type="button"
                    onClick={() => setShowClaimForm(true)}
                    className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#5B46F6] text-sm font-bold text-white transition-colors hover:bg-[#4A35E0]"
                  >
                    <MessageSquare size={17} />
                    <span>
                      {isFound
                        ? myExistingClaims.length > 0
                          ? '확인 특징 추가로 보내기'
                          : '제 물건 같아요'
                        : '이 물건을 주웠어요 · 연락 남기기'}
                    </span>
                  </button>
                ) : (
                  <form
                    onSubmit={handleClaimSubmit}
                    className="space-y-3 rounded-2xl border border-[#5B46F6]/30 bg-[#F1EFFD]/50 p-4"
                  >
                    <label
                      htmlFor="secret-feature-input"
                      className="block text-xs font-bold text-slate-900"
                    >
                      {isFound
                        ? '본인 확인을 위한 숨겨진 특징을 알려주세요'
                        : '보관 위치나 연락 가능한 방법을 남겨주세요'}
                    </label>
                    <textarea
                      id="secret-feature-input"
                      rows={3}
                      required
                      value={secretFeature}
                      onChange={(e) => setSecretFeature(e.target.value)}
                      placeholder={
                        isFound
                          ? '예: 이어폰 케이스 안쪽에 영문 이니셜 각인이 있고, 2층 자판기 근처에서 잃어버렸어요.'
                          : '예: 7호관 2층 라운지에서 주워서 현재 학생회실에 맡겨두었습니다.'
                      }
                      className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#5B46F6] focus:outline-none"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setShowClaimForm(false);
                          setErrorMsg(null);
                        }}
                        className="h-10 flex-1 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
                      >
                        취소
                      </button>
                      <button
                        type="submit"
                        disabled={submittingClaim}
                        className="flex h-10 flex-[2] items-center justify-center gap-1.5 rounded-xl bg-[#5B46F6] text-xs font-bold text-white hover:bg-[#4A35E0] disabled:opacity-60"
                      >
                        <Send size={14} />
                        <span>{submittingClaim ? '전송 중...' : '확인 요청 보내기'}</span>
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )
          )}
        </div>
      </article>
    </div>
  );
}
