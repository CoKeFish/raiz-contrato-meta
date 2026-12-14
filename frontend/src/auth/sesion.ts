import { createContext, useContext } from 'react'
import type { LinkedAccountWithMetadata, User, WalletWithMetadata } from '@privy-io/react-auth'

function esWalletStellar(cuenta: LinkedAccountWithMetadata): cuenta is WalletWithMetadata {
  return cuenta.type === 'wallet' && cuenta.chainType === 'stellar'
}

export function direccionStellar(usuario: User | null | undefined) {
  return usuario?.linkedAccounts.find(esWalletStellar)?.address ?? null
}

export function acortarDireccion(direccion: string) {
  if (direccion.length <= 12) return direccion
  return `${direccion.slice(0, 4)}…${direccion.slice(-4)}`
}

export type SesionStellar = {
  configurado: boolean
  listo: boolean
  autenticado: boolean
  direccion: string | null
  correo: string | null
  asegurarWallet: (usuario?: User | null) => Promise<string>
  salir: () => Promise<void>
}

export const SesionContext = createContext<SesionStellar | null>(null)

export const sinPrivy: SesionStellar = {
  configurado: false,
  listo: true,
  autenticado: false,
  direccion: null,
  correo: null,
  asegurarWallet: async () => {
    throw new Error('Falta VITE_PRIVY_APP_ID.')
  },
  salir: async () => {},
}

export function useSesionStellar() {
  const sesion = useContext(SesionContext)
  if (!sesion) throw new Error('La sesión de Stellar no está disponible.')
  return sesion
}
