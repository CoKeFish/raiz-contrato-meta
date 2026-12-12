#![no_std]
//! Reto 3 · Donación que se libera por metas
//! El contrato retiene los aportes en un token (p. ej. USDC o XLM SAC de testnet)
//! y los entrega a la fundación cuando el verificador reporta que la meta se cumplió.
use soroban_sdk::{contract, contractimpl, contracttype, token, Address, Env};

#[contracttype]
#[derive(Clone)]
pub enum DataKey {
    Verificador,
    Fundacion,
    Token,
    Meta,
    Progreso,
    Liberado,
}

#[contract]
pub struct MetaContract;

#[contractimpl]
impl MetaContract {
    /// verificador: quien reporta el progreso; meta: valor a alcanzar (p. ej. 130 commits).
    pub fn __constructor(env: Env, verificador: Address, fundacion: Address, token: Address, meta: u32) {
        let s = env.storage().instance();
        s.set(&DataKey::Verificador, &verificador);
        s.set(&DataKey::Fundacion, &fundacion);
        s.set(&DataKey::Token, &token);
        s.set(&DataKey::Meta, &meta);
        s.set(&DataKey::Progreso, &0u32);
        s.set(&DataKey::Liberado, &false);
    }

    /// Un donante deposita `monto` en el contrato.
    pub fn aportar(env: Env, donante: Address, monto: i128) {
        donante.require_auth();
        assert!(monto > 0, "monto debe ser positivo");
        assert!(!Self::liberado(env.clone()), "ya se libero");
        let token: Address = env.storage().instance().get(&DataKey::Token).unwrap();
        token::Client::new(&env, &token).transfer(&donante, &env.current_contract_address(), &monto);
    }

    /// El verificador reporta el progreso verificado. Si llega a la meta, libera los fondos.
    pub fn reportar(env: Env, progreso: u32) -> bool {
        let s = env.storage().instance();
        let verificador: Address = s.get(&DataKey::Verificador).unwrap();
        verificador.require_auth();
        s.set(&DataKey::Progreso, &progreso);
        let meta: u32 = s.get(&DataKey::Meta).unwrap();
        if progreso >= meta && !Self::liberado(env.clone()) {
            Self::liberar(&env);
            return true;
        }
        false
    }

    pub fn estado(env: Env) -> (u32, u32, i128, bool) {
        let s = env.storage().instance();
        let token: Address = s.get(&DataKey::Token).unwrap();
        let saldo = token::Client::new(&env, &token).balance(&env.current_contract_address());
        (
            s.get(&DataKey::Progreso).unwrap(),
            s.get(&DataKey::Meta).unwrap(),
            saldo,
            s.get(&DataKey::Liberado).unwrap(),
        )
    }

    pub fn liberado(env: Env) -> bool {
        env.storage().instance().get(&DataKey::Liberado).unwrap_or(false)
    }

    fn liberar(env: &Env) {
        let s = env.storage().instance();
        let token: Address = s.get(&DataKey::Token).unwrap();
        let fundacion: Address = s.get(&DataKey::Fundacion).unwrap();
        let cliente = token::Client::new(env, &token);
        let saldo = cliente.balance(&env.current_contract_address());
        if saldo > 0 {
            cliente.transfer(&env.current_contract_address(), &fundacion, &saldo);
        }
        s.set(&DataKey::Liberado, &true);
    }
}

#[cfg(test)]
mod test;
