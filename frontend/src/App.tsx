import { useEffect, useState, type FormEvent } from 'react'
import { ActiveCampaigns } from './donations/ActiveCampaigns.tsx'
import { CampaignDonations } from './donations/CampaignDonations.tsx'
import { DonorImpact } from './donations/DonorImpact.tsx'

type Screen = 'home' | 'login' | 'dashboard' | 'public-ledger'

function LoginScreen({
  onBack,
  onSubmit,
}: {
  onBack: () => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
}) {
  return (
    <main className="auth-screen" aria-labelledby="login-title">
      <section className="auth-layout">
        <aside className="auth-aside">
          <a className="auth-brand" href="#inicio" onClick={onBack}>
            <img src="/semillero.png" alt="" aria-hidden="true" />
            <span>Semillero de metas</span>
          </a>
          <div>
            <p className="auth-eyebrow">Aportes con propósito</p>
            <h1>Las metas que nos unen.</h1>
            <p>Entra para acompañar proyectos que hacen crecer a la comunidad.</p>
          </div>
          <span className="auth-aside-mark" aria-hidden="true">S.</span>
        </aside>

        <div className="auth-content">
          <button className="auth-back" type="button" onClick={onBack}>
            <span aria-hidden="true">←</span> Volver al inicio
          </button>
          <div className="auth-form-wrap">
            <p className="auth-eyebrow">Bienvenido de vuelta</p>
            <h2 id="login-title">Inicia sesión</h2>
            <p className="auth-intro">Ingresa tus datos para continuar.</p>
            <form className="auth-form" onSubmit={onSubmit}>
              <label htmlFor="login-email">Correo electrónico</label>
              <input
                id="login-email"
                name="email"
                type="email"
                autoComplete="username"
                placeholder="nombre@correo.com"
                required
              />
              <label htmlFor="login-password">Contraseña</label>
              <input
                id="login-password"
                name="password"
                type="password"
                autoComplete="current-password"
                minLength={8}
                placeholder="Mínimo 8 caracteres"
                required
              />
              <button className="auth-submit" type="submit">Entrar</button>
            </form>
            <p className="auth-note">
              Acceso de demostración: las credenciales todavía no se validan con un servicio.
            </p>
          </div>
        </div>
      </section>
    </main>
  )
}

type DashboardMilestone = {
  n: number
  titulo: string
  monto: number
  cubierto: number
  estado: string
  evidencias: Array<{ sha256: string; url: string; nombre: string; nota: string }>
}

type CampaignSummary = {
  id: string
  titulo: string
  descripcion: string
  meta: number
  recaudado: number
  liberado: number
  retenido: number
  hitosLiberados: number
  hitos: DashboardMilestone[]
}

type LedgerCampaign = {
  id: string
  titulo: string
  copPorUsd: number
  hitos: Array<{
    n: number
    titulo: string
    evidencias: Array<{ sha256: string; url: string; nombre: string }>
    liberacion: { monto: number; recibido: number | null; fecha: string } | null
  }>
  aportes: Array<{
    compromiso: string
    montoCop: number
    medio: string
    fecha: string
    reparto: Array<{ hito: number; monto: number }>
  }>
}

type ReceiptVerification = {
  aporte: LedgerCampaign['aportes'][number]
  campana: { id: string; titulo: string }
  destino: Array<{ hito: number; titulo: string; estado: string; monto: number }>
}

const formatoUsdc = (monto: number) =>
  `${new Intl.NumberFormat('es-CO', { maximumFractionDigits: 2 }).format(monto)} USDC`

const formatoUsd = (monto: number) =>
  `USD ${new Intl.NumberFormat('es-CO', { maximumFractionDigits: 2 }).format(monto)}`

const formatoCop = (monto: number) =>
  `$ ${new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 }).format(monto)}`

const formatoFecha = (fecha: string) =>
  new Intl.DateTimeFormat('es-CO', {
    day: '2-digit', month: 'short', hour: 'numeric', minute: '2-digit',
  }).format(new Date(fecha))

const nombreEstado = (estado: string) =>
  estado.replaceAll('_', ' ').replace(/^\w/, (letra) => letra.toUpperCase())

type MilestoneDraft = { titulo: string; monto: string }

