/* Dados do dono do app (white-label). Cada instalação vendida tem UM dono: um personal ou uma
   academia. Tudo o que o aluno vê como "a marca" sai daqui: nome do app, logo, cor, contatos e o
   vocabulário (personal x professor). Regras puras — sem HTTP, sem disco — para os testes.

   db.brand = {
     mode      'personal' | 'academia'   (a flag: muda textos e o que o formulário pede)
     name      nome do app/negócio ("Studio Ana Lima", "Academia Força Total") — vazio = openGym
     owner     nome do personal ou do responsável pela academia
     tagline   frase curta da tela de entrada
     cref      registro profissional (CREF) — personal, ou o responsável técnico da academia
     whatsapp  só dígitos, com DDI (5591999999999)
     email, instagram (sem @), site (https://…)
     address, city, hours   — endereço, cidade e horário (academia)
     welcome   recado de boas-vindas para o aluno
     accent    cor padrão do app (uma das cores do sistema de design)
     allowGuest  deixa usar o app sem conta (só neste aparelho). Padrão: não.
     logoV     versão do logo (timestamp) — 0/ausente = sem logo
   }
   O logo NÃO fica no db.json: são dois PNGs (512 e 180 px) gravados ao lado, em DATA. */

export const MODES = ['personal', 'academia'];
export const ACCENTS = ['lime', 'sky', 'orange', 'violet', 'pink', 'red', 'teal', 'gold'];
export const DEFAULT_NAME = 'openGym';
export const LOGO_MAX = 400 * 1024;          // por PNG, depois de decodificado

const str = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
const multi = (v, max) => String(v ?? '').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').trim().slice(0, max);

export function defaultBrand(env = process.env) {
  return {
    mode: env.APP_MODE === 'academia' ? 'academia' : 'personal',
    name: str(env.BRAND_NAME, 40), owner: '', tagline: '', cref: '', whatsapp: '', email: '',
    instagram: '', site: '', address: '', city: '', hours: '', welcome: '',
    accent: 'lime', allowGuest: false, logoV: 0
  };
}

/** Lê o que está gravado (ou nada) completando com os padrões. Nunca lança. */
export function loadBrand(saved, env = process.env) {
  const def = defaultBrand(env);
  if (!saved || typeof saved !== 'object') return def;
  const out = { ...def };
  for (const k of Object.keys(def)) if (saved[k] !== undefined) out[k] = saved[k];
  if (!MODES.includes(out.mode)) out.mode = def.mode;
  if (!ACCENTS.includes(out.accent)) out.accent = 'lime';
  out.allowGuest = out.allowGuest === true;
  out.logoV = +out.logoV || 0;
  return out;
}

/** Valida o formulário do admin. Retorna { brand } (sem mexer no logo) ou { error }. */
export function cleanBrand(body, prev) {
  const b = body && typeof body === 'object' ? body : {};
  const mode = MODES.includes(b.mode) ? b.mode : null;
  if (!mode) return { error: 'choose personal or gym' };
  const out = {
    mode,
    name: str(b.name, 40), owner: str(b.owner, 60), tagline: str(b.tagline, 80), cref: str(b.cref, 30),
    whatsapp: String(b.whatsapp ?? '').replace(/\D/g, '').slice(0, 15),
    email: str(b.email, 120).toLowerCase(),
    instagram: str(b.instagram, 40).replace(/^@+/, '').replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/\/.*$/, ''),
    site: str(b.site, 200),
    address: str(b.address, 120), city: str(b.city, 60), hours: multi(b.hours, 160),
    welcome: multi(b.welcome, 400),
    accent: ACCENTS.includes(b.accent) ? b.accent : 'lime',
    allowGuest: b.allowGuest === true,
    logoV: +prev?.logoV || 0
  };
  if (!out.name) return { error: 'the app name is required' };
  if (out.whatsapp && (out.whatsapp.length < 10 || out.whatsapp.length > 15)) return { error: 'WhatsApp: type the number with area code' };
  if (out.whatsapp && out.whatsapp.length <= 11) out.whatsapp = '55' + out.whatsapp;   // DDD + número → Brasil
  if (out.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(out.email)) return { error: 'invalid e-mail' };
  if (out.instagram && !/^[\w.]{1,30}$/.test(out.instagram)) return { error: 'invalid Instagram user' };
  if (out.site) {
    if (!/^https?:\/\//i.test(out.site)) out.site = 'https://' + out.site;
    try { const u = new URL(out.site); if (!/^https?:$/.test(u.protocol) || !u.hostname.includes('.')) throw 0; out.site = u.href; }
    catch { return { error: 'invalid website' }; }
  }
  return { brand: out };
}

/** PNG em data URL → Buffer, ou null se não for um PNG aceitável. */
export function pngFromDataUrl(s) {
  const m = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(String(s || ''));
  if (!m) return null;
  const buf = Buffer.from(m[1], 'base64');
  if (buf.length < 67 || buf.length > LOGO_MAX) return null;
  if (buf.readUInt32BE(0) !== 0x89504e47 || buf.readUInt32BE(4) !== 0x0d0a1a0a) return null;
  return buf;
}

export const appName = brand => brand?.name || DEFAULT_NAME;

/** Nome curto para a tela inicial do celular (iOS corta por volta de 12 letras). */
export function shortName(brand) {
  const n = appName(brand);
  if (n.length <= 12) return n;
  const w = n.split(/\s+/).filter(x => !/^(academia|studio|estúdio|personal|de|da|do)$/i.test(x));
  const s = w.join(' ');
  return (s.length <= 12 ? s : (w[0] || n)).slice(0, 12);
}

export const iconUrl = (brand, size) => (brand?.logoV ? `/api/brand/icon?size=${size}&v=${brand.logoV}` : `/icon-${size}.png`);

export function manifest(brand) {
  return {
    name: appName(brand), short_name: shortName(brand),
    description: brand?.tagline || (brand?.mode === 'academia' ? 'Treinos da academia' : 'Treinos com seu personal'),
    lang: 'pt-BR', start_url: '/', scope: '/', display: 'standalone', orientation: 'portrait',
    background_color: '#0c0e12', theme_color: '#0c0e12',
    icons: [
      { src: iconUrl(brand, 180), sizes: '180x180', type: 'image/png', purpose: 'any' },
      { src: iconUrl(brand, 512), sizes: '512x512', type: 'image/png', purpose: 'any maskable' }
    ]
  };
}
