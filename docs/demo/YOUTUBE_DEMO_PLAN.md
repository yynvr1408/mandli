# YouTube demo production plan

**Target:** 3:00 maximum. The exported draft is a local browser capture with a generated voiceover; review the video and replace the synthetic voice before uploading it publicly or as unlisted. Use the seeded demo shop only. The demo should show the product, its confirmation boundary, and its limitations clearly.

**Captured draft:** [MP4 demo](../../output/demo/mandli-youtube-demo.mp4), [timecoded captions](../../output/demo/mandli-youtube-demo.srt), and [voiceover WAV](../../output/demo/mandli-youtube-demo-voiceover.wav). The MP4 is 2:59 at 1080p; it was not uploaded to YouTube.

## Suggested YouTube upload copy

**Title:** Mandli Voice Counter | 3-Minute Shop Ledger Prototype Demo

**Description:** Mandli is an early voice-first shop-ledger prototype. This demo shows a typed sale command, the review-before-save step, a saved ledger row, and a simulated UPI alert. The amount is shown as 7,450 rupees and read in full in the narration. The web recording uses seeded sample data; no live bank/payment feed or real shop data is connected. Narration in this draft is computer-generated.

Use **Unlisted** when sharing with reviewers by link, or **Public** when ready for general discovery. Review the footage, replace the draft voice with a natural recording, and confirm the visibility before uploading.

## Setup before recording

1. Start the local demo with `docker compose up --build` and open `http://localhost:3000`.
2. Use the seeded shop; do not enter personal/customer data. Reset the demo before each clean take if needed.
3. Select English for the screen and speech. Test the same microphone/browser beforehand; if recognition is unavailable, use the visible text-entry fallback and describe it accurately.
4. Navigate to **Voice Counter** (`/simple`). Hide notifications and personal tabs. Use a large browser window and 100–125% zoom.
5. Use this test command: **“Sold five bags of rice for seven thousand four hundred and fifty rupees in cash.”** If this exact phrase does not produce a correct review card before filming, use the text field to test parser output and revise the spoken demo command; never confirm a wrong amount.
6. Keep narration separate from the demo microphone audio. Record the product audio only when the readback is clear; lower or remove room noise in edit.
7. Make the first frame a title card: “Mandli — a voice-first shop ledger prototype.” Add a persistent small caption “Demo data; no live UPI connection.”

## Three-minute screen timeline

| Time | Screen action | Narration focus |
| --- | --- | --- |
| 0:00–0:14 | Show the Mandli home screen. | Explain the split between a paper khata and a payment ping in another app. |
| 0:14–0:31 | Open Voice Counter and show its steps. | Explain the careful-counter-clerk analogy and owner confirmation. |
| 0:31–0:55 | Type “Sold 5 bags of rice for 7450 rupees.” Submit the command. | State that this recording uses typed fallback for repeatability; recognition depends on device/browser. |
| 0:55–1:18 | Keep the review card on screen; show ₹7,450 and the sale details. | Say “seven thousand four hundred and fifty rupees” in full; ask viewers to check before save. |
| 1:18–1:32 | Point out Save and Cancel. | Confirm that the owner decides whether to save. |
| 1:32–1:50 | Save once and show the receipt. | Explain that the demo record is sample data and the ledger stores paise-based amounts. |
| 1:50–2:10 | Open Ledger and locate the saved ₹7,450 row. | Describe the product hypothesis without claiming measured time savings. |
| 2:10–2:31 | Open Payments/UPI Alerts and show the “SIMULATED” label. | State that no bank or payment-provider feed is connected. |
| 2:31–2:48 | Return to Voice Counter and show the language options. | Explain that Android has a versioned release path; this web video does not install an update. |
| 2:48–3:00 | Leave the prototype screen visible through the close. | Invite a small shop pilot and state that impact remains unmeasured. |

## Recording and edit rules

- Export 1920×1080, 30 fps, H.264 video and AAC audio if the recorder supports it. Keep total duration under three minutes.
- Narration target: 330–370 words per minute is too fast for this topic; use about 110–125 words per minute with pauses for the readback. Let the app readback finish before continuing.
- Keep captions synchronized to each visible action. Show amounts with Indian grouping and spell the spoken amount in the caption when it is read.
- Do not show seeded sales as traction, UPI sample entries as provider notifications, simulated wholesalers as partners, or future roadmap features as current functionality.
- If the local environment cannot capture/export a real application recording, deliver this script and timeline as the production package and state that no video was recorded. Do not label a generated slide animation as a working product demo.
- The repository's generated voiceover is a draft using the installed Windows system voice. Record a human or approved natural voice for the public/unlisted upload after reviewing the wording and pronunciation.
