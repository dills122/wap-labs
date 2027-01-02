use crate::layout::flow_layout::table_column_starts;
use crate::nav::scroll::Travel;
use crate::runtime::card::{link_label_fallback, CardGoRequest};
use crate::runtime::node::{InlineContext, InlineNode, Node, ParagraphMode};
use crate::runtime::variable::{
    checked_insert as checked_insert_var, evaluate as evaluate_variable, SubstitutionContext,
};
use crate::*;

mod debug;
mod navigation;
mod node_lookup;
mod script_effects;
mod timers;
mod trace;
mod viewport;

#[cfg(test)]
pub(crate) use navigation::{parse_script_href, ParsedScriptRef};

pub(crate) struct RuntimeLayoutCard<'a> {
    pub(crate) id: String,
    pub(crate) nodes: Vec<Node>,
    pub(crate) vars: &'a HashMap<String, String>,
}

impl WmlEngine {
    pub(crate) fn execute_script_unit_internal(&self, bytes: &[u8]) -> ScriptExecutionOutcome {
        let decoded_unit = match decode_compilation_unit(bytes) {
            Ok(unit) => unit,
            Err(err) => {
                return ScriptExecutionOutcome::fatal(
                    format_decode_error(err),
                    ScriptErrorCategoryLiteral::Integrity,
                );
            }
        };

        let vm = Vm::default();
        match vm.execute(&decoded_unit) {
            Ok(result) => ScriptExecutionOutcome::ok(
                script_value_to_literal(result),
                ScriptNavigationIntentLiteral::None,
                false,
            ),
            Err(trap) => classify_vm_trap_outcome(trap, ScriptNavigationIntentLiteral::None, false),
        }
    }

    pub(crate) fn execute_script_ref_internal(
        &mut self,
        src: &str,
        function_name: &str,
    ) -> ScriptExecutionOutcome {
        self.execute_script_ref_call_internal(src, function_name, &[])
    }

    pub(crate) fn execute_script_ref_call_internal(
        &mut self,
        src: &str,
        function_name: &str,
        args: &[ScriptValue],
    ) -> ScriptExecutionOutcome {
        if self.debug_recorder.is_some() {
            self.debug_emit(EngineDebugEventPayload::ScriptInvoke {
                source: crate::engine_debug_recorder::sanitize_url(src),
                function_name: self.debug_safe_function_name(function_name),
            });
        }
        let outcome = self.execute_script_ref_call_uninstrumented(src, function_name, args);
        if outcome.trap.is_some() && self.debug_recorder.is_some() {
            self.debug_emit(EngineDebugEventPayload::ScriptTrap {
                source: crate::engine_debug_recorder::sanitize_url(src),
                function_name: self.debug_safe_function_name(function_name),
                detail: EngineDebugValue::Omitted {
                    reason: EngineDebugRedactionReason::Policy,
                },
            });
        }
        outcome
    }

    fn execute_script_ref_call_uninstrumented(
        &mut self,
        src: &str,
        function_name: &str,
        args: &[ScriptValue],
    ) -> ScriptExecutionOutcome {
        let Some(bytes) = self.script_units.get(src) else {
            return ScriptExecutionOutcome::fatal(
                format!("loader: script unit not registered ({src})"),
                ScriptErrorCategoryLiteral::HostBinding,
            );
        };

        if !self.script_entrypoints.contains_key(src) {
            return self.execute_wap_script_ref_call(bytes, src, function_name, args);
        }

        let decoded_unit = match decode_compilation_unit(bytes) {
            Ok(unit) => unit,
            Err(err) => {
                return ScriptExecutionOutcome::fatal(
                    format_decode_error(err),
                    ScriptErrorCategoryLiteral::Integrity,
                );
            }
        };

        let Some(entry_pc) = self
            .script_entrypoints
            .get(src)
            .and_then(|entrypoints| entrypoints.get(function_name))
        else {
            return ScriptExecutionOutcome::fatal(
                format!("loader: function entry point not registered ({src}#{function_name})"),
                ScriptErrorCategoryLiteral::HostBinding,
            );
        };
        let entry_pc = *entry_pc;

        self.pending_script_effects = ScriptRuntimeEffects::default();
        let active_card_id = self.active_card_id().ok();
        let mut host = WmlBrowserHost::new(
            &mut self.vars,
            &mut self.pending_script_effects,
            crate::wavescript::stdlib::wmlbrowser::WmlBrowserContext {
                base_url: Some(self.base_url.clone()),
                active_card_id,
            },
        );
        let vm = Vm::default();
        match vm.execute_from_pc_with_locals_and_host(
            &decoded_unit,
            entry_pc,
            args.to_vec(),
            &mut host,
        ) {
            Ok(result) => ScriptExecutionOutcome::ok(
                script_value_to_literal(result),
                script_nav_intent_to_literal(self.pending_script_effects.navigation_intent()),
                self.pending_script_effects.requires_refresh(),
            ),
            Err(trap) => classify_vm_trap_outcome(
                trap,
                script_nav_intent_to_literal(self.pending_script_effects.navigation_intent()),
                self.pending_script_effects.requires_refresh(),
            ),
        }
    }

