use super::*;

#[test]
fn enter_triggers_accept_do_action_when_no_links_exist() {
    let mut engine = WmlEngine::new();
    let xml = r##"
        <wml>
          <card id="home">
            <do type="accept">
              <go href="script:calc.wmlsc#main"/>
            </do>
            <p>No focusable links on this card.</p>
          </card>
        </wml>
        "##;
    engine.load_deck(xml).expect("deck should load");
    register_legacy_script_fixture(
        &mut engine,
        "calc.wmlsc",
        vec![0x01, 2, 0x01, 3, 0x02, 0x00],
    );

    engine
        .handle_key("enter".to_string())
        .expect("enter should execute accept action script");
    assert_eq!(engine.active_card_id().expect("active card"), "home");
    assert_eq!(engine.last_script_execution_ok(), Some(true));
    assert_eq!(engine.last_script_execution_trap(), None);
}

#[test]
fn enter_accept_post_action_sets_external_navigation_post_context() {
    let mut engine = WmlEngine::new();
    let xml = r##"
        <wml>
          <card id="home">
            <do type="accept">
              <go method="post" href="/login">
                <postfield name="username" value="$(alias)"/>
                <postfield name="pin" value="0000"/>
              </go>
            </do>
            <p>Submit login.</p>
          </card>
        </wml>
        "##;
    engine
        .load_deck_context(xml, "wap://localhost/", "text/vnd.wap.wml", None)
        .expect("deck should load");
    assert!(engine.set_var("alias".to_string(), "alice".to_string()));

    engine
        .handle_key("enter".to_string())
        .expect("enter should emit post navigation intent");
    assert_eq!(
        engine.external_navigation_intent().as_deref(),
        Some("wap://localhost/login")
    );
    let policy = engine
        .external_navigation_request_policy()
        .expect("post action should emit request policy");
    assert_eq!(
        policy.referer_url, None,
        "WML sendreferer defaults to false"
    );
    let post_context = policy
        .post_context
        .expect("post action should populate post context");
    assert_eq!(post_context.same_deck, Some(false));
    assert_eq!(
        post_context.content_type.as_deref(),
        Some("application/x-www-form-urlencoded")
    );
    assert_eq!(
        post_context.payload.as_deref(),
        Some("username=alice&pin=0000")
    );
}

#[test]
fn focused_input_commit_feeds_accept_postfield_payload_resolution() {
    let mut engine = WmlEngine::new();
    let xml = r##"
        <wml>
          <card id="home">
            <input name="UserName" value="AHMED" type="text"/>
            <do type="accept">
              <go method="post" href="/login">
                <postfield name="username" value="$(UserName)"/>
              </go>
            </do>
          </card>
        </wml>
        "##;
    engine
        .load_deck_context(xml, "wap://localhost/", "text/vnd.wap.wml", None)
        .expect("deck should load");

    engine
        .begin_focused_input_edit()
        .expect("begin focused input edit should succeed");
    assert!(engine.set_focused_input_edit_draft("BOB".to_string()));
    assert!(engine
        .commit_focused_input_edit()
        .expect("commit focused input should succeed"));

    let accept_action = engine
        .active_do_action_internal("accept")
        .expect("active card")
        .expect("accept action should exist");
    engine
        .execute_card_task_action(&accept_action)
        .expect("accept action execution should succeed");

    let policy = engine
        .external_navigation_request_policy()
        .expect("post action should emit request policy");
    let post_context = policy
        .post_context
        .expect("post action should populate post context");
    assert_eq!(post_context.payload.as_deref(), Some("username=BOB"));
}

#[test]
fn enter_on_input_with_accept_action_submits_post_context_payload() {
    let mut engine = WmlEngine::new();
    let xml = r##"
        <wml>
          <card id="home">
            <input name="UserName" value="AHMED" type="text"/>
            <do type="accept">
              <go method="post" href="/login">
                <postfield name="username" value="$(UserName)"/>
              </go>
            </do>
          </card>
        </wml>
        "##;
    engine
        .load_deck_context(xml, "wap://localhost/", "text/vnd.wap.wml", None)
        .expect("deck should load");

    engine
        .begin_focused_input_edit()
        .expect("begin focused input edit should succeed");
    assert!(engine.set_focused_input_edit_draft("BOB".to_string()));
    assert!(engine
        .commit_focused_input_edit()
        .expect("commit focused input should succeed"));

    engine
        .handle_key("enter".to_string())
        .expect("enter should submit accept action");
    assert_eq!(
        engine.external_navigation_intent().as_deref(),
        Some("wap://localhost/login")
    );
    let policy = engine
        .external_navigation_request_policy()
        .expect("post action should emit request policy");
    let post_context = policy
        .post_context
        .expect("post action should populate post context");
    assert_eq!(post_context.payload.as_deref(), Some("username=BOB"));
}

#[test]
fn enter_while_input_edit_active_commits_and_submits_accept_in_one_keypress() {
    let mut engine = WmlEngine::new();
    let xml = r##"
        <wml>
          <card id="home">
            <input name="UserName" value="AHMED" type="text"/>
            <do type="accept">
              <go method="post" href="/login">
                <postfield name="username" value="$(UserName)"/>
              </go>
            </do>
          </card>
        </wml>
        "##;
    engine
        .load_deck_context(xml, "wap://localhost/", "text/vnd.wap.wml", None)
        .expect("deck should load");

    engine
        .begin_focused_input_edit()
        .expect("begin focused input edit should succeed");
    assert!(engine.set_focused_input_edit_draft("dylan".to_string()));

    engine
        .handle_key("enter".to_string())
        .expect("single enter should commit draft and submit accept action");

    assert_eq!(
        engine.external_navigation_intent().as_deref(),
        Some("wap://localhost/login")
    );
    assert_eq!(
        engine.get_var("UserName".to_string()),
        Some("dylan".to_string())
    );
    let policy = engine
        .external_navigation_request_policy()
        .expect("post action should emit request policy");
    let post_context = policy
        .post_context
        .expect("post action should populate post context");
    assert_eq!(post_context.payload.as_deref(), Some("username=dylan"));
}

#[test]
fn two_input_focus_move_and_submit_preserves_username_and_pin_payload() {
    let mut engine = WmlEngine::new();
    let xml = r##"
        <wml>
          <card id="login">
            <p>User: <input name="username" value="" type="text"/></p>
            <p>PIN: <input name="pin" value="" type="password"/></p>
            <do type="accept">
              <go method="post" href="/login">
                <postfield name="username" value="$(username)"/>
                <postfield name="pin" value="$(pin)"/>
              </go>
            </do>
          </card>
        </wml>
        "##;
    engine
        .load_deck_context(xml, "wap://localhost/login", "text/vnd.wap.wml", None)
        .expect("deck should load");

    engine
        .begin_focused_input_edit()
        .expect("begin username edit should succeed");
    assert!(engine.set_focused_input_edit_draft("dylan".to_string()));
    engine
        .handle_key("down".to_string())
        .expect("moving to pin should commit username");

    engine
        .begin_focused_input_edit()
        .expect("begin pin edit should succeed");
    assert!(engine.set_focused_input_edit_draft("1234".to_string()));
    engine
        .handle_key("enter".to_string())
        .expect("enter should commit pin and submit accept");

    let policy = engine
        .external_navigation_request_policy()
        .expect("post action should emit request policy");
    let post_context = policy
        .post_context
        .expect("post action should populate post context");
    assert_eq!(
        post_context.payload.as_deref(),
        Some("username=dylan&pin=1234")
    );
}

