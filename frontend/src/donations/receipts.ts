import type { DonationReceipt } from './api.ts'

export type OpenReceipt = { data: DonationReceipt; emailRequested: boolean }

/**
 * Recibos que el donante todavía no cierra, por campaña. Así el código sigue a la vista si
 * va al libro público y vuelve. Vive solo en la memoria de la pestaña: no se guarda en el
 * navegador y se pierde al recargar.
 */
export const openReceipts = new Map<string, OpenReceipt>()
