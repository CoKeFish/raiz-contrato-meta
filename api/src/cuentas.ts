// Cuentas de prueba en Stellar testnet para los tres roles del escrow.
// En la demo el servicio firma por todos; en producción la fundación y el verificador
// firmarían con su propia wallet y aquí solo quedaría la cuenta de la plataforma.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  Asset, BASE_FEE, Horizon, Keypair, Networks, Operation, TransactionBuilder,
} from "@stellar/stellar-sdk";

/** USDC de prueba de Circle: el activo con el que Trustless Work crea escrows en testnet. */
export const USDC = new Asset("USDC", "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5");
const horizon = new Horizon.Server("https://horizon-testnet.stellar.org");

const ROLES = ["plataforma", "fundacion", "verificador"] as const;
export type Cuentas = Record<(typeof ROLES)[number], Keypair>;

type Saldo = { asset_type: string; asset_code?: string; asset_issuer?: string; balance: string };
const esUsdc = (s: Saldo) => s.asset_code === USDC.getCode() && s.asset_issuer === USDC.getIssuer();

async function saldos(publica: string): Promise<Saldo[] | null> {
  try {
    return (await horizon.loadAccount(publica)).balances as Saldo[];
  } catch (e) {
    if ((e as { response?: { status?: number } }).response?.status === 404) return null;
    throw e;
  }
}

/** Deja la cuenta creada en testnet y habilitada para recibir USDC de prueba. */
async function asegurar(cuenta: Keypair): Promise<void> {
  let actuales = await saldos(cuenta.publicKey());
  if (!actuales) {
    const r = await fetch(`https://friendbot.stellar.org?addr=${cuenta.publicKey()}`);
    if (!r.ok) throw new Error(`Friendbot no pudo crear la cuenta de prueba (${r.status})`);
    actuales = [];
  }
  if (actuales.some(esUsdc)) return;
  const origen = await horizon.loadAccount(cuenta.publicKey());
  const tx = new TransactionBuilder(origen, { fee: BASE_FEE, networkPassphrase: Networks.TESTNET })
    .addOperation(Operation.changeTrust({ asset: USDC }))
    .setTimeout(60)
    .build();
  tx.sign(cuenta);
  await horizon.submitTransaction(tx);
}

/**
 * Carga las cuentas de `cuentas.json` o las crea la primera vez. El archivo guarda llaves
 * de testnet, sin valor real; la carpeta de datos está fuera del control de versiones.
 */
export async function prepararCuentas(dir: string): Promise<Cuentas> {
  const archivo = join(dir, "cuentas.json");
  const guardadas: Partial<Record<string, string>> = existsSync(archivo)
    ? JSON.parse(readFileSync(archivo, "utf8"))
    : {};
  const cuentas = Object.fromEntries(
    ROLES.map((rol) => [rol, guardadas[rol] ? Keypair.fromSecret(guardadas[rol]) : Keypair.random()]),
  ) as Cuentas;
  writeFileSync(
    archivo,
    JSON.stringify(Object.fromEntries(ROLES.map((rol) => [rol, cuentas[rol].secret()])), null, 2),
    { mode: 0o600 },
  );
  await Promise.all(ROLES.map((rol) => asegurar(cuentas[rol])));
  return cuentas;
}

export async function saldoUsdc(publica: string): Promise<number> {
  return Number((await saldos(publica))?.find(esUsdc)?.balance ?? 0);
}
