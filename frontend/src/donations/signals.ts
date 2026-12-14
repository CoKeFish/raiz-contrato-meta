// Avisos entre partes de la portada que no comparten estado: el carrusel de arriba y la lista de campañas.

const DONATE = 'semillero:donar'
const CHANGED = 'semillero:campanas'

/** Pide abrir el formulario de aporte de una campaña, esté donde esté en la página. */
export function requestDonation(campaignId: string) {
  window.dispatchEvent(new CustomEvent<string>(DONATE, { detail: campaignId }))
}

export function onDonationRequest(campaignId: string, handler: () => void) {
  const listener = (event: Event) => {
    if ((event as CustomEvent<string>).detail === campaignId) handler()
  }
  window.addEventListener(DONATE, listener)
  return () => window.removeEventListener(DONATE, listener)
}

/** Avisa que cambió lo recaudado, para que quien muestre campañas las vuelva a pedir. */
export function announceCampaignsChanged() {
  window.dispatchEvent(new Event(CHANGED))
}

export function onCampaignsChanged(handler: () => void) {
  window.addEventListener(CHANGED, handler)
  return () => window.removeEventListener(CHANGED, handler)
}
