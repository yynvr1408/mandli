import React, { useState } from "react";
import { NavLink } from "react-router-dom";
import {
  LayoutDashboard,
  Mic,
  Volume2,
  ReceiptText,
  Package,
  Users,
  BookOpenCheck,
  Handshake,
  BarChart3,
  Settings,
  Menu,
  X,
  QrCode,
  Globe,
  Sparkles,
} from "lucide-react";
import { getLanguagePack } from "../i18n/translations";
import { GuidedSetupModal } from "./GuidedSetupModal";
import { LanguagePickerModal } from "./LanguagePickerModal";
import { OnlineStatusBadge } from "./StatusBadges";

interface Props {
  children: React.ReactNode;
  shopName: string;
  businessType: string;
  uiLanguage: string;
  onSelectUiLanguage: (locale: string) => void;
  onConfigChanged: () => void;
  isOnline: boolean;
  pendingSyncCount: number;
  onSyncNow: () => void;
}

export const Layout: React.FC<Props> = ({
  children,
  shopName,
  businessType,
  uiLanguage,
  onSelectUiLanguage,
  onConfigChanged,
  isOnline,
  pendingSyncCount,
  onSyncNow,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [langModalOpen, setLangModalOpen] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);

  const pack = getLanguagePack(uiLanguage);
  const t = pack.strings;

  const navItems = [
    { to: "/", label: t.navHome, icon: LayoutDashboard },
    { to: "/simple", label: t.navCounter, icon: Volume2 },
    { to: "/voice", label: t.navVoice, icon: Mic },
    { to: "/payments", label: t.navUpi, icon: QrCode },
    { to: "/transactions", label: t.navLedger, icon: ReceiptText },
    { to: "/inventory", label: t.navStock, icon: Package },
    { to: "/udhaar", label: t.navUdhaar, icon: BookOpenCheck },
    { to: "/customers", label: t.navCustomers, icon: Users },
    { to: "/group-buying", label: t.navGroupBuy, icon: Handshake },
    { to: "/reports", label: t.navReports, icon: BarChart3 },
    { to: "/settings", label: t.navSettings, icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col" dir={pack.direction}>
      {/* DESKTOP WEBSITE TOP NAVIGATION (>= md) */}
      <header className="hidden md:block sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto max-w-7xl px-6">
          <div className="flex h-16 items-center justify-between gap-4 border-b border-slate-100">
            <div className="flex items-center gap-3 min-w-0">
              <NavLink to="/" className="flex items-center gap-2.5 shrink-0">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-base font-black text-white shadow-sm">
                  M
                </div>
                <span className="text-xl font-black tracking-tight text-slate-900">Mandli</span>
              </NavLink>
              <span className="text-slate-300">|</span>
              <div className="min-w-0">
                <div className="truncate text-sm font-bold text-slate-800">{shopName}</div>
                <div className="text-[11px] capitalize text-slate-500">
                  {businessType} Store · Voice Business Assistant
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setSetupOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-700 hover:bg-indigo-100"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Guided Setup
              </button>
              <button
                type="button"
                onClick={() => setLangModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-800 hover:border-indigo-300 hover:bg-indigo-50"
                title="Choose from 23 Indian languages"
              >
                <Globe className="h-3.5 w-3.5 text-indigo-600" />
                <span>{pack.nativeName}</span>
                <span className="text-[10px] text-slate-400">({t.chooseLanguage})</span>
              </button>
              <OnlineStatusBadge
                isOnline={isOnline}
                pendingCount={pendingSyncCount}
                onSyncClick={onSyncNow}
              />
              <NavLink
                to="/simple"
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-bold text-white shadow-sm hover:bg-indigo-700"
              >
                <Mic className="h-4 w-4" />
                {t.speakNow}
              </NavLink>
            </div>
          </div>

          <nav className="flex items-center gap-1 overflow-x-auto py-2 no-scrollbar">
            {navItems.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === "/"}
                className={({ isActive }) =>
                  `inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold whitespace-nowrap transition-colors ${
                    isActive
                      ? "bg-indigo-50 text-indigo-700 border border-indigo-200"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 border border-transparent"
                  }`
                }
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{label}</span>
              </NavLink>
            ))}
          </nav>
        </div>

        {!pack.voiceSupported && (
          <div className="border-t border-amber-200 bg-amber-50 px-6 py-1.5 text-center text-xs font-semibold text-amber-900">
            {pack.name} interface active · Voice recognition currently operates in Telugu, Hindi, and English.
          </div>
        )}

        {!isOnline && (
          <div className="border-t border-rose-200 bg-rose-50 px-6 py-2 text-center text-xs font-semibold text-rose-800">
            You are offline — entries saved on this device will sync automatically when your connection returns.
          </div>
        )}
      </header>

      {/* MOBILE APP HEADER (< md) */}
      <header className="md:hidden sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur px-4">
        <div className="flex h-14 items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-600 text-sm font-black text-white shrink-0">
              M
            </div>
            <div className="min-w-0">
              <div className="truncate text-sm font-extrabold text-slate-900">Mandli</div>
              <div className="truncate text-[11px] text-slate-500">{shopName}</div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setSetupOpen(true)}
              className="rounded-full border border-indigo-200 bg-indigo-50 p-1.5 text-indigo-700"
              aria-label="Open Guided Setup"
            >
              <Sparkles className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setLangModalOpen(true)}
              className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-bold text-slate-800"
            >
              <Globe className="h-3 w-3 text-indigo-600" />
              <span className="max-w-[68px] truncate">{pack.nativeName}</span>
            </button>
            <OnlineStatusBadge
              isOnline={isOnline}
              pendingCount={pendingSyncCount}
              onSyncClick={onSyncNow}
            />
            <button
              type="button"
              onClick={() => setMobileMenuOpen((o) => !o)}
              className="rounded-xl border border-slate-200 bg-slate-50 p-2 text-slate-700"
              aria-label="Open App Menu"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {!pack.voiceSupported && (
          <div className="mb-1.5 rounded-lg bg-amber-50 border border-amber-200 px-3 py-1 text-[11px] font-medium text-amber-900">
            {pack.name} UI active · Voice uses Telugu / Hindi / English.
          </div>
        )}

        {!isOnline && (
          <div className="mb-2 rounded-lg bg-rose-50 border border-rose-200 px-3 py-1.5 text-[11px] font-medium text-rose-800">
            Offline mode — new entries queue safely on this phone.
          </div>
        )}
      </header>

      {/* MOBILE DRAWER MENU (< md, strictly between top bar and bottom bar) */}
      {mobileMenuOpen && (
        <div className="md:hidden fixed inset-x-0 top-14 bottom-16 z-40 overflow-y-auto bg-slate-900 p-4 text-white">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
            All Sections
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            {navItems.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === "/"}
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 rounded-2xl px-3.5 py-3.5 text-sm font-bold ${
                    isActive ? "bg-indigo-600 text-white" : "bg-slate-800 text-slate-200"
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{label}</span>
              </NavLink>
            ))}
          </div>
        </div>
      )}

      {/* MAIN CONTENT AREA */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 py-5 pb-24 md:px-6 md:py-8 md:pb-10">
        {children}
      </main>

      {/* MOBILE APP BOTTOM TAB BAR (< md ONLY) */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 h-16 border-t border-slate-200 bg-white/95 backdrop-blur grid grid-cols-6 shadow-[0_-4px_16px_rgba(15,23,42,0.06)]">
        {[
          { to: "/", label: t.navHome, icon: LayoutDashboard },
          { to: "/simple", label: t.speakNow, icon: Mic },
          { to: "/transactions", label: t.navLedger, icon: ReceiptText },
          { to: "/udhaar", label: t.navUdhaar, icon: BookOpenCheck },
          { to: "/inventory", label: t.navStock, icon: Package },
          { to: "/payments", label: t.navUpi, icon: QrCode },
        ].map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === "/"}
            onClick={() => setMobileMenuOpen(false)}
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold px-0.5 ${
                isActive ? "text-indigo-600" : "text-slate-500"
              }`
            }
          >
            <Icon className="h-4 w-4" />
            <span className="truncate max-w-full">{label}</span>
          </NavLink>
        ))}
      </nav>

      <LanguagePickerModal
        open={langModalOpen}
        selectedLocale={uiLanguage}
        onSelect={onSelectUiLanguage}
        onClose={() => setLangModalOpen(false)}
      />

      <GuidedSetupModal
        open={setupOpen}
        uiLanguage={uiLanguage}
        businessType={businessType}
        onSelectUiLanguage={onSelectUiLanguage}
        onConfigChanged={onConfigChanged}
        onClose={() => setSetupOpen(false)}
      />
    </div>
  );
};