#[test]
fn submit_uses_card_input_values_when_postfield_vars_are_unset() {
    let mut engine = WmlEngine::new();
    let xml = r##"
        <wml>
          <card id="login">
            <p>User: <input name="username" value="usern1220" type="text"/></p>
            <p>PIN: <input name="pin" value="1220" type="password"/></p>
            <do type="accept">
              <go method="post" href="/login">
                <postfield name="username" value="$(username)"/>
                <postfield name="pin" value="$(pin)"/>
              </go>
            </do>
          </card>
        </wml>
        "##;
    engine
        .load_deck_context(xml, "wap://localhost/login", "text/vnd.wap.wml", None)
        .expect("deck should load");

    engine
        .handle_key("enter".to_string())
        .expect("enter should submit accept action");

    let policy = engine
        .external_navigation_request_policy()
        .expect("post action should emit request policy");
    let post_context = policy
        .post_context
        .expect("post action should populate post context");
    assert_eq!(
        post_context.payload.as_deref(),
        Some("username=usern1220&pin=1220")
    );
}

#[test]
fn wml_fx_variable_commit_before_task_commits_active_input_before_accept() {
    let mut engine = WmlEngine::new();
    let xml = r##"
        <wml>
          <card id="login">
            <p>User: <input name="username" value="" type="text"/></p>
            <p>PIN: <input name="pin" value="" type="password"/></p>
            <do type="accept">
              <go method="post" href="/login">
                <postfield name="username" value="$(username)"/>
                <postfield name="pin" value="$(pin)"/>
              </go>
            </do>
          </card>
        </wml>
        "##;
    engine
        .load_deck_context(xml, "wap://localhost/login", "text/vnd.wap.wml", None)
        .expect("deck should load");

    engine
        .begin_focused_input_edit()
        .expect("begin username edit should succeed");
    assert!(engine.set_focused_input_edit_draft("usern1220".to_string()));
    engine
        .handle_key("down".to_string())
        .expect("moving to pin should commit username");

    engine
        .begin_focused_input_edit()
        .expect("begin pin edit should succeed");
    assert!(engine.set_focused_input_edit_draft("1220".to_string()));

    let accept_action = engine
        .active_do_action_internal("accept")
        .expect("active card")
        .expect("accept action should exist");
    engine
        .execute_card_task_action(&accept_action)
        .expect("accept action execution should succeed");

    let policy = engine
        .external_navigation_request_policy()
        .expect("post action should emit request policy");
    let post_context = policy
        .post_context
        .expect("post action should populate post context");
    assert_eq!(
        post_context.payload.as_deref(),
        Some("username=usern1220&pin=1220")
    );
    assert_eq!(engine.get_var("pin".to_string()), Some("1220".to_string()));
    assert_eq!(engine.focused_input_edit_name(), None);
}

#[test]
fn invalid_masked_input_blocks_task_without_navigation_side_effects() {
    let mut engine = WmlEngine::new();
    let xml = r##"
        <wml>
          <card id="login">
            <input name="pin" value="1234" format="4N"/>
            <do type="accept">
              <go method="post" href="/login">
                <postfield name="pin" value="$(pin)"/>
              </go>
            </do>
          </card>
        </wml>
        "##;
    engine
        .load_deck_context(xml, "wap://localhost/login", "text/vnd.wap.wml", None)
        .expect("deck should load");
    engine
        .begin_focused_input_edit()
        .expect("begin input edit should succeed");
    assert!(engine.set_focused_input_edit_draft("12ab".to_string()));

    let frame = engine.render_frame().expect("render accept affordance");
    let err = engine
        .handle_input(crate::EngineInputEvent::ActivateAction {
            frame_id: frame.frame_id,
            action_id: "do:accept".to_string(),
        })
        .expect_err("invalid draft must block the task");
    assert_eq!(
        engine.last_runtime_failure_code().as_deref(),
        Some("WML_INPUT_FORMAT_REJECTED")
    );
    assert_eq!(
        err,
        "Input 'pin' rejected: value does not conform to format mask"
    );
    assert_eq!(engine.get_var("pin".to_string()), Some("1234".to_string()));
    assert_eq!(engine.focused_input_edit_value(), Some("12ab".to_string()));
    assert_eq!(engine.external_navigation_intent(), None);
    assert_eq!(engine.external_navigation_request_policy(), None);
}

#[test]
fn wml_fx_variable_commit_before_task_commits_active_select_before_accept() {
    let mut engine = WmlEngine::new();
    let xml = r##"
        <wml>
          <card id="profile">
            <select name="Country">
              <option value="Jordan">Jordan</option>
              <option value="France">France</option>
            </select>
            <do type="accept">
              <go method="post" href="/profile">
                <postfield name="Country" value="$(Country)"/>
              </go>
            </do>
          </card>
        </wml>
        "##;
    engine
        .load_deck_context(xml, "wap://localhost/profile", "text/vnd.wap.wml", None)
        .expect("deck should load");
    engine
        .begin_focused_select_edit()
        .expect("begin select edit should succeed");
    assert!(engine.move_focused_select_edit(1));

    let accept_action = engine
        .active_do_action_internal("accept")
        .expect("active card")
        .expect("accept action should exist");
    engine
        .execute_card_task_action(&accept_action)
        .expect("valid selection should commit before the task");

    assert_eq!(
        engine.get_var("Country".to_string()),
        Some("France".to_string())
    );
    assert_eq!(engine.focused_select_edit_name(), None);
    let policy = engine
        .external_navigation_request_policy()
        .expect("post action should emit request policy");
    assert_eq!(
        policy
            .post_context
            .expect("post action should populate post context")
            .payload
            .as_deref(),
        Some("Country=France")
    );
}

#[test]
fn submit_falls_back_to_postfield_name_when_template_value_is_empty() {
    let mut engine = WmlEngine::new();
    let xml = r##"
        <wml>
          <card id="login">
            <p>User: <input name="username" value="" type="text"/></p>
            <p>PIN: <input name="pin" value="" type="password"/></p>
            <do type="accept">
              <go method="post" href="/login">
                <postfield name="username" value=""/>
                <postfield name="pin" value=""/>
              </go>
            </do>
          </card>
        </wml>
        "##;
    engine
        .load_deck_context(xml, "wap://localhost/login", "text/vnd.wap.wml", None)
        .expect("deck should load");

    engine
        .begin_focused_input_edit()
        .expect("begin username edit should succeed");
    assert!(engine.set_focused_input_edit_draft("tester".to_string()));
    engine
        .handle_key("down".to_string())
        .expect("moving to pin should commit username");

    engine
        .begin_focused_input_edit()
        .expect("begin pin edit should succeed");
    assert!(engine.set_focused_input_edit_draft("1220".to_string()));
    engine
        .handle_key("enter".to_string())
        .expect("enter should commit pin and submit accept");

    let policy = engine
        .external_navigation_request_policy()
        .expect("post action should emit request policy");
    let post_context = policy
        .post_context
        .expect("post action should populate post context");
    assert_eq!(
        post_context.payload.as_deref(),
        Some("username=tester&pin=1220")
    );
}

#[test]
fn submit_falls_back_to_postfield_name_when_postfield_var_expression_name_is_whitespace_padded() {
    let mut engine = WmlEngine::new();
    let xml = r##"
        <wml>
          <card id="login">
            <p>User: <input name="username" value="" type="text"/></p>
            <p>PIN: <input name="pin" value="" type="password"/></p>
            <do type="accept">
              <go method="post" href="/login">
                <postfield name="username" value="$( username )"/>
                <postfield name="pin" value="$( pin )"/>
              </go>
            </do>
          </card>
        </wml>
        "##;
    engine
        .load_deck_context(xml, "wap://localhost/login", "text/vnd.wap.wml", None)
        .expect("deck should load");

    engine
        .begin_focused_input_edit()
        .expect("begin username edit should succeed");
    assert!(engine.set_focused_input_edit_draft("tester".to_string()));
    engine
        .handle_key("down".to_string())
        .expect("moving to pin should commit username");

    engine
        .begin_focused_input_edit()
        .expect("begin pin edit should succeed");
    assert!(engine.set_focused_input_edit_draft("1200".to_string()));
    engine
        .handle_key("enter".to_string())
        .expect("enter should commit pin and submit accept");

    let policy = engine
        .external_navigation_request_policy()
        .expect("post action should emit request policy");
    let post_context = policy
        .post_context
        .expect("post action should populate post context");
    assert_eq!(
        post_context.payload.as_deref(),
        Some("username=tester&pin=1200")
    );
}

