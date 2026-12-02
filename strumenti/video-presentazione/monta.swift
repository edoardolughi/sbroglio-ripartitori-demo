// Video di presentazione in stile «tech»: frasi brevi e grandi che salgono, l'iPhone che entra con calma,
// zoom morbidi sui dettagli, tanto spazio vuoto. Verticale 1080×1920, 30 fotogrammi al secondo.
// Uso (dalla cartella del deposito):
//   DEVELOPER_DIR=/Library/Developer/CommandLineTools swift strumenti/video-presentazione/monta.swift \
//     strumenti/video-presentazione/copione.json uscita.mp4 [musica.wav|mp3]
// Il copione è un elenco di scene: { "tipo": "logo" | "telefono" | "chiusura", "titolo", "sotto", "durata",
//   "immagine": "schermata.png", "zoom": "nome del riquadro in riquadri.json", "zoomForza": 1.6 }
import AVFoundation
import AppKit
import CoreText

struct Scena: Decodable { let tipo: String; let titolo: String?; let sotto: String?; let durata: Double; let immagine: String?; let zoom: String?; let zoomForza: Double? }
struct Riquadro: Decodable { let x: Double; let y: Double; let w: Double; let h: Double }

let arg = CommandLine.arguments
guard arg.count >= 3 else { print("uso: monta.swift copione.json uscita.mp4 [musica]"); exit(1) }
let cartella = URL(fileURLWithPath: arg[1]).deletingLastPathComponent()
let scene = try JSONDecoder().decode([Scena].self, from: Data(contentsOf: URL(fileURLWithPath: arg[1])))
let riquadri = (try? JSONDecoder().decode([String: Riquadro].self, from: Data(contentsOf: cartella.appendingPathComponent("riquadri.json")))) ?? [:]
let uscitaFinale = URL(fileURLWithPath: arg[2])
let musica = arg.count >= 4 ? URL(fileURLWithPath: arg[3]) : nil
let soloVideo = musica == nil ? uscitaFinale : uscitaFinale.deletingPathExtension().appendingPathExtension("muto.mp4")
try? FileManager.default.removeItem(at: soloVideo)

// ── carattere: Open Sans dell'app (come il sito di SEAR); se non si carica, Helvetica Neue
let radice = cartella.deletingLastPathComponent().deletingLastPathComponent()
for peso in ["400", "600", "700"] {
  CTFontManagerRegisterFontsForURL(radice.appendingPathComponent("lib/open-sans/open-sans-latin-\(peso)-normal.woff2") as CFURL, .process, nil)
}
func carattere(_ dim: CGFloat, _ peso: String) -> NSFont {
  let nomi = peso == "bold" ? ["OpenSans-Bold", "Open Sans Bold", "HelveticaNeue-Bold"] : peso == "semi" ? ["OpenSans-SemiBold", "Open Sans SemiBold", "HelveticaNeue-Medium"] : ["OpenSans-Regular", "Open Sans", "HelveticaNeue"]
  for n in nomi { if let f = NSFont(name: n, size: dim) { return f } }
  return NSFont.systemFont(ofSize: dim, weight: peso == "bold" ? .bold : .regular)
}
print("carattere:", carattere(40, "bold").fontName)

// ── colori SEAR
let L = 1080, H = 1920, fps: Int32 = 30
let BARRA: CGFloat = 0.056   // altezza della barra di stato, in proporzione allo schermo
func rgb(_ h: Int, _ a: CGFloat = 1) -> CGColor { CGColor(red: CGFloat((h >> 16) & 255) / 255, green: CGFloat((h >> 8) & 255) / 255, blue: CGFloat(h & 255) / 255, alpha: a) }
let blunotte = rgb(0x090A4F), grigio = rgb(0x4A5361), bluSear = rgb(0x0A428A)

// ── curve di movimento
func easeOut(_ t: Double) -> Double { let x = min(max(t, 0), 1); return 1 - pow(1 - x, 4) }
func easeInOut(_ t: Double) -> Double { let x = min(max(t, 0), 1); return x < 0.5 ? 8 * x * x * x * x : 1 - pow(-2 * x + 2, 4) / 2 }
func fra(_ t: Double, _ a: Double, _ b: Double) -> Double { (t - a) / (b - a) }

let logo = NSImage(contentsOf: radice.appendingPathComponent("marchio/sear-logo.png"))?.cgImage(forProposedRect: nil, context: nil, hints: nil)

