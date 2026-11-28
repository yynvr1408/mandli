import React, { useCallback, useEffect, useState } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { mandliApi } from "./api/client";
import { listPendingOperations } from "./api/offlineSync";
import { Layout } from "./components/Layout";
import type { AiStatus } from "./types/mandli";
import { DashboardPage } from "./pages/DashboardPage";
import { SimpleCounterPage } from "./pages/SimpleCounterPage";
import { VoiceAssistantPage } from "./pages/VoiceAssistantPage";
import { TransactionsPage } from "./pages/TransactionsPage";
import { InventoryPage } from "./pages/InventoryPage";
import { CustomersPage } from "./pages/CustomersPage";
import { UdhaarPage } from "./pages/UdhaarPage";
import { PaymentsPage } from "./pages/PaymentsPage";
import { GroupBuyingPage } from "./pages/GroupBuyingPage";
import { ReportsPage } from "./pages/ReportsPage";
import { SettingsPage } from "./pages/SettingsPage";

export const App: React.FC = () => {
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== "undefined" ? navigator.onLine : true
  );
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [shopName, setShopName] = useState("Sri Lakshmi Kirana & General Store (Demo)");
  const [businessType, setBusinessType] = useState("kirana");
  const [aiStatus, setAiStatus] = useState<AiStatus | null>(null);

  const refreshPending = useCallback(async () => {
    const ops = await listPendingOperations();
    setPendingSyncCount(ops.length);
  }, []);

  const loadAppMeta = useCallback(async () => {
    try {
      const [shopsRes, aiRes] = await Promise.all([mandliApi.getShops(), mandliApi.getAiStatus()]);
      if (shopsRes.shops.length > 0) {
        setShopName(shopsRes.shops[0].name);
        setBusinessType(shopsRes.shops[0].business_type);
      }
      setAiStatus(aiRes);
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
  }, [refreshPending]);

  return (
    <BrowserRouter>
      <Layout
        shopName={shopName}
        businessType={businessType}
        isOnline={isOnline}
        pendingSyncCount={pendingSyncCount}
        onSyncNow={handleSyncNow}
      >
        <Routes>
          <Route path="/" element={<DashboardPage refreshTrigger={refreshTrigger} />} />
          <Route
            path="/simple"
            element={
              <SimpleCounterPage
                isOnline={isOnline}
                cloudSttAvailable={aiStatus?.cloud_stt_configured ?? false}
                onDataChanged={handleDataChanged}
                refreshTrigger={refreshTrigger}
              />
            }
          />
          <Route
            path="/voice"
            element={<VoiceAssistantPage isOnline={isOnline} onDataChanged={handleDataChanged} />}
          />
          <Route
            path="/payments"
            element={<PaymentsPage refreshTrigger={refreshTrigger} onDataChanged={handleDataChanged} />}
          />
          <Route
            path="/transactions"
            element={
              <TransactionsPage refreshTrigger={refreshTrigger} onDataChanged={handleDataChanged} />
            }
          />
          <Route
            path="/inventory"
            element={<InventoryPage refreshTrigger={refreshTrigger} onDataChanged={handleDataChanged} />}
          />
          <Route
            path="/customers"
            element={<CustomersPage refreshTrigger={refreshTrigger} onDataChanged={handleDataChanged} />}
          />
          <Route
            path="/udhaar"
            element={<UdhaarPage refreshTrigger={refreshTrigger} onDataChanged={handleDataChanged} />}
          />
          <Route path="/group-buying" element={<GroupBuyingPage refreshTrigger={refreshTrigger} />} />
          <Route path="/reports" element={<ReportsPage refreshTrigger={refreshTrigger} />} />
          <Route
            path="/settings"
            element={
              <SettingsPage
                businessType={businessType}
                onDataChanged={handleDataChanged}
                onConfigChanged={() => void loadAppMeta()}
              />
            }
          />
        </Routes>
      </Layout>
    </BrowserRouter>
  );
};

export default App;
