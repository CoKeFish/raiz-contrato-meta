import assert from "node:assert/strict";
import { test } from "node:test";
import {
  Rechazo, aUsd, compromisoDe, estadoDeHitos, nuevoRecibo, repartir, resumen, sumar, validarCampana,
} from "../src/dominio.ts";
import type { Base, Campana } from "../src/dominio.ts";

const hitos = [
  { titulo: "Útiles", descripcion: "", monto: 12.5 },
  { titulo: "Refrigerios", descripcion: "", monto: 12.5 },
  { titulo: "Taller", descripcion: "", monto: 25 },
];
const campana: Campana = {
  id: "c-1", titulo: "Regreso a clases", descripcion: "", creada: "2026-12-12T00:00:00Z", hitos,
  escrow: { id: "SIMULADO-1", modo: "simulado", tx: null },
};
const base = (aportes: number[], evidencias: number[] = [], liberados: number[] = []): Base => ({
  campanas: [campana],
  aportes: aportes.map((monto, i) => ({
    compromiso: `x${i}`, campana: "c-1", monto, montoCop: monto * 4000, medio: "pse",
    fecha: "", reparto: [], tx: null,
  })),
  evidencias: evidencias.map((hito) => ({
    sha256: `h${hito}`, campana: "c-1", hito, nombre: "f.png", tipo: "image/png", tamano: 1,
    nota: "", fecha: "", tx: null,
  })),
  liberaciones: liberados.map((hito) => ({
    campana: "c-1", hito, monto: hitos[hito].monto, recibido: hitos[hito].monto, fecha: "",
    txAprobacion: null, txLiberacion: null,
  })),
});
const rechaza = (accion: () => unknown, estado: number) =>
  assert.throws(accion, (e) => e instanceof Rechazo && e.estado === estado);

test("una campaña válida conserva sus hitos y montos", () => {
  const c = validarCampana({ titulo: " Regreso a clases ", descripcion: "", hitos });
  assert.equal(c.titulo, "Regreso a clases");
  assert.deepEqual(c.hitos.map((h) => h.monto), [12.5, 12.5, 25]);
});

test("una campaña sin hitos o con montos mal formados se rechaza", () => {
  rechaza(() => validarCampana({ titulo: "Sin hitos", descripcion: "", hitos: [] }), 400);
  for (const monto of [0, -5, 1.005, "10", Number.NaN, 20_000]) {
    rechaza(() => validarCampana({ titulo: "Monto raro", descripcion: "", hitos: [{ titulo: "Uno", descripcion: "", monto }] }), 400);
  }
});

test("un aporte llena los hitos en orden y puede caer en dos", () => {
  assert.deepEqual(repartir(hitos, 0, 5), [{ hito: 0, monto: 5 }]);
  assert.deepEqual(repartir(hitos, 5, 10), [{ hito: 0, monto: 7.5 }, { hito: 1, monto: 2.5 }]);
  assert.deepEqual(repartir(hitos, 25, 25), [{ hito: 2, monto: 25 }]);
});

test("no se acepta más de lo que le falta a la campaña ni menos del mínimo", () => {
  assert.throws(() => repartir(hitos, 40, 10.01), (e) => e instanceof Rechazo && e.estado === 409 && e.datos.faltante === 10);
  rechaza(() => repartir(hitos, 50, 1), 409);
  rechaza(() => repartir(hitos, 0, 0.1), 400);
  rechaza(() => repartir(hitos, 0, 1.234), 400);
});

test("el estado de cada hito sigue a lo recaudado, la evidencia y la liberación", () => {
  const estados = (b: Base) => estadoDeHitos(campana, b).map((h) => h.estado);
  assert.deepEqual(estados(base([])), ["recaudando", "pendiente", "pendiente"]);
  assert.deepEqual(estados(base([12.5, 3])), ["financiado", "recaudando", "pendiente"]);
  assert.deepEqual(estados(base([12.5, 3], [0])), ["en_revision", "recaudando", "pendiente"]);
  assert.deepEqual(estados(base([12.5, 12.5, 25], [0, 1], [0])), ["liberado", "en_revision", "financiado"]);
});

test("el resumen separa lo retenido de lo liberado", () => {
  const r = resumen(campana, base([12.5, 12.5, 5], [0], [0]));
  assert.deepEqual([r.meta, r.recaudado, r.liberado, r.retenido, r.hitosLiberados], [50, 30, 12.5, 17.5, 1]);
});

test("las sumas de dinero no arrastran errores de coma flotante", () => {
  assert.equal(sumar([0.1, 0.2]), 0.3);
  assert.equal(aUsd(50_000, 4000), 12.5);
  assert.equal(aUsd(1_000, 4000), 0.25);
});

test("el recibo se comprueba con su código y no revela nada más", () => {
  const a = nuevoRecibo("PSE-00012345");
  const b = nuevoRecibo("PSE-00012345");
  assert.match(a.codigo, /^PSE-00012345-[A-Z2-9]{10}$/);
  assert.equal(compromisoDe(a.codigo), a.compromiso);
  assert.equal(compromisoDe(`  ${a.codigo.toLowerCase()} `), a.compromiso);
  assert.notEqual(a.compromiso, b.compromiso);
  assert.match(a.compromiso, /^[0-9a-f]{64}$/);
});
