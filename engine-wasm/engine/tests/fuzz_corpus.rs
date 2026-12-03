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
fn recursive_card_entry_seed_hits_dispatch_depth_guard() {
    let mut engine = WmlEngine::new();
    engine
        .load_deck(include_str!(
            "../fuzz/corpus/engine_wml_fuzzer/seed-nav-recursive-card-entry.wml"
        ))
        .expect("recursive-entry seed must load as text WML");
    assert_eq!(engine.active_card_id().unwrap(), "home");

    let err = engine
        .handle_key("enter".into())
        .expect_err("mutually forwarding cards must hit the bounded dispatch guard");
    assert!(err.contains("dispatch depth exceeded"), "{err}");

    // The failed navigation rolled back; the engine remains usable.
    assert_eq!(engine.active_card_id().unwrap(), "home");
    assert!(
        engine.handle_key("enter".into()).is_err(),
        "repeat attempt must fail the same bounded way"
    );
    assert_eq!(engine.active_card_id().unwrap(), "home");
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
