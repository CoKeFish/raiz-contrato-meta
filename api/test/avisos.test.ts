// Aviso al donante: su correo vive aparte del libro público solo hasta que su meta se libera,
// y ahí recibe las gracias con la evidencia adjunta.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { Almacen } from "../src/almacen.ts";
import { crearApp } from "../src/app.ts";
import { leerConfig } from "../src/config.ts";
import type { Adjunto, Correo, DatosGracias, Envio } from "../src/correo.ts";
import { EscrowSimulado } from "../src/escrow/simulado.ts";

const DIRECCION = "donante@ejemplo.com";
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
const FUNDACION = { "x-rol": "fundacion" };
const VERIFICADOR = { "x-rol": "verificador" };
const json = (cuerpo: unknown, encabezados: Record<string, string> = {}) => ({
  method: "POST", body: JSON.stringify(cuerpo), headers: { "Content-Type": "application/json", ...encabezados },
});
function factura(nombre: string, relleno: number) {
  const formulario = new FormData();
  formulario.set("archivo", new File([new Uint8Array([...PNG, relleno])], nombre));
  formulario.set("nota", "Factura de la papelería");
  return { method: "POST", body: formulario, headers: FUNDACION };
}

// El recorrido completo contra el servicio, con un correo que solo anota lo que le piden enviar.
const dir = mkdtempSync(join(tmpdir(), "raiz-gracias-"));
after(() => rmSync(dir, { recursive: true, force: true }));
const gracias: { para: string; datos: DatosGracias; adjuntos: Adjunto[] }[] = [];
let respuesta: Envio = { enviado: true, id: "gracias-de-prueba" };
const espia: Correo = {
  modo: "resend",
  async enviarRecibo() {
    return { enviado: true };
  },
  async enviarGracias(para, d, adjuntos) {
    gracias.push({ para, datos: d, adjuntos });
    return respuesta;
  },
};
const almacen = new Almacen(dir);
const config = leerConfig({ ESCROW: "simulado", DATOS: dir, URL_WEB: "http://localhost:5173" });
const app = crearApp({ config, almacen, escrow: new EscrowSimulado(), correo: espia });
const avisosEnDisco = () => readFileSync(join(dir, "avisos.json"), "utf8");

let id = "";
let compromiso = "";
test("el correo de quien aporta queda aparte del libro y ninguna ruta lo muestra", async () => {
  const creada = await app.request("/campanas", json({
    titulo: "Regreso a clases", descripcion: "Útiles",
    hitos: [1, 2].map((n) => ({ titulo: `Útiles del niño ${n}`, descripcion: "", monto: 10 })),
  }, FUNDACION));
  id = (await creada.json()).id;
  // 15 USDC: llena la primera meta (10) y deja 5 en la segunda.
  const r = await app.request(`/campanas/${id}/aportes`, json({ montoCop: 60_000, medio: "pse", correo: DIRECCION }));
  assert.equal(r.status, 201);
  const cuerpo = await r.json();
  compromiso = cuerpo.aporte.compromiso;
  assert.deepEqual(almacen.avisos, [{ compromiso, campana: id, correo: DIRECCION, montoCop: 60_000, hitos: [0, 1] }]);
  assert.equal(avisosEnDisco().includes(DIRECCION), true);
  assert.equal(readFileSync(join(dir, "base.json"), "utf8").includes(DIRECCION), false);
  for (const ruta of ["/campanas", `/campanas/${id}`, `/aportes/${compromiso}`, "/estado"]) {
    assert.equal((await (await app.request(ruta)).text()).includes(DIRECCION), false, ruta);
  }
  assert.equal(JSON.stringify(cuerpo).includes(DIRECCION), false);
});

test("al liberarse la primera meta salen las gracias con la evidencia adjunta", async () => {
  assert.equal((await app.request(`/campanas/${id}/hitos/0/evidencias`, factura("factura-1.png", 1))).status, 201);
  const r = await app.request(`/campanas/${id}/hitos/0/aprobacion`, { method: "POST", headers: VERIFICADOR });
  assert.equal(r.status, 200);
  const cuerpo = await r.json();
  assert.deepEqual(cuerpo.avisos, { enviados: 1, fallidos: 0 });
  assert.equal(JSON.stringify(cuerpo).includes(DIRECCION), false);
  assert.equal(gracias.length, 1);
  assert.equal(gracias[0].para, DIRECCION);
  assert.deepEqual(gracias[0].datos, {
    compromiso, campana: "Regreso a clases", hito: 0, titulo: "Útiles del niño 1", liberado: 10, montoCop: 60_000,
    evidencias: [{ nombre: "factura-1.png", nota: "Factura de la papelería" }],
    enlaceLiberacion: null,
    enlaceCampana: `http://localhost:5173/?campana=${id}#campanas`,
    correoBorrado: false,
  });
  assert.equal(gracias[0].adjuntos.length, 1);
  assert.equal(gracias[0].adjuntos[0].nombre, "factura-1.png");
  assert.equal(gracias[0].adjuntos[0].tipo, "image/png");
  assert.deepEqual(new Uint8Array(gracias[0].adjuntos[0].contenido), new Uint8Array([...PNG, 1]));
  // Su aporte también fue a la segunda meta: la dirección sigue guardada solo para esa.
  assert.deepEqual(almacen.avisos.map((a) => a.hitos), [[1]]);
});

test("con la última meta de su aporte, la dirección desaparece aunque el correo falle", async () => {
  respuesta = { enviado: false, motivo: "El servicio de correo respondió 500" };
  // Otro donante, sin correo, completa la segunda meta: a ese no hay a quién avisar.
  assert.equal((await app.request(`/campanas/${id}/aportes`, json({ montoCop: 20_000, medio: "nequi" }))).status, 201);
  assert.equal((await app.request(`/campanas/${id}/hitos/1/evidencias`, factura("factura-2.png", 2))).status, 201);
  const r = await app.request(`/campanas/${id}/hitos/1/aprobacion`, { method: "POST", headers: VERIFICADOR });
  assert.equal(r.status, 200);
  const cuerpo = await r.json();
  assert.deepEqual(cuerpo.avisos, { enviados: 0, fallidos: 1 });
  assert.equal(cuerpo.hitos[1].estado, "liberado");
  assert.equal(gracias.length, 2);
  assert.equal(gracias[1].datos.hito, 1);
  assert.equal(gracias[1].datos.correoBorrado, true);
  assert.deepEqual(almacen.avisos, []);
  assert.equal(avisosEnDisco().includes(DIRECCION), false);
});

test("sin llave de correo, la dirección ni siquiera se guarda", async () => {
  const otro = mkdtempSync(join(tmpdir(), "raiz-gracias-sin-llave-"));
  try {
    const almacenSinLlave = new Almacen(otro);
    const sinLlave = crearApp({
      config: leerConfig({ ESCROW: "simulado", DATOS: otro }), almacen: almacenSinLlave, escrow: new EscrowSimulado(),
    });
    const creada = await sinLlave.request("/campanas", json({
      titulo: "Huerta", descripcion: "", hitos: [{ titulo: "Semillas", descripcion: "", monto: 10 }],
    }, FUNDACION));
    const campana = (await creada.json()).id;
    const r = await sinLlave.request(`/campanas/${campana}/aportes`, json({ montoCop: 20_000, medio: "pse", correo: DIRECCION }));
    assert.equal(r.status, 201);
    assert.deepEqual(almacenSinLlave.avisos, []);
  } finally {
    rmSync(otro, { recursive: true, force: true });
  }
});
