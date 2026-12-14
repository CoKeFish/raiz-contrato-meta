import { useEffect, useRef, useState } from 'react'
import {
  STATE_NAMES, formatUsdc, getCampaigns, getStatus,
  type PublicCampaign, type PublicMilestone, type ServiceStatus,
} from './api.ts'
import { DonateForm } from './DonateForm.tsx'
import { EvidenceThanks } from './EvidenceThanks.tsx'
import { openReceipts } from './receipts.ts'
import { ShareButtons } from './ShareButtons.tsx'
import { announceCampaignsChanged, onDonationRequest } from './signals.ts'
import './campaign-donations.css'

/** Campaña que venía marcada en el enlace compartido (`?campana=...`). */
const sharedCampaign = new URLSearchParams(window.location.search).get('campana')

function CampaignCard({ campaign, status, highlighted, onDonated, onOpenLedger }: {
  campaign: PublicCampaign
  status: ServiceStatus | null
  highlighted: boolean
  onDonated: () => void
  onOpenLedger: () => void
}) {
  const [donating, setDonating] = useState(() => openReceipts.has(campaign.id))
  const [evidenceOf, setEvidenceOf] = useState<PublicMilestone | null>(null)
  const cardRef = useRef<HTMLElement>(null)
  const complete = campaign.recaudado >= campaign.meta

  // El carrusel de la portada pide donar a esta campaña: se abre su formulario y se trae a la vista.
  useEffect(() => onDonationRequest(campaign.id, () => {
    if (!complete) setDonating(true)
    cardRef.current?.scrollIntoView({ block: 'center' })
  }), [campaign.id, complete])
  const progress = campaign.meta > 0 ? Math.min(100, Math.floor((campaign.recaudado / campaign.meta) * 100)) : 0

  return (
    <article
      ref={cardRef}
      className={`donation-card ${highlighted ? 'is-highlighted' : ''}`}
      id={`campana-${campaign.id}`}
      aria-labelledby={`campana-titulo-${campaign.id}`}
    >
      <div className="donation-card-info">
        <h3 id={`campana-titulo-${campaign.id}`}>{campaign.titulo}</h3>
        {campaign.descripcion && <p className="donation-card-description">{campaign.descripcion}</p>}

        <div className="donation-progress">
          <div className="donation-progress-labels">
            <strong>{progress} %</strong>
            <span>{formatUsdc(campaign.recaudado)} de {formatUsdc(campaign.meta)}</span>
          </div>
          <div
            className="donation-progress-track"
            role="progressbar"
            aria-label={`Avance de ${campaign.titulo}`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progress}
          >
            <span style={{ transform: `translateX(${progress - 100}%)` }} />
          </div>
        </div>

        <ol className="donation-milestones">
          {campaign.hitos.map((milestone) => (
            <li key={milestone.n}>
              <span className="donation-milestone-number" aria-hidden="true">{milestone.n + 1}</span>
              <div>
                <strong>{milestone.titulo}</strong>
                <span>{formatUsdc(milestone.cubierto)} de {formatUsdc(milestone.monto)}</span>
              </div>
              <div className="donation-milestone-state">
                <span className={`donation-state donation-state-${milestone.estado}`}>
                  {STATE_NAMES[milestone.estado] ?? milestone.estado}
                </span>
                {milestone.evidencias.length > 0 && (
                  <button className="donation-evidence-button" type="button" onClick={() => setEvidenceOf(milestone)}>
                    Ver evidencia
                  </button>
                )}
                {milestone.liberacion?.enlaceLiberacion && (
                  <a href={milestone.liberacion.enlaceLiberacion} target="_blank" rel="noopener noreferrer">
                    Ver en Stellar <span aria-hidden="true">↗</span>
                  </a>
                )}
              </div>
            </li>
          ))}
        </ol>

        {campaign.escrow.enlace && (
          <a className="donation-contract" href={campaign.escrow.enlace} target="_blank" rel="noopener noreferrer">
            Contrato que guarda los aportes, en Stellar <span aria-hidden="true">↗</span>
          </a>
        )}
        {campaign.escrow.enlace && campaign.escrow.escala !== undefined && campaign.escrow.escala < 1 && (
          <p className="donation-scale">
            En testnet cada USDC se mueve a escala: {formatUsdc(campaign.escrow.escala)} por cada USDC del aporte.
          </p>
        )}
      </div>

      <div className="donation-card-action">
        {donating ? (
          <DonateForm
            campaign={campaign}
            status={status}
            onCancel={() => setDonating(false)}
            onDonated={onDonated}
            onOpenLedger={onOpenLedger}
          />
        ) : (
          <div className="donation-call">
            {complete ? (
              <span className="donation-state donation-state-liberado">Meta completa</span>
            ) : (
              <button className="donate-button" type="button" onClick={() => setDonating(true)}>
                Donar <span aria-hidden="true">↗</span>
              </button>
            )}
            <ShareButtons campaignId={campaign.id} moment="campana" label="Compartir" />
          </div>
        )}
      </div>

      {evidenceOf && (
        <EvidenceThanks campaign={campaign} milestone={evidenceOf} onClose={() => setEvidenceOf(null)} />
      )}
    </article>
  )
}

/** Campañas abiertas de la portada: cada una con su avance, sus hitos y el botón de donar. */
export function CampaignDonations({ onOpenLedger }: { onOpenLedger: () => void }) {
  const [campaigns, setCampaigns] = useState<PublicCampaign[]>([])
  const [status, setStatus] = useState<ServiceStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [refreshKey, setRefreshKey] = useState(0)

  useEffect(() => {
    const controller = new AbortController()

    async function load() {
      setError(null)
      try {
        const [list, service] = await Promise.all([
          getCampaigns(controller.signal),
          getStatus(controller.signal).catch(() => null),
        ])
        if (controller.signal.aborted) return
        setCampaigns(list)
        setStatus(service)
      } catch (loadError) {
        if (!controller.signal.aborted) {
          setError(loadError instanceof Error ? loadError.message : 'No se pudieron cargar las campañas.')
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }

    void load()
    return () => controller.abort()
  }, [refreshKey])

  // Quien llega por un enlace compartido aterriza en su campaña.
  const found = campaigns.some((campaign) => campaign.id === sharedCampaign)
  useEffect(() => {
    if (found) document.getElementById(`campana-${sharedCampaign}`)?.scrollIntoView({ block: 'center' })
  }, [found])

  return (
    <section className="donations-section" aria-label="Campañas abiertas">
      {loading ? (
        <p className="donations-message" role="status">Cargando campañas…</p>
      ) : error ? (
        <div className="donations-message" role="alert">
          <p>{error}</p>
          <button type="button" onClick={() => { setLoading(true); setRefreshKey((key) => key + 1) }}>
            Reintentar
          </button>
        </div>
      ) : campaigns.length === 0 ? (
        <p className="donations-message">Todavía no hay campañas abiertas.</p>
      ) : (
        campaigns.map((campaign) => (
          <CampaignCard
            key={campaign.id}
            campaign={campaign}
            status={status}
            highlighted={campaign.id === sharedCampaign}
            onDonated={() => {
              setRefreshKey((key) => key + 1)
              announceCampaignsChanged()
            }}
            onOpenLedger={onOpenLedger}
          />
        ))
      )}
    </section>
  )
}
