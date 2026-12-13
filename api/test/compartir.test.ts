// Los enlaces para compartir: qué dice el mensaje y a dónde apunta el botón de cada red.
import assert from "node:assert/strict";
import { test } from "node:test";
import { ENLACE_EN_X, LIMITE_X, MOMENTOS, REDES, armarCompartir, validarUrl } from "../src/compartir.ts";
import type { DatosCompartir } from "../src/compartir.ts";
import { Rechazo } from "../src/dominio.ts";

const PAGINA = "https://semillero.ejemplo.org/?campana=c-1234abcd";
const base: DatosCompartir = {
  momento: "campana", campana: "Huerta escolar", meta: 100, recaudado: 25.5, url: PAGINA,
};

test("el mensaje de la campaña dice cuánto va y cada red recibe su enlace", () => {
  const c = armarCompartir(base);
  assert.equal(c.titulo, "Semillero de metas: Huerta escolar");
  assert.match(c.texto, /^Apoya «Huerta escolar» en Semillero de metas: van 25,5 de 100 USDC \(25 %\)\./);
  assert.equal(c.url, PAGINA);
  assert.deepEqual(Object.keys(c.redes), [...REDES]);

  const whatsapp = new URL(c.redes.whatsapp);
  assert.equal(whatsapp.origin + whatsapp.pathname, "https://wa.me/");
  assert.equal(whatsapp.searchParams.get("text"), `${c.texto} ${PAGINA}`);

  const x = new URL(c.redes.x);
  assert.equal(x.origin + x.pathname, "https://x.com/intent/tweet");
  assert.equal(x.searchParams.get("text"), c.texto);
  assert.equal(x.searchParams.get("url"), PAGINA);

  assert.equal(new URL(c.redes.facebook).searchParams.get("u"), PAGINA);
  const telegram = new URL(c.redes.telegram);
  assert.equal(telegram.origin + telegram.pathname, "https://t.me/share/url");
  assert.equal(telegram.searchParams.get("url"), PAGINA);
  assert.equal(telegram.searchParams.get("text"), c.texto);
  assert.equal(new URL(c.redes.linkedin).searchParams.get("url"), PAGINA);

  assert.ok(c.redes.correo.startsWith("mailto:?subject="));
  assert.ok(decodeURIComponent(c.redes.correo).endsWith(`${c.texto}\n\n${PAGINA}`));
});

test("una campaña que ya juntó todo cambia el mensaje", () => {
  const c = armarCompartir({ ...base, recaudado: 100 });
  assert.match(c.texto, /ya juntó su meta de 100 USDC/);
  assert.equal(c.texto.includes("Apoya"), false);
});

test("después de aportar, el mensaje no lleva monto ni nada del recibo", () => {
  const c = armarCompartir({ ...base, momento: "aporte" });
  assert.match(c.texto, /^Acabo de aportar a «Huerta escolar»/);
  assert.equal(/\d/.test(c.texto), false);
});

test("un hito liberado se comparte con su título y lo que se entregó", () => {
  const c = armarCompartir({ ...base, momento: "hito", hito: { titulo: "Semillas y herramientas", monto: 40 } });
  assert.match(c.texto, /^Meta cumplida en «Huerta escolar»: Semillas y herramientas\. Se liberaron 40 USDC/);
  assert.throws(() => armarCompartir({ ...base, momento: "hito" }), Rechazo);
});

test("con los títulos más largos que acepta una campaña, el mensaje sigue cabiendo en X", () => {
  const largo = "T".repeat(80);
  for (const momento of MOMENTOS) {
    const c = armarCompartir({
      momento, campana: largo, meta: 10_000.55, recaudado: 9_999.45, url: PAGINA,
      hito: { titulo: largo, monto: 10_000 },
    });
    const enX = c.texto.length + 1 + ENLACE_EN_X;
    assert.ok(enX <= LIMITE_X, `${momento}: ${enX} caracteres`);
    assert.ok(c.texto.includes("…"));
  }
});

test("los caracteres raros del título viajan codificados y no rompen el enlace", () => {
  const c = armarCompartir({ ...base, campana: "Niños & niñas: 100% #felices?" });
  assert.equal(c.redes.x.includes(" "), false);
  assert.equal(c.redes.x.includes("#"), false);
  assert.equal(new URL(c.redes.x).searchParams.get("text"), c.texto);
  assert.equal(new URL(c.redes.x).searchParams.get("url"), PAGINA);
});

test("solo se comparten direcciones http o https", () => {
  assert.equal(validarUrl(" https://semillero.ejemplo.org/#campanas "), "https://semillero.ejemplo.org/#campanas");
  assert.equal(validarUrl("http://localhost:5173"), "http://localhost:5173/");
  for (const mala of ["javascript:alert(1)", "data:text/html,hola", "semillero.ejemplo.org", "", 7, null, `https://a.co/${"x".repeat(300)}`]) {
    assert.throws(() => validarUrl(mala), (e: unknown) => e instanceof Rechazo && e.estado === 400);
  }
});
