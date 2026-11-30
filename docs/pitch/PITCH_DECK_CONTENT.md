# Mandli pitch deck narrative

This is the source narrative for the exported pitch deck. It separates observed prototype behavior from research hypotheses and planned launch work.

## 1 — Mandli: voice-first shop ledger prototype

Help a shop owner turn a spoken counter instruction into a reviewable sales or credit record.

## 2 — The problem at the counter

Sales, customer credit, stock notes, and payment confirmations can be recorded in separate places. Paper khata is familiar but depends on memory and later reconciliation. Digital payment rails are widely used, yet a payment confirmation does not itself capture the shop’s item, credit customer, or stock movement.

## 3 — Who we serve first

Owner-operated kirana/general stores and small tailoring shops that already track transactions manually. The first target is a reachable local cluster, not every Indian small business.

## 4 — The market gap is a hypothesis

MoSPI estimates 7.92 crore unincorporated non-agricultural establishments in 2025 and 2.42 crore in broad Trade activity. This is context, not Mandli’s TAM. RBI reports 18,586 crore UPI transactions in FY 2024–25. That adoption makes payment reconciliation relevant to investigate, but does not validate Mandli or imply a live integration.

## 5 — The product in one analogy

Mandli is a careful counter clerk: hear a command, draft the ledger entry, read it back, wait for owner confirmation, and then save. Example: “five bags of rice for seven thousand four hundred and fifty rupees.”

## 6 — What works in the prototype

React web + Flutter mobile + FastAPI ledger; English/Hindi/Telugu voice workflows; typed fallback; review and confirmation; integer-paise accounting; demo ledger, customer-credit, stock and receipt views; Android versioned release updater. Offline STT and real UPI feed are not available.

## 7 — What it depends on

Device/browser microphone and TTS; API and database for sync/history; optional cloud voice keys for cloud services; Android release signing key and install permission; a future authorized payment provider for real payment events. The hosted instance remains seeded demo mode and should not hold real customer data.

## 8 — Impact we will measure

Entry time against each shop’s current method; correct intent/customer/amount before save; corrections/cancellations; same-day credit recording; offline sync duplicates; weekly active use; week-four retention; support time. No measured savings or retention claims yet.

## 9 — Launch plan and gate

Interview 15 merchants in one cluster; complete authentication, data protection, backup, and language QA; pilot with 10 shops for four weeks; review 100 commands; expand only if all ledger correctness checks pass and at least six shops remain active in week four. Revenue and supplier partnerships come after repeated use is demonstrated.

## 10 — Ask

Find a small group of shopkeepers willing to test the prototype and challenge its language, amount accuracy, and daily usefulness. The ask is for pilot learning, not a claim that the market is already proven.

## Source notes

- MoSPI, [ASUSE 2025 factsheet](https://www.mospi.gov.in/uploads/release_calendar/1774601397674_Factsheet_ASUSE.pdf).
- RBI, [Trends in Digital Payments](https://www.rbi.org.in/scripts/BS_ViewBulletin.aspx?Id=23646).
- RBI, [Annual Report 2024–25](https://www.rbi.org.in/Scripts/AnnualReportPublications.aspx?Id=1439).
