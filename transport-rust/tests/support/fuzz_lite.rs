struct Xorshift64(u64);

impl Xorshift64 {
    fn next(&mut self) -> u64 {
        let mut x = self.0;
        x ^= x << 13;
        x ^= x >> 7;
        x ^= x << 17;
        self.0 = x;
        x
    }

    fn range(&mut self, bound: usize) -> usize {
        if bound == 0 {
            0
        } else {
            (self.next() as usize) % bound
        }
    }
}

fn mutate(rng: &mut Xorshift64, seed: &[u8]) -> Vec<u8> {
    let mut out = seed.to_vec();
    let steps = rng.range(4) + 1;
    for _ in 0..steps {
        out = mutate_once(rng, &out);
    }
    out
}

fn mutate_once(rng: &mut Xorshift64, seed: &[u8]) -> Vec<u8> {
    let mut out = seed.to_vec();
    match rng.range(4) {
        0 if !out.is_empty() => {
            // Flip a random bit.
            let idx = rng.range(out.len());
            let bit = 1u8 << rng.range(8);
            out[idx] ^= bit;
        }
        1 if !out.is_empty() => {
            // Overwrite a random byte with a random value.
            let idx = rng.range(out.len());
            out[idx] = (rng.next() % 256) as u8;
        }
        2 if !out.is_empty() => {
            // Truncate at a random point.
            let cut = rng.range(out.len());
            out.truncate(cut);
        }
        _ => {
            // Insert random bytes at a random position.
            let idx = rng.range(out.len() + 1);
            let extra = rng.range(8) + 1;
            let mut bytes = Vec::with_capacity(extra);
            for _ in 0..extra {
                bytes.push((rng.next() % 256) as u8);
            }
            out.splice(idx..idx, bytes);
        }
    }
    out
}

pub const DEFAULT_MUTATIONS: usize = 8;
pub const FULL_MUTATIONS: usize = 500_000;

pub fn check_mutations<T: std::fmt::Debug + PartialEq, E: std::fmt::Debug + PartialEq>(
    label: &str,
    seeds: &[Vec<u8>],
    mutations_per_seed: usize,
    decode: impl Fn(&[u8]) -> Result<T, E>,
) {
    assert!(!seeds.is_empty(), "missing {label} seeds");
    for (seed_index, seed) in seeds.iter().enumerate() {
        // Restart per fixture so the default cases are a prefix of its full run.
        let mut rng = Xorshift64(0x9E3779B97F4A7C15);
        for iteration in 0..mutations_per_seed {
            let input = mutate(&mut rng, seed);
            let decode_once = || {
                std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| decode(&input)))
                    .unwrap_or_else(|_| {
                        panic!("{label} seed {seed_index}, mutation {iteration}: decoder panicked on {input:?}")
                    })
            };
            let outcome = decode_once();
            if iteration < DEFAULT_MUTATIONS {
                assert_eq!(
                    outcome,
                    decode_once(),
                    "{label} seed {seed_index}, mutation {iteration}"
                );
            }
        }
    }
}
