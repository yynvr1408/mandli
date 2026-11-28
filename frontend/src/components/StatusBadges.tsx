import React from "react";
import {
  Wifi,
  WifiOff,
  RefreshCw,
  CheckCircle2,
  Clock,
  ShoppingBasket,
  Droplets,
  Wheat,
  Candy,
  Shirt,
  Package,
} from "lucide-react";

import { getLanguagePack } from "../i18n/translations";

export const OnlineStatusBadge: React.FC<{
  isOnline: boolean;
  pendingCount: number;
  uiLanguage?: string;
  onSyncClick?: () => void;
}> = ({ isOnline, pendingCount, uiLanguage = "en-IN", onSyncClick }) => {
  const t = getLanguagePack(uiLanguage).strings;
  return (
    <div className="flex items-center gap-1.5 flex-wrap">
      {isOnline ? (
        <span className="inline-flex items-center gap-1 sm:gap-1.5 rounded-full bg-secondary-container/60 px-2 py-0.5 sm:px-2.5 sm:py-1 text-[10px] sm:text-[11px] font-bold text-primary border border-secondary/20 whitespace-nowrap">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-secondary opacity-60" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-secondary" />
          </span>
          <Wifi className="h-3 w-3 hidden sm:inline" />
          <span>{t.online}</span>
        </span>
      ) : (
        <span className="inline-flex items-center gap-1 rounded-full bg-tertiary-fixed px-2 py-0.5 sm:px-2.5 sm:py-1 text-[10px] sm:text-[11px] font-bold text-tertiary border border-udhaar/30 whitespace-nowrap">
          <WifiOff className="h-3 w-3" />
          <span>{t.offlineLocal}</span>
        </span>
      )}

      {pendingCount > 0 ? (
        <button
          type="button"
          onClick={onSyncClick}
          className="inline-flex items-center gap-1 rounded-full bg-tertiary-fixed px-2.5 py-1 text-[11px] font-bold text-tertiary border border-udhaar/40 hover:bg-udhaar/20 transition-colors"
        >
          <Clock className="h-3 w-3" />
          <span>{pendingCount} {t.pendingSync}</span>
          {isOnline && <RefreshCw className="h-3 w-3 ml-0.5" />}
        </button>
      ) : (
        <span className="hidden 2xl:inline-flex items-center gap-1 rounded-full bg-surface-container px-2.5 py-1 text-[11px] font-semibold text-on-surface-variant border border-outline-variant/50">
          <CheckCircle2 className="h-3 w-3 text-secondary" />
          {t.synced}
        </span>
      )}
    </div>
  );
};

export const ItemCategoryBadge: React.FC<{
  name: string;
  category?: string;
  size?: "sm" | "md";
}> = ({ name, category = "", size = "md" }) => {
  const lower = `${name} ${category}`.toLowerCase();
  let Icon = Package;
  let colors = "bg-surface-container text-primary";

  if (lower.includes("oil") || lower.includes("milk") || lower.includes("ghee")) {
    Icon = Droplets;
    colors = "bg-amber-100/80 text-amber-800";
  } else if (
    lower.includes("rice") ||
    lower.includes("atta") ||
    lower.includes("flour") ||
    lower.includes("dal") ||
    lower.includes("wheat")
  ) {
    Icon = Wheat;
    colors = "bg-secondary-container/70 text-primary";
  } else if (lower.includes("sugar") || lower.includes("tea") || lower.includes("biscuit") || lower.includes("soap")) {
    Icon = Candy;
    colors = "bg-surface-high text-secondary";
  } else if (
    lower.includes("stitch") ||
    lower.includes("blouse") ||
    lower.includes("shirt") ||
    lower.includes("cloth") ||
    lower.includes("tailor")
  ) {
    Icon = Shirt;
    colors = "bg-tertiary-fixed text-tertiary";
  } else if (lower.includes("groc") || lower.includes("kirana")) {
    Icon = ShoppingBasket;
    colors = "bg-secondary-container/60 text-primary";
  }

  const boxSize = size === "sm" ? "h-8 w-8 rounded-lg" : "h-10 w-10 rounded-xl";
  const iconSize = size === "sm" ? "h-4 w-4" : "h-5 w-5";

  return (
    <div className={`flex ${boxSize} ${colors} items-center justify-center shrink-0`}>
      <Icon className={iconSize} />
    </div>
  );
};
