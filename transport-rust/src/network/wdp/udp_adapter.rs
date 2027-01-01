use crate::network::wdp::datagram::{
    WdpAddress, WdpDatagram, WdpServicePort, WDP_MAX_UDP_PAYLOAD_BYTES,
};
use crate::network::wdp::transport_trait::{DatagramTransport, WdpError, WdpResult};
use std::net::{SocketAddr, UdpSocket};
use std::time::Duration;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct UdpDatagramTransportConfig {
    pub bind_address: String,
    pub read_timeout_ms: Option<u64>,
    /// Exact operator-configured peer that may use a host-side port outside the WDP service
    /// registry (for example, a loopback Docker port mapping).
    pub allowed_peer: Option<SocketAddr>,
}

impl Default for UdpDatagramTransportConfig {
    fn default() -> Self {
        Self {
            bind_address: "127.0.0.1:0".to_string(),
            read_timeout_ms: Some(100),
            allowed_peer: None,
        }
    }
}

pub struct UdpDatagramTransport {
    socket: UdpSocket,
    allowed_peer: Option<SocketAddr>,
}

impl UdpDatagramTransport {
    pub fn new(config: UdpDatagramTransportConfig) -> WdpResult<Self> {
        let socket = UdpSocket::bind(&config.bind_address)
            .map_err(|error| WdpError::TransportUnavailable(error.to_string()))?;
        if let Some(timeout_ms) = config.read_timeout_ms {
            socket
                .set_read_timeout(Some(Duration::from_millis(timeout_ms)))
                .map_err(|error| WdpError::TransportUnavailable(error.to_string()))?;
        }
        Ok(Self {
            socket,
            allowed_peer: config.allowed_peer,
        })
    }

    pub fn local_addr(&self) -> SocketAddr {
        self.socket
            .local_addr()
            .unwrap_or_else(|_| "127.0.0.1:0".parse().expect("literal is valid socket addr"))
    }

    pub(crate) fn set_read_timeout(&self, timeout: Duration) -> WdpResult<()> {
        self.socket
            .set_read_timeout(Some(timeout))
            .map_err(|error| WdpError::TransportUnavailable(error.to_string()))
    }
}

fn socket_addr_from_wdp(
    address: &WdpAddress,
    port: u16,
    allowed_peer: Option<SocketAddr>,
) -> WdpResult<SocketAddr> {
    let destination = address
        .as_socket_addr(port)
        .ok_or(WdpError::AddressTypeUnsupported)?;
    if WdpServicePort::from_u16(port).is_some() || allowed_peer == Some(destination) {
        Ok(destination)
    } else {
        Err(WdpError::DestinationPortUnsupported(port))
    }
}

fn map_udp_error(error: std::io::Error) -> WdpError {
    if error.kind() == std::io::ErrorKind::WouldBlock
        || error.kind() == std::io::ErrorKind::TimedOut
    {
        WdpError::Timeout
    } else {
        WdpError::TransportUnavailable(error.to_string())
    }
}

impl DatagramTransport for UdpDatagramTransport {
    fn send(&mut self, datagram: &WdpDatagram) -> WdpResult<()> {
        if datagram.payload.len() > WDP_MAX_UDP_PAYLOAD_BYTES {
            return Err(WdpError::PayloadOversize {
                actual: datagram.payload.len(),
                max: WDP_MAX_UDP_PAYLOAD_BYTES,
            });
        }

        let destination =
            socket_addr_from_wdp(&datagram.dst_addr, datagram.dst_port, self.allowed_peer)?;
        self.socket
            .send_to(&datagram.payload, destination)
            .map(|_| ())
            .map_err(map_udp_error)
    }

