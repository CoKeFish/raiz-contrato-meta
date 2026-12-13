function App() {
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
        <button className="login-button" type="button">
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
