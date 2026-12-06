import { useState, type FormEvent } from 'react';
import { ArrowRight, Compass, KeyRound, Mail, ShieldCheck } from 'lucide-react';
import {
  enterGuestBrowseSession,
  isSupabaseConfigured,
  normalizeItcEmail,
  sendCampusOtp,
  signInWithCampusPassword,
  signUpWithCampusPassword,
  verifyCampusOtp,
} from '../lib/supabase';
import type { CampusUser } from '../types/lostFound';

type AuthMode = 'login' | 'signup' | 'otp';

interface AuthScreenProps {
  onAuthenticated: (user: CampusUser) => void;
}

export function AuthScreen({ onAuthenticated }: AuthScreenProps) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [studentInput, setStudentInput] = useState('');
  const [password, setPassword] = useState('');
  const [nickname, setNickname] = useState('');
  const [otpToken, setOtpToken] = useState('');
  const [otpSentEmail, setOtpSentEmail] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const normalizedPreviewEmail = studentInput.trim()
    ? normalizeItcEmail(studentInput)
    : '202412345@itc.ac.kr';

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setNoticeMsg(null);
    setLoading(true);

    try {
      if (mode === 'login') {
        const user = await signInWithCampusPassword(studentInput, password);
        onAuthenticated(user);
      } else if (mode === 'signup') {
        const result = await signUpWithCampusPassword(studentInput, password, nickname);
        if (result.needsEmailConfirmation) {
          setNoticeMsg(
            `${normalizeItcEmail(studentInput)}로 인증 메일을 보냈습니다. 웹메일에서 확인 링크를 누른 뒤 로그인해 주세요.`
          );
          setMode('login');
        } else if (result.user) {
          onAuthenticated(result.user);
        }
      } else if (mode === 'otp') {
        if (!otpSentEmail) {
          const sentTo = await sendCampusOtp(studentInput, nickname);
          setOtpSentEmail(sentTo);
          setNoticeMsg(`${sentTo}로 6자리 인증번호를 발송했습니다. 메일함을 확인해 주세요.`);
        } else {
          const user = await verifyCampusOtp(otpSentEmail, otpToken, nickname);
          onAuthenticated(user);
        }
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : '인증 처리 중 오류가 발생했습니다.';
      setErrorMsg(message);
    } finally {
      setLoading(false);
    }
  };

  const handleGuestBrowse = async () => {
    setErrorMsg(null);
    setLoading(true);
    try {
      const user = await enterGuestBrowseSession();
      onAuthenticated(user);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-center bg-[#F6F6FA] px-4 py-8">
      <div className="mx-auto w-full max-w-md">
        {/* Brand Header */}
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#5B46F6] text-white shadow-lg shadow-[#5B46F6]/25">
            <Compass size={28} strokeWidth={2} />
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">인하잇</h1>
          <p className="mt-2 text-sm text-slate-600" style={{ textWrap: 'balance' }}>
            인하공전 재학생을 위한 동선 기반 교내 분실물 찾기
          </p>
        </div>

        {/* Supabase Setup Notice when env vars missing */}
        {!isSupabaseConfigured && (
          <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50/90 p-4 text-xs leading-relaxed text-amber-900">
            <p className="font-semibold">Supabase 환경변수 연결 안내</p>
            <p className="mt-1 text-amber-800">
              실제 DB·스토리지 연동을 위해 <code className="font-mono font-semibold">VITE_SUPABASE_URL</code>과{' '}
              <code className="font-mono font-semibold">VITE_SUPABASE_ANON_KEY</code>를 설정해 주세요.
              설정 전에는 아래 미리보기 체험으로 모든 화면을 확인할 수 있습니다.
            </p>
          </div>
        )}

        {/* Auth Card */}
        <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm">
          {/* Mode Segmented Control */}
          <div className="mb-6 grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setErrorMsg(null);
                setNoticeMsg(null);
              }}
              className={`min-h-[40px] rounded-lg px-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                mode === 'login'
                  ? 'bg-white text-[#5B46F6] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              로그인
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setErrorMsg(null);
                setNoticeMsg(null);
              }}
              className={`min-h-[40px] rounded-lg px-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                mode === 'signup'
                  ? 'bg-white text-[#5B46F6] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              재학생 가입
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('otp');
                setOtpSentEmail(null);
                setOtpToken('');
                setErrorMsg(null);
                setNoticeMsg(null);
              }}
              className={`min-h-[40px] rounded-lg px-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                mode === 'otp'
                  ? 'bg-white text-[#5B46F6] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              웹메일 인증
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="campus-email" className="block text-xs font-semibold text-slate-700">
                인하공전 웹메일 또는 학번
              </label>
              <div className="relative mt-1.5">
                <Mail
                  size={17}
                  className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-slate-400"
                />
                <input
                  id="campus-email"
                  type="text"
                  required
                  value={studentInput}
                  onChange={(e) => setStudentInput(e.target.value)}
                  disabled={mode === 'otp' && Boolean(otpSentEmail)}
                  placeholder="202412345 또는 학번@itc.ac.kr"
                  className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50/70 pr-4 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#5B46F6] focus:bg-white focus:outline-none"
                />
              </div>
              <p className="mt-1.5 text-[11px] text-slate-500 tabular-nums">
                인증 메일 주소: <span className="font-medium text-slate-700">{normalizedPreviewEmail}</span>
              </p>
            </div>

            {(mode === 'signup' || mode === 'otp') && (
              <div>
                <label htmlFor="campus-nickname" className="block text-xs font-semibold text-slate-700">
                  활동 닉네임
                </label>
                <input
                  id="campus-nickname"
                  type="text"
                  required={mode === 'signup'}
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  placeholder="예: 인하새싹"
                  maxLength={20}
                  className="mt-1.5 h-12 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#5B46F6] focus:bg-white focus:outline-none"
                />
              </div>
            )}

            {mode !== 'otp' && (
              <div>
                <label htmlFor="campus-password" className="block text-xs font-semibold text-slate-700">
                  비밀번호
                </label>
                <div className="relative mt-1.5">
                  <KeyRound
                    size={17}
                    className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    id="campus-password"
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="6자 이상 입력"
                    className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50/70 pr-4 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#5B46F6] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
            )}

            {mode === 'otp' && otpSentEmail && (
              <div>
                <label htmlFor="campus-otp" className="block text-xs font-semibold text-slate-700">
                  이메일 인증번호 6자리
                </label>
                <input
                  id="campus-otp"
                  type="text"
                  inputMode="numeric"
                  required
                  value={otpToken}
                  onChange={(e) => setOtpToken(e.target.value)}
                  placeholder="인증번호 입력"
                  className="mt-1.5 h-12 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 text-sm tracking-widest text-slate-900 tabular-nums placeholder:tracking-normal placeholder:text-slate-400 focus:border-[#5B46F6] focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    setOtpSentEmail(null);
                    setOtpToken('');
                  }}
                  className="mt-1.5 text-xs font-medium text-[#5B46F6] hover:underline"
                >
                  다른 학번으로 다시 받기
                </button>
              </div>
            )}

            {errorMsg && (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
              >
                {errorMsg}
              </div>
            )}

            {noticeMsg && (
              <div className="rounded-xl border border-[#5B46F6]/25 bg-[#F1EFFD] px-3.5 py-2.5 text-xs font-medium text-[#4A35E0]">
                {noticeMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#5B46F6] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#4A35E0] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <span>
                {loading
                  ? '확인 중...'
                  : mode === 'login'
                    ? '인하잇 시작하기'
                    : mode === 'signup'
                      ? '재학생 가입 완료'
                      : otpSentEmail
                        ? '인증번호 확인'
                        : '웹메일 인증번호 받기'}
              </span>
              <ArrowRight size={17} />
            </button>
          </form>

          <div className="mt-4 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={handleGuestBrowse}
              disabled={loading}
              className="flex h-11 w-full items-center justify-center rounded-xl border border-[#5B46F6]/30 bg-[#F1EFFD] px-4 text-xs font-semibold text-[#5B46F6] transition-colors hover:bg-[#E7E3FC] disabled:opacity-60"
            >
              로그인 없이 둘러보기
            </button>
          </div>

          <div className="mt-5 flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
            <ShieldCheck size={14} className="text-[#5B46F6]" />
            <span>@itc.ac.kr 학교 웹메일 인증 사용자만 게시글을 등록할 수 있어요</span>
          </div>
        </div>
      </div>
    </div>
  );
}
