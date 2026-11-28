import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.mandli.businessos",
  appName: "Mandli",
  webDir: "dist",
  backgroundColor: "#f2fcf2",
  server: {
    androidScheme: "https",
    iosScheme: "capacitor",
  },
  plugins: {
    StatusBar: {
      style: "DARK",
      backgroundColor: "#04432f",
      overlaysWebView: false,
    },
  },
};

export default config;