func testo(_ ctx: CGContext, _ s: String, _ font: NSFont, _ colore: CGColor, cima: CGFloat, alfa: CGFloat, dy: CGFloat, centrato: Bool = true, margine: CGFloat = 90, interlinea: CGFloat = 0.12) -> CGFloat {
  let st = NSMutableParagraphStyle(); st.alignment = centrato ? .center : .left; st.lineSpacing = font.pointSize * interlinea
  let col = NSColor(cgColor: colore)!.withAlphaComponent(alfa)
  let attr = NSAttributedString(string: s, attributes: [.font: font, .foregroundColor: col, .paragraphStyle: st, .kern: font.pointSize > 70 ? -1.2 : -0.2])
  let fs = CTFramesetterCreateWithAttributedString(attr), larg = CGFloat(L) - margine * 2
  let m = CTFramesetterSuggestFrameSizeWithConstraints(fs, CFRange(), nil, CGSize(width: larg, height: 1200), nil)
  let r = CGRect(x: margine, y: CGFloat(H) - cima - m.height - dy, width: larg, height: m.height + 4)
  CTFrameDraw(CTFramesetterCreateFrame(fs, CFRange(), CGPath(rect: r, transform: nil), nil), ctx)
  return m.height
}

func sfondo(_ ctx: CGContext) {
  let g = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(), colors: [rgb(0xFFFFFF), rgb(0xEEF2F7)] as CFArray, locations: [0, 1])!
  ctx.drawLinearGradient(g, start: CGPoint(x: 0, y: H), end: CGPoint(x: 0, y: 0), options: [])
}

// iPhone: cornice nera, angoli tondi, ombra morbida. Restituisce il rettangolo dello schermo.
func telefono(_ ctx: CGContext, _ img: CGImage, centro: CGPoint, altezza: CGFloat, alfa: CGFloat, zoom: (Riquadro, CGFloat)?) {
  let schermoH = altezza, schermoW = schermoH * CGFloat(img.width) / CGFloat(img.height)
  let bordo: CGFloat = altezza * 0.018, raggio = schermoW * 0.13
  var scala: CGFloat = 1, spostX: CGFloat = 0, spostY: CGFloat = 0
  if let (r, k) = zoom, k > 1.0001 {
    // porta il centro del riquadro verso il centro del telefono mentre ingrandisce
    let px = (CGFloat(r.x + r.w / 2) / CGFloat(img.width) - 0.5) * schermoW, py = (0.5 - CGFloat(r.y + r.h / 2) / CGFloat(img.height) - BARRA) * schermoH
    scala = k; spostX = -px * (k - 1); spostY = -py * (k - 1)
  }
  ctx.saveGState()
  ctx.setAlpha(alfa)
  ctx.translateBy(x: centro.x + spostX, y: centro.y + spostY); ctx.scaleBy(x: scala, y: scala)
  let corpo = CGRect(x: -schermoW / 2 - bordo, y: -schermoH / 2 - bordo, width: schermoW + bordo * 2, height: schermoH + bordo * 2)
  ctx.setShadow(offset: CGSize(width: 0, height: -40), blur: 90, color: rgb(0x0A1A3A, 0.28))
  ctx.addPath(CGPath(roundedRect: corpo, cornerWidth: raggio + bordo, cornerHeight: raggio + bordo, transform: nil)); ctx.setFillColor(rgb(0x111214)); ctx.fillPath()
  ctx.setShadow(offset: .zero, blur: 0, color: nil)
  let schermo = CGRect(x: -schermoW / 2, y: -schermoH / 2, width: schermoW, height: schermoH)
  ctx.saveGState(); ctx.addPath(CGPath(roundedRect: schermo, cornerWidth: raggio, cornerHeight: raggio, transform: nil)); ctx.clip()
  // Barra di stato come su un iPhone vero: l'app parte sotto (l'immagine scende, il fondo si taglia).
  let barraH = schermoH * BARRA
  ctx.setFillColor(rgb(0xFFFFFF)); ctx.fill(CGRect(x: schermo.minX, y: schermo.maxY - barraH, width: schermoW, height: barraH))
  ctx.interpolationQuality = .high
  ctx.draw(img, in: CGRect(x: schermo.minX, y: schermo.minY - barraH, width: schermoW, height: schermoH))
  let ora = NSAttributedString(string: "9:41", attributes: [.font: carattere(barraH * 0.36, "semi"), .foregroundColor: NSColor.black])
  let lineaOra = CTLineCreateWithAttributedString(ora)
  ctx.textPosition = CGPoint(x: schermo.minX + schermoW * 0.12, y: schermo.maxY - barraH * 0.62); CTLineDraw(lineaOra, ctx)
  let bw = schermoW * 0.065, bh = barraH * 0.26, bx = schermo.maxX - schermoW * 0.12 - bw, by = schermo.maxY - barraH * 0.66
  ctx.setStrokeColor(rgb(0x000000, 0.45)); ctx.setLineWidth(2)
  ctx.addPath(CGPath(roundedRect: CGRect(x: bx, y: by, width: bw, height: bh), cornerWidth: bh * 0.3, cornerHeight: bh * 0.3, transform: nil)); ctx.strokePath()
  ctx.setFillColor(rgb(0x000000)); ctx.fill(CGRect(x: bx + 3, y: by + 3, width: (bw - 6) * 0.8, height: bh - 6))
  for i in 0..<4 { let hh = bh * CGFloat(i + 1) / 4; ctx.fill(CGRect(x: bx - bw * 1.15 + CGFloat(i) * bw * 0.22, y: by, width: bw * 0.14, height: hh)) }
  ctx.restoreGState()
  // isola dinamica
  let isola = CGRect(x: -schermoW * 0.16, y: schermoH / 2 - schermoH * 0.034, width: schermoW * 0.32, height: schermoH * 0.022)
  ctx.addPath(CGPath(roundedRect: isola, cornerWidth: isola.height / 2, cornerHeight: isola.height / 2, transform: nil)); ctx.setFillColor(rgb(0x000000)); ctx.fillPath()
  ctx.restoreGState()
}

