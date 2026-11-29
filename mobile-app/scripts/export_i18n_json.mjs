import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const mobileRoot = resolve(__dirname, "..");
const repoRoot = resolve(mobileRoot, "..");
const frontendI18nDir = join(repoRoot, "frontend", "src", "i18n");
const outDir = join(mobileRoot, "assets", "i18n");

function stripAndWriteMjs(srcPath, dstPath, extraTail = "") {
  const raw = readFileSync(srcPath, "utf8");
  const stripped = stripTypeScriptTypes(raw, { mode: "strip" });
  writeFileSync(dstPath, `${stripped}\n${extraTail}\n`, "utf8");
}

async function run() {
  const workDir = mkdtempSync(join(tmpdir(), "mandli-i18n-export-"));
  try {
    stripAndWriteMjs(join(frontendI18nDir, "packs_primary.ts"), join(workDir, "packs_primary.mjs"));
    stripAndWriteMjs(join(frontendI18nDir, "packs_scheduled_a.ts"), join(workDir, "packs_scheduled_a.mjs"));
    stripAndWriteMjs(join(frontendI18nDir, "packs_scheduled_b.ts"), join(workDir, "packs_scheduled_b.mjs"));
    stripAndWriteMjs(join(frontendI18nDir, "packs_scheduled_c.ts"), join(workDir, "packs_scheduled_c.mjs"));
    stripAndWriteMjs(
      join(frontendI18nDir, "domainTranslations.ts"),
      join(workDir, "domainTranslations.mjs"),
      "\nexport const EXPORTED_DOMAIN_TABLES = { intentMap: INTENT_MAP, categoryMap: CATEGORY_MAP, itemNameMap: ITEM_NAME_MAP };"
    );
    stripAndWriteMjs(
      join(frontendI18nDir, "locationLanguage.ts"),
      join(workDir, "locationLanguage.mjs"),
      "\nexport const EXPORTED_GEO_TABLES = { stateBoxes: INDIA_STATE_BOXES, statePresets: STATE_LANGUAGE_PRESETS };"
    );

    const primaryMod = await import(pathToFileURL(join(workDir, "packs_primary.mjs")).href);
    const schedAMod = await import(pathToFileURL(join(workDir, "packs_scheduled_a.mjs")).href);
    const schedBMod = await import(pathToFileURL(join(workDir, "packs_scheduled_b.mjs")).href);
    const schedCMod = await import(pathToFileURL(join(workDir, "packs_scheduled_c.mjs")).href);
    const domainMod = await import(pathToFileURL(join(workDir, "domainTranslations.mjs")).href);
    const geoMod = await import(pathToFileURL(join(workDir, "locationLanguage.mjs")).href);

    const packs = [
      ...primaryMod.PRIMARY_PACKS,
      ...schedAMod.SCHEDULED_PACKS_A,
      ...schedBMod.SCHEDULED_PACKS_B,
      ...schedCMod.SCHEDULED_PACKS_C,
    ];

    if (packs.length !== 23) {
      throw new Error(`Expected 23 language packs (English + 22 Eighth Schedule), got ${packs.length}`);
    }

    const baseKeys = Object.keys(primaryMod.EN_STRINGS);
    for (const pack of packs) {
      const missing = baseKeys.filter((k) => typeof pack.strings?.[k] !== "string" || !pack.strings[k]);
      if (missing.length > 0) {
        throw new Error(`Pack ${pack.locale} missing keys: ${missing.join(", ")}`);
      }
    }

    mkdirSync(outDir, { recursive: true });
    writeFileSync(
      join(outDir, "packs.json"),
      JSON.stringify({ version: 1, count: packs.length, packs }, null, 2),
      "utf8"
    );
    writeFileSync(
      join(outDir, "domain.json"),
      JSON.stringify(
        {
          version: 1,
          ...domainMod.EXPORTED_DOMAIN_TABLES,
          ...geoMod.EXPORTED_GEO_TABLES,
        },
        null,
        2
      ),
      "utf8"
    );

    console.log(`Exported ${packs.length} language packs (${baseKeys.length} keys each) + domain/geo tables to ${outDir}`);
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
