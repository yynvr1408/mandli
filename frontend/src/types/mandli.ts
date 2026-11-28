export type LanguageLocale = "en-IN" | "hi-IN" | "te-IN";

export type ProcessingMode = "automatic" | "online" | "offline";

export type InputSource =
  | "online_voice"
  | "offline_voice"
  | "external_dictation"
  | "manual_entry";

export interface ConfidenceBreakdown {
  speech_recognition: number | null;
  intent: number | null;
  entity_extraction: number | null;
  source: string;
}

export interface ExtractedCommand {
  intent: string;
  language: string;
  customer: string | null;
  supplier: string | null;
  item: string | null;
  alias_phrase?: string | null;
  alias_target_type?: "item" | "customer" | null;
  quantity: string | number | null;
  unit: string | null;
  unit_price_paise: number | null;
  total_amount_paise: number | null;
  payment_method: string;
  notes: string | null;
  confidence: ConfidenceBreakdown;
  missing_fields: string[];
  requires_confirmation: boolean;
  is_query: boolean;
  raw_utterance: string;
  extractor_used: string;
}

export interface VoicePipelineResponse {
  state:
    | "clarifying"
    | "awaiting_confirmation"
    | "committed"
    | "cancelled"
    | "query_answered"
    | "error";
  language: string;
  command: ExtractedCommand | null;
  command_hash: string | null;
  clarification_question: string | null;
  readback_text: string;
  response_text: string;
  transaction: Transaction | null;
  query_result: any;
  reminder: Reminder | null;
  idempotent_replay: boolean;
  extractor_mode: string;
  llm_notice: string;
}

export interface TransactionItem {
  id: string;
  item_id: string | null;
  item_name: string;
  quantity: string;
  unit: string;
  unit_price_paise: number;
  total_amount_paise: number;
}

export interface TransactionRevision {
  id: string;
  transaction_id: string;
  replacement_transaction_id: string | null;
  revision_number: number;
  previous_values: Record<string, any>;
  revised_values: Record<string, any>;
  raw_utterance: string | null;
  reason: string;
  confidence: number | null;
  created_at: string;
  created_by: string;
}

export interface Transaction {
  id: string;
  operation_id: string;
  shop_id: string;
  type: string;
  customer_id: string | null;
  customer_name: string | null;
  supplier_id: string | null;
  supplier_name: string | null;
  parent_transaction_id: string | null;
  status: "pending_confirmation" | "confirmed" | "committed" | "cancelled" | "reversed";
  total_amount_paise: number;
  payment_method: string;
  raw_utterance: string | null;
  language: string;
  source_mode: string;
  notes: string | null;
  is_simulated: boolean;
  created_at: string;
  committed_at: string | null;
  device_id: string;
  items: TransactionItem[];
  revisions: TransactionRevision[];
}

export interface CustomerBalance {
  id: string;
  shop_id: string;
  name: string;
  phone: string | null;
  notes: string | null;
  is_simulated: boolean;
  total_credit_paise: number;
  total_repaid_paise: number;
  outstanding_paise: number;
  oldest_unpaid_at: string | null;
  created_at: string;
}

export interface Item {
  id: string;
  shop_id: string;
  name: string;
  category: string;
  unit: string;
  stock_quantity: string;
  reorder_level: string;
  default_price_paise: number;
  is_low_stock: boolean;
  is_simulated: boolean;
}

export interface Reminder {
  id: string;
  shop_id: string;
  customer_id: string;
  customer_name: string;
  outstanding_paise: number;
  draft_text: string;
  language: string;
  status: "draft" | "approved" | "cancelled";
  is_simulated: boolean;
  created_at: string;
  approved_at: string | null;
  auto_send_enabled: boolean;
  delivery_notice: string;
}

export interface DailySummary {
  shop_id: string;
  date: string;
  total_sales_paise: number;
  cash_sales_paise: number;
  credit_given_paise: number;
  total_purchases_paise: number;
  total_expenses_paise: number;
  cash_collected_paise: number;
  outstanding_credit_paise: number;
  best_selling_items: Array<{
    item_name: string;
    unit: string;
    quantity: string;
    revenue_paise: number;
  }>;
  low_stock_items: Item[];
  simulated_count: number;
  real_count: number;
}

export interface GroupBuyingOverview {
  shop_id: string;
  simulated_shops_count: number;
  simulated_wholesalers_count: number;
  is_simulated: boolean;
  disclaimer: string;
  wholesaler_quotes: Array<{
    id: string;
    wholesaler_name: string;
    item_name: string;
    unit: string;
    quantity_slab: number;
    individual_price_paise: number;
    group_price_paise: number;
    savings_per_unit_paise: number;
    is_simulated: boolean;
  }>;
  opportunities: Array<{
    id: string;
    item_name: string;
    unit: string;
    your_current_stock: string;
    your_reorder_level: string;
    your_requested_quantity: string;
    pooled_quantity: string;
    individual_unit_price_paise: number;
    group_unit_price_paise: number;
    individual_total_paise: number;
    group_total_paise: number;
    estimated_savings_paise: number;
    wholesaler_name: string;
    participating_shops: Array<{
      shop_code: string;
      shop_name: string;
      distance_km: number;
      requested_quantity: string;
      approval_status: string;
      is_simulated: boolean;
    }>;
    all_shops_approved: boolean;
    status: string;
    is_simulated: boolean;
    disclaimer: string;
    created_at: string;
  }>;
}

export interface LanguageCapability {
  name: string;
  native_name: string;
  locale: string;
  script: string;
  direction: string;
  ui_translation: string;
  text_input: string;
  speech_recognition_online: string;
  speech_recognition_offline: string;
  text_to_speech: string;
  intent_extraction: string;
  business_terminology: string;
  transliteration: string;
  evaluation_status: string;
  is_prototype_active: boolean;
  limitations: string | null;
}

export interface AiStatus {
  llm_provider: string;
  llm_configured: boolean;
  elevenlabs_configured?: boolean;
  cloud_stt_configured?: boolean;
  active_extractor: string;
  notice: string;
  deterministic_financial_guard: boolean;
}

export interface DialectAlias {
  id: string;
  shop_id: string;
  alias_phrase: string;
  target_type: "item" | "customer";
  canonical_value: string;
  usage_count: number;
  source: string;
  updated_at?: string;
}
