import React, { useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  ChartNoAxesColumn,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  Shirt,
  ShoppingBag,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '@/features/auth/AuthContext';
import { cn } from '@/lib/utils';
import type { UserRole } from '@/types';

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: UserRole[];
}

const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Beranda', icon: LayoutDashboard, roles: ['OWNER', 'CASHIER'] },
  { to: '/kasir', label: 'Kasir', icon: ShoppingBag, roles: ['OWNER', 'CASHIER'] },
  { to: '/pesanan', label: 'Pesanan', icon: ClipboardList, roles: ['OWNER', 'CASHIER'] },
  { to: '/pelanggan', label: 'Pelanggan', icon: Users, roles: ['OWNER', 'CASHIER'] },
  { to: '/layanan', label: 'Layanan', icon: Shirt, roles: ['OWNER', 'CASHIER'] },
  { to: '/laporan', label: 'Laporan', icon: ChartNoAxesColumn, roles: ['OWNER'] },
  { to: '/pengaturan', label: 'Pengaturan', icon: Settings, roles: ['OWNER'] },
];

export function AppLayout() {
  const { profile, signOut } = useAuth();
  const location = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);

  const visibleNav = NAV_ITEMS.filter((item) =>
    profile ? item.roles.includes(profile.role) : false
  );

  const secondaryMobileNav = visibleNav.filter(
    (item) => !['/', '/kasir', '/pesanan'].includes(item.to)
  );

  const currentTitle =
    visibleNav.find((item) =>
      item.to === '/' ? location.pathname === '/' : location.pathname.startsWith(item.to)
    )?.label ?? 'Gleh Laundry POS';

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Desktop Sidebar (~220px) */}
      <aside className="no-print hidden md:flex md:w-[220px] md:shrink-0 md:flex-col border-r border-border bg-surface">
        <div className="flex h-16 items-center border-b border-border px-4">
          <NavLink to="/" className="flex items-center">
            <img
              src="/brand/logo-primary.png"
              alt="Gleh Laundry"
              className="h-10 w-auto object-contain"
            />
          </NavLink>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4" aria-label="Menu utama">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 rounded-md px-3 py-2.5 text-[14px] font-medium transition-colors',
                    isActive
                      ? 'bg-surface-muted text-brand-teal'
                      : 'text-foreground hover:bg-background'
                  )
                }
              >
                <Icon className="h-[18px] w-[18px] shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="border-t border-border p-3">
          <div className="px-2 py-1.5">
            <p className="truncate text-[13px] font-medium text-foreground">
              {profile?.full_name}
            </p>
            <p className="text-[12px] text-muted-foreground">
              {profile?.role === 'OWNER' ? 'Pemilik' : 'Kasir'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void signOut()}
            className="mt-1 flex w-full items-center gap-2.5 rounded-md px-2 py-2 text-[13px] font-medium text-muted-foreground hover:bg-surface-muted hover:text-danger transition-colors"
          >
            <LogOut className="h-4 w-4" />
            <span>Keluar</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Compact Top Bar */}
        <header className="no-print sticky top-0 z-20 flex h-14 items-center justify-between border-b border-border bg-surface px-4 md:px-6">
          <div className="flex items-center gap-3">
            <img
              src="/brand/logo-icon.png"
              alt="Gleh Laundry"
              className="h-7 w-7 object-contain md:hidden"
            />
            <span className="text-[15px] font-semibold text-brand-emerald md:text-[14px] md:font-medium md:text-muted-foreground">
              {currentTitle}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-[13px] font-medium leading-tight text-foreground">
                {profile?.full_name}
              </p>
              <p className="text-[11px] text-muted-foreground">
                {profile?.role === 'OWNER' ? 'Pemilik' : 'Kasir'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void signOut()}
              className="flex h-9 items-center gap-1.5 rounded-md border border-border px-2.5 text-[13px] text-muted-foreground hover:bg-surface-muted hover:text-foreground md:hidden"
              aria-label="Keluar"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </header>

        <main className="flex-1 px-4 py-5 pb-24 md:px-6 md:py-6 md:pb-8">
          <div className="mx-auto w-full max-w-[1280px]">
            <Outlet />
          </div>
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        className="no-print fixed bottom-0 left-0 right-0 z-30 flex h-16 items-center justify-around border-t border-border bg-surface md:hidden"
        aria-label="Navigasi seluler"
      >
        <NavLink
          to="/"
          end
          className={({ isActive }) =>
            cn(
              'flex min-h-[44px] min-w-[64px] flex-col items-center justify-center gap-1 text-[11px] font-medium',
              isActive ? 'text-brand-teal' : 'text-muted-foreground'
            )
          }
        >
          <LayoutDashboard className="h-5 w-5" />
          <span>Beranda</span>
        </NavLink>

        <NavLink
          to="/kasir"
          className={({ isActive }) =>
            cn(
              'flex min-h-[44px] min-w-[64px] flex-col items-center justify-center gap-1 text-[11px] font-medium',
              isActive ? 'text-brand-teal' : 'text-muted-foreground'
            )
          }
        >
          <ShoppingBag className="h-5 w-5" />
          <span>Kasir</span>
        </NavLink>

        <NavLink
          to="/pesanan"
          className={({ isActive }) =>
            cn(
              'flex min-h-[44px] min-w-[64px] flex-col items-center justify-center gap-1 text-[11px] font-medium',
              isActive ? 'text-brand-teal' : 'text-muted-foreground'
            )
          }
        >
          <ClipboardList className="h-5 w-5" />
          <span>Pesanan</span>
        </NavLink>

        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          className={cn(
            'flex min-h-[44px] min-w-[64px] flex-col items-center justify-center gap-1 text-[11px] font-medium',
            moreOpen ? 'text-brand-teal' : 'text-muted-foreground'
          )}
        >
          <Menu className="h-5 w-5" />
          <span>Lainnya</span>
        </button>
      </nav>

      {/* Mobile "Lainnya" Bottom Sheet */}
      {moreOpen && (
        <div
          className="no-print fixed inset-0 z-40 flex items-end bg-[#123B43]/35 md:hidden"
          onClick={() => setMoreOpen(false)}
        >
          <div
            className="w-full rounded-t-xl border-t border-border bg-surface p-4 pb-8 shadow-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <span className="text-[15px] font-semibold text-brand-emerald">Menu Lainnya</span>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-md text-muted-foreground hover:bg-surface-muted"
                aria-label="Tutup menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-1">
              {secondaryMobileNav.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setMoreOpen(false)}
                    className={({ isActive }) =>
                      cn(
                        'flex min-h-[44px] items-center gap-3 rounded-md px-3 py-2.5 text-[14px] font-medium',
                        isActive
                          ? 'bg-surface-muted text-brand-teal'
                          : 'text-foreground hover:bg-background'
                      )
                    }
                  >
                    <Icon className="h-5 w-5" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}

              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  void signOut();
                }}
                className="flex min-h-[44px] w-full items-center gap-3 rounded-md px-3 py-2.5 text-[14px] font-medium text-danger hover:bg-[#fceeee]"
              >
                <LogOut className="h-5 w-5" />
                <span>Keluar</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
