import { useEffect, useState, type FormEvent } from 'react'

type Screen = 'home' | 'login' | 'dashboard'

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

type CampaignSummary = {
  id: string
  titulo: string
  descripcion: string
  meta: number
  recaudado: number
  liberado: number
  retenido: number
  hitosLiberados: number
}

const formatoUsdc = (monto: number) =>
  `${new Intl.NumberFormat('es-CO', { maximumFractionDigits: 2 }).format(monto)} USDC`

const formatoUsd = (monto: number) =>
  `USD ${new Intl.NumberFormat('es-CO', { maximumFractionDigits: 2 }).format(monto)}`

function Dashboard({ onExit }: { onExit: () => void }) {
  const [campaigns, setCampaigns] = useState<CampaignSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [refreshKey, setRefreshKey] = useState(0)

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
        <div className="dashboard-heading">
          <div>
            <h1>Panel de Control de la Organización</h1>
            <p>Administrá contratos individuales, conciliá transferencias bancarias y aprobá tramos de USD 100.</p>
          </div>
          <a className="new-campaign-button" href="#campanas-dashboard">
            <span aria-hidden="true">+</span> Nueva Campaña
          </a>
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
                  </article>
                )
              })}
            </div>
          )}
        </section>

        <span className="dashboard-settings-anchor" id="configuracion" />
      </main>
    </div>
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
                  href="http://localhost:4010/campanas"
                  target="_blank"
                  rel="noreferrer"
                >
                  Explorar libro público
                </a>
              </div>
              <p>Tu aporte impulsa una meta concreta.</p>
            </div>
          </div>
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
        <a className="brand" href="#inicio">
          <img src="/semillero.png" alt="" aria-hidden="true" />
          <span>Semillero de metas</span>
        </a>
        <p>Las metas que nos unen.</p>
        <a href="#campanas">Hablemos de tu iniciativa <span aria-hidden="true">↗</span></a>
      </footer>
    </div>
  )
}

export default App
