import React from "react";
import { Wifi, WifiOff, KeyRound, FlaskConical, RefreshCw, CheckCircle2, Clock } from "lucide-react";

export const SimulatedBadge: React.FC<{ label?: string }> = ({ label = "Simulated" }) => (
  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800 border border-amber-200">
    <FlaskConical className="h-3 w-3" />
    {label}
  </span>
);

export const OnlineStatusBadge: React.FC<{ isOnline: boolean; pendingCount: number; onSyncClick?: () => void }> = ({
  isOnline,
  pendingCount,
  onSyncClick,
}) => (
  <div className="flex items-center gap-2 flex-wrap">
    {isOnline ? (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 border border-emerald-200">
        <Wifi className="h-3.5 w-3.5" />
        Online
      </span>
    ) : (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 border border-rose-200">
        <WifiOff className="h-3.5 w-3.5" />
        Offline · Local Entry
      </span>
    )}

    {pendingCount > 0 ? (
      <button
        type="button"
        onClick={onSyncClick}
        className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 border border-amber-300 hover:bg-amber-100"
      >
        <Clock className="h-3.5 w-3.5" />
        {pendingCount} Pending Sync
        {isOnline && <RefreshCw className="h-3 w-3 ml-0.5" />}
      </button>
    ) : (
      <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600 border border-slate-200">
        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
        Synced
      </span>
    )}
  </div>
);

export const KeyStatusBadge: React.FC<{ configured: boolean }> = ({ configured }) => (
  <span
    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium border ${
      configured
        ? "bg-indigo-50 text-indigo-700 border-indigo-200"
        : "bg-slate-100 text-slate-700 border-slate-300"
    }`}
    title={
      configured
        ? "External LLM key active (validated with deterministic ledger)"
        : "No external AI key set — running built-in deterministic multilingual parser"
    }
  >
    <KeyRound className="h-3.5 w-3.5" />
    {configured ? "LLM Key Active" : "No AI Key Set · Local Parser"}
  </span>
);
