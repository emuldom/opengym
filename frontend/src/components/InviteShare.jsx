import { t } from '../lib/i18n.js'
import { fmtDate } from '../lib/format.js'
import { shareLinks, joinLink } from '../lib/trainer.js'
import { useStore } from '../store/useStore.js'
import { appNameOf, isAcademia } from '../lib/brand.js'
import Icon from './Icon.jsx'

// Botões de compartilhar um convite (WhatsApp, Telegram, e-mail). Links abertos fora do app
// (`target=_blank`); no celular o wa.me e o t.me abrem os aplicativos.
// `who` é o nome de quem convida; `kind` 'trainer' muda só o texto (convite de personal).
export function inviteShare({ who, invite, kind, brand }) {
  const link = joinLink(invite.code)
  const until = fmtDate(invite.expires.slice(0, 10)).replace(/\.$/, '')
  const trainer = kind === 'trainer'
  const app = appNameOf(brand)
  // Academia: quem convida fala em nome da academia. Personal: em nome próprio, no app dele.
  const message = isAcademia(brand)
    ? trainer
      ? t('Hi! This is {0}, from {1}. I invited you to be a teacher on the gym’s app. Join through the link: {2} (or use the code {3}). The invite is valid until {4}.', who, app, link, invite.code, until)
      : t('Hi! This is {0}, from {1}. I invited you to train with us on the gym’s app. Join through the link: {2} (or use the code {3}). The invite is valid until {4}.', who, app, link, invite.code, until)
    : trainer
      ? t('Hi! I am {0} and I invited you to be a trainer on {1}. Join through the link: {2} (or use the code {3}). The invite is valid until {4}.', who, app, link, invite.code, until)
      : t('Hi! I am {0} and I invited you to train with me on {1}. Join through the link: {2} (or use the code {3}). The invite is valid until {4}.', who, app, link, invite.code, until)
  const subject = isAcademia(brand)
    ? trainer ? t('Invitation to be a teacher at {0}', app) : t('Invitation to train at {0}', app)
    : trainer ? t('Invitation to be a trainer with {0}', who) : t('Invitation to train with {0}', who)
  return { message, subject, link, urls: shareLinks({ message, link, subject }) }
}

const OPTS = [
  ['whatsapp', 'Invite via WhatsApp', 'chatBubble', '#25a244'],
  ['telegram', 'Invite via Telegram', 'paperPlane', '#2a9fd8'],
  ['email', 'Invite by e-mail', 'mail', 'var(--acc)'],
]

export default function InviteShare({ who, invite, kind }) {
  const brand = useStore(s => s.config?.brand)
  const { urls } = inviteShare({ who, invite, kind, brand })
  return <div className="invite-share">
    {OPTS.map(([k, label, icon, color]) => <a key={k} className="btn invite-share-btn"
      href={urls[k]} target="_blank" rel="noopener noreferrer" data-share={k}>
      <Icon name={icon} style={{ color }} /><span>{t(label)}</span></a>)}
  </div>
}
