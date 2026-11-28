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
} from "lucide-react";
import { OnlineStatusBadge } from "./StatusBadges";

interface Props {
  children: React.ReactNode;
  shopName: string;
  businessType: string;
  isOnline: boolean;
  pendingSyncCount: number;
  onSyncNow: () => void;
}

const DESKTOP_NAV = [
  { to: "/", label: "Home", icon: LayoutDashboard },
  { to: "/simple", label: "Voice Counter", icon: Volume2 },
  { to: "/voice", label: "Voice Desk", icon: Mic },
  { to: "/payments", label: "UPI Soundbox", icon: QrCode },
  { to: "/transactions", label: "Ledger", icon: ReceiptText },
  { to: "/inventory", label: "Stock", icon: Package },
  { to: "/udhaar", label: "Udhaar", icon: BookOpenCheck },
  { to: "/customers", label: "Customers", icon: Users },
  { to: "/group-buying", label: "Group Buy", icon: Handshake },
  { to: "/reports", label: "Reports", icon: BarChart3 },
  { to: "/settings", label: "Settings", icon: Settings },
];

export const Layout: React.FC<Props> = ({
  children,
  shopName,
  businessType,
  isOnline,
  pendingSyncCount,
  onSyncNow,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* DESKTOP WEBSITE TOP NAVIGATION (>= md) */}
      <header className="hidden md:block sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto max-w-7xl px-6">
          {/* Top Brand Row */}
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

            <div className="flex items-center gap-3 shrink-0">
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
                Speak Now
              </NavLink>
            </div>
          </div>

          {/* Horizontal Website Navigation Links */}
          <nav className="flex items-center gap-1 overflow-x-auto py-2 no-scrollbar">
            {DESKTOP_NAV.map(({ to, label, icon: Icon }) => (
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

        {!isOnline && (
          <div className="border-t border-rose-200 bg-rose-50 px-6 py-2 text-center text-xs font-semibold text-rose-800">
            You are offline — entries saved on this device will sync automatically when your connection returns.
          </div>
        )}
      </header>

      {/* MOBILE APP HEADER (< md) */}
      <header className="md:hidden sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur px-4">
        <div className="flex h-14 items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-600 text-sm font-black text-white shrink-0">
              M
            </div>
            <div className="min-w-0">
              <div className="truncate text-sm font-extrabold text-slate-900">Mandli</div>
              <div className="truncate text-[11px] text-slate-500">{shopName}</div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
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
            {DESKTOP_NAV.map(({ to, label, icon: Icon }) => (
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

      {/* MAIN CONTENT AREA (pb-24 on phone so bottom app bar never overlaps content) */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 py-5 pb-24 md:px-6 md:py-8 md:pb-10">
        {children}
      </main>

      {/* MOBILE APP BOTTOM TAB BAR (< md ONLY) */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 h-16 border-t border-slate-200 bg-white/95 backdrop-blur grid grid-cols-5 shadow-[0_-4px_16px_rgba(15,23,42,0.06)]">
        {[
          { to: "/", label: "Home", icon: LayoutDashboard },
          { to: "/simple", label: "Speak", icon: Mic },
          { to: "/payments", label: "UPI Box", icon: QrCode },
          { to: "/udhaar", label: "Udhaar", icon: BookOpenCheck },
          { to: "/inventory", label: "Stock", icon: Package },
        ].map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === "/"}
            onClick={() => setMobileMenuOpen(false)}
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold ${
                isActive ? "text-indigo-600" : "text-slate-500"
              }`
            }
          >
            <Icon className="h-5 w-5" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
};
