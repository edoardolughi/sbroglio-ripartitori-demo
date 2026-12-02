// Video di presentazione «lancio di prodotto»: tagli secchi sul battito della musica, titoli che si scrivono
// lettera per lettera con il cursore, sottotitoli che compaiono parola per parola, zoom in avanti e indietro,
// iPhone con barra di stato. Verticale 1080×1920, 30 fotogrammi al secondo.
// Uso (dalla cartella strumenti/video-presentazione):
//   DEVELOPER_DIR=/Library/Developer/CommandLineTools swift monta-dinamico.swift copione-30s.json uscita.mp4 musica.mp3
// Copione: { "battito": 0.534, "primo": 0.279, "scene": [ { "tipo", "battiti", "titolo", "sotto", "immagine",
//   "zoom": nome in riquadri.json, "movimento": "avanti" | "indietro" | "fermo", "forza": 1.6, "entra": true } ] }
// La prima scena dura fino al battito «primo + battiti × battito»; le altre «battiti × battito»; l'ultima arriva alla fine della musica.
import AVFoundation
import AppKit
import CoreText

struct Scena: Decodable { let tipo: String; let battiti: Double?; let titolo: String?; let sotto: String?; let immagine: String?; let zoom: String?; let movimento: String?; let forza: Double?; let entra: Bool? }
struct Copione: Decodable { let battito: Double; let primo: Double; let scene: [Scena] }
struct Riquadro: Decodable { let x: Double; let y: Double; let w: Double; let h: Double }

let arg = CommandLine.arguments
guard arg.count >= 3 else { print("uso: monta-dinamico.swift copione.json uscita.mp4 [musica]"); exit(1) }
let cartella = URL(fileURLWithPath: arg[1]).deletingLastPathComponent()
let copione = try JSONDecoder().decode(Copione.self, from: Data(contentsOf: URL(fileURLWithPath: arg[1])))
let riquadri = (try? JSONDecoder().decode([String: Riquadro].self, from: Data(contentsOf: cartella.appendingPathComponent("riquadri.json")))) ?? [:]
let uscitaFinale = URL(fileURLWithPath: arg[2])
let musica = arg.count >= 4 ? URL(fileURLWithPath: arg[3]) : nil
let soloVideo = musica == nil ? uscitaFinale : uscitaFinale.deletingPathExtension().appendingPathExtension("muto.mp4")
try? FileManager.default.removeItem(at: soloVideo)
let durataMusica = musica.map { CMTimeGetSeconds(AVURLAsset(url: $0).duration) } ?? 30

let radice = cartella.deletingLastPathComponent().deletingLastPathComponent()
for peso in ["400", "600", "700"] { CTFontManagerRegisterFontsForURL(radice.appendingPathComponent("lib/open-sans/open-sans-latin-\(peso)-normal.woff2") as CFURL, .process, nil) }
func carattere(_ dim: CGFloat, _ peso: String) -> NSFont {
  let nomi = peso == "bold" ? ["OpenSans-Bold", "HelveticaNeue-Bold"] : peso == "semi" ? ["OpenSans-SemiBold", "HelveticaNeue-Medium"] : ["OpenSans-Regular", "HelveticaNeue"]
  for n in nomi { if let f = NSFont(name: n, size: dim) { return f } }
  return NSFont.systemFont(ofSize: dim)
}

let L = 1080, H = 1920, fps: Int32 = 30
let BARRA: CGFloat = 0.056
func rgb(_ h: Int, _ a: CGFloat = 1) -> CGColor { CGColor(red: CGFloat((h >> 16) & 255) / 255, green: CGFloat((h >> 8) & 255) / 255, blue: CGFloat(h & 255) / 255, alpha: a) }
let blunotte = rgb(0x090A4F), grigio = rgb(0x4A5361), bluSear = rgb(0x0A428A), nero = rgb(0x060606)
func easeOut(_ t: Double) -> Double { let x = min(max(t, 0), 1); return 1 - pow(1 - x, 4) }
func easeOutBack(_ t: Double) -> Double { let x = min(max(t, 0), 1), c = 1.4; return 1 + (c + 1) * pow(x - 1, 3) + c * pow(x - 1, 2) }
func easeInOut(_ t: Double) -> Double { let x = min(max(t, 0), 1); return x < 0.5 ? 8 * x * x * x * x : 1 - pow(-2 * x + 2, 4) / 2 }
func fra(_ t: Double, _ a: Double, _ b: Double) -> Double { (t - a) / (b - a) }
let logo = NSImage(contentsOf: radice.appendingPathComponent("marchio/sear-logo.png"))?.cgImage(forProposedRect: nil, context: nil, hints: nil)

