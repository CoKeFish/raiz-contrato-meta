// La ruta de compartir: qué entrega en cada momento de la campaña y qué rechaza.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { Almacen } from "../src/almacen.ts";
import { crearApp } from "../src/app.ts";
import { leerConfig } from "../src/config.ts";
import { EscrowSimulado } from "../src/escrow/simulado.ts";

const dir = mkdtempSync(join(tmpdir(), "raiz-compartir-"));
after(() => rmSync(dir, { recursive: true, force: true }));

const WEB = "https://semillero.ejemplo.org";
const config = leerConfig({ ESCROW: "simulado", DATOS: dir, URL_WEB: `${WEB}/` });
const app = crearApp({ config, almacen: new Almacen(dir), escrow: new EscrowSimulado() });
const FUNDACION = { "x-rol": "fundacion" };
const json = (cuerpo: unknown, encabezados: Record<string, string> = {}) => ({
  method: "POST", body: JSON.stringify(cuerpo), headers: { "Content-Type": "application/json", ...encabezados },
});
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);

let id = "";
const compartir = (consulta = "") => app.request(`/campanas/${id}/compartir${consulta}`);

test("una campaña nueva se comparte con su avance y la dirección de la página", async () => {
  const r = await app.request("/campanas", json({
    titulo: "Huerta escolar", descripcion: "Una huerta para el colegio",
    hitos: ["Semillas y herramientas", "Riego"].map((titulo) => ({ titulo, descripcion: "", monto: 10 })),
  }, FUNDACION));
  id = (await r.json()).id;

  const c = await (await compartir()).json();
  assert.equal(c.momento, "campana");
  assert.equal(c.url, `${WEB}/?campana=${id}#campanas`);
  assert.match(c.texto, /^Apoya «Huerta escolar» en Semillero de metas: van 0 de 20 USDC \(0 %\)/);
  assert.equal(c.prueba, null);
  assert.deepEqual(Object.keys(c.redes), ["whatsapp", "x", "facebook", "telegram", "linkedin", "correo"]);
  assert.equal(new URL(c.redes.x).searchParams.get("url"), c.url);
});

test("sin URL_WEB, los enlaces llevan a la página local del front", async () => {
  const local = crearApp({
    config: leerConfig({ ESCROW: "simulado", DATOS: dir }), almacen: new Almacen(dir), escrow: new EscrowSimulado(),
  });
  const c = await (await local.request(`/campanas/${id}/compartir`)).json();
  assert.equal(c.url, `http://localhost:5173/?campana=${id}#campanas`);
});

test("el front puede decir qué página se comparte, si es http o https", async () => {
  const pagina = "https://otra.ejemplo.org/campanas/huerta?ref=boton";
  const c = await (await compartir(`?url=${encodeURIComponent(pagina)}`)).json();
  assert.equal(c.url, pagina);
  assert.equal(new URL(c.redes.facebook).searchParams.get("u"), pagina);

  const mala = await compartir(`?url=${encodeURIComponent("javascript:alert(1)")}`);
  assert.equal(mala.status, 400);
  assert.match((await mala.json()).error, /^url:/);
});

test("lo que no se puede compartir se rechaza con su motivo", async () => {
  assert.equal((await app.request("/campanas/c-noexiste/compartir")).status, 404);
  assert.equal((await compartir("?momento=cumpleanos")).status, 400);
  assert.equal((await compartir("?momento=hito")).status, 400);
  assert.equal((await compartir("?momento=hito&hito=7")).status, 404);
  const sinLiberar = await compartir("?momento=hito&hito=0");
  assert.equal(sinLiberar.status, 409);
  assert.equal((await sinLiberar.json()).error, "Ese hito todavía no se ha liberado");
});

test("después de un aporte cambia el avance y el donante comparte sin mostrar su recibo", async () => {
  const aporte = await (await app.request(`/campanas/${id}/aportes`, json({ montoCop: 40_000, medio: "pse" }))).json();
  const campana = await (await compartir()).json();
  assert.match(campana.texto, /van 10 de 20 USDC \(50 %\)/);

  const c = await (await compartir("?momento=aporte")).json();
  assert.match(c.texto, /^Acabo de aportar a «Huerta escolar»/);
  const todo = JSON.stringify(c);
  assert.equal(todo.includes(aporte.codigo), false);
  assert.equal(todo.includes(aporte.aporte.compromiso), false);
});

test("un hito liberado se comparte como meta cumplida", async () => {
  const formulario = new FormData();
  formulario.set("archivo", new File([PNG], "factura.png"));
  const evidencia = await app.request(`/campanas/${id}/hitos/0/evidencias`, { method: "POST", body: formulario, headers: FUNDACION });
  assert.equal(evidencia.status, 201);
  const aprobacion = await app.request(`/campanas/${id}/hitos/0/aprobacion`, { method: "POST", headers: { "x-rol": "verificador" } });
  assert.equal(aprobacion.status, 200);

  const c = await (await compartir("?momento=hito&hito=0")).json();
  assert.equal(c.momento, "hito");
  assert.match(c.texto, /^Meta cumplida en «Huerta escolar»: Semillas y herramientas\. Se liberaron 10 USDC/);
  // En el escrow simulado no hay transacción que enlazar.
  assert.equal(c.prueba, null);
  assert.equal((await compartir("?momento=hito&hito=1")).status, 409);
});
