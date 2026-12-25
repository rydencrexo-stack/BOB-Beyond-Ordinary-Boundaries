// src/components/layout/AppLayout.tsx
import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Car,
  FilePlus2,
  FileText,
  History,
  Home,
  LayoutDashboard,
  LayoutGrid,
  LogOut,
  Menu,
  Plus,
  Search,
  Settings,
  Shield,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { BrandLogo } from '../common/BrandLogo.tsx';
import { CommandSearchModal } from '../common/CommandSearchModal.tsx';
import { useAuth } from '../../contexts/AuthContext.tsx';
import { canEdit, roleLabel } from '../../utils/format.ts';

interface AppLayoutProps {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  breadcrumbs?: Array<{ label: string; to?: string }>;
  pendingCount?: number;
  children: ReactNode;
}

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/humans', label: 'Human Intelligence', icon: Users, end: false },
  { to: '/vehicles', label: 'Vehicle Intelligence', icon: Car, end: false },
  { to: '/search', label: 'Search Database', icon: Search, end: false },
  { to: '/reports', label: 'Reports', icon: FileText, end: false },
  { to: '/settings', label: 'Settings', icon: Settings, end: false },
];

type DockGroupKey = 'intel' | 'search' | 'reports' | 'more';

interface DockSubItem {
  label: string;
  icon: typeof Users;
  to?: string;
  onClick?: () => void;
  danger?: boolean;
}