    fn execute_wap_script_ref_call(
        &self,
        bytes: &[u8],
        src: &str,
        function_name: &str,
        args: &[ScriptValue],
    ) -> ScriptExecutionOutcome {
        let unit = match decode_wap_compilation_unit(bytes) {
            Ok(unit) => unit,
            Err(error) => {
                let category = if error.is_resource_exhaustion() {
                    ScriptErrorCategoryLiteral::Resource
                } else {
                    ScriptErrorCategoryLiteral::Integrity
                };
                return ScriptExecutionOutcome::fatal(format!("wap decode: {error}"), category);
            }
        };

        match execute_named_function(&unit, function_name, args) {
            Ok(result) => ScriptExecutionOutcome::ok(
                script_value_to_literal(result),
                ScriptNavigationIntentLiteral::None,
                false,
            ),
            Err(WapRuntimeError::ExternalFunctionNotFound { function_name }) => {
                ScriptExecutionOutcome::fatal(
                    format!("wap runtime: external function not found ({src}#{function_name})"),
                    ScriptErrorCategoryLiteral::HostBinding,
                )
            }
            Err(WapRuntimeError::InvalidArgumentCount {
                function,
                expected,
                actual,
            }) => ScriptExecutionOutcome::fatal(
                format!(
                    "wap runtime: invalid argument count for function {function} (expected={expected}, actual={actual})"
                ),
                ScriptErrorCategoryLiteral::Integrity,
            ),
            Err(WapRuntimeError::UnsupportedExecutionOpcode {
                function,
                pc,
                opcode,
            }) => ScriptExecutionOutcome::fatal(
                format!(
                    "wap runtime: unsupported execution opcode 0x{opcode:02x} in function {function} at pc={pc}"
                ),
                ScriptErrorCategoryLiteral::HostBinding,
            ),
            Err(WapRuntimeError::InvalidFunctionIndex { index }) => {
                ScriptExecutionOutcome::fatal(
                    format!("wap runtime: invalid function index {index}"),
                    ScriptErrorCategoryLiteral::Integrity,
                )
            }
            Err(error) => {
                let category = if error.is_resource_exhaustion() {
                    ScriptErrorCategoryLiteral::Resource
                } else {
                    ScriptErrorCategoryLiteral::Integrity
                };
                ScriptExecutionOutcome::fatal(format!("wap runtime: {error}"), category)
            }
        }
    }

    pub(crate) fn invoke_script_ref_internal(
        &mut self,
        src: &str,
        function_name: &str,
        args: &[ScriptValue],
    ) -> Result<ScriptInvocationOutcome, String> {
        let outcome = self.execute_script_ref_call_internal(src, function_name, args);
        self.last_script_outcome = Some(outcome.clone());

        if outcome.invocation_aborted {
            self.pending_script_effects = ScriptRuntimeEffects::default();
            self.last_script_dialog_requests.clear();
            self.last_script_timer_requests.clear();
            return Err(outcome
                .trap
                .unwrap_or_else(|| "script invocation failed".to_string()));
        }

        if let Err(message) = self.apply_pending_script_effects() {
            // The script's own execution succeeded, but the navigation it
            // requested (e.g. `WMLBrowser.go("#missing")`) failed. The outcome
            // recorded above still reflects the script's success and must be
            // overwritten, or `lastScriptExecutionOk()`/error-class queries
            // would contradict the `Err` this function is about to return.
            self.last_script_outcome = Some(ScriptExecutionOutcome::fatal(
                message.clone(),
                ScriptErrorCategoryLiteral::HostBinding,
            ));
            return Err(message);
        }
        Ok(ScriptInvocationOutcome::from_execution(&outcome))
    }

