import type {
  AiStatus,
  CustomerBalance,
  DailySummary,
  DialectAlias,
  ExtractedCommand,
  GroupBuyingOverview,
  Item,
  LanguageCapability,
  Reminder,
  Transaction,
  VoicePipelineResponse,
} from "../types/mandli";
import {
  listPendingOperations,
  removePendingOperation,
  saveOfflineCatalog,
  type OfflineQueuedOperation,
} from "./offlineSync";

const WORKSPACE_STORAGE_KEY = "mandli_sandbox_shop_id";

export function getActiveShopId(): string {
  if (typeof window === "undefined") return "demo-kirana-001";
  try {
    const saved = window.localStorage.getItem(WORKSPACE_STORAGE_KEY);
    if (saved && /^sandbox-[a-z0-9]{6,24}$/.test(saved)) {
      return saved;
    }
    const rand =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID().replace(/-/g, "").slice(0, 10)
        : Math.random().toString(36).slice(2, 12).padEnd(8, "0");
    const created = `sandbox-${rand}`;
    window.localStorage.setItem(WORKSPACE_STORAGE_KEY, created);
    return created;
  } catch {
    return "demo-kirana-001";
  }
}

export const DEFAULT_SHOP_ID = getActiveShopId();

function normalizeApiBase(raw: string | undefined): string {
  const cleaned = (raw || "").trim().replace(/\/+$/, "");
  if (!cleaned) return "";
  if (/^https?:\/\//i.test(cleaned) || cleaned.startsWith("/")) return cleaned;
  const scheme = /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(cleaned) ? "http" : "https";
  return `${scheme}://${cleaned}`;
}

const RAW_API_BASE = normalizeApiBase(import.meta.env.VITE_API_BASE_URL);

export function apiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  return RAW_API_BASE ? `${RAW_API_BASE}${path}` : path;
}

async function parseApiResponse<T>(res: Response): Promise<T> {
  const rawText = await res.text();
  const contentType = (res.headers.get("content-type") || "").toLowerCase();
  const looksLikeHtml = contentType.includes("text/html") || rawText.trimStart().startsWith("<");

  if (looksLikeHtml) {
    const isHostedStatic =
      typeof window !== "undefined" && !/^(localhost|127\.0\.0\.1)$/i.test(window.location.hostname);
    if (!RAW_API_BASE && isHostedStatic) {
      throw new Error(
        "Backend API is not connected yet: add VITE_API_BASE_URL=https://<your-render-service>.onrender.com in Netlify Environment variables and redeploy with Clear cache."
      );
    }
    throw new Error(
      `API returned HTML instead of JSON (${res.status}). Check that VITE_API_BASE_URL points to your live Render backend.`
    );
  }

  let parsed: any = null;
  if (rawText) {
    try {
      parsed = JSON.parse(rawText);
    } catch {
      if (!res.ok) {
        throw new Error(`Request failed (${res.status})`);
      }
      throw new Error("Server returned invalid JSON.");
    }
  }

  if (!res.ok) {
    const message = parsed?.detail?.message || parsed?.detail || `Request failed (${res.status})`;
    throw new Error(typeof message === "string" ? message : `Request failed (${res.status})`);
  }

  return parsed as T;
}

async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(apiUrl(url), {
    headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
    ...init,
  });
  return parseApiResponse<T>(res);
}

