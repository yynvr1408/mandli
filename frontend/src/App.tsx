import React, { Suspense, lazy, useCallback, useEffect, useState } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { getActiveShopId, mandliApi } from "./api/client";
import { listPendingOperations } from "./api/offlineSync";
import { Layout } from "./components/Layout";
import { IntentionProvider } from "./voice/IntentionContext";
import { detectBrowserLanguageHint } from "./i18n/locationLanguage";
import { getLanguagePack } from "./i18n/translations";
import type { AiStatus } from "./types/mandli";
import { configureCloudTtsCapabilities, warmUpBrowserVoices } from "./voice/TtsService";

const DashboardPage = lazy(() => import("./pages/DashboardPage").then((m) => ({ default: m.DashboardPage })));
const SimpleCounterPage = lazy(() => import("./pages/SimpleCounterPage").then((m) => ({ default: m.SimpleCounterPage })));
const VoiceAssistantPage = lazy(() => import("./pages/VoiceAssistantPage").then((m) => ({ default: m.VoiceAssistantPage })));
const TransactionsPage = lazy(() => import("./pages/TransactionsPage").then((m) => ({ default: m.TransactionsPage })));
const InventoryPage = lazy(() => import("./pages/InventoryPage").then((m) => ({ default: m.InventoryPage })));
const CustomersPage = lazy(() => import("./pages/CustomersPage").then((m) => ({ default: m.CustomersPage })));
const UdhaarPage = lazy(() => import("./pages/UdhaarPage").then((m) => ({ default: m.UdhaarPage })));
const PaymentsPage = lazy(() => import("./pages/PaymentsPage").then((m) => ({ default: m.PaymentsPage })));
const GroupBuyingPage = lazy(() => import("./pages/GroupBuyingPage").then((m) => ({ default: m.GroupBuyingPage })));
const ReportsPage = lazy(() => import("./pages/ReportsPage").then((m) => ({ default: m.ReportsPage })));
const SettingsPage = lazy(() => import("./pages/SettingsPage").then((m) => ({ default: m.SettingsPage })));

const UI_LANG_STORAGE_KEY = "mandli_ui_language";

