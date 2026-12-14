// El correo de gracias: qué dice, qué adjunta y la petición a Resend, sin red.
import assert from "node:assert/strict";
import { test } from "node:test";
import { CorreoResend, CorreoSimulado, armarGracias } from "../src/correo.ts";
import type { Adjunto, DatosGracias } from "../src/correo.ts";

const DIRECCION = "donante@ejemplo.com";
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
const datos: DatosGracias = {
  compromiso: "b".repeat(64),
  campana: "Regreso a clases <útiles>",
  hito: 1,
  titulo: "Útiles del niño 2",
  liberado: 12.5,
  montoCop: 20_000,
  evidencias: [{ nombre: "factura.png", nota: "Factura de la papelería" }],
  enlaceLiberacion: "https://stellar.expert/explorer/testnet/tx/abc",
  enlaceCampana: "http://localhost:5173/?campana=c-1#campanas",
  correoBorrado: true,
};

test("las gracias nombran la meta, lo liberado, el aporte y la evidencia", () => {
  const { asunto, texto, html } = armarGracias(datos);
  assert.match(asunto, /Gracias/);
  assert.match(texto, /Hiciste esto posible/);
  assert.match(texto, /Hito 2: Útiles del niño 2/);
  assert.match(texto, /12,5 USDC/);
  assert.match(texto, /\$20\.000/);
  assert.match(texto, /factura\.png: Factura de la papelería/);
  assert.match(texto, /stellar\.expert/);
  assert.match(texto, /Ya borramos tu correo/);
  // El título de la campaña lo escribe la fundación: en el HTML va escapado.
  assert.equal(html.includes("<útiles>"), false);
  assert.match(html, /&lt;útiles&gt;/);
});

test("si queda otra meta por avisar, el correo dice que la dirección sigue guardada", () => {
  const { texto } = armarGracias({ ...datos, correoBorrado: false, enlaceLiberacion: null });
  assert.match(texto, /guardamos tu correo solo hasta avisarte/);
  assert.equal(texto.includes("Liberación en Stellar"), false);
});

test("a Resend le llega la evidencia adjunta en base64 y una llave por aporte y meta", async () => {
  const vistas: RequestInit[] = [];
  const correo = new CorreoResend("llave-de-prueba", "Semillero <no-reply@ejemplo.com>", async (_url, init) => {
    vistas.push(init);
    return new Response(JSON.stringify({ id: "envio-2" }), { status: 200 });
  });
  const adjunto: Adjunto = { nombre: "factura.png", tipo: "image/png", contenido: PNG };
  assert.deepEqual(await correo.enviarGracias(DIRECCION, datos, [adjunto]), { enviado: true, id: "envio-2" });
  const encabezados = vistas[0].headers as Record<string, string>;
  assert.equal(encabezados["Idempotency-Key"], `gracias-${datos.compromiso}-1`);
  const cuerpo = JSON.parse(vistas[0].body as string);
  assert.deepEqual(cuerpo.to, [DIRECCION]);
  assert.deepEqual(cuerpo.attachments, [
    { filename: "factura.png", content: Buffer.from(PNG).toString("base64"), content_type: "image/png" },
  ]);
  // Sin evidencia que adjuntar, la petición no lleva el campo.
  await correo.enviarGracias(DIRECCION, datos, []);
  assert.equal("attachments" in JSON.parse(vistas[1].body as string), false);
});

test("si Resend falla, las gracias avisan sin lanzar; sin llave no sale nada", async () => {
  const caido = new CorreoResend("x", "y", async () => { throw new Error("sin red"); });
  assert.equal((await caido.enviarGracias(DIRECCION, datos, [])).enviado, false);
  assert.match((await new CorreoSimulado().enviarGracias()).motivo ?? "", /sin llave/);
});
