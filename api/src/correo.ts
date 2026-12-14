// Correos al donante: el recibo al aportar y las gracias, con la evidencia, cuando su meta se libera.
// Con llave de Resend se envían de verdad; sin ella no sale ningún correo.
import { Rechazo } from "./dominio.ts";

export interface DatosRecibo {
  codigo: string;
  /** Identificador público del aporte; sirve para no enviar dos veces el mismo recibo. */
  compromiso: string;
  campana: string;
  monto: number;
  montoCop: number;
  medio: string;
  fecha: string;
  destino: { hito: number; titulo: string; monto: number }[];
  enlaceTx: string | null;
}

/** Lo que se le cuenta a quien donó cuando la meta a la que fue su plata se libera. */
export interface DatosGracias {
  /** Identificador público del aporte; con el hito, evita mandar dos veces el mismo aviso. */
  compromiso: string;
  campana: string;
  hito: number;
  titulo: string;
  /** USDC que el escrow le entregó a la fundación por esa meta. */
  liberado: number;
  /** Lo que aportó esta persona, en pesos. */
  montoCop: number;
  evidencias: { nombre: string; nota: string }[];
  enlaceLiberacion: string | null;
  enlaceCampana: string;
  /** false si su aporte también fue a otra meta que falta por avisar: la dirección sigue guardada. */
  correoBorrado: boolean;
}

/** Archivo de evidencia que viaja adjunto en el correo de gracias. */
export interface Adjunto { nombre: string; tipo: string; contenido: Uint8Array }

export interface Envio { enviado: boolean; id?: string; motivo?: string }

export interface Correo {
  modo: "resend" | "simulado";
  /** Nunca lanza: si el correo falla, el aporte ya quedó registrado igual. */
  enviarRecibo(para: string, datos: DatosRecibo): Promise<Envio>;
  /** Nunca lanza: si el correo falla, la meta ya quedó liberada igual. */
  enviarGracias(para: string, datos: DatosGracias, adjuntos: Adjunto[]): Promise<Envio>;
}

const FORMA = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]{2,}$/;

export function validarCorreo(valor: unknown): string {
  const correo = typeof valor === "string" ? valor.trim() : "";
  if (!correo || correo.length > 254 || !FORMA.test(correo)) {
    throw new Rechazo(400, "correo: escribe una dirección válida, como nombre@ejemplo.com");
  }
  return correo;
}

const pesos = (n: number) => `$${n.toLocaleString("es-CO")}`;
const usdc = (n: number) => `${n.toLocaleString("es-CO", { maximumFractionDigits: 2 })} USDC`;
const escapar = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// Piezas del correo. El estilo va en línea y la estructura en tablas: es lo que los programas
// de correo respetan. Lo que llega a estas piezas ya viene escapado por quien las llama.
const parrafo = (html: string) =>
  `<p style="margin:0 0 14px;font-size:15px;line-height:1.55;color:#172f2c">${html}</p>`;
const CELDA = "padding:10px 0;border-bottom:1px solid #e4e9e3;vertical-align:top";
const dato = (nombre: string, valor: string) =>
  `<tr><td style="${CELDA};width:36%;color:#64736d;font-size:13px">${nombre}</td>` +
  `<td style="${CELDA};color:#172f2c;font-size:14px;font-weight:bold">${valor}</td></tr>`;
const tabla = (filas: string[]) =>
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" ` +
  `style="margin:0 0 18px;border-top:1px solid #e4e9e3">${filas.join("")}</table>`;
const boton = (texto: string, destino: string) =>
  `<p style="margin:0 0 14px"><a href="${escapar(destino)}" style="display:inline-block;padding:12px 22px;` +
  `border-radius:999px;background:#e77e42;color:#ffffff;font-size:14px;font-weight:bold;text-decoration:none">${texto}</a></p>`;
const enlace = (texto: string, destino: string) =>
  `<p style="margin:0 0 14px;font-size:14px"><a href="${escapar(destino)}" style="color:#12634f;font-weight:bold">${texto}</a></p>`;

