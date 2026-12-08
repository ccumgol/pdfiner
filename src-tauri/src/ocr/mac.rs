//! Text recognition with Apple's Vision framework (Korean and English).

use objc2::AnyThread;
use objc2::rc::{Retained, autoreleasepool};
use objc2_foundation::{NSArray, NSData, NSDictionary, NSString};
use objc2_vision::{
    VNImageRequestHandler, VNRecognizeTextRequest, VNRecognizedTextObservation, VNRequest,
    VNRequestTextRecognitionLevel,
};

use super::{OcrLine, OcrResult, clean_line};

const LANGUAGES: [&str; 2] = ["ko-KR", "en-US"];

fn line_of(observation: &VNRecognizedTextObservation) -> Option<OcrLine> {
    let text = observation.topCandidates(1).firstObject()?.string().to_string();
    // Vision boxes start at the bottom-left corner.
    let b = unsafe { observation.boundingBox() };
    clean_line(&text, b.origin.x, 1.0 - b.origin.y - b.size.height, b.size.width, b.size.height)
}

pub fn recognize(png: &[u8]) -> Result<OcrResult, String> {
    autoreleasepool(|_| {
        let data = NSData::with_bytes(png);
        let handler = VNImageRequestHandler::initWithData_options(VNImageRequestHandler::alloc(), &data, &NSDictionary::new());
        let request: Retained<VNRecognizeTextRequest> = VNRecognizeTextRequest::new();
        request.setRecognitionLevel(VNRequestTextRecognitionLevel::Accurate);
        request.setUsesLanguageCorrection(true);
        let languages: Vec<Retained<NSString>> = LANGUAGES.iter().map(|l| NSString::from_str(l)).collect();
        request.setRecognitionLanguages(&NSArray::from_retained_slice(&languages));
        let as_request: &VNRequest = &request;
        handler
            .performRequests_error(&NSArray::from_slice(&[as_request]))
            .map_err(|e| format!("text recognition failed: {}", e.localizedDescription()))?;
        let lines = request
            .results()
            .map(|found| found.iter().filter_map(|o| line_of(&o)).collect())
            .unwrap_or_default();
        Ok(OcrResult { lines, missing_korean: false })
    })
}

#[cfg(test)]
mod tests {
    /// Run with `OCR_SAMPLE=<png> cargo test vision -- --ignored --nocapture`.
    #[test]
    #[ignore = "needs a sample picture"]
    fn vision_reads_korean_and_english() {
        let path = std::env::var("OCR_SAMPLE").expect("OCR_SAMPLE");
        let png = std::fs::read(path).expect("sample");
        let found = super::recognize(&png).expect("recognized");
        println!("{:#?}", found.lines);
        let all: Vec<&str> = found.lines.iter().map(|l| l.text.as_str()).collect();
        assert!(all.iter().any(|t| t.contains("Weekly")));
        assert!(all.iter().any(|t| t.contains("예배")));
    }
}
