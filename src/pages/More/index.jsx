// src/pages/More/index.jsx — pestaña "Más" del TabBar (antes "Menú", R11).
// Poda P1 (30-oct-2026): 4 grupos con nombre (moreSections() en navConfig.js,
// tope MORE_MAX_ROWS): Mi dinero · Panorama · Herramientas · Cuenta. Desde el
// 18-dic-2026 (F-12) la cabecera "Panorama" abre el índice y Señales,
// Patrimonio, Cierre del mes y Reportes son filas directas. Arriba, la
// cabecera de cuenta (email y plan; el estado del respaldo vive en Ajustes ›
// Datos y en "Para hacer" del Inicio cuando está vencido). Al final, tema,
// cerrar sesión, legales y versión.
import { Suspense, lazy, useEffect, useState } from 'react'
import { useApp } from '../../context/AppContext.jsx'
import { Lock, Sun, Moon, LogOut, ChevronRight, Calculator, MessageSquare, CreditCard, ExternalLink, Smartphone, Wrench, Sparkles, CircleHelp, BookOpen, MessageCircleQuestionMark } from 'lucide-react'
import { requestAsk } from '../Dashboard/ask/askRequest.js'
import { requestTourReplay } from '../../components/help/helpCore.js'
import { useT } from '../../i18n/useT.js'
import { PageHeader } from '../../components/ui/index.jsx'
import { moreSections, showProChip } from '../../components/layout/navConfig.js'
import { requestSettingsSub } from '../Settings/settingsIndex.js'
import { ROW_ICONS } from '../../components/icons/Icons.jsx'
import CountryBadge from '../../components/CountryBadge.jsx'
import Sheet from '../../components/ui/Sheet.jsx'
import { getSession, signOutAuth } from '../../core/auth.js'
import { getLicensePlan, getLicenseInfo } from '../../utils/licenseValidator.js'
import { isPaidPlan } from '../../utils/plans.js'
import FeedbackSheet from '../../components/FeedbackSheet.jsx'
import { STRIPE_PORTAL_URL } from '../legal/legalMeta.js'
import { canShowWebCheckout, canShowProMarketing } from '../../native/storePolicy.js'
import { useTrialUiT } from '../../components/proTrial/uiDict.js'
import { proFeatureSummary } from '../../utils/proFeatures.js'
import s from './more.module.css'
import { logRejection } from '../../utils/errorLog.js'
import { useResolvedTheme } from '../../hooks/useResolvedTheme.js'

const SHOW_FIRMA = true
// Invita a alguien (24-nov-2026): compartir sin recompensas.
import InviteButton from '../../extras/InviteButton.jsx'
import { InvestShortcut, InvestInvite } from '../../components/invest/InvestShortcut.jsx'
import { moduleOn } from '../../utils/modules.js'
import { isNativeApp } from '../../native/platform.js'
import { APP_STORE_URL, PLAY_STORE_URL } from '../../utils/storeLinks.js'
import { isGuestActive, leaveGuestForSignup } from '../../core/guestMode.js'
// «Tu año en moyiq» (2.5): del 1-dic al 31-ene; fuera de esa ventana no pinta nada.
const YearStoryEntry = lazy(() => import('../../components/recap/YearStoryEntry.jsx'))

function AccountHeader({ setPage }) {
  const { t: tt } = useTrialUiT()
  const { settings } = useApp()
  const { t } = useT()
  const isDemo = !!settings.isDemo
  const [email, setEmail] = useState(null)
  useEffect(() => {
    if (isDemo) return
    let alive = true
    getSession().then(sess => { if (alive) setEmail(sess?.user?.email || null) }).catch(logRejection('More:31'))
    return () => { alive = false }
  }, [isDemo])

  const isPro = isPaidPlan(getLicensePlan())
  // Prueba de 30 días sin tarjeta: Pro, pero sin suscripción que gestionar.
  const noCardTrial = isPro && !!getLicenseInfo()?.noCard
  const name = isDemo ? t('menu.account.demo') : (email || t('menu.account.local'))
  const initial = (isDemo ? 'D' : (email || 'M')).trim().charAt(0).toUpperCase()

  return (
    <section className={s.account} aria-label={t('menu.account.aria')}>
      <div className={s.accountTop}>
        <span className={s.avatar} aria-hidden="true">{initial}</span>
        <div className={s.accountBody}>
          <div className={s.accountName}>{name}</div>
          <div className={s.accountMeta}>
            {!isDemo && <span className={isPro ? s.planPro : s.plan}>{noCardTrial ? tt('menu.plan.trial') : t(isPro ? 'menu.plan.pro' : 'menu.plan.starter')}</span>}
            {!isDemo && isPro && !noCardTrial && STRIPE_PORTAL_URL && canShowWebCheckout() && (
              <a href={STRIPE_PORTAL_URL} target="_blank" rel="noopener noreferrer" className={s.manage}>
                <CreditCard size={14} strokeWidth={1.7} aria-hidden="true" />{t('menu.manageSub')}
                <ExternalLink size={12} strokeWidth={1.8} aria-hidden="true" />
                <span className="sr-only">{t('menu.manageSubHint')}</span>
              </a>
            )}
          </div>
        </div>
      </div>
      {/* App de tienda: sin "Pasar a Pro" (NAT-1, canShowProMarketing). */}
      {!isDemo && (!isPro || noCardTrial) && canShowProMarketing() && (
        <button type="button" className={s.upgrade} onClick={() => { requestSettingsSub('plan'); setPage('settings') }}>
          <span>
            <span className={s.upgradeTitle}>{t('menu.upgrade.title')}</span>
            <span className={s.upgradeSub}>{proFeatureSummary(t)}</span>
          </span>
          <ChevronRight size={18} strokeWidth={1.8} aria-hidden="true" />
        </button>
      )}
    </section>
  )
}

