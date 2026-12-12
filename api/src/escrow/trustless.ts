// Escrow real sobre Stellar testnet con Trustless Work (https://docs.trustlesswork.com).
// Cada campaña es un escrow "multi-release": un contrato propio con sus hitos y montos.
// Cada llamada sigue el mismo patrón de su API: se pide la transacción sin firmar, la firma
// la cuenta del rol que corresponde y se envía por /helper/send-transaction.
import { Networks, TransactionBuilder } from "@stellar/stellar-sdk";
import type { Keypair } from "@stellar/stellar-sdk";
import { USDC, saldoUsdc } from "../cuentas.ts";
import type { Cuentas } from "../cuentas.ts";
import { Rechazo } from "../dominio.ts";
import type { Hito } from "../dominio.ts";
import type { Escrow, InformeEscrow, LecturaEscrow } from "./tipos.ts";

const pausa = (ms: number) => new Promise((r) => setTimeout(r, ms));
const mensaje = (e: unknown) => (e instanceof Error ? e.message : String(e));
/** El paso anterior aún no se ve en la red: vale la pena volver a pedir la transacción. */
const AUN_NO_CONFIRMA = /MissingValue|not found|non-existing/i;

export class EscrowTrustless implements Escrow {
  readonly modo = "testnet" as const;
  private readonly url: string;
  private readonly llave: string;
  private readonly cuentas: Cuentas;
  private readonly saldo: (publica: string) => Promise<number>;

  /** `saldo` consulta el USDC de una cuenta; se puede reemplazar para probar sin red. */
  constructor(url: string, llave: string, cuentas: Cuentas, saldo: (publica: string) => Promise<number> = saldoUsdc) {
    this.url = url;
    this.llave = llave;
    this.cuentas = cuentas;
    this.saldo = saldo;
  }

  private async pedir(metodo: "GET" | "POST", ruta: string, cuerpo?: unknown): Promise<unknown> {
    const r = await fetch(this.url + ruta, {
      method: metodo,
      headers: { "Content-Type": "application/json", "x-api-key": this.llave },
      body: cuerpo ? JSON.stringify(cuerpo) : undefined,
      signal: AbortSignal.timeout(60_000),
    });
    const texto = await r.text();
    let datos: unknown;
    try { datos = JSON.parse(texto); } catch { datos = { message: texto }; }
    if (!r.ok) {
      const detalle = (datos as { message?: unknown }).message ?? texto;
      throw new Error(`Trustless Work respondió ${r.status} en ${ruta.split("?")[0]}: ${String(detalle).slice(0, 300)}`);
    }
    return datos;
  }

  /** Pide la transacción, la firma el rol indicado y la envía. Devuelve su hash en la red. */
  private async ejecutar(ruta: string, cuerpo: object, firmante: Keypair) {
    let ultimo: unknown;
    for (let intento = 0; intento < 5; intento++) {
      let sinFirmar: unknown;
      try {
        sinFirmar = ((await this.pedir("POST", ruta, cuerpo)) as { unsignedTransaction?: unknown }).unsignedTransaction;
      } catch (e) {
        ultimo = e;
        if (!AUN_NO_CONFIRMA.test(mensaje(e))) throw e;
        await pausa(2500);
        continue;
      }
      if (typeof sinFirmar !== "string") throw new Error(`Trustless Work no devolvió la transacción en ${ruta}`);
      const tx = TransactionBuilder.fromXDR(sinFirmar, Networks.TESTNET);
      tx.sign(firmante);
      try {
        const respuesta = (await this.pedir("POST", "/helper/send-transaction", { signedXdr: tx.toXDR() })) as Record<string, unknown>;
        return { hash: Buffer.from(tx.hash()).toString("hex"), respuesta };
      } catch (e) {
        ultimo = e;
        // Solo se reintenta cuando la red rechazó la transacción por su número de secuencia:
        // ahí es seguro que no se aplicó. Cualquier otro fallo se deja ver, para no repetir un pago.
        if (!/bad_seq/i.test(mensaje(e))) throw e;
        await pausa(3000);
      }
    }
    throw ultimo;
  }