function CampaignCreateForm({
  onCancel,
  onCreated,
}: {
  onCancel: () => void
  onCreated: () => void
}) {
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [milestones, setMilestones] = useState<MilestoneDraft[]>([{ titulo: '', monto: '' }])
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const total = milestones.reduce((sum, milestone) => sum + (Number(milestone.monto) || 0), 0)

  function updateMilestone(index: number, field: keyof MilestoneDraft, value: string) {
    setMilestones((current) => current.map((milestone, milestoneIndex) =>
      milestoneIndex === index ? { ...milestone, [field]: value } : milestone,
    ))
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitting(true)
    setError(null)

    try {
      const response = await fetch('http://localhost:4010/campanas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-rol': 'fundacion' },
        body: JSON.stringify({
          titulo: title.trim(),
          descripcion: description.trim(),
          hitos: milestones.map((milestone) => ({
            titulo: milestone.titulo.trim(),
            descripcion: '',
            monto: Number(milestone.monto),
          })),
        }),
      })
      const result = await response.json() as { error?: string }
      if (!response.ok) throw new Error(result.error ?? 'No se pudo crear la campaña.')
      onCreated()
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Error de conexión.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="campaign-create-view" aria-labelledby="campaign-create-title">
      <div className="campaign-create-heading">
        <div>
          <p className="dashboard-kicker">Campañas · Nueva</p>
          <h1 id="campaign-create-title">Nueva campaña</h1>
        </div>
        <button className="campaign-cancel-button" type="button" onClick={onCancel}>
          Volver a campañas
        </button>
      </div>

      <form className="campaign-create-form" onSubmit={handleSubmit}>
        <div className="campaign-create-fields">
          <label className="campaign-field">
            <span>Título</span>
            <input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              maxLength={80}
              placeholder="Ej. Regreso a clases"
              required
            />
          </label>
          <label className="campaign-field">
            <span>Descripción</span>
            <textarea
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              maxLength={500}
              rows={4}
              placeholder="Describe el propósito de esta campaña"
            />
          </label>
        </div>

        <div className="milestone-editor">
          <div className="milestone-editor-heading">
            <div>
              <p className="dashboard-kicker">Ejecución por etapas</p>
              <h2>Hitos</h2>
            </div>
            <span>{milestones.length} / 10</span>
          </div>
          <div className="milestone-fields-heading" aria-hidden="true">
            <span>Hito</span><span>Monto (USDC)</span><span>Quitar</span>
          </div>
          <div className="milestone-fields">
            {milestones.map((milestone, index) => (
              <div className="milestone-field-row" key={index}>
                <input
                  aria-label={`Nombre del hito ${index + 1}`}
                  value={milestone.titulo}
                  onChange={(event) => updateMilestone(index, 'titulo', event.target.value)}
                  maxLength={80}
                  placeholder={`Hito ${index + 1}`}
                  required
                />
                <input
                  aria-label={`Monto del hito ${index + 1} en USDC`}
                  type="number"
                  min="0.01"
                  max="10000"
                  step="0.01"
                  value={milestone.monto}
                  onChange={(event) => updateMilestone(index, 'monto', event.target.value)}
                  placeholder="0.00"
                  required
                />
                <button
                  className="milestone-remove-button"
                  type="button"
                  aria-label={`Quitar hito ${index + 1}`}
                  title={`Quitar hito ${index + 1}`}
                  disabled={milestones.length === 1}
                  onClick={() => setMilestones((current) => current.filter((_, i) => i !== index))}
                >
                  ×
                </button>
              </div>
            ))}
          </div>
          <div className="milestone-editor-footer">
            <button
              className="milestone-add-button"
              type="button"
              disabled={milestones.length >= 10}
              onClick={() => setMilestones((current) => [...current, { titulo: '', monto: '' }])}
            >
              <span aria-hidden="true">+</span> Agregar hito
            </button>
            <strong>Total {formatoUsdc(total)}</strong>
          </div>
        </div>

        <div className="campaign-create-footer">
          <p>Los hitos y sus montos quedan fijos al crear la campaña.</p>
          <div>
            {error && <span className="campaign-create-error" role="alert">{error}</span>}
            <button className="campaign-submit-button" type="submit" disabled={submitting}>
              {submitting ? 'Creando…' : 'Crear campaña'}
            </button>
          </div>
        </div>
      </form>
    </section>
  )
}

function EvidenceUploadForm({
  campaignId,
  milestone,
  onCancel,
  onUploaded,
}: {
  campaignId: string
  milestone: DashboardMilestone
  onCancel: () => void
  onUploaded: () => void
}) {
  const [file, setFile] = useState<File | null>(null)
  const [note, setNote] = useState('')
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!file) return

    setUploading(true)
    setError(null)
    const body = new FormData()
    body.append('archivo', file)
    body.append('nota', note)

    try {
      const response = await fetch(
        `http://localhost:4010/campanas/${campaignId}/hitos/${milestone.n}/evidencias`,
        { method: 'POST', headers: { 'x-rol': 'fundacion' }, body },
      )
      const result = await response.json() as { error?: string }
      if (!response.ok) throw new Error(result.error ?? 'No se pudo subir la evidencia.')
      onUploaded()
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : 'Error de conexión.')
    } finally {
      setUploading(false)
    }
  }

  return (
    <form className="evidence-upload-form" onSubmit={handleSubmit}>
      <label className="evidence-file-field">
        <span>Archivo de evidencia</span>
        <input
          type="file"
          accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf"
          required
          onChange={(event) => setFile(event.target.files?.[0] ?? null)}
        />
        <small>JPG, PNG, WebP o PDF · máximo 5 MB</small>
      </label>
      <label className="evidence-note-field">
        <span>Nota</span>
        <textarea
          value={note}
          onChange={(event) => setNote(event.target.value)}
          maxLength={500}
          rows={3}
          placeholder="Describe brevemente la evidencia"
        />
      </label>
      {error && <p className="campaign-create-error" role="alert">{error}</p>}
      <div className="evidence-form-actions">
        <button className="campaign-cancel-button" type="button" onClick={onCancel}>Cancelar</button>
        <button className="campaign-submit-button" type="submit" disabled={!file || uploading}>
          {uploading ? 'Subiendo…' : 'Enviar evidencia'}
        </button>
      </div>
    </form>
  )
}

