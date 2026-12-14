import { useEffect, useState } from 'react'
import { formatCop, formatUsdc, getCampaigns, type PublicCampaign } from './api.ts'
import { onCampaignsChanged, requestDonation } from './signals.ts'
import './carousel.css'

const ROTATE_MS = 6000

/** Carrusel de la portada: una campaña que todavía recibe aportes a la vez, con su botón de donar. */
export function ActiveCampaigns() {
  const [campaigns, setCampaigns] = useState<PublicCampaign[]>([])
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)

  useEffect(() => onCampaignsChanged(() => setRefreshKey((key) => key + 1)), [])

  useEffect(() => {
    const controller = new AbortController()
    getCampaigns(controller.signal)
      .then((list) => setCampaigns(list.filter((campaign) => campaign.recaudado < campaign.meta)))
      .catch(() => { /* Sin servicio no hay carrusel: la portada sigue completa. */ })
    return () => controller.abort()
  }, [refreshKey])

  const count = campaigns.length

  // Avanza solo, salvo que alguien lo esté leyendo o haya pedido menos movimiento.
  useEffect(() => {
    if (count < 2 || paused) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const timer = window.setInterval(() => setIndex((current) => (current + 1) % count), ROTATE_MS)
    return () => window.clearInterval(timer)
  }, [count, paused])

  if (count === 0) return null

  const current = index % count
  const campaign = campaigns[current]
  const progress = Math.min(100, Math.floor((campaign.recaudado / campaign.meta) * 100))
  const missingCop = Math.floor((campaign.meta - campaign.recaudado) * campaign.copPorUsd)
  const next = campaign.hitos.find((hito) => hito.cubierto < hito.monto)
  const go = (step: number) => setIndex((current + step + count) % count)

  return (
    <aside
      className={count > 1 ? 'hero-carousel has-many' : 'hero-carousel'}
      aria-roledescription="carrusel"
      aria-label="Campañas activas"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div className="hero-carousel-top">
        <span className="hero-carousel-kicker">Campañas activas</span>
        {count > 1 && <span className="hero-carousel-count">{current + 1} / {count}</span>}
      </div>

      <div className="hero-carousel-slide" key={campaign.id} aria-live={paused ? 'polite' : 'off'}>
        <h2>{campaign.titulo}</h2>
        {next && <p className="hero-carousel-next">Ahora: hito {next.n + 1}, {next.titulo}</p>}

        <div className="hero-carousel-progress">
          <strong>{progress} %</strong>
          <span>{formatUsdc(campaign.recaudado)} de {formatUsdc(campaign.meta)}</span>
        </div>
        <div
          className="hero-carousel-track"
          role="progressbar"
          aria-label={`Avance de ${campaign.titulo}`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progress}
        >
          <span style={{ width: `${progress}%` }} />
        </div>
        <p className="hero-carousel-missing">Faltan {formatCop(missingCop)} para completar la meta.</p>
      </div>

      <div className="hero-carousel-actions">
        <button className="hero-carousel-donate" type="button" onClick={() => requestDonation(campaign.id)}>
          Donar <span aria-hidden="true">↗</span>
        </button>
        {count > 1 && (
          <div className="hero-carousel-nav">
            <button type="button" aria-label="Campaña anterior" onClick={() => go(-1)}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14.5 6-6 6 6 6" /></svg>
            </button>
            <button type="button" aria-label="Campaña siguiente" onClick={() => go(1)}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9.5 6 6 6-6 6" /></svg>
            </button>
          </div>
        )}
      </div>

      {count > 1 && (
        <div className="hero-carousel-dots">
          {campaigns.map((item, position) => (
            <button
              type="button"
              key={item.id}
              className={position === current ? 'is-current' : ''}
              aria-label={`Ver ${item.titulo}`}
              aria-current={position === current}
              onClick={() => setIndex(position)}
            />
          ))}
        </div>
      )}
    </aside>
  )
}
