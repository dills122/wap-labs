use crate::fetch_body::{read_response_body_limited, run_until_cancelled, ReadBodyError};
use crate::fetch_policy::{
    resolve_fetch_destination_addresses, validate_fetch_destination, FetchDestinationError,
};
use crate::request_meta::{log_fetch_attempt_failure, log_transport_event};
use crate::responses::{
    cancelled_response, invalid_request_response, map_success_payload_response,
    normalize_content_type, payload_too_large_response, transport_unavailable_response,
    FetchAttemptFailure, PayloadTooLargeParams, SuccessPayloadParams,
};
use crate::{
    FetchCancellationToken, FetchDeckResponse, FetchDestinationPolicy, MAX_RESPONSE_BODY_BYTES,
};
use reqwest::dns::{Addrs, Name, Resolve, Resolving};
use reqwest::redirect::Policy;
use reqwest::{Client, ClientBuilder};
use std::collections::HashMap;
use std::fmt;
use std::io;
use std::net::SocketAddr;
use std::sync::{Arc, OnceLock};
use std::time::{Duration, Instant};
use tokio::sync::Semaphore;

const MAX_HTTP_REDIRECTS: usize = 10;
const MAX_CONCURRENT_DNS: usize = 2;

fn dns_admission() -> &'static Arc<Semaphore> {
    static ADMISSION: OnceLock<Arc<Semaphore>> = OnceLock::new();
    ADMISSION.get_or_init(|| Arc::new(Semaphore::new(MAX_CONCURRENT_DNS)))
}

async fn bounded_dns_lookup<F>(
    admission: Arc<Semaphore>,
    lookup: F,
) -> Result<Vec<std::net::SocketAddr>, Box<dyn std::error::Error + Send + Sync>>
where
    F: FnOnce() -> Result<Vec<std::net::SocketAddr>, FetchDestinationError> + Send + 'static,
{
    let permit = admission.acquire_owned().await.map_err(|error| {
        Box::new(io::Error::other(error.to_string())) as Box<dyn std::error::Error + Send + Sync>
    })?;
    // The permit follows the OS resolver, not the awaiting HTTP future. A
    // cancelled request can detach from getaddrinfo, but cannot spawn
    // unbounded resolution work while previous calls remain stuck.
    let result = tokio::task::spawn_blocking(move || {
        let _permit = permit;
        lookup()
    })
    .await
    .map_err(|error| {
        Box::new(io::Error::other(error.to_string())) as Box<dyn std::error::Error + Send + Sync>
    })?;
    result.map_err(|error| {
        if error.is_policy_blocked() {
            Box::new(DestinationPolicyError(error)) as Box<dyn std::error::Error + Send + Sync>
        } else {
            Box::new(io::Error::other(error.to_string()))
                as Box<dyn std::error::Error + Send + Sync>
        }
    })
}

pub(super) struct FetchExecutionPlan {
    pub(super) url: String,
    pub(super) gateway: Option<url::Url>,
    pub(super) method: String,
    pub(super) outbound_headers: HashMap<String, String>,
    pub(super) request_body: Option<Vec<u8>>,
    pub(super) timeout_ms: u64,
    pub(super) attempts: u8,
    pub(super) request_id: Option<String>,
    pub(super) destination_policy: FetchDestinationPolicy,
    pub(super) cancellation: Option<FetchCancellationToken>,
}

/// Carries a typed [`FetchDestinationError`] through `reqwest`'s boxed error
/// wrapping so the classification survives to `destination_policy_error`.
#[derive(Debug)]
struct DestinationPolicyError(FetchDestinationError);

impl fmt::Display for DestinationPolicyError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(formatter, "{}", self.0)
    }
}

impl std::error::Error for DestinationPolicyError {}

#[derive(Clone)]
struct HttpDestinationPolicy {
    destination: FetchDestinationPolicy,
    gateway: Option<url::Url>,
}

