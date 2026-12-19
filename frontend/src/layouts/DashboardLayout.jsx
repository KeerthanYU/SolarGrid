import { useMemo, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  FileCheck2,
  Gauge,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  Repeat,
  Users,
  X,
} from 'lucide-react';
import { Logo } from '../components/Logo';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../hooks/useAuth';
import { getRoleHomePath } from '../utils/formatters';

function getNavItems(userRole) {
  const home = getRoleHomePath(userRole);

  if (userRole === 'ADMIN') {
    return [
      { label: 'Admin Dashboard', to: home, icon: LayoutDashboard, end: true },
      { label: 'Households', to: '/admin/households', icon: Home },
      { label: 'Smart Meters', to: '/admin/meters', icon: Gauge },
      { label: 'User Accounts', to: '/admin/users', icon: Users },
      { label: 'Energy Monitoring', to: '/energy', icon: Activity },
      { label: 'P2P Marketplace', to: '/marketplace', icon: Repeat },
      { label: 'Settlements', to: '/settlements', icon: FileCheck2 },
      { label: 'Analytics', to: '/analytics', icon: BarChart3 },
    ];
  }

  return [
    {
      label: userRole === 'PROSUMER' ? 'Prosumer Dashboard' : 'Consumer Dashboard',
      to: home,
      icon: LayoutDashboard,
      end: true,
    },
    { label: 'Energy Monitoring', to: '/energy', icon: Activity },
    { label: 'P2P Marketplace', to: '/marketplace', icon: Repeat },
    { label: 'Settlements', to: '/settlements', icon: FileCheck2 },
    { label: 'Analytics', to: '/analytics', icon: BarChart3 },
  ];
}

export default function DashboardLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const navItems = useMemo(() => getNavItems(user?.userRole), [user?.userRole]);

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
      navigate('/login', { replace: true });
    } finally {
      setLoggingOut(false);
    }
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-slate-900 text-slate-200">
      <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
        <Link to="/" onClick={() => setSidebarOpen(false)}>
          <Logo dark />
        </Link>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          Navigation
        </p>
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      {/* Household & Account Footer inside Sidebar */}
      <div className="border-t border-slate-800 p-4">
        {user?.household ? (
          <div className="mb-3 rounded-lg border border-slate-800 bg-slate-800/60 p-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-white">House #{user.houseId}</span>
              <StatusBadge value={user.household.role} />
            </div>
            <p className="mt-1 truncate text-slate-400">{user.household.address}</p>
            {user.meter && (
              <p className="mt-1.5 font-mono text-[11px] text-emerald-400">
                {user.meter.meterNumber} · {user.meter.meterStatus}
              </p>
            )}
          </div>
        ) : (
          <div className="mb-3 rounded-lg border border-slate-800 bg-slate-800/60 p-3 text-xs">
            <p className="font-semibold text-white">Microgrid Control</p>
            <p className="mt-0.5 text-slate-400">Full Neighborhood Scope</p>
          </div>
        )}

        <button
          type="button"
          onClick={handleLogout}
          disabled={loggingOut}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700 disabled:opacity-50"
        >
          <LogOut className="h-3.5 w-3.5" />
          {loggingOut ? 'Signing Out...' : 'Sign Out'}
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden w-64 shrink-0 lg:sticky lg:top-0 lg:block lg:h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative z-50 w-72 max-w-[85vw]">{sidebarContent}</aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <p className="text-xs font-medium text-slate-500">
                SOLARGRID · P2P Microgrid Management
              </p>
              <p className="text-sm font-semibold text-slate-900">
                Welcome back, {user?.name}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-xs font-semibold text-slate-900">{user?.email}</p>
              <p className="text-[11px] text-slate-500">
                {user?.houseId ? `Linked House #${user.houseId}` : 'System Administrator'}
              </p>
            </div>
            <StatusBadge value={user?.userRole} />
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-7xl animate-fade-up">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