export function AppLayout({
  title,
  subtitle,
  actions,
  breadcrumbs,
  pendingCount = 0,
  children,
}: AppLayoutProps) {
  const { session, signOutUser } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [activeSheet, setActiveSheet] = useState<DockGroupKey | null>(null);
  const [cmdSearchOpen, setCmdSearchOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const allowEdit = canEdit(session?.role);

  useEffect(() => {
    setActiveSheet(null);
    setMobileOpen(false);
  }, [location.pathname, location.search]);

  // Global Ctrl+K / Cmd+K live search shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setActiveSheet(null);
        setCmdSearchOpen((v) => !v);
      } else if (e.key === 'Escape' && activeSheet) {
        setActiveSheet(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeSheet]);

  const handleLogout = async () => {
    setActiveSheet(null);
    await signOutUser();
    navigate('/login');
  };

  const user = session?.user;
  const org = session?.organization;
  const initials = (user?.displayName || user?.email || 'U')
    .split(/\s+|@/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  const pathname = location.pathname;
  const isHomeActive = pathname === '/';
  const isIntelActive = pathname.startsWith('/humans') || pathname.startsWith('/vehicles');
  const isSearchActive = pathname.startsWith('/search');
  const isReportsActive = pathname.startsWith('/reports');
  const isMoreActive = pathname.startsWith('/settings');

  const dockGroups: Record<DockGroupKey, { title: string; items: DockSubItem[] }> = {
    intel: {
      title: 'Intelligence',
      items: [
        { label: 'Human Intelligence', icon: Users, to: '/humans' },
        ...(allowEdit ? [{ label: 'Add Human Record', icon: UserPlus, to: '/humans?new=1' }] : []),
        { label: 'Vehicle Intelligence', icon: Car, to: '/vehicles' },
        ...(allowEdit ? [{ label: 'Add Vehicle Record', icon: Plus, to: '/vehicles?new=1' }] : []),
      ],
    },
    search: {
      title: 'Search',
      items: [
        { label: 'Live Search (Ctrl+K)', icon: Search, onClick: () => { setActiveSheet(null); setCmdSearchOpen(true); } },
        { label: 'Human Registry', icon: Users, to: '/search?mode=human' },
        { label: 'Vehicle Registry', icon: Car, to: '/search?mode=vehicle' },
      ],
    },
    reports: {
      title: 'Reports',
      items: [
        { label: 'Report Generator', icon: FilePlus2, to: '/reports' },
        { label: 'Report History', icon: History, to: '/reports?tab=history' },
      ],
    },
    more: {
      title: 'More',
      items: [
        { label: 'Workspace Settings', icon: Settings, to: '/settings' },
        { label: 'Dashboard Overview', icon: LayoutDashboard, to: '/' },
        { label: 'Sign Out', icon: LogOut, onClick: () => void handleLogout(), danger: true },
      ],
    },
  };

  const toggleSheet = (key: DockGroupKey) => {
    setActiveSheet((prev) => (prev === key ? null : key));
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#101116]/95 backdrop-blur-xl border-r border-white/8">
      {/* Brand */}
      <div className="px-4 h-14 flex items-center justify-between border-b border-white/8 shrink-0">
        <NavLink
          to="/"
          onClick={() => setMobileOpen(false)}
          className="flex items-center gap-2.5 min-w-0 bob-press"
        >
          <BrandLogo size={28} />
          <div className="min-w-0">
            <div className="text-sm font-display font-bold tracking-[0.06em] text-[#f8fafc] leading-tight">
              BOB
            </div>
            <div className="text-[10px] text-[#858797] leading-tight truncate">
              Beyond Ordinary Boundaries
            </div>
          </div>
        </NavLink>
        <button
          type="button"
          className="lg:hidden p-2 -mr-1 text-[#858797] hover:text-[#f8fafc] cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full hover:bg-white/6 bob-press"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation menu"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Workspace label */}
      <div className="px-4 py-2.5 border-b border-white/8">
        <div className="text-[10px] text-[#858797] font-medium uppercase tracking-wider">Workspace</div>
        <div className="text-[12.5px] text-[#f8fafc] font-medium truncate mt-0.5">
          {org?.name || 'Authorized Workspace'}
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-2.5 space-y-0.5" aria-label="Main navigation">
        {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            onClick={() => setMobileOpen(false)}
            className={({ isActive }) =>
              `bob-press relative flex items-center gap-2.5 px-3 py-2 rounded-full text-[13px] font-medium whitespace-nowrap ${
                isActive
                  ? 'bg-[#e11d48]/16 text-[#f8fafc] border border-[#e11d48]/35'
                  : 'text-[#c8cbd8] border border-transparent hover:text-[#f8fafc] hover:bg-white/5'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <Icon
                  className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#ff3355]' : 'text-[#858797]'}`}
                  strokeWidth={isActive ? 2.1 : 1.75}
                />
                <span className="truncate">{label}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>

      {/* User Footer */}
      <div className="p-2.5 border-t border-white/8 shrink-0">
        <div className="flex items-center gap-2.5 px-2 py-1.5 rounded-2xl">
          {user?.photoUrl ? (
            <img
              src={user.photoUrl}
              alt={user.displayName || user.email}
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-full object-cover border border-white/14 shrink-0"
            />
          ) : (
            <div className="w-8 h-8 rounded-full bg-[#1c1e28] border border-white/14 flex items-center justify-center text-xs font-semibold text-[#f8fafc] shrink-0">
              {initials}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="text-[12.5px] font-medium text-[#f8fafc] truncate">
              {user?.displayName || user?.email?.split('@')[0]}
            </div>
            <div className="text-[10.5px] text-[#858797] truncate">
              {roleLabel(session?.role)} · {user?.email}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void handleLogout()}
          className="mt-1.5 w-full flex items-center justify-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium text-[#c8cbd8] glass-btn cursor-pointer bob-press"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#08090d] text-[#f8fafc] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-[236px] shrink-0 fixed inset-y-0 left-0 z-30">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-[264px] max-w-[82vw] h-full z-10">{sidebarContent}</aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 lg:pl-[236px] min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 h-13 lg:h-14 bg-[#08090d]/85 backdrop-blur-xl border-b border-white/8 px-3 md:px-5 flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden -ml-1 w-9 h-9 rounded-full flex items-center justify-center text-[#c8cbd8] hover:text-[#f8fafc] hover:bg-white/6 cursor-pointer bob-press"
              aria-label="Open navigation menu"
            >
              <Menu className="w-4.5 h-4.5" />
            </button>
            <div className="min-w-0">
              {breadcrumbs && breadcrumbs.length > 0 ? (
                <div className="hidden sm:flex items-center gap-1.5 text-[11px] text-[#858797] leading-none mb-0.5 truncate">
                  {breadcrumbs.map((crumb, idx) => (
                    <span key={crumb.label} className="inline-flex items-center gap-1.5 min-w-0">
                      {idx > 0 && <span aria-hidden="true">/</span>}
                      {crumb.to ? (
                        <NavLink
                          to={crumb.to}
                          className="hover:text-[#f8fafc] transition-colors whitespace-nowrap"
                        >
                          {crumb.label}
                        </NavLink>
                      ) : (
                        <span className="text-[#c8cbd8] truncate">{crumb.label}</span>
                      )}
                    </span>
                  ))}
                </div>
              ) : null}
              <h1 className="font-display text-[15px] md:text-[17px] font-semibold tracking-tight text-[#f8fafc] truncate leading-tight">
                {title}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Compact Short Search Bar with Ctrl+K shortcut */}
            <button
              type="button"
              onClick={() => setCmdSearchOpen(true)}
              aria-label="Open live search (Ctrl+K)"
              className="hidden sm:inline-flex items-center justify-between gap-2.5 w-[170px] md:w-[205px] h-8 px-3 rounded-full glass-btn text-xs text-[#858797] hover:text-[#f8fafc] cursor-pointer bob-press"
            >
              <span className="inline-flex items-center gap-1.5 truncate">
                <Search className="w-3.5 h-3.5 shrink-0" />
                <span>Search...</span>
              </span>
              <kbd className="inline-flex items-center px-1.5 py-0.5 rounded-full bg-white/8 border border-white/10 text-[9.5px] font-mono text-[#c8cbd8] leading-none shrink-0">
                Ctrl K
              </kbd>
            </button>

            {actions}

            <button
              type="button"
              onClick={() => setCmdSearchOpen(true)}
              aria-label="Live search"
              className="sm:hidden w-8.5 h-8.5 rounded-full glass-btn flex items-center justify-center text-[#c8cbd8] hover:text-[#f8fafc] cursor-pointer bob-press"
            >
              <Search className="w-4 h-4" />
            </button>
            <NavLink
              to="/settings"
              aria-label="Open settings"
              className="lg:hidden relative w-8.5 h-8.5 rounded-full glass-btn flex items-center justify-center text-[#c8cbd8] hover:text-[#f8fafc] bob-press"
            >
              <Settings className="w-4 h-4" />
              {pendingCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-[#e11d48] text-white text-[9.5px] font-bold flex items-center justify-center shadow-[0_0_8px_rgba(225,29,72,0.7)] tabular-nums">
                  {pendingCount > 99 ? '99+' : pendingCount}
                </span>
              )}
            </NavLink>
          </div>
        </header>

        {/* Main Viewport — tightened crisp spacing */}
        <main className="flex-1 px-3 md:px-5 py-3.5 md:py-4 pb-28 lg:pb-6 max-w-[1440px] w-full mx-auto">
          {subtitle && (
            <p className="text-[13px] text-[#858797] mb-3.5 max-w-3xl leading-snug">{subtitle}</p>
          )}
          {children}
        </main>
      </div>

      {/* Global Ctrl+K Live Search Palette */}
      <CommandSearchModal open={cmdSearchOpen} onClose={() => setCmdSearchOpen(false)} />

      {/* Dismiss overlay when a mobile subsection sheet is open */}
      {activeSheet && (
        <div
          className="lg:hidden fixed inset-0 z-30 bg-black/35 backdrop-blur-[2px]"
          onClick={() => setActiveSheet(null)}
          aria-hidden="true"
        />
      )}

      {/* BLACKEVIL Floating Mobile Glass Bottom Dock + Subsection Popover Sheets */}
      <div className="lg:hidden fixed bottom-2.5 left-3 right-3 z-40 flex flex-col items-center pointer-events-none">
        {activeSheet && (
          <div
            role="dialog"
            aria-label={dockGroups[activeSheet].title}
            className="pointer-events-auto bob-sheet-up mb-2.5 w-full max-w-[392px] rounded-[24px] p-3.5 border border-white/12 bg-[#12131b]/88 backdrop-blur-2xl shadow-[0_24px_56px_rgba(0,0,0,0.9),inset_0_1px_rgba(255,255,255,0.12)]"
          >
            <div className="flex items-center justify-between pb-2.5 mb-1.5 border-b border-white/10">
              <div className="flex items-center gap-2">
                <span className="w-[3.5px] h-4 rounded-full bg-gradient-to-b from-[#ff3355] to-[#e11d48]" />
                <span className="font-display text-[13.5px] font-semibold text-[#f8fafc]">
                  {dockGroups[activeSheet].title}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveSheet(null)}
                aria-label="Close section menu"
                className="w-7 h-7 rounded-full flex items-center justify-center text-[#858797] hover:text-[#f8fafc] hover:bg-white/8 cursor-pointer bob-press"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="space-y-0.5">
              {dockGroups[activeSheet].items.map((item) => {
                const Icon = item.icon;
                const isItemActive = item.to
                  ? location.pathname + location.search === item.to ||
                    (item.to === location.pathname && !location.search)
                  : false;

                if (item.onClick) {
                  return (
                    <button
                      key={item.label}
                      type="button"
                      onClick={item.onClick}
                      className={`bob-press w-full flex items-center gap-3 px-3 py-2.5 rounded-2xl text-[13px] font-medium cursor-pointer text-left ${
                        item.danger
                          ? 'text-[#fda4af] hover:bg-[#e11d48]/14'
                          : 'text-[#e2e8f0] hover:bg-white/6'
                      }`}
                    >
                      <Icon className="w-[17px] h-[17px] shrink-0" strokeWidth={1.75} />
                      <span>{item.label}</span>
                    </button>
                  );
                }

                return (
                  <NavLink
                    key={item.label}
                    to={item.to!}
                    onClick={() => setActiveSheet(null)}
                    className={`bob-press flex items-center gap-3 px-3 py-2.5 rounded-2xl text-[13px] font-medium ${
                      isItemActive
                        ? 'bg-[#e11d48]/16 text-[#f8fafc] border border-[#e11d48]/30'
                        : 'text-[#d1d5db] hover:text-[#f8fafc] hover:bg-white/6 border border-transparent'
                    }`}
                  >
                    <Icon
                      className={`w-[17px] h-[17px] shrink-0 ${
                        isItemActive ? 'text-[#ff3355]' : 'text-[#9ca3af]'
                      }`}
                      strokeWidth={1.75}
                    />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </div>
          </div>
        )}

        <nav
          aria-label="Mobile navigation"
          className="pointer-events-auto relative w-full max-w-[392px] h-[64px] glass-bar rounded-[32px] px-2 flex items-center justify-between"
        >
          <button
            type="button"
            onClick={() => toggleSheet('intel')}
            aria-expanded={activeSheet === 'intel'}
            className={`bob-press relative flex-1 flex flex-col items-center justify-center h-[50px] rounded-full gap-1 cursor-pointer select-none ${
              activeSheet === 'intel' || isIntelActive
                ? 'bg-[#e11d48]/16 border border-[#e11d48]/35 text-[#ff3355]'
                : 'text-[#c8cbd8]/80 hover:text-[#f8fafc] border border-transparent'
            }`}
          >
            <div className="relative">
              <Shield
                className="w-[18px] h-[18px]"
                strokeWidth={activeSheet === 'intel' || isIntelActive ? 2.1 : 1.7}
              />
              {pendingCount > 0 && (
                <span className="absolute -top-1.5 -right-2.5 min-w-[15px] h-[15px] px-1 rounded-full bg-[#e11d48] text-white text-[9px] font-bold flex items-center justify-center shadow-[0_0_8px_rgba(225,29,72,0.85)] tabular-nums">
                  {pendingCount > 99 ? '99' : pendingCount}
                </span>
              )}
            </div>
            <span className="text-[10px] font-medium leading-none tracking-tight">Intel</span>
            {(activeSheet === 'intel' || isIntelActive) && (
              <span aria-hidden="true" className="absolute bottom-[4px] w-3.5 h-[2px] rounded-full bg-[#ff3355]" />
            )}
          </button>

          <button
            type="button"
            onClick={() => toggleSheet('search')}
            aria-expanded={activeSheet === 'search'}
            className={`bob-press relative flex-1 flex flex-col items-center justify-center h-[50px] rounded-full gap-1 cursor-pointer select-none ${
              activeSheet === 'search' || isSearchActive
                ? 'bg-[#e11d48]/16 border border-[#e11d48]/35 text-[#ff3355]'
                : 'text-[#c8cbd8]/80 hover:text-[#f8fafc] border border-transparent'
            }`}
          >
            <Search
              className="w-[18px] h-[18px]"
              strokeWidth={activeSheet === 'search' || isSearchActive ? 2.1 : 1.7}
            />
            <span className="text-[10px] font-medium leading-none tracking-tight">Search</span>
            {(activeSheet === 'search' || isSearchActive) && (
              <span aria-hidden="true" className="absolute bottom-[4px] w-3.5 h-[2px] rounded-full bg-[#ff3355]" />
            )}
          </button>

          <div className="flex flex-col items-center justify-end w-[74px] h-full pb-1.5 relative">
            <NavLink
              to="/"
              onClick={() => setActiveSheet(null)}
              aria-label="Home Dashboard"
              className={`-mt-9 w-[56px] h-[56px] rounded-full p-[2px] flex items-center justify-center transition-transform active:scale-90 ${
                isHomeActive ? 'dock-home-ring' : 'dock-home-ring-idle'
              }`}
            >
              <span className="w-full h-full rounded-full bg-[#101118] flex items-center justify-center">
                <Home
                  className={`w-[21px] h-[21px] transition-colors ${
                    isHomeActive ? 'text-[#f8fafc]' : 'text-[#c8cbd8]'
                  }`}
                  strokeWidth={2}
                />
              </span>
            </NavLink>
            <span
              className={`mt-1 text-[10px] font-semibold leading-none tracking-tight ${
                isHomeActive ? 'text-[#fbbf24]' : 'text-[#c8cbd8]/85'
              }`}
            >
              Home
            </span>
          </div>

          <button
            type="button"
            onClick={() => toggleSheet('reports')}
            aria-expanded={activeSheet === 'reports'}
            className={`bob-press relative flex-1 flex flex-col items-center justify-center h-[50px] rounded-full gap-1 cursor-pointer select-none ${
              activeSheet === 'reports' || isReportsActive
                ? 'bg-[#e11d48]/16 border border-[#e11d48]/35 text-[#ff3355]'
                : 'text-[#c8cbd8]/80 hover:text-[#f8fafc] border border-transparent'
            }`}
          >
            <FileText
              className="w-[18px] h-[18px]"
              strokeWidth={activeSheet === 'reports' || isReportsActive ? 2.1 : 1.7}
            />
            <span className="text-[10px] font-medium leading-none tracking-tight">Reports</span>
            {(activeSheet === 'reports' || isReportsActive) && (
              <span aria-hidden="true" className="absolute bottom-[4px] w-3.5 h-[2px] rounded-full bg-[#ff3355]" />
            )}
          </button>

          <button
            type="button"
            onClick={() => toggleSheet('more')}
            aria-expanded={activeSheet === 'more'}
            className={`bob-press relative flex-1 flex flex-col items-center justify-center h-[50px] rounded-full gap-1 cursor-pointer select-none ${
              activeSheet === 'more' || isMoreActive
                ? 'bg-[#e11d48]/16 border border-[#e11d48]/35 text-[#ff3355]'
                : 'text-[#c8cbd8]/80 hover:text-[#f8fafc] border border-transparent'
            }`}
          >
            <LayoutGrid
              className="w-[18px] h-[18px]"
              strokeWidth={activeSheet === 'more' || isMoreActive ? 2.1 : 1.7}
            />
            <span className="text-[10px] font-medium leading-none tracking-tight">More</span>
            {(activeSheet === 'more' || isMoreActive) && (
              <span aria-hidden="true" className="absolute bottom-[4px] w-3.5 h-[2px] rounded-full bg-[#ff3355]" />
            )}
          </button>
        </nav>
      </div>
    </div>
  );
}
