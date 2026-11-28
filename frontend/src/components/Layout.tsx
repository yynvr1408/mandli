import React, { useEffect, useState } from "react";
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
import { mandliApi } from "../api/client";
import { getLanguagePack } from "../i18n/translations";
import { GuidedSetupModal } from "./GuidedSetupModal";
import { LanguagePickerModal } from "./LanguagePickerModal";
import { OnlineStatusBadge } from "./StatusBadges";

interface Props {
  children: React.ReactNode;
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
  const [hasOverdueUdhaar, setHasOverdueUdhaar] = useState(false);

  const pack = getLanguagePack(uiLanguage);
  const t = pack.strings;

  useEffect(() => {
    mandliApi
      .getDebtors()
      .then((debtors) => setHasOverdueUdhaar(debtors.length > 0))
      .catch(() => {});
  }, [uiLanguage, pendingSyncCount]);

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
    <div className="min-h-screen bg-surface text-on-surface flex flex-col" dir={pack.direction}>
      {/* DESKTOP WEBSITE TOP NAVIGATION (>= md) */}
      <header className="hidden md:block sticky top-0 z-30 border-b border-outline-variant/50 bg-surface-lowest/95 backdrop-blur">
        <div className="mx-auto max-w-7xl px-6">
          <div className="flex h-16 items-center justify-between gap-4 border-b border-outline-variant/30">
            {/* Brand Wordmark ONLY (No store name in top-left header) */}
            <div className="flex items-center gap-3 shrink-0">
              <NavLink to="/" className="flex items-center gap-2.5 shrink-0">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-primary-container text-base font-display font-extrabold text-white shadow-sm">
                  M
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-xl font-display font-extrabold tracking-tight text-primary">
                    Mandli
                  </span>
                  <span className="hidden lg:inline text-[11px] font-semibold text-on-surface-variant">
                    Voice Kirana Ledger
                  </span>
                </div>
              </NavLink>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setSetupOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-outline-variant/70 bg-surface-container px-3 py-1.5 text-xs font-bold text-primary hover:bg-surface-high transition-colors"
              >
                <Sparkles className="h-3.5 w-3.5 text-secondary" />
                Guided Setup
              </button>
              <button
                type="button"
                onClick={() => setLangModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-outline-variant/70 bg-surface-low px-3 py-1.5 text-xs font-bold text-on-surface hover:border-primary/40 hover:bg-surface-container transition-colors"
                title="Choose from 23 Indian languages"
              >
                <Globe className="h-3.5 w-3.5 text-primary" />
                <span>{pack.nativeName}</span>
                <span className="text-[10px] text-on-surface-variant">({t.chooseLanguage})</span>
              </button>
              <OnlineStatusBadge
                isOnline={isOnline}
                pendingCount={pendingSyncCount}
                onSyncClick={onSyncNow}
              />
              <NavLink
                to="/simple"
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-primary to-primary-container px-4 py-2 text-sm font-bold text-white shadow-sm hover:opacity-95 transition-opacity"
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
                  `inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold whitespace-nowrap transition-colors ${
                    isActive
                      ? "bg-primary text-white shadow-sm"
                      : "text-on-surface-variant hover:bg-surface-container hover:text-primary"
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
          <div className="border-t border-udhaar/30 bg-tertiary-fixed/60 px-6 py-1.5 text-center text-xs font-semibold text-tertiary">
            {pack.name} screen active · Voice speaks Telugu, Hindi, and English.
          </div>
        )}

        {!isOnline && (
          <div className="border-t border-udhaar/40 bg-tertiary-fixed px-6 py-2 text-center text-xs font-semibold text-tertiary">
            You are offline — entries saved on this device will sync automatically when your connection returns.
          </div>
        )}
      </header>

      {/* MOBILE APP HEADER (< md) */}
      <header className="md:hidden sticky top-0 z-30 border-b border-outline-variant/50 bg-surface-lowest/95 backdrop-blur px-3.5">
        <div className="flex h-14 items-center justify-between gap-2">
          {/* Brand Logo ONLY (No store name on mobile header) */}
          <NavLink to="/" className="flex items-center gap-2 shrink-0">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-primary-container text-sm font-display font-extrabold text-white shrink-0">
              M
            </div>
            <span className="text-base font-display font-extrabold tracking-tight text-primary">
              Mandli
            </span>
          </NavLink>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setSetupOpen(true)}
              className="rounded-full border border-outline-variant/70 bg-surface-container p-1.5 text-primary"
              aria-label="Open Guided Setup"
            >
              <Sparkles className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setLangModalOpen(true)}
              className="inline-flex items-center gap-1 rounded-full border border-outline-variant/70 bg-surface-low px-2.5 py-1 text-[11px] font-bold text-on-surface"
            >
              <Globe className="h-3 w-3 text-primary" />
              <span className="max-w-[78px] truncate">
                {pack.locale === "en-IN" ? "English" : pack.nativeName}
              </span>
            </button>
            <OnlineStatusBadge
              isOnline={isOnline}
              pendingCount={pendingSyncCount}
              onSyncClick={onSyncNow}
            />
            <button
              type="button"
              onClick={() => setMobileMenuOpen((o) => !o)}
              className="rounded-xl border border-outline-variant/70 bg-surface-low p-2 text-primary"
              aria-label="Open App Menu"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {!pack.voiceSupported && (
          <div className="mb-1.5 rounded-lg bg-tertiary-fixed/70 border border-udhaar/30 px-3 py-1 text-[11px] font-semibold text-tertiary">
            {pack.name} screen · Voice speaks Telugu / Hindi / English.
          </div>
        )}

        {!isOnline && (
          <div className="mb-2 rounded-lg bg-tertiary-fixed border border-udhaar/40 px-3 py-1.5 text-[11px] font-semibold text-tertiary">
            Offline mode — new entries queue safely on this phone.
          </div>
        )}
      </header>

      {/* MOBILE DRAWER MENU (< md, opaque deep green drawer strictly between header and bottom bar) */}
      {mobileMenuOpen && (
        <div className="md:hidden fixed inset-x-0 top-14 bottom-16 z-40 overflow-y-auto bg-primary-deep p-4 text-white">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold uppercase tracking-wider text-secondary-fixed">
              All Shop Sections
            </span>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                setSetupOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-primary-container px-3 py-1.5 text-xs font-bold text-white"
            >
              <Sparkles className="h-3.5 w-3.5 text-secondary-fixed" />
              Guided Setup
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            {navItems.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === "/"}
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 rounded-2xl px-3.5 py-3.5 text-sm font-bold transition-colors ${
                    isActive
                      ? "bg-secondary text-white shadow-sm"
                      : "bg-primary-container/60 text-secondary-container/90 hover:bg-primary-container"
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{label}</span>
              </NavLink>
            ))}
          </div>
        </div>
      )}

      {/* MAIN CONTENT AREA */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 py-5 pb-24 md:px-6 md:py-7 md:pb-10">
        {children}
      </main>

      {/* MOBILE APP BOTTOM TAB BAR (< md ONLY, with raised circular Speak FAB) */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 h-16 border-t border-outline-variant/60 bg-surface-lowest/95 backdrop-blur grid grid-cols-6 shadow-[0_-4px_20px_rgba(4,67,47,0.08)]">
        <NavLink
          to="/"
          end
          onClick={() => setMobileMenuOpen(false)}
          className={({ isActive }) =>
            `flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold px-0.5 ${
              isActive ? "text-primary" : "text-on-surface-variant"
            }`
          }
        >
          <LayoutDashboard className="h-4 w-4" />
          <span className="truncate max-w-full">{t.navHome}</span>
        </NavLink>

        {/* Raised circular centered Speak button */}
        <NavLink
          to="/simple"
          onClick={() => setMobileMenuOpen(false)}
          className="flex flex-col items-center justify-end pb-1.5 text-[10px] font-extrabold text-primary relative"
        >
          <span className="-mt-6 flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-primary to-primary-container text-white shadow-lg ring-4 ring-surface">
            <Mic className="h-5 w-5" />
          </span>
          <span className="truncate max-w-full mt-0.5">{t.speakNow}</span>
        </NavLink>

        <NavLink
          to="/transactions"
          onClick={() => setMobileMenuOpen(false)}
          className={({ isActive }) =>
            `flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold px-0.5 ${
              isActive ? "text-primary" : "text-on-surface-variant"
            }`
          }
        >
          <ReceiptText className="h-4 w-4" />
          <span className="truncate max-w-full">{t.navLedger}</span>
        </NavLink>

        <NavLink
          to="/udhaar"
          onClick={() => setMobileMenuOpen(false)}
          className={({ isActive }) =>
            `relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold px-0.5 ${
              isActive ? "text-primary" : "text-on-surface-variant"
            }`
          }
        >
          <div className="relative">
            <BookOpenCheck className="h-4 w-4" />
            {hasOverdueUdhaar && (
              <span className="absolute -right-1.5 -top-1 h-2 w-2 rounded-full bg-udhaar ring-2 ring-surface-lowest" />
            )}
          </div>
          <span className="truncate max-w-full">{t.navUdhaar}</span>
        </NavLink>

        <NavLink
          to="/inventory"
          onClick={() => setMobileMenuOpen(false)}
          className={({ isActive }) =>
            `flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold px-0.5 ${
              isActive ? "text-primary" : "text-on-surface-variant"
            }`
          }
        >
          <Package className="h-4 w-4" />
          <span className="truncate max-w-full">{t.navStock}</span>
        </NavLink>

        <NavLink
          to="/payments"
          onClick={() => setMobileMenuOpen(false)}
          className={({ isActive }) =>
            `flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold px-0.5 ${
              isActive ? "text-primary" : "text-on-surface-variant"
            }`
          }
        >
          <QrCode className="h-4 w-4" />
          <span className="truncate max-w-full">
            {t.navUpi === "UPI Soundbox" ? "UPI" : t.navUpi}
          </span>
        </NavLink>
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
