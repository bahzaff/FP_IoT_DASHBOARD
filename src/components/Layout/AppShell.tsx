import React, { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  BookOpen,
  ClipboardList,
  Database,
  MapPin,
  Menu,
  Moon,
  RefreshCw,
  Sprout,
  Sun,
  TriangleAlert,
  X,
} from 'lucide-react';
import { TOTAL_SESI } from '../../types/sensor';
import { useSensorSession } from '../../context/SensorSessionContext';
import { ArduinoGuideModal } from '../ArduinoGuideModal';
import { SoilGroupConfigModal } from '../SoilGroupConfigModal';

const PAGES = [
  { to: '/', label: 'Ukur', title: 'Ukur sampel tanah', icon: Activity },
  { to: '/logbook', label: `Catatan ${TOTAL_SESI} sesi`, title: `Catatan ${TOTAL_SESI} sesi`, icon: ClipboardList },
  { to: '/classification', label: 'Klasifikasi', title: 'Klasifikasi kondisi tanah', icon: BarChart3 },
];

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    theme,
    toggleTheme,
    connectionMode,
    disconnectAll,
    completedSessionsCount,
    isGuideOpen,
    setIsGuideOpen,
    setIsGroupConfigOpen,
    dbConnected,
    isSyncingDb,
    refreshFromNeon,
    alertMessage,
    clearAlert,
  } = useSensorSession();

  const [menuOpen, setMenuOpen] = useState(false);
  const { pathname } = useLocation();
  const title = PAGES.find((p) => p.to === pathname)?.title ?? PAGES[0].title;

  const sideItem = 'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold';

  return (
    <div className="min-h-screen lg:flex">
      {menuOpen && (
        <div className="fixed inset-0 z-40 bg-black/60 lg:hidden" onClick={() => setMenuOpen(false)} />
      )}

      <aside
        className={`fixed top-0 left-0 z-50 flex h-screen w-64 shrink-0 flex-col bg-side p-3 text-onside lg:sticky lg:visible lg:translate-x-0 ${
          menuOpen ? 'translate-x-0' : 'invisible -translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between px-2 py-2">
          <div className="flex items-center gap-2.5 text-lg font-extrabold">
            <Sprout className="h-6 w-6" />
            SOIL MQ5
          </div>
          <button onClick={() => setMenuOpen(false)} className="p-1 lg:hidden" aria-label="Tutup menu">
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="mt-4 space-y-1">
          {PAGES.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              onClick={() => setMenuOpen(false)}
              className={({ isActive }) =>
                `${sideItem} ${isActive ? 'bg-onside text-side' : 'hover:bg-onside/10'}`
              }
            >
              <Icon className="h-4 w-4" />
              <span className="flex-1">{label}</span>
              {to === '/logbook' && <span className="font-mono text-xs">{completedSessionsCount}/{TOTAL_SESI}</span>}
            </NavLink>
          ))}
        </nav>

        <div className="mt-6 space-y-1 border-t border-onside/20 pt-3">
          <button
            className={`${sideItem} hover:bg-onside/10`}
            onClick={() => {
              setIsGroupConfigOpen(true);
              setMenuOpen(false);
            }}
          >
            <MapPin className="h-4 w-4" />
            Nama lokasi (G0–G3)
          </button>
          <button
            className={`${sideItem} hover:bg-onside/10`}
            onClick={() => {
              setIsGuideOpen(true);
              setMenuOpen(false);
            }}
          >
            <BookOpen className="h-4 w-4" />
            Kode alat ESP32
          </button>
        </div>

        <div className="mt-auto px-2 pb-1 text-xs">
          {dbConnected ? (
            <button onClick={() => void refreshFromNeon()} className="flex items-center gap-2">
              <Database className="h-3.5 w-3.5" />
              Tersambung ke Neon DB
              <RefreshCw className={`h-3 w-3 ${isSyncingDb ? 'animate-spin' : ''}`} />
            </button>
          ) : (
            <span>Data disimpan di browser ini saja</span>
          )}
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="flex items-center gap-3 border-b border-line bg-panel px-4 py-2.5 sm:px-6">
          <button
            onClick={() => setMenuOpen(true)}
            className="-ml-1 rounded-lg p-1.5 lg:hidden"
            aria-label="Buka menu"
          >
            <Menu className="h-6 w-6" />
          </button>
          <h1 className="flex-1 truncate text-lg font-extrabold">{title}</h1>
          <button
            onClick={toggleTheme}
            className="btn-secondary !p-2"
            aria-label={theme === 'dark' ? 'Pakai tema terang' : 'Pakai tema gelap'}
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </header>

        {connectionMode === 'simulator' && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-warn px-4 py-2 text-center text-sm font-extrabold text-panel"
          >
            <TriangleAlert className="h-4 w-4" />
            <span>Mode Simulator: angka ini palsu, bukan dari alat</span>
            <button onClick={() => void disconnectAll()} className="underline underline-offset-4">
              Matikan
            </button>
          </div>
        )}

        <main className="mx-auto w-full max-w-5xl space-y-4 px-3 py-3 sm:px-6 sm:py-5">
          {alertMessage && (
            <div
              role="alert"
              className="flex items-start justify-between gap-3 rounded-xl border border-soil bg-panel px-4 py-3 text-sm font-semibold"
            >
              <span>{alertMessage}</span>
              <button onClick={clearAlert} aria-label="Tutup pesan">
                <X className="h-4 w-4" />
              </button>
            </div>
          )}
          {children}
        </main>
      </div>

      <ArduinoGuideModal isOpen={isGuideOpen} onClose={() => setIsGuideOpen(false)} />
      <SoilGroupConfigModal />
    </div>
  );
};
