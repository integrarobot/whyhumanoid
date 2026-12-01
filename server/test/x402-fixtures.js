// x402 TEST FIXTURES ONLY (1 Dec 2026). Every value here is a placeholder for tests and local checks with a simulated
// chain. None can ever be a runtime recipient: the runtime configuration (server/src/x402/server.js, x402ConfigFromEnv)
// rejects each of them, and server/test/x402.test.js proves it. Nothing here is a real account, key or credential.

// Receivers: a single repeated digit, rejected at runtime as a placeholder.
export const FIXTURE_PAY_TO = '0x1111111111111111111111111111111111111111';
export const FIXTURE_OTHER_PAY_TO = '0x2222222222222222222222222222222222222222';
// Payer key: Anvil/Hardhat development account #0, published in their documentation. It signs locally only; its address
// is rejected at runtime as a published test key.
export const FIXTURE_PAYER_KEY = '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80';
export const FIXTURE_PAYER_ADDRESS = '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266';
// The published Hardhat/Anvil development mnemonic, from which the runtime list of public test-key addresses is derived.
export const FIXTURE_DEV_MNEMONIC = 'test test test test test test test test test test test junk';
// Placeholder facilitator credentials (never valid anywhere).
export const FIXTURE_CDP_KEY_ID = 'fixture-cdp-key-id';
export const FIXTURE_CDP_KEY_SECRET = 'fixture-cdp-key-secret';