export const mandliApi = {
  getHealth: () => apiFetch<{ status: string; llm_configured: boolean; extractor_mode: string; llm_notice: string }>("/api/v1/health"),
  getAiStatus: () => apiFetch<AiStatus>("/api/v1/ai/status"),
  getVoiceCapabilities: () =>
    apiFetch<{
      server_offline_stt_available: boolean;
      cloud_stt_available?: boolean;
      elevenlabs_tts_available?: boolean;
      elevenlabs_telugu_tts_available?: boolean;
      offline_disclosure: string;
      external_dictation_supported: string[];
      active_voice_languages: string[];
    }>("/api/v1/voice/capabilities"),
  synthesizeSpeech: (text: string, language: string, signal?: AbortSignal) =>
    apiFetch<{
      available: boolean;
      provider: string;
      audio_base64: string | null;
      mime_type: string | null;
      notice: string;
    }>("/api/v1/voice/tts", {
      method: "POST",
      body: JSON.stringify({ text, language }),
      signal,
    }),
  transcribeAudio: async (
    audioBlob: Blob,
    language: string
  ): Promise<{
    available: boolean;
    provider: string;
    transcript: string | null;
    notice: string;
  }> => {
    const form = new FormData();
    form.append("file", audioBlob, "recording.webm");
    form.append("language", language);
    const res = await fetch(apiUrl("/api/v1/voice/transcribe"), { method: "POST", body: form });
    return parseApiResponse(res);
  },
  getDialectAliases: (shopId = DEFAULT_SHOP_ID) =>
    apiFetch<DialectAlias[]>(`/api/v1/dialect-aliases?shop_id=${shopId}`),
  addDialectAlias: (aliasPhrase: string, targetType: "item" | "customer", canonicalValue: string) =>
    apiFetch<DialectAlias>("/api/v1/dialect-aliases", {
      method: "POST",
      body: JSON.stringify({
        shop_id: DEFAULT_SHOP_ID,
        alias_phrase: aliasPhrase,
        target_type: targetType,
        canonical_value: canonicalValue,
      }),
    }),
  deleteDialectAlias: (aliasId: string) =>
    apiFetch<{ status: string }>(`/api/v1/dialect-aliases/${aliasId}?shop_id=${DEFAULT_SHOP_ID}`, {
      method: "DELETE",
    }),
  getSpokenBriefing: (language = "en-IN", shopId = DEFAULT_SHOP_ID) =>
    apiFetch<{ shop_id: string; language: string; briefing_text: string; summary: DailySummary }>(
      `/api/v1/reports/spoken-briefing?shop_id=${shopId}&language=${encodeURIComponent(language)}`
    ),
  getPaymentsOverview: (shopId = DEFAULT_SHOP_ID, language?: string) =>
    apiFetch<{ account: any; events: any[] }>(
      `/api/v1/payments/overview?shop_id=${shopId}${language ? `&language=${encodeURIComponent(language)}` : ""}`
    ),
  updatePaymentAccount: (payload: {
    provider: string;
    bank_name: string;
    account_masked: string;
    upi_id: string;
    soundbox_enabled: boolean;
    soundbox_language: string;
  }) =>
    apiFetch<any>("/api/v1/payments/account", {
      method: "PUT",
      body: JSON.stringify({ shop_id: DEFAULT_SHOP_ID, ...payload }),
    }),
  simulateUpiWebhook: (payload: {
    provider: string;
    payer_name: string;
    payer_vpa?: string;
    amount_paise: number;
    language?: string;
  }) =>
    apiFetch<{ event: any; idempotent_replay: boolean }>("/api/v1/payments/upi-webhook", {
      method: "POST",
      body: JSON.stringify({ shop_id: DEFAULT_SHOP_ID, is_simulated: true, ...payload }),
    }),
  applyPaymentEvent: (
    eventId: string,
    applyAs: "sale" | "repayment" | "dismiss",
    customerId?: string
  ) =>
    apiFetch<{ event: any; transaction: any }>(`/api/v1/payments/${eventId}/apply`, {
      method: "POST",
      body: JSON.stringify({
        shop_id: DEFAULT_SHOP_ID,
        apply_as: applyAs,
        customer_id: customerId,
      }),
    }),
  getVoiceSamples: () =>
    apiFetch<{ samples: Array<{ language: string; label: string; utterance: string }> }>("/api/v1/voice/samples"),

  getShops: (shopId = getActiveShopId()) =>
    apiFetch<{ shops: any[]; available_business_types: any[] }>(
      `/api/v1/shops?shop_id=${encodeURIComponent(shopId)}`
    ),
  updateShopConfig: (shopId: string, businessType: string, defaultLanguage?: string) =>
    apiFetch<any>(`/api/v1/shops/${shopId}/config`, {
      method: "PATCH",
      body: JSON.stringify({ business_type: businessType, default_language: defaultLanguage }),
    }),
  resetDemoData: (shopId = getActiveShopId()) =>
    apiFetch<{ status: string }>(`/api/v1/shops/reset-demo?shop_id=${encodeURIComponent(shopId)}`, {
      method: "POST",
    }),
  refreshOfflineCatalog: async (shopId = getActiveShopId()): Promise<void> => {
    try {
      const [items, customers, aliases] = await Promise.all([
        apiFetch<Item[]>(`/api/v1/items?shop_id=${encodeURIComponent(shopId)}`),
        apiFetch<CustomerBalance[]>(`/api/v1/customers?shop_id=${encodeURIComponent(shopId)}`),
        apiFetch<DialectAlias[]>(`/api/v1/dialect-aliases?shop_id=${encodeURIComponent(shopId)}`),
      ]);
      await saveOfflineCatalog({
        shop_id: shopId,
        items: items.map((it) => ({
          id: it.id,
          name: it.name,
          unit: it.unit,
          default_price_paise: it.default_price_paise,
        })),
        customers: customers.map((c) => ({ id: c.id, name: c.name })),
        aliases: aliases.map((a) => ({
          alias_phrase: a.alias_phrase,
          target_type: a.target_type,
          canonical_value: a.canonical_value,
        })),
        updated_at: new Date().toISOString(),
      });
    } catch {
      // Ignore network failure while updating offline cache
    }
  },
  requestPhoneOtp: (phone: string, shopId = DEFAULT_SHOP_ID) =>
    apiFetch<{ challenge_id: string; phone_e164: string; expires_in_seconds: number; demo_otp_preview: string }>(
      "/api/v1/auth/request-otp",
      {
        method: "POST",
        body: JSON.stringify({ shop_id: shopId, phone }),
      }
    ),
  verifyPhoneOtp: (challengeId: string, otpCode: string, shopId = DEFAULT_SHOP_ID) =>
    apiFetch<{ authenticated: boolean; shop_id: string; phone_e164: string; session_token: string }>(
      "/api/v1/auth/verify-otp",
      {
        method: "POST",
        body: JSON.stringify({ shop_id: shopId, challenge_id: challengeId, otp_code: otpCode }),
      }
    ),

  interpretVoice: (payload: {
    shop_id?: string;
    session_id?: string;
    utterance: string;
    language: string;
    output_language?: string;
    processing_mode: string;
    input_source: string;
    speech_confidence?: number | null;
  }) =>
    apiFetch<VoicePipelineResponse>("/api/v1/voice/interpret", {
      method: "POST",
      body: JSON.stringify({ shop_id: DEFAULT_SHOP_ID, session_id: "web-default", ...payload }),
    }),

  confirmVoice: (payload: {
    shop_id?: string;
    session_id?: string;
    operation_id: string;
    command_hash: string;
    decision: "confirm" | "cancel";
    edited_command?: ExtractedCommand;
  }) =>
    apiFetch<VoicePipelineResponse>("/api/v1/voice/confirm", {
      method: "POST",
      body: JSON.stringify({ shop_id: DEFAULT_SHOP_ID, session_id: "web-default", ...payload }),
    }),

  getDailySummary: (shopId = DEFAULT_SHOP_ID) =>
    apiFetch<DailySummary>(`/api/v1/reports/daily-summary?shop_id=${shopId}`),

  getTransactions: (shopId = DEFAULT_SHOP_ID, limit = 150) =>
    apiFetch<Transaction[]>(`/api/v1/transactions?shop_id=${shopId}&limit=${limit}`),

  createTransaction: (payload: {
    operation_id: string;
    shop_id?: string;
    type: "sale" | "purchase" | "credit_sale" | "repayment" | "expense" | "adjustment";
    customer_id?: string | null;
    customer_name?: string | null;
    total_amount_paise: number;
    payment_method?: string;
    language?: string;
    source_mode?: string;
    notes?: string;
  }) =>
    apiFetch<Transaction>("/api/v1/transactions", {
      method: "POST",
      body: JSON.stringify({
        shop_id: DEFAULT_SHOP_ID,
        payment_method: "cash",
        language: "en-IN",
        source_mode: "manual",
        items: [],
        ...payload,
      }),
    }),

  reviseTransaction: (
    txId: string,
    payload: {
      operation_id: string;
      shop_id?: string;
      reason: string;
      new_quantity?: string;
      new_total_amount_paise?: number;
      raw_utterance?: string;
    }
  ) =>
    apiFetch<any>(`/api/v1/transactions/${txId}/revise`, {
      method: "POST",
      body: JSON.stringify({ shop_id: DEFAULT_SHOP_ID, ...payload }),
    }),

  getItems: (shopId = DEFAULT_SHOP_ID) => apiFetch<Item[]>(`/api/v1/items?shop_id=${shopId}`),
  createItem: (payload: {
    name: string;
    category: string;
    unit: string;
    stock_quantity: string;
    reorder_level: string;
    default_price_paise: number;
  }) =>
    apiFetch<Item>("/api/v1/items", {
      method: "POST",
      body: JSON.stringify({ shop_id: DEFAULT_SHOP_ID, ...payload }),
    }),
  adjustStock: (itemId: string, quantityDelta: string, reason: string) =>
    apiFetch<Item>(`/api/v1/inventory/${itemId}/adjust`, {
      method: "POST",
      body: JSON.stringify({ shop_id: DEFAULT_SHOP_ID, quantity_delta: quantityDelta, reason }),
    }),
  getMovements: (shopId = DEFAULT_SHOP_ID) =>
    apiFetch<any[]>(`/api/v1/inventory/movements?shop_id=${shopId}`),

  getCustomers: (shopId = DEFAULT_SHOP_ID) =>
    apiFetch<CustomerBalance[]>(`/api/v1/customers?shop_id=${shopId}`),
  createCustomer: (name: string, phone?: string, notes?: string) =>
    apiFetch<CustomerBalance>("/api/v1/customers", {
      method: "POST",
      body: JSON.stringify({ shop_id: DEFAULT_SHOP_ID, name, phone, notes }),
    }),
  getCustomerTransactions: (customerId: string, shopId = DEFAULT_SHOP_ID) =>
    apiFetch<Transaction[]>(`/api/v1/customers/${customerId}/transactions?shop_id=${shopId}`),

  getDebtors: (shopId = DEFAULT_SHOP_ID) =>
    apiFetch<CustomerBalance[]>(`/api/v1/ledger/debtors?shop_id=${shopId}`),
  reconcileLedger: (shopId = DEFAULT_SHOP_ID) =>
    apiFetch<any>(`/api/v1/ledger/reconcile?shop_id=${shopId}`),

  getReminders: (shopId = DEFAULT_SHOP_ID) =>
    apiFetch<Reminder[]>(`/api/v1/reminders?shop_id=${shopId}`),
  createReminder: (customerId: string, language: string) =>
    apiFetch<Reminder>("/api/v1/reminders", {
      method: "POST",
      body: JSON.stringify({ shop_id: DEFAULT_SHOP_ID, customer_id: customerId, language }),
    }),
  approveReminder: (reminderId: string) =>
    apiFetch<Reminder>(`/api/v1/reminders/${reminderId}/approve?shop_id=${DEFAULT_SHOP_ID}`, {
      method: "POST",
    }),
  cancelReminder: (reminderId: string) =>
    apiFetch<Reminder>(`/api/v1/reminders/${reminderId}/cancel?shop_id=${DEFAULT_SHOP_ID}`, {
      method: "POST",
    }),

  getGroupBuying: (shopId = DEFAULT_SHOP_ID) =>
    apiFetch<GroupBuyingOverview>(`/api/v1/group-buying?shop_id=${shopId}`),
  toggleGroupApproval: (groupOrderId: string, approve: boolean) =>
    apiFetch<GroupBuyingOverview>(`/api/v1/group-buying/${groupOrderId}/approval`, {
      method: "POST",
      body: JSON.stringify({ shop_id: DEFAULT_SHOP_ID, approve }),
    }),

  exportSummary: (consentGranted: boolean) =>
    apiFetch<any>("/api/v1/reports/export-summary", {
      method: "POST",
      body: JSON.stringify({ shop_id: DEFAULT_SHOP_ID, consent_granted: consentGranted }),
    }),

  getLanguages: () =>
    apiFetch<{ total_languages: number; active_prototype_locales: string[]; languages: LanguageCapability[] }>(
      "/api/v1/languages"
    ),
  translateTexts: (texts: string[], targetLocale: string) =>
    apiFetch<{ translations: Record<string, string>; provider: string; target_locale: string }>(
      "/api/v1/i18n/translate",
      {
        method: "POST",
        body: JSON.stringify({ texts, target_locale: targetLocale }),
      }
    ),

  syncOfflineQueue: async (): Promise<{ synced: number; failed: number }> => {
    const pending: OfflineQueuedOperation[] = await listPendingOperations();
    if (pending.length === 0) return { synced: 0, failed: 0 };

    const res = await apiFetch<{
      results: Array<{ operation_id: string; status: string }>;
    }>("/api/v1/sync/batch", {
      method: "POST",
      body: JSON.stringify({
        shop_id: DEFAULT_SHOP_ID,
        operations: pending.map((op) => ({
          operation_id: op.operation_id,
          shop_id: op.shop_id,
          device_id: op.device_id,
          client_event_time: op.client_event_time,
          type: op.type,
          customer_name: op.customer_name,
          total_amount_paise: op.total_amount_paise,
          payment_method: op.payment_method,
          raw_utterance: op.raw_utterance,
          language: op.language,
          source_mode: op.source_mode,
          notes: op.notes,
          items: op.items,
        })),
      }),
    });

    let synced = 0;
    let failed = 0;
    for (const item of res.results) {
      if (item.status === "synced") {
        await removePendingOperation(item.operation_id);
        synced += 1;
      } else {
        failed += 1;
      }
    }
    return { synced, failed };
  },
};
