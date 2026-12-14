// Lo que el flujo de donación le pide al servicio. Las rutas están en api/README.md.

export const API_URL =
  (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/+$/, '') ?? 'http://localhost:4010'

export type MilestoneState = 'pendiente' | 'recaudando' | 'financiado' | 'en_revision' | 'liberado'

/** Archivo con el que la fundación demuestra una meta: factura, foto o PDF. */
export type PublicEvidence = {
  sha256: string
  nombre: string
  tipo: string
  nota: string
  fecha: string
  url: string
}

export type PublicMilestone = {
  n: number
  titulo: string
  monto: number
  cubierto: number
  estado: MilestoneState
  evidencias: PublicEvidence[]
  liberacion: { monto: number; fecha: string; enlaceLiberacion: string | null } | null
}

export type PublicCampaign = {
  id: string
  titulo: string
  descripcion: string
  meta: number
  recaudado: number
  copPorUsd: number
  /** `escala`: fracción de cada USDC que esta campaña mueve de verdad en la red (ausente = todo). */
  escrow: { enlace: string | null; escala?: number }
  hitos: PublicMilestone[]
}

export type ServiceStatus = { medios: string[]; copPorUsd: number }

export type DonationReceipt = {
  codigo: string
  aviso: string
  aporte: {
    monto: number
    montoCop: number
    medio: string
    reparto: Array<{ hito: number; monto: number }>
    enlace: string | null
  }
  correo: { enviado: boolean; motivo?: string }
}

export const SHARE_NETWORKS = ['whatsapp', 'x', 'facebook', 'telegram', 'linkedin', 'correo'] as const
export type ShareNetwork = (typeof SHARE_NETWORKS)[number]
export type ShareMoment = 'campana' | 'aporte' | 'hito'
export type ShareLinks = { titulo: string; texto: string; url: string; redes: Record<ShareNetwork, string> }

/** Un rechazo del servicio, con el mensaje que ya viene listo para mostrar. */
export class ApiError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${API_URL}${path}`, init)
  } catch {
    throw new ApiError(0, 'No se pudo conectar con el servicio.')
  }
  const data = await response.json().catch(() => null) as { error?: string } | null
  if (!response.ok) {
    throw new ApiError(response.status, data?.error ?? 'El servicio no pudo completar la operación.')
  }
  return data as T
}

export const getCampaigns = (signal?: AbortSignal) => request<PublicCampaign[]>('/campanas', { signal })

export const getCampaign = (campaignId: string, signal?: AbortSignal) =>
  request<PublicCampaign>(`/campanas/${campaignId}`, { signal })

export const getStatus = (signal?: AbortSignal) => request<ServiceStatus>('/estado', { signal })

/** El correo es opcional: el servicio lo usa para enviar el recibo y no lo guarda. */
export function donate(campaignId: string, donation: { montoCop: number; medio: string; correo?: string }) {
  return request<DonationReceipt>(`/campanas/${campaignId}/aportes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(donation),
  })
}

/** Dirección de esta página con la campaña marcada: es lo que la gente abre al recibir el mensaje. */
export function campaignPageUrl(campaignId: string) {
  const { origin, pathname } = window.location
  return `${origin}${pathname}?campana=${encodeURIComponent(campaignId)}#campanas`
}

/** Con el momento "hito" hay que decir cuál meta se liberó: el mensaje la nombra. */
export function getShareLinks(campaignId: string, moment: ShareMoment, signal?: AbortSignal, milestone?: number) {
  const query = new URLSearchParams({ momento: moment, url: campaignPageUrl(campaignId) })
  if (moment === 'hito' && milestone !== undefined) query.set('hito', String(milestone))
  return request<ShareLinks>(`/campanas/${campaignId}/compartir?${query}`, { signal })
}

const number = (value: number, decimals: number) =>
  new Intl.NumberFormat('es-CO', { maximumFractionDigits: decimals }).format(value)

export const formatCop = (amount: number) => `$ ${number(amount, 0)}`
export const formatUsdc = (amount: number) => `${number(amount, 2)} USDC`
export const formatDate = (iso: string) =>
  new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso))

export const METHOD_NAMES: Record<string, string> = {
  pse: 'PSE', nequi: 'Nequi', tarjeta: 'Tarjeta', efectivo: 'Efectivo',
}

export const STATE_NAMES: Record<MilestoneState, string> = {
  pendiente: 'Pendiente',
  recaudando: 'Recaudando',
  financiado: 'Financiado',
  en_revision: 'En revisión',
  liberado: 'Liberado',
}
