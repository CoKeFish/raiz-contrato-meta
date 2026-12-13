// Recibo por correo: validación, contenido y la petición a Resend, sin red.
import assert from "node:assert/strict";
import { test } from "node:test";
import { CorreoResend, CorreoSimulado, armarRecibo, validarCorreo } from "../src/correo.ts";
import type { DatosRecibo } from "../src/correo.ts";
import { Rechazo } from "../src/dominio.ts";

const datos: DatosRecibo = {
  codigo: "NEQUI-48213377-K7Q2M9XWAB",
  compromiso: "a".repeat(64),
  campana: "Regreso a clases <útiles>",
  monto: 5,
  montoCop: 20_000,
  medio: "nequi",
  fecha: "2026-12-13T15:40:00.000Z",
  destino: [{ hito: 1, titulo: "Útiles del niño 2", monto: 5 }],
  enlaceTx: "https://stellar.expert/explorer/testnet/tx/abc",
};

test("acepta direcciones con forma de correo y rechaza las demás", () => {
  assert.equal(validarCorreo("  donante@ejemplo.com "), "donante@ejemplo.com");
  for (const malo of ["", "sin-arroba", "a@b", "dos@@ejemplo.com", "con espacio@ejemplo.com", 42, null, "x".repeat(250) + "@ejemplo.com"]) {
    assert.throws(() => validarCorreo(malo), (e: unknown) => e instanceof Rechazo && e.estado === 400);
  }
});

test("el recibo lleva el código, el monto en pesos y a qué hito va", () => {
  const { asunto, texto, html } = armarRecibo(datos);
  assert.match(asunto, /Regreso a clases/);
  assert.match(texto, /NEQUI-48213377-K7Q2M9XWAB/);
  assert.match(texto, /\$20\.000/);
  assert.match(texto, /Hito 2: Útiles del niño 2/);
  assert.match(texto, /stellar\.expert/);
  // El título de la campaña lo escribe la fundación: en el HTML va escapado.
  assert.equal(html.includes("<útiles>"), false);
  assert.match(html, /&lt;útiles&gt;/);
});

test("sin llave no se envía nada y el servicio lo dice", async () => {
  const envio = await new CorreoSimulado().enviarRecibo();
  assert.equal(envio.enviado, false);
  assert.match(envio.motivo ?? "", /sin llave/);
});

test("con llave arma la petición a Resend y devuelve el id del envío", async () => {
  const vistas: { url: string; init: RequestInit }[] = [];
  const correo = new CorreoResend("llave-de-prueba", "Semillero <no-reply@ejemplo.com>", async (url, init) => {
    vistas.push({ url, init });
    return new Response(JSON.stringify({ id: "envio-1" }), { status: 200 });
  });
  const envio = await correo.enviarRecibo("donante@ejemplo.com", datos);
  assert.deepEqual(envio, { enviado: true, id: "envio-1" });
  assert.equal(vistas[0].url, "https://api.resend.com/emails");
  const encabezados = vistas[0].init.headers as Record<string, string>;
  assert.equal(encabezados.Authorization, "Bearer llave-de-prueba");
  assert.equal(encabezados["Idempotency-Key"], `recibo-${datos.compromiso}`);
  const cuerpo = JSON.parse(vistas[0].init.body as string);
  assert.equal(cuerpo.from, "Semillero <no-reply@ejemplo.com>");
  assert.deepEqual(cuerpo.to, ["donante@ejemplo.com"]);
  assert.match(cuerpo.text, /NEQUI-48213377-K7Q2M9XWAB/);
});

test("si Resend falla o no responde, avisa sin lanzar", async () => {
  const rechazado = new CorreoResend("x", "y", async () => new Response("{}", { status: 422 }));
  assert.deepEqual(await rechazado.enviarRecibo("donante@ejemplo.com", datos), {
    enviado: false, motivo: "El servicio de correo respondió 422",
  });
  const caido = new CorreoResend("x", "y", async () => { throw new Error("sin red"); });
  assert.equal((await caido.enviarRecibo("donante@ejemplo.com", datos)).enviado, false);
});
