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
    fn replays_backoff_schedules_and_post_event_traces() {
        use WtpBackoffKind::{Constant, Exponential, Linear};
        let event = WtpRetransmissionEvent::TimerExpired;
        let high = u64::MAX / 2 + 1;
        let cap = u64::MAX - 1;
        for (kind, initial, step, maximum, expected) in [
            (Constant, 100, 30, 500, [100, 100, 100, 100]),
            (Linear, 100, 30, 170, [100, 130, 160, 170]),
            (Exponential, 100, 30, 500, [100, 200, 400, 500]),
            // Overflow must not reduce the delay before the policy cap applies.
            (Linear, high, high, cap, [high, cap, cap, cap]),
            (Exponential, high, high, cap, [high, cap, cap, cap]),
        ] {
            let policy = WtpRetransmissionPolicy {
                max_retries: 4,
                backoff_kind: kind,
                initial_delay_ms: initial,
                backoff_step_ms: step,
                max_delay_ms: maximum,
                ..Default::default()
            };
            let mut state = WtpRetransmissionState::default();
            for (attempt, delay_ms) in (1..=4).zip(expected) {
                let (decision, next, trace) = decide_retransmission(&policy, &state, event);
                assert_eq!(decision, WtpRetransmissionDecision::Send(attempt));
                state.attempts = attempt;
                assert_eq!(next, state);
                assert_eq!(
                    trace,
                    WtpRetransmissionTrace {
                        policy,
                        state,
                        event,
                        delay_ms
                    }
                );
            }
        }
    }

    #[test]
    fn replays_sar_deadlines_exhaustion_and_reset() {
        use WtpRetransmissionDecision::{Completed, HoldOff, RetryExhausted, Send};
        use WtpRetransmissionEvent::{AckObserved, NackObserved, Reset};
        let policy = WtpRetransmissionPolicy {
            sar_enabled: true,
            nack_holdoff_ms: 50,
            max_retries: 2,
            ..Default::default()
        };
        let nack = |elapsed_ms| NackObserved { elapsed_ms };
        let mut state = WtpRetransmissionState::default();
        for (event, expected, attempts) in [
            (nack(10), HoldOff(50), 0),
            (nack(40), HoldOff(20), 0),
            (nack(59), HoldOff(1), 0),
            (nack(60), Send(1), 1),
            (nack(61), HoldOff(49), 1),
            (nack(110), Send(2), 2),
            (nack(160), RetryExhausted, 2),
            (Reset, Completed, 0),
            (nack(0), HoldOff(50), 0),
            (nack(50), Send(1), 1),
            (nack(130), Send(2), 2),
            (AckObserved, Completed, 2),
            (Reset, Completed, 0),
        ] {
            let (decision, next, trace) = decide_retransmission(&policy, &state, event);
            assert_eq!(decision, expected, "{event:?}");
            assert_eq!(next.attempts, attempts);
            assert_eq!(next.completed, event == AckObserved);
            assert_eq!(next, trace.state);
            if matches!(expected, HoldOff(_)) {
                assert_eq!(trace.delay_ms, 0);
                if let NackObserved { elapsed_ms } = event {
                    assert_eq!(
                        next.last_nack_elapsed_ms,
                        state.last_nack_elapsed_ms.or(Some(elapsed_ms))
                    );
                }
            }
            if event == Reset {
                assert_eq!(next, WtpRetransmissionState::default());
            }
            state = next;
        }
    }
}
