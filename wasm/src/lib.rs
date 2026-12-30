//! Worker-local WebAssembly interface for Argon2id.
//!
//! The worker writes the seed and salt into the buffer returned by [`ticket_ptr()`].
//! After [`derive()`] succeeds, the worker reads the response from the same buffer.

use argon2::{Algorithm, Argon2, Params, Version};
use std::cell::RefCell;

/// Challenge seed length in bytes.
const SEED_SIZE: usize = 32;

/// Argon2id salt length in bytes.
const SALT_SIZE: usize = 16;

/// Response length in bytes.
const RESULT_SIZE: usize = 32;

/// Combined input length and offset of the result.
const INPUT_SIZE: usize = SEED_SIZE + SALT_SIZE;

/// Total size of the worker exchange buffer in bytes.
const TICKET_SIZE: usize = INPUT_SIZE + RESULT_SIZE;

/// Minimum memory budget in kibibytes.
const MIN_MEMORY_KIB: u32 = 8_192;

/// Maximum memory budget in kibibytes.
const MAX_MEMORY_KIB: u32 = 65_536;

/// Minimum number of passes over the allocated memory.
const MIN_PASSES: u32 = 1;

/// Maximum number of passes over the allocated memory.
const MAX_PASSES: u32 = 4;

/// Argon2id lane count shared with the PHP verifier.
const LANES: u32 = 1;

thread_local! {
    /// Store the challenge, salt and result for this worker.
    static TICKET: RefCell<[u8; TICKET_SIZE]> = const { RefCell::new([0; TICKET_SIZE]) };
}

/// Returns a pointer to the first byte of this worker's exchange buffer.
///
/// # Buffer layout
///
/// The first 32 bytes hold the seed, followed by 16 bytes of salt and 32 bytes
/// of output. The pointer belongs to the current WebAssembly instance.
/// Do not free it or access the buffer while [`derive()`] is running.
#[unsafe(no_mangle)]
pub extern "C" fn ticket_ptr() -> *mut u8 {
    TICKET.with(|ticket| ticket.as_ptr().cast())
}

/// Derives an Argon2id response from the seed and salt in the exchange buffer.
///
/// The memory budget `memory_kib` must be between 8,192 and 65,536 KiB.
/// The number of `passes` must be between 1 and 4. Both ranges are inclusive.
///
/// # Return value
///
/// Returns `1` after writing the response to the output region described by
/// [`ticket_ptr()`]. Returns `0` if the parameters are invalid or Argon2id reports
/// an error. Ignore the output region on failure.
#[unsafe(no_mangle)]
pub extern "C" fn derive(memory_kib: u32, passes: u32) -> u32 {
    if !(MIN_MEMORY_KIB..=MAX_MEMORY_KIB).contains(&memory_kib)
        || !(MIN_PASSES..=MAX_PASSES).contains(&passes)
    {
        return 0;
    }

    let Ok(params) = Params::new(memory_kib, passes, LANES, Some(RESULT_SIZE)) else {
        return 0;
    };

    let engine = Argon2::new(Algorithm::Argon2id, Version::V0x13, params);
    TICKET.with(|ticket| {
        let mut bytes = ticket.borrow_mut();
        let (input, output) = bytes.split_at_mut(INPUT_SIZE);
        let (seed, salt) = input.split_at(SEED_SIZE);

        u32::from(engine.hash_password_into(seed, salt, output).is_ok())
    })
}
