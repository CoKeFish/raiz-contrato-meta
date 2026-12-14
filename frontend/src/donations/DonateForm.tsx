import { useEffect, useState, type FormEvent } from 'react'
import {
  METHOD_NAMES, donate, formatCop, formatUsdc,
  type DonationReceipt, type PublicCampaign, type ServiceStatus,
} from './api.ts'
import { openReceipts, type OpenReceipt } from './receipts.ts'
import { ShareButtons } from './ShareButtons.tsx'
import './donate.css'

const QUICK_AMOUNTS = [10_000, 20_000, 50_000]
/** El servicio no recibe aportes de menos de 0,5 USDC. */
const MINIMUM_USDC = 0.5
const DEFAULT_METHODS = ['pse', 'nequi', 'tarjeta', 'efectivo']

function Receipt({ campaign, receipt, emailRequested, onOpenLedger, onClose }: {
  campaign: PublicCampaign
  receipt: DonationReceipt
  emailRequested: boolean
  onOpenLedger: () => void
  onClose: () => void
}) {
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(false), 2000)
    return () => window.clearTimeout(timer)
  }, [copied])

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(receipt.codigo)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  return (
    <div className="donate-panel donate-receipt" role="status" aria-label="Recibo de tu aporte">
      <div className="donate-receipt-heading">
        <span className="donate-check" aria-hidden="true">
          <svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
        </span>
        <div>
          <h4>Aporte recibido</h4>
          <p>
            {formatCop(receipt.aporte.montoCop)} · {formatUsdc(receipt.aporte.monto)} ·{' '}
            {METHOD_NAMES[receipt.aporte.medio] ?? receipt.aporte.medio}
          </p>
        </div>
      </div>

      <div className="donate-code">
        <span className="donate-code-label">Código de tu recibo</span>
        <div className="donate-code-row">
          <code>{receipt.codigo}</code>
          <button type="button" onClick={() => void copyCode()}>{copied ? 'Copiado' : 'Copiar'}</button>
        </div>
        <p>{receipt.aviso}</p>
      </div>

      <ul className="donate-destination" aria-label="A dónde va tu aporte">
        {receipt.aporte.reparto.map((part) => (
          <li key={part.hito}>
            <span>Hito {part.hito + 1} · {campaign.hitos[part.hito]?.titulo ?? ''}</span>
            <strong>{formatUsdc(part.monto)}</strong>
          </li>
        ))}
      </ul>

      {emailRequested && (
        <p className={`donate-email-result ${receipt.correo.enviado ? 'is-sent' : 'is-failed'}`}>
          {receipt.correo.enviado
            ? 'Te enviamos el recibo al correo. Cuando se cumpla tu meta te llegará la evidencia.'
            : `El recibo no salió por correo: ${receipt.correo.motivo ?? 'el servicio de correo no respondió'}. Guarda el código de arriba.`}
        </p>
      )}

      <div className="donate-receipt-links">
        {receipt.aporte.enlace && (
          <a href={receipt.aporte.enlace} target="_blank" rel="noopener noreferrer">
            Ver en Stellar <span aria-hidden="true">↗</span>
          </a>
        )}
        <button type="button" onClick={onOpenLedger}>Ver el libro público</button>
      </div>

      <ShareButtons campaignId={campaign.id} moment="aporte" label="Cuéntalo" />

      <button className="donate-secondary" type="button" onClick={onClose}>Listo</button>
    </div>
  )
}

