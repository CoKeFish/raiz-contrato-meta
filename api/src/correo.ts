// Recibo por correo. Con llave de Resend se envía de verdad; sin ella no sale ningún correo.
// La dirección del donante solo se usa para ese envío: el servicio no la guarda en ningún lado.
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

export interface Envio { enviado: boolean; id?: string; motivo?: string }

export interface Correo {
  modo: "resend" | "simulado";
  /** Nunca lanza: si el correo falla, el aporte ya quedó registrado igual. */
  enviarRecibo(para: string, datos: DatosRecibo): Promise<Envio>;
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

export function armarRecibo(d: DatosRecibo): { asunto: string; texto: string; html: string } {
  const fecha = new Date(d.fecha).toLocaleString("es-CO", {
    timeZone: "America/Bogota", dateStyle: "long", timeStyle: "short",
  });
  const destino = d.destino.map((t) => `Hito ${t.hito + 1}: ${t.titulo} (${usdc(t.monto)})`);
  const aviso = "Guarda este código: es la única forma de comprobar tu aporte y no se puede recuperar.";
  const privacidad = "No guardamos tu correo ni tu nombre: esta dirección solo se usó para enviarte este recibo.";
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
  const html = [
    `<p>Gracias por tu aporte a <strong>${escapar(d.campana)}</strong>.</p>`,
    `<p>Monto: <strong>${pesos(d.montoCop)}</strong> (${usdc(d.monto)})<br>`,
    `Medio de pago: ${escapar(d.medio)}<br>Fecha: ${escapar(fecha)}</p>`,
    `<p>Tu aporte va a:</p><ul>${destino.map((l) => `<li>${escapar(l)}</li>`).join("")}</ul>`,
    `<p>Código del recibo:<br><strong style="font-size:18px">${escapar(d.codigo)}</strong></p>`,
    `<p>${aviso}</p>`,
    d.enlaceTx ? `<p><a href="${escapar(d.enlaceTx)}">Ver la transacción en Stellar</a></p>` : "",
    `<p style="color:#57534e">${privacidad}</p>`,
  ].join("");
  return { asunto: `Recibo de tu aporte a ${d.campana}`, texto, html };
}

/** Sin llave de correo: el servicio corre igual y avisa que no envió nada. */
export class CorreoSimulado implements Correo {
  readonly modo = "simulado" as const;
  async enviarRecibo(): Promise<Envio> {
    return { enviado: false, motivo: "El servicio corre sin llave de correo: el recibo no se envió" };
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

  async enviarRecibo(para: string, datos: DatosRecibo): Promise<Envio> {
    const { asunto, texto, html } = armarRecibo(datos);
    try {
      const res = await this.pedir("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.llave}`,
          "Content-Type": "application/json",
          // Si la petición se repite, Resend no manda el mismo recibo dos veces.
          "Idempotency-Key": `recibo-${datos.compromiso}`,
        },
        body: JSON.stringify({ from: this.remitente, to: [para], subject: asunto, text: texto, html }),
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) return { enviado: false, motivo: `El servicio de correo respondió ${res.status}` };
      const cuerpo = await res.json().catch(() => ({})) as { id?: string };
      return { enviado: true, id: cuerpo.id };
    } catch {
      return { enviado: false, motivo: "No se pudo contactar al servicio de correo" };
    }
  }
}
