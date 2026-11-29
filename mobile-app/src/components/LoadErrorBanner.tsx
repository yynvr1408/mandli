import React from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";

interface LoadErrorBannerProps {
  message: string | null;
  retryLabel?: string;
  onRetry?: () => void;
}

export const LoadErrorBanner: React.FC<LoadErrorBannerProps> = ({
  message,
  retryLabel = "Retry",
  onRetry,
}) => {
  if (!message) return null;

  return (
    <div
      role="alert"
      className="rounded-2xl border border-udhaar/40 bg-tertiary-fixed p-4 text-sm text-tertiary flex flex-wrap items-center justify-between gap-3"
    >
      <div className="flex items-start gap-2.5 min-w-0 flex-1">
        <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-udhaar" />
        <span className="font-medium break-words">{message}</span>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 rounded-xl bg-white/80 px-3 py-1.5 text-xs font-bold text-tertiary hover:bg-white transition-colors shrink-0"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          {retryLabel}
        </button>
      )}
    </div>
  );
};
