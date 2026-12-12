// Recorrido completo por las rutas con el escrow simulado: sin red y sin llaves.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { Almacen } from "../src/almacen.ts";
import { crearApp } from "../src/app.ts";
import { leerConfig } from "../src/config.ts";
import { EscrowSimulado } from "../src/escrow/simulado.ts";

const dir = mkdtempSync(join(tmpdir(), "raiz-api-"));
after(() => rmSync(dir, { recursive: true, force: true }));

const config = { ...leerConfig({ ESCROW: "simulado", DATOS: dir }) };
const app = crearApp({ config, almacen: new Almacen(dir), escrow: new EscrowSimulado() });

const FUNDACION = { "x-rol": "fundacion" };
const VERIFICADOR = { "x-rol": "verificador" };
const json = (cuerpo: unknown, encabezados: Record<string, string> = {}) => ({
  method: "POST", body: JSON.stringify(cuerpo), headers: { "Content-Type": "application/json", ...encabezados },
});
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
function conArchivo(bytes: Uint8Array<ArrayBuffer>, nombre: string, encabezados: Record<string, string>) {
  const formulario = new FormData();
  formulario.set("archivo", new File([bytes], nombre));
  formulario.set("nota", "Factura de la papelería");
  return { method: "POST", body: formulario, headers: encabezados };
}

const campana = {
  titulo: "Regreso a clases",
  descripcion: "Útiles para tres niños del refuerzo escolar",
  hitos: [1, 2, 3].map((n) => ({ titulo: `Útiles del niño ${n}`, descripcion: "", monto: 12.5 })),
};
let id = "";
let codigo = "";

test("el servicio dice en qué modo corre", async () => {
  const estado = await (await app.request("/estado")).json();
  assert.equal(estado.modo, "simulado");
  assert.equal(estado.rampa, "simulada");
});

test("solo la fundación arma una campaña con sus hitos y montos", async () => {
  assert.equal((await app.request("/campanas", json(campana))).status, 403);
  assert.equal((await app.request("/campanas", json({ ...campana, hitos: [] }, FUNDACION))).status, 400);
  const r = await app.request("/campanas", json(campana, FUNDACION));
  assert.equal(r.status, 201);
  const creada = await r.json();
  id = creada.id;
  assert.equal(creada.meta, 37.5);
  assert.deepEqual(creada.hitos.map((h: { estado: string }) => h.estado), ["recaudando", "pendiente", "pendiente"]);
});

test("un aporte en pesos entra por la rampa simulada y deja un recibo anónimo", async () => {
  const r = await app.request(`/campanas/${id}/aportes`, json({ montoCop: 20_000, medio: "nequi" }));
  assert.equal(r.status, 201);
  const recibo = await r.json();
  codigo = recibo.codigo;
  assert.equal(recibo.aporte.monto, 5);
  assert.equal(recibo.pago.simulado, true);
  assert.deepEqual(recibo.aporte.reparto, [{ hito: 0, monto: 5 }]);
  assert.equal(recibo.aporte.compromiso, createHash("sha256").update(codigo).digest("hex"));
  assert.equal(JSON.stringify(recibo.aporte).includes(codigo), false);
});

test("no se sube evidencia de un hito que aún no junta su monto", async () => {
  const r = await app.request(`/campanas/${id}/hitos/0/evidencias`, conArchivo(PNG, "factura.png", FUNDACION));
  assert.equal(r.status, 409);
});

test("un aporte grande se reparte entre hitos y el exceso se rechaza", async () => {
  const r = await app.request(`/campanas/${id}/aportes`, json({ monto: 10 }));
  assert.deepEqual((await r.json()).aporte.reparto, [{ hito: 0, monto: 7.5 }, { hito: 1, monto: 2.5 }]);
  const exceso = await app.request(`/campanas/${id}/aportes`, json({ monto: 100 }));
  assert.equal(exceso.status, 409);
  assert.equal((await exceso.json()).faltante, 22.5);
});

