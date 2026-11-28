import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const mobileRoot = path.resolve(__dirname, "..");
const repoRoot = path.resolve(mobileRoot, "..");
const frontendRoot = path.join(repoRoot, "frontend");
const stitchDesignDoc = path.join(
  repoRoot,
  "stitch_mandli_voice_first_fintech_platform",
  "mandli_system",
  "DESIGN.md"
);

// Files owned specifically by mobile-app so sync never overwrites native hooks or safe-area styling
const PRESERVE_PATHS = new Set(["main.tsx", "index.css", "mobile/nativeBridge.ts"]);

function copyRecursive(srcDir, destDir, relPrefix = "") {
  if (!fs.existsSync(srcDir)) {
    throw new Error(`Missing source directory: ${srcDir}`);
  }
  fs.mkdirSync(destDir, { recursive: true });
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const srcPath = path.join(srcDir, entry.name);
    const relPath = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
    const destPath = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      copyRecursive(srcPath, destPath, relPath);
    } else if (!PRESERVE_PATHS.has(relPath)) {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

// 1. Sync entire prototype source code from frontend/src
copyRecursive(path.join(frontendRoot, "src"), path.join(mobileRoot, "src"));

// 2. Sync Stitch Tailwind tokens & PostCSS config cleanly
fs.copyFileSync(
  path.join(frontendRoot, "tailwind.config.js"),
  path.join(mobileRoot, "tailwind.config.js")
);
fs.copyFileSync(
  path.join(frontendRoot, "postcss.config.js"),
  path.join(mobileRoot, "postcss.config.js")
);

// 3. Verify Stitch UI system design tokens are present
const stitchVerified = fs.existsSync(stitchDesignDoc);
console.log(
  `[sync-prototype] Synced frontend/src -> mobile-app/src (Stitch DESIGN.md verified: ${stitchVerified})`
);
