import type { ExtractedCommand } from "../types/mandli";

export interface OfflineQueuedOperation {
  operation_id: string;
  shop_id: string;
  device_id: string;
  client_event_time: string;
  type: "sale" | "purchase" | "credit_sale" | "repayment" | "expense";
  customer_name?: string | null;
  total_amount_paise: number;
  payment_method: string;
  raw_utterance: string;
  language: string;
  source_mode: string;
  notes?: string | null;
  items: Array<{
    item_name: string;
    quantity: string;
    unit: string;
    unit_price_paise: number;
  }>;
  sync_status: "pending" | "failed" | "conflict";
  error_message?: string;
}

export interface OfflineCatalogItem {
  id: string;
  name: string;
  unit: string;
  default_price_paise: number;
}

export interface OfflineCatalogCustomer {
  id: string;
  name: string;
}

export interface OfflineCatalogAlias {
  alias_phrase: string;
  target_type: string;
  canonical_value: string;
}

export interface OfflineCatalogSnapshot {
  shop_id: string;
  items: OfflineCatalogItem[];
  customers: OfflineCatalogCustomer[];
  aliases: OfflineCatalogAlias[];
  updated_at: string;
}

const DB_NAME = "mandli_offline_db";
const DB_VERSION = 2;
const STORE_NAME = "pending_ops";
const CATALOG_STORE_NAME = "offline_catalog";
const LS_FALLBACK_KEY = "mandli_pending_ops_fallback";
const LS_CATALOG_FALLBACK_KEY = "mandli_offline_catalog_fallback";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "operation_id" });
      }
      if (!db.objectStoreNames.contains(CATALOG_STORE_NAME)) {
        db.createObjectStore(CATALOG_STORE_NAME, { keyPath: "shop_id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("Failed to open IndexedDB"));
  });
}

export async function saveOfflineCatalog(snapshot: OfflineCatalogSnapshot): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(CATALOG_STORE_NAME, "readwrite");
      tx.objectStore(CATALOG_STORE_NAME).put(snapshot);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    try {
      localStorage.setItem(`${LS_CATALOG_FALLBACK_KEY}:${snapshot.shop_id}`, JSON.stringify(snapshot));
    } catch {
      // ignore storage quota errors
    }
  }
}

export async function loadOfflineCatalog(shopId: string): Promise<OfflineCatalogSnapshot | null> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(CATALOG_STORE_NAME, "readonly");
      const req = tx.objectStore(CATALOG_STORE_NAME).get(shopId);
      req.onsuccess = () => resolve((req.result as OfflineCatalogSnapshot) || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    try {
      const raw = localStorage.getItem(`${LS_CATALOG_FALLBACK_KEY}:${shopId}`);
      return raw ? (JSON.parse(raw) as OfflineCatalogSnapshot) : null;
    } catch {
      return null;
    }
  }
}

export async function listPendingOperations(): Promise<OfflineQueuedOperation[]> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result as OfflineQueuedOperation[]) || []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    try {
      const raw = localStorage.getItem(LS_FALLBACK_KEY);
      return raw ? (JSON.parse(raw) as OfflineQueuedOperation[]) : [];
    } catch {
      return [];
    }
  }
}

export async function enqueuePendingOperation(op: OfflineQueuedOperation): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(op);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    const existing = await listPendingOperations();
    const filtered = existing.filter((item) => item.operation_id !== op.operation_id);
    filtered.push(op);
    localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(filtered));
  }
}

export async function removePendingOperation(operationId: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(operationId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    const existing = await listPendingOperations();
    localStorage.setItem(
      LS_FALLBACK_KEY,
      JSON.stringify(existing.filter((item) => item.operation_id !== operationId))
    );
  }
}

const OFFLINE_NAME_MAP: Record<string, string> = {
  "रमेश": "Ramesh",
  "రమేష్": "Ramesh",
  "सुरेश": "Suresh",
  "సురేష్": "Suresh",
  "लक्ष्मी": "Lakshmi",
  "లక్ష్మి": "Lakshmi",
  "अनिल": "Anil",
  "అనిల్": "Anil",
  "किरण": "Kiran",
  "కిరణ్": "Kiran",
  "मीना": "Meena",
  "మీనా": "Meena",
};

/**
 * Lightweight deterministic browser-side parser for offline manual / voice typing
 * when the backend API is unreachable.
 */
