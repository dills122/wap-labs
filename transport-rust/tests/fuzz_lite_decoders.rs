//! Fuzz-lite regression probe for the untrusted-input decoders, per
//! `docs/agents/RUST_TRANSPORT_STEERING.md` #12 ("Add property-based or
//! fuzz coverage for new byte parsers when it materially improves malformed
//! input coverage"). No `cargo-fuzz`/`proptest` toolchain is set up in this
//! repo, so this is a dependency-free, deterministic substitute: it
//! mutation-fuzzes every public decoder that accepts untrusted network
//! input, seeded from real encoded bytes already in this repo's fixtures
//! (bit flips, byte substitutions, truncation, extension). The default test
//! replays a fixed subset per seed and compares the two decode outcomes.
//! Accepted connectionless WSP mutations also check the SDU boundary.
//! Run the extended mutation check explicitly with:
//! `cargo test --release --test fuzz_lite_decoders -- --ignored`

#[path = "support/fuzz_lite.rs"]
mod fuzz_lite;

use lowband_transport_rust::network::wcmp::{
    decode_wcmp, decode_wdp_control_message, WdpControlProfile,
};
use lowband_transport_rust::network::wdp::decode_cdpd_ipv4_udp;
use lowband_transport_rust::network::wsp::connectionless::{
    decode_connectionless_pdu, WspConnectionlessDecodeError, WspConnectionlessPdu,
};
use lowband_transport_rust::network::wsp::{decode_wsp_pdu, WspHeaderBlockDecodePolicy};

fn load_seeds(fixture_relative_path: &str, cases_key: &str) -> Vec<Vec<u8>> {
    let manifest_dir = std::env::var("CARGO_MANIFEST_DIR").unwrap();
    let path = std::path::Path::new(&manifest_dir)
        .join("tests/fixtures/transport")
        .join(fixture_relative_path);
    let text = std::fs::read_to_string(&path)
        .unwrap_or_else(|err| panic!("failed to read {}: {err}", path.display()));
    let value: serde_json::Value =
        serde_json::from_str(&text).unwrap_or_else(|err| panic!("failed to parse {path:?}: {err}"));
    value[cases_key]
        .as_array()
        .unwrap_or_else(|| panic!("{cases_key} missing or not an array in {path:?}"))
        .iter()
        .filter_map(|case| case.get("encoded"))
        .filter_map(|encoded| encoded.as_array())
        .map(|bytes| {
            bytes
                .iter()
                .map(|b| b.as_u64().expect("byte value") as u8)
                .collect()
        })
        .collect()
}

#[test]
fn packet_default_mutation_subset() {
    check_packet_mutations(fuzz_lite::DEFAULT_MUTATIONS);
}

#[test]
#[ignore = "extended mutation pass; run manually with --release"]
fn decoders_never_panic_on_mutated_valid_packets() {
    check_packet_mutations(fuzz_lite::FULL_MUTATIONS);
}

fn check_packet_mutations(count: usize) {
    use fuzz_lite::check_mutations;

    let wcmp_seeds = load_seeds("wcmp_core_mapped/wcmp_fixture.json", "cases");
    let icmp_seeds = load_seeds("wcmp_cdpd_icmp_profile/icmp_fixture.json", "cases");
    let wdp_seeds = load_seeds("wdp_cdpd_ipv4_mapped/wdp_fixture.json", "cases");
    let wsp_pdu_seeds = load_seeds("wsp_pdu_baseline_mapped/pdu_fixture.json", "successCases");
    let wsp_connectionless_seeds =
        load_seeds("wsp_connectionless_matrix/matrix_fixture.json", "pduCases");

    check_mutations("WCMP", &wcmp_seeds, count, decode_wcmp);
    check_mutations("CDPD ICMP", &icmp_seeds, count, |input| {
        decode_wdp_control_message(WdpControlProfile::CdpdIpv4Strict, input)
    });
    check_mutations("general WCMP", &wcmp_seeds, count, |input| {
        decode_wdp_control_message(WdpControlProfile::GeneralWcmpNonIp, input)
    });
    check_mutations("CDPD UDP", &wdp_seeds, count, decode_cdpd_ipv4_udp);
    check_mutations("WSP", &wsp_pdu_seeds, count, |input| {
        decode_wsp_pdu(input, WspHeaderBlockDecodePolicy::STRICT)
    });
    // Exercise every PDU shape even if its sampled mutations all fail to decode.
    for seed in &wsp_connectionless_seeds {
        check_connectionless_suffix(seed).expect("connectionless fixture should decode");
    }
    check_mutations(
        "connectionless WSP",
        &wsp_connectionless_seeds,
        count,
        check_connectionless_suffix,
    );
}

fn check_connectionless_suffix(
    input: &[u8],
) -> Result<WspConnectionlessPdu, WspConnectionlessDecodeError> {
    let decoded = decode_connectionless_pdu(input)?;
    let mut expected = decoded.clone();
    // WAP-203 §8.2.3. Appending to a complete SDU may only grow its
    // undelimited final field, even if the suffix looks like another PDU.
    let suffix = [0xff, 0x04, 0x20, 0x01, 0x94, 0x00];
    let tail = match &mut expected {
        WspConnectionlessPdu::Get { headers, .. } => headers,
        WspConnectionlessPdu::Post { body, .. } | WspConnectionlessPdu::Reply { body, .. } => body,
    };
    tail.extend_from_slice(&suffix);
    let extended = [input, &suffix].concat();
    assert_eq!(decode_connectionless_pdu(&extended), Ok(expected));
    Ok(decoded)
}
