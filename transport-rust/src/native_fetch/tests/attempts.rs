//! WSP-801 peer/TID correlation across Lowband's bounded GET retry loop.
use super::*;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Step {
    SendFailure,
    Timeout,
    WrongAddress,
    WrongPort,
    WrongTid,
    WrongOrigin,
    CancelFailedSend,
    CancelAfterSend,
    CancelReply,
    Deck,
}
use Step::*;

const URL: &str = "wap://example.test/index";
const REQUEST_ID: &str = "attempt-model";

struct Script<'a> {
    steps: &'a [Step],
    cancellation: FetchCancellationToken,
    sent: Vec<WdpDatagram>,
    read_attempts: Vec<usize>,
}

impl DatagramTransport for Script<'_> {
    fn send(&mut self, datagram: &WdpDatagram) -> WdpResult<()> {
        let step = self.steps[self.sent.len()];
        self.sent.push(datagram.clone());
        if matches!(step, CancelFailedSend | CancelAfterSend) {
            self.cancellation.cancel();
        }
        match step {
            SendFailure | CancelFailedSend => Err(WdpError::NoRouteToDestination),
            _ => Ok(()),
        }
    }

    fn receive(&mut self) -> WdpResult<WdpDatagram> {
        let attempt = self.sent.len();
        self.read_attempts.push(attempt);
        let step = self.steps[attempt - 1];
        if step == Timeout {
            return Err(WdpError::Timeout);
        }
        if step == CancelReply {
            self.cancellation.cancel();
        }
        let origin = if step == WrongOrigin {
            "other"
        } else {
            "current"
        };
        let headers = format!("X-Waves-Origin-Instance\0{origin}\0Encoding-Version\x001.3\0");
        let body = format!(r#"<wml><card id="a{attempt}"/></wml>"#);
        let tid = self.sent[0].payload[0];
        Ok(WdpDatagram {
            src_addr: WdpAddress::ipv4(if step == WrongAddress {
                [192, 0, 2, 2]
            } else {
                [192, 0, 2, 1]
            }),
            src_port: if step == WrongPort { 9201 } else { 9200 },
            dst_addr: WdpAddress::ipv4([192, 0, 2, 10]),
            dst_port: 49152,
            payload: build_connectionless_reply_wire_with_headers(
                if step == WrongTid {
                    tid.wrapping_add(1)
                } else {
                    tid
                },
                0x20,
                0x08,
                headers.as_bytes(),
                body.as_bytes(),
            ),
        })
    }
}

fn check_script(steps: &[Step]) {
    // The first terminal event wins. Otherwise the last transient failure
    // determines the outcome when the attempt budget runs out.
    let last = steps
        .iter()
        .position(|step| {
            matches!(
                step,
                WrongTid | WrongOrigin | CancelFailedSend | CancelAfterSend | CancelReply | Deck
            )
        })
        .unwrap_or(steps.len() - 1);
    let expected_reads: Vec<_> = steps[..=last]
        .iter()
        .enumerate()
        .filter(|(_, step)| !matches!(step, SendFailure | CancelFailedSend | CancelAfterSend))
        .map(|(index, _)| index + 1)
        .collect();
    let mut script = Script {
        steps,
        cancellation: FetchCancellationToken::default(),
        sent: Vec::new(),
        read_attempts: Vec::new(),
    };
    let plan = NativeFetchPlan {
        request_url: URL.into(),
        gateway_endpoint: None,
        expected_origin_instance_id: Some("current".into()),
        method: "GET".into(),
        outbound_headers: HashMap::new(),
        post_body: None,
        post_content_type: None,
        timeout_ms: 100,
        attempts: steps.len() as u8,
        request_id: Some(REQUEST_ID.into()),
        destination_policy: FetchDestinationPolicy::PublicOnly,
        cancellation: Some(script.cancellation.clone()),
    };
    let peer = SocketAddr::from(([192, 0, 2, 1], 9200));
    let response = execute_native_wap_request_with_transport(&mut script, peer, plan);
    assert_eq!(script.sent.len(), last + 1, "{steps:?}");
    assert_eq!(script.read_attempts, expected_reads, "{steps:?}");
    assert_eq!(
        script.sent[0].dst_addr,
        WdpAddress::from_socket_addr(peer),
        "{steps:?}"
    );
    assert_eq!(script.sent[0].dst_port, peer.port(), "{steps:?}");
    assert!(
        script.sent.iter().all(|d| d == &script.sent[0]),
        "{steps:?}"
    );
    assert_eq!(response.final_url, URL, "{steps:?}");
    assert_eq!(response.ok, steps[last] == Deck, "{steps:?}");
    if steps[last] == Deck {
        let expected = format!(r#"<wml><card id="a{}"/></wml>"#, last + 1);
        assert_eq!(response.status, 200, "{steps:?}");
        assert!(response.error.is_none(), "{steps:?}");
        assert_eq!(response.wml.as_ref(), Some(&expected), "{steps:?}");
        assert_eq!(
            response.engine_deck_input.unwrap().wml_xml,
            expected,
            "{steps:?}"
        );
        return;
    }
    let code = match steps[last] {
        Timeout | WrongAddress | WrongPort => "GATEWAY_TIMEOUT",
        SendFailure | WrongTid | WrongOrigin => "TRANSPORT_UNAVAILABLE",
        CancelFailedSend | CancelAfterSend | CancelReply => "CANCELLED",
        Deck => unreachable!(),
    };
    assert!(
        response.wml.is_none() && response.engine_deck_input.is_none(),
        "{steps:?}"
    );
    assert_eq!(response.status, 0, "{steps:?}");
    let error = response.error.unwrap();
    assert_eq!(error.code, code, "{steps:?}");
    let details = error.details.unwrap();
    assert_eq!(details["requestId"], REQUEST_ID, "{steps:?}");
    if code != "CANCELLED" {
        assert_eq!(details["attempts"], steps.len(), "{steps:?}");
        assert_eq!(details["lastAttempt"], last + 1, "{steps:?}");
    }
}

#[test]
fn native_get_obeys_first_terminal_event_and_attempt_budget() {
    // All sequences within the public limit of one initial send and two retries.
    let events = [
        SendFailure,
        Timeout,
        WrongAddress,
        WrongPort,
        WrongTid,
        WrongOrigin,
        CancelFailedSend,
        CancelAfterSend,
        CancelReply,
        Deck,
    ];
    for first in events {
        check_script(&[first]);
        for second in events {
            check_script(&[first, second]);
            for third in events {
                check_script(&[first, second, third]);
            }
        }
    }
}
