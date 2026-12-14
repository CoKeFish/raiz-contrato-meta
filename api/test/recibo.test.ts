// El aporte con correo: el recibo sale por correo y la dirección nunca entra al libro público.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { Almacen } from "../src/almacen.ts";
import { crearApp } from "../src/app.ts";
import { leerConfig } from "../src/config.ts";
import type { Correo, DatosRecibo, Envio } from "../src/correo.ts";
import { EscrowSimulado } from "../src/escrow/simulado.ts";

const dir = mkdtempSync(join(tmpdir(), "raiz-recibo-"));
after(() => rmSync(dir, { recursive: true, force: true }));

const DIRECCION = "donante@ejemplo.com";
const enviados: { para: string; datos: DatosRecibo }[] = [];
let respuesta: Envio = { enviado: true, id: "envio-de-prueba" };
const espia: Correo = {
  modo: "resend",
  async enviarRecibo(para, datos) {
    enviados.push({ para, datos });
    return respuesta;
  },
  async enviarGracias() {
    return { enviado: true };
  },
};

const almacen = new Almacen(dir);
const app = crearApp({ config: leerConfig({ ESCROW: "simulado", DATOS: dir }), almacen, escrow: new EscrowSimulado(), correo: espia });
const json = (cuerpo: unknown, encabezados: Record<string, string> = {}) => ({
  method: "POST", body: JSON.stringify(cuerpo), headers: { "Content-Type": "application/json", ...encabezados },
});

let id = "";
test("prepara una campaña de dos hitos", async () => {
  const r = await app.request("/campanas", json({
    titulo: "Regreso a clases", descripcion: "Útiles",
    hitos: [1, 2].map((n) => ({ titulo: `Útiles del niño ${n}`, descripcion: "", monto: 10 })),
  }, { "x-rol": "fundacion" }));
  id = (await r.json()).id;
  assert.equal(r.status, 201);
  assert.equal((await (await app.request("/estado")).json()).correo, "resend");
});

test("con correo, el recibo sale con el código y a qué hito va, y la dirección no entra al libro", async () => {
  const r = await app.request(`/campanas/${id}/aportes`, json({ montoCop: 20_000, medio: "pse", correo: ` ${DIRECCION} ` }));
  assert.equal(r.status, 201);
  const cuerpo = await r.json();
  assert.deepEqual(cuerpo.correo, { enviado: true, id: "envio-de-prueba" });
  assert.equal(enviados.length, 1);
  assert.equal(enviados[0].para, DIRECCION);
  assert.equal(enviados[0].datos.codigo, cuerpo.codigo);
  assert.equal(enviados[0].datos.campana, "Regreso a clases");
  assert.deepEqual(enviados[0].datos.destino, [{ hito: 0, monto: 5, titulo: "Útiles del niño 1" }]);
  // Ni la respuesta, ni el libro en memoria, ni el archivo en disco llevan la dirección.
  assert.equal(JSON.stringify(cuerpo).includes(DIRECCION), false);
  assert.equal(JSON.stringify(almacen.base).includes(DIRECCION), false);
  assert.equal(readFileSync(join(dir, "base.json"), "utf8").includes(DIRECCION), false);
});

test("un correo mal escrito se rechaza antes de cobrar y no deja aporte", async () => {
  const antes = almacen.base.aportes.length;
  const r = await app.request(`/campanas/${id}/aportes`, json({ montoCop: 20_000, medio: "pse", correo: "sin-arroba" }));
  assert.equal(r.status, 400);
  assert.match((await r.json()).error, /correo/);
  assert.equal(almacen.base.aportes.length, antes);
  assert.equal(enviados.length, 1);
});

test("sin correo el aporte entra igual y no se envía nada", async () => {
  const r = await app.request(`/campanas/${id}/aportes`, json({ montoCop: 20_000, medio: "nequi" }));
  assert.equal(r.status, 201);
  assert.equal((await r.json()).correo.enviado, false);
  assert.equal(enviados.length, 1);
});

test("si el correo falla, el aporte queda registrado y la respuesta lo avisa", async () => {
  respuesta = { enviado: false, motivo: "El servicio de correo respondió 500" };
  const antes = almacen.base.aportes.length;
  const r = await app.request(`/campanas/${id}/aportes`, json({ montoCop: 20_000, medio: "tarjeta", correo: DIRECCION }));
  assert.equal(r.status, 201);
  const cuerpo = await r.json();
  assert.deepEqual(cuerpo.correo, respuesta);
  assert.equal(typeof cuerpo.codigo, "string");
  assert.equal(almacen.base.aportes.length, antes + 1);
});
