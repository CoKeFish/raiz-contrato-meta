// Reglas de una campaña por hitos. Sin red ni disco: todo lo de aquí se puede probar solo.
import { createHash, randomBytes } from "node:crypto";

export type Modo = "testnet" | "simulado";
export type EstadoHito = "pendiente" | "recaudando" | "financiado" | "en_revision" | "liberado";

export interface Hito { titulo: string; descripcion: string; monto: number }
export interface Campana {
  id: string;
  titulo: string;
  descripcion: string;
  creada: string;
  hitos: Hito[];
  /**
   * `escala` es cuánto de cada USDC del libro se mueve de verdad en la red: 0.01 quiere decir que
   * un aporte de 5 USDC deposita 0,05. Sin ese campo la campaña mueve el monto completo.
   */
  escrow: { id: string; modo: Modo; tx: string | null; escala?: number };
}
/** Parte de un aporte que cae en un hito. Un aporte grande puede repartirse en varios. */
export interface Tramo { hito: number; monto: number }
export interface Aporte {
  /** Identificador público y anónimo: sha256 del código que solo conoce el donante. */
  compromiso: string;
  campana: string;
  monto: number;
  montoCop: number;
  medio: string;
  fecha: string;
  reparto: Tramo[];
  tx: string | null;
}
export interface Evidencia {
  sha256: string;
  campana: string;
  hito: number;
  nombre: string;
  tipo: string;
  tamano: number;
  nota: string;
  fecha: string;
  tx: string | null;
}
export interface Liberacion {
  campana: string;
  hito: number;
  monto: number;
  /** Lo que llegó a la fundación después de la comisión del escrow; null si no se pudo medir. */
  recibido: number | null;
  fecha: string;
  txAprobacion: string | null;
  txLiberacion: string | null;
}
export interface Base {
  campanas: Campana[];
  aportes: Aporte[];
  evidencias: Evidencia[];
  liberaciones: Liberacion[];
}

/** Una petición que no se puede atender; `estado` es el código HTTP. */
export class Rechazo extends Error {
  estado: number;
  datos: Record<string, unknown>;
  constructor(estado: number, mensaje: string, datos: Record<string, unknown> = {}) {
    super(mensaje);
    this.estado = estado;
    this.datos = datos;
  }
}

export const LIMITES = { hitos: 10, montoHito: 10_000, aporteMinimo: 0.5, titulo: 80, texto: 500 };

// El dinero se suma en centavos para no arrastrar errores de coma flotante.
const centavos = (n: number) => Math.round(n * 100);
const deCentavos = (c: number) => c / 100;
const esMonto = (n: unknown): n is number =>
  typeof n === "number" && Number.isFinite(n) && n > 0 && Math.abs(n * 100 - Math.round(n * 100)) < 1e-6;

function texto(valor: unknown, campo: string, minimo: number, maximo: number): string {
  const t = typeof valor === "string" ? valor.trim() : "";
  if (t.length < minimo || t.length > maximo) {
    throw new Rechazo(400, `${campo}: entre ${minimo} y ${maximo} caracteres`);
  }
  return t;
}

/** Revisa los datos con que la fundación arma una campaña: sus hitos y el monto de cada uno. */
export function validarCampana(entrada: unknown): Pick<Campana, "titulo" | "descripcion" | "hitos"> {
  const e = (entrada ?? {}) as Record<string, unknown>;
  const hitos = Array.isArray(e.hitos) ? e.hitos : [];
  if (hitos.length < 1 || hitos.length > LIMITES.hitos) {
    throw new Rechazo(400, `La campaña necesita entre 1 y ${LIMITES.hitos} hitos`);
  }
  return {
    titulo: texto(e.titulo, "titulo", 3, LIMITES.titulo),
    descripcion: texto(e.descripcion, "descripcion", 0, LIMITES.texto),
    hitos: hitos.map((h, i) => {
      const hito = (h ?? {}) as Record<string, unknown>;
      if (!esMonto(hito.monto) || hito.monto > LIMITES.montoHito) {
        throw new Rechazo(400, `Hito ${i + 1}: el monto va en USDC, mayor que 0, hasta ${LIMITES.montoHito} y con máximo dos decimales`);
      }
      return {
        titulo: texto(hito.titulo, `Hito ${i + 1}, titulo`, 3, LIMITES.titulo),
        descripcion: texto(hito.descripcion, `Hito ${i + 1}, descripcion`, 0, LIMITES.texto),
        monto: hito.monto,
      };
    }),
  };
}

