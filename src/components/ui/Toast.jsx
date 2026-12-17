// src/components/ui/Toast.jsx
import { useApp } from '../../context/AppContext.jsx'
import SignalIcon, { InlineIcon } from '../icons/SignalIcon.jsx'

export default function Toast() {
  const { toast, dismissToast } = useApp()
  if (!toast) return null

  const isError = toast.type === 'error'
  const action = toast.action

  return (
    <div
      role="status"
      aria-live="polite"
      className="fos-toast"
      style={{
        position: 'fixed',
        // Encima de la barra anclada y del "+" (R03): en escritorio las dos
        // variables valen 0 y queda a 20px del borde como antes.
        bottom: 'calc(max(calc(20px + env(safe-area-inset-bottom)), calc(var(--tabbar-h) + var(--fab-clear) + 12px)) - var(--vp-gap, 0px))',
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        padding: action ? '10px 12px 10px 16px' : '11px 18px',
        borderRadius: 10,
        fontSize: 'var(--t-subhead)',
        fontFamily: 'var(--sans)',
        fontWeight: 600,
        // Fondo fijo en los dos temas (revisión integral 17-dic-2026): con
        // el color de marca semántico, en oscuro el aviso salía lila claro con letra blanca
        // (1,6:1, "un cartel gris que no se lee"). Morado 700 con blanco: 12:1;
        // rojo 700 con blanco: 5,8:1.
        background: isError ? 'var(--red-700)' : 'var(--purple-700)',
        color: '#fff',
        boxShadow: 'var(--sh-3, 0 8px 24px rgba(0,0,0,.25))',
        // left:50% + translate encoge la caja a la mitad del ancho: max-content
        // evita que un texto corto se parta en dos líneas.
        width: 'max-content',
        maxWidth: 'min(92vw, 420px)',
        animation: 'fos-toast-in var(--dur-surface-enter, 220ms) var(--ease, ease) both',
      }}
    >
      <span><InlineIcon kind={isError ? 'alert' : toast.type === 'info' ? 'info' : 'ok'} size={14} />{toast.msg}</span>
      {action && (
        <button
          type="button"
          onClick={() => { action.onAction?.(); dismissToast?.() }}
          style={{
            flexShrink: 0,
            background: 'rgba(255,255,255,.18)',
            color: '#fff',
            border: 'none',
            borderRadius: 7,
            // Área de toque de 44 px (revisión integral 17-dic-2026): "Deshacer"
            // medía ~30 px de alto.
            minHeight: 44,
            minWidth: 44,
            margin: '-4px 0',
            padding: '6px 12px',
            fontSize: 'var(--t-footnote)',
            fontWeight: 700,
            fontFamily: 'var(--sans)',
            cursor: 'pointer',
          }}
        >
          {action.label}
        </button>
      )}
      <style>{`
        @keyframes fos-toast-in { from { opacity:0; transform:translateX(-50%) translateY(8px) } to { opacity:1; transform:translateX(-50%) translateY(0) } }
        @media (prefers-reduced-motion: reduce) {
          .fos-toast { animation: fos-toast-fade 200ms ease both !important; }
        }
        @keyframes fos-toast-fade { from { opacity:0 } to { opacity:1 } }
      `}</style>
    </div>
  )
}