/** El marco de todos los correos: la marca arriba, el título, el cuerpo y la nota de privacidad al pie. */
function vestir(antetitulo: string, titulo: string, cuerpo: string[], pie: string): string {
  return [
    `<div style="margin:0;padding:24px 12px;background:#f7f5ef;font-family:Arial,Helvetica,sans-serif">`,
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" `,
    `style="max-width:560px;margin:0 auto;border-radius:16px;overflow:hidden;background:#ffffff">`,
    `<tr><td style="padding:18px 28px;background:#21463d;color:#ffffff;font-size:16px;font-weight:bold">Semillero de metas</td></tr>`,
    `<tr><td style="padding:28px 28px 14px">`,
    `<p style="margin:0 0 8px;color:#c8642c;font-size:12px;font-weight:bold;letter-spacing:1px;text-transform:uppercase">${antetitulo}</p>`,
    `<h1 style="margin:0 0 16px;font-family:Georgia,'Times New Roman',serif;font-size:28px;line-height:1.15;` +
      `font-weight:normal;color:#172f2c">${titulo}</h1>`,
    ...cuerpo,
    `</td></tr>`,
    `<tr><td style="padding:16px 28px;background:#f0f3ed;color:#64736d;font-size:12px;line-height:1.5">${pie}</td></tr>`,
    `</table></div>`,
  ].join("");
}

export function armarRecibo(d: DatosRecibo): { asunto: string; texto: string; html: string } {
  const fecha = new Date(d.fecha).toLocaleString("es-CO", {
    timeZone: "America/Bogota", dateStyle: "long", timeStyle: "short",
  });
  const destino = d.destino.map((t) => `Hito ${t.hito + 1}: ${t.titulo} (${usdc(t.monto)})`);
  const aviso = "Guarda este código: es la única forma de comprobar tu aporte y no se puede recuperar.";
  const privacidad = "Guardamos este correo solo para avisarte, con la evidencia, cuando tu meta se cumpla; " +
    "después lo borramos. No guardamos tu nombre.";
  const texto = [
    `Gracias por tu aporte a "${d.campana}".`,
    "",
    `Monto: ${pesos(d.montoCop)} (${usdc(d.monto)})`,
    `Medio de pago: ${d.medio}`,
    `Fecha: ${fecha}`,
    "",
    "Tu aporte va a:",
    ...destino.map((l) => `- ${l}`),
    "",
    `Código del recibo: ${d.codigo}`,
    aviso,
    ...(d.enlaceTx ? ["", `Transacción en Stellar: ${d.enlaceTx}`] : []),
    "",
    privacidad,
  ].join("\n");
  const html = vestir("Recibo de tu aporte", "Gracias por tu aporte", [
    parrafo(`Recibimos tu aporte a <strong>${escapar(d.campana)}</strong>.`),
    tabla([
      dato("Monto", `${pesos(d.montoCop)} <span style="font-weight:normal;color:#64736d">(${usdc(d.monto)})</span>`),
      dato("Medio de pago", escapar(d.medio)),
      dato("Fecha", escapar(fecha)),
      dato("Va a", destino.map(escapar).join("<br>")),
    ]),
    `<p style="margin:0 0 6px;color:#64736d;font-size:13px">Código del recibo</p>`,
    `<p style="margin:0 0 12px;padding:14px 16px;border-radius:10px;background:#f0f3ed;` +
      `font-family:Consolas,'Courier New',monospace;font-size:18px;font-weight:bold;color:#172f2c">${escapar(d.codigo)}</p>`,
    parrafo(aviso),
    d.enlaceTx ? enlace("Ver la transacción en Stellar", d.enlaceTx) : "",
  ], privacidad);
  return { asunto: `Recibo de tu aporte a ${d.campana}`, texto, html };
}

