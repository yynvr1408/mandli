import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  Plus,
  Minus,
  Search,
  Package,
  X,
  ArrowRight,
  RefreshCw,
  ArrowUpDown,
  BarChart3,
} from "lucide-react";
import { mandliApi } from "../api/client";
import { LoadErrorBanner } from "../components/LoadErrorBanner";
import { ItemCategoryBadge } from "../components/StatusBadges";
import { useDynamicTranslations } from "../hooks/useDynamicTranslations";
import {
  getLanguagePack,
  translateCategoryLabel,
  translateItemLabel,
} from "../i18n/translations";
import type { Item } from "../types/mandli";
import { formatDateTime, formatINR } from "../utils/format";
import { useIntentionGuide } from "../voice/IntentionContext";
import { buildInventoryIntention } from "../voice/intentionBuilders";

export const InventoryPage: React.FC<{
  refreshTrigger: number;
  uiLanguage: string;
  onDataChanged: () => void;
}> = ({ refreshTrigger, uiLanguage, onDataChanged }) => {
  const pack = getLanguagePack(uiLanguage);
  const t = pack.strings;
  const voiceLang = pack.voiceSupported ? pack.locale : pack.voiceLocaleFallback;
  const { publishIntention } = useIntentionGuide();

  const [items, setItems] = useState<Item[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [movements, setMovements] = useState<any[]>([]);
  const [lowOnly, setLowOnly] = useState(false);
  const [search, setSearch] = useState("");
  const [catFilter, setCatFilter] = useState("all");
  const [showAddModal, setShowAddModal] = useState(false);
  const [adjustingItem, setAdjustingItem] = useState<Item | null>(null);
  const [adjustDelta, setAdjustDelta] = useState("");
  const [adjustBusy, setAdjustBusy] = useState(false);

  const [newName, setNewName] = useState("");
  const [newCategory, setNewCategory] = useState("grocery");
  const [newUnit, setNewUnit] = useState("kg");
  const [newStock, setNewStock] = useState("");
  const [newReorder, setNewReorder] = useState("");
  const [newPrice, setNewPrice] = useState("");
  const [addBusy, setAddBusy] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = async () => {
    setLoadError(null);
    try {
      const [its, movs] = await Promise.all([mandliApi.getItems(), mandliApi.getMovements()]);
      setItems(its);
      setMovements(movs);
      setLoaded(true);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not load inventory.");
    }
  };

  useEffect(() => {
    void load();
  }, [refreshTrigger]);

  useEffect(() => {
    if (!loaded) return;
    const { intentionLabel, displayText, spokenText } = buildInventoryIntention(
      voiceLang,
      items,
      uiLanguage
    );
    const lowCount = items.filter((i) => i.is_low_stock).length;
    publishIntention({
      route: "/inventory",
      signature: `${items.length}-${lowCount}-${uiLanguage}`,
      intentionLabel,
      displayText,
      spokenText,
      voiceLocale: voiceLang,
    });
  }, [loaded, items, voiceLang, uiLanguage, publishIntention]);

  const itemNames = useMemo(() => items.map((i) => i.name), [items]);
  const dynamicMap = useDynamicTranslations(itemNames, uiLanguage);

  const categories = useMemo(() => {
    const uniq = Array.from(new Set(items.map((i) => i.category).filter(Boolean)));
    return ["all", ...uniq];
  }, [items]);

  const quickAdjust = async (item: Item, delta: string) => {
    await mandliApi.adjustStock(
      item.id,
      delta,
      `Quick ${Number(delta) >= 0 ? "add" : "remove"} (${delta} ${item.unit})`
    );
    await load();
    onDataChanged();
  };

  const submitAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustingItem || !adjustDelta.trim()) return;
    setAdjustBusy(true);
    try {
      await mandliApi.adjustStock(adjustingItem.id, adjustDelta.trim(), "Manual stock correction");
      setAdjustingItem(null);
      await load();
      onDataChanged();
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Could not adjust stock.");
    } finally {
      setAdjustBusy(false);
    }
  };

  const submitAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddError(null);
    if (!newName.trim()) {
      setAddError(t.productLabel);
      return;
    }
    setAddBusy(true);
    try {
      await mandliApi.createItem({
        name: newName.trim(),
        category: newCategory,
        unit: newUnit || "unit",
        stock_quantity: newStock ? newStock.trim() : "0",
        reorder_level: newReorder ? newReorder.trim() : "0",
        default_price_paise: newPrice ? Math.round(parseFloat(newPrice) * 100) : 0,
      });
      setShowAddModal(false);
      setNewName("");
      setNewCategory("grocery");
      setNewUnit("kg");
      setNewStock("");
      setNewReorder("");
      setNewPrice("");
      await load();
      onDataChanged();
    } catch (err: any) {
      setAddError(err?.message || "Failed");
    } finally {
      setAddBusy(false);
    }
  };

  const visible = items.filter((it) => {
    if (lowOnly && !it.is_low_stock) return false;
    if (catFilter !== "all" && it.category !== catFilter) return false;
    if (search) {
      const q = search.toLowerCase();
      const loc = translateItemLabel(it.name, uiLanguage, dynamicMap).toLowerCase();
      if (!it.name.toLowerCase().includes(q) && !loc.includes(q)) return false;
    }
    return true;
  });

  const lowCount = items.filter((i) => i.is_low_stock).length;
  const totalValue = items.reduce(
    (s, i) => s + parseFloat(String(i.stock_quantity || 0)) * i.default_price_paise,
    0
  );

  return (
    <div className="space-y-6" dir={pack.direction}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl md:text-2xl font-display font-extrabold text-on-surface">
            {t.stockTitle} ({items.length})
          </h1>
          <p className="text-sm text-on-surface-variant">{t.stockSubtitle}</p>
        </div>

        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-primary-container transition-colors"
        >
          <Plus className="h-4 w-4" /> {t.addItem}
        </button>
      </div>

      {/* Error Banner */}
      <LoadErrorBanner message={loadError} retryLabel={t.retryAction} onRetry={() => void load()} />

      {/* KPI Strip */}
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-2xl bg-surface-lowest border border-outline-variant/60 p-3.5 text-center shadow-sm">
          <div className="text-xl md:text-2xl font-display font-extrabold text-on-surface tabular-nums">
            {items.length}
          </div>
          <div className="text-xs font-semibold text-on-surface-variant mt-0.5">{t.totalItems}</div>
        </div>
        <button
          type="button"
          onClick={() => setLowOnly((v) => !v)}
          className={`rounded-2xl border p-3.5 text-center transition-colors shadow-sm ${
            lowOnly
              ? "bg-tertiary-fixed border-udhaar"
              : "bg-surface-lowest border-outline-variant/60 hover:border-udhaar"
          }`}
        >
          <div className="flex items-center justify-center gap-1">
            {lowCount > 0 && <AlertTriangle className="h-4 w-4 text-udhaar" />}
            <div className="text-xl md:text-2xl font-display font-extrabold text-udhaar tabular-nums">
              {lowCount}
            </div>
          </div>
          <div className="text-xs font-semibold text-tertiary mt-0.5">
            {t.lowStockItems} {lowOnly ? "✓" : ""}
          </div>
        </button>
        <div className="rounded-2xl bg-surface-lowest border border-outline-variant/60 p-3.5 text-center shadow-sm">
          <div className="text-base md:text-xl font-display font-extrabold text-secondary tabular-nums">
            {formatINR(totalValue)}
          </div>
          <div className="text-xs font-semibold text-on-surface-variant mt-0.5">{t.stockValue}</div>
        </div>
      </div>

      {/* Search + Refresh */}
      <div className="flex items-center gap-2">
        <div className="flex-1 relative">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-on-surface-variant" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.searchPlaceholder}
            className="w-full rounded-xl border border-outline-variant bg-surface-lowest pl-10 pr-3 py-2.5 text-sm text-on-surface placeholder-on-surface-variant focus:outline-none focus:ring-2 focus:ring-primary/30"
          />
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="p-2.5 rounded-xl border border-outline-variant bg-surface-lowest hover:bg-surface-container text-on-surface-variant"
          aria-label={t.refresh}
        >
          <RefreshCw className="h-4 w-4" />
        </button>
      </div>

      {/* Category filter chips */}
      <div className="flex gap-2 flex-wrap">
        {categories.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCatFilter(cat)}
            className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-colors ${
              catFilter === cat
                ? "bg-primary text-white shadow-sm"
                : "bg-surface-lowest border border-outline-variant/70 text-on-surface-variant hover:border-primary/50"
            }`}
          >
            {cat === "all" ? t.all : translateCategoryLabel(cat, uiLanguage)}
          </button>
        ))}
      </div>

      {/* Stock Register */}
      <div className="rounded-3xl border border-outline-variant/60 bg-surface-lowest overflow-hidden shadow-sm">
        {visible.length === 0 ? (
          <div className="py-12 text-center text-sm text-on-surface-variant">
            {loadError ? t.offlineLocal : items.length === 0 ? "—" : t.noMatchingEntries}
          </div>
        ) : (
          <div className="divide-y divide-outline-variant/40">
            <div className="hidden md:grid grid-cols-12 gap-2 px-4 py-2.5 text-xs font-bold text-on-surface-variant bg-surface-container/60">
              <div className="col-span-5">{t.productLabel}</div>
              <div className="col-span-2 text-right">{t.navStock}</div>
              <div className="col-span-2 text-right">{t.lowStockItems}</div>
              <div className="col-span-2 text-right">{t.amountLabel}</div>
              <div className="col-span-1 text-right">{t.editFields}</div>
            </div>
            {visible.map((item) => (
              <div
                key={item.id}
                className={`px-4 py-3.5 md:grid md:grid-cols-12 md:gap-2 md:items-center flex items-center justify-between gap-3 ${
                  item.is_low_stock ? "bg-tertiary-fixed/25" : "hover:bg-surface-low"
                }`}
              >
                <div className="flex-1 min-w-0 md:col-span-5 flex items-center gap-3">
                  <ItemCategoryBadge name={item.name} category={item.category} size="sm" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-sm font-bold text-on-surface truncate">
                        {translateItemLabel(item.name, uiLanguage, dynamicMap)}
                      </span>
                      {item.is_low_stock && (
                        <span className="rounded-full bg-tertiary-fixed px-1.5 py-0.5 text-[10px] font-bold text-tertiary uppercase">
                          {t.lowStockItems}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-on-surface-variant">
                      {translateCategoryLabel(item.category, uiLanguage)} ·{" "}
                      {formatINR(item.default_price_paise)}/{item.unit}
                    </div>
                  </div>
                </div>

                <div className="md:col-span-2 md:text-right shrink-0">
                  <span
                    className={`font-display font-extrabold tabular-nums text-sm ${
                      item.is_low_stock ? "text-udhaar" : "text-secondary"
                    }`}
                  >
                    {item.stock_quantity} {item.unit}
                  </span>
                </div>

                <div className="hidden md:block col-span-2 text-right text-xs text-on-surface-variant tabular-nums">
                  ≤ {item.reorder_level} {item.unit}
                </div>

                <div className="hidden md:block col-span-2 text-right text-xs font-bold text-on-surface tabular-nums">
                  {formatINR(item.default_price_paise)}/{item.unit}
                </div>

                <div className="md:col-span-1 flex items-center gap-1 justify-end shrink-0">
                  <button
                    type="button"
                    onClick={() => void quickAdjust(item, "-1")}
                    className="h-8 w-8 rounded-xl border border-outline-variant bg-surface-low flex items-center justify-center hover:bg-tertiary-fixed/50 transition-colors"
                    aria-label="-1"
                  >
                    <Minus className="h-3.5 w-3.5 text-on-surface" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void quickAdjust(item, "1")}
                    className="h-8 w-8 rounded-xl bg-secondary-container/70 flex items-center justify-center hover:bg-secondary-container transition-colors"
                    aria-label="+1"
                  >
                    <Plus className="h-3.5 w-3.5 text-primary" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAdjustingItem(item);
                      setAdjustDelta("");
                    }}
                    className="hidden md:flex h-8 w-8 rounded-xl border border-outline-variant items-center justify-center hover:bg-surface-container"
                    aria-label={t.editFields}
                  >
                    <BarChart3 className="h-3.5 w-3.5 text-on-surface-variant" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Group Buying SPA Link */}
      <Link
        to="/group-buying"
        className="flex items-center justify-between rounded-2xl border border-outline-variant/60 bg-surface-lowest px-5 py-4 hover:bg-surface-low transition-colors group shadow-sm"
      >
        <div>
          <div className="text-sm font-bold text-on-surface">{t.groupBuyTitle}</div>
          <div className="text-xs text-on-surface-variant">{t.groupBuySubtitle}</div>
        </div>
        <ArrowRight className="h-5 w-5 text-primary group-hover:translate-x-1 transition-transform" />
      </Link>

      {/* Recent Stock Movements */}
      {movements.length > 0 && (
        <div className="rounded-3xl border border-outline-variant/60 bg-surface-lowest p-5 shadow-sm space-y-3">
          <div className="flex items-center gap-2 border-b border-outline-variant/40 pb-3">
            <ArrowUpDown className="h-4 w-4 text-primary" />
            <h2 className="text-base font-display font-extrabold text-on-surface">
              {t.recentMovements}
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-xs">
              <thead className="bg-surface-container/60 text-on-surface-variant">
                <tr>
                  <th className="px-3 py-2 font-bold">{t.productLabel}</th>
                  <th className="px-3 py-2 font-bold">{t.navLedger}</th>
                  <th className="px-3 py-2 font-bold">{t.qtyUnitLabel}</th>
                  <th className="px-3 py-2 font-bold">{t.recentTx}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/40">
                {movements.slice(0, 12).map((m) => (
                  <tr key={m.id}>
                    <td className="px-3 py-2.5 font-bold text-on-surface">
                      {translateItemLabel(m.item_name, uiLanguage, dynamicMap)}
                    </td>
                    <td className="px-3 py-2.5 uppercase text-on-surface-variant">{m.movement_type}</td>
                    <td
                      className={`px-3 py-2.5 font-extrabold tabular-nums ${
                        Number(m.quantity_delta) >= 0 ? "text-secondary" : "text-udhaar"
                      }`}
                    >
                      {Number(m.quantity_delta) >= 0 ? `+${m.quantity_delta}` : m.quantity_delta}
                    </td>
                    <td className="px-3 py-2.5 text-on-surface-variant">{formatDateTime(m.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add Item Modal */}
      {showAddModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-end md:items-center justify-center p-4 bg-primary-deep/70 backdrop-blur-sm"
        >
          <div className="w-full max-w-sm rounded-3xl bg-surface-lowest border border-outline-variant p-5 space-y-4 max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-display font-extrabold text-on-surface flex items-center gap-2">
                <Package className="h-5 w-5 text-primary" /> {t.addItem}
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-1.5 rounded-full hover:bg-surface-container"
                aria-label={t.close}
              >
                <X className="h-4 w-4 text-on-surface-variant" />
              </button>
            </div>

            <form onSubmit={submitAddItem} className="space-y-3">
              {addError && (
                <div className="rounded-xl bg-tertiary-fixed/70 border border-udhaar/30 px-3 py-2 text-xs font-semibold text-tertiary">
                  {addError}
                </div>
              )}
              {[
                { label: `${t.productLabel} *`, value: newName, setter: setNewName },
                { label: t.navStock, value: newStock, setter: setNewStock },
                { label: t.lowStockItems, value: newReorder, setter: setNewReorder },
                { label: `${t.amountLabel} (₹)`, value: newPrice, setter: setNewPrice },
              ].map((f) => (
                <div key={f.label} className="space-y-1">
                  <label className="text-xs font-bold text-on-surface-variant">{f.label}</label>
                  <input
                    value={f.value}
                    onChange={(e) => f.setter(e.target.value)}
                    className="w-full rounded-xl border border-outline-variant bg-surface-low px-3 py-2 text-sm text-on-surface"
                  />
                </div>
              ))}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-on-surface-variant">{t.storeProfile}</label>
                  <input
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    className="w-full rounded-xl border border-outline-variant bg-surface-low px-3 py-2 text-sm text-on-surface"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-on-surface-variant">{t.qtyUnitLabel}</label>
                  <select
                    value={newUnit}
                    onChange={(e) => setNewUnit(e.target.value)}
                    className="w-full rounded-xl border border-outline-variant bg-surface-low px-3 py-2 text-sm text-on-surface"
                  >
                    {["kg", "g", "litre", "ml", "unit", "piece", "dozen", "packet", "box", "plate"].map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="flex-1 rounded-xl border border-outline-variant px-3 py-2.5 text-sm font-bold text-on-surface-variant"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={addBusy}
                  className="flex-1 rounded-xl bg-primary px-3 py-2.5 text-sm font-bold text-white disabled:opacity-50 hover:bg-primary-container"
                >
                  {addBusy ? t.thinking : t.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Custom Adjust Stock Modal */}
      {adjustingItem && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-end md:items-center justify-center p-4 bg-primary-deep/70 backdrop-blur-sm"
        >
          <div className="w-full max-w-sm rounded-3xl bg-surface-lowest border border-outline-variant p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-display font-extrabold text-on-surface">
                {translateItemLabel(adjustingItem.name, uiLanguage, dynamicMap)}
              </h3>
              <button
                type="button"
                onClick={() => setAdjustingItem(null)}
                className="p-1.5 rounded-full hover:bg-surface-container"
                aria-label={t.close}
              >
                <X className="h-4 w-4 text-on-surface-variant" />
              </button>
            </div>
            <form onSubmit={submitAdjust} className="space-y-3">
              <div className="text-xs text-on-surface-variant">
                {t.navStock}: <strong>{adjustingItem.stock_quantity} {adjustingItem.unit}</strong>
              </div>
              <input
                value={adjustDelta}
                onChange={(e) => setAdjustDelta(e.target.value)}
                placeholder="+10 / -5"
                className="w-full rounded-xl border border-outline-variant bg-surface-low px-3 py-2.5 text-sm font-bold text-on-surface"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setAdjustingItem(null)}
                  className="flex-1 rounded-xl border border-outline-variant px-3 py-2.5 text-sm font-bold text-on-surface-variant"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={adjustBusy}
                  className="flex-1 rounded-xl bg-primary px-3 py-2.5 text-sm font-bold text-white disabled:opacity-50"
                >
                  {adjustBusy ? t.thinking : t.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
