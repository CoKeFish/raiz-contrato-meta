// Escrow simulado: no toca la red. Sirve para correr el servicio sin llave de Trustless Work.
// El estado de cada hito ya lo lleva el libro del servicio, así que aquí no hay nada que guardar.
import { randomBytes } from "node:crypto";
import type { Escrow, InformeEscrow, LecturaEscrow } from "./tipos.ts";

export class EscrowSimulado implements Escrow {
  readonly modo = "simulado" as const;

  async crear(): Promise<{ id: string; tx: null }> {
    return { id: `SIMULADO-${randomBytes(6).toString("hex").toUpperCase()}`, tx: null };
  }

  async depositar(): Promise<{ tx: null }> {
    return { tx: null };
  }

  async presentarEvidencia(): Promise<{ tx: null }> {
    return { tx: null };
  }

  async aprobarYLiberar(_id: string, _hito: number, monto: number) {
    return { txAprobacion: null, txLiberacion: null, recibido: monto };
  }

  async leer(): Promise<LecturaEscrow | null> {
    return null;
  }

  async informe(): Promise<InformeEscrow> {
    return { plataforma: null, fundacion: null, verificador: null, saldoPuente: null, comision: 0 };
  }
}
