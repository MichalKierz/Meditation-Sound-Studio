pub fn stable_seed(value: &str) -> u64 {
    let mut hash = 0xcbf2_9ce4_8422_2325_u64;

    for byte in value.as_bytes() {
        hash ^= u64::from(*byte);
        hash = hash.wrapping_mul(0x0000_0100_0000_01b3);
    }

    if hash == 0 {
        1
    } else {
        hash
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn stable_seed_matches_for_same_input() {
        assert_eq!(stable_seed("noise-layer"), stable_seed("noise-layer"));
    }

    #[test]
    fn stable_seed_differs_for_distinct_inputs() {
        assert_ne!(stable_seed("noise-layer"), stable_seed("binaural-layer"));
    }
}
