import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { PrivyProvider, usePrivy, type User } from '@privy-io/react-auth'
import { useCreateWallet } from '@privy-io/react-auth/extended-chains'
import { SesionContext, direccionStellar, sinPrivy, type SesionStellar } from './sesion.ts'

const appId = typeof import.meta.env.VITE_PRIVY_APP_ID === 'string'
  ? import.meta.env.VITE_PRIVY_APP_ID.trim()
  : ''

function PuenteSesion({ children }: { children: ReactNode }) {
  const { ready, authenticated, user, logout } = usePrivy()
  const { createWallet } = useCreateWallet()
  const usuario = useRef(user)
  const creacion = useRef<Promise<string> | null>(null)
  const [direccionCreada, setDireccionCreada] = useState<string | null>(null)

  useEffect(() => {
    usuario.current = user
  }, [user])

  const asegurarWallet = useCallback(async (cuenta?: User | null) => {
    const actual = cuenta === undefined ? usuario.current : cuenta
    if (!actual) throw new Error('Inicia sesión para crear la cuenta de Stellar.')

    const existente = direccionStellar(actual)
    if (existente) {
      setDireccionCreada(existente)
      return existente
    }

    if (!creacion.current) {
      creacion.current = createWallet({ chainType: 'stellar' })
        .then(({ wallet }) => {
          setDireccionCreada(wallet.address)
          return wallet.address
        })
        .finally(() => {
          creacion.current = null
        })
    }

    return creacion.current
  }, [createWallet])

  const salir = useCallback(async () => {
    setDireccionCreada(null)
    await logout()
  }, [logout])

  const sesion = useMemo<SesionStellar>(() => ({
    configurado: true,
    listo: ready,
    autenticado: authenticated,
    direccion: direccionStellar(user) ?? direccionCreada,
    correo: user?.email?.address ?? null,
    asegurarWallet,
    salir,
  }), [ready, authenticated, user, direccionCreada, asegurarWallet, salir])

  return <SesionContext.Provider value={sesion}>{children}</SesionContext.Provider>
}

export function PrivyRoot({ children }: { children: ReactNode }) {
  if (!appId) {
    return <SesionContext.Provider value={sinPrivy}>{children}</SesionContext.Provider>
  }

  return (
    <PrivyProvider
      appId={appId}
      config={{
        loginMethods: ['email'],
        appearance: {
          theme: 'light',
          accentColor: '#e77e42',
          landingHeader: 'Inicia sesión',
          loginMessage: 'Entra con tu correo para usar tu cuenta de Stellar.',
        },
        embeddedWallets: {
          showWalletUIs: false,
        },
      }}
    >
      <PuenteSesion>{children}</PuenteSesion>
    </PrivyProvider>
  )
}
