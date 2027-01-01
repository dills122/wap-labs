use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "kebab-case")]
pub enum WtpBackoffKind {
    Constant,
    Linear,
    Exponential,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct WtpRetransmissionPolicy {
    pub max_retries: u8,
    pub initial_delay_ms: u64,
    pub max_delay_ms: u64,
    pub backoff_kind: WtpBackoffKind,
    pub backoff_step_ms: u64,
    pub sar_enabled: bool,
    pub nack_holdoff_ms: u64,
}

impl Default for WtpRetransmissionPolicy {
    fn default() -> Self {
        Self {
            max_retries: 2,
            initial_delay_ms: 100,
            max_delay_ms: 800,
            backoff_kind: WtpBackoffKind::Linear,
            backoff_step_ms: 100,
            sar_enabled: false,
            nack_holdoff_ms: 150,
        }
    }
}

#[derive(Debug, Clone, Copy, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct WtpRetransmissionState {
    pub attempts: u8,
    pub last_nack_elapsed_ms: Option<u64>,
    pub completed: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum WtpRetransmissionDecision {
    Send(u8),
    HoldOff(u64),
    RetryExhausted,
    Completed,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum WtpRetransmissionEvent {
    TimerExpired,
    NackObserved { elapsed_ms: u64 },
    AckObserved,
    Reset,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct WtpRetransmissionTrace {
    pub policy: WtpRetransmissionPolicy,
    pub state: WtpRetransmissionState,
    pub event: WtpRetransmissionEvent,
    pub delay_ms: u64,
}

fn delay_after_attempt(policy: &WtpRetransmissionPolicy, attempt: u8) -> u64 {
    let base = policy.initial_delay_ms;
    let step = policy.backoff_step_ms;
    let computed = match policy.backoff_kind {
        WtpBackoffKind::Constant => base,
        WtpBackoffKind::Linear => {
            base.saturating_add(step.saturating_mul(u64::from(attempt.saturating_sub(1))))
        }
        WtpBackoffKind::Exponential => {
            let exponent = attempt.saturating_sub(1).min(10);
            let factor = 1_u64 << exponent;
            base.saturating_mul(factor)
        }
    };
    computed.min(policy.max_delay_ms).max(base)
}

/// A send consumes one retry. Check the budget before incrementing so that
/// even `u8::MAX` is a finite limit and the last attempt cannot be repeated.
fn spend_retry(state: &mut WtpRetransmissionState, max_retries: u8) -> WtpRetransmissionDecision {
    if state.attempts >= max_retries {
        return WtpRetransmissionDecision::RetryExhausted;
    }
    state.attempts += 1;
    WtpRetransmissionDecision::Send(state.attempts)
}

pub fn decide_retransmission(
    policy: &WtpRetransmissionPolicy,
    state: &WtpRetransmissionState,
    event: WtpRetransmissionEvent,
) -> (
    WtpRetransmissionDecision,
    WtpRetransmissionState,
    WtpRetransmissionTrace,
) {
    let mut next_state = *state;

    let decision = match event {
        WtpRetransmissionEvent::Reset => {
            next_state = WtpRetransmissionState::default();
            WtpRetransmissionDecision::Completed
        }
        WtpRetransmissionEvent::AckObserved => {
            next_state.completed = true;
            WtpRetransmissionDecision::Completed
        }
        WtpRetransmissionEvent::TimerExpired => spend_retry(&mut next_state, policy.max_retries),
        WtpRetransmissionEvent::NackObserved { elapsed_ms } => {
            if !policy.sar_enabled {
                spend_retry(&mut next_state, policy.max_retries)
            } else if let Some(last_nack) = next_state.last_nack_elapsed_ms {
                let next_send_allowed = last_nack.saturating_add(policy.nack_holdoff_ms);
                if elapsed_ms < next_send_allowed {
                    WtpRetransmissionDecision::HoldOff(next_send_allowed - elapsed_ms)
                } else {
                    next_state.last_nack_elapsed_ms = Some(elapsed_ms);
                    spend_retry(&mut next_state, policy.max_retries)
                }
            } else {
                next_state.last_nack_elapsed_ms = Some(elapsed_ms);
                WtpRetransmissionDecision::HoldOff(policy.nack_holdoff_ms)
            }
        }
    };

    let mut delay_ms = 0;
    if let WtpRetransmissionDecision::Send(attempt) = decision {
        delay_ms = delay_after_attempt(policy, attempt);
    }

    (
        decision,
        next_state,
        WtpRetransmissionTrace {
            policy: *policy,
            state: next_state,
            event,
            delay_ms,
        },
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_retry_source_exhausts_its_budget_even_at_the_counter_limit() {
        use WtpRetransmissionDecision::{RetryExhausted, Send};
        use WtpRetransmissionEvent::{NackObserved, TimerExpired};

        for max_retries in [0, 1, 2, 254, 255] {
            for (timer, sar_enabled) in [(true, false), (false, false), (false, true)] {
                let policy = WtpRetransmissionPolicy {
                    max_retries,
                    sar_enabled,
                    ..Default::default()
                };
                // Start SAR at the beginning of the first NACK holdoff window.
                let mut state = WtpRetransmissionState {
                    last_nack_elapsed_ms: sar_enabled.then_some(0),
                    ..Default::default()
                };
                let budget = u16::from(max_retries);
                for step in 1..=budget + 2 {
                    let event = if timer {
                        TimerExpired
                    } else {
                        NackObserved {
                            elapsed_ms: if sar_enabled {
                                u64::from(step) * policy.nack_holdoff_ms
                            } else {
                                u64::from(step - 1) * 10
                            },
                        }
                    };
                    let (decision, next, trace) = decide_retransmission(&policy, &state, event);
                    let expected = if step <= budget {
                        Send(step as u8)
                    } else {
                        RetryExhausted
                    };
                    assert_eq!(decision, expected, "{policy:?} {event:?} step {step}");
                    assert_eq!(next.attempts, step.min(budget) as u8);
                    assert_eq!(trace.state, next);
                    if step == 1 && budget > 0 {
                        assert_eq!(trace.delay_ms, policy.initial_delay_ms);
                    } else if step > budget {
                        assert_eq!(trace.delay_ms, 0);
                    }
                    state = next;
                }
            }
        }
    }

    #[test]
    fn linear_backoff_grows_by_step_with_max_cap() {
        let policy = WtpRetransmissionPolicy {
            max_delay_ms: 170,
            backoff_step_ms: 30,
            max_retries: 4,
            backoff_kind: WtpBackoffKind::Linear,
            ..WtpRetransmissionPolicy::default()
        };
        let mut state = WtpRetransmissionState::default();

        let (_, second_state, first_trace) =
            decide_retransmission(&policy, &state, WtpRetransmissionEvent::TimerExpired);
        state = second_state;
        assert_eq!(first_trace.delay_ms, 100);

        let (_, third_state, second_trace) =
            decide_retransmission(&policy, &state, WtpRetransmissionEvent::TimerExpired);
        state = third_state;
        assert_eq!(second_trace.delay_ms, 130);

        let (_, fourth_state, third_trace) =
            decide_retransmission(&policy, &state, WtpRetransmissionEvent::TimerExpired);
        state = fourth_state;
        assert_eq!(third_trace.delay_ms, 160);

        let (_, _, capped_trace) =
            decide_retransmission(&policy, &state, WtpRetransmissionEvent::TimerExpired);
        assert_eq!(capped_trace.delay_ms, 170);
    }

    #[test]
    fn nack_holdoff_blocks_redundant_retransmits_when_sar_is_enabled() {
        let policy = WtpRetransmissionPolicy {
            sar_enabled: true,
            nack_holdoff_ms: 50,
            ..WtpRetransmissionPolicy::default()
        };
        let state = WtpRetransmissionState::default();

        let (first, next, first_trace) = decide_retransmission(
            &policy,
            &state,
            WtpRetransmissionEvent::NackObserved { elapsed_ms: 10 },
        );
        assert_eq!(first, WtpRetransmissionDecision::HoldOff(50));
        assert_eq!(first_trace.delay_ms, 0);
        assert_eq!(next.last_nack_elapsed_ms, Some(10));

        let (second, next, _trace) = decide_retransmission(
            &policy,
            &next,
            WtpRetransmissionEvent::NackObserved { elapsed_ms: 40 },
        );
        assert_eq!(second, WtpRetransmissionDecision::HoldOff(20));
        assert_eq!(next.last_nack_elapsed_ms, Some(10));

        let (third, _next_state, _trace) = decide_retransmission(
            &policy,
            &next,
            WtpRetransmissionEvent::NackObserved { elapsed_ms: 80 },
        );
        assert_eq!(third, WtpRetransmissionDecision::Send(1));
    }

    #[test]
    fn ack_sets_complete_and_resets_holdoff_counter() {
        let state = WtpRetransmissionState {
            attempts: 2,
            last_nack_elapsed_ms: Some(80),
            completed: false,
        };

        let (decision, next_state, _) = decide_retransmission(
            &WtpRetransmissionPolicy::default(),
            &state,
            WtpRetransmissionEvent::AckObserved,
        );
        assert_eq!(decision, WtpRetransmissionDecision::Completed);
        assert!(next_state.completed);
    }
}
