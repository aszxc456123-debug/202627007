import { Home, MessageSquare, PlusCircle, Route, User } from 'lucide-react';

export type AppTab = 'home' | 'route' | 'create' | 'chat' | 'activity';

interface BottomNavProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  chatBadgeCount?: number;
}

const NAV_ITEMS: Array<{
  id: AppTab;
  label: string;
  icon: typeof Home;
}> = [
  { id: 'home', label: '홈', icon: Home },
  { id: 'route', label: '동선 검색', icon: Route },
  { id: 'create', label: '등록', icon: PlusCircle },
  { id: 'chat', label: '채팅', icon: MessageSquare },
  { id: 'activity', label: '내 활동', icon: User },
];

export function BottomNav({ activeTab, onSelectTab, chatBadgeCount = 0 }: BottomNavProps) {
  return (
    <>
      {/* Mobile Bottom 5-Tab Navigation Bar */}
      <nav
        aria-label="주요 메뉴"
        className="fixed right-0 bottom-0 left-0 z-40 border-t border-slate-200/80 bg-white/95 backdrop-blur-md lg:hidden"
      >
        <div className="mx-auto grid h-14 max-w-lg grid-cols-5 items-center pb-safe">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            const isCreate = item.id === 'create';

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`relative flex min-h-[44px] flex-col items-center justify-center gap-0.5 px-1 transition-colors whitespace-nowrap ${
                  isActive
                    ? 'text-[#5B46F6]'
                    : isCreate
                      ? 'text-slate-700 hover:text-[#5B46F6]'
                      : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <div className="relative flex items-center justify-center">
                  <Icon
                    size={isCreate ? 23 : 21}
                    strokeWidth={isActive || isCreate ? 2.25 : 1.75}
                  />
                  {item.id === 'chat' && chatBadgeCount > 0 && (
                    <span className="ml-0.5 text-[10px] font-bold text-[#5B46F6] tabular-nums">
                      {chatBadgeCount > 99 ? '99+' : chatBadgeCount}
                    </span>
                  )}
                </div>
                <span className={`text-[10px] tracking-tight ${isActive ? 'font-bold' : 'font-medium'}`}>
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Desktop Side Rail Navigation */}
      <aside
        aria-label="데스크톱 메뉴"
        className="hidden lg:fixed lg:top-14 lg:bottom-0 lg:left-0 lg:z-30 lg:flex lg:w-60 lg:flex-col lg:border-r lg:border-slate-200/80 lg:bg-white lg:px-4 lg:py-6"
      >
        <div className="space-y-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`flex min-h-[44px] w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors whitespace-nowrap ${
                  item.id === 'create'
                    ? 'mt-3 bg-[#5B46F6] text-white hover:bg-[#4A35E0]'
                    : isActive
                      ? 'bg-[#F1EFFD] text-[#5B46F6]'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon size={19} strokeWidth={isActive ? 2.2 : 1.8} />
                  <span>{item.label}</span>
                </span>
                {item.id === 'chat' && chatBadgeCount > 0 && (
                  <span className="text-xs font-bold text-[#5B46F6] tabular-nums">
                    {chatBadgeCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </aside>
    </>
  );
}
