// Monta un video guida verticale (1080 × 1920) da schermate dell'app e didascalie.
// Uso: swift strumenti/video-guida.swift scaletta.json uscita.mp4
// La scaletta è un elenco di scene: { "immagine": "percorso.png" (o null per un cartello di solo testo),
//   "passo": "3 · Misure", "testo": "Le misure in millimetri", "durata": 4.5,
//   "evidenzia": { "x": 0, "y": 0, "w": 100, "h": 50 } (in pixel della schermata, facoltativo) }
// Niente musica: i tecnici la guardano in casa d'altri, spesso senza audio.
import AVFoundation
import AppKit
import CoreText

struct Riquadro: Decodable { let x: Double; let y: Double; let w: Double; let h: Double }
struct Scena: Decodable { let immagine: String?; let passo: String?; let testo: String; let durata: Double; let evidenzia: Riquadro? }

let argomenti = CommandLine.arguments
guard argomenti.count == 3 else { print("uso: swift video-guida.swift scaletta.json uscita.mp4"); exit(1) }
let scene = try JSONDecoder().decode([Scena].self, from: Data(contentsOf: URL(fileURLWithPath: argomenti[1])))
let uscita = URL(fileURLWithPath: argomenti[2])
try? FileManager.default.removeItem(at: uscita)

let L = 1080, H = 1920, fps: Int32 = 30
let fondo = CGColor(red: 6/255, green: 6/255, blue: 6/255, alpha: 1)
let bianco = CGColor(red: 242/255, green: 240/255, blue: 234/255, alpha: 1)
let arancio = CGColor(red: 1, green: 90/255, blue: 31/255, alpha: 1)

let scrittore = try AVAssetWriter(outputURL: uscita, fileType: .mp4)
let ingresso = AVAssetWriterInput(mediaType: .video, outputSettings: [
  AVVideoCodecKey: AVVideoCodecType.h264, AVVideoWidthKey: L, AVVideoHeightKey: H,
  AVVideoCompressionPropertiesKey: [AVVideoAverageBitRateKey: 1_200_000]])
let adattatore = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: ingresso, sourcePixelBufferAttributes: [
  kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32ARGB, kCVPixelBufferWidthKey as String: L, kCVPixelBufferHeightKey as String: H])
scrittore.add(ingresso)
scrittore.startWriting()
scrittore.startSession(atSourceTime: .zero)

// Testo a capo dentro un riquadro, dall'alto (coordinate CoreGraphics: y cresce verso l'alto).
func scrivi(_ ctx: CGContext, _ testo: String, dimensione: CGFloat, grassetto: Bool, colore: CGColor, cima: CGFloat, margine: CGFloat = 80) -> CGFloat {
  let font = NSFont(name: grassetto ? "HelveticaNeue-Bold" : "HelveticaNeue", size: dimensione) ?? NSFont.systemFont(ofSize: dimensione)
  let stile = NSMutableParagraphStyle(); stile.lineSpacing = dimensione * 0.18
  let attr = NSAttributedString(string: testo, attributes: [.font: font, .foregroundColor: NSColor(cgColor: colore)!, .paragraphStyle: stile])
  let impag = CTFramesetterCreateWithAttributedString(attr)
  let largh = CGFloat(L) - margine * 2
  let misura = CTFramesetterSuggestFrameSizeWithConstraints(impag, CFRange(), nil, CGSize(width: largh, height: 2000), nil)
  let percorso = CGPath(rect: CGRect(x: margine, y: CGFloat(H) - cima - misura.height, width: largh, height: misura.height), transform: nil)
  CTFrameDraw(CTFramesetterCreateFrame(impag, CFRange(), percorso, nil), ctx)
  return misura.height
}

