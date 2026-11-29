import React, { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Clock,
  Store,
  TrendingDown,
  Users,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  Zap,
} from "lucide-react";
import { mandliApi } from "../api/client";
import { LoadErrorBanner } from "../components/LoadErrorBanner";
import { ItemCategoryBadge } from "../components/StatusBadges";
import { useDynamicTranslations } from "../hooks/useDynamicTranslations";
import { getLanguagePack, translateItemLabel } from "../i18n/translations";
import type { GroupBuyingOverview } from "../types/mandli";
import { formatINR } from "../utils/format";
import { useIntentionGuide } from "../voice/IntentionContext";
import { buildGroupBuyingIntention } from "../voice/intentionBuilders";

const cleanLabel = (name: string) => name.replace(/\s*\(Simulated\)/gi, "").trim();

export const GroupBuyingPage: React.FC<{ refreshTrigger: number; uiLanguage: string }> = ({
  refreshTrigger,
  uiLanguage,
}) => {
  const pack = getLanguagePack(uiLanguage);
  const t = pack.strings;
  const voiceLang = pack.voiceSupported ? pack.locale : pack.voiceLocaleFallback;
  const { publishIntention } = useIntentionGuide();

  const [data, setData] = useState<GroupBuyingOverview | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [toggling, setToggling] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = async () => {
    setLoadError(null);
    try {
      const res = await mandliApi.getGroupBuying();
      setData(res);
      if (!expandedId && res.opportunities.length > 0) {
        setExpandedId(res.opportunities[0].id);
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not load group buying pools.");
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshTrigger]);

  useEffect(() => {
    if (!data) return;
    const { intentionLabel, displayText, spokenText } = buildGroupBuyingIntention(
      voiceLang,
      data,
      uiLanguage
    );
    const joined = data.opportunities.filter(
      (o) =>
        o.participating_shops.find((s) => s.shop_code === "SHOP-00")?.approval_status === "approved"
    ).length;
    publishIntention({
      route: "/group-buying",
      signature: `${data.opportunities.length}-${joined}-${uiLanguage}`,
      intentionLabel,
      displayText,
      spokenText,
      voiceLocale: voiceLang,
    });
  }, [data, voiceLang, uiLanguage, publishIntention]);

  const itemNames = useMemo(
    () =>
      data
        ? [
            ...data.opportunities.map((o) => cleanLabel(o.item_name)),
            ...data.wholesaler_quotes.map((q) => q.item_name),
          ]
        : [],
    [data]
  );
  const dynamicMap = useDynamicTranslations(itemNames, uiLanguage);

  const toggleApproval = async (orderId: string, currentlyApproved: boolean) => {
    setToggling(orderId);
    try {
      const updated = await mandliApi.toggleGroupApproval(orderId, !currentlyApproved);
      setData(updated);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not update approval.");
    } finally {
      setToggling(null);
    }
  };

  if (!data) {
    if (loadError) {
      return (
        <div className="space-y-4" dir={pack.direction}>
          <LoadErrorBanner message={loadError} retryLabel={t.retryAction} onRetry={() => void load()} />
        </div>
      );
    }
    return (
      <div className="flex items-center justify-center py-20">
        <div className="text-center space-y-2">
          <RefreshCw className="h-8 w-8 text-primary animate-spin mx-auto" />
          <div className="text-sm text-on-surface-variant">{t.thinking}</div>
        </div>
      </div>
    );
  }

  const yourApprovals = data.opportunities.filter(
    (o) =>
      o.participating_shops.find((s) => s.shop_code === "SHOP-00")?.approval_status === "approved"
  ).length;
  const totalSavingsPaise = data.opportunities.reduce(
    (sum, o) => sum + (o.estimated_savings_paise || 0),
    0
  );

  return (
    <div className="space-y-6" dir={pack.direction}>
      <div>
        <h1 className="text-xl md:text-2xl font-display font-extrabold text-on-surface">
          {t.groupBuyTitle}
        </h1>
        <p className="text-sm text-on-surface-variant">{t.groupBuySubtitle}</p>
      </div>

      {/* KPI strip */}
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-2xl bg-surface-lowest border border-outline-variant/60 p-3.5 text-center shadow-sm">
          <div className="text-xl md:text-2xl font-display font-extrabold text-on-surface tabular-nums">
            {data.opportunities.length}
          </div>
          <div className="text-xs font-semibold text-on-surface-variant mt-0.5">{t.activePools}</div>
        </div>
        <div className="rounded-2xl bg-secondary-container/45 border border-secondary/20 p-3.5 text-center shadow-sm">
          <div className="text-xl md:text-2xl font-display font-extrabold text-primary tabular-nums">
            {yourApprovals}
          </div>
          <div className="text-xs font-semibold text-primary mt-0.5">{t.youJoined}</div>
        </div>
        <div className="rounded-2xl bg-surface-lowest border border-outline-variant/60 p-3.5 text-center shadow-sm">
          <div className="text-base md:text-xl font-display font-extrabold text-secondary tabular-nums">
            {formatINR(totalSavingsPaise)}
          </div>
          <div className="text-xs font-semibold text-on-surface-variant mt-0.5">{t.estSavings}</div>
        </div>
      </div>

      {/* Forest green banner */}
      <div className="rounded-3xl bg-gradient-to-br from-primary to-primary-container p-5 text-white shadow-md">
        <div className="flex items-center gap-2 mb-1.5">
          <Zap className="h-5 w-5 text-secondary-fixed" />
          <span className="text-base font-display font-extrabold">{t.groupBuyTitle}</span>
        </div>
        <p className="text-xs md:text-sm text-secondary-fixed/90 leading-relaxed">
          {t.groupBuySubtitle}
        </p>
      </div>

      {/* Pool Cards */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {data.opportunities.map((opp) => {
          const yourEntry = opp.participating_shops.find((s) => s.shop_code === "SHOP-00");
          const youApproved = yourEntry?.approval_status === "approved";
          const isExpanded = expandedId === opp.id;
          const participantCount = Math.max(1, opp.participating_shops.length);
          const approvedCount = opp.participating_shops.filter(
            (s) => s.approval_status === "approved"
          ).length;
          const progressPct = Math.min(100, Math.round((approvedCount / participantCount) * 100));
          const isTogglingThis = toggling === opp.id;
          const cleanName = cleanLabel(opp.item_name);

          return (
            <div
              key={opp.id}
              className={`rounded-3xl border bg-surface-lowest overflow-hidden shadow-sm transition-colors ${
                youApproved ? "border-secondary ring-1 ring-secondary/20" : "border-outline-variant/60"
              }`}
            >
              <div className="p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <ItemCategoryBadge name={cleanName} />
                    <div className="min-w-0">
                      <h3 className="text-base font-display font-extrabold text-on-surface truncate">
                        {translateItemLabel(cleanName, uiLanguage, dynamicMap)}
                      </h3>
                      <div className="text-xs text-on-surface-variant mt-0.5">
                        {t.navStock}: <strong>{opp.your_current_stock} {opp.unit}</strong> ·{" "}
                        {cleanLabel(opp.wholesaler_name)}
                      </div>
                    </div>
                  </div>

                  <span className="inline-flex items-center gap-1 rounded-full bg-secondary-container px-3 py-1 text-xs font-extrabold text-primary shrink-0">
                    <TrendingDown className="h-3.5 w-3.5" />
                    {formatINR(opp.estimated_savings_paise)}
                  </span>
                </div>

                {/* Slab summary */}
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div className="rounded-2xl bg-surface-low p-3">
                    <div className="text-on-surface-variant">{t.qtyUnitLabel}</div>
                    <div className="mt-1 font-extrabold text-on-surface tabular-nums">
                      {opp.your_requested_quantity} / {opp.pooled_quantity} {opp.unit}
                    </div>
                  </div>
                  <div className="rounded-2xl bg-surface-low p-3">
                    <div className="text-on-surface-variant">{t.amountLabel}</div>
                    <div className="mt-1 font-bold text-on-surface-variant line-through tabular-nums">
                      {formatINR(opp.individual_total_paise)}
                    </div>
                    <div className="text-[11px] text-on-surface-variant">
                      {formatINR(opp.individual_unit_price_paise)}/{opp.unit}
                    </div>
                  </div>
                  <div className="rounded-2xl bg-secondary-container/40 border border-secondary/25 p-3">
                    <div className="text-primary font-semibold">{t.navGroupBuy}</div>
                    <div className="mt-1 font-extrabold text-primary tabular-nums">
                      {formatINR(opp.group_total_paise)}
                    </div>
                    <div className="text-[11px] text-secondary">
                      {formatINR(opp.group_unit_price_paise)}/{opp.unit}
                    </div>
                  </div>
                </div>

                {/* Progress bar */}
                <div>
                  <div className="flex items-center justify-between text-xs text-on-surface-variant mb-1.5">
                    <span className="flex items-center gap-1 font-semibold">
                      <Users className="h-3.5 w-3.5 text-primary" />
                      {approvedCount} / {participantCount}
                    </span>
                    <span className="font-bold tabular-nums">{progressPct}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-surface-high overflow-hidden">
                    <div
                      className="h-full rounded-full bg-secondary transition-all duration-500"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-outline-variant/40 pt-3">
                  <button
                    type="button"
                    onClick={() => setExpandedId(isExpanded ? null : opp.id)}
                    className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline"
                  >
                    <span>{opp.participating_shops.length}</span>
                    {isExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                  </button>

                  <button
                    type="button"
                    disabled={isTogglingThis}
                    onClick={() => void toggleApproval(opp.id, youApproved)}
                    className={`rounded-xl px-4 py-2 text-xs font-bold transition-colors disabled:opacity-50 ${
                      youApproved
                        ? "bg-secondary text-white hover:bg-primary"
                        : "border border-primary/30 bg-surface-container text-primary hover:bg-surface-high"
                    }`}
                  >
                    {isTogglingThis ? t.thinking : youApproved ? t.joinedGroupOrder : t.joinGroupOrder}
                  </button>
                </div>

                {isExpanded && (
                  <div className="rounded-2xl border border-outline-variant/50 bg-surface-low p-3 max-h-56 overflow-y-auto space-y-1.5">
                    {opp.participating_shops.map((shop) => (
                      <div
                        key={shop.shop_code}
                        className="flex items-center justify-between rounded-xl bg-surface-lowest px-3 py-2 text-xs border border-outline-variant/40"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Store className="h-3.5 w-3.5 text-primary shrink-0" />
                          <span className="truncate font-bold text-on-surface">
                            {cleanLabel(shop.shop_name)}
                          </span>
                          <span className="text-on-surface-variant shrink-0">
                            {shop.requested_quantity} {opp.unit} · {shop.distance_km} km
                          </span>
                        </div>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase shrink-0 ${
                            shop.approval_status === "approved"
                              ? "bg-secondary-container text-primary"
                              : "bg-surface-container text-on-surface-variant"
                          }`}
                        >
                          {shop.approval_status === "approved" ? (
                            <CheckCircle2 className="h-3 w-3" />
                          ) : (
                            <Clock className="h-3 w-3" />
                          )}
                          {shop.approval_status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Wholesale Bulk Slab Rates */}
      <div className="rounded-3xl border border-outline-variant/60 bg-surface-lowest p-5 shadow-sm space-y-3">
        <h2 className="text-base font-display font-extrabold text-on-surface border-b border-outline-variant/40 pb-3">
          {t.slabRatesTitle}
        </h2>
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-xs">
            <thead className="bg-surface-container/60 text-on-surface-variant">
              <tr>
                <th className="px-3 py-2.5 font-bold">{t.storeProfile}</th>
                <th className="px-3 py-2.5 font-bold">{t.productLabel}</th>
                <th className="px-3 py-2.5 font-bold">{t.qtyUnitLabel}</th>
                <th className="px-3 py-2.5 font-bold">{t.amountLabel}</th>
                <th className="px-3 py-2.5 font-bold">{t.navGroupBuy}</th>
                <th className="px-3 py-2.5 font-bold">{t.estSavings}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/40">
              {data.wholesaler_quotes.map((q) => (
                <tr key={q.id}>
                  <td className="px-3 py-2.5 font-bold text-on-surface">
                    {cleanLabel(q.wholesaler_name)}
                  </td>
                  <td className="px-3 py-2.5">
                    {translateItemLabel(q.item_name, uiLanguage, dynamicMap)}
                  </td>
                  <td className="px-3 py-2.5 tabular-nums">
                    {q.quantity_slab} {q.unit}
                  </td>
                  <td className="px-3 py-2.5 text-on-surface-variant tabular-nums">
                    {formatINR(q.individual_price_paise)}
                  </td>
                  <td className="px-3 py-2.5 font-bold text-secondary tabular-nums">
                    {formatINR(q.group_price_paise)}
                  </td>
                  <td className="px-3 py-2.5 font-bold text-primary tabular-nums">
                    {formatINR(q.savings_per_unit_paise)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
