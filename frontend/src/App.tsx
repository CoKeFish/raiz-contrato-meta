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
  hitosLiberados: number
}

const formatoUsdc = (monto: number) =>
  `${new Intl.NumberFormat('es-CO', { maximumFractionDigits: 2 }).format(monto)} USDC`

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
  const completedMilestones = campaigns.reduce(
    (total, campaign) => total + campaign.hitosLiberados,
    0,
  )

  return (
    <div className="dashboard-shell">
      <header className="dashboard-header">
        <a className="dashboard-brand" href="#resumen">
          <img src="/semillero.png" alt="" aria-hidden="true" />
          <span>Semillero de metas</span>
        </a>
        <nav className="dashboard-nav" aria-label="Navegación del dashboard">
          <a className="dashboard-nav-active" href="#resumen">Resumen</a>
          <a href="#campanas-dashboard">Campañas</a>
        </nav>
        <div className="dashboard-account">
          <span className="demo-badge">Modo demostración</span>
          <button type="button" className="logout-button" onClick={onExit}>
            Salir
          </button>
        </div>
      </header>

      <main className="dashboard-main" id="resumen">
        <div className="dashboard-heading">
          <div>
            <p className="dashboard-kicker">Espacio de gestión</p>
            <h1>Resumen</h1>
            <p>Un vistazo a las metas y aportes de la comunidad.</p>
          </div>
          <button
            className="refresh-button"
            type="button"
            onClick={() => setRefreshKey((key) => key + 1)}
            disabled={loading}
          >
            <span aria-hidden="true">↻</span> Actualizar
          </button>
        </div>

        <section className="dashboard-stats" aria-label="Indicadores generales">
          <article className="stat-item">
            <p>Campañas</p>
            <strong>{loading ? '…' : error ? '—' : campaigns.length}</strong>
            <span>Iniciativas registradas</span>
          </article>
          <article className="stat-item">
            <p>Aportes reunidos</p>
            <strong>{loading ? '…' : error ? '—' : formatoUsdc(totalRaised)}</strong>
            <span>En todas las campañas</span>
          </article>
          <article className="stat-item">
            <p>Hitos liberados</p>
            <strong>{loading ? '…' : error ? '—' : completedMilestones}</strong>
            <span>Metas verificadas</span>
          </article>
        </section>

        <section className="campaign-list-section" id="campanas-dashboard">
          <div className="campaign-list-heading">
            <div>
              <p className="dashboard-kicker">Actividad</p>
              <h2>Campañas de la comunidad</h2>
            </div>
            {!error && <span>{loading ? 'Cargando' : `${campaigns.length} campañas`}</span>}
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
              <p className="eyebrow">Aportes que llegan a destino</p>
              <h1 id="hero-title">
                Una comunidad fuerte crea <span>un futuro mejor.</span>
              </h1>
              <p className="hero-description">
                Conectamos personas con metas que transforman su comunidad, con
                cada aporte protegido hasta que el objetivo se cumple.
              </p>
            </div>
            <div className="hero-actions">
              <a className="donate-button" href="#campanas">
                Donar ahora <span aria-hidden="true">↗</span>
              </a>
              <p>Tu aporte impulsa una meta concreta.</p>
            </div>
          </div>
        </section>

        <section className="intro-section" id="quienes">
          <p className="eyebrow">Crecer en comunidad</p>
          <h2>Las buenas ideas merecen llegar más lejos.</h2>
          <p>
            Semillero de metas acerca a quienes quieren ayudar con proyectos locales que
            necesitan apoyo para dar el siguiente paso.
          </p>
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
