// Dados do dono do app (personal ou academia): nome, logo, cor, contatos e o modo. Vêm de
// GET /api/config (público) e só o admin muda, em Configurações → Seu negócio.
import { setBrandTerms } from './i18n.js'

export const ACCENT_DEFAULT = 'lime'
export const isAcademia = b => b?.mode === 'academia'
export const appNameOf = b => (b?.name || '').trim() || 'openGym'
export const iconUrl = (b, size) => (b?.logoV ? `/api/brand/icon?size=${size}&v=${b.logoV}` : `/icon-${size}.png`)
export const waLink = (phone, text) => 'https://wa.me/' + String(phone || '').replace(/\D/g, '') + (text ? '?text=' + encodeURIComponent(text) : '')
export const igLink = user => 'https://instagram.com/' + encodeURIComponent(user)
export const hasContact = b => !!(b && (b.whatsapp || b.email || b.instagram || b.site || b.address || b.hours))

/** (11) 99999-8888 a partir de 5511999998888. Fora do Brasil devolve +DDI… sem máscara. */
export function fmtPhone(p) {
  const d = String(p || '').replace(/\D/g, '')
  const m = /^55(\d{2})(\d{4,5})(\d{4})$/.exec(d)
  return m ? `(${m[1]}) ${m[2]}-${m[3]}` : d ? '+' + d : ''
}

const setAttr = (sel, attr, val) => { const el = document.querySelector(sel); if (el) el.setAttribute(attr, val) }

/** Leva a marca para a aba, o ícone, o "Adicionar à Tela de Início" e o vocabulário. */
export function applyBrand(b) {
  setBrandTerms(b)
  if (typeof document === 'undefined') return
  const name = appNameOf(b)
  document.title = name
  setAttr('meta[name="apple-mobile-web-app-title"]', 'content', name)
  setAttr('meta[name="description"]', 'content', b?.tagline || name)
  setAttr('link[rel="manifest"]', 'href', '/api/manifest.webmanifest' + (b?.logoV ? '?v=' + b.logoV : ''))
  setAttr('link[rel="apple-touch-icon"]', 'href', iconUrl(b, 180))
  setAttr('link[rel="icon"]', 'href', iconUrl(b, 180))
}

/** Recorta o logo enviado em quadrado (centro), com fundo, e gera os PNGs de 512 e 180 px. */
export async function logoToIcons(file, background = '#ffffff') {
  if (!/^image\//.test(file.type)) throw new Error('not an image')
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = url })
    const draw = size => {
      const c = document.createElement('canvas'); c.width = c.height = size
      const g = c.getContext('2d')
      g.fillStyle = background; g.fillRect(0, 0, size, size)
      // cabe inteiro com 10% de margem (o Android corta as bordas dos ícones "maskable")
      const pad = size * 0.1, box = size - 2 * pad
      const k = Math.min(box / img.width, box / img.height)
      const w = img.width * k, h = img.height * k
      g.imageSmoothingQuality = 'high'
      g.drawImage(img, (size - w) / 2, (size - h) / 2, w, h)
      return c.toDataURL('image/png')
    }
    return { icon512: draw(512), icon180: draw(180) }
  } finally { URL.revokeObjectURL(url) }
}
