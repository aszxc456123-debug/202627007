import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Camera, Check, ImagePlus, Trash2, X } from 'lucide-react';
import {
  createLostFoundItem,
  isSafeImageUrl,
  updateLostFoundItem,
  uploadItemPhoto,
} from '../lib/supabase';
import {
  INHA_CAMPUS_FACILITIES,
  ITEM_CATEGORIES,
  STORAGE_METHOD_PRESETS,
  normalizeBuildingId,
  toDatetimeLocalValue,
  type CampusUser,
  type ItemCategory,
  type ItemPostType,
  type LostFoundItem,
} from '../types/lostFound';

interface ItemFormModalProps {
  user: CampusUser;
  editingItem?: LostFoundItem | null;
  onSuccess: (savedItem: LostFoundItem, isEdit: boolean) => void;
  onCancel: () => void;
}

export function ItemFormModal({
  user,
  editingItem = null,
  onSuccess,
  onCancel,
}: ItemFormModalProps) {
  const isEdit = Boolean(editingItem);

  const [postType, setPostType] = useState<ItemPostType>(editingItem?.post_type ?? 'found');
  const [title, setTitle] = useState(editingItem?.title ?? '');
  const [category, setCategory] = useState<ItemCategory>(editingItem?.category ?? '전자기기');
  const [locations, setLocations] = useState<string[]>(() =>
    Array.from(new Set((editingItem?.locations ?? []).map(normalizeBuildingId)))
  );
  const [locationDetail, setLocationDetail] = useState(editingItem?.location_detail ?? '');
  const [eventTime, setEventTime] = useState(
    toDatetimeLocalValue(editingItem?.event_time)
  );
  const [storageMethod, setStorageMethod] = useState(
    editingItem?.storage_method ?? STORAGE_METHOD_PRESETS[0]
  );
  const [authorNickname, setAuthorNickname] = useState(
    editingItem?.author_nickname ?? user.nickname
  );
  const [description, setDescription] = useState(editingItem?.description ?? '');

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(editingItem?.photo_url ?? null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (previewUrl && previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const toggleLocation = (building: string) => {
    setLocations((prev) =>
      prev.includes(building) ? prev.filter((item) => item !== building) : [...prev, building]
    );
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMsg('이미지 파일만 첨부할 수 있습니다.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setErrorMsg('사진 크기는 10MB 이하만 가능합니다.');
      return;
    }
    setErrorMsg(null);
    setSelectedFile(file);
    const objectUrl = URL.createObjectURL(file);
    setPreviewUrl(objectUrl);
  };

  const handleRemovePhoto = () => {
    setSelectedFile(null);
    setPreviewUrl(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!title.trim()) {
      setErrorMsg('물건 이름을 입력해 주세요.');
      return;
    }
    if (locations.length === 0) {
      setErrorMsg('관련 건물을 1개 이상 선택해 주세요.');
      return;
    }
    if (!locationDetail.trim()) {
      setErrorMsg('세부 장소를 입력해 주세요. (예: 7호관 3층 304호 앞)');
      return;
    }

    setSubmitting(true);
    try {
      let finalPhotoUrl = previewUrl;
      if (selectedFile) {
        finalPhotoUrl = await uploadItemPhoto(selectedFile, user.id, Boolean(user.isGuest));
      }

      if (isEdit && editingItem) {
        const updated = await updateLostFoundItem(editingItem.id, user.id, {
          post_type: postType,
          title: title.trim(),
          category,
          locations,
          location_detail: locationDetail.trim(),
          event_time: eventTime,
          photo_url: finalPhotoUrl,
          storage_method: storageMethod.trim() || '직접 보관 중',
          description: description.trim(),
        });
        onSuccess(updated, true);
      } else {
        const created = await createLostFoundItem(
          {
            author_id: user.id,
            post_type: postType,
            title: title.trim(),
            category,
            locations,
            location_detail: locationDetail.trim(),
            event_time: eventTime,
            photo_url: finalPhotoUrl,
            author_nickname: authorNickname.trim() || user.nickname,
            storage_method: storageMethod.trim() || '직접 보관 중',
            description: description.trim(),
          },
          Boolean(user.isGuest)
        );
        onSuccess(created, false);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : '게시글 저장 중 오류가 발생했습니다.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl">
      <div className="rounded-3xl border border-slate-200/80 bg-white p-5 sm:p-6">
        <div className="mb-5 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {isEdit ? '게시글 수정하기' : '분실물 · 습득물 등록'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              정확한 건물과 시간 정보를 남기면 주인이 훨씬 빨리 찾을 수 있어요.
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="닫기"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Post Type */}
          <div>
            <span className="mb-2 block text-xs font-bold text-slate-800">등록 유형</span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPostType('found')}
                className={`flex min-h-[46px] items-center justify-center rounded-xl border text-sm font-bold transition-colors ${
                  postType === 'found'
                    ? 'border-[#5B46F6] bg-[#5B46F6] text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-white'
                }`}
              >
                주웠어요 (습득물)
              </button>
              <button
                type="button"
                onClick={() => {
                  setPostType('lost');
                  if (storageMethod === STORAGE_METHOD_PRESETS[0]) {
                    setStorageMethod('확인 요청 후 캠퍼스 직거래 희망');
                  }
                }}
                className={`flex min-h-[46px] items-center justify-center rounded-xl border text-sm font-bold transition-colors ${
                  postType === 'lost'
                    ? 'border-rose-600 bg-rose-600 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-white'
                }`}
              >
                잃어버렸어요 (분실물)
              </button>
            </div>
          </div>

          {/* Photo Upload */}
          <div>
            <span className="mb-2 block text-xs font-bold text-slate-800">
              물건 사진 (선택)
            </span>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />
            {isSafeImageUrl(previewUrl) && previewUrl ? (
              <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-50">
                <img
                  src={previewUrl}
                  alt="물건 미리보기"
                  referrerPolicy="no-referrer"
                  className="h-52 w-full object-cover"
                />
                <div className="absolute right-3 bottom-3 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex min-h-[36px] items-center gap-1 rounded-xl bg-black/75 px-3 text-xs font-semibold text-white backdrop-blur-sm hover:bg-black"
                  >
                    <Camera size={14} />
                    <span>사진 변경</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleRemovePhoto}
                    aria-label="사진 삭제"
                    className="flex h-9 w-9 items-center justify-center rounded-xl bg-black/75 text-white backdrop-blur-sm hover:bg-rose-600"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex h-36 w-full flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 text-slate-500 transition-colors hover:border-[#5B46F6] hover:bg-[#F1EFFD]/50 hover:text-[#5B46F6]"
              >
                <ImagePlus size={26} />
                <span className="text-xs font-semibold">사진 첨부하기 (최대 10MB)</span>
                <span className="text-[11px] text-slate-400">
                  개인정보(학생증 번호 등)가 보이지 않게 가리고 찍어주세요
                </span>
              </button>
            )}
          </div>

          {/* Title & Category */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="item-title" className="block text-xs font-bold text-slate-800">
                물건 이름 <span className="text-rose-500">*</span>
              </label>
              <input
                id="item-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="예: 7호관 무선 이어폰"
                maxLength={60}
                className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#5B46F6] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <span className="block text-xs font-bold text-slate-800">
                물건 종류 <span className="text-rose-500">*</span>
              </span>
              <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                {ITEM_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`min-h-[42px] rounded-xl border px-2 text-xs font-semibold transition-colors whitespace-nowrap ${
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

          {/* Locations Multi-Select */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800">
                {postType === 'found' ? '발견 건물' : '오늘 들른 건물'} (복수 선택){' '}
                <span className="text-rose-500">*</span>
              </span>
              <span className="text-[11px] font-medium text-[#5B46F6] tabular-nums">
                {locations.length}개 선택
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {INHA_CAMPUS_FACILITIES.map((facility) => {
                const active = locations.includes(facility.id);
                return (
                  <button
                    key={facility.id}
                    type="button"
                    onClick={() => toggleLocation(facility.id)}
                    className={`inline-flex min-h-[38px] items-center gap-1 rounded-xl border px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                      active
                        ? 'border-[#5B46F6] bg-[#5B46F6] text-white'
                        : 'border-slate-200 bg-slate-50/70 text-slate-700 hover:border-[#5B46F6]/40 hover:bg-white'
                    }`}
                  >
                    {active && <Check size={13} strokeWidth={2.5} />}
                    <span>{facility.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Detail Location & Event Time */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="item-detail-loc" className="block text-xs font-bold text-slate-800">
                세부 장소 <span className="text-rose-500">*</span>
              </label>
              <input
                id="item-detail-loc"
                type="text"
                required
                value={locationDetail}
                onChange={(e) => setLocationDetail(e.target.value)}
                placeholder="예: 7호관 3층 304호 앞"
                maxLength={80}
                className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#5B46F6] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="item-event-time" className="block text-xs font-bold text-slate-800">
                {postType === 'found' ? '발견 시간' : '마지막으로 본 시간'}{' '}
                <span className="text-rose-500">*</span>
              </label>
              <input
                id="item-event-time"
                type="datetime-local"
                required
                value={eventTime}
                onChange={(e) => setEventTime(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 text-sm text-slate-900 tabular-nums focus:border-[#5B46F6] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          {/* Storage Method & Nickname */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="item-storage" className="block text-xs font-bold text-slate-800">
                {postType === 'found' ? '보관 방법' : '연락 / 수령 희망 방법'}
              </label>
              <input
                id="item-storage"
                type="text"
                value={storageMethod}
                onChange={(e) => setStorageMethod(e.target.value)}
                placeholder="예: 직접 보관 중"
                maxLength={60}
                className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#5B46F6] focus:bg-white focus:outline-none"
              />
              {postType === 'found' && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {STORAGE_METHOD_PRESETS.slice(0, 3).map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setStorageMethod(preset)}
                      className="rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-[#F1EFFD] hover:text-[#5B46F6]"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {!isEdit && (
              <div>
                <label htmlFor="item-nickname" className="block text-xs font-bold text-slate-800">
                  등록자 닉네임
                </label>
                <input
                  id="item-nickname"
                  type="text"
                  value={authorNickname}
                  onChange={(e) => setAuthorNickname(e.target.value)}
                  placeholder="예: 인하새싹"
                  maxLength={20}
                  className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#5B46F6] focus:bg-white focus:outline-none"
                />
              </div>
            )}
          </div>

          {/* Description */}
          <div>
            <label htmlFor="item-description" className="block text-xs font-bold text-slate-800">
              상세 설명
            </label>
            <textarea
              id="item-description"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="색상, 브랜드, 케이스 유무 등 주인이 알아볼 수 있는 정보를 적어주세요. (너무 결정적인 특징은 본인 확인용으로 남겨두어도 좋아요)"
              className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#5B46F6] focus:bg-white focus:outline-none"
            />
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
            >
              {errorMsg}
            </div>
          )}

          <div className="flex items-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={onCancel}
              className="h-12 flex-1 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              취소
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="h-12 flex-[2] rounded-xl bg-[#5B46F6] text-sm font-bold text-white transition-colors hover:bg-[#4A35E0] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting
                ? selectedFile
                  ? '사진 업로드 및 저장 중...'
                  : '저장 중...'
                : isEdit
                  ? '수정 내용 저장'
                  : '게시글 등록하기'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