// ── testo animato: «scrive» = lettere che compaiono con il cursore; «parole» = parole che compaiono in fila.
// Il testo è impaginato intero fin dall'inizio (le parole non si spostano mentre compaiono).
func testoAnimato(_ ctx: CGContext, _ s: String, _ font: NSFont, _ colore: CGColor, cima: CGFloat, modo: String, t: Double, inizio: Double, durata: Double, kern: CGFloat = -0.6, interlinea: CGFloat = 0.05, cursore: Bool = true) -> CGFloat {
  let st = NSMutableParagraphStyle(); st.alignment = .center; st.lineSpacing = font.pointSize * interlinea
  let base = NSColor(cgColor: colore)!
  let ns = s as NSString, n = ns.length
  let attr = NSMutableAttributedString(string: s, attributes: [.font: font, .paragraphStyle: st, .kern: kern, .foregroundColor: base.withAlphaComponent(0)])
  var ultimo = -1
  if modo == "scrive" {
    let k = Int((Double(n) * easeOut(fra(t, inizio, inizio + durata))).rounded(.down))
    if k > 0 { attr.addAttribute(.foregroundColor, value: base, range: NSRange(location: 0, length: k)) }
    ultimo = k - 1
  } else {
    // parole: ciascuna sfuma in 0,25 s, una dopo l'altra
    let parole = s.split(separator: " ", omittingEmptySubsequences: false)
    var pos = 0
    for (i, p) in parole.enumerated() {
      let a = easeOut(fra(t, inizio + Double(i) * durata / Double(max(parole.count, 1)), inizio + Double(i) * durata / Double(max(parole.count, 1)) + 0.25))
      let len = (String(p) as NSString).length
      attr.addAttribute(.foregroundColor, value: base.withAlphaComponent(CGFloat(a)), range: NSRange(location: pos, length: len))
      pos += len + 1
    }
  }
  let fs = CTFramesetterCreateWithAttributedString(attr), larg = CGFloat(L) - 160
  let m = CTFramesetterSuggestFrameSizeWithConstraints(fs, CFRange(), nil, CGSize(width: larg, height: 1400), nil)
  let r = CGRect(x: 80, y: CGFloat(H) - cima - m.height, width: larg, height: m.height + 4)
  let frame = CTFramesetterCreateFrame(fs, CFRange(), CGPath(rect: r, transform: nil), nil)
  CTFrameDraw(frame, ctx)
  // cursore: barra blu SEAR dopo l'ultima lettera, lampeggia mentre scrive e poco dopo
  if modo == "scrive" && cursore && ultimo >= 0 && t < inizio + durata + 0.55 && Int(t * 3.2) % 2 == 0 || (modo == "scrive" && cursore && ultimo >= 0 && t < inizio + durata) {
    let linee = CTFrameGetLines(frame) as! [CTLine]
    var origini = [CGPoint](repeating: .zero, count: linee.count); CTFrameGetLineOrigins(frame, CFRange(), &origini)
    for (i, ln) in linee.enumerated() {
      let rg = CTLineGetStringRange(ln)
      if ultimo >= rg.location && ultimo < rg.location + rg.length {
        let x = r.minX + origini[i].x + CTLineGetOffsetForStringIndex(ln, ultimo + 1, nil) + 6
        let y = r.minY + origini[i].y - font.descender * 0.2
        ctx.setFillColor(bluSear); ctx.fill(CGRect(x: x, y: y - font.pointSize * 0.06, width: max(4, font.pointSize * 0.07), height: font.pointSize * 0.92))
      }
    }
  }
  return m.height
}

func sfondo(_ ctx: CGContext) {
  let g = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(), colors: [rgb(0xFFFFFF), rgb(0xEEF2F7)] as CFArray, locations: [0, 1])!
  ctx.drawLinearGradient(g, start: CGPoint(x: 0, y: H), end: CGPoint(x: 0, y: 0), options: [])
}

