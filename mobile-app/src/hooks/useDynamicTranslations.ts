import { useEffect, useState } from "react";
import { mandliApi } from "../api/client";
import { hasStaticItemTranslation } from "../i18n/domainTranslations";

const clientDynamicCache = new Map<string, Record<string, string>>();

/**
 * Optional Gemini-first dynamic translation hook for user-created item names,
 * custom notes, or dynamic query answers not in the local static dictionary.
 * Skips items already covered by local static packs and ignores identity fallbacks.
 */
export function useDynamicTranslations(
  texts: string[],
  targetLocale: string
): Record<string, string> {
  const [map, setMap] = useState<Record<string, string>>(
    () => clientDynamicCache.get(targetLocale) || {}
  );

  useEffect(() => {
    if (!targetLocale || targetLocale.startsWith("en")) {
      setMap({});
      return;
    }

    const existing = clientDynamicCache.get(targetLocale) || {};
    setMap(existing);

    const unique = Array.from(
      new Set(texts.map((t) => (t || "").trim()).filter(Boolean))
    );
    const missing = unique.filter(
      (t) => !(t in existing) && !hasStaticItemTranslation(t, targetLocale)
    );
    if (missing.length === 0) return;

    let cancelled = false;
    mandliApi
      .translateTexts(missing.slice(0, 40), targetLocale)
      .then((res) => {
        if (cancelled) return;
        const onlyTranslated: Record<string, string> = {};
        for (const [orig, trans] of Object.entries(res.translations || {})) {
          if (trans && trans.trim() && trans.trim() !== orig.trim()) {
            onlyTranslated[orig] = trans.trim();
          }
        }
        if (Object.keys(onlyTranslated).length === 0) return;
        const merged = { ...(clientDynamicCache.get(targetLocale) || {}), ...onlyTranslated };
        clientDynamicCache.set(targetLocale, merged);
        setMap({ ...merged });
      })
      .catch(() => {
        // Offline or unconfigured AI key: static local packs continue seamlessly
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetLocale, texts.join("|")]);

  return map;
}