impl HttpDestinationPolicy {
    fn resolve(
        &self,
        host: &str,
        lookup: impl FnOnce(
            &str,
            u16,
            &FetchDestinationPolicy,
        ) -> Result<Vec<SocketAddr>, FetchDestinationError>,
    ) -> Result<Vec<SocketAddr>, FetchDestinationError> {
        let policy = if self.gateway.as_ref().and_then(url::Url::host_str) == Some(host) {
            &FetchDestinationPolicy::AllowPrivate
        } else {
            &self.destination
        };
        lookup(host, 0, policy)
    }

    fn validate_redirect(&self, target: &url::Url) -> Result<(), FetchDestinationError> {
        if let Some(gateway) = &self.gateway {
            if target.origin() != gateway.origin() {
                return Err(FetchDestinationError::PolicyBlocked(
                    "Gateway redirect blocked by fetch policy: different origin".to_owned(),
                ));
            }
            return validate_fetch_destination(target, &FetchDestinationPolicy::AllowPrivate);
        }
        validate_fetch_destination(target, &self.destination)
    }
}

#[derive(Clone)]
struct PolicyDnsResolver {
    destination_policy: HttpDestinationPolicy,
}

impl Resolve for PolicyDnsResolver {
    fn resolve(&self, name: Name) -> Resolving {
        let host = name.as_str().to_string();
        let destination_policy = self.destination_policy.clone();
        Box::pin(async move {
            let addresses = bounded_dns_lookup(dns_admission().clone(), move || {
                destination_policy.resolve(&host, resolve_fetch_destination_addresses)
            })
            .await?;
            Ok(Box::new(addresses.into_iter()) as Addrs)
        })
    }
}

fn http_client_builder(
    timeout_ms: u64,
    destination: FetchDestinationPolicy,
    gateway: Option<url::Url>,
) -> ClientBuilder {
    let destination_policy = HttpDestinationPolicy {
        destination,
        gateway,
    };
    let redirect_destination_policy = destination_policy.clone();
    // An ambient proxy resolves targets itself, bypassing our DNS checks.
    let disable_implicit_proxy = matches!(
        destination_policy.destination,
        FetchDestinationPolicy::PublicOnly
    );
    let mut builder = Client::builder()
        .timeout(Duration::from_millis(timeout_ms))
        .dns_resolver(Arc::new(PolicyDnsResolver { destination_policy }))
        .redirect(Policy::custom(move |attempt| {
            if attempt.previous().len() >= MAX_HTTP_REDIRECTS {
                return attempt.error(io::Error::other("too many redirects"));
            }
            match redirect_destination_policy.validate_redirect(attempt.url()) {
                Ok(()) => attempt.follow(),
                Err(error) => attempt.error(DestinationPolicyError(error)),
            }
        }));
    if disable_implicit_proxy {
        builder = builder.no_proxy();
    }
    builder
}

pub(super) fn execute_fetch(plan: FetchExecutionPlan) -> FetchDeckResponse {
    let cancellation = plan.cancellation.clone();
    let request_url = plan.url.clone();
    let request_id = plan.request_id.clone();
    let runtime = match tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
    {
        Ok(runtime) => runtime,
        Err(error) => {
            return transport_unavailable_response(
                plan.url,
                error.to_string(),
                plan.request_id.as_deref(),
            )
        }
    };
    let response = runtime.block_on(execute_fetch_async(plan));
    // Blocking DNS jobs cannot be interrupted by the OS. Do not wait for them
    // during teardown; their process-wide permits remain held until completion.
    runtime.shutdown_background();
    finish_http_response(
        response,
        cancellation.as_ref(),
        request_url,
        request_id.as_deref(),
    )
}

fn finish_http_response(
    response: FetchDeckResponse,
    cancellation: Option<&FetchCancellationToken>,
    request_url: String,
    request_id: Option<&str>,
) -> FetchDeckResponse {
    if cancellation.is_some_and(FetchCancellationToken::is_cancelled) {
        cancelled_response(request_url, request_id)
    } else {
        response
    }
}

