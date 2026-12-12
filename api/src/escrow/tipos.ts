// Lo que el servicio le pide a un escrow, sea el de Trustless Work en testnet o el simulado.
import type { Hito, Modo } from "../dominio.ts";

export interface LecturaEscrow {
  saldo: number;
  hitos: { estado: string; evidencia: string; aprobado: boolean; liberado: boolean }[];
}

export interface InformeEscrow {
  /** Direcciones públicas de cada rol; null cuando el escrow es simulado. */
  plataforma: string | null;
  fundacion: string | null;
  verificador: string | null;
  /** USDC de prueba disponible en la cuenta puente para depositar aportes. */
  saldoPuente: number | null;
  /** Fracción que descuenta el escrow al liberar (0.003 = 0,3 %). */
  comision: number;
}

export interface Escrow {
  readonly modo: Modo;
  /** Crea el escrow de la campaña con sus hitos y montos. Devuelve su identificador. */
  crear(campana: { id: string; titulo: string; descripcion: string; hitos: Hito[] }): Promise<{ id: string; tx: string | null }>;
  /** Deposita en el escrow un aporte ya cobrado por la rampa. */
  depositar(id: string, monto: number): Promise<{ tx: string | null }>;
  /** La fundación deja constancia de la evidencia de un hito. */
  presentarEvidencia(id: string, hito: number, evidencia: string): Promise<{ tx: string | null }>;
  /** El verificador aprueba el hito y la plataforma libera su monto a la fundación. */
  aprobarYLiberar(id: string, hito: number, monto: number): Promise<{
    txAprobacion: string | null;
    txLiberacion: string | null;
    recibido: number | null;
  }>;
  /** Estado del escrow leído de la red; null si el escrow es simulado. */
  leer(id: string): Promise<LecturaEscrow | null>;
  informe(): Promise<InformeEscrow>;
}