test("la fundación sube la evidencia y cualquiera puede verla y comprobar su hash", async () => {
  const ruta = `/campanas/${id}/hitos/0/evidencias`;
  assert.equal((await app.request(ruta, conArchivo(PNG, "factura.png", {}))).status, 403);
  const falso = new TextEncoder().encode("<script>alert(1)</script>");
  assert.equal((await app.request(ruta, conArchivo(falso, "factura.png", FUNDACION))).status, 415);
  const r = await app.request(ruta, conArchivo(PNG, "factura.png", FUNDACION));
  assert.equal(r.status, 201);
  const evidencia = await r.json();
  assert.equal(evidencia.sha256, createHash("sha256").update(PNG).digest("hex"));
  assert.equal(evidencia.nota, "Factura de la papelería");
  const archivo = await app.request(`/evidencias/${evidencia.sha256}`);
  assert.equal(archivo.headers.get("content-type"), "image/png");
  assert.deepEqual(new Uint8Array(await archivo.arrayBuffer()), PNG);
  assert.equal((await app.request(ruta, conArchivo(PNG, "otra.png", FUNDACION))).status, 409);
});

test("solo el verificador aprueba, y al aprobar se libera ese hito y nada más", async () => {
  const ruta = `/campanas/${id}/hitos/0/aprobacion`;
  assert.equal((await app.request(ruta, { method: "POST", headers: FUNDACION })).status, 403);
  assert.equal((await app.request(`/campanas/${id}/hitos/1/aprobacion`, { method: "POST", headers: VERIFICADOR })).status, 409);
  const r = await app.request(ruta, { method: "POST", headers: VERIFICADOR });
  assert.equal(r.status, 200);
  const c = await r.json();
  assert.deepEqual(c.hitos.map((h: { estado: string }) => h.estado), ["liberado", "recaudando", "pendiente"]);
  assert.deepEqual([c.recaudado, c.liberado, c.retenido], [15, 12.5, 2.5]);
  assert.equal((await app.request(ruta, { method: "POST", headers: VERIFICADOR })).status, 409);
});

test("el donante comprueba su aporte con el código y ve en qué va su hito", async () => {
  const r = await app.request("/aportes/verificar", json({ codigo }));
  assert.equal(r.status, 200);
  const comprobante = await r.json();
  assert.equal(comprobante.campana.id, id);
  assert.deepEqual(comprobante.destino.map((d: { estado: string }) => d.estado), ["liberado"]);
  assert.equal((await app.request(`/aportes/${comprobante.aporte.compromiso}`)).status, 200);
  assert.equal((await app.request("/aportes/verificar", json({ codigo: "PSE-00000000-AAAAAAAAAA" }))).status, 404);
});

test("el libro público lista los aportes sin códigos y sobrevive a un reinicio", async () => {
  const lista = await (await app.request("/campanas")).json();
  assert.equal(lista.length, 1);
  assert.equal("aportes" in lista[0], false);
  const detalle = await (await app.request(`/campanas/${id}`)).json();
  assert.equal(detalle.aportes.length, 2);
  const reabierto = new Almacen(dir).base;
  assert.deepEqual([reabierto.campanas.length, reabierto.aportes.length, reabierto.liberaciones.length], [1, 2, 1]);
});

test("con claves configuradas no basta decir el rol", async () => {
  const cerrada = crearApp({
    config: { ...config, claveFundacion: "clave-de-prueba" },
    almacen: new Almacen(mkdtempSync(join(dir, "cerrada-"))),
    escrow: new EscrowSimulado(),
  });
  assert.equal((await cerrada.request("/campanas", json(campana, FUNDACION))).status, 401);
  const conClave = await cerrada.request("/campanas", json(campana, { Authorization: "Bearer clave-de-prueba" }));
  assert.equal(conClave.status, 201);
});
