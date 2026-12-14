// La escala de testnet: el libro guarda el monto completo y a la red va solo una fracción,
// para que el USDC de prueba de la cuenta puente alcance para muchos ensayos.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { Almacen } from "../src/almacen.ts";
import { crearApp } from "../src/app.ts";
import { leerConfig } from "../src/config.ts";
import type { Hito } from "../src/dominio.ts";
import type { Escrow } from "../src/escrow/tipos.ts";

const dir = mkdtempSync(join(tmpdir(), "raiz-escala-"));
after(() => rmSync(dir, { recursive: true, force: true }));

// Un escrow que dice estar en testnet y solo anota lo que le piden mover.
const pedido = { hitos: [] as number[], depositos: [] as number[], liberaciones: [] as number[] };
let saldo = 0;
const liberados = new Set<number>();
const enTestnet: Escrow = {
  modo: "testnet",
  async crear(campana: { hitos: Hito[] }) {
    pedido.hitos = campana.hitos.map((h) => h.monto);
    return { id: "CONTRATO", tx: "tx-crear" };
  },
  async depositar(_id, monto) {
    pedido.depositos.push(monto);
    saldo += monto;
    return { tx: "tx-deposito" };
  },
  async presentarEvidencia() {
    return { tx: "tx-evidencia" };
  },
  async aprobarYLiberar(_id, hito, monto) {
    pedido.liberaciones.push(monto);
    saldo -= monto;
    liberados.add(hito);
    // El escrow descuenta su comisión de 0,3 % sobre lo que de verdad movió.
    return { txAprobacion: "tx-aprobar", txLiberacion: "tx-liberar", recibido: Math.round(monto * 0.997 * 1e7) / 1e7 };
  },
  async leer() {
    return {
      saldo: Math.round(saldo * 1e7) / 1e7,
      hitos: [0, 1].map((n) => ({ estado: "", evidencia: "", aprobado: liberados.has(n), liberado: liberados.has(n) })),
    };
  },
  async informe() {
    return { plataforma: "G-PLATAFORMA", fundacion: "G-FUNDACION", verificador: "G-VERIFICADOR", saldoPuente: 12, comision: 0.003 };
  },
};

const config = leerConfig({ TRUSTLESS_WORK_API_KEY: "llave-de-prueba", DATOS: dir, ESCALA_TESTNET: "0.01" });
const app = crearApp({ config, almacen: new Almacen(dir), escrow: enTestnet });
const json = (cuerpo: unknown, encabezados: Record<string, string> = {}) => ({
  method: "POST", body: JSON.stringify(cuerpo), headers: { "Content-Type": "application/json", ...encabezados },
});
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);

let id = "";
test("la campaña nueva nace con la escala y el escrow se crea con los montos reducidos", async () => {
  assert.equal((await (await app.request("/estado")).json()).escala, 0.01);
  const r = await app.request("/campanas", json({
    titulo: "Regreso a clases", descripcion: "Útiles",
    hitos: [12.5, 12.5].map((monto, n) => ({ titulo: `Útiles del niño ${n + 1}`, descripcion: "", monto })),
  }, { "x-rol": "fundacion" }));
  assert.equal(r.status, 201);
  const campana = await r.json();
  id = campana.id;
  assert.deepEqual(pedido.hitos, [0.125, 0.125]);
  // Hacia afuera la campaña sigue hablando en montos completos, y dice a qué escala va la red.
  assert.equal(campana.escrow.escala, 0.01);
  assert.equal(campana.meta, 25);
  assert.deepEqual(campana.hitos.map((h: { monto: number }) => h.monto), [12.5, 12.5]);
});

test("un aporte de 5 USDC deposita 0,05 en la red y cuenta 5 en el libro", async () => {
  const r = await app.request(`/campanas/${id}/aportes`, json({ montoCop: 20_000, medio: "nequi" }));
  assert.equal(r.status, 201);
  assert.equal((await r.json()).aporte.monto, 5);
  assert.deepEqual(pedido.depositos, [0.05]);
  await app.request(`/campanas/${id}/aportes`, json({ montoCop: 30_000, medio: "pse" }));
  assert.deepEqual(pedido.depositos, [0.05, 0.075]);
  const campana = await (await app.request(`/campanas/${id}`)).json();
  assert.equal(campana.recaudado, 12.5);
  assert.equal(campana.hitos[0].estado, "financiado");
});

test("la liberación mueve la fracción y el libro anota lo recibido en su medida completa", async () => {
  const formulario = new FormData();
  formulario.set("archivo", new File([PNG], "factura.png"));
  await app.request(`/campanas/${id}/hitos/0/evidencias`, { method: "POST", body: formulario, headers: { "x-rol": "fundacion" } });
  const r = await app.request(`/campanas/${id}/hitos/0/aprobacion`, { method: "POST", headers: { "x-rol": "verificador" } });
  assert.equal(r.status, 200);
  assert.deepEqual(pedido.liberaciones, [0.125]);
  const liberacion = (await r.json()).hitos[0].liberacion;
  assert.equal(liberacion.monto, 12.5);
  assert.equal(liberacion.recibido, 12.4625);
});

test("al comparar con la red, el saldo se lleva a la medida del libro", async () => {
  await app.request(`/campanas/${id}/aportes`, json({ montoCop: 20_000, medio: "tarjeta" }));
  const cadena = await (await app.request(`/campanas/${id}/cadena`)).json();
  assert.equal(cadena.escala, 0.01);
  assert.equal(cadena.enCadena.saldo, 0.05);
  assert.equal(cadena.libro.retenido, 5);
  assert.equal(cadena.coincide, true);
});

test("sin ESCALA_TESTNET la escala es 1, y un valor fuera de rango no deja arrancar", () => {
  assert.equal(leerConfig({ DATOS: dir }).escalaTestnet, 1);
  for (const malo of ["0", "-1", "2", "poco"]) {
    assert.throws(() => leerConfig({ DATOS: dir, ESCALA_TESTNET: malo }), /ESCALA_TESTNET/);
  }
});
