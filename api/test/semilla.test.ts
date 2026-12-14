// La semilla: tres campañas de prueba, cada una en un momento distinto, sembradas por las mismas rutas.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { Almacen } from "../src/almacen.ts";
import { crearApp } from "../src/app.ts";
import { leerConfig } from "../src/config.ts";
import { EscrowSimulado } from "../src/escrow/simulado.ts";
import { sembrar } from "../src/semilla.ts";

const carpetas: string[] = [];
after(() => carpetas.forEach((dir) => rmSync(dir, { recursive: true, force: true })));

function servicio(entorno: Record<string, string> = {}) {
  const dir = mkdtempSync(join(tmpdir(), "raiz-semilla-"));
  carpetas.push(dir);
  const config = leerConfig({ ESCROW: "simulado", DATOS: dir, ...entorno });
  const almacen = new Almacen(dir);
  return { config, almacen, app: crearApp({ config, almacen, escrow: new EscrowSimulado() }) };
}

interface Vista { titulo: string; recaudado: number; meta: number; hitos: { estado: string; evidencias: { url: string }[] }[] }

test("deja tres campañas: una liberando, una esperando al verificador y una que apenas empieza", async () => {
  const { app, config } = servicio();
  const sembrado = await sembrar(app, config);
  assert.equal(sembrado.campanas, 3);
  const lista = await (await app.request("/campanas")).json() as Vista[];
  assert.deepEqual(lista.map((c) => [c.titulo, c.hitos.map((h) => h.estado)]), [
    ["Regreso a clases: útiles para tres niños", ["liberado", "recaudando", "pendiente"]],
    ["Huerta escolar para el colegio", ["en_revision", "recaudando"]],
    ["Biblioteca viajera para las veredas", ["recaudando"]],
  ]);
  assert.deepEqual(lista.map((c) => [c.recaudado, c.meta]), [[17.5, 37.5], [10, 25], [4, 20]]);
});

test("el código de ejemplo abre un aporte cuya meta ya se liberó, con su factura a la vista", async () => {
  const { app, config } = servicio();
  const { codigoDeEjemplo } = await sembrar(app, config);
  const r = await app.request("/aportes/verificar", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ codigo: codigoDeEjemplo }),
  });
  assert.equal(r.status, 200);
  const comprobante = await r.json() as { campana: { id: string }; destino: { hito: number; estado: string }[] };
  assert.deepEqual(comprobante.destino.map((d) => [d.hito, d.estado]), [[0, "liberado"]]);
  const campana = await (await app.request(`/campanas/${comprobante.campana.id}`)).json() as Vista;
  const archivo = await app.request(new URL(campana.hitos[0].evidencias[0].url).pathname);
  assert.equal(archivo.headers.get("content-type"), "image/jpeg");
  assert.ok((await archivo.arrayBuffer()).byteLength > 10_000);
});

test("no depende de la tasa de pesos y respeta las claves de rol", async () => {
  const { app, config, almacen } = servicio({ COP_POR_USD: "4200", CLAVE_FUNDACION: "clave-f", CLAVE_VERIFICADOR: "clave-v" });
  await sembrar(app, config);
  assert.equal(almacen.base.campanas.length, 3);
  assert.equal(almacen.base.liberaciones.length, 1);
  assert.deepEqual(almacen.avisos, []);
});