    pub(crate) fn handle_key_internal(&mut self, key: &str) -> Result<(), String> {
        self.push_trace("KEY", format!("key={key}"));
        // Use authored targets for dispatch. Labels and viewport wrapping are
        // presentation concerns, and authored hrefs must be evaluated once.
        let target_total = FocusTarget::in_card(self.active_card_internal()?).count();
        let accept_action = self.active_do_action_internal("accept")?;
        self.focused_link_idx = clamp_focus(self.focused_link_idx, target_total);

        match key {
            "up" | "down" => {
                let (travel, delta) = if key == "up" {
                    (Travel::Up, -1)
                } else {
                    (Travel::Down, 1)
                };
                if self.active_select_edit.is_some() {
                    self.move_focused_select_edit(delta);
                    return Ok(());
                }
                if self.active_input_edit.is_some() {
                    self.commit_focused_input_edit_internal()?;
                }
                self.step_focus_or_scroll(travel, target_total);
            }
            "enter" => {
                if target_total == 0 {
                    if let Some(action) = accept_action {
                        self.execute_accept(&action, None)?;
                    }
                    return Ok(());
                }
                // Never act on an item the user cannot see. OK shows it first.
                if !self.focused_item_is_visible() {
                    self.show_focused_item(Travel::Down);
                    return Ok(());
                }
                let target = FocusTarget::in_card(self.active_card_internal()?)
                    .nth(self.focused_link_idx)
                    .ok_or_else(|| "Focused target index out of range".to_string())?;
                match target {
                    FocusTarget::Input { name, .. } => {
                        let name = name.to_owned();
                        self.active_select_edit = None;
                        self.push_trace("ACTION_INPUT", name);
                        if let Some(action) = accept_action {
                            self.execute_accept(&action, None)?;
                        } else if self.active_input_edit.is_some() {
                            self.commit_focused_input_edit_internal()?;
                        } else {
                            self.begin_focused_input_edit_internal()?;
                        }
                        return Ok(());
                    }
                    FocusTarget::Select(name) => {
                        let name = name.to_owned();
                        self.cancel_active_input_edit_with_debug();
                        self.push_trace("ACTION_SELECT", name);
                        if self.active_select_edit.is_some() {
                            self.commit_focused_select_edit_internal()?;
                        } else {
                            self.begin_focused_select_edit_internal()?;
                        }
                        return Ok(());
                    }
                    FocusTarget::Anchor(action) => {
                        let action = action.clone();
                        self.cancel_active_input_edit_with_debug();
                        self.active_select_edit = None;
                        // A plain Go uses the exact shorthand link dispatch, including
                        // its script extension and request defaults.
                        match &action {
                            CardTaskAction::Go { href, request }
                                if *request == CardGoRequest::default() =>
                            {
                                self.execute_action_href(href)?;
                            }
                            _ => self.execute_card_task_action(&action)?,
                        }
                    }
                    FocusTarget::Link(href) => {
                        let href = href.to_owned();
                        self.cancel_active_input_edit_with_debug();
                        self.active_select_edit = None;
                        self.execute_action_href(&href)?;
                    }
                }
            }
            _ => {}
        }

        Ok(())
    }

    /// Open the focused field when its current value is not allowed, so that an
    /// accept task rejects it exactly as it rejects an invalid draft. Valid
    /// untouched controls and their variables are left alone.
    fn open_invalid_focused_input(&mut self) -> Result<(), String> {
        if self.active_input_edit.is_some() {
            return Ok(());
        }
        let Some((control_id, _)) = self.focused_input_internal()? else {
            return Ok(());
        };
        let needs_correction = node_lookup::find_input(self.active_card_internal()?, &control_id)
            .is_some_and(|input| !input_value_is_valid(input.mask, input.empty_ok, input.value));
        if needs_correction {
            self.begin_focused_input_edit_internal()?;
        }
        Ok(())
    }

    pub(crate) fn begin_focused_input_edit_internal(&mut self) -> Result<bool, String> {
        let Some((control_id, input_name)) = self.focused_input_internal()? else {
            return Ok(false);
        };
        let current = self
            .input_value_on_active_card(&control_id)
            .unwrap_or_default();
        self.active_select_edit = None;
        let debug_reason = self
            .debug_recorder
            .is_some()
            .then(|| self.debug_input_reason(&control_id, &input_name))
            .flatten();
        self.active_input_edit = Some(InputEditState {
            control_id,
            input_name: input_name.clone(),
            original_value: current.clone(),
            draft_value: current,
        });
        if let Some(reason) = debug_reason {
            self.debug_mark_variable(input_name.clone(), reason);
        }
        self.debug_emit_lazy(|| EngineDebugEventPayload::InputEditStart {
            name: input_name.clone(),
        });
        self.push_trace("INPUT_EDIT_START", input_name);
        self.show_focused_item(Travel::Up);
        Ok(true)
    }