#[test]
fn submit_falls_back_to_postfield_name_when_expression_name_is_unresolved() {
    let mut engine = WmlEngine::new();
    let xml = r##"
        <wml>
          <card id="login">
            <p>User: <input name="username" value="tester" type="text"/></p>
            <p>PIN: <input name="pin" value="1220" type="password"/></p>
            <do type="accept">
              <go method="post" href="/login">
                <postfield name="username" value="$(missing_user_var)"/>
                <postfield name="pin" value="$(missing_pin_var)"/>
              </go>
            </do>
          </card>
        </wml>
        "##;
    engine
        .load_deck_context(xml, "wap://localhost/login", "text/vnd.wap.wml", None)
        .expect("deck should load");

    engine
        .handle_key("enter".to_string())
        .expect("enter should submit accept action");

    let policy = engine
        .external_navigation_request_policy()
        .expect("post action should emit request policy");
    let post_context = policy
        .post_context
        .expect("post action should populate post context");
    assert_eq!(
        post_context.payload.as_deref(),
        Some("username=tester&pin=1220")
    );
}

#[test]
fn submit_prefers_non_empty_expression_resolution_over_postfield_name_fallback() {
    let mut engine = WmlEngine::new();
    let xml = r##"
        <wml>
          <card id="login">
            <p>User: <input name="username" value="local-user" type="text"/></p>
            <p>PIN: <input name="pin" value="1111" type="password"/></p>
            <do type="accept">
              <go method="post" href="/login">
                <postfield name="username" value="$(alias)"/>
                <postfield name="pin" value="$(pin_alias)"/>
              </go>
            </do>
          </card>
        </wml>
        "##;
    engine
        .load_deck_context(xml, "wap://localhost/login", "text/vnd.wap.wml", None)
        .expect("deck should load");
    assert!(engine.set_var("alias".to_string(), "var-user".to_string()));
    assert!(engine.set_var("pin_alias".to_string(), "2222".to_string()));

    engine
        .handle_key("enter".to_string())
        .expect("enter should submit accept action");

    let policy = engine
        .external_navigation_request_policy()
        .expect("post action should emit request policy");
    let post_context = policy
        .post_context
        .expect("post action should populate post context");
    assert_eq!(
        post_context.payload.as_deref(),
        Some("username=var-user&pin=2222")
    );
}

#[test]
fn enter_accept_prev_action_navigates_back_when_history_exists() {
    let mut engine = WmlEngine::new();
    let xml = r##"
        <wml>
          <card id="home">
            <a href="#mid">To middle</a>
          </card>
          <card id="mid">
            <do type="accept"><prev/></do>
            <p>Accept should trigger prev.</p>
          </card>
        </wml>
        "##;
    engine.load_deck(xml).expect("deck should load");
    engine
        .handle_key("enter".to_string())
        .expect("home enter should navigate to middle");
    assert_eq!(engine.active_card_id().expect("active card"), "mid");

    engine
        .handle_key("enter".to_string())
        .expect("accept prev should succeed");
    assert_eq!(engine.active_card_id().expect("active card"), "home");
    let traces = engine.trace_entries();
    assert!(traces.iter().any(|entry| entry.kind == "ACTION_ACCEPT"));
    assert!(traces.iter().any(|entry| entry.kind == "ACTION_PREV"));
    assert!(traces.iter().any(|entry| entry.kind == "ACTION_BACK"));
}

#[test]
fn enter_accept_refresh_action_keeps_current_card_and_history() {
    let mut engine = WmlEngine::new();
    let xml = r##"
        <wml>
          <card id="home">
            <a href="#mid">To middle</a>
          </card>
          <card id="mid">
            <do type="accept"><refresh/></do>
            <p>Accept should refresh without navigation.</p>
          </card>
        </wml>
        "##;
    engine.load_deck(xml).expect("deck should load");
    engine
        .handle_key("enter".to_string())
        .expect("home enter should navigate to middle");
    assert_eq!(engine.active_card_id().expect("active card"), "mid");
    assert_eq!(engine.nav_stack.len(), 1);

    engine
        .handle_key("enter".to_string())
        .expect("accept refresh should succeed");
    assert_eq!(engine.active_card_id().expect("active card"), "mid");
    assert_eq!(engine.nav_stack.len(), 1);
    let traces = engine.trace_entries();
    assert!(traces.iter().any(|entry| entry.kind == "ACTION_ACCEPT"));
    assert!(traces.iter().any(|entry| entry.kind == "ACTION_REFRESH"));
}

#[test]
fn enter_accept_noop_binding_is_inactive_and_keeps_current_card_and_history() {
    let mut engine = WmlEngine::new();
    let xml = r##"
        <wml>
          <card id="home">
            <a href="#mid">To middle</a>
          </card>
          <card id="mid">
            <do type="accept"><noop/></do>
            <p>Accept should noop without navigation.</p>
          </card>
        </wml>
        "##;
    engine.load_deck(xml).expect("deck should load");
    engine
        .handle_key("enter".to_string())
        .expect("home enter should navigate to middle");
    assert_eq!(engine.active_card_id().expect("active card"), "mid");
    assert_eq!(engine.nav_stack.len(), 1);

    engine.clear_trace_entries();
    engine
        .handle_key("enter".to_string())
        .expect("accept noop should succeed");
    assert_eq!(engine.active_card_id().expect("active card"), "mid");
    assert_eq!(engine.nav_stack.len(), 1);
    assert_trace_kinds_subsequence(&engine, &["KEY"]);
    assert!(!engine
        .trace_entries()
        .iter()
        .any(|entry| matches!(entry.kind.as_str(), "ACTION_ACCEPT" | "ACTION_NOOP")));
}

#[test]
fn fixture_accept_go_trace_order_is_deterministic() {
    let mut engine = WmlEngine::new();
    engine
        .load_deck(FIXTURE_TASK_ACTION_ORDER)
        .expect("task-action fixture should load");
    engine
        .handle_key("enter".to_string())
        .expect("home enter should navigate to accept-go");
    assert_eq!(engine.active_card_id().expect("active card"), "accept-go");

    engine.clear_trace_entries();
    engine
        .handle_key("enter".to_string())
        .expect("accept go should succeed");
    assert_eq!(engine.active_card_id().expect("active card"), "target");
    assert_trace_kinds_subsequence(&engine, &["KEY", "ACTION_ACCEPT", "ACTION_FRAGMENT"]);
}

#[test]
fn fixture_accept_prev_trace_order_is_deterministic() {
    let mut engine = WmlEngine::new();
    engine
        .load_deck(FIXTURE_TASK_ACTION_ORDER)
        .expect("task-action fixture should load");
    engine
        .handle_key("down".to_string())
        .expect("down should focus accept-prev link");
    engine
        .handle_key("enter".to_string())
        .expect("home enter should navigate to accept-prev");
    assert_eq!(engine.active_card_id().expect("active card"), "accept-prev");

    engine.clear_trace_entries();
    engine
        .handle_key("enter".to_string())
        .expect("accept prev should succeed");
    assert_eq!(engine.active_card_id().expect("active card"), "home");
    assert_trace_kinds_subsequence(
        &engine,
        &["KEY", "ACTION_ACCEPT", "ACTION_PREV", "ACTION_BACK"],
    );
}

