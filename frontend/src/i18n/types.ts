export type UiStrings = {
  // Navigation
  navHome: string;
  navCounter: string;
  navVoice: string;
  navUpi: string;
  navLedger: string;
  navStock: string;
  navUdhaar: string;
  navCustomers: string;
  navGroupBuy: string;
  navReports: string;
  navSettings: string;

  // Brand, Chrome & Shared Actions
  appTagline: string;
  guidedSetup: string;
  speakNow: string;
  hearHisaab: string;
  save: string;
  cancel: string;
  close: string;
  refresh: string;
  searchPlaceholder: string;
  allSections: string;
  all: string;

  // Status & Language Strip
  online: string;
  offlineLocal: string;
  pendingSync: string;
  synced: string;
  chooseLanguage: string;
  useLocation: string;
  languageLabel: string;
  voiceAndScreenReady: string;
  moreScreenLanguages: string;
  screenOnlyBanner: string;
  offlineDesktopBanner: string;
  offlineMobileBanner: string;

  // Home Dashboard
  heroTitle: string;
  heroSubtitle: string;
  todaySales: string;
  cashCollected: string;
  pendingUdhaar: string;
  todayExpenses: string;
  lowStockItems: string;
  recentTx: string;
  cashflowTitle: string;
  cashflowSubtitle: string;
  cashInLabel: string;
  udhaarGivenLabel: string;
  kpiCashSub: string;
  kpiPurchasesToday: string;
  liveUpiFeed: string;
  openReceipt: string;

  // Voice Counter & Voice Desk
  tapAndSpeak: string;
  listening: string;
  thinking: string;
  voiceDeskTitle: string;
  voiceDeskSubtitle: string;
  confirmEntry: string;
  readAloud: string;
  editFields: string;
  doneEditing: string;
  customerLabel: string;
  productLabel: string;
  qtyUnitLabel: string;
  amountLabel: string;
  notesLabel: string;

  // UPI Sound Outbox
  paymentsTitle: string;
  paymentsSubtitle: string;
  yourShopUpiId: string;
  shopUpiLabel: string;
  speakerVoiceLanguage: string;
  speakIncomingAloud: string;
  saveUpiSoundbox: string;
  incomingPayments: string;
  testSoundboxAlert: string;
  totalPaymentAlerts: string;
  verifiedVolume: string;
  appliedToUdhaar: string;
  awaitingMatch: string;
  newPaymentStatus: string;
  recordedRepaymentStatus: string;
  recordedSaleStatus: string;
  dismissedStatus: string;

  // Ledger, Stock, Udhaar, Customers
  ledgerTitle: string;
  ledgerSubtitle: string;
  filterSales: string;
  filterUdhaar: string;
  filterRepaid: string;
  filterExpenses: string;
  filterPurchases: string;
  savedStatus: string;
  updatedStatus: string;
  entryDetails: string;
  digitalBillReceipt: string;
  reviseEntry: string;
  stockTitle: string;
  stockSubtitle: string;
  addItem: string;
  totalItems: string;
  stockValue: string;
  recentMovements: string;
  udhaarTitle: string;
  udhaarSubtitle: string;
  pendingBalancesTitle: string;
  recordPayment: string;
  draftReminder: string;
  approve: string;
  playVoiceNote: string;
  customersTitle: string;
  customersSubtitle: string;
  addCustomer: string;
  totalCustomers: string;
  withUdhaar: string;
  totalOwed: string;
  settledLabel: string;
  dueLabel: string;
  txHistory: string;

  // Group Buy, Reports, Settings
  groupBuyTitle: string;
  groupBuySubtitle: string;
  activePools: string;
  youJoined: string;
  estSavings: string;
  joinGroupOrder: string;
  joinedGroupOrder: string;
  slabRatesTitle: string;
  reportsTitle: string;
  reportsSubtitle: string;
  dailyFinancialSummary: string;
  balanceCheckTitle: string;
  balanceAllMatch: string;
  balanceDiscrepancy: string;
  exportConsent: string;
  generateSummary: string;
  printSavePdf: string;
  downloadFile: string;
  settingsTitle: string;
  settingsSubtitle: string;
  storeProfile: string;
  appVoiceLanguage: string;
  learnedWordsTitle: string;
  resetSampleData: string;

  // Receipt & Intention Guide
  digitalStoreReceipt: string;
  billTotal: string;
  totalBalanceDue: string;
  payViaUpi: string;
  shareWhatsapp: string;
  copyReceipt: string;
  copied: string;
  hearSummary: string;
  autoVoiceGuideOn: string;
  autoVoiceGuideOff: string;
  tapToHear: string;

  // Core Flow Focus & Pipeline
  startCoreFlow: string;
  moreModules: string;
  stepSpeak: string;
  stepReadBack: string;
  stepConfirm: string;
  stepSaved: string;
  noMatchingEntries: string;
  retryAction: string;
};

export interface ScheduledLanguagePack {
  locale: string;
  name: string;
  nativeName: string;
  direction: "ltr" | "rtl";
  voiceSupported: boolean;
  voiceLocaleFallback: "en-IN" | "hi-IN" | "te-IN";
  strings: UiStrings;
}