    /// Whether committing the open draft would fail the input check.
    fn open_draft_is_refused(&self) -> bool {
        self.active_input_edit.as_ref().is_some_and(|edit| {
            self.input_constraints_on_active_card(&edit.control_id)
                .is_some_and(|(mask, empty_ok)| {
                    !input_value_is_valid(&mask, empty_ok, &edit.draft_value)
                })
        })
    }

    pub(crate) fn commit_focused_input_edit_internal(&mut self) -> Result<bool, String> {
        let Some(edit) = self.active_input_edit.clone() else {
            return Ok(false);
        };
        let Some((mask, empty_ok)) = self.input_constraints_on_active_card(&edit.control_id) else {
            return Ok(false);
        };
        if let Some(rejection) = input_rejection(&mask, empty_ok, &edit.draft_value) {
            let reason = match rejection {
                InputRejection::Empty => "empty value is not allowed",
                InputRejection::Format => {
                    self.last_runtime_failure = Some(RuntimeFailure::input_format_rejected());
                    "value does not conform to format mask"
                }
            };
            let error = format!("Input '{}' rejected: {reason}", edit.input_name);
            self.push_trace("INPUT_EDIT_REJECT", edit.input_name);
            self.show_focused_item(Travel::Up);
            return Err(error);
        }
        let committed = self.set_input_value_on_active_card(&edit.control_id, &edit.draft_value)?;
        if !committed {
            return Ok(false);
        }
        self.set_var(edit.input_name.clone(), edit.draft_value.clone());
        if self.debug_recorder.is_some() {
            let reason = self.debug_input_reason(&edit.control_id, &edit.input_name);
            if let Some(reason) = reason.clone() {
                self.debug_mark_variable(edit.input_name.clone(), reason);
            }
            self.debug_emit(EngineDebugEventPayload::InputEditCommit {
                name: edit.input_name.clone(),
                value: crate::engine_debug_recorder::sanitize_text(&edit.draft_value, reason),
            });
        }
        self.active_input_edit = None;
        self.push_trace("INPUT_EDIT_COMMIT", edit.input_name);
        Ok(true)
    }

    pub(crate) fn initialize_controls_on_active_card(&mut self) -> Result<(), String> {
        let (deck, vars) = (&mut self.deck, &mut self.vars);
        let card = deck
            .as_mut()
            .and_then(|deck| deck.cards.get_mut(self.active_card_idx))
            .ok_or_else(|| "Active card not found".to_string())?;

        for control in node_lookup::controls_mut(card) {
            match control {
                node_lookup::ControlMut::Input(input) => {
                    let valid_existing = vars.get(input.name).cloned().filter(|candidate| {
                        input_value_is_valid(input.mask, input.empty_ok, candidate)
                    });
                    let initial_value = if let Some(existing) = valid_existing {
                        Some(existing)
                    } else {
                        vars.remove(input.name);
                        input
                            .default_value
                            .as_deref()
                            .map(|candidate| evaluate_vdata(candidate, vars))
                            .transpose()?
                            .filter(|candidate| {
                                input_value_is_valid(input.mask, input.empty_ok, candidate)
                            })
                    };

                    if let Some(initial_value) = initial_value {
                        checked_insert_var(vars, input.name.to_string(), initial_value.clone())?;
                        *input.value = initial_value;
                    } else {
                        vars.remove(input.name);
                        input.value.clear();
                    }
                }
                node_lookup::ControlMut::Select(select) => {
                    *select.selected_indices = initial_select_indices(
                        select.name,
                        select.iname,
                        select.default_value,
                        select.default_index_value,
                        select.multiple,
                        select.options,
                        vars,
                    )?;
                    sync_select_variables(
                        vars,
                        select.name,
                        select.iname,
                        select.multiple,
                        select.options,
                        select.selected_indices,
                    )?;
                }
            }
        }
        Ok(())
    }

    pub(crate) fn begin_focused_select_edit_internal(&mut self) -> Result<bool, String> {
        let Some(select_name) = self.focused_select_name_internal()? else {
            return Ok(false);
        };
        let Some(current_index) = self.select_selected_index_on_active_card(&select_name) else {
            return Ok(false);
        };
        if !self.focused_item_is_visible() {
            return Ok(false);
        }
        self.cancel_active_input_edit_with_debug();
        self.active_select_edit = Some(SelectEditState {
            select_name: select_name.clone(),
            draft_index: current_index,
        });
        self.push_trace("SELECT_EDIT_START", select_name);
        Ok(true)
    }