func telefono(_ ctx: CGContext, _ img: CGImage, centro: CGPoint, altezza: CGFloat, scalaTot: CGFloat, rotazione: CGFloat, zoom: (Riquadro, CGFloat)?) {
  let schermoH = altezza, schermoW = schermoH * CGFloat(img.width) / CGFloat(img.height)
  let bordo: CGFloat = altezza * 0.018, raggio = schermoW * 0.13
  var scala: CGFloat = scalaTot, spostX: CGFloat = 0, spostY: CGFloat = 0
  if let (r, k) = zoom, k > 1.0001 {
    let px = (CGFloat(r.x + r.w / 2) / CGFloat(img.width) - 0.5) * schermoW, py = (0.5 - CGFloat(r.y + r.h / 2) / CGFloat(img.height) - BARRA) * schermoH
    scala = scalaTot * k; spostX = -px * (k - 1) * scalaTot; spostY = -py * (k - 1) * scalaTot
  }
  ctx.saveGState()
  ctx.translateBy(x: centro.x + spostX, y: centro.y + spostY); ctx.rotate(by: rotazione); ctx.scaleBy(x: scala, y: scala)
  let corpo = CGRect(x: -schermoW / 2 - bordo, y: -schermoH / 2 - bordo, width: schermoW + bordo * 2, height: schermoH + bordo * 2)
  ctx.setShadow(offset: CGSize(width: 0, height: -40), blur: 90, color: rgb(0x0A1A3A, 0.28))
  ctx.addPath(CGPath(roundedRect: corpo, cornerWidth: raggio + bordo, cornerHeight: raggio + bordo, transform: nil)); ctx.setFillColor(rgb(0x111214)); ctx.fillPath()
  ctx.setShadow(offset: .zero, blur: 0, color: nil)
  let schermo = CGRect(x: -schermoW / 2, y: -schermoH / 2, width: schermoW, height: schermoH)
  ctx.saveGState(); ctx.addPath(CGPath(roundedRect: schermo, cornerWidth: raggio, cornerHeight: raggio, transform: nil)); ctx.clip()
  let barraH = schermoH * BARRA
  ctx.setFillColor(rgb(0xFFFFFF)); ctx.fill(CGRect(x: schermo.minX, y: schermo.maxY - barraH, width: schermoW, height: barraH))
  ctx.interpolationQuality = .high
  ctx.draw(img, in: CGRect(x: schermo.minX, y: schermo.minY - barraH, width: schermoW, height: schermoH))
  let ora = CTLineCreateWithAttributedString(NSAttributedString(string: "9:41", attributes: [.font: carattere(barraH * 0.36, "semi"), .foregroundColor: NSColor.black]))
  ctx.textPosition = CGPoint(x: schermo.minX + schermoW * 0.12, y: schermo.maxY - barraH * 0.62); CTLineDraw(ora, ctx)
  let bw = schermoW * 0.065, bh = barraH * 0.26, bx = schermo.maxX - schermoW * 0.12 - bw, by = schermo.maxY - barraH * 0.66
  ctx.setStrokeColor(rgb(0x000000, 0.45)); ctx.setLineWidth(2)
  ctx.addPath(CGPath(roundedRect: CGRect(x: bx, y: by, width: bw, height: bh), cornerWidth: bh * 0.3, cornerHeight: bh * 0.3, transform: nil)); ctx.strokePath()
  ctx.setFillColor(rgb(0x000000)); ctx.fill(CGRect(x: bx + 3, y: by + 3, width: (bw - 6) * 0.8, height: bh - 6))
  for i in 0..<4 { ctx.fill(CGRect(x: bx - bw * 1.15 + CGFloat(i) * bw * 0.22, y: by, width: bw * 0.14, height: bh * CGFloat(i + 1) / 4)) }
  ctx.restoreGState()
  let isola = CGRect(x: -schermoW * 0.16, y: schermoH / 2 - schermoH * 0.034, width: schermoW * 0.32, height: schermoH * 0.022)
  ctx.addPath(CGPath(roundedRect: isola, cornerWidth: isola.height / 2, cornerHeight: isola.height / 2, transform: nil)); ctx.setFillColor(rgb(0x000000)); ctx.fillPath()
  ctx.restoreGState()
}

// logotipo della piattaforma Sbroglio: SBROGLIO in maiuscolo, Didot, lettere spaziate
func sbroglio(_ ctx: CGContext, cima: CGFloat, dim: CGFloat, alfa: CGFloat) {
  let f = NSFont(name: "Didot", size: dim) ?? NSFont(name: "Bodoni 72", size: dim) ?? NSFont.systemFont(ofSize: dim)
  let ln = CTLineCreateWithAttributedString(NSAttributedString(string: "SBROGLIO", attributes: [.font: f, .kern: dim * 0.3, .foregroundColor: NSColor(cgColor: nero)!.withAlphaComponent(alfa)]))
  let larg = CTLineGetTypographicBounds(ln, nil, nil, nil) - Double(dim * 0.3)
  ctx.textPosition = CGPoint(x: (CGFloat(L) - CGFloat(larg)) / 2, y: CGFloat(H) - cima - dim); CTLineDraw(ln, ctx)
}