export const App: React.FC = () => {
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== "undefined" ? navigator.onLine : true
  );
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [shopName, setShopName] = useState("Sri Lakshmi Kirana & General Store (Demo)");
  const [businessType, setBusinessType] = useState("kirana");
  const [uiLanguage, setUiLanguage] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(UI_LANG_STORAGE_KEY);
      if (saved) return saved;
      return detectBrowserLanguageHint().locale;
    } catch {
      return "en-IN";
    }
  });
  const [aiStatus, setAiStatus] = useState<AiStatus | null>(null);

  const handleSelectUiLanguage = useCallback(
    (locale: string) => {
      setUiLanguage(locale);
      try {
        localStorage.setItem(UI_LANG_STORAGE_KEY, locale);
      } catch {
        // ignore storage errors
      }
      if (typeof navigator === "undefined" || navigator.onLine) {
        const p = getLanguagePack(locale);
        const vLang = p.voiceSupported ? p.locale : p.voiceLocaleFallback;
        void mandliApi.updateShopConfig(getActiveShopId(), businessType, locale).catch(() => {});
        void mandliApi
          .getPaymentsOverview()
          .then((ov) =>
            mandliApi.updatePaymentAccount({
              provider: "All UPI Apps",
              bank_name: "",
              account_masked: "",
              upi_id: ov.account?.upi_id || "srilakshmi.kirana@ybl",
              soundbox_enabled: ov.account?.soundbox_enabled ?? true,
              soundbox_language: vLang,
            })
          )
          .then(() => setRefreshTrigger((t) => t + 1))
          .catch(() => {});
      }
    },
    [businessType]
  );

  const refreshPending = useCallback(async () => {
    const ops = await listPendingOperations();
    setPendingSyncCount(ops.length);
  }, []);

  const loadAppMeta = useCallback(async () => {
    try {
      const [shopsRes, aiRes, capsRes] = await Promise.all([
        mandliApi.getShops(),
        mandliApi.getAiStatus(),
        mandliApi.getVoiceCapabilities(),
      ]);
      if (shopsRes.shops.length > 0) {
        setShopName(shopsRes.shops[0].name);
        setBusinessType(shopsRes.shops[0].business_type);
      }
      setAiStatus(aiRes);
      configureCloudTtsCapabilities({
        elevenlabsTtsAvailable: Boolean(capsRes.elevenlabs_tts_available),
        elevenlabsTeluguAvailable: Boolean(capsRes.elevenlabs_telugu_tts_available),
      });
      void mandliApi.refreshOfflineCatalog().catch(() => {});
    } catch {
      // Offline / unreachable backend handled gracefully
    }
  }, []);

  const handleSyncNow = useCallback(async () => {
    if (!navigator.onLine) return;
    try {
      const res = await mandliApi.syncOfflineQueue();
      await refreshPending();
      if (res.synced > 0) {
        setRefreshTrigger((t) => t + 1);
      }
    } catch {
      // keep pending in queue
    }
  }, [refreshPending]);

  useEffect(() => {
    warmUpBrowserVoices();
    void loadAppMeta();
    void refreshPending();

    const onOnline = () => {
      setIsOnline(true);
      void handleSyncNow();
    };
    const onOffline = () => setIsOnline(false);

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [loadAppMeta, refreshPending, handleSyncNow]);

  const handleDataChanged = useCallback(() => {
    setRefreshTrigger((t) => t + 1);
    void refreshPending();
    if (typeof navigator === "undefined" || navigator.onLine) {
      void mandliApi.refreshOfflineCatalog().catch(() => {});
    }
  }, [refreshPending]);

  return (
    <IntentionProvider>
      <BrowserRouter>
        <Layout
          businessType={businessType}
          uiLanguage={uiLanguage}
          onSelectUiLanguage={handleSelectUiLanguage}
          onConfigChanged={() => void loadAppMeta()}
          isOnline={isOnline}
          pendingSyncCount={pendingSyncCount}
          onSyncNow={handleSyncNow}
        >
        <Suspense fallback={<div className="p-6 text-sm text-slate-600" role="status">Loading Mandli…</div>}>
        <Routes>
          <Route
            path="/"
            element={
              <DashboardPage
                refreshTrigger={refreshTrigger}
                uiLanguage={uiLanguage}
                onSelectUiLanguage={handleSelectUiLanguage}
              />
            }
          />
          <Route
            path="/simple"
            element={
              <SimpleCounterPage
                isOnline={isOnline}
                cloudSttAvailable={aiStatus?.cloud_stt_configured ?? false}
                uiLanguage={uiLanguage}
                onDataChanged={handleDataChanged}
                refreshTrigger={refreshTrigger}
              />
            }
          />
          <Route
            path="/voice"
            element={
              <VoiceAssistantPage
                isOnline={isOnline}
                cloudSttAvailable={aiStatus?.cloud_stt_configured ?? false}
                uiLanguage={uiLanguage}
                onDataChanged={handleDataChanged}
              />
            }
          />
          <Route
            path="/payments"
            element={
              <PaymentsPage
                refreshTrigger={refreshTrigger}
                uiLanguage={uiLanguage}
                onDataChanged={handleDataChanged}
              />
            }
          />
          <Route
            path="/transactions"
            element={
              <TransactionsPage
                refreshTrigger={refreshTrigger}
                uiLanguage={uiLanguage}
                onDataChanged={handleDataChanged}
              />
            }
          />
          <Route
            path="/inventory"
            element={
              <InventoryPage
                refreshTrigger={refreshTrigger}
                uiLanguage={uiLanguage}
                onDataChanged={handleDataChanged}
              />
            }
          />
          <Route
            path="/customers"
            element={
              <CustomersPage
                refreshTrigger={refreshTrigger}
                uiLanguage={uiLanguage}
                onDataChanged={handleDataChanged}
              />
            }
          />
          <Route
            path="/udhaar"
            element={
              <UdhaarPage
                refreshTrigger={refreshTrigger}
                uiLanguage={uiLanguage}
                onDataChanged={handleDataChanged}
              />
            }
          />
          <Route
            path="/group-buying"
            element={<GroupBuyingPage refreshTrigger={refreshTrigger} uiLanguage={uiLanguage} />}
          />
          <Route
            path="/reports"
            element={<ReportsPage refreshTrigger={refreshTrigger} uiLanguage={uiLanguage} />}
          />
          <Route
            path="/settings"
            element={
              <SettingsPage
                shopName={shopName}
                businessType={businessType}
                uiLanguage={uiLanguage}
                onSelectUiLanguage={handleSelectUiLanguage}
                onDataChanged={handleDataChanged}
                onConfigChanged={() => void loadAppMeta()}
              />
            }
          />
        </Routes>
        </Suspense>
        </Layout>
      </BrowserRouter>
    </IntentionProvider>
  );
};

export default App;