    pub(crate) fn commit_focused_select_edit_internal(&mut self) -> Result<bool, String> {
        let Some(edit) = self.active_select_edit.clone() else {
            return Ok(false);
        };
        let Some((multiple, mut selected_indices, onpick)) =
            self.select_state_on_active_card(&edit.select_name, edit.draft_index)
        else {
            return Ok(false);
        };
        if multiple {
            if let Some(position) = selected_indices
                .iter()
                .position(|index| *index == edit.draft_index)
            {
                selected_indices.remove(position);
            } else {
                selected_indices.push(edit.draft_index);
            }
        } else {
            selected_indices.clear();
            selected_indices.push(edit.draft_index);
        }
        let committed =
            self.set_select_selected_indices_on_active_card(&edit.select_name, &selected_indices)?;
        if !committed {
            return Ok(false);
        }
        self.sync_select_variables_on_active_card(&edit.select_name)?;
        self.active_select_edit = None;
        self.push_trace("SELECT_EDIT_COMMIT", edit.select_name.clone());
        if let Some(onpick) = onpick {
            let (base_action, _) = onpick.base_and_set_vars();
            let detail = match base_action {
                CardTaskAction::Go { href, .. } => href.clone(),
                CardTaskAction::Prev => "prev".to_string(),
                CardTaskAction::Refresh => "refresh".to_string(),
                CardTaskAction::Noop => "noop".to_string(),
                CardTaskAction::WithSetVars { .. } => {
                    unreachable!("base_and_set_vars unwraps the setvar wrapper")
                }
            };
            self.push_trace("ACTION_ONPICK", detail);
            self.execute_card_task_action(&onpick)?;
        }
        Ok(true)
    }

