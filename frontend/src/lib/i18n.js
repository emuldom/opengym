// Tiny dependency-free i18n. English source strings are the keys; locale files in
// src/locales/ map them to translations and are lazy-loaded (Vite code-splits each
// import.meta.glob entry), so the initial bundle stays English-only.
// Exercise instructions come from separately generated packs in src/instr/ (one per
// language, from the upstream dataset) — also lazy-loaded on language switch.
import { useSyncExternalStore } from 'react'

// UI languages. de has no instruction pack upstream — instructions fall back to English.
// pt is Brazilian Portuguese, with its own exercise-name pack (src/names/pt.js).
export const LANGS = {
  en: 'English', de: 'Deutsch', es: 'Español', fr: 'Français', it: 'Italiano',
  pt: 'Português (Brasil)', pl: 'Polski', tr: 'Türkçe', ru: 'Русский', zh: '中文',
  ko: '한국어', hi: 'हिन्दी'
}
export const INSTR_LANGS = ['en', 'pt', 'es', 'fr', 'it', 'tr', 'ru', 'zh', 'hi', 'pl', 'ko']
const DATE_LOCALES = {
  en: 'en-GB', de: 'de-DE', es: 'es-ES', fr: 'fr-FR', it: 'it-IT', pt: 'pt-BR',
  pl: 'pl-PL', tr: 'tr-TR', ru: 'ru-RU', zh: 'zh-CN', ko: 'ko-KR', hi: 'hi-IN'
}

const localePacks = import.meta.glob('../locales/*.js')
const instrPacks = import.meta.glob('../instr/*.js')
const namePacks = import.meta.glob('../names/*.js')
// Vocabulário do modo academia ("professor" no lugar de "personal"), por idioma.
const academiaPacks = import.meta.glob('../locales-academia/*.js')

// Exercise names live on the shared exercise objects; exercises.js registers a hook
// that swaps them in place ({ exId: name } or null for English) on language change.
let applyNames = () => {}
export const onNames = f => { applyNames = f }

// Language of a profile that never chose one: the browser's first supported language, and
// Brazilian Portuguese when none matches (the product is sold in Brazil). pt-PT is Portuguese too.
export function detectLang(prefs) {
  const list = prefs || (typeof navigator !== 'undefined' ? (navigator.languages?.length ? navigator.languages : [navigator.language]) : [])
  for (const l of list) {
    const base = String(l || '').toLowerCase().split('-')[0]
    if (LANGS[base]) return base
  }
  return 'pt'
}

let lang = 'en'
let dict = {}
let instr = null            // { exId: [steps] } for the current language, null = English
let version = 0
// Marca do dono do app (dados do negócio): o nome substitui "openGym" nas frases e o modo
// academia troca o vocabulário. Vem de GET /api/config, por setBrandTerms().
let appName = ''
let mode = 'personal'
let overlay = {}
const subs = new Set()
const notify = () => { version++; subs.forEach(f => f()) }

export const getLang = () => lang
export const dateLocale = () => DATE_LOCALES[lang] || 'en-GB'

// Translate a source string; {0},{1}… are replaced with args (also on the English fallback).
export function t(s, ...args) {
  let v = overlay[s] || dict[s] || s
  if (appName) v = v.replaceAll('openGym', () => appName)
  for (let i = 0; i < args.length; i++) v = v.replaceAll('{' + i + '}', args[i])
  return v
}
// One / many forms of the same sentence ({0} is the count); a pack may translate each.
export const plural = (n, one, many) => t(n === 1 ? one : many, n)
// Instructions for an exercise in the current language (English steps as fallback).
export const instrFor = ex => (instr && instr[ex.id]) || ex.st || []

export async function setLang(l) {
  if (!LANGS[l]) l = 'en'
  if (l === lang && version > 0) return
  lang = l
  try {
    dict = l === 'en' ? {} : (await localePacks['../locales/' + l + '.js']()).default
    instr = l === 'en' || !INSTR_LANGS.includes(l) ? null : (await instrPacks['../instr/' + l + '.js']()).default
    const np = namePacks['../names/' + l + '.js']
    applyNames(np ? (await np()).default : null)
  } catch (e) { dict = {}; instr = null; applyNames(null) }
  await loadOverlay()
  notify()
}

async function loadOverlay() {
  const pack = mode === 'academia' && academiaPacks['../locales-academia/' + lang + '.js']
  try { overlay = pack ? (await pack()).default : {} } catch (e) { overlay = {} }
}

/** Nome do app e modo (personal | academia) do dono. Re-renderiza quem usa useLang(). */
export async function setBrandTerms(brand) {
  const name = (brand?.name || '').trim(), m = brand?.mode === 'academia' ? 'academia' : 'personal'
  if (name === appName && m === mode) return
  appName = name; mode = m
  await loadOverlay()
  notify()
}
export const getAppName = () => appName || 'openGym'
export const getMode = () => mode

// Re-renders the subscribing component (and its children) whenever the language changes.
export function useLang() {
  return useSyncExternalStore(fn => { subs.add(fn); return () => subs.delete(fn) }, () => version)
}