#[test]
fn fixture_accept_refresh_trace_order_is_deterministic() {
    let mut engine = WmlEngine::new();
    engine
        .load_deck(FIXTURE_TASK_ACTION_ORDER)
        .expect("task-action fixture should load");
    engine
        .handle_key("down".to_string())
        .expect("down should focus accept-prev link");
    engine
        .handle_key("down".to_string())
        .expect("down should focus accept-refresh link");
    engine
        .handle_key("enter".to_string())
        .expect("home enter should navigate to accept-refresh");
    assert_eq!(
        engine.active_card_id().expect("active card"),
        "accept-refresh"
    );

    engine.clear_trace_entries();
    engine
        .handle_key("enter".to_string())
        .expect("accept refresh should succeed");
    assert_eq!(
        engine.active_card_id().expect("active card"),
        "accept-refresh"
    );
    assert_trace_kinds_subsequence(&engine, &["KEY", "ACTION_ACCEPT", "ACTION_REFRESH"]);
}

#[test]
fn fixture_accept_failure_rolls_back_and_trace_order_is_deterministic() {
    let mut engine = WmlEngine::new();
    engine
        .load_deck(FIXTURE_TASK_ACTION_ORDER)
        .expect("task-action fixture should load");
    engine
        .handle_key("down".to_string())
        .expect("down should focus accept-prev link");
    engine
        .handle_key("down".to_string())
        .expect("down should focus accept-refresh link");
    engine
        .handle_key("down".to_string())
        .expect("down should focus accept-broken link");
    engine
        .handle_key("enter".to_string())
        .expect("home enter should navigate to accept-broken");
    assert_eq!(
        engine.active_card_id().expect("active card"),
        "accept-broken"
    );
    assert_eq!(engine.nav_stack.len(), 1);

    engine.clear_trace_entries();
    let err = engine
        .handle_key("enter".to_string())
        .expect_err("accept go #missing should fail");
    assert!(err.contains("Card id not found"));
    assert_eq!(
        engine.active_card_id().expect("active card"),
        "accept-broken"
    );
    assert_eq!(engine.nav_stack.len(), 1);
    assert_trace_kinds_subsequence(&engine, &["KEY", "ACTION_ACCEPT", "ACTION_FRAGMENT"]);
}

#[test]
fn onenterforward_failure_rolls_back_navigation_state() {
    let mut engine = WmlEngine::new();
    let xml = r##"
        <wml>
          <card id="home">
            <a href="#mid">To middle</a>
          </card>
          <card id="mid">
            <onevent type="onenterforward"><go href="#missing"/></onevent>
            <p>Middle</p>
          </card>
        </wml>
        "##;
    engine.load_deck(xml).expect("deck should load");

    let err = engine
        .handle_key("enter".to_string())
        .expect_err("onenterforward failure should bubble");
    assert!(err.contains("Card id not found"));
    assert_eq!(engine.active_card_id().expect("active card"), "home");
    assert_eq!(engine.focused_link_index(), 0);
    assert!(engine.nav_stack.is_empty());
}

#[test]
fn onenterforward_noop_binding_is_inactive_and_keeps_navigation_state() {
    let mut engine = WmlEngine::new();
    let xml = r##"
        <wml>
          <card id="home">
            <a href="#mid">To middle</a>
          </card>
          <card id="mid">
            <onevent type="onenterforward"><noop/></onevent>
            <p>Middle</p>
          </card>
        </wml>
        "##;
    engine.load_deck(xml).expect("deck should load");
    engine.clear_trace_entries();

    engine
        .handle_key("enter".to_string())
        .expect("onenterforward noop should succeed");
    assert_eq!(engine.active_card_id().expect("active card"), "mid");
    assert_eq!(engine.nav_stack.len(), 1);
    assert_trace_kinds_subsequence(&engine, &["KEY", "ACTION_FRAGMENT"]);
    assert!(!engine
        .trace_entries()
        .iter()
        .any(|entry| entry.kind == "ACTION_NOOP"));
}

#[test]
fn ontimer_zero_is_disabled_on_card_entry() {
    let mut engine = WmlEngine::new();
    let xml = r##"
        <wml>
          <card id="home">
            <a href="#timed">To timed</a>
          </card>
          <card id="timed">
            <onevent type="ontimer"><go href="#next"/></onevent>
            <timer value="0"/>
            <p>Timed card</p>
          </card>
          <card id="next"><p>Next</p></card>
        </wml>
        "##;
    engine.load_deck(xml).expect("deck should load");
    engine
        .handle_key("enter".to_string())
        .expect("fragment nav should succeed");
    assert_eq!(engine.active_card_id().expect("active card"), "timed");
    assert_eq!(engine.next_timer_wakeup_ms(), None);
    assert_trace_kinds_subsequence(&engine, &["ACTION_FRAGMENT", "TIMER_IGNORE"]);
}

#[test]
fn ontimer_failure_on_expiry_preserves_invoking_card_and_history() {
    let mut engine = WmlEngine::new();
    let xml = r##"
        <wml>
          <card id="home">
            <a href="#timed">To timed</a>
          </card>
          <card id="timed">
            <onevent type="ontimer"><go href="#missing"/></onevent>
            <timer value="1"/>
            <p>Timed card</p>
          </card>
        </wml>
        "##;
    engine.load_deck(xml).expect("deck should load");
    engine
        .handle_key("enter".to_string())
        .expect("fragment navigation should succeed");
    let err = engine
        .advance_time_ms(100)
        .expect_err("ontimer missing fragment should fail");
    assert!(err.contains("Card id not found"));
    assert_eq!(engine.active_card_id().expect("active card"), "timed");
    assert_eq!(engine.nav_stack.len(), 1);
}

#[test]
fn timer_non_zero_expires_after_deterministic_advance() {
    let mut engine = WmlEngine::new();
    let xml = r##"
        <wml>
          <card id="home">
            <a href="#timed">To timed</a>
          </card>
          <card id="timed">
            <onevent type="ontimer"><go href="#next"/></onevent>
            <timer value="5"/>
            <p>Timed card</p>
          </card>
          <card id="next"><p>Next</p></card>
        </wml>
        "##;
    engine.load_deck(xml).expect("deck should load");
    engine
        .handle_key("enter".to_string())
        .expect("fragment nav should succeed");
    assert_eq!(engine.active_card_id().expect("active card"), "timed");

    engine
        .advance_time_ms(400)
        .expect("advance should decrement timer");
    assert_eq!(engine.active_card_id().expect("active card"), "timed");
    engine
        .advance_time_ms(100)
        .expect("advance should expire timer");
    assert_eq!(engine.active_card_id().expect("active card"), "next");
    assert_trace_kinds_subsequence(
        &engine,
        &[
            "TIMER_START",
            "TIMER_TICK",
            "TIMER_TICK",
            "TIMER_EXPIRE",
            "ACTION_ONTIMER",
        ],
    );
}

#[test]
fn timer_expiry_invokes_script_and_publishes_dialog_in_order() {
    let mut engine = WmlEngine::new();
    let xml = r##"
        <wml>
          <card id="home">
            <a href="#timed">Start timer</a>
          </card>
          <card id="timed">
            <onevent type="ontimer">
              <go href="script:timer-dialog.wmlsc#showExpiryAlert"/>
            </onevent>
            <timer value="5"/>
            <p>Waiting</p>
          </card>
        </wml>
        "##;
    engine.load_deck(xml).expect("deck should load");

    let mut unit = Vec::new();
    push_string(&mut unit, "Timer expired");
    unit.push(0x20);
    unit.push(0x05);
    unit.push(0x01); // alert(message)
    unit.push(0x00);
    engine.register_script_unit("timer-dialog.wmlsc".to_string(), unit);
    engine.register_script_entry_point(
        "timer-dialog.wmlsc".to_string(),
        "showExpiryAlert".to_string(),
        0,
    );

    engine
        .handle_key("enter".to_string())
        .expect("fragment nav should start timer");
    engine.clear_trace_entries();
    engine
        .advance_time_ms(500)
        .expect("timer expiry script should succeed");

    assert_eq!(
        engine.last_script_dialog_requests(),
        vec![ScriptDialogRequestLiteral::Alert {
            message: "Timer expired".to_string(),
        }]
    );
    assert_trace_kinds_subsequence(
        &engine,
        &[
            "TIMER_TICK",
            "TIMER_EXPIRE",
            "ACTION_ONTIMER",
            "ACTION_SCRIPT",
            "DIALOG_ALERT",
            "SCRIPT_OK",
        ],
    );
}