    fn receive(&mut self) -> WdpResult<WdpDatagram> {
        let mut buffer = vec![0u8; WDP_MAX_UDP_PAYLOAD_BYTES.max(1)];
        let (size, source_addr) = self.socket.recv_from(&mut buffer).map_err(map_udp_error)?;
        if size > WDP_MAX_UDP_PAYLOAD_BYTES {
            return Err(WdpError::CorruptOrMalformed);
        }
        let local_addr = self
            .socket
            .local_addr()
            .map_err(|error| WdpError::TransportUnavailable(error.to_string()))?;
        Ok(WdpDatagram {
            src_addr: WdpAddress::from_socket_addr(source_addr),
            dst_addr: WdpAddress::from_socket_addr(local_addr),
            src_port: source_addr.port(),
            dst_port: local_addr.port(),
            payload: buffer[..size].to_vec(),
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn loopback_sender(allowed_peer: Option<SocketAddr>) -> UdpDatagramTransport {
        UdpDatagramTransport::new(UdpDatagramTransportConfig {
            bind_address: "127.0.0.1:0".to_string(),
            read_timeout_ms: None,
            allowed_peer,
        })
        .expect("bind an ephemeral UDP loopback socket")
    }

    fn datagram_to(peer: SocketAddr, payload: Vec<u8>) -> WdpDatagram {
        WdpDatagram {
            src_addr: WdpAddress::ipv4([127, 0, 0, 1]),
            dst_addr: WdpAddress::from_socket_addr(peer),
            src_port: 0,
            dst_port: peer.port(),
            payload,
        }
    }

    #[test]
    fn udp_adapter_reports_an_occupied_bind_address() {
        let occupied = loopback_sender(None);
        let result = UdpDatagramTransport::new(UdpDatagramTransportConfig {
            bind_address: occupied.local_addr().to_string(),
            ..Default::default()
        });
        assert!(matches!(result, Err(WdpError::TransportUnavailable(_))));
    }

    #[test]
    fn udp_adapter_rejects_unknown_destination_port() {
        let mut transport = loopback_sender(None);
        let peer = "127.0.0.1:9000".parse().expect("literal socket address");
        let outbound = datagram_to(peer, b"hello".to_vec());
        assert_eq!(
            transport.send(&outbound),
            Err(WdpError::DestinationPortUnsupported(9000))
        );
    }

    #[test]
    fn udp_adapter_allows_only_the_exact_operator_configured_peer_port() {
        let peer: SocketAddr = "127.0.0.1:49000".parse().expect("literal should parse");
        let address = WdpAddress::from_socket_addr(peer);

        assert_eq!(
            socket_addr_from_wdp(&address, peer.port(), Some(peer))
                .expect("the exact configured peer should be accepted"),
            peer
        );
        assert!(matches!(
            socket_addr_from_wdp(&address, peer.port() + 1, Some(peer)),
            Err(WdpError::DestinationPortUnsupported(49001))
        ));
        assert!(matches!(
            socket_addr_from_wdp(&address, peer.port(), None),
            Err(WdpError::DestinationPortUnsupported(49000))
        ));
    }

    #[test]
    fn udp_adapter_rejects_oversize_payloads() {
        let mut transport = loopback_sender(None);
        let peer = "127.0.0.1:9200".parse().expect("literal socket address");
        let outbound = datagram_to(peer, vec![0xff; WDP_MAX_UDP_PAYLOAD_BYTES + 1]);
        assert_eq!(
            transport.send(&outbound),
            Err(WdpError::PayloadOversize {
                actual: 65_508,
                max: 65_507
            })
        );
    }

    #[test]
    fn udp_adapter_accepts_registered_ports_without_peer_override() {
        // Kannel may already own 9200. Check port policy without binding a service port.
        let address = WdpAddress::ipv4([127, 0, 0, 1]);
        for port in WdpServicePort::ALL {
            let expected = SocketAddr::from(([127, 0, 0, 1], port));
            assert_eq!(socket_addr_from_wdp(&address, port, None), Ok(expected));
        }
    }

    #[test]
    fn udp_send_and_receive_roundtrip_with_exact_dynamic_peer_override() {
        let mut receiver = UdpDatagramTransport::new(UdpDatagramTransportConfig {
            read_timeout_ms: Some(1000),
            ..Default::default()
        })
        .expect("bind a loopback receiver");
        let peer = receiver.local_addr();
        assert!(!WdpServicePort::is_known(peer.port()));
        let mut sender = loopback_sender(Some(peer));
        let outbound = datagram_to(peer, b"mapped-gateway".to_vec());

        sender.send(&outbound).expect("send to configured peer");
        let observed = receiver.receive().expect("receive loopback datagram");
        assert_eq!(
            observed,
            WdpDatagram {
                src_port: sender.local_addr().port(),
                ..outbound
            }
        );
    }
}