// ── scrittura del video
let w = try AVAssetWriter(outputURL: soloVideo, fileType: .mp4)
let ing = AVAssetWriterInput(mediaType: .video, outputSettings: [AVVideoCodecKey: AVVideoCodecType.h264, AVVideoWidthKey: L, AVVideoHeightKey: H,
  AVVideoCompressionPropertiesKey: [AVVideoAverageBitRateKey: 6_000_000, AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel]])
let ad = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: ing, sourcePixelBufferAttributes: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32ARGB, kCVPixelBufferWidthKey as String: L, kCVPixelBufferHeightKey as String: H])
w.add(ing); w.startWriting(); w.startSession(atSourceTime: .zero)

var indice: Int64 = 0
for sc in scene {
  let img = sc.immagine.flatMap { NSImage(contentsOf: cartella.appendingPathComponent($0))?.cgImage(forProposedRect: nil, context: nil, hints: nil) }
  let n = Int(sc.durata * Double(fps))
  for f in 0..<n {
    let t = Double(f) / Double(fps), uscitaT = sc.durata - t  // secondi alla fine della scena
    while !ing.isReadyForMoreMediaData { usleep(1000) }
    var pb: CVPixelBuffer?; CVPixelBufferPoolCreatePixelBuffer(nil, ad.pixelBufferPool!, &pb); guard let b = pb else { continue }
    CVPixelBufferLockBaseAddress(b, [])
    let ctx = CGContext(data: CVPixelBufferGetBaseAddress(b), width: L, height: H, bitsPerComponent: 8, bytesPerRow: CVPixelBufferGetBytesPerRow(b), space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipFirst.rawValue)!
    sfondo(ctx)
    // uscita: tutto sfuma negli ultimi 0,3 s (tranne l'ultima scena, che resta)
    let fuori = sc.tipo == "chiusura" ? 1.0 : min(1, uscitaT / 0.3)
    let aTit = CGFloat(easeOut(fra(t, 0.05, 0.65)) * fuori), dyTit = CGFloat((1 - easeOut(fra(t, 0.05, 0.75))) * 46)
    let aSot = CGFloat(easeOut(fra(t, 0.2, 0.8)) * fuori), dySot = CGFloat((1 - easeOut(fra(t, 0.2, 0.9))) * 36)
    switch sc.tipo {
    case "logo", "chiusura":
      if let lg = logo {
        let k = 0.94 + 0.06 * easeOut(fra(t, 0, 0.9)), lw = 560 * k, lh = lw * CGFloat(lg.height) / CGFloat(lg.width)
        ctx.saveGState(); ctx.setAlpha(CGFloat(easeOut(fra(t, 0, 0.6)) * fuori))
        ctx.draw(lg, in: CGRect(x: (CGFloat(L) - lw) / 2, y: CGFloat(H) * 0.56, width: lw, height: lh)); ctx.restoreGState()
      }
      if let ti = sc.titolo { _ = testo(ctx, ti, carattere(64, "bold"), blunotte, cima: CGFloat(H) * 0.46, alfa: CGFloat(easeOut(fra(t, 0.35, 0.95)) * fuori), dy: CGFloat((1 - easeOut(fra(t, 0.35, 1.0))) * 30)) }
      if let so = sc.sotto { _ = testo(ctx, so, carattere(36, "regular"), grigio, cima: CGFloat(H) * 0.46 + 110, alfa: CGFloat(easeOut(fra(t, 0.6, 1.2)) * fuori), dy: 0) }
    default:
      var cima: CGFloat = 150
      if let ti = sc.titolo { cima += testo(ctx, ti, carattere(92, "bold"), blunotte, cima: cima, alfa: aTit, dy: dyTit, interlinea: 0.02) + 22 }
      if let so = sc.sotto { cima += testo(ctx, so, carattere(40, "regular"), grigio, cima: cima, alfa: aSot, dy: dySot, interlinea: 0.2) }
      if let im = img {
        // il telefono sale da sotto, poi deriva piano; lo zoom parte a metà scena
        let entra = easeOut(fra(t, 0.1, 1.0))
        let alto: CGFloat = 1180, base = CGFloat(H) - cima - 70 - alto / 2
        let deriva = CGFloat(t / sc.durata) * 14
        let centro = CGPoint(x: CGFloat(L) / 2, y: base - 12 + deriva - CGFloat(1 - entra) * 220)
        var z: (Riquadro, CGFloat)? = nil
        if let nome = sc.zoom, let r = riquadri[nome] { z = (r, 1 + CGFloat((sc.zoomForza ?? 1.6) - 1) * CGFloat(easeInOut(fra(t, sc.durata * 0.32, sc.durata * 0.82)))) }
        // lo zoom resta sotto i titoli
        ctx.saveGState(); ctx.clip(to: CGRect(x: 0, y: 0, width: CGFloat(L), height: CGFloat(H) - cima - 24))
        telefono(ctx, im, centro: centro, altezza: alto, alfa: CGFloat(entra * fuori), zoom: z)
        ctx.restoreGState()
        // sfumatura morbida sul bordo alto (quando lo zoom spinge il telefono sotto i titoli)
        let yb = CGFloat(H) - cima - 24, fondo = rgb(0xF9FAFC)
        let sf = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(), colors: [fondo, rgb(0xF9FAFC, 0)] as CFArray, locations: [0, 1])!
        ctx.drawLinearGradient(sf, start: CGPoint(x: 0, y: yb + 2), end: CGPoint(x: 0, y: yb - 90), options: [])
      }
    }
    CVPixelBufferUnlockBaseAddress(b, [])
    ad.append(b, withPresentationTime: CMTime(value: indice, timescale: fps)); indice += 1
  }
}
ing.markAsFinished()
let s1 = DispatchSemaphore(value: 0); w.finishWriting { s1.signal() }; s1.wait()
let durata = Double(indice) / Double(fps)
print(w.status == .completed ? "video: \(soloVideo.lastPathComponent) (\(String(format: "%.1f", durata)) s)" : "errore: \(String(describing: w.error))")

