//! Worker-local ABI for the optional RustCrypto Argon2id provider.
use argon2::{Algorithm, Argon2, Params, Version};
use std::cell::RefCell;

thread_local! {
    /// Public challenge bytes, salt and result in one fixed-size exchange buffer.
    static TICKET: RefCell<[u8; 80]> = const { RefCell::new([0; 80]) };
}

/// Return the location of the exchange buffer for this worker instance.
#[unsafe(no_mangle)]
pub extern "C" fn ticket_ptr() -> *mut u8 {
    TICKET.with(|ticket| ticket.as_ptr().cast())
}

/// Derive a 32-byte response with bounded resources, returning zero on failure.
#[unsafe(no_mangle)]
pub extern "C" fn derive(memory_kib: u32, passes: u32) -> u32 {
    if !(8192..=65536).contains(&memory_kib) || !(1..=4).contains(&passes) {
        return 0;
    }

    let Ok(params) = Params::new(memory_kib, passes, 1, Some(32)) else {
        return 0;
    };

    let engine = Argon2::new(Algorithm::Argon2id, Version::V0x13, params);
    TICKET.with(|ticket| {
        let mut bytes = ticket.borrow_mut();
        let (input, output) = bytes.split_at_mut(48);
        u32::from(
            engine
                .hash_password_into(&input[..32], &input[32..], output)
                .is_ok(),
        )
    })
}
