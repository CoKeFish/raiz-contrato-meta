// Arranque del servicio: elige el escrow según la configuración y pone a escuchar las rutas.
import { join } from "node:path";
import { serve } from "@hono/node-server";
import { Almacen } from "./almacen.ts";
import { crearApp } from "./app.ts";
import { leerConfig } from "./config.ts";
import { CorreoResend, CorreoSimulado } from "./correo.ts";
import { prepararCuentas } from "./cuentas.ts";
import { EscrowSimulado } from "./escrow/simulado.ts";
import { EscrowTrustless } from "./escrow/trustless.ts";

const config = leerConfig();
// Cada modo lleva su propio libro: una campaña simulada no tiene contrato que consultar en testnet.
const almacen = new Almacen(join(config.datos, config.modo));
const escrow = config.modo === "testnet"
  ? new EscrowTrustless(config.twUrl, config.twLlave, await prepararCuentas(almacen.dir))
  : new EscrowSimulado();
// Sin llave de Resend el servicio corre igual; solo deja de enviar el recibo por correo.
const correo = config.resendLlave
  ? new CorreoResend(config.resendLlave, config.correoRemitente)
  : new CorreoSimulado();

serve({ fetch: crearApp({ config, almacen, escrow, correo }).fetch, port: config.puerto }, ({ port }) => {
  console.log(`Campañas por hitos en http://localhost:${port} · escrow ${escrow.modo} · correo ${correo.modo}`);
});
