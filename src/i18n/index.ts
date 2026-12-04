import { en } from './en';
import { id } from './id';
import { vi } from './vi';
import { zh } from './zh';
import type { LocaleCode, LocaleDict } from './types';

export type {
  LocaleCode,
  LocaleDict,
  RuleId,
  RuleEntry,
  CustomerId,
  CustomerEntry,
  BranchId,
  BranchEntry,
  BranchChoiceOption,
  BossAuditPrompt,
  BossFinalChoice,
  EndingId,
  EndingEntry,
  V2EndingId,
  V2EndingEntry,
} from './types';

export const STORAGE_KEY = 'pm_lang_v4';

export const LOCALE_LABELS: Record<LocaleCode, string> = {
  zh: '简体中文',
  en: 'English',
  id: 'Bahasa Indonesia',
  vi: 'Tiếng Việt',
};

export const SUPPORTED_LOCALES: readonly LocaleCode[] = ['zh', 'en', 'id', 'vi'] as const;

const DICTS: Record<LocaleCode, LocaleDict> = {
  en,
  id,
  vi,
  zh,
};

type LocaleListener = (locale: LocaleCode, dict: LocaleDict) => void;

const listeners = new Set<LocaleListener>();

function isLocaleCode(value: unknown): value is LocaleCode {
  return value === 'en' || value === 'id' || value === 'vi' || value === 'zh';
}

function readStoredLocale(): LocaleCode {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (isLocaleCode(saved)) {
        return saved;
      }
    }
  } catch {
    // Ignore storage access errors in restricted iframes.
  }
  return 'zh';
}

function writeStoredLocale(code: LocaleCode): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(STORAGE_KEY, code);
    }
  } catch {
    // Ignore storage access errors in restricted iframes.
  }
}

let currentLocale: LocaleCode = readStoredLocale();

function syncDocumentTitle(code: LocaleCode): void {
  try {
    if (typeof document !== 'undefined') {
      document.title = DICTS[code].titleScreen.title;
    }
  } catch {
    // Ignore
  }
}
syncDocumentTitle(currentLocale);

export function getLocale(): LocaleCode {
  return currentLocale;
}

export function getDict(code?: LocaleCode): LocaleDict {
  const target = code && isLocaleCode(code) ? code : currentLocale;
  return DICTS[target];
}

export function setLocale(code: LocaleCode): LocaleDict {
  if (!isLocaleCode(code)) {
    return DICTS[currentLocale];
  }
  const changed = currentLocale !== code;
  currentLocale = code;
  writeStoredLocale(code);
  syncDocumentTitle(code);
  const dict = DICTS[code];
  if (changed) {
    for (const listener of listeners) {
      listener(code, dict);
    }
  }
  return dict;
}

export function onLocaleChange(listener: LocaleListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