#[test]
fn timer_large_single_tick_expires_once_for_host_coarse_clock() {
    let mut engine = WmlEngine::new();
    let xml = r##"
        <wml>
          <card id="home">
            <a href="#timed">To timed</a>
          </card>
          <card id="timed">
            <onevent type="ontimer"><go href="#next"/></onevent>
            <timer value="5"/>
            <p>Timed card</p>
          </card>
          <card id="next"><p>Next</p></card>
        </wml>
        "##;
    engine.load_deck(xml).expect("deck should load");
    engine
        .handle_key("enter".to_string())
        .expect("fragment nav should succeed");
    assert_eq!(engine.active_card_id().expect("active card"), "timed");

    engine
        .advance_time_ms(5_000)
        .expect("coarse tick should expire timer");
    assert_eq!(engine.active_card_id().expect("active card"), "next");
    let expire_count_after_first_tick = engine
        .trace_entries()
        .iter()
        .filter(|entry| entry.kind == "TIMER_EXPIRE")
        .count();
    assert_eq!(expire_count_after_first_tick, 1);

    engine
        .advance_time_ms(5_000)
        .expect("further ticks after expiry should no-op");
    assert_eq!(engine.active_card_id().expect("active card"), "next");
    let expire_count_after_second_tick = engine
        .trace_entries()
        .iter()
        .filter(|entry| entry.kind == "TIMER_EXPIRE")
        .count();
    assert_eq!(expire_count_after_second_tick, 1);
}

#[test]
fn timer_stops_on_card_exit() {
    let mut engine = WmlEngine::new();
    let xml = r##"
        <wml>
          <card id="home">
            <a href="#timed">To timed</a>
          </card>
          <card id="timed">
            <onevent type="ontimer"><go href="#timer-target"/></onevent>
            <timer value="10"/>
            <a href="#manual-next">Manual next</a>
          </card>
          <card id="manual-next"><p>Manual next</p></card>
          <card id="timer-target"><p>Timer target</p></card>
        </wml>
        "##;
    engine.load_deck(xml).expect("deck should load");
    engine
        .handle_key("enter".to_string())
        .expect("home enter should navigate to timed");
    assert_eq!(engine.active_card_id().expect("active card"), "timed");
    engine
        .handle_key("enter".to_string())
        .expect("enter should navigate to manual-next");
    assert_eq!(engine.active_card_id().expect("active card"), "manual-next");

    engine
        .advance_time_ms(5_000)
        .expect("advance with stopped timer should no-op");
    assert_eq!(engine.active_card_id().expect("active card"), "manual-next");
    assert!(
        !engine
            .trace_entries()
            .iter()
            .any(|entry| entry.kind == "ACTION_ONTIMER"
                && entry.active_card_id.as_deref() == Some("timer-target")),
        "timer should not fire after card exit"
    );
}

#[test]
fn named_timer_refresh_persists_and_resumes_remaining_time() {
    let mut engine = WmlEngine::new();
    let xml = r##"
        <wml>
          <card id="home">
            <a href="#timed">To timed</a>
          </card>
          <card id="timed">
            <onevent type="ontimer"><go href="#next"/></onevent>
            <timer name="remaining" value="5"/>
            <do type="accept"><refresh/></do>
            <p>Refresh should resume timer.</p>
          </card>
          <card id="next"><p>Next</p></card>
        </wml>
        "##;
    engine.load_deck(xml).expect("deck should load");
    engine
        .handle_key("enter".to_string())
        .expect("home enter should navigate to timed");
    assert_eq!(engine.active_card_id().expect("active card"), "timed");

    engine.advance_time_ms(300).expect("advance should work");
    engine
        .handle_key("enter".to_string())
        .expect("accept refresh should resume timer");
    assert_eq!(engine.active_card_id().expect("active card"), "timed");
    engine.advance_time_ms(100).expect("advance should work");
    assert_eq!(engine.active_card_id().expect("active card"), "timed");
    engine
        .advance_time_ms(100)
        .expect("remaining timer should expire");
    assert_eq!(engine.active_card_id().expect("active card"), "next");
    assert_trace_kinds_subsequence(
        &engine,
        &[
            "TIMER_START",
            "TIMER_TICK",
            "ACTION_ACCEPT",
            "ACTION_REFRESH",
            "TIMER_PERSIST",
            "TIMER_STOP",
            "TIMER_START",
            "TIMER_TICK",
            "TIMER_TICK",
            "TIMER_EXPIRE",
            "ACTION_ONTIMER",
        ],
    );
}

#[test]
fn navigate_runs_onenterforward_action() {
    let mut engine = WmlEngine::new();
    let xml = r##"
        <wml>
          <card id="home">
            <a href="#mid">To middle</a>
          </card>
          <card id="mid">
            <onevent type="onenterforward">
              <go href="#next"/>
            </onevent>
            <p>Middle</p>
          </card>
          <card id="next">
            <p>Next</p>
          </card>
        </wml>
        "##;
    engine.load_deck(xml).expect("deck should load");

    engine
        .handle_key("enter".to_string())
        .expect("enter should navigate and run onenterforward");
    assert_eq!(engine.active_card_id().expect("active card"), "next");
}

#[test]
fn wml_202_template_do_shadowing_and_noop_masking_cover_all_active_set_cases() {
    let inherited = r##"
        <wml>
          <template><do type="accept" name="primary"><go href="#deck"/></do></template>
          <card id="home"><p>Home</p></card>
          <card id="deck"><p>Deck</p></card>
        </wml>
        "##;
    let mut engine = WmlEngine::new();
    engine.load_deck(inherited).expect("deck should load");
    engine
        .handle_key("enter".to_string())
        .expect("template do should run");
    assert_eq!(engine.active_card_id().expect("active card"), "deck");

    let overridden = r##"
        <wml>
          <template><do type="accept" name="primary"><go href="#deck"/></do></template>
          <card id="home">
            <do type="accept" name="primary"><go href="#card"/></do>
            <p>Home</p>
          </card>
          <card id="deck"><p>Deck</p></card>
          <card id="card"><p>Card</p></card>
        </wml>
        "##;
    let mut engine = WmlEngine::new();
    engine.load_deck(overridden).expect("deck should load");
    engine
        .handle_key("enter".to_string())
        .expect("card do should run");
    assert_eq!(engine.active_card_id().expect("active card"), "card");

    let card_masked = r##"
        <wml>
          <template><do type="accept" name="primary"><go href="#deck"/></do></template>
          <card id="home"><do type="accept" name="primary"><noop/></do><p>Home</p></card>
          <card id="deck"><p>Deck</p></card>
        </wml>
        "##;
    let mut engine = WmlEngine::new();
    engine.load_deck(card_masked).expect("deck should load");
    engine
        .handle_key("enter".to_string())
        .expect("masked enter should be a no-op");
    assert_eq!(engine.active_card_id().expect("active card"), "home");
    assert!(!engine
        .trace_entries()
        .iter()
        .any(|entry| entry.kind == "ACTION_NOOP"));

    let unshadowed_noop = r#"
        <wml>
          <template><do type="accept" name="primary"><noop/></do></template>
          <card id="home"><p>Home</p></card>
        </wml>
        "#;
    let mut engine = WmlEngine::new();
    engine.load_deck(unshadowed_noop).expect("deck should load");
    engine
        .handle_key("enter".to_string())
        .expect("inactive noop should be ignored");
    assert_eq!(engine.active_card_id().expect("active card"), "home");
    assert!(!engine
        .trace_entries()
        .iter()
        .any(|entry| entry.kind == "ACTION_NOOP"));
}