async fn execute_fetch_async(plan: FetchExecutionPlan) -> FetchDeckResponse {
    let FetchExecutionPlan {
        url,
        gateway,
        method,
        outbound_headers,
        request_body,
        timeout_ms,
        attempts,
        request_id,
        destination_policy,
        cancellation,
    } = plan;
    let request_url = url.clone();
    let is_wap_scheme = gateway.is_some();
    let upstream_url = gateway
        .as_ref()
        .map_or(url.as_str(), url::Url::as_str)
        .to_owned();
    let client = match http_client_builder(timeout_ms, destination_policy, gateway).build() {
        Ok(client) => client,
        Err(err) => {
            log_transport_event(
                "transport.fetch.failure",
                request_id.as_deref(),
                &url,
                serde_json::json!({
                    "error": err.to_string(),
                    "phase": "client-build"
                }),
            );
            return transport_unavailable_response(
                request_url,
                err.to_string(),
                request_id.as_deref(),
            );
        }
    };
    let mut failure = FetchAttemptFailure::default();

    for attempt in 1..=attempts {
        if cancellation
            .as_ref()
            .is_some_and(FetchCancellationToken::is_cancelled)
        {
            return cancelled_response(url, request_id.as_deref());
        }
        let start = Instant::now();
        let mut req = match method.as_str() {
            "POST" => client.post(&upstream_url),
            _ => client.get(&upstream_url),
        };
        for (key, value) in &outbound_headers {
            req = req.header(key, value);
        }
        if let Some(body) = request_body.as_ref() {
            req = req.body(body.clone());
        }

        let result = match run_until_cancelled(req.send(), cancellation.as_ref()).await {
            Ok(result) => result,
            Err(()) => return cancelled_response(url, request_id.as_deref()),
        };
        match result {
            Ok(mut resp) => {
                if cancellation
                    .as_ref()
                    .is_some_and(FetchCancellationToken::is_cancelled)
                {
                    return cancelled_response(url, request_id.as_deref());
                }
                let elapsed_ms = start.elapsed().as_secs_f64() * 1000.0;
                let status = resp.status().as_u16();
                let final_url = if is_wap_scheme {
                    url.clone()
                } else {
                    resp.url().to_string()
                };
                let raw_content_type = resp
                    .headers()
                    .get("content-type")
                    .and_then(|value| value.to_str().ok())
                    .map(str::to_owned);
                let content_type = normalize_content_type(raw_content_type.as_deref());
                if let Some(content_len) = resp.content_length() {
                    if content_len > MAX_RESPONSE_BODY_BYTES as u64 {
                        let message = format!(
                            "payload exceeds {}-byte limit (content-length={content_len})",
                            MAX_RESPONSE_BODY_BYTES
                        );
                        log_transport_event(
                            "transport.fetch.failure",
                            request_id.as_deref(),
                            &url,
                            serde_json::json!({
                                "attempt": attempt,
                                "attempts": attempts,
                                "phase": "response-size-check",
                                "error": message
                            }),
                        );
                        return payload_too_large_response(PayloadTooLargeParams {
                            status,
                            final_url,
                            content_type,
                            limit_bytes: MAX_RESPONSE_BODY_BYTES,
                            actual_bytes: Some(content_len),
                            attempt,
                            elapsed_ms,
                            request_id: request_id.as_deref(),
                        });
                    }
                }

                let body = match read_response_body_limited(
                    &mut resp,
                    MAX_RESPONSE_BODY_BYTES,
                    cancellation.as_ref(),
                )
                .await
                {
                    Ok(body) => body,
                    Err(ReadBodyError::Cancelled) => {
                        return cancelled_response(url, request_id.as_deref())
                    }
                    Err(ReadBodyError::ReadFailed(message)) => {
                        log_transport_event(
                            "transport.fetch.failure",
                            request_id.as_deref(),
                            &url,
                            serde_json::json!({
                                "attempt": attempt,
                                "attempts": attempts,
                                "phase": "response-read",
                                "error": message
                            }),
                        );
                        return transport_unavailable_response(
                            request_url.clone(),
                            message,
                            request_id.as_deref(),
                        );
                    }
                    Err(ReadBodyError::TooLarge { limit_bytes }) => {
                        let message = format!("payload exceeds {}-byte limit", limit_bytes);
                        log_transport_event(
                            "transport.fetch.failure",
                            request_id.as_deref(),
                            &url,
                            serde_json::json!({
                                "attempt": attempt,
                                "attempts": attempts,
                                "phase": "response-read",
                                "error": message
                            }),
                        );
                        return payload_too_large_response(PayloadTooLargeParams {
                            status,
                            final_url,
                            content_type,
                            limit_bytes,
                            actual_bytes: None,
                            attempt,
                            elapsed_ms,
                            request_id: request_id.as_deref(),
                        });
                    }
                };
                if cancellation
                    .as_ref()
                    .is_some_and(FetchCancellationToken::is_cancelled)
                {
                    return cancelled_response(url, request_id.as_deref());
                }
                log_transport_event(
                    "transport.fetch.success",
                    request_id.as_deref(),
                    &url,
                    serde_json::json!({
                        "attempt": attempt,
                        "attempts": attempts,
                        "status": status,
                        "upstreamUrl": upstream_url.as_str(),
                        "finalUrl": final_url.clone(),
                        "elapsedMs": elapsed_ms
                    }),
                );
                return map_success_payload_response(SuccessPayloadParams {
                    status,
                    is_wap_scheme,
                    request_url: &url,
                    upstream_url: &upstream_url,
                    final_url,
                    content_type: raw_content_type.unwrap_or(content_type),
                    body: body.as_slice(),
                    attempt,
                    elapsed_ms,
                    request_id: request_id.as_deref(),
                });
            }
            Err(err) => {
                if let Some(policy_error) = destination_policy_error(&err) {
                    return invalid_request_response(
                        request_url.clone(),
                        policy_error.to_string(),
                        request_id.as_deref(),
                    );
                }
                failure.record(
                    err.to_string(),
                    err.is_timeout(),
                    start.elapsed().as_secs_f64() * 1000.0,
                );
                log_fetch_attempt_failure(
                    request_id.as_deref(),
                    &url,
                    attempt,
                    attempts,
                    failure.is_timeout(),
                    failure.message(),
                    failure.elapsed_ms(),
                );
            }
        }
    }

    failure.into_terminal_response(url, attempts, attempts, request_id.as_deref())
}

