/* =========================================================
   2065 — ULTIMO DEMONE
   Internazionalizzazione: italiano, inglese, francese, spagnolo, tedesco.
   ========================================================= */

import it from './locales/it.js';
import en from './locales/en.js';
import fr from './locales/fr.js';
import es from './locales/es.js';
import de from './locales/de.js';

export const LANGUAGES = [
  { code: 'it', label: 'Italiano', short: 'IT' },
  { code: 'en', label: 'English', short: 'EN' },
  { code: 'fr', label: 'Français', short: 'FR' },
  { code: 'es', label: 'Español', short: 'ES' },
  { code: 'de', label: 'Deutsch', short: 'DE' },
];

const LOCALES = { it, en, fr, es, de };
let current = 'it';

function isSupported(code) {
  return LANGUAGES.some((l) => l.code === code);
}

export function detectLang() {
  const nav = typeof navigator !== 'undefined' ? navigator : null;
  if (!nav) return 'it';
  const list = nav.languages && nav.languages.length ? nav.languages : [nav.language || ''];
  for (const raw of list) {
    const code = String(raw || '').toLowerCase().slice(0, 2);
    if (isSupported(code)) return code;
  }
  return 'it';
}

export function getLang() {
  return current;
}

export function setLang(code) {
  if (!isSupported(code)) code = 'it';
  current = code;
  if (typeof document !== 'undefined') {
    document.documentElement.lang = code;
    document.title = t('doc.title');
  }
  return current;
}

export function t(key, vars) {
  const dict = LOCALES[current] || LOCALES.it;
  let s = dict.strings[key];
  if (s === undefined) s = LOCALES.it.strings[key];
  if (s === undefined) s = key;
  if (vars) {
    s = s.replace(/\{(\w+)\}/g, (match, k) => (k in vars ? String(vars[k]) : match));
  }
  return s;
}

export function enemyName(typeOrId) {
  const id = typeof typeOrId === 'string' ? typeOrId : typeOrId && typeOrId.id;
  const loc = LOCALES[current] || LOCALES.it;
  return (loc.enemies && loc.enemies[id]) || (LOCALES.it.enemies && LOCALES.it.enemies[id]) || id || '';
}

export function levelName(level) {
  const loc = LOCALES[current] || LOCALES.it;
  const entry = loc.levels && loc.levels[level.id];
  return (entry && entry.name) || level.name;
}

export function levelTag(level) {
  const loc = LOCALES[current] || LOCALES.it;
  const entry = loc.levels && loc.levels[level.id];
  return (entry && entry.tag) || level.tag;
}

export function levelIntro(level) {
  const loc = LOCALES[current] || LOCALES.it;
  const entry = loc.levels && loc.levels[level.id];
  return (entry && entry.intro) || level.intro;
}

export function levelClear(level) {
  const loc = LOCALES[current] || LOCALES.it;
  const entry = loc.levels && loc.levels[level.id];
  return (entry && entry.clear) || level.clear;
}

/* Aggiorna tutti gli elementi statici contrassegnati con data-i18n*. */
export function applyStaticText(root) {
  if (typeof document === 'undefined') return;
  const scope = root || document;
  scope.querySelectorAll('[data-i18n]').forEach((el) => {
    el.textContent = t(el.dataset.i18n);
  });
  scope.querySelectorAll('[data-i18n-html]').forEach((el) => {
    el.innerHTML = t(el.dataset.i18nHtml);
  });
  scope.querySelectorAll('[data-i18n-aria]').forEach((el) => {
    el.setAttribute('aria-label', t(el.dataset.i18nAria));
  });
  document.title = t('doc.title');
}