function RowIcon({ it }) {
  if (it.tool) return <Calculator size={18} strokeWidth={1.7} />
  if (it.id === 'countryTools' || it.id === 'moreTools') return <Wrench size={18} strokeWidth={1.7} />
  if (it.id === 'modules') return <Sparkles size={18} strokeWidth={1.7} />
  if (it.id === 'ask') return <MessageCircleQuestionMark size={18} strokeWidth={1.7} />
  if (SHOW_FIRMA && it.cc) return <CountryBadge code={it.cc} />
  const Ic = ROW_ICONS[it.id]
  return Ic ? <Ic size={18} /> : (it.ic || null)
}

export default function More({ setPage }) {
  const { settings, updateSettings } = useApp()
  const { t } = useT()
  // Con "Sistema" el atajo muestra el opuesto de lo que se ve y fija ese tema.
  const isDark = useResolvedTheme(settings.theme) === 'dark'
  const [feedbackOpen, setFeedbackOpen] = useState(false)
  const [countrySheet, setCountrySheet] = useState(null)
  const plan = getLicensePlan()
  const investOn = moduleOn(settings, 'investments')

  function toggleTheme() {
    updateSettings({ ...settings, theme: isDark ? 'light' : 'dark' })
  }

  function open(it) {
    if (it.sheet) return setCountrySheet(it)
    if (it.action === 'features') { requestSettingsSub('features'); return setPage('settings') }
    // Pregúntale a moyiq: la hoja vive en el Inicio (17-dic-2026).
    if (it.action === 'ask') { requestAsk(); return setPage('dashboard') }
    setPage(it.id)
  }

  return (
    <div>
      <PageHeader title={t('nav.menuLabel')} />

      <AccountHeader setPage={setPage} />

      {/* Inversiones primero, con su cifra (15-dic-2026). Encendida sale de
          Herramientas para no repetirse; apagada, una invitación que se cierra. */}
      <InvestShortcut setPage={setPage} variant="more" />
      <InvestInvite onEnable={() => { requestSettingsSub('features'); setPage('settings') }} />
      <Suspense fallback={null}><YearStoryEntry /></Suspense>

      {moreSections(settings.country, settings)
        .map(g => (investOn ? { ...g, items: g.items.filter(it => it.id !== 'investments') } : g))
        .filter(g => g.items.length > 0)
        .map(g => (
        <div key={g.sec} className={s.group}>
          {/* F-12: la cabecera "Panorama" abre el índice; sus análisis van debajo como filas. */}
          {g.page
            ? <h2 className={s.groupTitle}>
                <button type="button" className={s.groupLink} onClick={() => setPage(g.page)}>
                  {t(g.sec)}<ChevronRight size={14} strokeWidth={2} aria-hidden="true" />
                </button>
              </h2>
            : <h2 className={s.groupTitle}>{t(g.sec)}</h2>}
          <div className={s.list}>
            {g.items.map(it => (
              <button key={it.id} type="button" className={s.row} onClick={() => open(it)}
                aria-haspopup={it.sheet ? 'dialog' : undefined}>
                <span className={s.rowIc} aria-hidden="true"><RowIcon it={it} /></span>
                <span className={s.rowLabel}>{t(it.lb)}</span>
                {showProChip(it, plan) && <span className={s.pro}>PRO</span>}
                <ChevronRight size={16} strokeWidth={1.8} aria-hidden="true" className={s.chev} />
              </button>
            ))}
          </div>
        </div>
      ))}

      {!settings.isDemo && <FeedbackSheet open={feedbackOpen} onClose={() => setFeedbackOpen(false)} />}

      {/* Herramientas de mi país: una hoja con todas (CL, MX, ES, PT…). Si
          es la de "Más herramientas" (Modo asesor, Propiedades o "Activar más
          funciones" plegados por el tope de filas, I-5), lleva su título. */}
      <Sheet open={!!countrySheet} onClose={() => setCountrySheet(null)} ariaLabel={t(countrySheet?.lb || 'more.countryTools')} maxWidth={420}>
        <h2 style={{ margin: '0 0 12px', fontSize: 'var(--t-headline)', fontWeight: 700, color: 'var(--tx)' }}>{t(countrySheet?.lb || 'more.countryTools')}</h2>
        <div className={s.list}>
          {(countrySheet?.items || []).map(it => (
            <button key={it.id} type="button" className={s.row} onClick={() => { setCountrySheet(null); open(it) }}>
              <span className={s.rowIc} aria-hidden="true"><RowIcon it={it} /></span>
              <span className={s.rowLabel}>{t(it.lb)}</span>
              {showProChip(it, plan) && <span className={s.pro}>PRO</span>}
              <ChevronRight size={16} strokeWidth={1.8} aria-hidden="true" className={s.chev} />
            </button>
          ))}
        </div>
      </Sheet>

      {/* C-32 (17-dic-2026): en la web, la app de las tiendas a un toque. En la
          app de tienda no tiene sentido. «Instalar como app» queda en Avanzado. */}
      {!isNativeApp() && (
        <div className={s.group}>
          <h2 className={s.groupTitle}>{t('more.getApp.title')}</h2>
          <div className={s.list}>
            {[['ios', APP_STORE_URL], ['android', PLAY_STORE_URL]].map(([k, href]) => (
              <a key={k} href={href} target="_blank" rel="noopener noreferrer" className={s.row}>
                <span className={s.rowIc} aria-hidden="true"><Smartphone size={18} strokeWidth={1.7} /></span>
                <span className={s.rowLabel}>{t(`more.getApp.${k}`)}</span>
                <ExternalLink size={16} strokeWidth={1.8} aria-hidden="true" className={s.chev} />
              </a>
            ))}
          </div>
        </div>
      )}

      <div className={s.actions}>
        {!settings.isDemo && (
          <button type="button" onClick={() => setFeedbackOpen(true)} className={s.action} aria-haspopup="dialog">
            <MessageSquare size={16} strokeWidth={1.7} aria-hidden="true" />{t('more.help')}
          </button>
        )}
        {!settings.isDemo && <Suspense fallback={null}><InviteButton className={s.action} /></Suspense>}
        {/* Centro de ayuda (26-nov-2026): todas las guías, con buscador, y las novedades.
            C-17/P-19 (17-dic-2026): es la única entrada a la ayuda en Más. La fila de
            comentarios se llama «Enviar comentarios» y el pie ya no repite «Ayuda»
            (el centro enlaza a la web y al correo de soporte). */}
        <button type="button" onClick={() => setPage('help')} className={s.action}>
          <BookOpen size={16} strokeWidth={1.7} aria-hidden="true" />{t('help.center.title')}
        </button>
        {/* Inicio v2: en el teléfono el Inicio no tiene la barra con el "?";
            el recorrido se vuelve a ver desde acá. */}
        <button type="button" onClick={() => { requestTourReplay('dashboard'); setPage('dashboard') }} className={s.action}>
          <CircleHelp size={16} strokeWidth={1.7} aria-hidden="true" />{t('home.tourReplay')}
        </button>
        <button type="button" onClick={toggleTheme} className={s.action}>
          {isDark
            ? <><Sun size={16} strokeWidth={1.7} aria-hidden="true" />{t('settings.theme.light')}</>
            : <><Moon size={16} strokeWidth={1.7} aria-hidden="true" />{t('settings.theme.dark')}</>}
        </button>
        {!settings.isDemo && (isGuestActive() ? (
          // Sin cuenta no hay sesión que cerrar: se ofrece crearla (core/guestMode.js).
          <button type="button" onClick={() => leaveGuestForSignup()} className={s.action}>
            {t('guest.backup.cta')}
          </button>
        ) : (
          <button type="button" onClick={() => signOutAuth()} className={s.action}>
            <LogOut size={16} strokeWidth={1.7} aria-hidden="true" />{t('settings.account.logoutBtn')}
          </button>
        ))}
      </div>

      <div className={s.legal}>
        <button type="button" onClick={() => setPage('privacy')} className={s.legalLink}>{t('nav.legal.privacy')}</button>
        <button type="button" onClick={() => setPage('terms')} className={s.legalLink}>{t('nav.legal.terms')}</button>
        <button type="button" onClick={() => setPage('disclaimer')} className={s.legalLink}>{t('nav.legal.disclaimer')}</button>
      </div>

      <div className={s.version}>
        moyiq · MAXNOVA &amp; LUCI Global LLC<br />
        <span className={s.versionLock}><Lock size={12} strokeWidth={1.7} aria-hidden="true" />{t('nav.noServerTag')}</span>
      </div>
    </div>
  )
}
