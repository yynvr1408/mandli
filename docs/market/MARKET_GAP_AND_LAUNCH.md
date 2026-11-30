# Market gap, impact, and launch plan

**This is a proposed research and launch plan, not evidence of product-market fit.** All pilot sizes, timelines, and success thresholds below are targets to test. No customer interviews, usage data, revenue, signed partners, or measured savings are claimed by this repository.

## The gap Mandli is testing

Small merchants often have to reconcile what was said at the counter, what was written in a paper khata, what is left in stock, and what a digital payment app confirms. Mandli’s proposed role is to turn a spoken instruction into a reviewable ledger entry, connect that entry to customer credit or stock, and read the result back in the shopkeeper’s chosen voice.

The differentiation to test is **one short voice-to-ledger workflow with a readback and owner confirmation**. Existing tools may already solve parts of this problem. The team should map paper workflows, billing apps, accounting tools, and payment soundboxes during discovery before claiming that the gap is unique or underserved.

## Market context from official sources

- MoSPI’s ASUSE 2025 factsheet estimates **7.92 crore unincorporated non-agricultural establishments** in India, including **2.42 crore in the broad Trade activity category**. ASUSE covers manufacturing, trade, and other services. “Trade” is not a kirana-only count, so neither number is Mandli’s total addressable market. The first addressable market should be measured bottom-up from reachable shops in a chosen pilot cluster. [MoSPI, ASUSE 2025 factsheet](https://www.mospi.gov.in/uploads/release_calendar/1774601397674_Factsheet_ASUSE.pdf)
- The same factsheet reports **39.4% of establishments using the internet** in 2025. That supports testing intermittent-connectivity workflows; it does not establish demand for Mandli. [MoSPI, ASUSE 2025 factsheet](https://www.mospi.gov.in/uploads/release_calendar/1774601397674_Factsheet_ASUSE.pdf)
- RBI reports **18,586 crore UPI transactions in FY 2024–25**, representing 84% of digital payment volume. This shows how common the payment rail has become; it does not mean Mandli receives UPI events or that merchants want a new soundbox. [RBI Bulletin, Trends in Digital Payments](https://www.rbi.org.in/scripts/BS_ViewBulletin.aspx?Id=23646)
- RBI reports **65.8 crore UPI QR codes** at 31 March 2025. This is payment-acceptance infrastructure context, not a count of Mandli prospects. [RBI Annual Report 2024–25](https://www.rbi.org.in/Scripts/AnnualReportPublications.aspx?Id=1439)

## First users and first market boundary

Start with owner-operated neighborhood shops where a paper ledger and frequent short transactions are already part of the day. Recruit a single reachable market cluster and include a mix of kirana/general stores and small tailoring shops only if discovery confirms both share the same record-keeping pain. Keep the first pilot to the three voice locales the prototype currently supports: English, Hindi, and Telugu. The remaining language packs should not be presented as voice-ready.

The pilot’s serviceable market is **the number of eligible shops that can be contacted, onboarded, and supported in that cluster**. Count those shops during field work. Build a national TAM only after the team has a defensible target-segment definition and a repeatable acquisition channel.

## Impact: what to measure

Record a baseline during interviews and compare it with product use during the pilot. Do not convert these into claimed benefits until they are measured.

| Question | Measure | Proposed pilot signal |
| --- | --- | --- |
| Does voice reduce entry effort? | Median time from starting an entry to confirmed save, compared with the shop’s current method | Directionally lower without extra correction burden |
| Can merchants trust the readback? | Correct customer, intent, amount, and payment method before confirmation | At least 95% correct on a 100-command reviewed test set before expanding the pilot |
| Does the confirmation step catch errors? | Corrections and cancellations before save; ledger reversals after save | Errors are visible before commit; no unexplained amount mismatches |
| Does it help remember customer credit? | Share of sampled credit sales recorded the same day; ledger disputes reported | Improvement over each shop’s own baseline, measured weekly |
| Does offline behavior hold up? | Queued entries, successful syncs, duplicate/conflicting writes | No duplicate financial commits in the reviewed pilot set |
| Do people return? | Weekly active pilot shops and week-four retained shops | At least 6 of 10 pilot shops active in week four; revise if lower |

These are proposed go/no-go thresholds, not current performance. Any financial correctness failure pauses expansion until its cause is fixed and the full affected ledger is reconciled.

## Dependencies and launch gates

### Gate 0 — safe prototype demonstration

- Use only the seeded demo shop and visibly label simulated payments and group-buying data.
- Validate the new signed-webhook path with an authorized provider test environment before any live event is accepted.
- Keep the public hosted instance in demo mode and tell testers not to enter real customer or payment data.

### Gate 1 — field discovery, proposed weeks 1–2

- Interview 15 shopkeepers in one reachable cluster; observe at least five end-of-day reconciliation routines with consent.
- Map the paper ledger, counter-sale, credit-sale, repayment, and payment-confirmation flow.
- Test the analogy and demo with shopkeepers; record terms they naturally use and names/items the voice mispronounces.
- Decide whether kirana and tailoring belong in one pilot or need separate workflows.

### Gate 2 — production foundation, proposed weeks 2–5

- Implement login and per-shop API authorization across web and mobile, SMS OTP delivery, token storage/expiry, tenant isolation, rate limits, audit review, data export/deletion, retention, encrypted backups, and incident contacts.
- Create a separate production environment with demo sessions, OTP previews, and seeded data disabled. Add production DB migrations and restore drills.
- Connect an authorized UPI provider only after its webhook signature, UTR, replay, settlement, retry, reversal, and reconciliation contracts are agreed and tested.
- Verify Android signing-key continuity and APK integrity; set an iOS release channel before promising mobile updates outside Android.
- Review app text and speech with fluent EN/HI/TE shopkeepers; add editable name/item pronunciations and correct non-English pack errors found in review.

### Gate 3 — closed pilot, proposed weeks 6–10

- Invite 10 shops for a four-week, opt-in pilot with weekly check-ins and a support contact.
- Use test data first; allow real records only after Gate 2 security, backup, and deletion controls pass.
- Run at least 100 reviewed commands across the supported locales and common shop names/amounts. Include amounts such as ₹7,450, quantities, phone numbers, decimals, and corrections.
- Compare time-to-entry and same-day credit recording to each shop’s baseline. Keep usage and economic impact separate from survey enthusiasm.

### Gate 4 — decide whether to expand

Expand to one adjacent cluster only if the financial correctness gate passes, six or more of ten shops remain active in week four, merchants can correct misunderstandings before saving, and support effort is affordable. If not, narrow the use case, improve language/UX, and repeat a small test.

## Business model hypotheses to test later

Do not add payment fees or lending referral revenue to the first pilot. First test whether shops use the core ledger repeatedly and whether they would pay for specific value such as staff accounts, accountant exports, or supported reminders. Group buying and credit-data products need real merchant consent, real supplier participation, legal review, and proof that they benefit the shop. None is live today.