#[test]
fn wml_202_active_do_order_is_card_then_template_document_order() {
    let xml = r##"
        <wml>
          <template>
            <do type="accept" name="template-first"><go href="#template-first"/></do>
            <do type="accept" name="template-second"><go href="#template-second"/></do>
          </template>
          <card id="home">
            <do type="accept" name="card-first"><go href="#card-first"/></do>
            <p>Home</p>
          </card>
          <card id="card-first"><p>Card first</p></card>
          <card id="template-first"><p>Template first</p></card>
          <card id="template-second"><p>Template second</p></card>
        </wml>
        "##;
    let mut engine = WmlEngine::new();
    engine.load_deck(xml).expect("deck should load");

    engine
        .handle_key("enter".to_string())
        .expect("first active accept should run");
    assert_eq!(engine.active_card_id().expect("active card"), "card-first");
}

#[test]
fn wml_202_template_bindings_persist_across_navigation_and_back() {
    let xml = r##"
        <wml>
          <template><do type="accept" name="primary"><go href="#deck"/></do></template>
          <card id="home">
            <do type="accept" name="primary"><go href="#override"/></do>
            <p>Home</p>
          </card>
          <card id="override"><p>Override</p></card>
          <card id="deck"><p>Deck</p></card>
        </wml>
        "##;
    let mut engine = WmlEngine::new();
    engine.load_deck(xml).expect("deck should load");

    engine
        .handle_key("enter".to_string())
        .expect("card override should run");
    assert_eq!(engine.active_card_id().expect("active card"), "override");
    engine
        .handle_key("enter".to_string())
        .expect("template do should run");
    assert_eq!(engine.active_card_id().expect("active card"), "deck");
    assert!(engine.navigate_back());
    assert_eq!(engine.active_card_id().expect("active card"), "override");
    engine
        .handle_key("enter".to_string())
        .expect("template do should still run");
    assert_eq!(engine.active_card_id().expect("active card"), "deck");
}

#[test]
fn wml_202_card_intrinsic_binding_masks_or_overrides_template_binding() {
    let xml = r##"
        <wml>
          <template><onevent type="onenterforward"><go href="#template-target"/></onevent></template>
          <card id="home"><a href="#masked">Masked</a></card>
          <card id="masked"><onevent type="onenterforward"><noop/></onevent><p>Masked</p></card>
          <card id="plain"><p>Plain</p></card>
          <card id="template-target">
            <onevent type="onenterforward"><noop/></onevent>
            <p>Template target</p>
          </card>
        </wml>
        "##;
    let mut engine = WmlEngine::new();
    engine.load_deck(xml).expect("deck should load");

    engine
        .handle_key("enter".to_string())
        .expect("card noop should mask template event");
    assert_eq!(engine.active_card_id().expect("active card"), "masked");
    assert!(!engine
        .trace_entries()
        .iter()
        .any(|entry| entry.kind == "ACTION_NOOP"));

    engine
        .navigate_to_card("plain".to_string())
        .expect("plain card should be addressable");
    assert_eq!(
        engine.active_card_id().expect("active card"),
        "template-target"
    );
}

#[test]
fn wml_202_do_shadowing_uses_effective_name_instead_of_do_type() {
    let xml = r##"
        <wml>
          <template><do type="accept"><go href="#deck"/></do></template>
          <card id="home">
            <do type="options" name="accept"><noop/></do>
            <p>Home</p>
          </card>
          <card id="deck"><p>Deck</p></card>
        </wml>
        "##;
    let mut engine = WmlEngine::new();
    engine.load_deck(xml).expect("deck should load");

    engine
        .handle_key("enter".to_string())
        .expect("effective-name mask should be inactive");
    assert_eq!(engine.active_card_id().expect("active card"), "home");
    assert!(!engine
        .trace_entries()
        .iter()
        .any(|entry| matches!(entry.kind.as_str(), "ACTION_ACCEPT" | "ACTION_NOOP")));
}

#[test]
fn wml_202_card_attribute_overrides_template_onevent_element() {
    let xml = r##"
        <wml>
          <template><onevent type="onenterforward"><go href="#deck"/></onevent></template>
          <card id="home"><a href="#card">Card</a></card>
          <card id="card" onenterforward="#card-target"><p>Card</p></card>
          <card id="card-target" onenterforward="#final"><p>Card target</p></card>
          <card id="deck"><p>Deck</p></card>
          <card id="final"><onevent type="onenterforward"><noop/></onevent><p>Final</p></card>
        </wml>
        "##;
    let mut engine = WmlEngine::new();
    engine.load_deck(xml).expect("deck should load");

    engine
        .handle_key("enter".to_string())
        .expect("card attribute event should override template element event");
    assert_eq!(engine.active_card_id().expect("active card"), "final");
    assert!(!engine
        .trace_entries()
        .iter()
        .any(|entry| entry.kind == "ACTION_FRAGMENT" && entry.detail == "deck"));
}

#[test]
fn wml_202_template_ontimer_binding_applies_to_unshadowed_card() {
    let xml = r##"
        <wml>
          <template><onevent type="ontimer"><go href="#expired"/></onevent></template>
          <card id="home"><timer value="1"/><p>Home</p></card>
          <card id="expired"><p>Expired</p></card>
        </wml>
        "##;
    let mut engine = WmlEngine::new();
    engine.load_deck(xml).expect("deck should load");

    engine
        .advance_time_ms(100)
        .expect("template timer task should run");
    assert_eq!(engine.active_card_id().expect("active card"), "expired");
    assert_trace_kinds_subsequence(
        &engine,
        &[
            "TIMER_START",
            "TIMER_TICK",
            "TIMER_EXPIRE",
            "ACTION_ONTIMER",
        ],
    );
}

#[test]
fn navigate_back_runs_onenterbackward_action() {
    let mut engine = WmlEngine::new();
    let xml = r##"
        <wml>
          <card id="home">
            <a href="#mid">To middle</a>
          </card>
          <card id="mid">
            <onevent type="onenterbackward">
              <go href="#rewind"/>
            </onevent>
            <a href="#next">To next</a>
          </card>
          <card id="next">
            <p>Next</p>
          </card>
          <card id="rewind">
            <p>Rewind</p>
          </card>
        </wml>
        "##;
    engine.load_deck(xml).expect("deck should load");

    engine
        .handle_key("enter".to_string())
        .expect("home enter should navigate to middle");
    engine
        .handle_key("enter".to_string())
        .expect("middle enter should navigate to next");
    assert_eq!(engine.active_card_id().expect("active card"), "next");

    let handled = engine.navigate_back();
    assert!(handled, "back should pop existing history entry");
    assert_eq!(engine.active_card_id().expect("active card"), "rewind");
    let traces = engine.trace_entries();
    assert!(traces.iter().any(|entry| entry.kind == "ACTION_BACK"));
    assert!(traces
        .iter()
        .any(|entry| entry.kind == "ACTION_FRAGMENT" && entry.detail == "rewind"));
}

