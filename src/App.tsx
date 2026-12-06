import { useEffect, useState } from 'react';
import { Compass } from 'lucide-react';
import { AuthScreen } from './components/AuthScreen';
import { BottomNav, type AppTab } from './components/BottomNav';
import { ChatTab } from './components/ChatTab';
import { HomeFeed } from './components/HomeFeed';
import { ItemDetailView } from './components/ItemDetailView';
import { ItemFormModal } from './components/ItemFormModal';
import { MyActivityTab } from './components/MyActivityTab';
import { RouteSearch } from './components/RouteSearch';
import {
  fetchIncomingClaimsForAuthor,
  getInitialSessionUser,
  isSupabaseConfigured,
  signOutCampusUser,
  subscribeToAuthChanges,
} from './lib/supabase';
import type { CampusUser, LostFoundItem } from './types/lostFound';

export default function App() {
  const [user, setUser] = useState<CampusUser | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [selectedItem, setSelectedItem] = useState<LostFoundItem | null>(null);
  const [editingItem, setEditingItem] = useState<LostFoundItem | null>(null);
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [incomingClaimCount, setIncomingClaimCount] = useState(0);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = (message: string) => {
    setToastMsg(message);
  };

  useEffect(() => {
    if (!toastMsg) return;
    const timer = window.setTimeout(() => setToastMsg(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toastMsg]);

  // Restore Supabase Auth session & listen to onAuthStateChange
  useEffect(() => {
    let mounted = true;

    getInitialSessionUser()
      .then((initialUser) => {
        if (mounted) {
          setUser(initialUser);
          setAuthReady(true);
        }
      })
      .catch(() => {
        if (mounted) setAuthReady(true);
      });

    const unsubscribe = subscribeToAuthChanges((changedUser) => {
      if (mounted) {
        setUser(changedUser);
        setAuthReady(true);
      }
    });

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, []);

  // Keep incoming claim badge count updated
  useEffect(() => {
    if (!user) {
      setIncomingClaimCount(0);
      return;
    }
    let active = true;
    fetchIncomingClaimsForAuthor(user.id)
      .then((rows) => {
        if (active) setIncomingClaimCount(rows.length);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user, refreshTrigger]);

  const handleSelectTab = (tab: AppTab) => {
    setSelectedItem(null);
    setEditingItem(null);
    setActiveTab(tab);
  };

  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F6F6FA]">
        <div className="flex flex-col items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#5B46F6] text-white">
            <Compass size={24} />
          </div>
          <p className="text-xs font-semibold text-slate-500">세션을 확인하는 중...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthScreen onAuthenticated={(authedUser) => setUser(authedUser)} />;
  }

  return (
    <div className="min-h-screen bg-[#F6F6FA] pb-20 lg:pb-10">
      {/* Compact Sticky Top Header (h-14, keeps combined sticky height < 15% mobile viewport) */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 lg:px-6">
          <button
            type="button"
            onClick={() => handleSelectTab('home')}
            className="flex items-center gap-2 text-left whitespace-nowrap shrink-0"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#5B46F6] text-white">
              <Compass size={18} />
            </span>
            <span className="text-lg font-extrabold tracking-tight text-slate-900">인하잇</span>
          </button>

          {user.isGuest ? (
            <button
              type="button"
              onClick={async () => {
                await signOutCampusUser().catch(() => {});
                setUser(null);
                setSelectedItem(null);
                setEditingItem(null);
              }}
              className="flex min-h-[38px] items-center rounded-xl bg-[#F1EFFD] px-3 text-xs font-bold text-[#5B46F6] hover:bg-[#E7E3FC] whitespace-nowrap"
            >
              로그인 · 인증
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleSelectTab('activity')}
              className="flex min-h-[38px] items-center gap-2 rounded-xl px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap"
            >
              <span className="truncate max-w-[140px]">{user.nickname}</span>
            </button>
          )}
        </div>
      </header>

      {/* Main Content Container */}
      <main className="mx-auto max-w-6xl px-4 pt-4 lg:pl-64 lg:pr-6 lg:pt-6">
        {!isSupabaseConfigured && (
          <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
            <span className="font-bold">미리보기 모드:</span>{' '}
            <code className="font-mono font-semibold">VITE_SUPABASE_URL</code>과{' '}
            <code className="font-mono font-semibold">VITE_SUPABASE_ANON_KEY</code> 환경변수가 설정되면 실제 Supabase DB 및 스토리지와 연동됩니다.
          </div>
        )}

        {editingItem ? (
          <ItemFormModal
            user={user}
            editingItem={editingItem}
            onSuccess={(savedItem) => {
              setEditingItem(null);
              setSelectedItem(savedItem);
              setRefreshTrigger((v) => v + 1);
              showToast('게시글을 수정했습니다.');
            }}
            onCancel={() => setEditingItem(null)}
          />
        ) : selectedItem ? (
          <ItemDetailView
            item={selectedItem}
            user={user}
            onBack={() => setSelectedItem(null)}
            onEdit={(target) => setEditingItem(target)}
            onItemUpdated={(updated) => {
              setSelectedItem(updated);
              setRefreshTrigger((v) => v + 1);
            }}
            onToast={showToast}
          />
        ) : activeTab === 'home' ? (
          <HomeFeed
            refreshTrigger={refreshTrigger}
            onSelectItem={(item) => setSelectedItem(item)}
            onOpenRouteSearch={() => setActiveTab('route')}
            onOpenCreate={() => setActiveTab('create')}
          />
        ) : activeTab === 'route' ? (
          <RouteSearch
            refreshTrigger={refreshTrigger}
            onSelectItem={(item) => setSelectedItem(item)}
          />
        ) : activeTab === 'create' ? (
          <ItemFormModal
            user={user}
            onSuccess={(savedItem) => {
              setRefreshTrigger((v) => v + 1);
              setActiveTab('home');
              setSelectedItem(savedItem);
              showToast('새 게시글이 등록되었습니다.');
            }}
            onCancel={() => setActiveTab('home')}
          />
        ) : activeTab === 'chat' ? (
          <ChatTab
            user={user}
            refreshTrigger={refreshTrigger}
            onSelectItem={(item) => setSelectedItem(item)}
            onToast={showToast}
          />
        ) : (
          <MyActivityTab
            user={user}
            refreshTrigger={refreshTrigger}
            onUserUpdated={(updatedUser) => setUser(updatedUser)}
            onSignedOut={() => {
              setUser(null);
              setSelectedItem(null);
              setEditingItem(null);
              setActiveTab('home');
            }}
            onSelectItem={(item) => setSelectedItem(item)}
            onToast={showToast}
          />
        )}
      </main>

      <BottomNav
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        chatBadgeCount={incomingClaimCount}
      />

      {/* Toast Notification */}
      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className="fixed right-4 bottom-20 left-4 z-50 mx-auto max-w-sm rounded-2xl bg-slate-900 px-4 py-3 text-center text-xs font-semibold text-white shadow-lg lg:bottom-6"
        >
          {toastMsg}
        </div>
      )}
    </div>
  );
}
