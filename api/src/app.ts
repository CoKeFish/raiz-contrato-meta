// Rutas del servicio. Recibe sus dependencias para poder probarse con el escrow simulado.
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { Hono } from "hono";
import type { Context } from "hono";
import { cors } from "hono/cors";
import type { Almacen } from "./almacen.ts";
import { MOMENTOS, armarCompartir, validarUrl } from "./compartir.ts";
import type { Momento } from "./compartir.ts";
import type { Config } from "./config.ts";
import { CorreoSimulado, validarCorreo } from "./correo.ts";
import type { Adjunto, Correo } from "./correo.ts";
import {
  Rechazo, aUsd, compromisoDe, estadoDeHitos, nuevoRecibo, repartir, resumen, sumar, validarCampana,
} from "./dominio.ts";
import type { Aporte, Campana, Evidencia, Liberacion } from "./dominio.ts";
import type { Escrow } from "./escrow/tipos.ts";
import { MEDIOS, cobrar } from "./rampa.ts";

export interface Dependencias { config: Config; almacen: Almacen; escrow: Escrow; correo?: Correo }

type Rol = "fundacion" | "verificador";
const NOMBRE: Record<Rol, string> = { fundacion: "la fundación", verificador: "el verificador" };
const EXPLORADOR = "https://stellar.expert/explorer/testnet";
const PESO_MAXIMO = 5 * 1024 * 1024;

/** Tipo del archivo según sus primeros bytes, no según lo que diga quien lo sube. */
function tipoReal(b: Uint8Array): string | null {
  const empieza = (...firma: number[]) => firma.every((v, i) => b[i] === v);
  if (empieza(0xff, 0xd8, 0xff)) return "image/jpeg";
  if (empieza(0x89, 0x50, 0x4e, 0x47)) return "image/png";
  if (empieza(0x25, 0x50, 0x44, 0x46)) return "application/pdf";
  if (empieza(0x52, 0x49, 0x46, 0x46) && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) {
    return "image/webp";
  }
  return null;
}

