export interface RegionLanguageResult {
  regionName: string;
  locale: string;
  method: "gps_coordinates" | "state_selection" | "browser_locale";
}

interface StateGeoBox {
  state: string;
  locale: string;
  minLat: number;
  maxLat: number;
  minLon: number;
  maxLon: number;
}

/**
 * Privacy-preserving on-device approximate bounding boxes for Indian states/regions.
 * Runs 100% offline with zero external geocoding API calls.
 */
const INDIA_STATE_BOXES: StateGeoBox[] = [
  { state: "Kerala", locale: "ml-IN", minLat: 8.1, maxLat: 12.8, minLon: 74.8, maxLon: 77.6 },
  { state: "Tamil Nadu", locale: "ta-IN", minLat: 8.0, maxLat: 13.6, minLon: 76.2, maxLon: 80.4 },
  { state: "Karnataka", locale: "kn-IN", minLat: 11.5, maxLat: 18.5, minLon: 74.0, maxLon: 78.6 },
  { state: "Telangana & Andhra Pradesh", locale: "te-IN", minLat: 12.6, maxLat: 19.9, minLon: 77.0, maxLon: 84.8 },
  { state: "Goa", locale: "kok-IN", minLat: 14.8, maxLat: 15.8, minLon: 73.6, maxLon: 74.4 },
  { state: "Maharashtra", locale: "mr-IN", minLat: 15.6, maxLat: 22.1, minLon: 72.6, maxLon: 80.9 },
  { state: "Odisha", locale: "or-IN", minLat: 17.8, maxLat: 22.6, minLon: 81.3, maxLon: 87.5 },
  { state: "Gujarat", locale: "gu-IN", minLat: 20.1, maxLat: 24.7, minLon: 68.1, maxLon: 74.5 },
  { state: "West Bengal", locale: "bn-IN", minLat: 21.5, maxLat: 27.3, minLon: 85.8, maxLon: 89.9 },
  { state: "Assam", locale: "as-IN", minLat: 24.1, maxLat: 28.0, minLon: 89.7, maxLon: 96.0 },
  { state: "Manipur", locale: "mni-IN", minLat: 23.8, maxLat: 25.7, minLon: 93.0, maxLon: 94.8 },
  { state: "Punjab", locale: "pa-IN", minLat: 29.5, maxLat: 32.6, minLon: 73.8, maxLon: 76.9 },
  { state: "Jammu & Kashmir", locale: "ks-IN", minLat: 32.2, maxLat: 35.5, minLon: 73.5, maxLon: 78.0 },
  { state: "Hindi Heartland (Delhi / UP / MP / Bihar / RJ)", locale: "hi-IN", minLat: 21.0, maxLat: 31.5, minLon: 69.5, maxLon: 88.2 },
];

export const STATE_LANGUAGE_PRESETS: Array<{ state: string; locale: string }> = [
  { state: "Telangana / Andhra Pradesh", locale: "te-IN" },
  { state: "Delhi / UP / MP / Bihar / Rajasthan", locale: "hi-IN" },
  { state: "Tamil Nadu", locale: "ta-IN" },
  { state: "Karnataka", locale: "kn-IN" },
  { state: "Maharashtra", locale: "mr-IN" },
  { state: "Gujarat", locale: "gu-IN" },
  { state: "West Bengal", locale: "bn-IN" },
  { state: "Kerala", locale: "ml-IN" },
  { state: "Punjab", locale: "pa-IN" },
  { state: "Odisha", locale: "or-IN" },
  { state: "Assam", locale: "as-IN" },
  { state: "Goa", locale: "kok-IN" },
];

export function mapCoordinatesToLanguage(lat: number, lon: number): RegionLanguageResult {
  // Check smaller/specific regional boxes first (order in INDIA_STATE_BOXES matters)
  for (const box of INDIA_STATE_BOXES) {
    if (lat >= box.minLat && lat <= box.maxLat && lon >= box.minLon && lon <= box.maxLon) {
      return { regionName: box.state, locale: box.locale, method: "gps_coordinates" };
    }
  }
  return { regionName: "India (Default)", locale: "en-IN", method: "gps_coordinates" };
}

export function detectBrowserLanguageHint(): RegionLanguageResult {
  if (typeof navigator !== "undefined") {
    const raw = (navigator.language || "en-IN").toLowerCase();
    const prefix = raw.split("-")[0];
    const supported = [
      "en", "hi", "te", "ta", "kn", "ml", "mr", "gu", "bn", "pa", "or", "as", "ur",
    ];
    if (supported.includes(prefix)) {
      return {
        regionName: "Device Language",
        locale: `${prefix}-IN`,
        method: "browser_locale",
      };
    }
  }
  return { regionName: "Default", locale: "en-IN", method: "browser_locale" };
}

export function detectLanguageByGeolocation(): Promise<RegionLanguageResult> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      reject(new Error("Location access is unavailable in this browser. Pick your state below."));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve(mapCoordinatesToLanguage(pos.coords.latitude, pos.coords.longitude));
      },
      () => {
        reject(new Error("Location permission was declined or timed out. Select your state below instead."));
      },
      { enableHighAccuracy: false, timeout: 6000, maximumAge: 300000 }
    );
  });
}
