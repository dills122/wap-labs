use wavenav_engine::{WmlEngine, WmlLoadDiagnosticClassLiteral};

#[test]
fn navigation_seed_completes_two_card_cycle() {
    let mut engine = WmlEngine::new();
    engine
        .load_deck(include_str!(
            "../fuzz/corpus/engine_wml_fuzzer/seed-nav-cycle-two-card.wml"
        ))
        .expect("navigation seed must load as text WML");
    assert_eq!(engine.active_card_id().unwrap(), "a");
    for destination in ["b", "a"] {
        engine.handle_key("enter".into()).unwrap();
        assert_eq!(engine.active_card_id().unwrap(), destination);
    }
}

#[test]
fn depth_seed_reaches_xml_tree_depth_guard() {
    let mut engine = WmlEngine::new();
    engine
        .load_deck(include_str!(
            "../fuzz/corpus/engine_wml_fuzzer/seed-deep-nesting-near-depth-limit.wml"
        ))
        .expect_err("depth seed must be rejected");
    let diagnostics = engine.last_wml_load_diagnostics();
    let [diagnostic] = diagnostics.as_slice() else {
        panic!("expected one depth diagnostic, got {diagnostics:?}");
    };
    assert_eq!(diagnostic.class, WmlLoadDiagnosticClassLiteral::Invalid);
    assert!(
        diagnostic
            .message
            .contains("nesting depth in xml tree traversal"),
        "{diagnostic:?}"
    );
}
