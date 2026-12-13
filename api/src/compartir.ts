// Mensaje y enlaces para compartir una campaña en redes. Solo arma texto y direcciones:
// no llama a ninguna red y no usa nada del donante (ni el código del recibo ni su monto).
import { Rechazo } from "./dominio.ts";

export const MOMENTOS = ["campana", "aporte", "hito"] as const;
export type Momento = (typeof MOMENTOS)[number];
export const REDES = ["whatsapp", "x", "facebook", "telegram", "linkedin", "correo"] as const;
export type Red = (typeof REDES)[number];

export interface DatosCompartir {
  momento: Momento;
  /** Título de la campaña. */
  campana: string;
  meta: number;
  recaudado: number;
  /** Solo para el momento "hito": la meta que ya se liberó. */
  hito?: { titulo: string; monto: number };
  /** Página que se comparte. */
  url: string;
}

export interface Compartir {
  momento: Momento;
  titulo: string;
  texto: string;
  url: string;
  redes: Record<Red, string>;
}

const MARCA = "Semillero de metas";
/** X cuenta cualquier enlace como 23 caracteres y deja 280 en total. */
export const LIMITE_X = 280;
export const ENLACE_EN_X = 23;

const numero = (n: number) => new Intl.NumberFormat("es-CO", { maximumFractionDigits: 2 }).format(n);
const corto = (t: string, maximo = 60) => (t.length > maximo ? `${t.slice(0, maximo - 1).trimEnd()}…` : t);

/** Revisa la dirección de la página que el front quiere compartir. */
export function validarUrl(valor: unknown): string {
  const t = typeof valor === "string" ? valor.trim() : "";
  let url: URL | null = null;
  try { url = new URL(t); } catch { url = null; }
  if (!url || t.length > 300 || (url.protocol !== "http:" && url.protocol !== "https:")) {
    throw new Rechazo(400, "url: debe ser una dirección http o https de máximo 300 caracteres");
  }
  return url.toString();
}

function mensaje(d: DatosCompartir): string {
  const campana = `«${corto(d.campana)}»`;
  if (d.momento === "aporte") {
    return `Acabo de aportar a ${campana} en ${MARCA}. La plata queda retenida y solo se libera cuando la fundación demuestra cada meta. ¿Te sumas?`;
  }
  if (d.momento === "hito") {
    if (!d.hito) throw new Rechazo(400, "Falta el hito que se va a compartir");
    return `Meta cumplida en ${campana}: ${corto(d.hito.titulo)}. Se liberaron ${numero(d.hito.monto)} USDC a la fundación, con evidencia revisada.`;
  }
  if (d.recaudado >= d.meta) {
    return `${campana} ya juntó su meta de ${numero(d.meta)} USDC en ${MARCA}. Mira cómo se libera la plata, meta por meta y con evidencia.`;
  }
  const avance = Math.floor((d.recaudado * 100) / d.meta);
  return `Apoya ${campana} en ${MARCA}: van ${numero(d.recaudado)} de ${numero(d.meta)} USDC (${avance} %). La plata queda retenida y solo se libera cuando cada meta se cumple con evidencia.`;
}

/** Arma el mensaje y un enlace listo por cada red; el front solo los pone en sus botones. */
export function armarCompartir(d: DatosCompartir): Compartir {
  const texto = mensaje(d);
  const titulo = `${MARCA}: ${d.campana}`;
  const q = encodeURIComponent;
  return {
    momento: d.momento,
    titulo,
    texto,
    url: d.url,
    redes: {
      whatsapp: `https://wa.me/?text=${q(`${texto} ${d.url}`)}`,
      x: `https://x.com/intent/tweet?text=${q(texto)}&url=${q(d.url)}`,
      facebook: `https://www.facebook.com/sharer/sharer.php?u=${q(d.url)}`,
      telegram: `https://t.me/share/url?url=${q(d.url)}&text=${q(texto)}`,
      linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${q(d.url)}`,
      correo: `mailto:?subject=${q(titulo)}&body=${q(`${texto}\n\n${d.url}`)}`,
    },
  };
}