function Dashboard({ onExit }: { onExit: () => void }) {
  const [campaigns, setCampaigns] = useState<CampaignSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [refreshKey, setRefreshKey] = useState(0)
  const [creatingCampaign, setCreatingCampaign] = useState(false)
  const [uploadTarget, setUploadTarget] = useState<{ campaignId: string; milestone: DashboardMilestone } | null>(null)
  const [approvingMilestone, setApprovingMilestone] = useState<string | null>(null)
  const [workflowError, setWorkflowError] = useState<string | null>(null)

  useEffect(() => {
    const controller = new AbortController()

    async function loadCampaigns() {
      setLoading(true)
      setError(null)

      try {
        const response = await fetch('http://localhost:4010/campanas', {
          signal: controller.signal,
        })
        if (!response.ok) throw new Error('No se pudieron cargar las campañas.')

        const data = (await response.json()) as CampaignSummary[]
        setCampaigns(data)
      } catch (loadError) {
        if (!controller.signal.aborted) {
          setError(loadError instanceof Error ? loadError.message : 'Error de conexión.')
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }

    void loadCampaigns()
    return () => controller.abort()
  }, [refreshKey])

  const totalRaised = campaigns.reduce((total, campaign) => total + campaign.recaudado, 0)
  const totalReleased = campaigns.reduce((total, campaign) => total + campaign.liberado, 0)
  const totalInCustody = campaigns.reduce((total, campaign) => total + campaign.retenido, 0)

  async function approveMilestone(campaignId: string, milestone: DashboardMilestone) {
    if (!window.confirm(`¿Aprobar y liberar los fondos del hito “${milestone.titulo}”? Esta acción no se puede deshacer.`)) return

    const key = `${campaignId}:${milestone.n}`
    setApprovingMilestone(key)
    setWorkflowError(null)

    try {
      const response = await fetch(
        `http://localhost:4010/campanas/${campaignId}/hitos/${milestone.n}/aprobacion`,
        { method: 'POST', headers: { 'x-rol': 'verificador' } },
      )
      const result = await response.json() as { error?: string }
      if (!response.ok) throw new Error(result.error ?? 'No se pudo aprobar el hito.')
      setRefreshKey((current) => current + 1)
    } catch (approvalError) {
      setWorkflowError(approvalError instanceof Error ? approvalError.message : 'Error de conexión.')
    } finally {
      setApprovingMilestone(null)
    }
  }

  return (
    <div className="dashboard-shell">
      <aside className="dashboard-sidebar">
        <a className="dashboard-brand" href="#resumen">
          <img src="/semillero.png" alt="" aria-hidden="true" />
          <span><strong>Semillero</strong><small>Admin</small></span>
        </a>
        <nav className="dashboard-nav" aria-label="Navegación del dashboard">
          <a className="dashboard-nav-active" href="#resumen">
            <span className="dashboard-nav-icon" aria-hidden="true">▦</span>Dashboard
          </a>
          <a href="#configuracion">
            <span className="dashboard-nav-icon" aria-hidden="true">⚙</span>Configuración
          </a>
        </nav>
        <div className="dashboard-sidebar-footer">
          <span className="demo-badge">Modo demostración</span>
          <button type="button" className="logout-button" onClick={onExit}>
            Salir
          </button>
        </div>
      </aside>

      <main className="dashboard-main" id="resumen">
        <header className="dashboard-header">
          <span className="dashboard-section-label">Dashboard</span>
        </header>
        {creatingCampaign ? (
          <CampaignCreateForm
            onCancel={() => setCreatingCampaign(false)}
            onCreated={() => {
              setCreatingCampaign(false)
              setRefreshKey((key) => key + 1)
            }}
          />
        ) : (
          <>
        <div className="dashboard-heading">
          <div>
            <h1>Panel de Control de la Organización</h1>
            <p>Administrá contratos individuales, conciliá transferencias bancarias y aprobá tramos de USD 100.</p>
          </div>
          <button className="new-campaign-button" type="button" onClick={() => setCreatingCampaign(true)}>
            <span aria-hidden="true">+</span> Nueva Campaña
          </button>
        </div>

        <section className="dashboard-stats" aria-label="Indicadores generales">
          <article className="stat-item">
            <p>TOTAL RECAUDADO (AUDITADO)</p>
            <strong>{loading ? '…' : error ? '—' : formatoUsd(totalRaised)}</strong>
            <span>100% respaldado en libro público</span>
          </article>
          <article className="stat-item stat-item-released">
            <p>LIBERADO EN HITOS DE $100</p>
            <strong>{loading ? '…' : error ? '—' : formatoUsd(totalReleased)}</strong>
            <span>Con facturas y evidencia aprobada</span>
          </article>
          <article className="stat-item stat-item-custody">
            <p>EN CUSTODIA (ESCROW ACTIVO)</p>
            <strong>{loading ? '…' : error ? '—' : formatoUsd(totalInCustody)}</strong>
            <span>Aguardando rendición del próximo tramo</span>
          </article>
        </section>

        <section className="campaign-list-section" id="campanas-dashboard">
          <div className="campaign-list-heading">
            <div>
              <p className="dashboard-kicker">Actividad</p>
              <h2>Campañas de la comunidad</h2>
            </div>
            <div className="campaign-list-actions">
              {!error && <span>{loading ? 'Cargando' : `${campaigns.length} campañas`}</span>}
              <button
                className="refresh-button"
                type="button"
                onClick={() => setRefreshKey((key) => key + 1)}
                disabled={loading}
                aria-label="Actualizar campañas"
                title="Actualizar campañas"
              >
                <span aria-hidden="true">↻</span>
              </button>
            </div>
          </div>

          {error ? (
            <div className="dashboard-message" role="alert">
              <div>
                <h3>No se pudo conectar con el servicio</h3>
                <p>{error} Comprueba que el API esté activo e inténtalo de nuevo.</p>
              </div>
              <button type="button" className="refresh-button" onClick={() => setRefreshKey((key) => key + 1)}>
                Reintentar
              </button>
            </div>
          ) : loading ? (
            <div className="dashboard-message" role="status">Cargando campañas…</div>
          ) : campaigns.length === 0 ? (
            <div className="dashboard-message">
              <h3>Aún no hay campañas</h3>
              <p>Cuando se publiquen iniciativas, aparecerán aquí.</p>
            </div>
          ) : (
            <div className="campaign-list">
              {campaigns.map((campaign) => {
                const progress = campaign.meta > 0
                  ? Math.min(100, Math.round((campaign.recaudado / campaign.meta) * 100))
                  : 0

                return (
                  <article className="campaign-row" key={campaign.id}>
                    <div className="campaign-row-info">
                      <div>
                        <h3>{campaign.titulo}</h3>
                        <p>{campaign.descripcion || 'Iniciativa comunitaria'}</p>
                      </div>
                      <span className={`campaign-status ${progress === 100 ? 'is-complete' : ''}`}>
                        {progress === 100 ? 'Meta cumplida' : 'En curso'}
                      </span>
                    </div>
                    <div className="campaign-progress-labels">
                      <span>{formatoUsdc(campaign.recaudado)} reunidos</span>
                      <span>Meta {formatoUsdc(campaign.meta)}</span>
                    </div>
                    <div
                      className="campaign-progress-track"
                      role="progressbar"
                      aria-label={`Avance de ${campaign.titulo}`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={progress}
                    >
                      <span style={{ width: `${progress}%` }} />
                    </div>
                    <div className="campaign-milestones">
                      {campaign.hitos.map((milestone) => {
                        const actionKey = `${campaign.id}:${milestone.n}`
                        const canUpload = milestone.estado === 'financiado' || milestone.estado === 'en_revision'

                        return (
                          <div className="campaign-milestone" key={milestone.n}>
                            <div className="campaign-milestone-heading">
                              <div>
                                <h4>Hito {milestone.n + 1} · {milestone.titulo}</h4>
                                <p>{formatoUsdc(milestone.cubierto)} de {formatoUsdc(milestone.monto)}</p>
                              </div>
                              <span className={`milestone-status milestone-status-${milestone.estado}`}>
                                {nombreEstado(milestone.estado)}
                              </span>
                            </div>
                            {milestone.evidencias.length > 0 && (
                              <div className="campaign-evidence-list">
                                {milestone.evidencias.map((evidence) => (
                                  <a href={evidence.url} target="_blank" rel="noreferrer" key={evidence.sha256}>
                                    Ver evidencia · {evidence.nombre}
                                  </a>
                                ))}
                              </div>
                            )}
                            <div className="milestone-action-row">
                              {canUpload && (
                                <button
                                  className="milestone-add-button"
                                  type="button"
                                  onClick={() => {
                                    setWorkflowError(null)
                                    setUploadTarget({ campaignId: campaign.id, milestone })
                                  }}
                                >
                                  {milestone.estado === 'en_revision' ? 'Agregar evidencia' : 'Subir evidencia'}
                                </button>
                              )}
                              {milestone.estado === 'en_revision' && (
                                <button
                                  className="campaign-submit-button"
                                  type="button"
                                  disabled={approvingMilestone === actionKey}
                                  onClick={() => void approveMilestone(campaign.id, milestone)}
                                >
                                  {approvingMilestone === actionKey ? 'Aprobando…' : 'Aprobar y liberar'}
                                </button>
                              )}
                            </div>
                            {workflowError && <p className="campaign-create-error" role="alert">{workflowError}</p>}
                            {uploadTarget?.campaignId === campaign.id && uploadTarget.milestone.n === milestone.n && (
                              <EvidenceUploadForm
                                campaignId={campaign.id}
                                milestone={milestone}
                                onCancel={() => setUploadTarget(null)}
                                onUploaded={() => {
                                  setUploadTarget(null)
                                  setRefreshKey((current) => current + 1)
                                }}
                              />
                            )}
                          </div>
                        )
                      })}
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </section>
          </>
        )}

        <span className="dashboard-settings-anchor" id="configuracion" />
      </main>
    </div>
  )
}

function PublicLedgerScreen({ onBack }: { onBack: () => void }) {
  const [campaigns, setCampaigns] = useState<LedgerCampaign[]>([])
  const [loadingLedger, setLoadingLedger] = useState(true)
  const [ledgerError, setLedgerError] = useState<string | null>(null)
  const [receiptCode, setReceiptCode] = useState('')
  const [checkingReceipt, setCheckingReceipt] = useState(false)
  const [receiptError, setReceiptError] = useState<string | null>(null)
  const [verification, setVerification] = useState<ReceiptVerification | null>(null)

  useEffect(() => {
    const controller = new AbortController()

    async function loadLedger() {
      setLoadingLedger(true)
      setLedgerError(null)

      try {
        const response = await fetch('http://localhost:4010/campanas', {
          signal: controller.signal,
        })
        if (!response.ok) throw new Error('No se pudo cargar el libro público.')
        const summaries = (await response.json()) as Array<Pick<CampaignSummary, 'id'>>
        const details = await Promise.all(summaries.map(async ({ id }) => {
          const detailResponse = await fetch(`http://localhost:4010/campanas/${id}`, {
            signal: controller.signal,
          })
          if (!detailResponse.ok) throw new Error('No se pudieron cargar las entradas del libro.')
          return await detailResponse.json() as LedgerCampaign
        }))
        setCampaigns(details)
      } catch (loadError) {
        if (!controller.signal.aborted) {
          setLedgerError(loadError instanceof Error ? loadError.message : 'Error de conexión.')
        }
      } finally {
        if (!controller.signal.aborted) setLoadingLedger(false)
      }
    }

    void loadLedger()
    return () => controller.abort()
  }, [])

  async function handleReceiptSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setCheckingReceipt(true)
    setReceiptError(null)
    setVerification(null)

    try {
      const response = await fetch('http://localhost:4010/aportes/verificar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ codigo: receiptCode.trim() }),
      })
      const data = await response.json() as ReceiptVerification & { error?: string }
      if (!response.ok) throw new Error(data.error ?? 'No encontramos ese aporte.')
      setVerification(data)
    } catch (searchError) {
      setReceiptError(searchError instanceof Error ? searchError.message : 'Error de conexión.')
    } finally {
      setCheckingReceipt(false)
    }
  }

  const entries = campaigns.flatMap((campaign) => campaign.aportes.map((aporte) => ({
    ...aporte,
    campana: campaign.titulo,
    hitos: aporte.reparto.map((tramo) => campaign.hitos[tramo.hito]?.titulo ?? `Hito ${tramo.hito + 1}`),
  }))).sort((a, b) => b.fecha.localeCompare(a.fecha))

  const exits = campaigns.flatMap((campaign) => campaign.hitos.flatMap((hito) =>
    hito.liberacion ? [{
      campana: campaign.titulo,
      titulo: hito.titulo,
      fecha: hito.liberacion.fecha,
      montoCop: (hito.liberacion.recibido ?? hito.liberacion.monto) * campaign.copPorUsd,
      evidencias: hito.evidencias,
    }] : [],
  )).sort((a, b) => b.fecha.localeCompare(a.fecha))

  return (
    <main className="public-ledger-page">
      <header className="public-ledger-header">
        <a className="public-ledger-brand" href="#inicio" onClick={(event) => {
          event.preventDefault()
          onBack()
        }}>
          <img src="/semillero.png" alt="" aria-hidden="true" />
          <span>Semillero de metas</span>
        </a>
        <button className="public-ledger-back" type="button" onClick={onBack}>
          <span aria-hidden="true">←</span> Volver
        </button>
      </header>

      <div className="public-ledger-content">
        <div className="public-ledger-title">
          <div>
            <p className="dashboard-kicker">Transparencia abierta</p>
            <h1>Libro público</h1>
          </div>
          <span className="anonymous-badge">Anónimo</span>
        </div>

        <section className="verify-panel" aria-labelledby="verify-title">
          <div className="verify-panel-heading">
            <div>
              <p className="dashboard-kicker">Seguimiento de aportes</p>
              <h2 id="verify-title">Verificar aporte</h2>
            </div>
          </div>
          <form className="verify-form" onSubmit={handleReceiptSearch}>
            <label htmlFor="receipt-code">Código del recibo</label>
            <div className="verify-input-row">
              <input
                id="receipt-code"
                value={receiptCode}
                onChange={(event) => setReceiptCode(event.target.value)}
                placeholder="Ej. NEQUI-48213377-K7Q2M9XWAB"
                autoComplete="off"
                required
              />
              <button type="submit" disabled={checkingReceipt}>
                {checkingReceipt ? 'Buscando…' : 'Buscar'}
              </button>
            </div>
          </form>

          {receiptError && <p className="receipt-error" role="alert">{receiptError}</p>}

          {verification && (
            <div className="receipt-result" role="status">
              <div className="receipt-pills">
                <span className="receipt-found">Encontrado</span>
                <span>{formatoCop(verification.aporte.montoCop)}</span>
                <span>{verification.aporte.medio}</span>
                {verification.destino.map((destino) => (
                  <span key={destino.hito}>Hito {destino.hito + 1} · {nombreEstado(destino.estado)}</span>
                ))}
              </div>
              <p className="receipt-campaign">{verification.campana.titulo}</p>
              <div className="receipt-links">
                <a href="#entradas">Libro <span aria-hidden="true">↘</span></a>
                <a href="#salidas">Evidencia <span aria-hidden="true">↘</span></a>
              </div>
              <DonorImpact
                campaignId={verification.campana.id}
                milestones={verification.destino.map((destino) => destino.hito)}
                amountCop={verification.aporte.montoCop}
              />
            </div>
          )}
        </section>

        <section className="ledger-section" id="entradas" aria-labelledby="entries-title">
          <div className="ledger-section-heading">
            <h2 id="entries-title">Entradas</h2>
            <span>{entries.length} aportes</span>
          </div>
          {loadingLedger ? (
            <div className="ledger-empty" role="status">Cargando entradas…</div>
          ) : ledgerError ? (
            <div className="ledger-empty" role="alert">{ledgerError}</div>
          ) : entries.length === 0 ? (
            <div className="ledger-empty">Todavía no hay aportes registrados.</div>
          ) : (
            <div className="ledger-table-wrap">
              <table className="ledger-table">
                <thead><tr><th>Aporte</th><th>Medio</th><th>Fecha</th><th>Hito</th><th>Monto</th></tr></thead>
                <tbody>
                  {entries.map((entry) => (
                    <tr key={entry.compromiso}>
                      <td><span className="ledger-code">{entry.compromiso.slice(0, 4)}…{entry.compromiso.slice(-2)}</span><small>{entry.campana}</small></td>
                      <td>{entry.medio}</td>
                      <td>{formatoFecha(entry.fecha)}</td>
                      <td>{entry.hitos.map((hito, index) => <span className="ledger-subvalue" key={`${hito}-${index}`}>{hito}</span>)}</td>
                      <td className="ledger-amount">{formatoCop(entry.montoCop)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="ledger-section" id="salidas" aria-labelledby="exits-title">
          <div className="ledger-section-heading">
            <h2 id="exits-title">Salidas</h2>
            <span>{exits.length} liberaciones</span>
          </div>
          {loadingLedger ? (
            <div className="ledger-empty" role="status">Cargando liberaciones…</div>
          ) : ledgerError ? (
            <div className="ledger-empty" role="alert">{ledgerError}</div>
          ) : exits.length === 0 ? (
            <div className="ledger-empty">Todavía no hay fondos liberados.</div>
          ) : (
            <div className="ledger-table-wrap">
              <table className="ledger-table">
                <thead><tr><th>Pago a la fundación</th><th>Evidencia</th><th>Fecha</th><th>Monto recibido</th></tr></thead>
                <tbody>
                  {exits.map((exit, index) => (
                    <tr key={`${exit.campana}-${exit.titulo}-${exit.fecha}-${index}`}>
                      <td><span className="ledger-code">{exit.titulo}</span><small>{exit.campana}</small></td>
                      <td>
                        {exit.evidencias.length ? exit.evidencias.map((evidencia) => (
                          <a className="evidence-link" href={evidencia.url} target="_blank" rel="noreferrer" key={evidencia.sha256}>
                            {evidencia.sha256.slice(0, 4)}…{evidencia.sha256.slice(-4)}
                          </a>
                        )) : <span className="ledger-subvalue">Sin evidencia enlazada</span>}
                      </td>
                      <td>{formatoFecha(exit.fecha)}</td>
                      <td className="ledger-amount">{formatoCop(exit.montoCop)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </main>
  )
}

function App() {
  const [screen, setScreen] = useState<Screen>('home')

  function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setScreen('dashboard')
  }

  if (screen === 'login') {
    return <LoginScreen onBack={() => setScreen('home')} onSubmit={handleLogin} />
  }

  if (screen === 'dashboard') {
    return <Dashboard onExit={() => setScreen('home')} />
  }

  if (screen === 'public-ledger') {
    return <PublicLedgerScreen onBack={() => setScreen('home')} />
  }

  return (
    <div className="site-shell" id="inicio">
      <header className="topbar">
        <a className="brand" href="#inicio" aria-label="Semillero de metas, inicio">
          <img src="/semillero.png" alt="" aria-hidden="true" />
          <span>Semillero de metas</span>
        </a>
        <nav aria-label="Navegacion principal" className="main-nav">
          <a href="#quienes">Quiénes somos</a>
          <a href="#campanas">Campañas</a>
          <a href="#transparencia">Transparencia</a>
          <a href="#contacto">Contacto</a>
        </nav>
        <button className="login-button" type="button" onClick={() => setScreen('login')}>
          Entrar
        </button>
      </header>

      <main>
        <section className="hero" aria-labelledby="hero-title">
          <div className="hero-photo" aria-hidden="true" />
          <div className="hero-content">
            <div className="hero-copy">
              <p className="eyebrow">La Calera, Cundinamarca · Fundación desde 2021</p>
              <h1 id="hero-title">
                En La Calera sembramos amor, curiosidad y <span>futuro, niño a niño.</span>
              </h1>
            </div>
            <ul className="hero-impact" aria-label="Nuestro impacto">
              <li className="hero-impact-item">
                <svg className="hero-impact-icon" viewBox="0 0 24 24" aria-hidden="true">
                  <circle cx="9" cy="8" r="3" />
                  <path d="M3 20v-1a6 6 0 0 1 12 0v1M16 5.2a3 3 0 0 1 0 5.6M18 14a5 5 0 0 1 3 4.6V20" />
                </svg>
                <div><strong>600</strong><span>Niños acompañados a hoy</span></div>
              </li>
              <li className="hero-impact-item">
                <svg className="hero-impact-icon" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="m3 10 9-7 9 7v10h-6v-6H9v6H3z" />
                </svg>
                <div><strong>90</strong><span>Familias en el programa</span></div>
              </li>
              <li className="hero-impact-item">
                <svg className="hero-impact-icon" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12 21s-7-4.4-9.2-8.3C.7 8.8 3.2 5 7 5c2 0 4 1.3 5 3 1-1.7 3-3 5-3 3.8 0 6.3 3.8 4.2 7.7C19 16.6 12 21 12 21z" />
                </svg>
                <div><strong>5</strong><span>Voluntarios activos</span></div>
              </li>
              <li className="hero-impact-item">
                <svg className="hero-impact-icon" viewBox="0 0 24 24" aria-hidden="true">
                  <circle cx="12" cy="12" r="9" />
                  <path d="M12 7v5l3 2" />
                </svg>
                <div><strong>8</strong><span>Años sirviendo</span></div>
              </li>
            </ul>
            <div className="hero-actions">
              <div className="hero-buttons">
                <a className="donate-button" href="#campanas">
                  Donar ahora <span aria-hidden="true">↗</span>
                </a>
                <a
                  className="public-ledger-button"
                  href="#libro-publico"
                  onClick={(event) => {
                    event.preventDefault()
                    setScreen('public-ledger')
                  }}
                >
                  Explorar libro público
                </a>
              </div>
              <p>Tu aporte impulsa una meta concreta.</p>
            </div>
          </div>
          <ActiveCampaigns />
        </section>

        <section className="weekly-section" id="quienes">
          <div className="weekly-intro">
            <p className="eyebrow">Quiénes somos</p>
            <h2>
              Sembramos amor, cultivamos oportunidades y acompañamos a cada niño a
              descubrir todo lo que puede llegar a ser.
            </h2>
          </div>

          <div className="weekly-content">
            <div className="weekly-heading">
              <div>
                <p className="eyebrow">Una semana llena de posibilidades</p>
                <h3>Qué hacemos cada semana</h3>
              </div>
            </div>

            <div className="program-grid">
              <article className="program-card">
                <div className="program-card-top">
                  <span className="program-icon program-icon-emotional" aria-hidden="true">
                    <svg viewBox="0 0 24 24">
                      <path d="M12 20s-7-4.4-9.2-8.3C.7 8.8 3.2 5 7 5c2 0 4 1.3 5 3 1-1.7 3-3 5-3 3.8 0 6.3 3.8 4.2 7.7C19 15.6 12 20 12 20z" />
                      <path d="M3 21h5l3-2h5l5-4-1-2-5 2h-4" />
                    </svg>
                  </span>
                  <span className="program-number">01 / BIENESTAR</span>
                </div>
                <h4>Acompañamiento emocional</h4>
                <p>
                  Creamos espacios seguros para expresar emociones, fortalecer la confianza
                  y desarrollar habilidades socioemocionales desde la primera infancia.
                </p>
              </article>

              <article className="program-card">
                <div className="program-card-top">
                  <span className="program-icon program-icon-exploration" aria-hidden="true">
                    <svg viewBox="0 0 24 24">
                      <circle cx="12" cy="4" r="2" />
                      <path d="m9 8-3 2-2 5m5-7 3 2 3 1 2 4m-8-7-1 6 3 2 1 6m-4-8-4 5-1 3m10-8-1 5 3 3" />
                    </svg>
                  </span>
                  <span className="program-number">02 / DESCUBRIMIENTO</span>
                </div>
                <h4>Exploración y curiosidad</h4>
                <p>
                  Jugamos, observamos y hacemos preguntas para descubrir el entorno. Cada
                  experiencia se convierte en una oportunidad para aprender con curiosidad.
                </p>
              </article>

              <article className="program-card">
                <div className="program-card-top">
                  <span className="program-icon program-icon-reading" aria-hidden="true">
                    <svg viewBox="0 0 24 24">
                      <path d="M12 6C9 4 5 4 2 5v14c3-1 7-1 10 1m0-14c3-2 7-2 10-1v14c-3-1-7-1-10 1m0-14v14" />
                    </svg>
                  </span>
                  <span className="program-number">03 / APRENDIZAJE</span>
                </div>
                <h4>Refuerzo escolar y lectura</h4>
                <p>
                  Biblioteca abierta y acompañamiento de tareas de lunes a jueves, con
                  voluntarios que respetan el ritmo de cada niño.
                </p>
              </article>
            </div>
          </div>
        </section>

        <section className="campaign-section" id="campanas">
          <div>
            <p className="eyebrow">Participa</p>
            <h2>Una meta empieza con alguien que cree en ella.</h2>
          </div>
          <p>
            Descubre iniciativas de la comunidad y aporta cuando encuentres una
            causa que te mueva.
          </p>
        </section>

        <CampaignDonations onOpenLedger={() => setScreen('public-ledger')} />

        <section className="transparency-section" id="transparencia">
          <span className="transparency-mark" aria-hidden="true">01</span>
          <div>
            <p className="eyebrow">Transparencia desde el inicio</p>
            <h2>El aporte se libera cuando la meta se cumple.</h2>
            <p>
              Si el objetivo no se alcanza, las contribuciones regresan a sus
              colaboradores. Así, cada persona sabe cómo se protege su apoyo.
            </p>
          </div>
        </section>
      </main>

      <footer id="contacto" className="site-footer">
        <div className="footer-content">
          <div className="footer-identity">
            <a className="brand footer-brand" href="#inicio">
              <img src="/semillero.png" alt="" aria-hidden="true" />
              <span>Semillero de metas</span>
            </a>
            <p>Aportes con propósito, metas claras y resultados que crecen en comunidad.</p>
          </div>
          <nav className="footer-links" aria-label="Fundación">
            <h2>FUNDACIÓN</h2>
            <a href="#quienes">Quiénes somos</a>
            <a href="#quienes">Qué hacemos</a>
            <a href="#quienes">La Calera, Cundinamarca</a>
          </nav>
          <nav className="footer-links" aria-label="Participa">
            <h2>PARTICIPA</h2>
            <a href="#campanas">Conoce las campañas</a>
            <a href="#campanas">Aporta a una meta</a>
          </nav>
          <nav className="footer-links" aria-label="Transparencia">
            <h2>TRANSPARENCIA</h2>
            <a href="#transparencia">Cómo protegemos tu aporte</a>
            <a
              href="#libro-publico"
              onClick={(event) => {
                event.preventDefault()
                setScreen('public-ledger')
              }}
            >
              Consultar libro público
            </a>
          </nav>
        </div>
        <div className="footer-wordmark" aria-hidden="true">
          <span>SEMILLERO</span><span>DE METAS</span>
        </div>
        <div className="footer-bottom">
          <span>Fundación Semillas de Amor</span>
        </div>
      </footer>
    </div>
  )
}

export default App
