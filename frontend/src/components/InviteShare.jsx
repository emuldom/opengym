import { t } from '../lib/i18n.js'
import { fmtDate } from '../lib/format.js'
import { shareLinks, joinLink } from '../lib/trainer.js'
import Icon from './Icon.jsx'

// Botões de compartilhar um convite (WhatsApp, Telegram, e-mail). Links abertos fora do app
// (`target=_blank`); no celular o wa.me e o t.me abrem os aplicativos.
// `who` é o nome de quem convida; `kind` 'trainer' muda só o texto (convite de personal).
export function inviteShare({ who, invite, kind }) {
  const link = joinLink(invite.code)
  const until = fmtDate(invite.expires.slice(0, 10)).replace(/\.$/, '')
  const trainer = kind === 'trainer'
  const message = trainer
    ? t('Hi! I am {0} and I invited you to be a trainer on openGym. Join through the link: {1} (or use the code {2}). The invite is valid until {3}.', who, link, invite.code, until)
    : t('Hi! I am {0} and I invited you to train with me on openGym. Join through the link: {1} (or use the code {2}). The invite is valid until {3}.', who, link, invite.code, until)
  const subject = trainer ? t('Invitation to be a trainer with {0}', who) : t('Invitation to train with {0}', who)
  return { message, subject, link, urls: shareLinks({ message, link, subject }) }
}

const OPTS = [
  ['whatsapp', 'Invite via WhatsApp', 'chatBubble', '#25a244'],
  ['telegram', 'Invite via Telegram', 'paperPlane', '#2a9fd8'],
  ['email', 'Invite by e-mail', 'mail', 'var(--acc)'],
]

export default function InviteShare({ who, invite, kind }) {
  const { urls } = inviteShare({ who, invite, kind })
  return <div className="invite-share">
    {OPTS.map(([k, label, icon, color]) => <a key={k} className="btn invite-share-btn"
      href={urls[k]} target="_blank" rel="noopener noreferrer" data-share={k}>
      <Icon name={icon} style={{ color }} /><span>{t(label)}</span></a>)}
  </div>
}
