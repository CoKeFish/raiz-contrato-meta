# Raíz · Reto 3: Donación que se libera por metas

Hackathon **Raíz: construye para donar** (BAF × Stellar × JaveBlockchain), Bogotá, 12-dic-2026.

Contrato **Soroban** que retiene aportes en un token y los entrega a la fundación cuando un verificador reporta que la meta se cumplió (misma mecánica que los 130 commits del evento).

## Funciones
| Función | Quién | Qué hace |
|---|---|---|
| `__constructor(verificador, fundacion, token, meta)` | despliegue | configura el contrato |
| `aportar(donante, monto)` | donante | deposita en el contrato |
| `reportar(progreso)` | verificador | guarda el progreso; si `progreso >= meta`, libera todo a la fundación |
| `estado()` | cualquiera | `(progreso, meta, saldo, liberado)` |

## Probar y desplegar
```bash
cargo test
rustup target add wasm32v1-none
stellar contract build
stellar contract deploy --wasm target/wasm32v1-none/release/meta.wasm --source <cuenta> --network testnet \
  -- --verificador <G...> --fundacion <G...> --token <C... SAC de XLM o USDC> --meta 130
```
