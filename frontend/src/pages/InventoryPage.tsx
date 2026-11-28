import React, { useEffect, useState } from "react";
import { AlertTriangle, Plus, Minus, ArrowUpDown } from "lucide-react";
import { mandliApi } from "../api/client";
import type { Item } from "../types/mandli";
import { formatDateTime, formatINR } from "../utils/format";
import { SimulatedBadge } from "../components/StatusBadges";

export const InventoryPage: React.FC<{ refreshTrigger: number; onDataChanged: () => void }> = ({
  refreshTrigger,
  onDataChanged,
}) => {
  const [items, setItems] = useState<Item[]>([]);
  const [movements, setMovements] = useState<any[]>([]);
  const [lowOnly, setLowOnly] = useState(false);
  const [search, setSearch] = useState("");

  const load = async () => {
    const [its, movs] = await Promise.all([mandliApi.getItems(), mandliApi.getMovements()]);
    setItems(its);
    setMovements(movs);
  };

  useEffect(() => {
    void load();
  }, [refreshTrigger]);

  const adjust = async (item: Item, delta: string) => {
    await mandliApi.adjustStock(item.id, delta, `Quick adjustment (${delta} ${item.unit})`);
    await load();
    onDataChanged();
  };

  const visible = items.filter((it) => {
    if (lowOnly && !it.is_low_stock) return false;
    if (search && !it.name.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  const lowCount = items.filter((i) => i.is_low_stock).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900">Movement-Based Inventory ({items.length} products)</h2>
          <p className="text-xs text-slate-500">Every stock change creates an auditable movement record.</p>
        </div>
        <div className="flex items-center gap-2">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search products..."
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
          />
          <button
            type="button"
            onClick={() => setLowOnly((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-bold border ${
              lowOnly
                ? "bg-amber-600 text-white border-amber-600"
                : "bg-white text-amber-800 border-amber-300"
            }`}
          >
            <AlertTriangle className="h-4 w-4" />
            Low Stock ({lowCount})
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {visible.map((item) => (
          <div
            key={item.id}
            className={`rounded-2xl border p-4 bg-white shadow-sm ${
              item.is_low_stock ? "border-amber-300 ring-1 ring-amber-200" : "border-slate-200"
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-sm font-extrabold text-slate-900">{item.name}</div>
                <div className="text-xs text-slate-500">
                  {item.category} · {formatINR(item.default_price_paise)}/{item.unit}
                </div>
              </div>
              {item.is_simulated && <SimulatedBadge />}
            </div>

            <div className="mt-4 flex items-center justify-between">
              <div>
                <div className={`text-lg font-extrabold ${item.is_low_stock ? "text-rose-700" : "text-emerald-700"}`}>
                  {item.stock_quantity} {item.unit}
                </div>
                <div className="text-[11px] text-slate-400">Reorder at ≤ {item.reorder_level} {item.unit}</div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => adjust(item, "-1")}
                  className="rounded-lg border border-slate-200 bg-slate-50 p-2 hover:bg-slate-100"
                  title="Decrease stock by 1"
                >
                  <Minus className="h-4 w-4 text-slate-700" />
                </button>
                <button
                  type="button"
                  onClick={() => adjust(item, "1")}
                  className="rounded-lg border border-slate-200 bg-slate-50 p-2 hover:bg-slate-100"
                  title="Increase stock by 1"
                >
                  <Plus className="h-4 w-4 text-slate-700" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <ArrowUpDown className="h-4 w-4 text-indigo-600" />
          <h3 className="text-base font-bold text-slate-900">Recent Stock Movements</h3>
        </div>
        <div className="mt-3 overflow-x-auto">
          <table className="min-w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="px-3 py-2 font-bold">Item</th>
                <th className="px-3 py-2 font-bold">Movement</th>
                <th className="px-3 py-2 font-bold">Delta</th>
                <th className="px-3 py-2 font-bold">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {movements.slice(0, 12).map((m) => (
                <tr key={m.id}>
                  <td className="px-3 py-2 font-semibold text-slate-900">{m.item_name}</td>
                  <td className="px-3 py-2 uppercase text-slate-600">{m.movement_type}</td>
                  <td
                    className={`px-3 py-2 font-extrabold ${
                      Number(m.quantity_delta) >= 0 ? "text-emerald-700" : "text-rose-700"
                    }`}
                  >
                    {Number(m.quantity_delta) >= 0 ? `+${m.quantity_delta}` : m.quantity_delta}
                  </td>
                  <td className="px-3 py-2 text-slate-500">{formatDateTime(m.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
