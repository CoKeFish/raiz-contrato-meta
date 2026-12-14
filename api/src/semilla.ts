// Datos de prueba para no arrancar en blanco: tres campañas, cada una en un momento distinto.
// Se siembran por las mismas rutas que usa la página, así que pasan por las mismas validaciones.
// Solo con el escrow simulado: en testnet cada campaña sería un contrato real y gastaría USDC de prueba.
import { readFileSync } from "node:fs";
import type { Config } from "./config.ts";

/** Lo que la semilla necesita de la aplicación: pedirle una ruta sin pasar por la red. */
export interface Rutas {
  request(ruta: string, inicio?: RequestInit): Response | Promise<Response>;
}

export interface Sembrado {
  campanas: number;
  /** Código de un aporte cuya meta ya se liberó: con él se ve la evidencia y el agradecimiento. */
  codigoDeEjemplo: string;
}

const hito = (titulo: string, descripcion: string, monto: number) => ({ titulo, descripcion, monto });

const BIBLIOTECA = {
  titulo: "Biblioteca viajera para las veredas",
  descripcion: "Una caja de libros que rota cada mes entre tres veredas. Se libera con la factura de la librería.",
  hitos: [hito("Primera caja de libros", "Cuarenta libros infantiles.", 20)],
};
const HUERTA = {
  titulo: "Huerta escolar para el colegio",
  descripcion: "Una huerta para que el colegio siembre sus propias hortalizas. Cada hito se libera con la factura de la compra.",
  hitos: [
    hito("Semillas y herramientas", "Semillas, palas y abono.", 10),
    hito("Riego y cercado", "Manguera, aspersores y malla.", 15),
  ],
};
const REGRESO = {
  titulo: "Regreso a clases: útiles para tres niños",
  descripcion: "Un mes de útiles y materiales para tres niños del programa de refuerzo escolar y lectura. " +
    "Cada hito cubre a un niño y se libera cuando la fundación muestra la factura de la compra.",
  hitos: ["primer", "segundo", "tercer"].map((cual) =>
    hito(`Útiles del ${cual} niño`, "Cuadernos, lápices, colores y morral.", 12.5)),
};

/** Las facturas de ejemplo viven en `api/semilla/` y dicen en la propia imagen que son de prueba. */
const factura = (nombre: string) => readFileSync(new URL(`../semilla/${nombre}`, import.meta.url));

export async function sembrar(app: Rutas, config: Config): Promise<Sembrado> {
  const como = (rol: "fundacion" | "verificador"): Record<string, string> => {
    const clave = rol === "fundacion" ? config.claveFundacion : config.claveVerificador;
    return clave ? { Authorization: `Bearer ${clave}` } : { "x-rol": rol };
  };
  async function pedir(ruta: string, inicio: RequestInit) {
    const r = await app.request(ruta, inicio);
    const datos = await r.json() as { id: string; codigo: string; error?: string };
    if (!r.ok) throw new Error(`${ruta} respondió ${r.status}: ${datos.error ?? "sin detalle"}`);
    return datos;
  }
  const enJson = (cuerpo: unknown, encabezados: Record<string, string> = {}) => ({
    method: "POST", headers: { "Content-Type": "application/json", ...encabezados }, body: JSON.stringify(cuerpo),
  });
  const crear = async (campana: object) => (await pedir("/campanas", enJson(campana, como("fundacion")))).id;
  // Los aportes van en USDC para que la semilla no dependa de la tasa de pesos configurada.
  const aportar = async (id: string, monto: number, medio: string) =>
    (await pedir(`/campanas/${id}/aportes`, enJson({ monto, medio }))).codigo;
  const evidencia = (id: string, n: number, archivo: string, nota: string) => {
    const formulario = new FormData();
    formulario.set("archivo", new File([factura(archivo)], archivo, { type: "image/jpeg" }));
    formulario.set("nota", nota);
    return pedir(`/campanas/${id}/hitos/${n}/evidencias`, { method: "POST", headers: como("fundacion"), body: formulario });
  };
  const aprobar = (id: string, n: number) =>
    pedir(`/campanas/${id}/hitos/${n}/aprobacion`, { method: "POST", headers: como("verificador") });

  // La lista pública muestra primero la campaña más nueva: la más avanzada se crea de última.
  // 1. Apenas empieza: un solo aporte.
  const biblioteca = await crear(BIBLIOTECA);
  await aportar(biblioteca, 4, "efectivo");

  // 2. Primera meta financiada y con evidencia: espera la aprobación del verificador.
  const huerta = await crear(HUERTA);
  await aportar(huerta, 10, "tarjeta");
  await evidencia(huerta, 0, "factura-semillas.jpg", "Factura del vivero por las semillas, las palas y el abono de la huerta.");

  // 3. Primera meta ya liberada y la segunda recaudando: el recorrido completo.
  const regreso = await crear(REGRESO);
  const codigoDeEjemplo = await aportar(regreso, 5, "nequi");
  await aportar(regreso, 7.5, "pse");
  await evidencia(regreso, 0, "factura-utiles.jpg", "Factura de la papelería por los útiles y el morral del primer niño.");
  await aprobar(regreso, 0);
  await aportar(regreso, 5, "efectivo");

  return { campanas: 3, codigoDeEjemplo };
}