// ── scrittura
let w = try AVAssetWriter(outputURL: soloVideo, fileType: .mp4)
let ing = AVAssetWriterInput(mediaType: .video, outputSettings: [AVVideoCodecKey: AVVideoCodecType.h264, AVVideoWidthKey: L, AVVideoHeightKey: H,
  AVVideoCompressionPropertiesKey: [AVVideoAverageBitRateKey: 6_000_000, AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel]])
let ad = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: ing, sourcePixelBufferAttributes: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32ARGB, kCVPixelBufferWidthKey as String: L, kCVPixelBufferHeightKey as String: H])
w.add(ing); w.startWriting(); w.startSession(atSourceTime: .zero)

// tempi delle scene sul battito
var tempi: [(Double, Double)] = []
var t0 = 0.0
for (i, sc) in copione.scene.enumerated() {
  let fine: Double
  if i == copione.scene.count - 1 { fine = durataMusica }
  else if i == 0 { fine = copione.primo + (sc.battiti ?? 8) * copione.battito }
  else { fine = t0 + (sc.battiti ?? 4) * copione.battito }
  tempi.append((t0, fine)); t0 = fine
}

var indice: Int64 = 0
for (i, sc) in copione.scene.enumerated() {
  let (inizioSc, fineSc) = tempi[i], D = fineSc - inizioSc
  let img = sc.immagine.flatMap { NSImage(contentsOf: cartella.appendingPathComponent($0))?.cgImage(forProposedRect: nil, context: nil, hints: nil) }
  while Double(indice) / Double(fps) < fineSc - 0.0001 {
    let t = Double(indice) / Double(fps) - inizioSc
    while !ing.isReadyForMoreMediaData { usleep(1000) }
    var pb: CVPixelBuffer?; CVPixelBufferPoolCreatePixelBuffer(nil, ad.pixelBufferPool!, &pb); guard let b = pb else { continue }
    CVPixelBufferLockBaseAddress(b, [])
    let ctx = CGContext(data: CVPixelBufferGetBaseAddress(b), width: L, height: H, bitsPerComponent: 8, bytesPerRow: CVPixelBufferGetBytesPerRow(b), space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipFirst.rawValue)!
    // scene del logo: fondo bianco pieno, altrimenti il fondo bianco del PNG di SEAR fa un riquadro sul grigio
    if sc.tipo == "logo" || sc.tipo == "chiusura" { ctx.setFillColor(rgb(0xFFFFFF)); ctx.fill(CGRect(x: 0, y: 0, width: L, height: H)) } else { sfondo(ctx) }
    switch sc.tipo {
    case "logo", "chiusura":
      let chiusura = sc.tipo == "chiusura"
      if let lg = logo {
        let k = CGFloat(0.9 + 0.1 * easeOutBack(fra(t, 0, 0.7))), lw = (chiusura ? 460 : 600) * k, lh = lw * CGFloat(lg.height) / CGFloat(lg.width)
        ctx.saveGState(); ctx.setAlpha(CGFloat(easeOut(fra(t, 0, 0.45))))
        ctx.draw(lg, in: CGRect(x: (CGFloat(L) - lw) / 2, y: CGFloat(H) * (chiusura ? 0.6 : 0.55), width: lw, height: lh)); ctx.restoreGState()
      }
      let cimaT = CGFloat(H) * (chiusura ? 0.43 : 0.49)
      var h: CGFloat = 0
      if let ti = sc.titolo { h = testoAnimato(ctx, ti, carattere(66, "bold"), blunotte, cima: cimaT, modo: "scrive", t: t, inizio: chiusura ? 0.1 : 0.7, durata: chiusura ? 0.45 : 0.8) }
      if let so = sc.sotto { _ = testoAnimato(ctx, so, carattere(38, "regular"), grigio, cima: cimaT + h + 26, modo: "parole", t: t, inizio: chiusura ? 0.7 : 1.7, durata: 1.0, kern: 0, interlinea: 0.18) }
      if chiusura {
        let a = CGFloat(easeOut(fra(t, 0.6, 1.1)))
        _ = testoAnimato(ctx, "con", carattere(30, "regular"), grigio, cima: cimaT + h + 70, modo: "parole", t: t, inizio: 0.6, durata: 0.2, kern: 0)
        sbroglio(ctx, cima: cimaT + h + 122, dim: 60, alfa: a)
      }
    default:
      var cima: CGFloat = 150
      if let ti = sc.titolo { cima += testoAnimato(ctx, ti, carattere(96, "bold"), blunotte, cima: cima, modo: "scrive", t: t, inizio: 0.04, durata: min(0.55, 0.06 * Double(ti.count)), kern: -1.6, interlinea: 0.0) + 20 }
      if let so = sc.sotto { cima += testoAnimato(ctx, so, carattere(42, "regular"), grigio, cima: cima, modo: "parole", t: t, inizio: 0.35, durata: 0.6, kern: 0, interlinea: 0.18) }
      if let im = img {
        let alto: CGFloat = 1180, base = CGFloat(H) - cima - 70 - alto / 2
        // movimento della «camera»: il telefono entra (prima volta), poi si assesta a ogni taglio, e zooma
        let entra = (sc.entra ?? false) ? easeOut(fra(t, 0.0, 0.9)) : 1.0
        let assesta = CGFloat(1.0 + 0.035 * (1 - easeOut(fra(t, 0, 0.35))))
        let rot = (sc.entra ?? false) ? CGFloat((1 - easeOut(fra(t, 0, 1.0))) * -0.06) : 0
        let centro = CGPoint(x: CGFloat(L) / 2, y: base - CGFloat(1 - entra) * 520)
        var z: (Riquadro, CGFloat)? = nil
        let forza = CGFloat(sc.forza ?? 1.6)
        if let nome = sc.zoom, let r = riquadri[nome] {
          switch sc.movimento ?? "avanti" {
          case "indietro": z = (r, 1 + (forza - 1) * CGFloat(1 - easeInOut(fra(t, D * 0.2, D * 0.85))))   // parte vicino, si allontana
          case "fermo": z = (r, forza)
          default: z = (r, 1 + (forza - 1) * CGFloat(easeInOut(fra(t, D * 0.18, D * 0.8))))                  // si avvicina
          }
        }
        let deriva = CGFloat(1 + 0.025 * t / D)
        ctx.saveGState(); ctx.clip(to: CGRect(x: 0, y: 0, width: CGFloat(L), height: CGFloat(H) - cima - 24))
        telefono(ctx, im, centro: centro, altezza: alto, scalaTot: assesta * deriva, rotazione: rot, zoom: z)
        ctx.restoreGState()
        let yb = CGFloat(H) - cima - 24
        let sf = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(), colors: [rgb(0xF9FAFC), rgb(0xF9FAFC, 0)] as CFArray, locations: [0, 1])!
        ctx.drawLinearGradient(sf, start: CGPoint(x: 0, y: yb + 2), end: CGPoint(x: 0, y: yb - 90), options: [])
      }
    }
    // ultima scena: tutto sfuma nel bianco quando la musica chiude
    if i == copione.scene.count - 1 && t > D - 0.6 { ctx.setFillColor(rgb(0xFFFFFF, CGFloat(easeInOut(fra(t, D - 0.6, D))) * 0.0)); ctx.fill(CGRect(x: 0, y: 0, width: L, height: H)) }
    CVPixelBufferUnlockBaseAddress(b, [])
    ad.append(b, withPresentationTime: CMTime(value: indice, timescale: fps)); indice += 1
  }
}
ing.markAsFinished()
let s1 = DispatchSemaphore(value: 0); w.finishWriting { s1.signal() }; s1.wait()
print(w.status == .completed ? "video: \(soloVideo.lastPathComponent) (\(String(format: "%.2f", Double(indice) / Double(fps))) s, tagli a: \(tempi.map { String(format: "%.2f", $0.0) }.joined(separator: " ")))" : "errore: \(String(describing: w.error))")