    fn focused_target_internal(&self) -> Result<Option<FocusTarget<'_>>, String> {
        let targets: Vec<_> = FocusTarget::in_card(self.active_card_internal()?).collect();
        let focus = clamp_focus(self.focused_link_idx, targets.len());
        Ok(targets.into_iter().nth(focus))
    }

    fn focused_input_internal(&self) -> Result<Option<(String, String)>, String> {
        match self.focused_target_internal()? {
            Some(FocusTarget::Input { control_id, name }) => {
                Ok(Some((control_id.to_owned(), name.to_owned())))
            }
            _ => Ok(None),
        }
    }

    fn focused_select_name_internal(&self) -> Result<Option<String>, String> {
        match self.focused_target_internal()? {
            Some(FocusTarget::Select(name)) => Ok(Some(name.to_owned())),
            _ => Ok(None),
        }
    }

    fn input_value_on_active_card(&self, control_id: &str) -> Option<String> {
        let card = self.active_card_internal().ok()?;
        node_lookup::find_input(card, control_id).map(|input| input.value.to_string())
    }

    fn input_value_for_name_on_active_card(&self, name: &str) -> Option<String> {
        let card = self.active_card_internal().ok()?;
        node_lookup::find_input_by_name(card, name).map(|input| input.value.to_string())
    }

    fn set_input_value_on_active_card(
        &mut self,
        control_id: &str,
        value: &str,
    ) -> Result<bool, String> {
        let card = self.active_card_internal_mut()?;
        let Some(input) = node_lookup::find_input_mut(card, control_id) else {
            return Ok(false);
        };
        *input.value = value.to_string();
        Ok(true)
    }

    pub(crate) fn apply_input_value_to_card(
        &self,
        card: &mut runtime::card::Card,
        control_id: &str,
        value: &str,
    ) {
        if let Some(input) = node_lookup::find_input_mut(card, control_id) {
            *input.value = value.to_string();
        }
    }

    pub(crate) fn select_selected_index_on_active_card(&self, select_name: &str) -> Option<usize> {
        let card = self.active_card_internal().ok()?;
        node_lookup::find_select(card, select_name).and_then(|select| {
            select
                .selected_indices
                .first()
                .copied()
                .or_else(|| (!select.options.is_empty()).then_some(0))
        })
    }

    pub(crate) fn select_option_count_on_active_card(&self, select_name: &str) -> Option<usize> {
        let card = self.active_card_internal().ok()?;
        node_lookup::find_select(card, select_name).map(|select| select.options.len())
    }

    pub(crate) fn select_value_on_active_card(
        &self,
        select_name: &str,
        selected_index: usize,
    ) -> Option<String> {
        let card = self.active_card_internal().ok()?;
        node_lookup::find_select(card, select_name)?
            .options
            .get(selected_index)
            .and_then(|option| evaluate_vdata(&option.value, &self.vars).ok())
    }

    pub(crate) fn set_select_selected_indices_on_active_card(
        &mut self,
        select_name: &str,
        selected_indices: &[usize],
    ) -> Result<bool, String> {
        let card = self.active_card_internal_mut()?;
        for select in node_lookup::selects_with_control_id_mut(card, select_name) {
            if selected_indices
                .iter()
                .all(|index| *index < select.options.len())
            {
                *select.selected_indices = selected_indices.to_vec();
                return Ok(true);
            }
        }
        Ok(false)
    }

    pub(crate) fn apply_select_index_to_card(
        &self,
        card: &mut runtime::card::Card,
        select_name: &str,
        selected_index: usize,
    ) {
        for select in node_lookup::selects_with_control_id_mut(card, select_name) {
            if !select.multiple && selected_index < select.options.len() {
                select.selected_indices.clear();
                select.selected_indices.push(selected_index);
                return;
            }
        }
    }

    fn select_state_on_active_card(
        &self,
        select_name: &str,
        selected_index: usize,
    ) -> Option<(bool, Vec<usize>, Option<CardTaskAction>)> {
        let card = self.active_card_internal().ok()?;
        let select = node_lookup::find_select(card, select_name)?;
        let option = select.options.get(selected_index)?;
        Some((
            select.multiple,
            select.selected_indices.to_vec(),
            option.onpick.clone(),
        ))
    }

    pub(crate) fn sync_select_variables_on_active_card(
        &mut self,
        select_name: &str,
    ) -> Result<(), String> {
        let (deck, vars) = (&self.deck, &mut self.vars);
        let card = deck
            .as_ref()
            .and_then(|deck| deck.cards.get(self.active_card_idx))
            .ok_or_else(|| "Active card not found".to_string())?;
        let Some(select) = node_lookup::find_select(card, select_name) else {
            return Err(format!("Select '{select_name}' not found"));
        };
        sync_select_variables(
            vars,
            select.name,
            select.iname,
            select.multiple,
            select.options,
            select.selected_indices,
        )?;
        Ok(())
    }

    pub(crate) fn sync_all_select_variables_on_active_card(&mut self) -> Result<(), String> {
        let (deck, vars) = (&self.deck, &mut self.vars);
        let card = deck
            .as_ref()
            .and_then(|deck| deck.cards.get(self.active_card_idx))
            .ok_or_else(|| "Active card not found".to_string())?;
        for select in node_lookup::selects(card) {
            sync_select_variables(
                vars,
                select.name,
                select.iname,
                select.multiple,
                select.options,
                select.selected_indices,
            )?;
        }
        Ok(())
    }

    pub(crate) fn input_max_len_on_active_card(&self, control_id: &str) -> Option<usize> {
        let card = self.active_card_internal().ok()?;
        node_lookup::find_input(card, control_id).and_then(|input| input.max_length)
    }

    fn input_constraints_on_active_card(
        &self,
        control_id: &str,
    ) -> Option<(runtime::input_mask::InputMask, bool)> {
        let card = self.active_card_internal().ok()?;
        node_lookup::find_input(card, control_id).map(|input| (input.mask.clone(), input.empty_ok))
    }

    pub(crate) fn runtime_card_for_layout(&self) -> Result<RuntimeLayoutCard<'_>, String> {
        let mut card = self.active_card_internal()?.clone();
        if let Some(edit) = &self.active_input_edit {
            self.apply_input_value_to_card(&mut card, &edit.control_id, &edit.draft_value);
        }
        if let Some(edit) = &self.active_select_edit {
            self.apply_select_index_to_card(&mut card, &edit.select_name, edit.draft_index);
        }
        substitute_card_text_and_links(&mut card, &self.vars, self.viewport_cols)?;
        Ok(RuntimeLayoutCard {
            id: card.id,
            nodes: card.nodes,
            vars: &self.vars,
        })
    }

    /// The active card's title with its variables resolved against the current
    /// browser context, or `None` when it is absent, blank, or cannot be
    /// evaluated. WML 1.3 section 11.5.2 makes the title advisory, so a title
    /// that cannot be evaluated must not stop the card from rendering. A
    /// reported title still counts toward the serialized render output limit.
    pub(crate) fn active_card_title(&self) -> Option<String> {
        let title = self.active_card_internal().ok()?.title.as_deref()?;
        evaluate_vdata(title, &self.vars)
            .ok()
            .filter(|title| !title.trim().is_empty())
    }
}

