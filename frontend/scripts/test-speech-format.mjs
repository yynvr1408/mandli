import assert from "node:assert/strict";
import { createServer } from "vite";

const server = await createServer({
  appType: "custom",
  logLevel: "silent",
  server: { middlewareMode: true },
});

try {
  const { formatTextForSpeech } = await server.ssrLoadModule("/src/voice/speechFormatter.ts");
  assert.equal(
    formatTextForSpeech("₹7,450", "en-IN"),
    "seven thousand four hundred and fifty rupees",
  );
  assert.equal(
    formatTextForSpeech("Total sales ₹1,25,000 today", "en-IN"),
    "Total sales one lakh twenty five thousand rupees today",
  );
  assert.equal(formatTextForSpeech("0.5 kg", "en-IN"), "half kilogram");
  assert.equal(
    formatTextForSpeech("Call 9912345678", "en-IN"),
    "Call nine nine one two three four five six seven eight",
  );
  assert.equal(formatTextForSpeech("₹9,200", "hi-IN"), "नौ हज़ार दो सौ रुपये");
  assert.equal(
    formatTextForSpeech("₹9,200", "te-IN"),
    "తొమ్మిది వేల రెండు వందల రూపాయలు",
  );
  process.stdout.write("Speech formatter checks passed (EN/HI/TE, currency, quantity, phone).\n");
} finally {
  await server.close();
}