#[test]
fn navigate_back_runs_onenterbackward_prev_action() {
    let mut engine = WmlEngine::new();
    let xml = r##"
        <wml>
          <card id="home">
            <a href="#mid">To middle</a>
          </card>
          <card id="mid">
            <onevent type="onenterbackward"><prev/></onevent>
            <a href="#next">To next</a>
          </card>
          <card id="next"><p>Next</p></card>
        </wml>
        "##;
    engine.load_deck(xml).expect("deck should load");

    engine
        .handle_key("enter".to_string())
        .expect("home enter should navigate to middle");
    engine
        .handle_key("enter".to_string())
        .expect("middle enter should navigate to next");
    assert_eq!(engine.active_card_id().expect("active card"), "next");

    assert!(engine.navigate_back(), "back should pop next -> mid");
    assert_eq!(
        engine.active_card_id().expect("active card"),
        "home",
        "mid onenterbackward prev should immediately rewind one more entry"
    );
}

#[test]
fn onenterbackward_failure_rolls_back_back_navigation_state() {
    let mut engine = WmlEngine::new();
    let xml = r##"
        <wml>
          <card id="home">
            <a href="#mid">To middle</a>
          </card>
          <card id="mid">
            <onevent type="onenterbackward"><go href="#missing"/></onevent>
            <a href="#next">To next</a>
          </card>
          <card id="next"><p>Next</p></card>
        </wml>
        "##;
    engine.load_deck(xml).expect("deck should load");

    engine
        .handle_key("enter".to_string())
        .expect("home enter should navigate to middle");
    engine
        .handle_key("enter".to_string())
        .expect("middle enter should navigate to next");
    assert_eq!(engine.active_card_id().expect("active card"), "next");
    assert_eq!(engine.nav_stack.len(), 2);

    let handled = engine.navigate_back();
    assert!(handled, "back should report handled when history exists");
    assert_eq!(
        engine.active_card_id().expect("active card"),
        "next",
        "failed onenterbackward action should roll back back-navigation state"
    );
    assert_eq!(engine.nav_stack.len(), 2);
    let traces = engine.trace_entries();
    assert!(traces
        .iter()
        .any(|entry| entry.kind == "ACTION_ONENTERBACKWARD_ERROR"));
}

#[test]
fn navigate_back_runs_onenterbackward_script_action() {
    let mut engine = WmlEngine::new();
    let xml = r##"
        <wml>
          <card id="home">
            <a href="#mid">To middle</a>
          </card>
          <card id="mid">
            <onevent type="onenterbackward">
              <go href="script:nav.wmlsc#main"/>
            </onevent>
            <a href="#next">To next</a>
          </card>
          <card id="next">
            <p>Next</p>
          </card>
          <card id="rewind">
            <p>Rewind</p>
          </card>
        </wml>
        "##;
    engine.load_deck(xml).expect("deck should load");

    let mut unit = Vec::new();
    push_string(&mut unit, "#rewind");
    unit.push(0x20);
    unit.push(0x03);
    unit.push(0x01); // go #rewind
    unit.push(0x00); // halt
    register_legacy_script_fixture(&mut engine, "nav.wmlsc", unit);

    engine
        .handle_key("enter".to_string())
        .expect("home enter should navigate to middle");
    engine
        .handle_key("enter".to_string())
        .expect("middle enter should navigate to next");
    assert_eq!(engine.active_card_id().expect("active card"), "next");

    let handled = engine.navigate_back();
    assert!(handled, "back should pop existing history entry");
    assert_eq!(engine.active_card_id().expect("active card"), "rewind");
    assert_eq!(engine.last_script_execution_ok(), Some(true));
    assert_eq!(engine.last_script_execution_trap(), None);
    let traces = engine.trace_entries();
    assert!(traces
        .iter()
        .any(|entry| entry.kind == "ACTION_SCRIPT" && entry.detail == "nav.wmlsc#main"));
    assert!(traces.iter().any(
        |entry| entry.kind == "SCRIPT_OK" && entry.active_card_id.as_deref() == Some("rewind")
    ));
}

#[test]
fn navigate_back_onenterbackward_script_navigation_last_call_wins() {
    let mut engine = WmlEngine::new();
    let xml = r##"
        <wml>
          <card id="home">
            <a href="#mid-go-prev">Flow A</a>
            <a href="#mid-prev-go">Flow B</a>
          </card>
          <card id="mid-go-prev">
            <onevent type="onenterbackward">
              <go href="script:nav.wmlsc#goThenPrev"/>
            </onevent>
            <a href="#next-a">To next-a</a>
          </card>
          <card id="mid-prev-go">
            <onevent type="onenterbackward">
              <go href="script:nav.wmlsc#prevThenGo"/>
            </onevent>
            <a href="#next-b">To next-b</a>
          </card>
          <card id="next-a"><p>Next A</p></card>
          <card id="next-b"><p>Next B</p></card>
          <card id="rewind"><p>Rewind</p></card>
        </wml>
        "##;
    engine.load_deck(xml).expect("deck should load");

    let mut unit = Vec::new();
    let go_then_prev_pc = unit.len();
    push_string(&mut unit, "#rewind");
    unit.push(0x20);
    unit.push(0x03);
    unit.push(0x01); // go #rewind
    unit.push(0x20);
    unit.push(0x04);
    unit.push(0x00); // prev
    unit.push(0x00); // halt
    let prev_then_go_pc = unit.len();
    unit.push(0x20);
    unit.push(0x04);
    unit.push(0x00); // prev
    push_string(&mut unit, "#rewind");
    unit.push(0x20);
    unit.push(0x03);
    unit.push(0x01); // go #rewind
    unit.push(0x00); // halt
    engine.register_script_unit("nav.wmlsc".to_string(), unit);
    engine.register_script_entry_point(
        "nav.wmlsc".to_string(),
        "goThenPrev".to_string(),
        go_then_prev_pc,
    );
    engine.register_script_entry_point(
        "nav.wmlsc".to_string(),
        "prevThenGo".to_string(),
        prev_then_go_pc,
    );

    engine
        .handle_key("enter".to_string())
        .expect("flow A should enter mid-go-prev");
    engine
        .handle_key("enter".to_string())
        .expect("flow A should enter next-a");
    assert_eq!(engine.active_card_id().expect("active card"), "next-a");
    assert!(engine.navigate_back(), "flow A back should be handled");
    assert_eq!(
        engine.active_card_id().expect("active card"),
        "home",
        "goThenPrev should resolve to prev at invocation boundary"
    );

    engine
        .handle_key("down".to_string())
        .expect("move focus to flow B link");
    engine
        .handle_key("enter".to_string())
        .expect("flow B should enter mid-prev-go");
    engine
        .handle_key("enter".to_string())
        .expect("flow B should enter next-b");
    assert_eq!(engine.active_card_id().expect("active card"), "next-b");
    assert!(engine.navigate_back(), "flow B back should be handled");
    assert_eq!(
        engine.active_card_id().expect("active card"),
        "rewind",
        "prevThenGo should resolve to go at invocation boundary"
    );
}

#[test]
fn navigate_back_restores_previous_card() {
    let mut engine = WmlEngine::new();
    let xml = r##"
        <wml>
          <card id="home">
            <a href="#next">Next</a>
          </card>
          <card id="next">
            <p>Next</p>
          </card>
        </wml>
        "##;
    engine.load_deck(xml).expect("deck should load");
    engine
        .handle_key("enter".to_string())
        .expect("enter should navigate");
    assert_eq!(engine.active_card_id().expect("active card"), "next");

    let handled = engine.navigate_back();
    assert!(handled, "back should pop existing history entry");
    assert_eq!(engine.active_card_id().expect("active card"), "home");
    assert_eq!(engine.focused_link_index(), 0);
}

#[test]
fn navigate_back_returns_false_when_history_empty() {
    let mut engine = WmlEngine::new();
    engine
        .load_deck(
            r#"
        <wml>
          <card id="home"><p>Home</p></card>
        </wml>
        "#,
        )
        .expect("deck should load");

    let handled = engine.navigate_back();
    assert!(!handled, "back should report false with empty history");
    assert_eq!(engine.active_card_id().expect("active card"), "home");
}

