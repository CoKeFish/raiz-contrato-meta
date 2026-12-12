# Raíz · Reto 3: Donación que se libera por metas

Hackathon **Raíz: construye para donar** (BAF × Stellar × JaveBlockchain), Bogotá, 12-dic-2026.

Campañas de la Fundación Semillas de Amor con hitos. Los aportes quedan retenidos en un escrow sobre
Stellar testnet y cada hito se libera a la fundación solo cuando sube evidencia y un verificador la
aprueba. Los donantes y el público ven el avance, la evidencia y cada movimiento.

## Cómo funciona

1. La fundación arma una campaña con sus hitos y el monto de cada uno. Eso crea un escrow propio de
   la campaña en [Trustless Work](https://docs.trustlesswork.com), con esos hitos fijos.
2. Un donante aporta en pesos. Una rampa simulada da el pago por recibido y el aporte se deposita en
   el escrow. El donante recibe un código de recibo; en público solo queda su hash.
3. Cuando un hito junta su monto, la fundación sube la evidencia. El hash del archivo queda anotado
   en el escrow.
4. El verificador revisa la evidencia y aprueba. El escrow entrega a la fundación el monto de ese
   hito y nada más.

Todo corre en testnet, sin dinero real y sin datos de niños ni de pacientes.

## Qué hay en el repo

| Carpeta | Qué es |
|---|---|
| `api/` | Servicio de campañas: escrow, aportes, evidencia, aprobación y libro público. Ver [`api/README.md`](api/README.md). |
| `frontend/` | Interfaz web (React y Tailwind). |
| `contracts/meta/` | Contrato Soroban propio del primer prototipo: una sola meta que libera todo al cumplirse. |

## Contrato propio (`contracts/meta/`)

Retiene aportes en un token y los entrega a la fundación cuando un verificador reporta que la meta se
cumplió (misma mecánica que los 130 commits del evento). El flujo por hitos de arriba no lo usa.

| Función | Quién | Qué hace |
|---|---|---|
| `__constructor(verificador, fundacion, token, meta)` | despliegue | configura el contrato |
| `aportar(donante, monto)` | donante | deposita en el contrato |
| `reportar(progreso)` | verificador | guarda el progreso; si `progreso >= meta`, libera todo a la fundación |
| `estado()` | cualquiera | `(progreso, meta, saldo, liberado)` |

```bash
cargo test
rustup target add wasm32v1-none
stellar contract build
stellar contract deploy --wasm target/wasm32v1-none/release/meta.wasm --source <cuenta> --network testnet \
  -- --verificador <G...> --fundacion <G...> --token <C... SAC de XLM o USDC> --meta 130
```
