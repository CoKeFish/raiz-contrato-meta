// Configuración por variables de entorno. Ver `.env.example`.
import { fileURLToPath } from "node:url";
import type { Modo } from "./dominio.ts";

export interface Config {
  puerto: number;
  /** Carpeta donde quedan el libro, los archivos de evidencia y las cuentas de prueba. */
  datos: string;
  modo: Modo;
  twUrl: string;
  twLlave: string;
  /** Tasa de demostración para mostrar y recibir montos en pesos. */
  copPorUsd: number;
  /** Claves de rol. Vacías = demo abierta: basta el encabezado `x-rol`. */
  claveFundacion: string;
  claveVerificador: string;
  /** Dirección pública del servicio, para armar los enlaces a los archivos de evidencia. */
  urlPublica: string;
}

// Una variable vacía cuenta como no puesta, igual que en `.env.example`.
export function leerConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const puerto = Number(env.PUERTO || 4010);
  const twLlave = env.TRUSTLESS_WORK_API_KEY || "";
  if (env.ESCROW === "testnet" && !twLlave) {
    throw new Error("ESCROW=testnet necesita TRUSTLESS_WORK_API_KEY");
  }
  const copPorUsd = Number(env.COP_POR_USD || 4000);
  if (!(copPorUsd > 0)) throw new Error("COP_POR_USD debe ser un número mayor que cero");
  return {
    puerto,
    datos: env.DATOS || fileURLToPath(new URL("../datos", import.meta.url)),
    // Sin llave de Trustless Work el servicio corre igual, con el escrow simulado.
    modo: env.ESCROW === "simulado" || !twLlave ? "simulado" : "testnet",
    twUrl: (env.TRUSTLESS_WORK_API_URL || "https://dev.api.trustlesswork.com").replace(/\/+$/, ""),
    twLlave,
    copPorUsd,
    claveFundacion: env.CLAVE_FUNDACION || "",
    claveVerificador: env.CLAVE_VERIFICADOR || "",
    urlPublica: (env.URL_PUBLICA || `http://localhost:${puerto}`).replace(/\/+$/, ""),
  };
}
