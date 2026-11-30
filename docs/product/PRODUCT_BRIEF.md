# Mandli: product brief

**Status as of 30 November 2026: working prototype.** Mandli explores whether a neighborhood shopkeeper can keep a clearer sales and credit ledger by speaking naturally in a familiar language.

## The problem

A busy shop counter can leave the owner with three separate records: what was sold, who still owes money, and whether stock needs to be reordered. A paper khata works for many shops, but it depends on someone remembering to write each entry and reconcile it later. Digital payment confirmation is another useful signal, but by itself it does not create an itemized sale or update a customer credit balance.

The market gap is a **hypothesis**, not a completed competitor study: small-shop software may still ask the owner to move between spoken instructions, forms, payment notifications, and paper records. Mandli tests whether a voice-first readback and confirm flow can reduce that friction while keeping the owner in control of the saved entry.

## A real-world analogy

Think of Mandli as a careful counter clerk sitting beside the shopkeeper. The owner says, “Ramesh took groceries worth seven thousand four hundred and fifty rupees on credit.” The clerk writes the proposed entry, reads the amount and customer back, waits for the owner to confirm, and then updates the demo khata. The shopkeeper remains the decision-maker. Mandli is the notebook and readback assistant; it is not a bank, payment processor, or credit bureau.

## What the prototype currently demonstrates

- Voice or typed commands for sales, purchases, expenses, credit sales, repayments, and a small set of shop questions.
- A review/readback/confirm step before a voice transaction is committed.
- Deterministic integer-paise ledger calculations, customer balances, stock movement, reports, and receipt views.
- English, Hindi, and Telugu as the active voice locales. Currency and quantity readbacks now expand English numbers into full words; for example, ₹7,450 becomes “seven thousand four hundred and fifty rupees.”
- A React web client, a Flutter mobile client, and a FastAPI service with SQLite for local development and PostgreSQL support for deployment.
- Android in-app APK update checks against versioned GitHub releases. The feature is Android-only and release APKs require the configured signing key.
- Offline entry queues and local rule parsing for limited commands. Offline speech recognition is not implemented; voice capture and speech output vary by browser, operating system, and configured cloud voice provider.

## What is still a prototype or a plan

- Seeded shop, customer, stock, group-buying, and payment records are examples. Group-buying partners and wholesale quotes are simulated.
- The UPI screen demonstrates simulated webhook events. No bank, payment app, or payment-aggregator event source is connected. The signed webhook endpoint is only a guarded integration boundary.
- The hosted Render configuration is explicitly a public demo with demo seeding enabled. OTP preview and demo-session behavior are for the demo. Shop-wide authorization, SMS OTP delivery, tenant isolation, privacy controls, retention, backup, and production incident handling still need completion before real merchant data is used.
- The UI has 23 language packs, while end-to-end voice support is active for three locales. The remaining language copy and every pronunciation need review by fluent speakers; the pack count is not a claim of verified translation quality.
- Natural-sounding pronunciation depends on the selected TTS voice and device/browser. Unknown customer and product names need shop-specific pronunciation aliases and human validation.
- There is no measured merchant adoption, savings, retention, revenue, partnership, or credit impact yet.

## Who it is for

The first research group should be owner-operated kirana/general stores and small tailoring shops that already track sales or customer credit on paper. The shopkeeper is the user; a helper may enter transactions later. Customers benefit only when the shopkeeper chooses to record and share a receipt. Suppliers, lenders, and payment providers are future stakeholders, not current users of a live integration.

## Current user journey

1. Choose a supported voice language.
2. Speak a short sale, credit, purchase, expense, or repayment command, or type it if speech recognition is unavailable.
3. Review the interpreted customer, item, amount, and payment type.
4. Confirm or cancel; only a confirmed command is committed.
5. Review the ledger, customer balance, stock view, or receipt.

## Dependencies

| Part | Current dependency | If unavailable |
| --- | --- | --- |
| Web interface | Modern browser, React/Vite app | Manual entry remains available if the API is reachable |
| Mobile interface | Flutter app; Android APK update channel for self-update | iOS updates require a store/distribution channel; in-app APK install does not apply |
| Ledger/API | FastAPI service and SQLite locally or PostgreSQL when deployed | Cloud history and sync are unavailable |
| Speech input | Browser/device dictation or configured cloud STT | Type the command; offline STT is not available |
| Speech output | Browser/device TTS or configured ElevenLabs voice | Read the visible text; voice quality varies by installed voice |
| Live UPI | Authorized provider integration, webhook secret, provider UTR | Only simulated events can be demonstrated |
| Android release update | Public GitHub release, matching APK signing key, Android install permission | Update flow reports unavailable or asks the user to install through the normal channel |