fn substitute_card_text_and_links(
    card: &mut runtime::card::Card,
    vars: &HashMap<String, String>,
    viewport_cols: usize,
) -> Result<(), String> {
    let mut inherited_mode = ParagraphMode::Wrap;
    for node in &mut card.nodes {
        let (inline, context, paragraph_mode) = match node {
            Node::Paragraph { inline, mode } => (inline, InlineContext::Paragraph, Some(mode)),
            Node::CardContent(inline) => (inline, InlineContext::Card, None),
            Node::Break => continue,
        };
        let wraps = paragraph_mode
            .as_ref()
            .is_none_or(|mode| mode.unwrap_or(inherited_mode) == ParagraphMode::Wrap);
        for entry in &mut *inline {
            if let InlineNode::Table(table) = entry {
                if wraps {
                    if let Some(starts) = table_column_starts(table, viewport_cols, context, vars) {
                        table.column_starts = starts;
                        continue;
                    }
                }
            }
            substitute_inline(entry, context, vars)?;
            if wraps {
                if let InlineNode::Table(table) = entry {
                    // Preserve the legacy substitution limits and errors before
                    // rebuilding the eligible fallback from its cell boundaries.
                    table.space_legacy_cells(vars);
                }
            }
        }
        if let Some(mode) = paragraph_mode {
            if inline.iter().any(InlineNode::is_significant_in_paragraph) {
                inherited_mode = *mode.get_or_insert(inherited_mode);
            }
        }
    }
    Ok(())
}

