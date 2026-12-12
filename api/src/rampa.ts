// Rampa simulada: hace el papel del anchor o la pasarela que cobra en pesos.
// No mueve dinero ni habla con ningún banco; solo da por recibido el pago y le pone una
// referencia, como haría una rampa real al confirmar una transferencia.
import { randomInt } from "node:crypto";
import { Rechazo } from "./dominio.ts";

export const MEDIOS = ["pse", "nequi", "tarjeta", "efectivo"] as const;
export type Medio = (typeof MEDIOS)[number];

export interface Cobro {
  referencia: string;
  medio: Medio;
  montoCop: number;
  simulado: true;
}

export function cobrar(medio: unknown, montoCop: number): Cobro {
  const elegido = (typeof medio === "string" ? medio.toLowerCase() : "pse") as Medio;
  if (!MEDIOS.includes(elegido)) {
    throw new Rechazo(400, `Medio de pago desconocido. Opciones: ${MEDIOS.join(", ")}`);
  }
  const numero = String(randomInt(0, 100_000_000)).padStart(8, "0");
  return { referencia: `${elegido.toUpperCase()}-${numero}`, medio: elegido, montoCop, simulado: true };
}
