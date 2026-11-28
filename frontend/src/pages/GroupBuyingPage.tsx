import React, { useEffect, useState } from "react";
import { FlaskConical, CheckCircle2, Clock, Store, TrendingDown } from "lucide-react";
import { mandliApi } from "../api/client";
import type { GroupBuyingOverview } from "../types/mandli";
import { formatINR } from "../utils/format";
import { SimulatedBadge } from "../components/StatusBadges";

export const GroupBuyingPage: React.FC<{ refreshTrigger: number }> = ({ refreshTrigger }) => {
  const [data, setData] = useState<GroupBuyingOverview | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const load = async () => {
    const res = await mandliApi.getGroupBuying();
    setData(res);
    if (!expandedId && res.opportunities.length > 0) {
      setExpandedId(res.opportunities[0].id);
    }
  };

  useEffect(() => {
    void load();
  }, [refreshTrigger]);

  const toggleApproval = async (orderId: string, currentlyApproved: boolean) => {
    const updated = await mandliApi.toggleGroupApproval(orderId, !currentlyApproved);
    setData(updated);
  };

  if (!data) {
    return <div className="py-12 text-center text-sm text-slate-500">Loading group buying simulation...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-extrabold text-slate-900">Cooperative Group Buying</h2>
            <SimulatedBadge label="Simulated Cooperative Data" />
          </div>
          <p className="text-xs text-slate-500">
            Pooling demand across {data.simulated_shops_count} simulated nearby kirana shops and {data.simulated_wholesalers_count} simulated wholesalers.
          </p>
        </div>
      </div>

      <div className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-4 flex items-start gap-3 text-xs text-amber-950">
        <FlaskConical className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
        <div>
          <strong>Simulation Notice:</strong> {data.disclaimer}
        </div>
      </div>

      {/* Opportunities */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {data.opportunities.map((opp) => {
          const yourEntry = opp.participating_shops.find((s) => s.shop_code === "SHOP-00");
          const youApproved = yourEntry?.approval_status === "approved";

          return (
            <div key={opp.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-extrabold text-slate-900">{opp.item_name}</h3>
                    <SimulatedBadge />
                  </div>
                  <div className="text-xs text-slate-500">
                    Your Stock: {opp.your_current_stock} {opp.unit} (Reorder ≤ {opp.your_reorder_level}) · {opp.wholesaler_name}
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-extrabold text-emerald-700">
                  <TrendingDown className="h-3.5 w-3.5" />
                  Save {formatINR(opp.estimated_savings_paise)}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 text-xs">
                <div className="rounded-xl bg-slate-50 p-3">
                  <div className="text-slate-500">Your Qty / Pooled</div>
                  <div className="mt-1 font-extrabold text-slate-900">
                    {opp.your_requested_quantity} / {opp.pooled_quantity} {opp.unit}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <div className="text-slate-500">Individual Cost</div>
                  <div className="mt-1 font-bold text-slate-700 line-through">
                    {formatINR(opp.individual_total_paise)}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    ({formatINR(opp.individual_unit_price_paise)}/{opp.unit})
                  </div>
                </div>
                <div className="rounded-xl bg-emerald-50 p-3 border border-emerald-200">
                  <div className="text-emerald-700">Group Slab Cost</div>
                  <div className="mt-1 font-extrabold text-emerald-800">
                    {formatINR(opp.group_total_paise)}
                  </div>
                  <div className="text-[11px] text-emerald-600">
                    ({formatINR(opp.group_unit_price_paise)}/{opp.unit})
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => setExpandedId(expandedId === opp.id ? null : opp.id)}
                  className="text-xs font-bold text-indigo-600 hover:underline"
                >
                  {expandedId === opp.id
                    ? "Hide 20 Simulated Shops"
                    : `Inspect ${opp.participating_shops.length} Simulated Shops Approval List`}
                </button>
                <button
                  type="button"
                  onClick={() => toggleApproval(opp.id, youApproved)}
                  className={`rounded-xl px-3.5 py-2 text-xs font-bold ${
                    youApproved
                      ? "bg-emerald-600 text-white hover:bg-emerald-700"
                      : "border border-indigo-300 bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
                  }`}
                >
                  {youApproved ? "Your Consent: Approved (Simulated)" : "Mark Your Participation Approved (Sim Only)"}
                </button>
              </div>

              {expandedId === opp.id && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 max-h-56 overflow-y-auto space-y-1.5">
                  <div className="text-[11px] font-bold text-slate-500 uppercase mb-1">
                    Mock Individual Shop Approval Ledger (No Real Order Placed)
                  </div>
                  {opp.participating_shops.map((shop) => (
                    <div
                      key={shop.shop_code}
                      className="flex items-center justify-between rounded-lg bg-white px-2.5 py-1.5 text-xs border border-slate-100"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Store className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                        <span className="truncate font-semibold text-slate-800">{shop.shop_name}</span>
                        <span className="text-slate-400">({shop.requested_quantity} {opp.unit})</span>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                          shop.approval_status === "approved"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-slate-100 text-slate-600"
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
          );
        })}
      </div>

      {/* Wholesaler Quotes */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <h3 className="text-base font-bold text-slate-900">Simulated Wholesaler Slab Quotes</h3>
          <SimulatedBadge />
        </div>
        <div className="mt-3 overflow-x-auto">
          <table className="min-w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="px-3 py-2 font-bold">Wholesaler</th>
                <th className="px-3 py-2 font-bold">Item</th>
                <th className="px-3 py-2 font-bold">Min Pool Slab</th>
                <th className="px-3 py-2 font-bold">Individual Price</th>
                <th className="px-3 py-2 font-bold">Group Slab Price</th>
                <th className="px-3 py-2 font-bold">Savings / Unit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.wholesaler_quotes.map((q) => (
                <tr key={q.id}>
                  <td className="px-3 py-2 font-semibold text-slate-900">{q.wholesaler_name}</td>
                  <td className="px-3 py-2">{q.item_name}</td>
                  <td className="px-3 py-2">
                    {q.quantity_slab} {q.unit}
                  </td>
                  <td className="px-3 py-2 text-slate-500">{formatINR(q.individual_price_paise)}</td>
                  <td className="px-3 py-2 font-bold text-emerald-700">{formatINR(q.group_price_paise)}</td>
                  <td className="px-3 py-2 font-bold text-indigo-700">{formatINR(q.savings_per_unit_paise)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
