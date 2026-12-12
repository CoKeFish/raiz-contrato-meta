function App() {
  return (
    <div className="flex min-h-screen flex-col bg-stone-50 px-6 py-6 text-stone-950 sm:px-10">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between border-b border-stone-300 pb-5">
        <a href="#inicio" className="flex items-center gap-3 font-semibold">
          <img
            src="/semillero.jpg"
            alt=""
            aria-hidden="true"
            className="size-11 rounded-lg object-contain"
          />
          <span>Semillero de metas</span>
        </a>
        <nav
          aria-label="Navegacion principal"
          className="hidden gap-6 text-sm text-stone-600 sm:flex"
        >
          <a className="transition-colors hover:text-stone-950" href="#inicio">
            Inicio
          </a>
          <a className="transition-colors hover:text-stone-950" href="#metas">
            El proyecto
          </a>
        </nav>
      </header>
      <main id="inicio" className="mx-auto w-full max-w-5xl flex-1">
        <section className="py-24 sm:py-32">
          <p className="mb-5 text-sm font-semibold uppercase tracking-[0.16em] text-emerald-800">
            Donaciones con proposito
          </p>
          <h1
            id="metas"
            className="max-w-3xl text-5xl font-semibold leading-tight sm:text-7xl"
          >
            Una meta cumplida libera el aporte.
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-8 text-stone-600">
            Frontend React y Tailwind listo para conectar con el contrato de
            metas.
          </p>
        </section>
      </main>
      <footer className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-x-6 gap-y-4 border-t border-stone-300 pt-5 text-sm">
        <a href="#inicio" className="flex items-center gap-3 font-semibold">
          <img
            src="/semillero.jpg"
            alt=""
            aria-hidden="true"
            className="size-9 rounded-lg object-contain"
          />
          <span>Semillero de metas</span>
        </a>
        <span className="text-stone-600">Donaciones con proposito</span>
      </footer>
    </div>
  )
}

export default App
