import React, { useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutGrid,
  FolderGit2,
  Rocket,
  Activity,
  Server,
  KeyRound,
  Cloud,
  Settings,
  Sun,
  Moon,
  Plus,
  ChevronRight,
  ChevronDown,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Layers,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import { apiFetch } from '../../lib/api';

const NAV_ITEMS = [
  { to: '/', label: 'Overview', icon: LayoutGrid },
  { to: '/projects', label: 'Projects', icon: FolderGit2 },
  { to: '/deploy', label: 'New Deployment', icon: Rocket },
  { to: '/deployments', label: 'Deployments', icon: Activity },
  { to: '/infrastructure', label: 'Infrastructure', icon: Server },
  { to: '/env-vars', label: 'Environment Vars', icon: KeyRound },
  { to: '/providers', label: 'Cloud Providers', icon: Cloud },
];

export function AppShell() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [projectsExpanded, setProjectsExpanded] = useState(true);

  const { data: projectsData } = useQuery({
    queryKey: ['projects-sidebar'],
    queryFn: () => apiFetch<{ projects: Array<{ id: string; name: string; framework: string }> }>('/projects'),
  });

  const currentNav = NAV_ITEMS.find((n) => (n.to === '/' ? location.pathname === '/' : location.pathname.startsWith(n.to))) || {
    label: 'Settings',
  };

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[#F5F7FA] dark:bg-black text-slate-900 dark:text-white">
      {/* 1. Leftmost Icon Rail (matches studio screenshot) */}
      <aside className="flex w-14 shrink-0 flex-col items-center justify-between border-r border-slate-200/80 dark:border-neutral-800 bg-white dark:bg-[#0A0A0A] py-3">
        <div className="flex flex-col items-center gap-3">
          <Link
            to="/"
            title="CloudPilot"
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-500 dark:bg-white text-white dark:text-black shadow-sm hover:bg-brand-600 dark:hover:bg-neutral-200 transition"
          >
            <Layers className="h-5 w-5" />
          </Link>

          <div className="my-1 h-px w-6 bg-slate-200 dark:bg-slate-800" />

          <nav className="flex flex-col items-center gap-1.5">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  title={item.label}
                  className={({ isActive }) =>
                    `flex h-9 w-9 items-center justify-center rounded-xl transition ${
                      isActive
                        ? 'bg-brand-500/12 text-brand-600 dark:bg-white dark:text-black dark:hover:bg-neutral-200/20 dark:text-brand-400'
                        : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100'
                    }`
                  }
                >
                  <Icon className="h-[18px] w-[18px]" />
                </NavLink>
              );
            })}
          </nav>
        </div>

        <div className="flex flex-col items-center gap-2">
          <NavLink
            to="/settings"
            title="Settings"
            className={({ isActive }) =>
              `flex h-9 w-9 items-center justify-center rounded-xl transition ${
                isActive
                  ? 'bg-brand-500/12 text-brand-600 dark:bg-white dark:text-black dark:hover:bg-neutral-200/20 dark:text-brand-400'
                  : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100'
              }`
            }
          >
            <Settings className="h-[18px] w-[18px]" />
          </NavLink>

          <button
            onClick={logout}
            title="Sign out"
            className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 hover:bg-rose-500/10 hover:text-rose-500 transition"
          >
            <LogOut className="h-[18px] w-[18px]" />
          </button>

          <Link
            to="/settings"
            title={user?.name || 'Profile'}
            className="mt-1 flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-tr from-brand-500 to-violet-500 text-xs font-semibold text-white ring-2 ring-white dark:ring-[#0F1420]"
          >
            {user?.name?.charAt(0).toUpperCase() || 'C'}
          </Link>
        </div>
      </aside>

      {/* 2. Secondary Hierarchy Sidebar (collapsible, inspired by screenshot) */}
      {sidebarOpen && (
        <aside className="hidden md:flex w-60 shrink-0 flex-col border-r border-slate-200/80 dark:border-neutral-800 bg-white dark:bg-[#0A0A0A]">
          <div className="flex h-14 items-center justify-between border-b border-slate-200/80 dark:border-neutral-800 px-4">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold tracking-tight text-slate-900 dark:text-white">CloudPilot</span>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200/80 dark:border-emerald-500/20 px-2 py-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Live
              </span>
            </div>
            <button
              onClick={() => setSidebarOpen(false)}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              title="Collapse sidebar"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-3 py-3 space-y-5">
            {/* Navigation Section */}
            <div>
              <p className="px-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-1.5">
                Platform
              </p>
              <div className="space-y-0.5">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.to === '/'}
                      className={({ isActive }) =>
                        `flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] font-medium transition ${
                          isActive
                            ? 'bg-slate-100 text-slate-900 dark:bg-slate-800/80 dark:text-white'
                            : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/40 dark:hover:text-slate-200'
                        }`
                      }
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{item.label}</span>
                    </NavLink>
                  );
                })}
              </div>
            </div>

            {/* Projects Tree */}
            <div>
              <button
                onClick={() => setProjectsExpanded((p) => !p)}
                className="flex w-full items-center justify-between px-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-1.5"
              >
                <span>Projects</span>
                {projectsExpanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
              </button>

              {projectsExpanded && (
                <div className="space-y-0.5">
                  {projectsData?.projects?.slice(0, 6).map((p) => (
                    <Link
                      key={p.id}
                      to={`/projects/${p.id}`}
                      className="flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/50 hover:text-slate-900 dark:hover:text-slate-200 transition"
                    >
                      <span className="truncate">{p.name}</span>
                      <span className="text-[10px] font-mono text-slate-400">{p.framework}</span>
                    </Link>
                  ))}
                  <Link
                    to="/projects?new=1"
                    className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-brand-600 dark:text-brand-400 hover:bg-brand-500/10 transition"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Project
                  </Link>
                </div>
              )}
            </div>
          </div>

          <div className="border-t p-3">
            <Link
              to="/settings"
              className="flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/50 transition"
            >
              <Settings className="h-4 w-4" />
              <span>Workspace Settings</span>
            </Link>
          </div>
        </aside>
      )}

      {/* 3. Main Content Column */}
      <div className="flex flex-1 flex-col min-w-0 overflow-hidden">
        {/* Top Bar */}
        <header className="flex h-14 shrink-0 items-center justify-between border-b border-slate-200/80 dark:border-neutral-800 bg-white dark:bg-[#0A0A0A] px-5">
          <div className="flex items-center gap-3">
            {!sidebarOpen && (
              <button
                onClick={() => setSidebarOpen(true)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-neutral-900"
                title="Expand sidebar"
              >
                <PanelLeftOpen className="h-4 w-4" />
              </button>
            )}
            <h1 className="text-sm font-semibold text-slate-900 dark:text-white">{currentNav.label}</h1>
          </div>

          {/* Center context pill (matches screenshot's Default / Homepage bar) */}
          <div className="hidden lg:flex items-center gap-2 rounded-full border border-slate-200/80 dark:border-neutral-800 bg-slate-50/80 dark:bg-black px-3.5 py-1 text-xs text-slate-600 dark:text-neutral-300">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Local Docker
            </span>
            <span className="text-slate-300 dark:text-neutral-700">|</span>
            <span className="text-slate-500 dark:text-neutral-400">AWS ECS Ready</span>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={toggleTheme}
              title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 dark:border-neutral-800 bg-white dark:bg-black text-slate-600 dark:text-neutral-300 hover:bg-slate-50 dark:hover:bg-neutral-900 transition"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <button
              onClick={() => navigate('/deploy')}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#111827] dark:bg-white px-4 py-1.5 text-xs font-semibold text-white dark:text-black hover:bg-slate-800 dark:hover:bg-neutral-200 shadow-sm transition"
            >
              <Plus className="h-3.5 w-3.5" />
              Deploy
            </button>
          </div>
        </header>

        {/* Workspace Canvas */}
        <main className="flex-1 overflow-y-auto p-5 md:p-6">
          <div className="mx-auto max-w-7xl">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