/** Formulario de aporte de una campaña y, cuando el aporte entra, su recibo. */
export function DonateForm({ campaign, status, onCancel, onDonated, onOpenLedger }: {
  campaign: PublicCampaign
  status: ServiceStatus | null
  onCancel: () => void
  onDonated: () => void
  onOpenLedger: () => void
}) {
  const copPerUsd = status?.copPorUsd ?? campaign.copPorUsd
  const methods = status?.medios.length ? status.medios : DEFAULT_METHODS
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState(methods[0])
  const [email, setEmail] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [receipt, setReceipt] = useState<OpenReceipt | null>(() => openReceipts.get(campaign.id) ?? null)

  // Lo que le falta a la campaña, en pesos enteros y sin pasarse por el redondeo.
  const missingCop = Math.floor(Math.round((campaign.meta - campaign.recaudado) * 100) / 100 * copPerUsd)
  const minimumCop = Math.ceil(MINIMUM_USDC * copPerUsd)
  const amountCop = Number(amount)
  const validAmount = Number.isInteger(amountCop) && amountCop >= minimumCop && amountCop <= missingCop
  const nextMilestone = campaign.hitos.find((milestone) => milestone.cubierto < milestone.monto)

  if (receipt) {
    return (
      <Receipt
        campaign={campaign}
        receipt={receipt.data}
        emailRequested={receipt.emailRequested}
        onOpenLedger={onOpenLedger}
        onClose={() => {
          openReceipts.delete(campaign.id)
          onCancel()
        }}
      />
    )
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!validAmount || submitting) return
    setSubmitting(true)
    setError(null)
    const address = email.trim()

    try {
      const data = await donate(campaign.id, {
        montoCop: amountCop,
        medio: method,
        ...(address ? { correo: address } : {}),
      })
      const open = { data, emailRequested: Boolean(address) }
      openReceipts.set(campaign.id, open)
      setReceipt(open)
      setEmail('')
      onDonated()
    } catch (donationError) {
      setError(donationError instanceof Error ? donationError.message : 'No se pudo registrar el aporte.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form className="donate-panel donate-form" onSubmit={handleSubmit} aria-label={`Aportar a ${campaign.titulo}`}>
      <fieldset className="donate-field" disabled={submitting}>
        <legend>Monto</legend>
        <div className="donate-chips">
          {QUICK_AMOUNTS.map((quick) => (
            <button
              key={quick}
              type="button"
              className={amountCop === quick ? 'is-selected' : ''}
              aria-pressed={amountCop === quick}
              disabled={quick > missingCop}
              onClick={() => setAmount(String(quick))}
            >
              {formatCop(quick)}
            </button>
          ))}
        </div>
        <label className="donate-amount">
          <span aria-hidden="true">$</span>
          <input
            type="number"
            inputMode="numeric"
            min={minimumCop}
            max={missingCop}
            step={1}
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            placeholder="Otro valor en pesos"
            aria-label="Monto en pesos"
            required
          />
        </label>
        <p className="donate-hint">
          {amount && !validAmount
            ? `Entre ${formatCop(minimumCop)} y ${formatCop(missingCop)}, que es lo que le falta a la campaña.`
            : validAmount
              ? `≈ ${formatUsdc(amountCop / copPerUsd)}${nextMilestone ? ` · va al hito ${nextMilestone.n + 1}, ${nextMilestone.titulo}` : ''}`
              : `Faltan ${formatCop(missingCop)} para completar la campaña.`}
        </p>
      </fieldset>

      <fieldset className="donate-field" disabled={submitting}>
        <legend>Medio de pago</legend>
        <div className="donate-chips">
          {methods.map((option) => (
            <button
              key={option}
              type="button"
              className={method === option ? 'is-selected' : ''}
              aria-pressed={method === option}
              onClick={() => setMethod(option)}
            >
              {METHOD_NAMES[option] ?? option}
            </button>
          ))}
        </div>
      </fieldset>

      <label className="donate-field donate-email">
        <span>Correo <small>opcional</small></span>
        <input
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="nombre@correo.com"
          autoComplete="email"
          maxLength={254}
          disabled={submitting}
        />
        <small>Te llega el recibo y, cuando tu meta se cumpla, la evidencia. Después borramos tu correo.</small>
      </label>

      {error && <p className="donate-error" role="alert">{error}</p>}

      <div className="donate-actions">
        <button className="donate-secondary" type="button" onClick={onCancel} disabled={submitting}>
          Cancelar
        </button>
        <button className="donate-primary" type="submit" disabled={!validAmount || submitting}>
          {submitting ? 'Registrando el aporte…' : validAmount ? `Pagar ${formatCop(amountCop)}` : 'Pagar'}
        </button>
      </div>
    </form>
  )
}
