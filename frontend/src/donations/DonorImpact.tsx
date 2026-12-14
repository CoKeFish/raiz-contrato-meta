import { useEffect, useState } from 'react'
import { getCampaign, type PublicCampaign, type PublicMilestone } from './api.ts'
import { EvidenceThanks } from './EvidenceThanks.tsx'
import './thanks.css'

/**
 * Para quien encontró su aporte con el código del recibo: le abre la evidencia de la meta
 * a la que fue su plata, con el agradecimiento. `milestones` son los números de esas metas.
 */
export function DonorImpact({ campaignId, milestones, amountCop }: {
  campaignId: string
  milestones: number[]
  amountCop: number
}) {
  const [campaign, setCampaign] = useState<PublicCampaign | null>(null)
  const [opened, setOpened] = useState<PublicMilestone | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    getCampaign(campaignId, controller.signal)
      .then(setCampaign)
      .catch(() => { /* Sin la campaña no hay botón: el resultado del recibo sigue a la vista. */ })
    return () => controller.abort()
  }, [campaignId])

  if (!campaign) return null

  const proven = campaign.hitos.filter((hito) => milestones.includes(hito.n) && hito.evidencias.length > 0)
  if (proven.length === 0) {
    return (
      <p className="donor-impact-wait">
        La fundación todavía no sube la evidencia de tu meta. Vuelve con este código para verla.
      </p>
    )
  }

  return (
    <div className="donor-impact">
      {proven.map((hito) => (
        <button type="button" key={hito.n} onClick={() => setOpened(hito)}>
          {hito.estado === 'liberado' ? 'Ver lo que logró tu aporte' : 'Ver la evidencia de tu meta'}
          {proven.length > 1 ? ` · hito ${hito.n + 1}` : ''}
        </button>
      ))}
      {opened && (
        <EvidenceThanks
          campaign={campaign}
          milestone={opened}
          donorAmountCop={amountCop}
          onClose={() => setOpened(null)}
        />
      )}
    </div>
  )
}
