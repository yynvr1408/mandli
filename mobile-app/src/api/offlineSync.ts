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

const DB_NAME = "mandli_offline_db";
const STORE_NAME = "pending_ops";
const LS_FALLBACK_KEY = "mandli_pending_ops_fallback";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "operation_id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("Failed to open IndexedDB"));
  });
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
export function parseOfflineCommand(utterance: string, language: string): ExtractedCommand {
  const raw = utterance.trim();
  const lower = raw.toLowerCase();

  let intent = "sale";
  if (/(credit|udhaar|udhar|उधार|అప్పు|బాకీ|అరువు)/i.test(raw)) {
    intent = /(paid|repaid|दिया|चुकाए|కట్టాడు|చెల్లించాడు)/i.test(raw) ? "repayment" : "credit_sale";
  } else if (/(paid|repaid|चुकाया|चुकाए|कట్టాడు|చెల్లించాడు|చెల్లించారు)/i.test(raw) && !/(transport|electricity|rent)/i.test(lower)) {
    intent = "repayment";
  } else if (/(spent|expense|transport|rent|electricity|खर्च|ఖర్చు)/i.test(raw)) {
    intent = "expense";
  } else if (/(add |purchase|bought stock|खरीदा|కొన్నాను)/i.test(raw)) {
    intent = "purchase";
  }

  const amountMatch = raw.match(/(\d+(?:\.\d+)?)\s*(?:rupees?|rs\.?|रुपये|रुपए|రూపాయల|రూపాయలు)?/i);
  const amountPaise = amountMatch ? Math.round(parseFloat(amountMatch[1]) * 100) : null;

  let customer: string | null = null;
  for (const [token, canonical] of Object.entries(OFFLINE_NAME_MAP)) {
    if (raw.includes(token)) {
      customer = canonical;
      break;
    }
  }
  if (!customer) {
    const custMatch = raw.match(/^([A-Z][a-z]{2,})/);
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
    item: null,
    quantity: null,
    unit: null,
    unit_price_paise: null,
    total_amount_paise: amountPaise,
    payment_method: intent === "credit_sale" ? "credit" : "cash",
    notes: raw,
    confidence: {
      speech_recognition: null,
      intent: 0.75,
      entity_extraction: amountPaise ? 0.75 : 0.4,
      source: "offline_browser_local_parser",
    },
    missing_fields,
    requires_confirmation: true,
    is_query: false,
    raw_utterance: raw,
    extractor_used: "offline_browser_local_parser",
  };
}