#[test]
fn onenterforward_cycle_is_bounded_instead_of_overflowing_the_stack() {
    // Regression test for the unbounded navigation recursion bug: a 2-card
    // deck whose onenterforward actions target each other must trap with a
    // typed error at the nav-dispatch-depth guard, not recurse until the
    // native or WASM stack overflows.
    let mut engine = WmlEngine::new();
    let xml = r##"
        <wml>
          <card id="home">
            <a href="#a">Start</a>
          </card>
          <card id="a">
            <onevent type="onenterforward"><go href="#b"/></onevent>
            <p>A</p>
          </card>
          <card id="b">
            <onevent type="onenterforward"><go href="#a"/></onevent>
            <p>B</p>
          </card>
        </wml>
        "##;
    engine.load_deck(xml).expect("deck should load");

    let err = engine
        .handle_key("enter".to_string())
        .expect_err("cyclic onenterforward navigation must be bounded, not overflow the stack");
    assert!(
        err.contains("dispatch depth exceeded"),
        "unexpected error message: {err}"
    );

    // Deterministic failure semantics: every recursive frame rolled back its
    // own state, so the engine ends up back on the last successfully-entered
    // card (the pre-navigation state), not stuck mid-cycle.
    assert_eq!(engine.active_card_id().expect("active card"), "home");
    assert!(engine.nav_stack.is_empty());

    let traces = engine.trace_entries();
    assert!(
        traces
            .iter()
            .any(|entry| entry.kind == "NAV_DEPTH_EXCEEDED"),
        "expected a NAV_DEPTH_EXCEEDED trace entry, got: {traces:?}"
    );

    // The engine must remain usable after the bounded failure.
    engine
        .render()
        .expect("engine should remain usable after a bounded navigation cycle");
}

#[test]
fn onenterbackward_prev_cascade_is_bounded_instead_of_overflowing_the_stack() {
    // Regression test for the same unbounded-recursion class reached via
    // navigate_back_internal: a card whose onenterbackward is <prev/> can
    // recursively trigger further backward navigation. Build a deep forward
    // history where every card's onenterbackward is <prev/>, then trigger a
    // single navigate_back() and confirm the shared nav-dispatch-depth guard
    // bounds the cascade instead of recursing through the whole history.
    let mut engine = WmlEngine::new();
    let card_count = 12usize;
    let mut xml = String::from("<wml><card id=\"card0\"><a href=\"#card1\">Next</a></card>");
    for i in 1..card_count {
        let next = i + 1;
        if next < card_count {
            xml.push_str(&format!(
                "<card id=\"card{i}\"><onevent type=\"onenterbackward\"><prev/></onevent><a href=\"#card{next}\">Next</a></card>"
            ));
        } else {
            xml.push_str(&format!(
                "<card id=\"card{i}\"><onevent type=\"onenterbackward\"><prev/></onevent><p>Last</p></card>"
            ));
        }
    }
    xml.push_str("</wml>");
    engine.load_deck(&xml).expect("deck should load");

    for step in 0..card_count - 1 {
        engine
            .handle_key("enter".to_string())
            .unwrap_or_else(|err| panic!("enter should navigate forward at step {step}: {err}"));
    }
    assert_eq!(
        engine.active_card_id().expect("active card"),
        format!("card{}", card_count - 1)
    );
    let stack_len_before = engine.nav_stack.len();

    let handled = engine.navigate_back();
    assert!(
        handled,
        "back should still report handled once the cascade is bounded"
    );

    // The guard must have stopped the cascade before it unwound the whole
    // history stack: some entries remain unpopped.
    assert!(
        engine.nav_stack.len() < stack_len_before,
        "at least one back-navigation must have happened before the guard tripped"
    );
    assert_ne!(
        engine.active_card_id().expect("active card"),
        "card0",
        "the cascade must not have fully unwound to the start of history"
    );

    let traces = engine.trace_entries();
    assert!(
        traces
            .iter()
            .any(|entry| entry.kind == "NAV_DEPTH_EXCEEDED"),
        "expected the cascading prev chain to trip the nav-dispatch-depth guard"
    );

    // The engine must remain usable after the bounded cascade.
    engine
        .render()
        .expect("engine should remain usable after a bounded back-navigation cascade");
}

const HOSTED_REGISTER_DECK: &str = r##"<wml><card id="register" title="Register" newcontext="false" ordered="true"><p align="left">Create account for demo login.</p><p align="left">User: <input name="username" value="" title="User" format="*M" emptyok="false" type="text"/></p><p align="left">PIN: <input name="pin" type="password" title="PIN" format="*N" maxlength="6" emptyok="false"/></p><do type="accept" label="Create" optional="false"><go method="post" href="/register" sendreferer="false" enctype="application/x-www-form-urlencoded"><postfield name="username" value="$(username)"/><postfield name="pin" value="$(pin)"/></go></do></card></wml>"##;

fn hosted_register_payload(submit: impl Fn(&mut WmlEngine)) -> Option<String> {
    let mut engine = WmlEngine::new();
    engine
        .load_deck_context(
            HOSTED_REGISTER_DECK,
            "wap://forms.wap.shrimpworks.dev/register",
            "text/vnd.wap.wml",
            None,
        )
        .expect("deck should load");
    engine.begin_focused_input_edit().expect("begin user edit");
    assert!(engine.set_focused_input_edit_draft("hello".to_string()));
    engine
        .handle_key("down".to_string())
        .expect("down commits user");
    engine.begin_focused_input_edit().expect("begin pin edit");
    assert!(engine.set_focused_input_edit_draft("1234".to_string()));
    submit(&mut engine);
    engine
        .external_navigation_request_policy()
        .and_then(|p| p.post_context)
        .and_then(|c| c.payload)
}

#[test]
fn hosted_register_enter_while_pin_editing_posts_both_fields() {
    let payload = hosted_register_payload(|e| {
        e.handle_key("enter".to_string()).expect("enter");
    });
    assert_eq!(payload.as_deref(), Some("username=hello&pin=1234"));
}

#[test]
fn hosted_register_activate_action_while_pin_editing_posts_both_fields() {
    let payload = hosted_register_payload(|e| {
        let frame = e.render_frame().expect("frame");
        e.handle_input(crate::EngineInputEvent::ActivateAction {
            frame_id: frame.frame_id,
            action_id: "do:accept".to_string(),
        })
        .expect("activate");
    });
    assert_eq!(payload.as_deref(), Some("username=hello&pin=1234"));
}

#[test]
fn hosted_register_post_to_own_deck_url_is_same_deck_without_no_cache() {
    // Kannel's WML compiler drops `cache-control`, so a form that POSTs to the URL it was
    // loaded from reaches the transport flagged same-deck with no reload intent; transport
    // then (correctly, per WML UA-RQ-004) omits the postfields. Origins must post elsewhere.
    let mut engine = WmlEngine::new();
    engine
        .load_deck_context(
            HOSTED_REGISTER_DECK,
            "wap://forms.wap.shrimpworks.dev/register",
            "text/vnd.wap.wml",
            None,
        )
        .expect("deck should load");
    engine.begin_focused_input_edit().expect("begin edit");
    assert!(engine.set_focused_input_edit_draft("hello".to_string()));
    engine.handle_key("enter".to_string()).expect("commit");
    engine.handle_key("down".to_string()).expect("down");
    engine.begin_focused_input_edit().expect("begin pin edit");
    assert!(engine.set_focused_input_edit_draft("1234".to_string()));
    engine.handle_key("enter".to_string()).expect("submit");
    let policy = engine.external_navigation_request_policy().expect("policy");
    assert_eq!(policy.cache_control, None);
    assert!(policy.request_intent.expect("intent").same_deck);
}