// ── musica: si taglia alla durata del video, con 1,5 s di dissolvenza finale
if let mu = musica {
  try? FileManager.default.removeItem(at: uscitaFinale)
  let comp = AVMutableComposition()
  let v = AVURLAsset(url: soloVideo), a = AVURLAsset(url: mu)
  let tv = comp.addMutableTrack(withMediaType: .video, preferredTrackID: kCMPersistentTrackID_Invalid)!
  try tv.insertTimeRange(CMTimeRange(start: .zero, duration: v.duration), of: v.tracks(withMediaType: .video)[0], at: .zero)
  let ta = comp.addMutableTrack(withMediaType: .audio, preferredTrackID: kCMPersistentTrackID_Invalid)!
  try ta.insertTimeRange(CMTimeRange(start: .zero, duration: min(v.duration, a.duration)), of: a.tracks(withMediaType: .audio)[0], at: .zero)
  let mix = AVMutableAudioMix(), par = AVMutableAudioMixInputParameters(track: ta)
  par.setVolumeRamp(fromStartVolume: 1, toEndVolume: 0, timeRange: CMTimeRange(start: CMTimeSubtract(v.duration, CMTime(seconds: 1.5, preferredTimescale: 600)), duration: CMTime(seconds: 1.5, preferredTimescale: 600)))
  mix.inputParameters = [par]
  let es = AVAssetExportSession(asset: comp, presetName: AVAssetExportPresetHighestQuality)!
  es.outputURL = uscitaFinale; es.outputFileType = .mp4; es.audioMix = mix
  let s2 = DispatchSemaphore(value: 0); es.exportAsynchronously { s2.signal() }; s2.wait()
  print(es.status == .completed ? "con musica: \(uscitaFinale.lastPathComponent)" : "errore musica: \(String(describing: es.error))")
  try? FileManager.default.removeItem(at: soloVideo)
}
