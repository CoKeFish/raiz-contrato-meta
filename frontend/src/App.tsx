import { useState, type FormEvent } from 'react'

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

function DashboardPlaceholder({ onExit }: { onExit: () => void }) {
  return (
    <main className="auth-screen" aria-labelledby="welcome-title">
      <section className="auth-layout auth-layout-success">
        <div className="auth-content auth-success">
          <a className="auth-brand" href="#inicio" onClick={onExit}>
            <img src="/semillero.png" alt="" aria-hidden="true" />
            <span>Semillero de metas</span>
          </a>
          <p className="auth-eyebrow">Acceso de demostración</p>
          <h1 id="welcome-title">Sesión iniciada</h1>
          <p>El acceso funcionó. Tu espacio personal estará disponible próximamente.</p>
          <button className="auth-back" type="button" onClick={onExit}>
            Volver al inicio
          </button>
        </div>
      </section>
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
    return <DashboardPlaceholder onExit={() => setScreen('home')} />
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
