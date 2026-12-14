import { useEffect, useState } from 'react'
import {
  METHOD_NAMES, formatCop, formatUsdc, getCampaign,
  type PublicCampaign, type PublicMilestone,
} from './api.ts'
import { EvidenceThanks } from './EvidenceThanks.tsx'
import './receipt-status.css'

/** Lo que devuelve el servicio al buscar un aporte por el código del recibo. */
export type FoundReceipt = {
  aporte: { montoCop: number; medio: string; fecha: string; enlace?: string | null }
  campana: { id: string; titulo: string }
  destino: Array<{ hito: number; titulo: string; estado: string; monto: number }>
}

/** El camino de la plata, en el orden en que ocurre. */
const STEPS = ['Aporte recibido', 'Meta completa', 'Evidencia subida', 'Plata liberada']

/** Hasta qué paso llegó una meta según su estado. */
const REACHED: Record<string, number> = { pendiente: 1, recaudando: 1, financiado: 2, en_revision: 3, liberado: 4 }

const formatWhen = (iso: string) =>
  new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' })
    .format(new Date(iso))

/** Qué está pasando ahora con la meta y qué falta, en una frase. */
function whatNow(state: string, milestone: PublicMilestone | undefined, copPorUsd: number | undefined) {
  if (state === 'liberado') return 'La plata ya se liberó a la fundación, con la evidencia aprobada.'
  if (state === 'en_revision') return 'La fundación ya subió la evidencia. Falta que el verificador la apruebe.'
  if (state === 'financiado') return 'La meta ya juntó su monto. Falta que la fundación suba la evidencia.'
  if (milestone && copPorUsd) {
    const missing = Math.round((milestone.monto - milestone.cubierto) * copPorUsd)
    return `A esta meta le faltan ${formatCop(missing)} para completarse. Vuelve con tu código para ver la evidencia.`
  }
  return 'Esta meta todavía está recaudando. Vuelve con tu código para ver la evidencia.'
}

/**
 * El resultado de buscar un recibo en el libro público: cuánto fue, a qué meta llegó y en qué paso
 * va esa meta. Cuando hay evidencia, la abre con el agradecimiento para quien donó.
 */
export function ReceiptStatus({ receipt }: { receipt: FoundReceipt }) {
  const [campaign, setCampaign] = useState<PublicCampaign | null>(null)
  const [opened, setOpened] = useState<PublicMilestone | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    getCampaign(receipt.campana.id, controller.signal)
      .then(setCampaign)
      .catch(() => { /* Sin la campaña se ve el camino igual; solo falta el botón de la evidencia. */ })
    return () => controller.abort()
  }, [receipt.campana.id])

  const several = receipt.destino.length > 1

  return (
    <section className="receipt-status" role="status" aria-label="Aporte encontrado">
      <header className="receipt-status-head">
        <span className="receipt-status-check" aria-hidden="true">
          <svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
        </span>
        <div>
          <p className="receipt-status-kicker">Aporte encontrado</p>
          <p className="receipt-status-amount">{formatCop(receipt.aporte.montoCop)}</p>
          <p className="receipt-status-meta">
            {METHOD_NAMES[receipt.aporte.medio] ?? receipt.aporte.medio} · {formatWhen(receipt.aporte.fecha)}
          </p>
        </div>
        <p className="receipt-status-campaign">
          <span>Campaña</span>
          {receipt.campana.titulo}
        </p>
      </header>

      <ul className="receipt-status-goals">
        {receipt.destino.map((goal) => {
          const reached = REACHED[goal.estado] ?? 1
          const milestone = campaign?.hitos.find((hito) => hito.n === goal.hito)
          const released = goal.estado === 'liberado'

          return (
            <li key={goal.hito}>
              <div className="receipt-status-goal">
                <h3>Hito {goal.hito + 1} · {goal.titulo}</h3>
                {several && (
                  <span>
                    {campaign ? formatCop(Math.round(goal.monto * campaign.copPorUsd)) : formatUsdc(goal.monto)} de tu aporte
                  </span>
                )}
              </div>

              <ol className="receipt-status-steps">
                {STEPS.map((step, index) => (
                  <li
                    key={step}
                    className={index < reached ? 'is-done' : ''}
                    aria-current={index === reached - 1 ? 'step' : undefined}
                  >
                    <span className="receipt-status-dot" aria-hidden="true">
                      {index < reached && <svg viewBox="0 0 24 24"><path d="m6 12.5 4 4 8-9" /></svg>}
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>

              <p className="receipt-status-now">{whatNow(goal.estado, milestone, campaign?.copPorUsd)}</p>

              {milestone && milestone.evidencias.length > 0 && (
                <button className="receipt-status-action" type="button" onClick={() => setOpened(milestone)}>
                  {released ? 'Ver lo que logró tu aporte' : 'Ver la evidencia'}
                  <span aria-hidden="true">↗</span>
                </button>
              )}
            </li>
          )
        })}
      </ul>

      <div className="receipt-status-links">
        <a href="#entradas">Ver este aporte en el libro <span aria-hidden="true">↓</span></a>
        {receipt.aporte.enlace && (
          <a href={receipt.aporte.enlace} target="_blank" rel="noopener noreferrer">
            Ver en Stellar <span aria-hidden="true">↗</span>
          </a>
        )}
      </div>

      {opened && campaign && (
        <EvidenceThanks
          campaign={campaign}
          milestone={opened}
          donorAmountCop={receipt.aporte.montoCop}
          onClose={() => setOpened(null)}
        />
      )}
    </section>
  )
}