  async crear(c: { id: string; titulo: string; descripcion: string; hitos: Hito[] }) {
    const { plataforma, fundacion, verificador } = this.cuentas;
    const { hash, respuesta } = await this.ejecutar("/deployer/multi-release", {
      signer: plataforma.publicKey(),
      engagementId: `raiz-${c.id}`,
      title: c.titulo,
      description: c.descripcion || c.titulo,
      roles: {
        approver: verificador.publicKey(),
        serviceProvider: fundacion.publicKey(),
        platformAddress: plataforma.publicKey(),
        releaseSigner: plataforma.publicKey(),
        disputeResolver: plataforma.publicKey(),
      },
      platformFee: 0,
      milestones: c.hitos.map((h) => ({ description: h.titulo, amount: h.monto, receiver: fundacion.publicKey() })),
      trustline: { address: USDC.getIssuer(), symbol: USDC.getCode() },
    }, plataforma);
    const id = respuesta.contractId;
    if (typeof id !== "string" || !id) throw new Error("Trustless Work no devolvió el contrato del escrow");
    return { id, tx: hash };
  }

  async depositar(id: string, monto: number) {
    const puente = this.cuentas.plataforma;
    const saldo = await this.saldo(puente.publicKey());
    if (saldo < monto) {
      throw new Rechazo(503, "La cuenta puente no tiene USDC de prueba suficiente para este aporte", {
        puente: puente.publicKey(), saldoPuente: saldo,
      });
    }
    const { hash } = await this.ejecutar("/escrow/multi-release/fund-escrow",
      { contractId: id, signer: puente.publicKey(), amount: monto }, puente);
    return { tx: hash };
  }

  async presentarEvidencia(id: string, hito: number, evidencia: string) {
    const { fundacion } = this.cuentas;
    const { hash } = await this.ejecutar("/escrow/multi-release/change-milestone-status", {
      contractId: id, milestoneIndex: String(hito), newEvidence: evidencia, newStatus: "completed",
      serviceProvider: fundacion.publicKey(),
    }, fundacion);
    return { tx: hash };
  }

  async aprobarYLiberar(id: string, hito: number) {
    const { plataforma, fundacion, verificador } = this.cuentas;
    const milestoneIndex = String(hito);
    // Si un intento anterior se cortó a la mitad, se retoma desde el paso que falta.
    const actual = (await this.leer(id)).hitos[hito];
    let txAprobacion: string | null = null;
    if (!actual?.aprobado) {
      txAprobacion = (await this.ejecutar("/escrow/multi-release/approve-milestone",
        { contractId: id, milestoneIndex, approver: verificador.publicKey() }, verificador)).hash;
    }
    const antes = await this.saldo(fundacion.publicKey());
    let txLiberacion: string | null = null;
    if (!actual?.liberado) {
      txLiberacion = (await this.ejecutar("/escrow/multi-release/release-milestone-funds",
        { contractId: id, milestoneIndex, releaseSigner: plataforma.publicKey() }, plataforma)).hash;
    }
    // Lo recibido se mide en la cuenta de la fundación: el escrow descuenta su comisión al liberar.
    let recibido: number | null = null;
    for (let i = 0; i < 8 && txLiberacion && recibido === null; i++) {
      const ahora = await this.saldo(fundacion.publicKey());
      if (ahora > antes) recibido = Math.round((ahora - antes) * 1e7) / 1e7;
      else await pausa(1500);
    }
    return { txAprobacion, txLiberacion, recibido };
  }

  async leer(id: string): Promise<LecturaEscrow> {
    const lista = await this.pedir("GET", `/helper/get-escrow-by-contract-ids?contractIds[]=${id}&validateOnChain=true`);
    const e = (Array.isArray(lista) ? lista[0] : null) as
      | { balance?: unknown; milestones?: { status?: string; evidence?: string; flags?: { approved?: boolean; released?: boolean } }[] }
      | null;
    if (!e) throw new Error("Trustless Work no encontró el escrow de la campaña");
    return {
      saldo: Number(e.balance ?? 0),
      hitos: (e.milestones ?? []).map((m) => ({
        estado: m.status ?? "", evidencia: m.evidence ?? "",
        aprobado: Boolean(m.flags?.approved), liberado: Boolean(m.flags?.released),
      })),
    };
  }

  async informe(): Promise<InformeEscrow> {
    const { plataforma, fundacion, verificador } = this.cuentas;
    return {
      plataforma: plataforma.publicKey(),
      fundacion: fundacion.publicKey(),
      verificador: verificador.publicKey(),
      saldoPuente: await this.saldo(plataforma.publicKey()),
      // Medida en testnet: de 12,5 USDC liberados llegaron 12,4625 a la fundación.
      comision: 0.003,
    };
  }
}
