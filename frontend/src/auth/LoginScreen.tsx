import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useLogin, type User } from '@privy-io/react-auth'
import { acortarDireccion, useSesionStellar } from './sesion.ts'

function textoError(error: unknown) {
  const bruto = (error instanceof Error ? error.message : typeof error === 'string' ? error : '').toLowerCase()
  if (bruto.includes('exited') || bruto.includes('closed')) return ''
  if (bruto.includes('allowlist')) return 'Ese correo no está habilitado en la aplicación de Privy.'
  if (bruto.includes('app id') || bruto.includes('app_id')) return 'El identificador de Privy no es válido.'
  if (bruto.includes('rate') || bruto.includes('too many')) return 'Demasiados intentos. Espera un momento y vuelve a intentarlo.'
  if (bruto.includes('network') || bruto.includes('failed to fetch')) return 'No hay conexión con Privy. Revisa tu red.'
  return 'No se pudo completar el acceso. Inténtalo de nuevo.'
}

function MarcoAcceso({
  onBack,
  children,
}: {
  onBack: () => void
  children: ReactNode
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
            {children}
          </div>
        </div>
      </section>
    </main>
  )
}

function AccesoPrivy({
  onBack,
  onEnter,
}: {
  onBack: () => void
  onEnter: () => void
}) {
  const sesion = useSesionStellar()
  const asegurar = useRef(sesion.asegurarWallet)
  const entrar = useRef(onEnter)
  const [correo, setCorreo] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pendiente, setPendiente] = useState(false)

  useEffect(() => {
    asegurar.current = sesion.asegurarWallet
    entrar.current = onEnter
  }, [onEnter, sesion.asegurarWallet])

  async function terminar(usuario?: User | null) {
    setPendiente(true)
    setError(null)
    try {
      await asegurar.current(usuario)
      entrar.current()
    } catch (fallo) {
      setError(fallo instanceof Error && fallo.message.startsWith('Inicia sesión')
        ? fallo.message
        : 'No se pudo crear la cuenta de Stellar. Inténtalo de nuevo.')
      setPendiente(false)
    }
  }

  const { login } = useLogin({
    onComplete: ({ user, wasAlreadyAuthenticated }) => {
      if (wasAlreadyAuthenticated) return
      void terminar(user)
    },
    onError: (fallo) => {
      const mensaje = textoError(fallo)
      setError(mensaje || null)
      setPendiente(false)
    },
  })

  function enviarCorreo(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    login({ prefill: { type: 'email', value: correo.trim() } })
  }

  if (!sesion.listo) {
    return (
      <MarcoAcceso onBack={onBack}>
        <p className="auth-eyebrow">Bienvenido de vuelta</p>
        <h2 id="login-title">Inicia sesión</h2>
        <p className="auth-intro">Preparando el acceso…</p>
      </MarcoAcceso>
    )
  }

  if (sesion.autenticado) {
    return (
      <MarcoAcceso onBack={onBack}>
        <p className="auth-eyebrow">Bienvenido de vuelta</p>
        <h2 id="login-title">Sesión iniciada</h2>
        <p className="auth-intro">
          {sesion.correo ? `Entraste como ${sesion.correo}.` : 'Tu sesión de Privy sigue activa.'}
          {' '}La cuenta de Stellar queda lista para continuar.
        </p>
        {sesion.direccion ? (
          <p className="auth-note">Cuenta Stellar: {acortarDireccion(sesion.direccion)}</p>
        ) : null}
        {error ? <p className="auth-error" role="alert">{error}</p> : null}
        <button className="auth-submit" type="button" disabled={pendiente} onClick={() => void terminar()}>
          {pendiente ? 'Creando cuenta…' : 'Continuar al panel'}
        </button>
        <button className="auth-link" type="button" disabled={pendiente} onClick={() => void sesion.salir()}>
          Usar otro correo
        </button>
      </MarcoAcceso>
    )
  }

  return (
    <MarcoAcceso onBack={onBack}>
      <p className="auth-eyebrow">Bienvenido de vuelta</p>
      <h2 id="login-title">Inicia sesión</h2>
      <p className="auth-intro">Ingresa tu correo para continuar.</p>
      <form className="auth-form" onSubmit={enviarCorreo}>
        <label htmlFor="login-email">Correo electrónico</label>
        <input
          id="login-email"
          name="email"
          type="email"
          autoComplete="username"
          placeholder="nombre@correo.com"
          value={correo}
          onChange={(event) => setCorreo(event.target.value)}
          required
          disabled={pendiente}
        />
        {error ? <p className="auth-error" role="alert">{error}</p> : null}
        <button className="auth-submit" type="submit" disabled={pendiente}>
          {pendiente ? 'Creando cuenta…' : 'Entrar'}
        </button>
      </form>
    </MarcoAcceso>
  )
}

export function LoginScreen({
  onBack,
  onEnter,
}: {
  onBack: () => void
  onEnter: () => void
}) {
  const sesion = useSesionStellar()

  if (!sesion.configurado) {
    return (
      <MarcoAcceso onBack={onBack}>
        <p className="auth-eyebrow">Bienvenido de vuelta</p>
        <h2 id="login-title">Inicia sesión</h2>
        <p className="auth-intro">El acceso con Privy todavía no tiene el identificador de la aplicación.</p>
        <p className="auth-error" role="alert">
          Crea <code>frontend/.env</code> con <code>VITE_PRIVY_APP_ID</code> (el App ID de dashboard.privy.io)
          y activa el login por correo. Después reinicia el servidor.
        </p>
      </MarcoAcceso>
    )
  }

  return <AccesoPrivy onBack={onBack} onEnter={onEnter} />
}