export function armarGracias(d: DatosGracias): { asunto: string; texto: string; html: string } {
  const meta = `Hito ${d.hito + 1}: ${d.titulo}`;
  const hecho = `La fundación mostró la evidencia, el verificador la aprobó y se liberaron ${usdc(d.liberado)}.`;
  const archivos = d.evidencias.map((e) => (e.nota ? `${e.nombre}: ${e.nota}` : e.nombre));
  const privacidad = d.correoBorrado
    ? "Ya borramos tu correo: lo guardamos solo para darte este aviso."
    : "Tu aporte también fue a otra meta: guardamos tu correo solo hasta avisarte de esa, y después lo borramos.";
  const texto = [
    "Gracias. Hiciste esto posible.",
    "",
    `Se cumplió la meta que apoyaste en "${d.campana}": ${meta}.`,
    hecho,
    "",
    `Tu aporte: ${pesos(d.montoCop)}`,
    ...(archivos.length ? ["", "Evidencia (va adjunta):", ...archivos.map((l) => `- ${l}`)] : []),
    ...(d.enlaceLiberacion ? ["", `Liberación en Stellar: ${d.enlaceLiberacion}`] : []),
    `Ver la campaña: ${d.enlaceCampana}`,
    "",
    privacidad,
  ].join("\n");
  const html = vestir("Meta cumplida", "Gracias. Hiciste esto posible.", [
    parrafo(`Se cumplió la meta que apoyaste en <strong>${escapar(d.campana)}</strong>: ${escapar(meta)}.`),
    parrafo(escapar(hecho)),
    tabla([
      dato("Tu aporte", pesos(d.montoCop)),
      dato("Liberado", usdc(d.liberado)),
      ...(archivos.length ? [dato("Evidencia adjunta", archivos.map(escapar).join("<br>"))] : []),
    ]),
    boton("Ver la campaña", d.enlaceCampana),
    d.enlaceLiberacion ? enlace("Ver la liberación en Stellar", d.enlaceLiberacion) : "",
  ], privacidad);
  return { asunto: `Gracias: se cumplió la meta que apoyaste en ${d.campana}`, texto, html };
}

/** Sin llave de correo: el servicio corre igual y avisa que no envió nada. */
export class CorreoSimulado implements Correo {
  readonly modo = "simulado" as const;
  async enviarRecibo(): Promise<Envio> {
    return { enviado: false, motivo: "El servicio corre sin llave de correo: el recibo no se envió" };
  }
  async enviarGracias(): Promise<Envio> {
    return { enviado: false, motivo: "El servicio corre sin llave de correo: el aviso no se envió" };
  }
}

type Pedir = (url: string, init: RequestInit) => Promise<Response>;

export class CorreoResend implements Correo {
  readonly modo = "resend" as const;
  private readonly llave: string;
  private readonly remitente: string;
  private readonly pedir: Pedir;

  constructor(llave: string, remitente: string, pedir: Pedir = fetch) {
    this.llave = llave;
    this.remitente = remitente;
    this.pedir = pedir;
  }

  enviarRecibo(para: string, datos: DatosRecibo): Promise<Envio> {
    return this.enviar(para, armarRecibo(datos), `recibo-${datos.compromiso}`);
  }

  enviarGracias(para: string, datos: DatosGracias, adjuntos: Adjunto[]): Promise<Envio> {
    return this.enviar(para, armarGracias(datos), `gracias-${datos.compromiso}-${datos.hito}`, adjuntos);
  }

  /** `unico` identifica el mensaje: si la petición se repite, Resend no lo manda dos veces. */
  private async enviar(
    para: string, mensaje: { asunto: string; texto: string; html: string }, unico: string, adjuntos: Adjunto[] = [],
  ): Promise<Envio> {
    // Resend recibe cada archivo en base64, con su nombre y su tipo para que el correo lo muestre bien.
    const attachments = adjuntos.map((a) => ({
      filename: a.nombre, content: Buffer.from(a.contenido).toString("base64"), content_type: a.tipo,
    }));
    try {
      const res = await this.pedir("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.llave}`,
          "Content-Type": "application/json",
          "Idempotency-Key": unico,
        },
        body: JSON.stringify({
          from: this.remitente, to: [para], subject: mensaje.asunto, text: mensaje.texto, html: mensaje.html,
          ...(attachments.length ? { attachments } : {}),
        }),
        // Con adjuntos la subida tarda más que un recibo de solo texto.
        signal: AbortSignal.timeout(attachments.length ? 40_000 : 15_000),
      });
      if (!res.ok) return { enviado: false, motivo: `El servicio de correo respondió ${res.status}` };
      const cuerpo = await res.json().catch(() => ({})) as { id?: string };
      return { enviado: true, id: cuerpo.id };
    } catch {
      return { enviado: false, motivo: "No se pudo contactar al servicio de correo" };
    }
  }
}
