#[cfg(test)]
use crate::wbxml_decoder::decode_wml13;
use crate::wbxml_decoder::{
    decode_wbxml, DecodedWbxmlDocument, WbxmlDocumentKind, WML13_DECODER_ID,
};
use mime::{Mime, CHARSET};

const MAX_DECODED_WBXML_BYTES: usize = 2 * 1024 * 1024;
pub(crate) const WMLC_MEDIA_TYPE: &str = "application/vnd.wap.wmlc";

enum WbxmlMediaType {
    Generic,
    Typed(WbxmlDocumentKind),
}

impl WbxmlMediaType {
    fn from_essence(media_type: &str) -> Option<Self> {
        match media_type {
            "application/vnd.wap.wbxml" => Some(Self::Generic),
            WMLC_MEDIA_TYPE => Some(Self::Typed(WbxmlDocumentKind::Wml13)),
            "application/vnd.wap.sic" => Some(Self::Typed(WbxmlDocumentKind::ServiceIndication10)),
            "application/vnd.wap.slc" => Some(Self::Typed(WbxmlDocumentKind::ServiceLoading10)),
            "application/vnd.wap.coc" => Some(Self::Typed(WbxmlDocumentKind::CacheOperation10)),
            "application/vnd.wap.channelc" => Some(Self::Typed(WbxmlDocumentKind::Channel12)),
            _ => None,
        }
    }
}

pub(crate) fn is_wbxml_media_type(essence: &str) -> bool {
    WbxmlMediaType::from_essence(essence).is_some()
}

#[cfg(test)]
pub(crate) fn decode_wmlc(payload: &[u8]) -> Result<String, String> {
    decode_wml13(payload, MAX_DECODED_WBXML_BYTES)
}

/// Decode WBXML 1.3 using the media type and the document public ID.
///
/// SI 1.0 OPAQUE dates on `indication` are returned as UTC XML attributes.
/// The document kind describes the decoded XML vocabulary.
pub fn decode_wbxml_for_content_type(
    payload: &[u8],
    content_type: &str,
) -> Result<DecodedWbxmlDocument, String> {
    let media_type = content_type
        .parse::<Mime>()
        .map_err(|error| format!("WBXML decode failed: invalid MIME media type: {error}"))?;
    let route = WbxmlMediaType::from_essence(media_type.essence_str()).ok_or_else(|| {
        format!(
            "WBXML decode failed: MIME media type {:?} has no selected token table",
            media_type.essence_str()
        )
    })?;
    let expected_kind = match route {
        WbxmlMediaType::Generic => None,
        WbxmlMediaType::Typed(kind) => Some(kind),
    };
    if expected_kind == Some(WbxmlDocumentKind::Channel12) {
        if let Some(version) = media_type.get_param("version") {
            if version.as_str() != "1.2" {
                return Err(format!(
                    "WBXML decode failed: unsupported Channel MIME version {:?}",
                    version.as_str()
                ));
            }
        }
    }
    let external_charset = media_type.get_param(CHARSET).map(|value| value.as_str());
    decode_wbxml(
        payload,
        MAX_DECODED_WBXML_BYTES,
        external_charset,
        expected_kind,
    )
}

pub fn preflight_wbxml_decoder() -> Result<String, String> {
    Ok(WML13_DECODER_ID.to_string())
}

#[cfg(test)]
#[path = "../tests/support/fuzz_lite.rs"]
mod fuzz_lite;

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn decode_wbxml_for_content_type_rejects_media_types_without_a_token_table() {
        let error = decode_wbxml_for_content_type(&[], "application/json")
            .expect_err("unsupported media type should be rejected before decoding");
        assert!(error.contains("no selected token table"));
    }

    fn wbxml_sample_corpus() -> Vec<Vec<u8>> {
        let root = std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("wbxml_samples");
        let mut samples: Vec<Vec<u8>> = std::fs::read_dir(&root)
            .expect("wbxml_samples directory should be readable")
            .filter_map(Result::ok)
            .map(|entry| entry.path())
            .filter(|path| path.extension().and_then(|ext| ext.to_str()) == Some("wbxml"))
            .map(|path| std::fs::read(&path).unwrap_or_else(|_| panic!("failed reading {path:?}")))
            .collect();
        samples.sort();
        samples
    }

    fn check_wbxml_mutations(count: usize) {
        fuzz_lite::check_mutations("WBXML", &wbxml_sample_corpus(), count, |input| {
            decode_wbxml_for_content_type(input, WMLC_MEDIA_TYPE).map(|doc| (doc.kind, doc.xml))
        });
    }

    #[test]
    fn wbxml_default_mutation_subset() {
        check_wbxml_mutations(fuzz_lite::DEFAULT_MUTATIONS);
    }

    #[test]
    #[ignore = "extended mutation pass; run manually with --release"]
    fn decode_wbxml_for_content_type_never_panics_on_mutated_valid_wbxml() {
        check_wbxml_mutations(fuzz_lite::FULL_MUTATIONS);
    }
}