function iguales(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function crearApp({ config, almacen, escrow, correo = new CorreoSimulado() }: Dependencias) {
  const app = new Hono();
  const base = almacen.base;
  const enlaceTx = (tx: string | null) => (tx ? `${EXPLORADOR}/tx/${tx}` : null);

  // Lo que toca el escrow va de a uno: dos transacciones a la vez desde la misma cuenta chocan.
  let cola: Promise<unknown> = Promise.resolve();
  function enTurno<T>(tarea: () => Promise<T>): Promise<T> {
    const resultado = cola.then(tarea);
    cola = resultado.catch(() => undefined);
    return resultado;
  }

  function exigir(c: Context, rol: Rol): void {
    const clave = rol === "fundacion" ? config.claveFundacion : config.claveVerificador;
    if (clave) {
      const dada = (c.req.header("authorization") ?? "").replace(/^Bearer\s+/i, "");
      if (!iguales(dada, clave)) throw new Rechazo(401, `Esta acción es de ${NOMBRE[rol]} y necesita su clave`);
    } else if (c.req.header("x-rol") !== rol) {
      throw new Rechazo(403, `Esta acción es de ${NOMBRE[rol]}: envía el encabezado x-rol: ${rol}`);
    }
  }

  // En testnet una campaña puede mover solo una fracción de cada USDC (su `escala`), para que el
  // USDC de prueba rinda muchos ensayos. El libro guarda siempre el monto completo.
  const escalaDe = (campana: Campana) => campana.escrow.escala ?? 1;
  const enRed = (monto: number, escala: number) => Math.round(monto * escala * 1e7) / 1e7;
  const enLibro = (monto: number, escala: number) => Math.round((monto / escala) * 1e7) / 1e7;

  function buscar(id: string): Campana {
    const campana = base.campanas.find((x) => x.id === id);
    if (!campana) throw new Rechazo(404, "No existe esa campaña");
    return campana;
  }

  function hitoDe(campana: Campana, texto: string) {
    const hito = estadoDeHitos(campana, base)[Number(texto)];
    if (!/^\d+$/.test(texto) || !hito) throw new Rechazo(404, "La campaña no tiene ese hito");
    return hito;
  }

  async function cuerpo(c: Context): Promise<Record<string, unknown>> {
    const datos = await c.req.json().catch(() => null);
    if (!datos || typeof datos !== "object") throw new Rechazo(400, "El cuerpo debe ser JSON");
    return datos as Record<string, unknown>;
  }

  const verAporte = (a: Aporte) => ({ ...a, enlace: enlaceTx(a.tx) });
  const verEvidencia = (e: Evidencia) => ({
    ...e, url: `${config.urlPublica}/evidencias/${e.sha256}`, enlace: enlaceTx(e.tx),
  });
  const verLiberacion = (l: Liberacion) => ({
    ...l, enlaceAprobacion: enlaceTx(l.txAprobacion), enlaceLiberacion: enlaceTx(l.txLiberacion),
  });

  function detalle(campana: Campana, conAportes = true) {
    const r = resumen(campana, base);
    return {
      ...r,
      moneda: "USDC",
      copPorUsd: config.copPorUsd,
      escrow: {
        ...r.escrow,
        enlace: r.escrow.modo === "testnet" ? `${EXPLORADOR}/contract/${r.escrow.id}` : null,
        enlaceTx: enlaceTx(r.escrow.tx),
      },
      hitos: r.hitos.map((h) => ({
        ...h,
        evidencias: h.evidencias.map(verEvidencia),
        liberacion: h.liberacion && verLiberacion(h.liberacion),
      })),
      ...(conAportes
        ? { aportes: base.aportes.filter((a) => a.campana === campana.id).map(verAporte) }
        : {}),
    };
  }

  function comprobante(compromiso: string) {
    const aporte = base.aportes.find((a) => a.compromiso === compromiso);
    if (!aporte) throw new Rechazo(404, "No hay ningún aporte con ese código");
    const campana = buscar(aporte.campana);
    const hitos = estadoDeHitos(campana, base);
    return {
      aporte: verAporte(aporte),
      campana: { id: campana.id, titulo: campana.titulo },
      destino: aporte.reparto.map((t) => ({
        ...t, titulo: hitos[t.hito].titulo, estado: hitos[t.hito].estado,
      })),
    };
  }

  app.use("*", cors({ origin: "*", allowHeaders: ["Content-Type", "Authorization", "x-rol"] }));

  app.onError((err, c) => {
    if (err instanceof Rechazo) {
      return c.json({ error: err.message, ...err.datos }, err.estado as 400);
    }
    console.error(err);
    return c.json({ error: "El servicio no pudo completar la operación", detalle: err.message }, 502);
  });
  app.notFound((c) => c.json({ error: "Esa ruta no existe" }, 404));

  const estado = async (c: Context) => c.json({
    servicio: "raiz-contrato-meta",
    modo: escrow.modo,
    red: escrow.modo === "testnet" ? "Stellar testnet" : null,
    moneda: "USDC",
    copPorUsd: config.copPorUsd,
    rampa: "simulada",
    correo: correo.modo,
    // Fracción de cada USDC que las campañas nuevas mueven de verdad en la red.
    escala: escrow.modo === "testnet" ? config.escalaTestnet : 1,
    medios: MEDIOS,
    acceso: config.claveFundacion || config.claveVerificador ? "con clave" : "abierto (demo)",
    ...(await escrow.informe()),
  });
  app.get("/", estado);
  app.get("/estado", estado);

  app.get("/campanas", (c) => c.json(base.campanas.map((x) => detalle(x, false)).reverse()));

  // La fundación arma la campaña: hitos y monto de cada uno quedan fijos en el escrow.
  app.post("/campanas", (c) => {
    exigir(c, "fundacion");
    return enTurno(async () => {
      const datos = validarCampana(await cuerpo(c));
      const id = `c-${randomBytes(4).toString("hex")}`;
      const escala = escrow.modo === "testnet" ? config.escalaTestnet : 1;
      const creado = await escrow.crear({
        id, ...datos, hitos: datos.hitos.map((h) => ({ ...h, monto: enRed(h.monto, escala) })),
      });
      const campana: Campana = {
        id, ...datos, creada: new Date().toISOString(),
        escrow: { id: creado.id, modo: escrow.modo, tx: creado.tx, ...(escala === 1 ? {} : { escala }) },
      };
      base.campanas.push(campana);
      almacen.guardar();
      return c.json(detalle(campana), 201);
    });
  });

  app.get("/campanas/:id", (c) => c.json(detalle(buscar(c.req.param("id")))));

  // Mensaje y enlaces listos para los botones de compartir. `momento`: campana (por defecto),
  // aporte (justo después de donar) o hito (una meta ya liberada, con `hito=N`).
  app.get("/campanas/:id/compartir", (c) => {
    const campana = buscar(c.req.param("id"));
    const momento = (c.req.query("momento") || "campana") as Momento;
    if (!MOMENTOS.includes(momento)) throw new Rechazo(400, `momento: uno de ${MOMENTOS.join(", ")}`);
    const dada = c.req.query("url");
    const url = dada ? validarUrl(dada) : `${config.urlWeb}/?campana=${campana.id}#campanas`;
    let hito: { titulo: string; monto: number } | undefined;
    let prueba: string | null = null;
    if (momento === "hito") {
      const n = c.req.query("hito");
      if (n === undefined) throw new Rechazo(400, "hito: falta el número de la meta que se liberó");
      const h = hitoDe(campana, n);
      if (!h.liberacion) throw new Rechazo(409, "Ese hito todavía no se ha liberado");
      hito = { titulo: h.titulo, monto: h.monto };
      prueba = enlaceTx(h.liberacion.txLiberacion);
    }
    const r = resumen(campana, base);
    return c.json({
      ...armarCompartir({ momento, campana: campana.titulo, meta: r.meta, recaudado: r.recaudado, hito, url }),
      // Enlace a la transacción de la liberación en Stellar; solo existe para un hito en testnet.
      prueba,
    });
  });

  // Compara el libro del servicio con lo que dice el escrow en la red.
  app.get("/campanas/:id/cadena", async (c) => {
    const campana = buscar(c.req.param("id"));
    const lectura = await escrow.leer(campana.escrow.id);
    if (!lectura) return c.json({ modo: escrow.modo, enCadena: null, coincide: null });
    const r = resumen(campana, base);
    const escala = escalaDe(campana);
    // El saldo de la red se lleva a la medida del libro antes de comparar.
    const coincide = Math.abs(enLibro(lectura.saldo, escala) - r.retenido) < 0.005 &&
      r.hitos.every((h, i) => Boolean(h.liberacion) === Boolean(lectura.hitos[i]?.liberado));
    return c.json({
      modo: escrow.modo, escala, enCadena: lectura, libro: { retenido: r.retenido, liberado: r.liberado }, coincide,
    });
  });

  /** Lo más que viaja adjunto en un correo de gracias; la evidencia que no quepa queda nombrada. */
  const PESO_ADJUNTOS = 8 * 1024 * 1024;

  // Al liberarse una meta, quienes dejaron su correo reciben las gracias con la evidencia adjunta.
  // La dirección sale del archivo antes de enviar: pase lo que pase con el correo, no queda guardada.
  async function agradecer(campana: Campana, n: number): Promise<{ enviados: number; fallidos: number }> {
    const esperan = almacen.avisos.filter((a) => a.campana === campana.id && a.hitos.includes(n));
    if (esperan.length === 0) return { enviados: 0, fallidos: 0 };
    const hito = estadoDeHitos(campana, base)[n];
    const adjuntos: Adjunto[] = [];
    let peso = 0;
    for (const e of hito.evidencias) {
      const contenido = almacen.leerEvidencia(e.sha256);
      if (!contenido || peso + contenido.length > PESO_ADJUNTOS) continue;
      peso += contenido.length;
      adjuntos.push({ nombre: e.nombre, tipo: e.tipo, contenido });
    }
    for (const a of esperan) a.hitos = a.hitos.filter((x) => x !== n);
    almacen.guardarAvisos();
    const envios = await Promise.all(esperan.map((a) => correo.enviarGracias(a.correo, {
      compromiso: a.compromiso, campana: campana.titulo, hito: n, titulo: hito.titulo,
      liberado: hito.liberacion?.monto ?? hito.monto, montoCop: a.montoCop,
      evidencias: hito.evidencias.map((e) => ({ nombre: e.nombre, nota: e.nota })),
      enlaceLiberacion: enlaceTx(hito.liberacion?.txLiberacion ?? null),
      enlaceCampana: `${config.urlWeb}/?campana=${campana.id}#campanas`,
      correoBorrado: a.hitos.length === 0,
    }, adjuntos)));
    const enviados = envios.filter((e) => e.enviado).length;
    return { enviados, fallidos: envios.length - enviados };
  }

  // Aporte de un donante. La rampa simulada cobra en pesos y la cuenta puente lo deposita en el escrow.
  // Si da un correo, el recibo le llega ahí y la dirección se guarda, fuera del libro público,
  // solo hasta avisarle que su meta se cumplió.
  app.post("/campanas/:id/aportes", async (c) => {
    const e = await cuerpo(c);
    const sinCorreo = e.correo === undefined || e.correo === null || e.correo === "";
    const para = sinCorreo ? null : validarCorreo(e.correo);
    const { campana, cobro, recibo, aporte } = await enTurno(async () => {
      const campana = buscar(c.req.param("id"));
      const enPesos = e.montoCop !== undefined;
      if (enPesos && !(typeof e.montoCop === "number" && Number.isInteger(e.montoCop) && e.montoCop > 0)) {
        throw new Rechazo(400, "montoCop: pesos enteros, mayor que cero");
      }
      const monto = enPesos ? aUsd(e.montoCop as number, config.copPorUsd) : (e.monto as number);
      const yaRecaudado = sumar(base.aportes.filter((a) => a.campana === campana.id).map((a) => a.monto));
      const reparto = repartir(campana.hitos, yaRecaudado, monto);
      const cobro = cobrar(e.medio, enPesos ? (e.montoCop as number) : Math.round(monto * config.copPorUsd));
      const { tx } = await escrow.depositar(campana.escrow.id, enRed(monto, escalaDe(campana)));
      const recibo = nuevoRecibo(cobro.referencia);
      const aporte: Aporte = {
        compromiso: recibo.compromiso, campana: campana.id, monto, montoCop: cobro.montoCop,
        medio: cobro.medio, fecha: new Date().toISOString(), reparto, tx,
      };
      base.aportes.push(aporte);
      almacen.guardar();
      // Sin llave de correo nunca habría aviso que mandar: entonces la dirección ni se guarda.
      if (para && correo.modo === "resend") {
        almacen.avisos.push({
          compromiso: aporte.compromiso, campana: campana.id, correo: para,
          montoCop: aporte.montoCop, hitos: reparto.map((t) => t.hito),
        });
        almacen.guardarAvisos();
      }
      return { campana, cobro, recibo, aporte };
    });
    // El correo sale fuera de la fila del escrow y nunca tumba un aporte que ya quedó registrado.
    const envio = para
      ? await correo.enviarRecibo(para, {
        codigo: recibo.codigo, compromiso: recibo.compromiso, campana: campana.titulo,
        monto: aporte.monto, montoCop: aporte.montoCop, medio: aporte.medio, fecha: aporte.fecha,
        destino: aporte.reparto.map((t) => ({ ...t, titulo: campana.hitos[t.hito].titulo })),
        enlaceTx: enlaceTx(aporte.tx),
      })
      : { enviado: false, motivo: "No se pidió recibo por correo" };
    return c.json({
      codigo: recibo.codigo,
      aviso: "Guarda este código: es la única forma de comprobar tu aporte y no se puede recuperar.",
      pago: cobro,
      aporte: verAporte(aporte),
      correo: envio,
    }, 201);
  });

  // Cualquiera puede comprobar un aporte con su identificador público...
  app.get("/aportes/:compromiso", (c) => c.json(comprobante(c.req.param("compromiso").toLowerCase())));
  // ...o con el código del recibo, que el servicio convierte en ese identificador sin guardarlo.
  app.post("/aportes/verificar", async (c) => {
    const { codigo } = await cuerpo(c);
    if (typeof codigo !== "string" || !codigo.trim()) throw new Rechazo(400, "Falta el código del recibo");
    return c.json(comprobante(compromisoDe(codigo)));
  });

  // La fundación sube la evidencia de un hito que ya juntó su monto.
  app.post("/campanas/:id/hitos/:n/evidencias", (c) => {
    exigir(c, "fundacion");
    return enTurno(async () => {
      const campana = buscar(c.req.param("id"));
      const hito = hitoDe(campana, c.req.param("n"));
      if (hito.estado === "liberado") throw new Rechazo(409, "Ese hito ya se liberó");
      if (hito.estado !== "financiado" && hito.estado !== "en_revision") {
        throw new Rechazo(409, "El hito todavía no junta su monto; la evidencia se sube cuando esté financiado");
      }
      const formulario = await c.req.parseBody().catch(() => ({} as Record<string, unknown>));
      const archivo = formulario["archivo"];
      if (!(archivo instanceof File) || archivo.size === 0) {
        throw new Rechazo(400, "Falta el archivo de evidencia en el campo 'archivo'");
      }
      if (archivo.size > PESO_MAXIMO) throw new Rechazo(413, "El archivo pesa más de 5 MB");
      const contenido = new Uint8Array(await archivo.arrayBuffer());
      const tipo = tipoReal(contenido);
      if (!tipo) throw new Rechazo(415, "La evidencia debe ser una imagen (JPG, PNG, WebP) o un PDF");
      const sha256 = createHash("sha256").update(contenido).digest("hex");
      if (hito.evidencias.some((x) => x.sha256 === sha256)) {
        throw new Rechazo(409, "Ese archivo ya está como evidencia de este hito");
      }
      almacen.guardarEvidencia(sha256, contenido);
      const { tx } = await escrow.presentarEvidencia(campana.escrow.id, hito.n, `sha256:${sha256}`);
      const nota = typeof formulario["nota"] === "string" ? formulario["nota"].trim().slice(0, 500) : "";
      const evidencia: Evidencia = {
        sha256, campana: campana.id, hito: hito.n, nombre: archivo.name.slice(0, 120) || "evidencia",
        tipo, tamano: archivo.size, nota, fecha: new Date().toISOString(), tx,
      };
      base.evidencias.push(evidencia);
      almacen.guardar();
      return c.json(verEvidencia(evidencia), 201);
    });
  });

  // Donantes y público ven el archivo tal como se subió; su dirección es su propio hash.
  app.get("/evidencias/:sha256", (c) => {
    const sha256 = c.req.param("sha256").toLowerCase();
    const registro = base.evidencias.find((e) => e.sha256 === sha256);
    const contenido = registro && almacen.leerEvidencia(sha256);
    if (!registro || !contenido) throw new Rechazo(404, "No existe esa evidencia");
    return c.body(contenido, 200, {
      "Content-Type": registro.tipo,
      "Content-Disposition": "inline",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "public, max-age=31536000, immutable",
    });
  });

  // El verificador aprueba la evidencia y el escrow entrega a la fundación el monto de ese hito.
  app.post("/campanas/:id/hitos/:n/aprobacion", async (c) => {
    exigir(c, "verificador");
    const { campana, n } = await enTurno(async () => {
      const campana = buscar(c.req.param("id"));
      const hito = hitoDe(campana, c.req.param("n"));
      if (hito.estado === "liberado") throw new Rechazo(409, "Ese hito ya se liberó");
      if (hito.estado !== "en_revision") {
        throw new Rechazo(409, "Solo se aprueba un hito financiado y con evidencia");
      }
      const escala = escalaDe(campana);
      const r = await escrow.aprobarYLiberar(campana.escrow.id, hito.n, enRed(hito.monto, escala));
      base.liberaciones.push({
        campana: campana.id, hito: hito.n, monto: hito.monto,
        recibido: r.recibido === null ? null : enLibro(r.recibido, escala),
        fecha: new Date().toISOString(), txAprobacion: r.txAprobacion, txLiberacion: r.txLiberacion,
      });
      almacen.guardar();
      return { campana, n: hito.n };
    });
    // Las gracias salen fuera de la fila del escrow y nunca tumban una liberación que ya quedó hecha.
    const avisos = await agradecer(campana, n);
    return c.json({ ...detalle(campana), avisos });
  });

  return app;
}
