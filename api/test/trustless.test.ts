// El adaptador de Trustless Work contra una API falsa: qué pide, quién firma cada paso
// y cuándo reintenta. Sin red: las transacciones se arman aquí y nunca se envían.
import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { Account, BASE_FEE, Keypair, Networks, Operation, TransactionBuilder } from "@stellar/stellar-sdk";
import { Rechazo } from "../src/dominio.ts";
import { EscrowTrustless } from "../src/escrow/trustless.ts";

const cuentas = { plataforma: Keypair.random(), fundacion: Keypair.random(), verificador: Keypair.random() };
const CONTRATO = `C${"A".repeat(55)}`;
const ENVIO = "/helper/send-transaction";

/** Una transacción sin firmar, como las que devuelve Trustless Work. */
const sinFirmar = () =>
  new TransactionBuilder(new Account(cuentas.plataforma.publicKey(), "1"), { fee: BASE_FEE, networkPassphrase: Networks.TESTNET })
    .addOperation(Operation.bumpSequence({ bumpTo: "2" }))
    .setTimeout(0)
    .build()
    .toXDR();

/** Rol cuya firma lleva la transacción enviada. */
function firmante(xdr: string): string | undefined {
  const tx = TransactionBuilder.fromXDR(xdr, Networks.TESTNET);
  const firma = tx.signatures[0].signature;
  return Object.entries(cuentas).find(([, llave]) => llave.verify(tx.hash(), firma))?.[0];
}

interface Llamada { ruta: string; metodo: string; cuerpo: Record<string, unknown>; llave: string | null }
type Respuesta = { estado?: number; datos: unknown };
let llamadas: Llamada[] = [];
let responder: (l: Llamada) => Respuesta = () => ({ datos: {} });
const fetchReal = globalThis.fetch;

beforeEach(() => {
  llamadas = [];
  globalThis.fetch = (async (url: string | URL | Request, inicio?: RequestInit) => {
    const llamada: Llamada = {
      ruta: String(url).replace("https://tw.prueba", "").split("?")[0],
      metodo: inicio?.method ?? "GET",
      cuerpo: inicio?.body ? JSON.parse(String(inicio.body)) : {},
      llave: new Headers(inicio?.headers).get("x-api-key"),
    };
    llamadas.push(llamada);
    const { estado = 200, datos } = responder(llamada);
    return new Response(JSON.stringify(datos), { status: estado });
  }) as typeof fetch;
});
afterEach(() => { globalThis.fetch = fetchReal; });

const escrow = (saldo: (publica: string) => Promise<number> = async () => 100) =>
  new EscrowTrustless("https://tw.prueba", "llave-de-prueba", cuentas, saldo);
/** API que entrega una transacción para cada paso y da por bueno el envío. */
const todoBien = (lectura: unknown = []): typeof responder => (l) => {
  if (l.metodo === "GET") return { datos: lectura };
  if (l.ruta === ENVIO) return { datos: { status: "SUCCESS", contractId: CONTRATO } };
  return { datos: { unsignedTransaction: sinFirmar() } };
};
const hito = (approved: boolean, released: boolean) =>
  [{ balance: 12.5, milestones: [{ status: "completed", evidence: "sha256:ab", flags: { approved, released } }] }];
const enviadas = () => llamadas.filter((l) => l.ruta === ENVIO);