fn destination_policy_error(error: &reqwest::Error) -> Option<FetchDestinationError> {
    let mut current: Option<&(dyn std::error::Error + 'static)> = Some(error);
    while let Some(cause) = current {
        if let Some(policy_error) = cause.downcast_ref::<DestinationPolicyError>() {
            return Some(policy_error.0.clone());
        }
        current = cause.source();
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::fetch_body::wait_for_cancellation;
    use crate::fetch_policy::DestinationHostClass;
    use crate::test_support::with_env_var_locked;
    use std::io::{Read, Write};
    use std::net::TcpListener;
    use std::thread;

    fn test_runtime() -> tokio::runtime::Runtime {
        tokio::runtime::Builder::new_current_thread()
            .enable_all()
            .build()
            .expect("test runtime")
    }

    #[test]
    fn cancellation_supersedes_completed_send_and_size_failures_at_the_boundary() {
        let url = "http://example.test/";
        let token = FetchCancellationToken::default();
        token.cancel();
        let errors = [
            transport_unavailable_response(url.into(), "send failed".into(), Some("race-test")),
            payload_too_large_response(PayloadTooLargeParams {
                status: 200,
                final_url: url.into(),
                content_type: "text/vnd.wap.wml".into(),
                limit_bytes: 2,
                actual_bytes: Some(10),
                attempt: 1,
                elapsed_ms: 0.0,
                request_id: Some("race-test"),
            }),
        ];
        for response in errors {
            let result =
                finish_http_response(response, Some(&token), url.into(), Some("race-test"));
            assert_eq!(result.error.expect("cancel response").code, "CANCELLED");
        }
        let normal = transport_unavailable_response(url.into(), "send failed".into(), None);
        let result = finish_http_response(normal, None, url.into(), None);
        assert_eq!(
            result.error.expect("transport response").code,
            "TRANSPORT_UNAVAILABLE"
        );
    }

    #[test]
    fn cancelled_dns_jobs_keep_their_bounded_permits_until_the_os_call_returns() {
        let admission = Arc::new(Semaphore::new(2));
        let (started_tx, started_rx) = std::sync::mpsc::channel();
        let (release_tx, release_rx) = std::sync::mpsc::channel::<()>();
        let release_rx = Arc::new(std::sync::Mutex::new(release_rx));
        let runtime = test_runtime();
        runtime.block_on(async {
            let mut tasks = Vec::new();
            for _ in 0..2 {
                let started = started_tx.clone();
                let release = release_rx.clone();
                tasks.push(tokio::spawn(bounded_dns_lookup(
                    admission.clone(),
                    move || {
                        started.send(()).expect("notify test");
                        let _ = release
                            .lock()
                            .expect("test release lock")
                            .recv_timeout(Duration::from_secs(4));
                        Ok(Vec::new())
                    },
                )));
            }
            let start = Instant::now();
            let mut started = 0;
            while started < 2 && start.elapsed() < Duration::from_secs(2) {
                started += started_rx.try_iter().count();
                tokio::time::sleep(Duration::from_millis(5)).await;
            }
            assert_eq!(started, 2, "both blocking lookups should start");
            let third = bounded_dns_lookup(admission.clone(), || panic!("unbounded DNS lookup"));
            assert!(tokio::time::timeout(Duration::from_millis(75), third)
                .await
                .is_err());
            for task in tasks {
                task.abort();
            }
        });
        let start = Instant::now();
        runtime.shutdown_background();
        assert!(start.elapsed() < Duration::from_millis(500));
        assert_eq!(admission.available_permits(), 0);
        release_tx.send(()).expect("release first lookup");
        release_tx.send(()).expect("release second lookup");
        let start = Instant::now();
        while admission.available_permits() < 2 && start.elapsed() < Duration::from_secs(2) {
            thread::sleep(Duration::from_millis(5));
        }
        assert_eq!(admission.available_permits(), 2);
    }

    #[test]
    fn cancellation_interrupts_waiting_for_dns_capacity() {
        let admission = Arc::new(Semaphore::new(0));
        let token = FetchCancellationToken::default();
        let cancelling = token.clone();
        test_runtime().block_on(async {
            tokio::spawn(async move {
                tokio::time::sleep(Duration::from_millis(10)).await;
                cancelling.cancel();
            });
            let start = Instant::now();
            tokio::select! {
                _ = wait_for_cancellation(Some(&token)) => {},
                _ = bounded_dns_lookup(admission, || panic!("lookup must not start without a permit")) => panic!("unexpected DNS completion"),
            }
            assert!(start.elapsed() < Duration::from_millis(500));
        });
    }

    fn read_http_request_headers(stream: &mut impl Read) {
        const MAX_TEST_REQUEST_HEADER_BYTES: usize = 8 * 1024;

        let mut request = [0_u8; MAX_TEST_REQUEST_HEADER_BYTES];
        let mut request_len = 0;
        while !request[..request_len]
            .windows(4)
            .any(|window| window == b"\r\n\r\n")
        {
            assert!(
                request_len < request.len(),
                "redirect test request headers must stay bounded"
            );
            let read = stream
                .read(&mut request[request_len..])
                .expect("read redirect request");
            assert!(read > 0, "redirect request must contain complete headers");
            request_len += read;
        }
    }

    fn bridge_policy() -> HttpDestinationPolicy {
        HttpDestinationPolicy {
            destination: FetchDestinationPolicy::PublicOnly,
            gateway: Some(url::Url::parse("http://gateway.test/first").unwrap()),
        }
    }

    #[test]
    fn bridge_redirect_stays_on_gateway_origin() {
        let policy = bridge_policy();
        let gateway = policy.gateway.as_ref().unwrap();
        assert!(policy
            .validate_redirect(&gateway.join("/next").unwrap())
            .is_ok());
        for target in [
            "http://10.1.2.3/",
            "http://127.0.0.1/",
            "http://169.254.1.2/",
            "http://[::ffff:127.0.0.1]/",
            "http://redirect.test/",
            "http://gateway.test:81/",
            "https://gateway.test/",
        ] {
            let result = policy.validate_redirect(&url::Url::parse(target).unwrap());
            assert!(
                matches!(result, Err(FetchDestinationError::PolicyBlocked(_))),
                "{target}: {result:?}"
            );
        }
    }

    #[test]
    fn bridge_dns_limits_private_answers_to_gateway_host() {
        use crate::fetch_policy::validate_resolved_destination_addresses;
        let policy = bridge_policy();
        let mixed = [
            "8.8.8.8:80".parse().unwrap(),
            "10.1.2.3:80".parse().unwrap(),
        ];
        let resolve_fixture = |host: &str| {
            policy.resolve(host, |name, port, address_policy| {
                assert_eq!((name, port), (host, 0));
                validate_resolved_destination_addresses(&mixed, address_policy)?;
                Ok(mixed.to_vec())
            })
        };

        assert_eq!(resolve_fixture("gateway.test"), Ok(mixed.to_vec()));
        assert_eq!(
            resolve_fixture("redirect.test"),
            Err(FetchDestinationError::blocked_resolved_address(
                DestinationHostClass::Private
            ))
        );
    }

    #[test]
    fn http_client_rejects_private_dns_answer() {
        let error = test_runtime().block_on(async {
            let client = http_client_builder(1_000, FetchDestinationPolicy::PublicOnly, None)
                .build()
                .expect("build DNS policy test client");
            client
                .get("http://localhost:9/private")
                .send()
                .await
                .expect_err("private DNS answer must be rejected")
        });

        let policy_error =
            destination_policy_error(&error).expect("policy error should survive reqwest wrapping");
        assert!(
            policy_error.is_policy_blocked(),
            "classification must come from the error type, not its message text"
        );
        let message = policy_error.to_string();
        assert!(message.contains("public-only"));
        assert!(message.contains("loopback"));
    }

    #[test]
    fn http_client_rejects_redirect_to_private_destination() {
        let listener = TcpListener::bind("127.0.0.1:0").expect("bind redirect test server");
        let listener_address = listener.local_addr().expect("read redirect server address");
        let server = thread::spawn(move || {
            let (mut stream, _) = listener.accept().expect("accept redirect request");
            // Linux may reset a TCP connection closed with unread request bytes, racing the
            // response and masking the intended reqwest redirect-policy error with an I/O error.
            // Consume the complete GET request before writing and closing the fixture response.
            read_http_request_headers(&mut stream);
            stream
                .write_all(
                    b"HTTP/1.1 302 Found\r\nLocation: http://127.0.0.1:9/private\r\nContent-Length: 0\r\nConnection: close\r\n\r\n",
                )
                .expect("write redirect response");
        });

        let error = test_runtime().block_on(async {
            let client = http_client_builder(1_000, FetchDestinationPolicy::PublicOnly, None)
                .resolve("public.test", listener_address)
                .build()
                .expect("build redirect test client");
            client
                .get(format!("http://public.test:{}/", listener_address.port()))
                .send()
                .await
                .expect_err("private redirect must be rejected")
        });
        server.join().expect("redirect test server should exit");

        let policy_error =
            destination_policy_error(&error).expect("policy error should survive reqwest wrapping");
        assert!(
            policy_error.is_policy_blocked(),
            "classification must come from the error type, not its message text"
        );
        assert_eq!(
            policy_error,
            FetchDestinationError::blocked_host(DestinationHostClass::Loopback),
            "the redirect target must retain its typed loopback policy classification"
        );
        let message = policy_error.to_string();
        assert!(message.contains("public-only"));
        assert!(message.contains("loopback"));
    }

    #[test]
    fn public_only_client_ignores_ambient_system_proxy_env_vars() {
        // reqwest enables system-proxy discovery by default: if HTTP_PROXY
        // were honored here, the request below would be routed to
        // `fake_proxy` (which resolves the destination itself, bypassing
        // PolicyDnsResolver) instead of connecting directly to
        // `direct_server`. Bound both sides so a regression fails fast
        // instead of hanging: the client's own 1s timeout bounds the
        // request, and `direct_server`'s accept loop is bounded to slightly
        // longer than that.
        let direct_listener = TcpListener::bind("127.0.0.1:0").expect("bind direct test server");
        let direct_address = direct_listener
            .local_addr()
            .expect("read direct server address");
        let direct_server = thread::spawn(move || -> bool {
            direct_listener
                .set_nonblocking(true)
                .expect("direct listener should support nonblocking mode");
            let deadline = Instant::now() + Duration::from_millis(1_500);
            loop {
                match direct_listener.accept() {
                    Ok((mut stream, _)) => {
                        stream
                            .set_nonblocking(false)
                            .expect("accepted stream should support blocking mode");
                        read_http_request_headers(&mut stream);
                        stream
                            .write_all(
                                b"HTTP/1.1 200 OK\r\nContent-Length: 2\r\nConnection: close\r\n\r\nok",
                            )
                            .expect("write direct response");
                        return true;
                    }
                    Err(error) if error.kind() == io::ErrorKind::WouldBlock => {
                        if Instant::now() >= deadline {
                            return false;
                        }
                        thread::sleep(Duration::from_millis(10));
                    }
                    Err(error) => panic!("unexpected direct listener error: {error}"),
                }
            }
        });

        let fake_proxy = TcpListener::bind("127.0.0.1:0").expect("bind fake proxy listener");
        let fake_proxy_address = fake_proxy.local_addr().expect("read fake proxy address");
        fake_proxy
            .set_nonblocking(true)
            .expect("fake proxy listener should support nonblocking mode");

        let response = with_env_var_locked(
            "HTTP_PROXY",
            &format!("http://{fake_proxy_address}"),
            || {
                test_runtime().block_on(async {
                    let client =
                        http_client_builder(1_000, FetchDestinationPolicy::PublicOnly, None)
                            .resolve("public.test", direct_address)
                            .build()
                            .expect("build proxy-env test client");
                    client
                        .get(format!("http://public.test:{}/", direct_address.port()))
                        .send()
                        .await
                })
            },
        );

        let reached_direct_server = direct_server
            .join()
            .expect("direct server thread should not panic");

        match fake_proxy.accept() {
            Err(error) if error.kind() == io::ErrorKind::WouldBlock => {}
            Ok(_) => panic!(
                "PublicOnly client must not route through the ambient HTTP_PROXY environment variable"
            ),
            Err(error) => panic!("unexpected fake proxy listener error: {error}"),
        }

        assert!(
            reached_direct_server,
            "PublicOnly client must reach the destination directly, not through the ambient proxy"
        );
        let response = response.expect("direct request should succeed");
        assert_eq!(response.status(), 200);
    }
}