pub(crate) fn substitute_inline(
    entry: &mut InlineNode,
    context: InlineContext,
    vars: &HashMap<String, String>,
) -> Result<(), String> {
    let is_blank = |text: &str| text.chars().all(|character| context.is_space(character));
    match entry {
        InlineNode::Table(table) => {
            for entry in &mut table.legacy {
                substitute_inline(entry, context, vars)?;
            }
        }
        InlineNode::Text(text) => *text = evaluate_vdata(text, vars)?,
        InlineNode::Link { text, href } => {
            *text = evaluate_vdata(text, vars)?;
            *href = evaluate_href(href, vars)?;
            if is_blank(text) {
                *text = link_label_fallback(href).to_string();
            }
        }
        InlineNode::Anchor {
            label_lines,
            action,
        } => {
            for text in &mut *label_lines {
                *text = evaluate_vdata(text, vars)?;
            }
            let base = match &mut *action {
                CardTaskAction::WithSetVars { action, .. } => action.as_mut(),
                action => action,
            };
            if let CardTaskAction::Go { href, .. } = base {
                *href = evaluate_href(href, vars)?;
            }
            if label_lines.iter().all(|text| is_blank(text)) {
                let fallback = action.anchor_label_fallback().unwrap_or("Open");
                if let Some(first) = label_lines.first_mut() {
                    *first = fallback.to_string();
                }
            }
        }
        InlineNode::Select { title, options, .. } => {
            if let Some(title) = title {
                *title = evaluate_vdata(title, vars)?;
            }
            for option in options {
                option.label = evaluate_vdata(&option.label, vars)?;
            }
        }
        InlineNode::Input {
            title: Some(title), ..
        } => {
            *title = evaluate_vdata(title, vars)?;
        }
        InlineNode::Break
        | InlineNode::BreakOpportunity
        | InlineNode::Input { title: None, .. } => {}
    }
    Ok(())
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum InputRejection {
    Empty,
    Format,
}

/// The one rule for input values, and why it rejects one. Committing a draft
/// and deciding whether a draft is what refused a task must not disagree.
fn input_rejection(
    mask: &runtime::input_mask::InputMask,
    empty_ok: bool,
    value: &str,
) -> Option<InputRejection> {
    if value.is_empty() {
        (!empty_ok).then_some(InputRejection::Empty)
    } else {
        (!mask.accepts(value)).then_some(InputRejection::Format)
    }
}

fn input_value_is_valid(
    mask: &runtime::input_mask::InputMask,
    empty_ok: bool,
    value: &str,
) -> bool {
    input_rejection(mask, empty_ok, value).is_none()
}

fn initial_select_indices(
    name: Option<&str>,
    iname: Option<&str>,
    default_value: Option<&str>,
    default_index_value: Option<&str>,
    multiple: bool,
    options: &[runtime::node::SelectOption],
    vars: &HashMap<String, String>,
) -> Result<Vec<usize>, String> {
    let mut indices = iname
        .and_then(|variable| vars.get(variable))
        .map(|value| validate_select_indices(value, multiple, options.len()))
        .unwrap_or_default();
    if indices.is_empty() {
        indices = match default_index_value {
            Some(value) => {
                validate_select_indices(&evaluate_vdata(value, vars)?, multiple, options.len())
            }
            None => Vec::new(),
        };
    }
    if indices.is_empty() {
        indices = name
            .and_then(|variable| vars.get(variable))
            .map(|value| select_indices_for_values(value, multiple, options, vars))
            .transpose()?
            .unwrap_or_default();
    }
    if indices.is_empty() {
        indices = match default_value {
            Some(value) => {
                select_indices_for_values(&evaluate_vdata(value, vars)?, multiple, options, vars)?
            }
            None => Vec::new(),
        };
    }
    if indices.is_empty() && !multiple && !options.is_empty() {
        indices.push(0);
    }
    Ok(indices)
}

fn validate_select_indices(raw: &str, multiple: bool, option_count: usize) -> Vec<usize> {
    let candidates = if multiple {
        raw.split(';').collect::<Vec<_>>()
    } else {
        vec![raw]
    };
    let mut indices = Vec::new();
    for candidate in candidates {
        let candidate = candidate.trim();
        if candidate.is_empty() || !candidate.bytes().all(|byte| byte.is_ascii_digit()) {
            continue;
        }
        let Ok(index) = candidate.parse::<usize>() else {
            continue;
        };
        if index == 0 || index > option_count {
            continue;
        }
        let zero_based = index - 1;
        if !indices.contains(&zero_based) {
            indices.push(zero_based);
        }
    }
    indices
}

fn select_indices_for_values(
    raw: &str,
    multiple: bool,
    options: &[runtime::node::SelectOption],
    vars: &HashMap<String, String>,
) -> Result<Vec<usize>, String> {
    let values = if multiple {
        raw.split(';').collect::<Vec<_>>()
    } else {
        vec![raw]
    };
    let mut indices = Vec::new();
    for value in values {
        let mut matching_index = None;
        for (index, option) in options.iter().enumerate() {
            if evaluate_vdata(&option.value, vars)? == value {
                matching_index = Some(index);
                break;
            }
        }
        if let Some(index) = matching_index {
            if !indices.contains(&index) {
                indices.push(index);
            }
        }
    }
    Ok(indices)
}

fn sync_select_variables(
    vars: &mut HashMap<String, String>,
    name: Option<&str>,
    iname: Option<&str>,
    multiple: bool,
    options: &[runtime::node::SelectOption],
    selected_indices: &[usize],
) -> Result<(), String> {
    if let Some(name) = name {
        let mut values = Vec::new();
        for option in selected_indices
            .iter()
            .filter_map(|index| options.get(*index))
        {
            let value = evaluate_vdata(&option.value, vars)?;
            if !value.is_empty() {
                values.push(value);
            }
        }
        if values.is_empty() {
            vars.remove(name);
        } else {
            checked_insert_var(
                vars,
                name.to_string(),
                values.join(if multiple { ";" } else { "" }),
            )?;
        }
    }
    if let Some(iname) = iname {
        let serialized = if selected_indices.is_empty() {
            "0".to_string()
        } else {
            selected_indices
                .iter()
                .map(|index| (index + 1).to_string())
                .collect::<Vec<_>>()
                .join(if multiple { ";" } else { "" })
        };
        checked_insert_var(vars, iname.to_string(), serialized)?;
    }
    Ok(())
}

pub(crate) fn evaluate_vdata(raw: &str, vars: &HashMap<String, String>) -> Result<String, String> {
    evaluate_variable(raw, vars, SubstitutionContext::VData)
}

fn evaluate_href(raw: &str, vars: &HashMap<String, String>) -> Result<String, String> {
    evaluate_variable(raw, vars, SubstitutionContext::Href)
}

#[cfg(test)]
mod tests {
    use super::{input_rejection, InputRejection};
    use crate::runtime::input_mask::InputMask;

    #[test]
    fn input_rule_names_what_it_rejects() {
        let digits = InputMask::parse("NN").expect("mask should parse");
        let no_mask = InputMask::default();
        for (mask, empty_ok, value, expected) in [
            (&digits, true, "", None),
            (&digits, false, "", Some(InputRejection::Empty)),
            (&digits, false, "12", None),
            (&digits, false, "1x", Some(InputRejection::Format)),
            // `emptyok` allows an empty value, not an incomplete one.
            (&digits, true, "1", Some(InputRejection::Format)),
            (&no_mask, false, "any value", None),
            (&no_mask, false, "", Some(InputRejection::Empty)),
            (&no_mask, true, "", None),
        ] {
            assert_eq!(
                input_rejection(mask, empty_ok, value),
                expected,
                "{value:?}, empty_ok {empty_ok}"
            );
        }
    }
}