if let mu = musica {
  try? FileManager.default.removeItem(at: uscitaFinale)
  let comp = AVMutableComposition(), v = AVURLAsset(url: soloVideo), a = AVURLAsset(url: mu)
  let tv = comp.addMutableTrack(withMediaType: .video, preferredTrackID: kCMPersistentTrackID_Invalid)!
  try tv.insertTimeRange(CMTimeRange(start: .zero, duration: v.duration), of: v.tracks(withMediaType: .video)[0], at: .zero)
  let ta = comp.addMutableTrack(withMediaType: .audio, preferredTrackID: kCMPersistentTrackID_Invalid)!
  try ta.insertTimeRange(CMTimeRange(start: .zero, duration: min(v.duration, a.duration)), of: a.tracks(withMediaType: .audio)[0], at: .zero)
  let es = AVAssetExportSession(asset: comp, presetName: AVAssetExportPresetHighestQuality)!
  es.outputURL = uscitaFinale; es.outputFileType = .mp4
  let s2 = DispatchSemaphore(value: 0); es.exportAsynchronously { s2.signal() }; s2.wait()
  print(es.status == .completed ? "con musica: \(uscitaFinale.lastPathComponent)" : "errore musica: \(String(describing: es.error))")
  try? FileManager.default.removeItem(at: soloVideo)
}
