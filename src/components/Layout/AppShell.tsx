import React, { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Clock,
  Cpu,
  Database,
  Menu,
  Moon,
  Radio,
  RefreshCw,
  Sliders,
  Sun,
  Usb,
  Wifi,
  X,
} from 'lucide-react';
import { useSensorSession } from '../../context/SensorSessionContext';
import { getGroupFromSession } from '../../types/sensor';
import { ArduinoGuideModal } from '../ArduinoGuideModal';
import { SoilGroupConfigModal } from '../SoilGroupConfigModal';

interface AppShellProps {
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({ children }) => {
  const {
    theme,
    toggleTheme,
    localClock,
    localDate,
    connectionMode,
    activeSessionCode,
    soilGroups,
    totalSamplingRows,
    completedSessionsCount,
    phase,
    isGuideOpen,
    setIsGuideOpen,
    setIsGroupConfigOpen,
    dbConnected,
    isSyncingDb,
    refreshFromNeon,
    alertMessage,
    clearAlert,
  } = useSensorSession();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const location = useLocation();
  const isClassificationPage = location.pathname.startsWith('/classification');
  const activeGroup = soilGroups[getGroupFromSession(activeSessionCode)];

  const statusMeta = {
    wifi: {
      label: 'Connected via WiFi',
      dot: 'bg-emerald-400',
      pill: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
      icon: Wifi,
    },
    serial: {
      label: 'Connected via Serial',
      dot: 'bg-sky-400',
      pill: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
      icon: Usb,
    },
    simulator: {
      label: 'Simulator Mode',
      dot: 'bg-amber-400 animate-pulse',
      pill: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
      icon: Radio,
    },
    disconnected: {
      label: 'Disconnected',
      dot: 'bg-zinc-400',
      pill: 'bg-white/10 text-zinc-300 border-white/15',
      icon: Wifi,
    },
  }[connectionMode];

  const navItems = [
    { to: '/', label: 'Live Monitoring & Akuisisi', icon: Activity, badge: `${completedSessionsCount}/20` },
    {
      to: '/classification',
      label: 'Data Classification',
      icon: BarChart3,
      badge: totalSamplingRows > 0 ? String(totalSamplingRows) : null,
    },
  ];

  const eqBars = [24, 50, 34, 78, 56, 94, 62, 82, 46, 70, 36, 26];

  return (
    <div className="min-h-screen flex bg-surface-light dark:bg-surface-dark text-zinc-900 dark:text-zinc-100 transition-colors duration-200">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar Navigation */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen flex flex-col border-r border-zinc-200/80 dark:border-zinc-800/80 bg-white/95 dark:bg-[#121215]/95 backdrop-blur-xl transition-all duration-300 ${
          sidebarCollapsed ? 'lg:w-20' : 'lg:w-64'
        } ${mobileMenuOpen ? 'translate-x-0 w-64' : '-translate-x-full lg:translate-x-0'}`}
      >
        {/* Brand */}
        <div className="h-16 px-4 flex items-center justify-between border-b border-zinc-200/70 dark:border-zinc-800/70">
          <div className="flex items-center gap-2.5 overflow-hidden">
            <div className="h-9 w-9 shrink-0 rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 flex items-center justify-center text-white shadow-glow">
              <Cpu className="h-5 w-5" />
            </div>
            {!sidebarCollapsed && (
              <div className="leading-tight truncate">
                <div className="font-extrabold tracking-tight text-sm text-zinc-900 dark:text-white">
                  SOIL<span className="text-brand-500">·MQ5</span>
                </div>
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  ESP32 Soil Classifier
                </div>
              </div>
            )}
          </div>
          <button
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <X className="h-5 w-5" />
          </button>
          <button
            onClick={() => setSidebarCollapsed((c) => !c)}
            className="hidden lg:flex p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800"
            title={sidebarCollapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
          >
            {sidebarCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>

        {/* Menu Links */}
        <nav className="flex-1 p-3 space-y-1.5">
          {!sidebarCollapsed && (
            <div className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
              Navigasi Utama
            </div>
          )}
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  `group flex items-center gap-3 px-3 py-2.5 rounded-2xl text-xs font-semibold transition-all ${
                    isActive
                      ? 'bg-brand-600 text-white shadow-glow'
                      : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/70 hover:text-zinc-900 dark:hover:text-white'
                  } ${sidebarCollapsed ? 'justify-center px-2' : ''}`
                }
                title={sidebarCollapsed ? item.label : undefined}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!sidebarCollapsed && (
                  <>
                    <span className="flex-1 truncate">{item.label}</span>
                    {item.badge && (
                      <span className="px-2 py-0.5 text-[10px] rounded-full bg-black/15 dark:bg-white/15 font-mono">
                        {item.badge}
                      </span>
                    )}
                  </>
                )}
              </NavLink>
            );
          })}

          <div className="pt-4 space-y-1">
            {!sidebarCollapsed && (
              <div className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                Konfigurasi & Alat
              </div>
            )}
            <button
              onClick={() => {
                setIsGroupConfigOpen(true);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-2xl text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/70 hover:text-zinc-900 dark:hover:text-white transition-colors ${
                sidebarCollapsed ? 'justify-center px-2' : ''
              }`}
              title="Edit Nama Tempat / Lokasi (G0–G3)"
            >
              <Sliders className="h-4 w-4 shrink-0 text-emerald-500" />
              {!sidebarCollapsed && <span className="truncate">Lokasi Sampel (G0–G3)</span>}
            </button>
            <button
              onClick={() => {
                setIsGuideOpen(true);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-2xl text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/70 hover:text-zinc-900 dark:hover:text-white transition-colors ${
                sidebarCollapsed ? 'justify-center px-2' : ''
              }`}
              title="Kode ESP32 (Arduino IDE)"
            >
              <BookOpen className="h-4 w-4 shrink-0 text-brand-500" />
              {!sidebarCollapsed && <span className="truncate">Kode ESP32 (Arduino)</span>}
            </button>
          </div>
        </nav>

        {/* Sidebar Footer: Active Session Badge */}
        <div className="p-3 border-t border-zinc-200/70 dark:border-zinc-800/70">
          <div
            className={`rounded-2xl bg-zinc-100/80 dark:bg-zinc-900/90 border border-zinc-200/70 dark:border-zinc-800 p-3 ${
              sidebarCollapsed ? 'flex justify-center' : ''
            }`}
          >
            {sidebarCollapsed ? (
              <span
                className="h-3 w-3 rounded-full"
                style={{ backgroundColor: activeGroup.color }}
              />
            ) : (
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-zinc-500 dark:text-zinc-400">Sesi Aktif</span>
                  <span
                    className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold text-white"
                    style={{ backgroundColor: activeGroup.color }}
                  >
                    {activeSessionCode}
                  </span>
                </div>
                <div className="text-xs font-bold text-zinc-800 dark:text-zinc-100 truncate">
                  {activeGroup.name}
                </div>
                <div className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
                  {totalSamplingRows} / 1.800 data
                </div>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Hero Header + Top Status Bar */}
        <header className="hero-glow text-white relative overflow-hidden border-b border-white/10">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-6">
            {/* Top Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <button
                  onClick={() => setMobileMenuOpen(true)}
                  className="lg:hidden p-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-white"
                >
                  <Menu className="h-5 w-5" />
                </button>

                <div className="hidden sm:flex items-center gap-1 p-1 rounded-full bg-white/[0.07] border border-white/10 backdrop-blur-md">
                  <NavLink
                    to="/"
                    end
                    className={({ isActive }) =>
                      `px-4 py-1.5 rounded-full text-xs font-semibold transition-all ${
                        isActive ? 'bg-brand-600 text-white shadow-glow' : 'text-zinc-300 hover:text-white'
                      }`
                    }
                  >
                    Live Monitoring & Akuisisi
                  </NavLink>
                  <NavLink
                    to="/classification"
                    className={({ isActive }) =>
                      `px-4 py-1.5 rounded-full text-xs font-semibold transition-all ${
                        isActive ? 'bg-brand-600 text-white shadow-glow' : 'text-zinc-300 hover:text-white'
                      }`
                    }
                  >
                    Data Classification
                  </NavLink>
                </div>
              </div>

              {/* Right Status Controls + Real-Time Local Clock */}
              <div className="flex items-center gap-2">
                <div
                  className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full border text-xs font-semibold backdrop-blur-md ${statusMeta.pill}`}
                >
                  <span className={`h-2 w-2 rounded-full ${statusMeta.dot}`} />
                  <span>{statusMeta.label}</span>
                </div>

                {/* Neon DB Cloud Sync Indicator + Manual Refresh */}
                <button
                  onClick={() => void refreshFromNeon()}
                  className={`hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-semibold backdrop-blur-md transition-colors ${
                    dbConnected
                      ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/25'
                      : 'bg-white/[0.07] border-white/10 text-zinc-400 hover:bg-white/15'
                  }`}
                  title={
                    dbConnected
                      ? 'Terhubung ke Neon PostgreSQL — klik untuk sinkronkan data terbaru'
                      : 'Neon DB belum terhubung (cek DATABASE_URL di .env)'
                  }
                >
                  <Database className="h-3.5 w-3.5" />
                  <span>{dbConnected ? 'Neon DB' : 'Local Only'}</span>
                  <RefreshCw className={`h-3 w-3 ${isSyncingDb ? 'animate-spin' : ''}`} />
                </button>

                {/* Real-Time Local Clock */}
                <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.08] border border-white/10 text-xs font-mono text-zinc-100">
                  <Clock className="h-3.5 w-3.5 text-brand-400" />
                  <span>{localClock}</span>
                </div>

                <button
                  onClick={() => setIsGroupConfigOpen(true)}
                  className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-white/[0.08] hover:bg-white/15 border border-white/10 text-zinc-100"
                >
                  <Sliders className="h-3.5 w-3.5 text-emerald-400" />
                  <span>G0–G3</span>
                </button>

                <button
                  onClick={() => setIsGuideOpen(true)}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-white/[0.08] hover:bg-white/15 border border-white/10 text-zinc-100"
                >
                  <BookOpen className="h-3.5 w-3.5 text-brand-400" />
                  <span>ESP32</span>
                </button>

                <button
                  onClick={toggleTheme}
                  className="p-2 rounded-full bg-white/[0.08] hover:bg-white/15 border border-white/10 text-zinc-100"
                  title={theme === 'dark' ? 'Beralih ke Light Mode' : 'Beralih ke Dark Mode'}
                >
                  {theme === 'dark' ? (
                    <Sun className="h-4 w-4 text-amber-300" />
                  ) : (
                    <Moon className="h-4 w-4 text-zinc-200" />
                  )}
                </button>
              </div>
            </div>

            {/* Hero Showcase Row */}
            <div className="mt-5 grid grid-cols-1 md:grid-cols-3 items-end gap-5">
              <div className="hidden md:flex flex-col items-start">
                <span className="text-[11px] uppercase tracking-wider text-zinc-400 font-medium">
                  Total Data Sampling
                </span>
                <div className="dot-digits text-4xl text-white mt-0.5 leading-none">
                  {String(totalSamplingRows).padStart(4, '0')}
                  <span className="text-lg text-zinc-400">/1800</span>
                </div>
                <div className="mt-1.5 text-[11px] font-mono text-zinc-400">
                  {completedSessionsCount} dari 20 sesi selesai · Interval 2 dtk
                </div>
              </div>

              <div className="text-center flex flex-col items-center">
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
                  {isClassificationPage ? 'Klasifikasi Kondisi Tanah' : 'Akuisisi Sensor Gas Tanah'}
                </h1>
                <p className="mt-1 text-xs sm:text-sm text-zinc-300/90">
                  {localDate} · Sesi{' '}
                  <span className="font-mono font-bold text-white">{activeSessionCode}</span> (
                  {activeGroup.name}) · Fase:{' '}
                  <span className="uppercase font-mono text-brand-400">{phase}</span>
                </p>
              </div>

              <div className="hidden md:flex flex-col items-end">
                <span className="text-[11px] uppercase tracking-wider text-zinc-400 font-medium">
                  5-Sensor Array Active
                </span>
                <div className="mt-2 flex items-end gap-1 h-8">
                  {eqBars.map((h, i) => (
                    <span
                      key={i}
                      style={{
                        height: `${connectionMode === 'disconnected' ? Math.max(15, h * 0.3) : h}%`,
                      }}
                      className={`w-[3px] rounded-full transition-all duration-300 ${
                        i > 8 ? 'bg-brand-500/85' : 'bg-white/75'
                      }`}
                    />
                  ))}
                </div>
                <div className="mt-1 text-[10px] font-mono text-zinc-400">
                  MQ-2 · MQ-3 · MQ-4 · MQ-8 · MQ-135
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* Alert Notification Banner */}
        {alertMessage && (
          <div className="max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 pt-4">
            <div className="flex items-start justify-between gap-3 rounded-2xl border border-brand-500/35 bg-brand-500/10 dark:bg-brand-500/15 px-4 py-3 text-xs sm:text-sm text-zinc-900 dark:text-amber-100">
              <span>{alertMessage}</span>
              <button
                onClick={clearAlert}
                className="p-1 rounded-lg hover:bg-brand-500/20 shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {children}
        </main>
      </div>

      <ArduinoGuideModal isOpen={isGuideOpen} onClose={() => setIsGuideOpen(false)} />
      <SoilGroupConfigModal />
    </div>
  );
};