test("crear arma el escrow con los roles, hitos y montos de la campaña", async () => {
  responder = todoBien();
  const creado = await escrow().crear({
    id: "c-1", titulo: "Regreso a clases", descripcion: "",
    hitos: [{ titulo: "Útiles", descripcion: "", monto: 12.5 }, { titulo: "Taller", descripcion: "", monto: 25 }],
  });
  const [pedido, envio] = llamadas;
  assert.equal(pedido.ruta, "/deployer/multi-release");
  assert.equal(pedido.llave, "llave-de-prueba");
  assert.deepEqual(pedido.cuerpo.roles, {
    approver: cuentas.verificador.publicKey(),
    serviceProvider: cuentas.fundacion.publicKey(),
    platformAddress: cuentas.plataforma.publicKey(),
    releaseSigner: cuentas.plataforma.publicKey(),
    disputeResolver: cuentas.plataforma.publicKey(),
  });
  assert.deepEqual(pedido.cuerpo.milestones, [
    { description: "Útiles", amount: 12.5, receiver: cuentas.fundacion.publicKey() },
    { description: "Taller", amount: 25, receiver: cuentas.fundacion.publicKey() },
  ]);
  assert.deepEqual(pedido.cuerpo.trustline, { address: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5", symbol: "USDC" });
  assert.equal(pedido.cuerpo.engagementId, "raiz-c-1");
  assert.equal(firmante(envio.cuerpo.signedXdr as string), "plataforma");
  assert.equal(creado.id, CONTRATO);
  assert.match(creado.tx, /^[0-9a-f]{64}$/);
});

test("sin saldo en la cuenta puente no se le pide nada a Trustless Work", async () => {
  await assert.rejects(
    () => escrow(async () => 3).depositar(CONTRATO, 5),
    (e) => e instanceof Rechazo && e.estado === 503 && e.datos.saldoPuente === 3,
  );
  assert.equal(llamadas.length, 0);
});

test("la evidencia la firma la fundación; la aprobación, el verificador; la liberación, la plataforma", async () => {
  responder = todoBien(hito(false, false));
  const saldos = [0, 12.4625];
  const e = escrow(async () => saldos.shift() ?? 12.4625);
  await e.presentarEvidencia(CONTRATO, 1, "sha256:ab");
  assert.deepEqual(llamadas[0].cuerpo, {
    contractId: CONTRATO, milestoneIndex: "1", newEvidence: "sha256:ab", newStatus: "completed",
    serviceProvider: cuentas.fundacion.publicKey(),
  });
  const r = await e.aprobarYLiberar(CONTRATO, 0);
  assert.deepEqual(enviadas().map((l) => firmante(l.cuerpo.signedXdr as string)), ["fundacion", "verificador", "plataforma"]);
  assert.deepEqual(
    llamadas.filter((l) => l.metodo === "POST" && l.ruta !== ENVIO).map((l) => l.ruta.split("/").pop()),
    ["change-milestone-status", "approve-milestone", "release-milestone-funds"],
  );
  assert.equal(r.recibido, 12.4625);
  assert.match(r.txLiberacion ?? "", /^[0-9a-f]{64}$/);
});

test("al retomar una liberación cortada no se repite lo que ya quedó hecho", async () => {
  responder = todoBien(hito(true, false));
  const saldos = [0, 12.4625];
  const soloLibera = await escrow(async () => saldos.shift() ?? 12.4625).aprobarYLiberar(CONTRATO, 0);
  assert.equal(soloLibera.txAprobacion, null);
  assert.deepEqual(enviadas().map((l) => firmante(l.cuerpo.signedXdr as string)), ["plataforma"]);

  llamadas = [];
  responder = todoBien(hito(true, true));
  const nada = await escrow().aprobarYLiberar(CONTRATO, 0);
  assert.deepEqual([nada.txAprobacion, nada.txLiberacion, nada.recibido], [null, null, null]);
  assert.equal(enviadas().length, 0);
});

test("un envío solo se reintenta si la red lo rechazó por secuencia", async () => {
  let intentos = 0;
  responder = (l) => {
    if (l.ruta !== ENVIO) return { datos: { unsignedTransaction: sinFirmar() } };
    return ++intentos === 1
      ? { estado: 400, datos: { message: "Transaction rejected by Stellar: tx_bad_seq" } }
      : { datos: { status: "SUCCESS" } };
  };
  await escrow().depositar(CONTRATO, 5);
  assert.equal(enviadas().length, 2);

  // Un fallo ambiguo no se repite: el depósito pudo haberse aplicado.
  llamadas = [];
  responder = (l) => (l.ruta === ENVIO
    ? { estado: 500, datos: { message: "missing resultMetaXdr" } }
    : { datos: { unsignedTransaction: sinFirmar() } });
  await assert.rejects(() => escrow().depositar(CONTRATO, 5), /resultMetaXdr/);
  assert.equal(enviadas().length, 1);
});
