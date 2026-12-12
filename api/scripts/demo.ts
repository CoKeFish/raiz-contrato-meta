// Recorre una campaña de punta a punta contra el servicio en marcha:
// la fundación arma la campaña, dos donantes aportan en pesos, la fundación sube la
// evidencia del primer hito, el verificador la aprueba y el escrow libera ese hito.
//
//   npm run demo                                  crea una campaña nueva en http://localhost:4010
//   npm run demo -- --url http://otro:4010        contra otro servicio
//   npm run demo -- --campana c-1234abcd          continúa una campaña que ya existe
//   npm run demo -- --evidencia ./factura.pdf     usa ese archivo como evidencia
import { readFileSync } from "node:fs";
import { basename } from "node:path";

const opcion = (nombre: string) => {
  const i = process.argv.indexOf(`--${nombre}`);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const url = (opcion("url") ?? "http://localhost:4010").replace(/\/+$/, "");
const FUNDACION = { "x-rol": "fundacion" };
const VERIFICADOR = { "x-rol": "verificador" };
// Un PNG mínimo, para que el recorrido no dependa de tener un archivo a la mano.
const PIXEL = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);

async function pedir(ruta: string, inicio: RequestInit = {}) {
  const r = await fetch(url + ruta, inicio);
  const datos = await r.json();
  if (!r.ok) throw new Error(`${ruta} respondió ${r.status}: ${JSON.stringify(datos)}`);
  return datos;
}
const conJson = (cuerpo: unknown, encabezados = {}) => ({
  method: "POST", body: JSON.stringify(cuerpo), headers: { "Content-Type": "application/json", ...encabezados },
});
const pesos = (n: number) => `$${Math.round(n).toLocaleString("es-CO")}`;

const estado = await pedir("/estado");
console.log(`Servicio en ${url} · escrow ${estado.modo}${estado.red ? ` (${estado.red})` : ""}`);
if (estado.modo === "testnet") console.log(`Cuenta puente ${estado.plataforma} · ${estado.saldoPuente} USDC de prueba`);

let campana = opcion("campana")
  ? await pedir(`/campanas/${opcion("campana")}`)
  : await pedir("/campanas", conJson({
      titulo: "Regreso a clases: útiles para tres niños",
      descripcion: "Un mes de útiles y materiales para tres niños del programa de refuerzo escolar y lectura. " +
        "Cada hito cubre a un niño y se libera cuando la fundación muestra la factura de la compra.",
      hitos: ["primer", "segundo", "tercer"].map((cual) => ({
        titulo: `Útiles del ${cual} niño`, descripcion: "Cuadernos, lápices, colores y morral.", monto: 12.5,
      })),
    }, FUNDACION));
console.log(`\nCampaña ${campana.id}: ${campana.titulo}`);
console.log(`  meta ${campana.meta} USDC (${pesos(campana.meta * campana.copPorUsd)}) en ${campana.hitos.length} hitos`);
if (campana.escrow.enlace) console.log(`  escrow: ${campana.escrow.enlace}`);

const hito = campana.hitos.find((h: { estado: string }) => h.estado !== "liberado");
if (!hito) throw new Error("La campaña ya liberó todos sus hitos");
console.log(`\nHito ${hito.n + 1}: ${hito.titulo} · ${hito.estado}`);

// Dos donantes completan lo que le falta al hito: uno paga 60 % por PSE y otro el resto por Nequi.
let codigo = "";
const falta = Math.round((hito.monto - hito.cubierto) * 100) / 100;
if (falta > 0) {
  const primero = Math.floor(falta * 60) / 100;
  for (const [medio, monto] of [["pse", primero], ["nequi", Math.round((falta - primero) * 100) / 100]] as const) {
    if (monto < 0.5) continue;
    const recibo = await pedir(`/campanas/${campana.id}/aportes`, conJson({ monto, medio }));
    codigo = recibo.codigo;
    console.log(`  aporte de ${pesos(recibo.aporte.montoCop)} por ${medio} · recibo ${recibo.codigo}`);
    if (recibo.aporte.enlace) console.log(`    ${recibo.aporte.enlace}`);
  }
}

const rutaEvidencia = opcion("evidencia");
const formulario = new FormData();
formulario.set("archivo", new File([rutaEvidencia ? readFileSync(rutaEvidencia) : PIXEL], rutaEvidencia ? basename(rutaEvidencia) : "factura.png"));
formulario.set("nota", "Factura de la compra de útiles");
const evidencia = await pedir(`/campanas/${campana.id}/hitos/${hito.n}/evidencias`, { method: "POST", body: formulario, headers: FUNDACION });
console.log(`  evidencia subida: ${evidencia.url}`);
console.log(`    sha256 ${evidencia.sha256}`);

campana = await pedir(`/campanas/${campana.id}/hitos/${hito.n}/aprobacion`, { method: "POST", headers: VERIFICADOR });
const liberacion = campana.hitos[hito.n].liberacion;
console.log(`  aprobado y liberado: ${liberacion.monto} USDC, la fundación recibió ${liberacion.recibido ?? "(sin medir)"}`);
if (liberacion.enlaceLiberacion) console.log(`    ${liberacion.enlaceLiberacion}`);

if (codigo) {
  const comprobante = await pedir("/aportes/verificar", conJson({ codigo }));
  console.log(`\nEl donante comprueba su recibo: su aporte fue al hito "${comprobante.destino[0].titulo}", hoy ${comprobante.destino[0].estado}.`);
}
const cadena = await pedir(`/campanas/${campana.id}/cadena`);
console.log(`Campaña: recaudado ${campana.recaudado}, liberado ${campana.liberado}, retenido ${campana.retenido} USDC.`);
if (cadena.enCadena) console.log(`En la red el escrow guarda ${cadena.enCadena.saldo} USDC; coincide con el libro: ${cadena.coincide ? "sí" : "no"}.`);