export const meta = (hitos: Hito[]) => deCentavos(hitos.reduce((s, h) => s + centavos(h.monto), 0));
export const sumar = (montos: number[]) => deCentavos(montos.reduce((s, m) => s + centavos(m), 0));

/** Pesos a USDC con la tasa de demostración, redondeado a centavos. */
export const aUsd = (cop: number, copPorUsd: number) => deCentavos(Math.round((cop / copPorUsd) * 100));

/**
 * Reparte un aporte entre los hitos, llenándolos en orden. No se acepta más de lo que
 * le falta a la campaña: lo que sobrara quedaría retenido sin un hito que lo libere.
 */
export function repartir(hitos: Hito[], yaRecaudado: number, monto: number): Tramo[] {
  if (!esMonto(monto) || monto < LIMITES.aporteMinimo) {
    throw new Rechazo(400, `El aporte mínimo es ${LIMITES.aporteMinimo} USDC, con máximo dos decimales`);
  }
  const falta = centavos(meta(hitos)) - centavos(yaRecaudado);
  if (falta <= 0) throw new Rechazo(409, "La campaña ya juntó todo lo que pedía", { faltante: 0 });
  if (centavos(monto) > falta) {
    throw new Rechazo(409, `A la campaña solo le faltan ${deCentavos(falta)} USDC`, { faltante: deCentavos(falta) });
  }
  const tramos: Tramo[] = [];
  let inicio = 0;
  let porUbicar = centavos(monto);
  let llenado = centavos(yaRecaudado);
  hitos.forEach((h, i) => {
    const fin = inicio + centavos(h.monto);
    const cabe = Math.min(porUbicar, Math.max(0, fin - Math.max(llenado, inicio)));
    if (cabe > 0) {
      tramos.push({ hito: i, monto: deCentavos(cabe) });
      porUbicar -= cabe;
      llenado += cabe;
    }
    inicio = fin;
  });
  return tramos;
}

export interface VistaHito extends Hito {
  n: number;
  cubierto: number;
  estado: EstadoHito;
  evidencias: Evidencia[];
  liberacion: Liberacion | null;
}

/** Estado de cada hito a partir de lo recaudado, la evidencia y las liberaciones. */
export function estadoDeHitos(campana: Campana, base: Base): VistaHito[] {
  const total = centavos(sumar(base.aportes.filter((a) => a.campana === campana.id).map((a) => a.monto)));
  let inicio = 0;
  let recaudandoAsignado = false;
  return campana.hitos.map((h, n) => {
    const monto = centavos(h.monto);
    const cubierto = Math.min(monto, Math.max(0, total - inicio));
    inicio += monto;
    const evidencias = base.evidencias.filter((e) => e.campana === campana.id && e.hito === n);
    const liberacion = base.liberaciones.find((l) => l.campana === campana.id && l.hito === n) ?? null;
    let estado: EstadoHito;
    if (liberacion) estado = "liberado";
    else if (cubierto === monto) estado = evidencias.length ? "en_revision" : "financiado";
    else if (!recaudandoAsignado) { estado = "recaudando"; recaudandoAsignado = true; }
    else estado = "pendiente";
    return { n, ...h, cubierto: deCentavos(cubierto), estado, evidencias, liberacion };
  });
}

export function resumen(campana: Campana, base: Base) {
  const hitos = estadoDeHitos(campana, base);
  const recaudado = sumar(hitos.map((h) => h.cubierto));
  const liberado = sumar(hitos.filter((h) => h.liberacion).map((h) => h.monto));
  return {
    id: campana.id,
    titulo: campana.titulo,
    descripcion: campana.descripcion,
    creada: campana.creada,
    meta: meta(campana.hitos),
    recaudado,
    liberado,
    retenido: sumar([recaudado, -liberado]),
    hitosLiberados: hitos.filter((h) => h.liberacion).length,
    escrow: campana.escrow,
    hitos,
  };
}

/**
 * Recibo del donante. El código lo guarda solo él; en público queda su sha256, que
 * permite comprobar el aporte sin revelar quién lo hizo.
 */
export function nuevoRecibo(referencia: string): { codigo: string; compromiso: string } {
  const alfabeto = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const sal = Array.from(randomBytes(10), (b) => alfabeto[b % alfabeto.length]).join("");
  const codigo = `${referencia}-${sal}`;
  return { codigo, compromiso: compromisoDe(codigo) };
}

export const compromisoDe = (codigo: string) =>
  createHash("sha256").update(codigo.trim().toUpperCase()).digest("hex");
