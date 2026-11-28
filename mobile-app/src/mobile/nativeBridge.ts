import { App as CapApp } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { Haptics, ImpactStyle } from "@capacitor/haptics";
import { Network } from "@capacitor/network";
import { StatusBar, Style } from "@capacitor/status-bar";

let initialized = false;

/**
 * Initialize native Android / iOS runtime adapters when running inside Capacitor,
 * while remaining safely no-op on standard desktop & mobile browsers.
 */
export async function initNativeMobileBridge(): Promise<void> {
  if (initialized || typeof window === "undefined") return;
  initialized = true;

  if ("serviceWorker" in navigator && !Capacitor.isNativePlatform()) {
    navigator.serviceWorker.register("/sw.js").catch(() => undefined);
  }

  if (!Capacitor.isNativePlatform()) return;

  try {
    await StatusBar.setStyle({ style: Style.Dark });
    await StatusBar.setBackgroundColor({ color: "#04432f" });
  } catch {
    // Ignore platforms without StatusBar customization
  }

  try {
    await CapApp.addListener("backButton", ({ canGoBack }) => {
      if (canGoBack || window.history.length > 1) {
        window.history.back();
      } else {
        void CapApp.exitApp();
      }
    });
  } catch {
    // Ignore unsupported listener
  }

  try {
    await Network.addListener("networkStatusChange", (status) => {
      window.dispatchEvent(new Event(status.connected ? "online" : "offline"));
    });
  } catch {
    // Fallback to browser online/offline events
  }
}

export async function triggerLightHaptic(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await Haptics.impact({ style: ImpactStyle.Light });
  } catch {
    // Ignore unsupported haptic engines
  }
}
