import type { ScheduledLanguagePack } from "./types";
import { PRIMARY_PACKS } from "./packs_primary";
import { SCHEDULED_PACKS_A } from "./packs_scheduled_a";
import { SCHEDULED_PACKS_B } from "./packs_scheduled_b";
import { SCHEDULED_PACKS_C } from "./packs_scheduled_c";

export type { UiStrings, ScheduledLanguagePack } from "./types";
export {
  translateIntentLabel,
  translateCategoryLabel,
  translateItemLabel,
} from "./domainTranslations";

export const SCHEDULED_LANGUAGES: ScheduledLanguagePack[] = [
  ...PRIMARY_PACKS,
  ...SCHEDULED_PACKS_A,
  ...SCHEDULED_PACKS_B,
  ...SCHEDULED_PACKS_C,
];

export function getLanguagePack(locale: string): ScheduledLanguagePack {
  return SCHEDULED_LANGUAGES.find((l) => l.locale === locale) || SCHEDULED_LANGUAGES[0];
}
