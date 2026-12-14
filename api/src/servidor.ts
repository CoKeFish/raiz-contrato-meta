// Arranque del servicio: elige el escrow según la configuración y pone a escuchar las rutas.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { serve } from "@hono/node-server";
import { Almacen } from "./almacen.ts";
import { crearApp } from "./app.ts";
import { leerConfig } from "./config.ts";
import { CorreoResend, CorreoSimulado } from "./correo.ts";
import { prepararCuentas } from "./cuentas.ts";
import { EscrowSimulado } from "./escrow/simulado.ts";
import { EscrowTrustless } from "./escrow/trustless.ts";
import { sembrar } from "./semilla.ts";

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

const app = crearApp({ config, almacen, escrow, correo });

// Con el escrow simulado el servicio trae campañas de prueba, para no arrancar en blanco. Se siembran
// una sola vez por carpeta de datos: el archivo `semilla.txt` lo recuerda y guarda el código de ejemplo.
const marca = join(almacen.dir, "semilla.txt");
if (escrow.modo === "simulado" && config.semilla && !existsSync(marca)) {
  try {
    const { campanas, codigoDeEjemplo } = await sembrar(app, config);
    writeFileSync(marca, codigoDeEjemplo);
    console.log(`Datos de prueba: se sembraron ${campanas} campañas.`);
  } catch (error) {
    // Sin semilla el servicio sirve igual: se avisa y se sigue.
    console.error(`No se pudieron sembrar los datos de prueba: ${error instanceof Error ? error.message : error}`);
  }
}

serve({ fetch: app.fetch, port: config.puerto }, ({ port }) => {
  console.log(`Campañas por hitos en http://localhost:${port} · escrow ${escrow.modo} · correo ${correo.modo}`);
  if (existsSync(marca)) {
    console.log(`Para ver el agradecimiento, busca este código en el libro público: ${readFileSync(marca, "utf8").trim()}`);
  }
});
