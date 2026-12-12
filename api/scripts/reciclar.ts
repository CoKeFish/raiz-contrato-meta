// Devuelve a la cuenta puente el USDC de prueba que recibió la fundación de prueba, para
// poder repetir la demo sin volver al faucet. Solo tiene sentido en testnet: es una utilidad
// de ensayo, no parte del flujo. En producción la fundación se queda con lo que recibe.
//
//   npm run reciclar
import { existsSync } from "node:fs";
import { join } from "node:path";
import { BASE_FEE, Horizon, Networks, Operation, TransactionBuilder } from "@stellar/stellar-sdk";
import { leerConfig } from "../src/config.ts";
import { USDC, prepararCuentas, saldoUsdc } from "../src/cuentas.ts";

const dir = join(leerConfig().datos, "testnet");
if (!existsSync(join(dir, "cuentas.json"))) {
  console.log("Todavía no hay cuentas de prueba: arranca el servicio en modo testnet primero.");
  process.exit(1);
}
const { fundacion, plataforma } = await prepararCuentas(dir);
const saldo = await saldoUsdc(fundacion.publicKey());
if (saldo <= 0) {
  console.log("La fundación de prueba no tiene USDC para devolver.");
  process.exit(0);
}
const horizon = new Horizon.Server("https://horizon-testnet.stellar.org");
const origen = await horizon.loadAccount(fundacion.publicKey());
const tx = new TransactionBuilder(origen, { fee: BASE_FEE, networkPassphrase: Networks.TESTNET })
  .addOperation(Operation.payment({ destination: plataforma.publicKey(), asset: USDC, amount: saldo.toFixed(7) }))
  .setTimeout(60)
  .build();
tx.sign(fundacion);
const enviada = await horizon.submitTransaction(tx);
console.log(`Devueltos ${saldo} USDC de prueba a la cuenta puente ${plataforma.publicKey()}`);
console.log(`https://stellar.expert/explorer/testnet/tx/${enviada.hash}`);