export function parseOfflineCommand(
  utterance: string,
  language: string,
  catalog?: OfflineCatalogSnapshot | null
): ExtractedCommand {
  const raw = utterance.trim();
  let normalized = raw;
  if (catalog?.aliases?.length) {
    for (const al of catalog.aliases) {
      if (al.alias_phrase && normalized.toLowerCase().includes(al.alias_phrase.toLowerCase())) {
        const escaped = al.alias_phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        normalized = normalized.replace(new RegExp(escaped, "gi"), al.canonical_value);
      }
    }
  }
  const lower = normalized.toLowerCase();

  // Question / context-light lookup detection so offline questions never fake-draft a "sale"
  const looksLikeQuestion =
    raw.trim().endsWith("?") ||
    /^(what|which|when|who|how|did|does|do we|tell me|show me|check|last|latest|recent|yesterday|hello|hi|namaste|help|क्या|कौन|कब|पिछला|आखिरी|बताओ|ఏమిటి|ఎవరు|ఎప్పుడు|ఆఖరి|చివరి)\b/i.test(
      lower
    );
  if (looksLikeQuestion) {
    return {
      intent: "query_general",
      language,
      customer: null,
      supplier: null,
      item: null,
      quantity: null,
      unit: null,
      unit_price_paise: null,
      total_amount_paise: null,
      payment_method: "cash",
      notes: raw,
      confidence: {
        speech_recognition: null,
        intent: 0.7,
        entity_extraction: 0.7,
        source: "offline_browser_local_parser",
      },
      missing_fields: [],
      requires_confirmation: false,
      is_query: true,
      raw_utterance: raw,
      extractor_used: "offline_browser_local_parser",
    };
  }

  let intent = "sale";
  if (/(credit|udhaar|udhar|उधार|అప్పు|బాకీ|అరువు)/i.test(normalized)) {
    intent = /(paid|repaid|दिया|चुकाए|కట్టాడు|చెల్లించాడు)/i.test(normalized) ? "repayment" : "credit_sale";
  } else if (/(paid|repaid|चुकाया|चुकाए|कట్టాడు|చెల్లించాడు|చెల్లించారు)/i.test(normalized) && !/(transport|electricity|rent)/i.test(lower)) {
    intent = "repayment";
  } else if (/(spent|expense|transport|rent|electricity|खर्च|ఖర్చు)/i.test(normalized)) {
    intent = "expense";
  } else if (/(add |purchase|bought stock|खरीदा|కొన్నాను)/i.test(normalized)) {
    intent = "purchase";
  }

  let matchedItem: OfflineCatalogItem | null = null;
  if (catalog?.items?.length) {
    const sortedItems = [...catalog.items].sort((a, b) => b.name.length - a.name.length);
    for (const item of sortedItems) {
      if (lower.includes(item.name.toLowerCase())) {
        matchedItem = item;
        break;
      }
    }
  }

  const qtyMatch = normalized.match(
    /(\d+(?:\.\d+)?)\s*(?:kg|kilograms?|liters?|litres?|l|packets?|pkt|bags?|bottles?|pcs?|pieces?|किलो|लीटर|पैकेट|కేజీ|కిలో)/i
  );
  const quantity = qtyMatch ? parseFloat(qtyMatch[1]) : null;

  const amountMatch = normalized.match(
    /(?:₹|rs\.?|rupees?|रुपये|रुपए|రూపాయల|రూపాయలు)?\s*(\d+(?:\.\d+)?)\s*(?:rupees?|rs\.?|रुपये|रुपए|రూపాయల|రూపాయలు)/i
  );
  let amountPaise = amountMatch ? Math.round(parseFloat(amountMatch[1]) * 100) : null;
  if (!amountPaise && matchedItem && quantity && matchedItem.default_price_paise > 0) {
    amountPaise = Math.round(quantity * matchedItem.default_price_paise);
  }
  if (!amountPaise) {
    const bareAmount = normalized.match(/(?:for|worth|₹|rs\.?)\s*(\d+(?:\.\d+)?)/i);
    if (bareAmount) amountPaise = Math.round(parseFloat(bareAmount[1]) * 100);
  }

  let customer: string | null = null;
  if (catalog?.customers?.length) {
    const sortedCusts = [...catalog.customers].sort((a, b) => b.name.length - a.name.length);
    for (const cust of sortedCusts) {
      const firstWord = cust.name.split(" ")[0].toLowerCase();
      if (lower.includes(cust.name.toLowerCase()) || (firstWord.length >= 3 && lower.includes(firstWord))) {
        customer = cust.name;
        break;
      }
    }
  }
  if (!customer) {
    for (const [token, canonical] of Object.entries(OFFLINE_NAME_MAP)) {
      if (normalized.includes(token)) {
        customer = canonical;
        break;
      }
    }
  }
  if (!customer) {
    const custMatch = normalized.match(/^([A-Z][a-z]{2,})/);
    customer =
      custMatch && !["Add", "Sold", "Spent", "Paid", "Record"].includes(custMatch[1]) ? custMatch[1] : null;
  }

  const missing_fields: string[] = [];
  if (!amountPaise || amountPaise <= 0) missing_fields.push("amount");
  if ((intent === "credit_sale" || intent === "repayment") && !customer) missing_fields.push("customer");

  return {
    intent,
    language,
    customer,
    supplier: null,
    item: matchedItem?.name || null,
    quantity,
    unit: matchedItem?.unit || null,
    unit_price_paise: matchedItem?.default_price_paise || null,
    total_amount_paise: amountPaise,
    payment_method: intent === "credit_sale" ? "credit" : "cash",
    notes: raw,
    confidence: {
      speech_recognition: null,
      intent: 0.78,
      entity_extraction: amountPaise ? 0.8 : 0.4,
      source: catalog ? "offline_cached_catalog_parser" : "offline_browser_local_parser",
    },
    missing_fields,
    requires_confirmation: true,
    is_query: false,
    raw_utterance: raw,
    extractor_used: catalog ? "offline_cached_catalog_parser" : "offline_browser_local_parser",
  };
}