var tempo = 0.0
for scena in scene {
  let immagine: CGImage? = scena.immagine.flatMap { NSImage(contentsOfFile: $0)?.cgImage(forProposedRect: nil, context: nil, hints: nil) }
  let fotogrammi = Int(scena.durata * Double(fps))
  for f in 0..<fotogrammi {
    while !ingresso.isReadyForMoreMediaData { usleep(2000) }
    var pb: CVPixelBuffer?
    CVPixelBufferPoolCreatePixelBuffer(nil, adattatore.pixelBufferPool!, &pb)
    guard let buffer = pb else { continue }
    CVPixelBufferLockBaseAddress(buffer, [])
    let ctx = CGContext(data: CVPixelBufferGetBaseAddress(buffer), width: L, height: H, bitsPerComponent: 8,
                        bytesPerRow: CVPixelBufferGetBytesPerRow(buffer), space: CGColorSpaceCreateDeviceRGB(),
                        bitmapInfo: CGImageAlphaInfo.noneSkipFirst.rawValue)!
    ctx.setFillColor(fondo); ctx.fill(CGRect(x: 0, y: 0, width: L, height: H))
    // Entrata morbida: le prime 0,3 s la scena sale dal nero.
    let entrata = min(1.0, Double(f) / (0.3 * Double(fps)))
    ctx.setAlpha(CGFloat(entrata))
    var cima: CGFloat = 110
    if let passo = scena.passo { cima += scrivi(ctx, passo.uppercased(), dimensione: 40, grassetto: true, colore: arancio, cima: cima) + 18 }
    if let img = immagine {
      cima += scrivi(ctx, scena.testo, dimensione: 60, grassetto: true, colore: bianco, cima: cima) + 50
      // Schermata del telefono sotto la didascalia, con angoli arrotondati.
      let spazio = CGFloat(H) - cima - 80
      let k = min(spazio / CGFloat(img.height), (CGFloat(L) - 160) / CGFloat(img.width))
      let w = CGFloat(img.width) * k, h = CGFloat(img.height) * k
      let x = (CGFloat(L) - w) / 2, y = CGFloat(H) - cima - h
      ctx.saveGState()
      ctx.addPath(CGPath(roundedRect: CGRect(x: x, y: y, width: w, height: h), cornerWidth: 36, cornerHeight: 36, transform: nil))
      ctx.clip(); ctx.draw(img, in: CGRect(x: x, y: y, width: w, height: h)); ctx.restoreGState()
      ctx.setStrokeColor(CGColor(gray: 1, alpha: 0.18)); ctx.setLineWidth(3)
      ctx.addPath(CGPath(roundedRect: CGRect(x: x, y: y, width: w, height: h), cornerWidth: 36, cornerHeight: 36, transform: nil)); ctx.strokePath()
      if let e = scena.evidenzia {
        // Riquadro arancio sul punto da guardare; pulsa leggermente per farsi notare.
        let pulsa = 1 + 0.025 * sin(Double(f) / Double(fps) * 2 * .pi * 1.2)
        let r = CGRect(x: x + CGFloat(e.x) * k, y: y + h - CGFloat(e.y + e.h) * k, width: CGFloat(e.w) * k, height: CGFloat(e.h) * k)
          .insetBy(dx: -14 * CGFloat(pulsa), dy: -14 * CGFloat(pulsa))
        ctx.setStrokeColor(arancio); ctx.setLineWidth(9)
        ctx.addPath(CGPath(roundedRect: r, cornerWidth: 22, cornerHeight: 22, transform: nil)); ctx.strokePath()
      }
    } else {
      // Cartello di solo testo, al centro.
      _ = scrivi(ctx, scena.testo, dimensione: 84, grassetto: true, colore: bianco, cima: CGFloat(H) * 0.36)
    }
    CVPixelBufferUnlockBaseAddress(buffer, [])
    adattatore.append(buffer, withPresentationTime: CMTime(value: CMTimeValue(tempo * Double(fps)) + CMTimeValue(f), timescale: fps))
  }
  tempo += Double(fotogrammi) / Double(fps)
}
ingresso.markAsFinished()
let fatto = DispatchSemaphore(value: 0)
scrittore.finishWriting { fatto.signal() }
fatto.wait()
print(scrittore.status == .completed ? "video pronto: \(uscita.path) (\(String(format: "%.1f", tempo)) s)" : "errore: \(String(describing: scrittore.error))")
