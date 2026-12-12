#![cfg(test)]
use super::*;
use soroban_sdk::{testutils::Address as _, token, Address, Env};

#[test]
fn libera_al_cumplir_la_meta() {
    let env = Env::default();
    env.mock_all_auths();

    let admin_token = Address::generate(&env);
    let sac = env.register_stellar_asset_contract_v2(admin_token);
    let token_id = sac.address();
    let token_admin = token::StellarAssetClient::new(&env, &token_id);
    let token = token::Client::new(&env, &token_id);

    let verificador = Address::generate(&env);
    let fundacion = Address::generate(&env);
    let donante = Address::generate(&env);
    token_admin.mint(&donante, &200);

    let id = env.register(MetaContract, (&verificador, &fundacion, &token_id, &130u32));
    let c = MetaContractClient::new(&env, &id);

    c.aportar(&donante, &200);
    assert_eq!(token.balance(&id), 200);

    assert!(!c.reportar(&100));
    assert_eq!(token.balance(&fundacion), 0);

    assert!(c.reportar(&130));
    assert_eq!(token.balance(&fundacion), 200);
    assert!(c.liberado());
}
