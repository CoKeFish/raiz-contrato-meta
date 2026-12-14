import { useEffect, useId, useRef, useState } from 'react'
import {
  formatCop, formatDate, formatUsdc,
  type PublicCampaign, type PublicEvidence, type PublicMilestone,
} from './api.ts'
import { ShareButtons } from './ShareButtons.tsx'
import './thanks.css'

/** Lo que lee quien donó cuando su meta ya se liberó. Se elige una según la meta. */
const DONOR_PHRASES = [
  'Tu aporte ya no es una promesa: es esto que ves.',
  'Una meta se cumplió porque alguien creyó en ella. Esta vez fuiste tú.',
  'Lo que diste llegó a donde dijimos, y aquí está la prueba.',
]

/** Una imagen se muestra; un PDF, o una imagen que no carga, queda como archivo para abrir. */
function EvidencePreview({ evidence }: { evidence: PublicEvidence }) {
  const [asImage, setAsImage] = useState(evidence.tipo.startsWith('image/'))

  return (
    <a
      className="thanks-evidence"
      href={evidence.url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Abrir la evidencia ${evidence.nombre}`}
    >
      {asImage ? (
        <img
          src={evidence.url}
          alt={evidence.nota || `Evidencia: ${evidence.nombre}`}
          onError={() => setAsImage(false)}
          onLoad={(event) => {
            // Una imagen diminuta no dice nada ampliada: mejor ofrecer el archivo.
            if (event.currentTarget.naturalWidth < 80) setAsImage(false)
          }}
        />
      ) : (
        <span className="thanks-evidence-file">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6" />
          </svg>
          <strong>{evidence.nombre}</strong>
          <span>Abrir el archivo ↗</span>
        </span>
      )}
    </a>
  )
}

/**
 * La evidencia de una meta, en grande. A quien donó (`donorAmountCop`) le da las gracias;
 * a cualquier otra persona le muestra la prueba sin atribuirle el aporte.
 */
export function EvidenceThanks({ campaign, milestone, donorAmountCop, onClose }: {
  campaign: PublicCampaign
  milestone: PublicMilestone
  donorAmountCop?: number
  onClose: () => void
}) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const [selected, setSelected] = useState(0)

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  const donor = donorAmountCop !== undefined
  const released = milestone.estado === 'liberado' && milestone.liberacion !== null
  const evidence = milestone.evidencias[selected] ?? milestone.evidencias[0]

  const title = released
    ? (donor ? 'Gracias. Hiciste esto posible.' : 'Meta cumplida, con prueba.')
    : (donor ? 'Tu meta ya tiene evidencia.' : 'La fundación ya mostró la evidencia.')
  const lead = released
    ? (donor
      ? DONOR_PHRASES[milestone.n % DONOR_PHRASES.length]
      : 'Esto fue posible gracias a quienes aportaron. La plata se liberó solo cuando la fundación mostró esta prueba.')
    : 'Falta que el verificador la revise. Cuando la apruebe, la plata se libera a la fundación.'

  return (
    <dialog
      ref={dialogRef}
      className="thanks-dialog"
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(event) => {
        // Un clic en el fondo (el propio diálogo, no su contenido) lo cierra.
        if (event.target === event.currentTarget) event.currentTarget.close()
      }}
    >
      <div className="thanks-layout">
        <div className="thanks-media">
          {evidence && <EvidencePreview key={evidence.sha256} evidence={evidence} />}
          {evidence?.nota && <p className="thanks-note">“{evidence.nota}”</p>}
          {milestone.evidencias.length > 1 && (
            <ul className="thanks-files" aria-label="Archivos de evidencia">
              {milestone.evidencias.map((file, index) => (
                <li key={file.sha256}>
                  <button
                    type="button"
                    className={index === selected ? 'is-selected' : ''}
                    aria-pressed={index === selected}
                    onClick={() => setSelected(index)}
                  >
                    {file.nombre}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="thanks-message">
          <p className="thanks-kicker">{released ? 'Meta cumplida' : 'Evidencia en revisión'}</p>
          <h2 id={titleId}>{title}</h2>
          <p className="thanks-lead">{lead}</p>

          <dl className="thanks-facts">
            <div>
              <dt>Meta</dt>
              <dd>
                Hito {milestone.n + 1} · {milestone.titulo}
                <small>{campaign.titulo}</small>
              </dd>
            </div>
            {donor && (
              <div>
                <dt>Tu aporte</dt>
                <dd>{formatCop(donorAmountCop)}</dd>
              </div>
            )}
            {released && milestone.liberacion && (
              <div>
                <dt>Liberado</dt>
                <dd>
                  {formatUsdc(milestone.liberacion.monto)}
                  <small>{formatDate(milestone.liberacion.fecha)}</small>
                </dd>
              </div>
            )}
          </dl>

          {released && milestone.liberacion?.enlaceLiberacion && (
            <a
              className="thanks-proof"
              href={milestone.liberacion.enlaceLiberacion}
              target="_blank"
              rel="noopener noreferrer"
            >
              Ver la liberación en Stellar <span aria-hidden="true">↗</span>
            </a>
          )}

          <ShareButtons
            campaignId={campaign.id}
            moment={released ? 'hito' : 'campana'}
            milestone={released ? milestone.n : undefined}
            label="Cuéntalo"
          />

          <button className="thanks-close" type="button" onClick={() => dialogRef.current?.close()}>
            Cerrar
          </button>
        </div>
      </div>
    </dialog>
  )
}
