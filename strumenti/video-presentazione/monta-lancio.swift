// Video di lancio «fondi colorati SEAR»: ogni scena ha una tinta del marchio, il telefono mostra l'app mentre
// la si usa (sequenze registrate da registra.mjs), con il cerchio del dito sui tocchi, zoom avanti e indietro,
// inclinazione in prospettiva in alcuni momenti, titoli che si scrivono col cursore, tagli sul battito.
// Verticale 1080×1920, 30 fotogrammi al secondo.
// Uso (dalla cartella strumenti/video-presentazione):
//   DEVELOPER_DIR=/Library/Developer/CommandLineTools swift monta-lancio.swift copione-lancio.json uscita.mp4 musica.mp3
// Scena: { "tipo": "logo"|"telefono"|"chiusura", "battiti", "fondo": "notte"|"blu"|"azzurro"|"chiaro"|"bianco",
//   "titolo", "sotto", "sequenza": cartella in sequenze/, "movimento": "avanti"|"indietro", "forza", "da", "a" (frazioni della scena),
//   "entra": true, "inclina": [gradi Y inizio, fine], "inclinaX": [gradi X inizio, fine], "inclinaTempo": [s, s], "scorriTempo": [s, s] }
import AVFoundation
import AppKit
import CoreText
import CoreImage

struct Scena: Decodable {
  let tipo: String; let battiti: Double?; let fondo: String?; let titolo: String?; let sotto: String?; let sequenza: String?
  let movimento: String?; let forza: Double?; let da: Double?; let a: Double?; let entra: Bool?
  let inclina: [Double]?; let inclinaX: [Double]?; let inclinaTempo: [Double]?; let scorriTempo: [Double]?
}
struct Copione: Decodable { let battito: Double; let primo: Double; let scene: [Scena] }
struct Riquadro: Decodable { let x: Double; let y: Double; let w: Double; let h: Double }
struct Fotogramma: Decodable { let file: String; let durata: Double }
struct Tocco: Decodable { let t: Double; let x: Double; let y: Double; let trascina: Bool? }
struct Punto: Decodable { let t: Double; let x: Double; let y: Double }
struct Info: Decodable { let frames: [Fotogramma]; let tocchi: [Tocco]; let zoom: Riquadro?; let scorri: Double?; let percorso: [Punto]?; let testata: Double? }

let arg = CommandLine.arguments
guard arg.count >= 3 else { print("uso: monta-lancio.swift copione.json uscita.mp4 [musica]"); exit(1) }
let cartella = URL(fileURLWithPath: arg[1]).deletingLastPathComponent()
let copione = try JSONDecoder().decode(Copione.self, from: Data(contentsOf: URL(fileURLWithPath: arg[1])))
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
let spazio = CGColorSpaceCreateDeviceRGB()
func rgb(_ h: Int, _ a: CGFloat = 1) -> CGColor { CGColor(red: CGFloat((h >> 16) & 255) / 255, green: CGFloat((h >> 8) & 255) / 255, blue: CGFloat(h & 255) / 255, alpha: a) }
func versoBianco(_ h: Int, _ k: CGFloat) -> CGColor {
  let r = CGFloat((h >> 16) & 255) / 255, g = CGFloat((h >> 8) & 255) / 255, b = CGFloat(h & 255) / 255
  return CGColor(red: r + (1 - r) * k, green: g + (1 - g) * k, blue: b + (1 - b) * k, alpha: 1)
}
func easeOut(_ t: Double) -> Double { let x = min(max(t, 0), 1); return 1 - pow(1 - x, 4) }
func easeOutBack(_ t: Double) -> Double { let x = min(max(t, 0), 1), c = 1.4; return 1 + (c + 1) * pow(x - 1, 3) + c * pow(x - 1, 2) }
func easeInOut(_ t: Double) -> Double { let x = min(max(t, 0), 1); return x < 0.5 ? 8 * x * x * x * x : 1 - pow(-2 * x + 2, 4) / 2 }
func easeInOut3(_ t: Double) -> Double { let x = min(max(t, 0), 1); return x < 0.5 ? 4 * x * x * x : 1 - pow(-2 * x + 2, 3) / 2 }
func fra(_ t: Double, _ a: Double, _ b: Double) -> Double { (t - a) / (b - a) }

// ── tinte del marchio SEAR: fondo, titolo, sottotitolo, cursore, ombra del telefono
struct Tinta { let fondo: Int; let titolo: CGColor; let sotto: CGColor; let cursore: CGColor; let ombra: CGColor; let luce: CGFloat }
func tinta(_ nome: String?) -> Tinta {
  switch nome ?? "chiaro" {
  case "notte":   return Tinta(fondo: 0x090A4F, titolo: rgb(0xFFFFFF), sotto: rgb(0xFFFFFF, 0.78), cursore: rgb(0x2EA3F2), ombra: rgb(0x000000, 0.5), luce: 0.07)
  case "blu":     return Tinta(fondo: 0x0A428A, titolo: rgb(0xFFFFFF), sotto: rgb(0xFFFFFF, 0.8), cursore: rgb(0x2EA3F2), ombra: rgb(0x020A2A, 0.5), luce: 0.08)
  case "azzurro": return Tinta(fondo: 0x2EA3F2, titolo: rgb(0x090A4F), sotto: rgb(0x090A4F, 0.82), cursore: rgb(0xFFFFFF), ombra: rgb(0x05254F, 0.38), luce: 0.12)
  case "bianco":  return Tinta(fondo: 0xFFFFFF, titolo: rgb(0x090A4F), sotto: rgb(0x4A5361), cursore: rgb(0x0A428A), ombra: rgb(0x0A1A3A, 0.26), luce: 0)
  default:        return Tinta(fondo: 0xE6EBF2, titolo: rgb(0x090A4F), sotto: rgb(0x4A5361), cursore: rgb(0x0A428A), ombra: rgb(0x0A1A3A, 0.28), luce: 0.5)
  }
}
func sfondo(_ ctx: CGContext, _ ti: Tinta) {
  ctx.setFillColor(rgb(ti.fondo)); ctx.fill(CGRect(x: 0, y: 0, width: L, height: H))
  if ti.luce > 0 {   // una luce morbida in alto: profondità senza cambiare tinta
    let g = CGGradient(colorsSpace: spazio, colors: [versoBianco(ti.fondo, ti.luce), rgb(ti.fondo)] as CFArray, locations: [0, 1])!
    ctx.drawRadialGradient(g, startCenter: CGPoint(x: CGFloat(L) / 2, y: CGFloat(H) * 0.74), startRadius: 0, endCenter: CGPoint(x: CGFloat(L) / 2, y: CGFloat(H) * 0.74), endRadius: 1350, options: [.drawsAfterEndLocation])
  }
}

// ── logo SEAR: originale (fondo bianco nel PNG) e versione bianca per i fondi scuri (più è scuro, più è pieno)
let logo = NSImage(contentsOf: radice.appendingPathComponent("marchio/sear-logo.png"))?.cgImage(forProposedRect: nil, context: nil, hints: nil)
func logoBianco(_ img: CGImage) -> CGImage {
  let w = img.width, h = img.height, tutto = CGRect(x: 0, y: 0, width: w, height: h)
  let c = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4, space: spazio, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
  c.setFillColor(rgb(0xFFFFFF)); c.fill(tutto); c.draw(img, in: tutto)
  let p = c.data!.bindMemory(to: UInt8.self, capacity: w * h * 4)
  for i in 0..<(w * h) {
    let lum = (0.299 * Double(p[i * 4]) + 0.587 * Double(p[i * 4 + 1]) + 0.114 * Double(p[i * 4 + 2])) / 255
    let v = UInt8(min(1, max(0, (1 - lum) * 1.3)) * 255)
    p[i * 4] = v; p[i * 4 + 1] = v; p[i * 4 + 2] = v; p[i * 4 + 3] = v
  }
  return c.makeImage()!
}
let logoB = logo.map(logoBianco)

// ── testo animato: «scrive» = lettere con il cursore; «parole» = parole che compaiono in fila
func testoAnimato(_ ctx: CGContext, _ s: String, _ font: NSFont, _ colore: CGColor, cursoreColore: CGColor, cima: CGFloat, modo: String, t: Double, inizio: Double, durata: Double, kern: CGFloat = -0.6, interlinea: CGFloat = 0.05) -> CGFloat {
  let st = NSMutableParagraphStyle(); st.alignment = .center; st.lineSpacing = font.pointSize * interlinea
  let base = NSColor(cgColor: colore)!, alfaBase = base.alphaComponent
  let ns = s as NSString, n = ns.length
  let attr = NSMutableAttributedString(string: s, attributes: [.font: font, .paragraphStyle: st, .kern: kern, .foregroundColor: base.withAlphaComponent(0)])
  var ultimo = -1
  if modo == "scrive" {
    let k = Int((Double(n) * easeOut(fra(t, inizio, inizio + durata))).rounded(.down))
    if k > 0 { attr.addAttribute(.foregroundColor, value: base, range: NSRange(location: 0, length: k)) }
    ultimo = k - 1
  } else {
    let parole = s.split(separator: " ", omittingEmptySubsequences: false)
    var pos = 0
    for (i, p) in parole.enumerated() {
      let t0 = inizio + Double(i) * durata / Double(max(parole.count, 1))
      let a = easeOut(fra(t, t0, t0 + 0.25))
      let len = (String(p) as NSString).length
      attr.addAttribute(.foregroundColor, value: base.withAlphaComponent(alfaBase * CGFloat(a)), range: NSRange(location: pos, length: len))
      pos += len + 1
    }
  }
  let fs = CTFramesetterCreateWithAttributedString(attr), larg = CGFloat(L) - 160
  let m = CTFramesetterSuggestFrameSizeWithConstraints(fs, CFRange(), nil, CGSize(width: larg, height: 1400), nil)
  let r = CGRect(x: 80, y: CGFloat(H) - cima - m.height, width: larg, height: m.height + 4)
  let frame = CTFramesetterCreateFrame(fs, CFRange(), CGPath(rect: r, transform: nil), nil)
  CTFrameDraw(frame, ctx)
  let scrivendo = modo == "scrive" && ultimo >= 0
  if scrivendo && (t < inizio + durata || (t < inizio + durata + 0.55 && Int(t * 3.2) % 2 == 0)) {
    let linee = CTFrameGetLines(frame) as! [CTLine]
    var origini = [CGPoint](repeating: .zero, count: linee.count); CTFrameGetLineOrigins(frame, CFRange(), &origini)
    for (i, ln) in linee.enumerated() {
      let rg = CTLineGetStringRange(ln)
      if ultimo >= rg.location && ultimo < rg.location + rg.length {
        let x = r.minX + origini[i].x + CTLineGetOffsetForStringIndex(ln, ultimo + 1, nil) + 6
        let y = r.minY + origini[i].y - font.descender * 0.2
        ctx.setFillColor(cursoreColore); ctx.fill(CGRect(x: x, y: y - font.pointSize * 0.06, width: max(4, font.pointSize * 0.07), height: font.pointSize * 0.92))
      }
    }
  }
  return m.height
}

// ── sequenze registrate
final class Sequenza {
  let info: Info; let immagini: [CGImage]; let inizi: [Double]; let scure: [Bool]; let testata: CGImage?
  init(_ nome: String) {
    let dir = cartella.appendingPathComponent("sequenze/" + nome)
    info = try! JSONDecoder().decode(Info.self, from: Data(contentsOf: dir.appendingPathComponent("info.json")))
    immagini = info.frames.map { NSImage(contentsOf: dir.appendingPathComponent($0.file))!.cgImage(forProposedRect: nil, context: nil, hints: nil)! }
    var t = 0.0, v: [Double] = []
    for f in info.frames { v.append(t); t += f.durata }
    inizi = v
    // schermata scura in cima (la firma): barra di stato scura con scritte bianche
    scure = immagini.map { im in
      let c = CGContext(data: nil, width: 1, height: 1, bitsPerComponent: 8, bytesPerRow: 4, space: spazio, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
      c.draw(im.cropping(to: CGRect(x: 0, y: 0, width: im.width, height: 24))!, in: CGRect(x: 0, y: 0, width: 1, height: 1))
      let p = c.data!.bindMemory(to: UInt8.self, capacity: 4)
      return (Int(p[0]) + Int(p[1]) + Int(p[2])) / 3 < 90
    }
    if let te = info.testata, te > 0, immagini[0].height > 2000 { testata = immagini[0].cropping(to: CGRect(x: 0, y: 0, width: immagini[0].width, height: Int(te))) } else { testata = nil }
  }
  func indice(_ st: Double) -> Int { var i = 0; while i + 1 < inizi.count && st >= inizi[i + 1] { i += 1 }; return i }
}

// cerchio del dito: grigio velato con bordo bianco, come la registrazione dello schermo con i tocchi
func cerchio(_ c: CGContext, _ p: CGPoint, r: CGFloat, alfa: CGFloat) {
  guard alfa > 0.01 else { return }
  let q = CGRect(x: p.x - r, y: p.y - r, width: 2 * r, height: 2 * r)
  c.saveGState()
  c.setShadow(offset: .zero, blur: r * 0.6, color: rgb(0x000000, 0.28 * alfa))
  c.setFillColor(rgb(0x1B2330, 0.3 * alfa)); c.fillEllipse(in: q)
  c.setShadow(offset: .zero, blur: 0, color: nil)
  c.setStrokeColor(rgb(0xFFFFFF, 0.95 * alfa)); c.setLineWidth(r * 0.12); c.strokeEllipse(in: q.insetBy(dx: r * 0.06, dy: r * 0.06))
  // filo scuro esterno: il cerchio si vede anche sui tasti bianchi
  c.setStrokeColor(rgb(0x1B2330, 0.45 * alfa)); c.setLineWidth(r * 0.045); c.strokeEllipse(in: q.insetBy(dx: -r * 0.02, dy: -r * 0.02))
  c.restoreGState()
}
func onda(_ c: CGContext, _ p: CGPoint, r: CGFloat, u: Double) {
  guard u > 0 && u < 1 else { return }
  let rr = r * CGFloat(1 + 0.95 * easeOut(u)), a = CGFloat(0.65 * (1 - u))
  c.setStrokeColor(rgb(0xFFFFFF, a)); c.setLineWidth(r * 0.08)
  c.strokeEllipse(in: CGRect(x: p.x - rr, y: p.y - rr, width: 2 * rr, height: 2 * rr))
  c.setStrokeColor(rgb(0x1B2330, a * 0.35)); c.setLineWidth(r * 0.03)
  c.strokeEllipse(in: CGRect(x: p.x - rr - r * 0.06, y: p.y - rr - r * 0.06, width: 2 * (rr + r * 0.06), height: 2 * (rr + r * 0.06)))
}
func tocchi(_ c: CGContext, _ sq: Sequenza, st: Double, punto: (Double, Double) -> CGPoint, r: CGFloat) {
  for tc in sq.info.tocchi where tc.trascina != true {
    let a = st - tc.t
    guard a > 0 && a < 0.65 else { continue }
    let entra = easeOut(a / 0.1), esce = 1 - easeInOut3(fra(a, 0.28, 0.5))
    let p = punto(tc.x, tc.y)
    onda(c, p, r: r, u: fra(a, 0.2, 0.65))
    cerchio(c, p, r: r * CGFloat(0.78 + 0.22 * entra), alfa: CGFloat(min(entra, esce)))
  }
  if let pc = sq.info.percorso, pc.count > 1 {
    let t0 = pc[0].t - 0.12, fine = pc[pc.count - 1].t
    if st > t0 && st < fine + 0.4 {
      var i = 0; while i + 1 < pc.count && pc[i + 1].t <= st { i += 1 }
      var x = pc[i].x, y = pc[i].y
      if i + 1 < pc.count && st > pc[i].t { let u = fra(st, pc[i].t, pc[i + 1].t); x += (pc[i + 1].x - pc[i].x) * u; y += (pc[i + 1].y - pc[i].y) * u }
      let alfa = min(easeOut(fra(st, t0, t0 + 0.12)), 1 - easeInOut3(fra(st, fine + 0.05, fine + 0.35)))
      cerchio(c, punto(x, y), r: r, alfa: CGFloat(alfa))
    }
  }
}

// ── il telefono, disegnato attorno all'origine (centro dello schermo); «schermo» disegna il contenuto
func corpoTelefono(_ c: CGContext, sW: CGFloat, sH: CGFloat, ombra: CGColor?, barraScura: Bool, schermo disegna: (CGContext, CGRect, CGFloat) -> Void) {
  let bordo = sH * 0.018, raggio = sW * 0.13
  let corpo = CGRect(x: -sW / 2 - bordo, y: -sH / 2 - bordo, width: sW + bordo * 2, height: sH + bordo * 2)
  let pCorpo = CGPath(roundedRect: corpo, cornerWidth: raggio + bordo, cornerHeight: raggio + bordo, transform: nil)
  if let o = ombra { c.setShadow(offset: CGSize(width: 0, height: -40), blur: 90, color: o) }
  c.addPath(pCorpo); c.setFillColor(rgb(0x3A3E46)); c.fillPath()                     // profilo in metallo
  c.setShadow(offset: .zero, blur: 0, color: nil)
  let dentro = corpo.insetBy(dx: 3.5, dy: 3.5)
  c.addPath(CGPath(roundedRect: dentro, cornerWidth: raggio + bordo - 3.5, cornerHeight: raggio + bordo - 3.5, transform: nil)); c.setFillColor(rgb(0x0B0C0E)); c.fillPath()
  c.addPath(pCorpo); c.setStrokeColor(rgb(0xA9AFB9, 0.7)); c.setLineWidth(1.6); c.strokePath()
  let sch = CGRect(x: -sW / 2, y: -sH / 2, width: sW, height: sH)
  c.saveGState(); c.addPath(CGPath(roundedRect: sch, cornerWidth: raggio, cornerHeight: raggio, transform: nil)); c.clip()
  c.setFillColor(rgb(0xF4F6F9)); c.fill(sch)
  let barraH = sH * BARRA
  disegna(c, sch, barraH)
  // barra di stato
  c.setFillColor(barraScura ? rgb(0x000000) : rgb(0xFFFFFF)); c.fill(CGRect(x: sch.minX, y: sch.maxY - barraH, width: sW, height: barraH))
  let inchiostro = barraScura ? NSColor.white : NSColor.black
  let ora = CTLineCreateWithAttributedString(NSAttributedString(string: "9:41", attributes: [.font: carattere(barraH * 0.36, "semi"), .foregroundColor: inchiostro]))
  c.textPosition = CGPoint(x: sch.minX + sW * 0.12, y: sch.maxY - barraH * 0.62); CTLineDraw(ora, c)
  let tinta = barraScura ? rgb(0xFFFFFF) : rgb(0x000000)
  let bw = sW * 0.065, bh = barraH * 0.26, bx = sch.maxX - sW * 0.12 - bw, by = sch.maxY - barraH * 0.66
  c.setStrokeColor(tinta.copy(alpha: 0.45)!); c.setLineWidth(2)
  c.addPath(CGPath(roundedRect: CGRect(x: bx, y: by, width: bw, height: bh), cornerWidth: bh * 0.3, cornerHeight: bh * 0.3, transform: nil)); c.strokePath()
  c.setFillColor(tinta); c.fill(CGRect(x: bx + 3, y: by + 3, width: (bw - 6) * 0.8, height: bh - 6))
  for i in 0..<4 { c.fill(CGRect(x: bx - bw * 1.15 + CGFloat(i) * bw * 0.22, y: by, width: bw * 0.14, height: bh * CGFloat(i + 1) / 4)) }
  c.restoreGState()
  let isola = CGRect(x: -sW * 0.16, y: sH / 2 - sH * 0.034, width: sW * 0.32, height: sH * 0.022)
  c.addPath(CGPath(roundedRect: isola, cornerWidth: isola.height / 2, cornerHeight: isola.height / 2, transform: nil)); c.setFillColor(rgb(0x000000)); c.fillPath()
}

// contenuto dello schermo: fotogramma della sequenza (scorrendo se la pagina è lunga), testata ferma, tocchi
func contenuto(_ sq: Sequenza, st: Double, scorri: CGFloat) -> (CGContext, CGRect, CGFloat) -> Void {
  return { c, sch, barraH in
    let im = sq.immagini[sq.indice(st)], f = sch.width / CGFloat(im.width), cima = sch.maxY - barraH
    c.interpolationQuality = .high
    c.draw(im, in: CGRect(x: sch.minX, y: cima - (CGFloat(im.height) - scorri) * f, width: sch.width, height: CGFloat(im.height) * f))
    if scorri > 0, let te = sq.testata { c.draw(te, in: CGRect(x: sch.minX, y: cima - CGFloat(te.height) * f, width: sch.width, height: CGFloat(te.height) * f)) }
    tocchi(c, sq, st: st, punto: { x, y in CGPoint(x: sch.minX + CGFloat(x) * f, y: cima - (CGFloat(y) - scorri) * f) }, r: 44 * f)
  }
}

// inclinazione in prospettiva: il telefono si disegna a parte e poi si «gira» nello spazio (rotazione Y e X, camera a 2600 px)
let ci = CIContext(options: [.workingColorSpace: NSNull(), .outputColorSpace: NSNull()])
func telefonoInclinato(_ ctx: CGContext, sW: CGFloat, sH: CGFloat, centro: CGPoint, scala: CGFloat, gradiY: Double, gradiX: Double, ombra: CGColor, barraScura: Bool, schermo: @escaping (CGContext, CGRect, CGFloat) -> Void) {
  let bordo = sH * 0.018, cw = sW + bordo * 2 + 8, chh = sH + bordo * 2 + 8, k: CGFloat = 1.5
  let off = CGContext(data: nil, width: Int(cw * k), height: Int(chh * k), bitsPerComponent: 8, bytesPerRow: 0, space: spazio, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
  off.scaleBy(x: k, y: k); off.translateBy(x: cw / 2, y: chh / 2)
  corpoTelefono(off, sW: sW, sH: sH, ombra: nil, barraScura: barraScura, schermo: schermo)
  let img = off.makeImage()!
  let ay = gradiY * .pi / 180, ax = gradiX * .pi / 180, d = 2600.0
  func proietta(_ x: CGFloat, _ y: CGFloat) -> CGPoint {
    let X = Double(x * scala), Y = Double(y * scala)
    let x1 = X * cos(ay), z1 = X * sin(ay)
    let y2 = Y * cos(ax) - z1 * sin(ax), z2 = Y * sin(ax) + z1 * cos(ax)
    let s = d / (d + z2)
    return CGPoint(x: centro.x + CGFloat(x1 * s), y: centro.y + CGFloat(y2 * s))
  }
  let f = CIFilter(name: "CIPerspectiveTransform")!
  f.setValue(CIImage(cgImage: img), forKey: kCIInputImageKey)
  f.setValue(CIVector(cgPoint: proietta(-cw / 2, chh / 2)), forKey: "inputTopLeft")
  f.setValue(CIVector(cgPoint: proietta(cw / 2, chh / 2)), forKey: "inputTopRight")
  f.setValue(CIVector(cgPoint: proietta(cw / 2, -chh / 2)), forKey: "inputBottomRight")
  f.setValue(CIVector(cgPoint: proietta(-cw / 2, -chh / 2)), forKey: "inputBottomLeft")
  let out = f.outputImage!, ext = out.extent.integral
  guard let cg = ci.createCGImage(out, from: ext, format: .RGBA8, colorSpace: spazio) else { return }
  ctx.saveGState(); ctx.setShadow(offset: CGSize(width: 0, height: -40), blur: 90, color: ombra)
  ctx.interpolationQuality = .high; ctx.draw(cg, in: ext); ctx.restoreGState()
}

// logotipo della piattaforma Sbroglio: SBROGLIO in maiuscolo, Didot, lettere spaziate
func sbroglio(_ ctx: CGContext, cima: CGFloat, dim: CGFloat, colore: CGColor, alfa: CGFloat) {
  let f = NSFont(name: "Didot", size: dim) ?? NSFont(name: "Bodoni 72", size: dim) ?? NSFont.systemFont(ofSize: dim)
  let ln = CTLineCreateWithAttributedString(NSAttributedString(string: "SBROGLIO", attributes: [.font: f, .kern: dim * 0.3, .foregroundColor: NSColor(cgColor: colore)!.withAlphaComponent(alfa)]))
  let larg = CTLineGetTypographicBounds(ln, nil, nil, nil) - Double(dim * 0.3)
  ctx.textPosition = CGPoint(x: (CGFloat(L) - CGFloat(larg)) / 2, y: CGFloat(H) - cima - dim); CTLineDraw(ln, ctx)
}

// ── scrittura
let w = try AVAssetWriter(outputURL: soloVideo, fileType: .mp4)
let ing = AVAssetWriterInput(mediaType: .video, outputSettings: [AVVideoCodecKey: AVVideoCodecType.h264, AVVideoWidthKey: L, AVVideoHeightKey: H,
  AVVideoCompressionPropertiesKey: [AVVideoAverageBitRateKey: 8_000_000, AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel]])
let ad = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: ing, sourcePixelBufferAttributes: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32ARGB, kCVPixelBufferWidthKey as String: L, kCVPixelBufferHeightKey as String: H])
w.add(ing); w.startWriting(); w.startSession(atSourceTime: .zero)

var tempi: [(Double, Double)] = []
var t0 = 0.0
for (i, sc) in copione.scene.enumerated() {
  let fine: Double
  if i == copione.scene.count - 1 { fine = durataMusica }
  else if i == 0 { fine = copione.primo + (sc.battiti ?? 8) * copione.battito }
  else { fine = t0 + (sc.battiti ?? 4) * copione.battito }
  tempi.append((t0, fine)); t0 = fine
}

let ALTO: CGFloat = 1180, ANTICIPO = 0.15   // altezza dello schermo; l'app parte 0,15 s dopo il taglio
var indice: Int64 = 0
for (i, sc) in copione.scene.enumerated() {
  let (inizioSc, fineSc) = tempi[i], D = fineSc - inizioSc
  let ti = tinta(sc.fondo)
  let sq = sc.sequenza.map { Sequenza($0) }
  while Double(indice) / Double(fps) < fineSc - 0.0001 {
    let t = Double(indice) / Double(fps) - inizioSc
    while !ing.isReadyForMoreMediaData { usleep(1000) }
    var pb: CVPixelBuffer?; CVPixelBufferPoolCreatePixelBuffer(nil, ad.pixelBufferPool!, &pb); guard let b = pb else { continue }
    CVPixelBufferLockBaseAddress(b, [])
    let ctx = CGContext(data: CVPixelBufferGetBaseAddress(b), width: L, height: H, bitsPerComponent: 8, bytesPerRow: CVPixelBufferGetBytesPerRow(b), space: spazio, bitmapInfo: CGImageAlphaInfo.noneSkipFirst.rawValue)!
    sfondo(ctx, ti)
    let scuro = ti.fondo == 0x090A4F || ti.fondo == 0x0A428A
    switch sc.tipo {
    case "logo", "chiusura":
      let chiusura = sc.tipo == "chiusura"
      if let lg = scuro ? logoB : logo {
        let deriva = CGFloat(1 + 0.03 * t / D)
        let k = CGFloat(0.9 + 0.1 * easeOutBack(fra(t, 0, 0.7))) * deriva, lw = (chiusura ? 460 : 600) * k, lh = lw * CGFloat(lg.height) / CGFloat(lg.width)
        ctx.saveGState(); ctx.setAlpha(CGFloat(easeOut(fra(t, 0, 0.45)))); ctx.interpolationQuality = .high
        let yLogo = CGFloat(H) * (chiusura ? 0.6 : 0.55) + ((chiusura ? 460 : 600) * CGFloat(lg.height) / CGFloat(lg.width) - lh) / 2
        ctx.draw(lg, in: CGRect(x: (CGFloat(L) - lw) / 2, y: yLogo, width: lw, height: lh)); ctx.restoreGState()
      }
      let cimaT = CGFloat(H) * (chiusura ? 0.43 : 0.49)
      var h: CGFloat = 0
      if let tt = sc.titolo { h = testoAnimato(ctx, tt, carattere(66, "bold"), ti.titolo, cursoreColore: ti.cursore, cima: cimaT, modo: "scrive", t: t, inizio: chiusura ? 0.1 : 0.7, durata: chiusura ? 0.45 : 0.8) }
      if let so = sc.sotto, !so.isEmpty { _ = testoAnimato(ctx, so, carattere(38, "regular"), ti.sotto, cursoreColore: ti.cursore, cima: cimaT + h + 26, modo: "parole", t: t, inizio: chiusura ? 0.7 : 1.7, durata: 1.0, kern: 0, interlinea: 0.18) }
      if chiusura {
        let a = CGFloat(easeOut(fra(t, 0.6, 1.1)))
        _ = testoAnimato(ctx, "con", carattere(30, "regular"), ti.sotto, cursoreColore: ti.cursore, cima: cimaT + h + 70, modo: "parole", t: t, inizio: 0.6, durata: 0.2, kern: 0)
        sbroglio(ctx, cima: cimaT + h + 122, dim: 60, colore: ti.titolo, alfa: a)
      }
    default:
      var cima: CGFloat = 150
      if let tt = sc.titolo { cima += testoAnimato(ctx, tt, carattere(96, "bold"), ti.titolo, cursoreColore: ti.cursore, cima: cima, modo: "scrive", t: t, inizio: 0.04, durata: min(0.55, 0.06 * Double(tt.count)), kern: -1.6, interlinea: 0.0) + 20 }
      if let so = sc.sotto { cima += testoAnimato(ctx, so, carattere(42, "regular"), ti.sotto, cursoreColore: ti.cursore, cima: cima, modo: "parole", t: t, inizio: 0.35, durata: 0.6, kern: 0, interlinea: 0.18) }
      guard let sq = sq else { break }
      let sH = ALTO, sW = ALTO * CGFloat(sq.immagini[0].width) / 1688.0
      let st = t - ANTICIPO
      let base = CGFloat(H) - cima - 70 - ALTO / 2
      let entra = (sc.entra ?? false) ? easeOut(fra(t, 0.0, 1.1)) : 1.0
      let assesta = CGFloat(1.0 + 0.035 * (1 - easeOut(fra(t, 0, 0.35))))
      let deriva = CGFloat(1 + 0.025 * t / D)
      let centro = CGPoint(x: CGFloat(L) / 2, y: base - CGFloat(1 - entra) * 620)
      var scorri: CGFloat = 0
      if let meta = sq.info.scorri, let tt = sc.scorriTempo { scorri = CGFloat(meta * easeInOut3(fra(t, tt[0], tt[1]))) }
      let barraScura = sq.scure[sq.indice(st)]
      let disegno = contenuto(sq, st: st, scorri: scorri)
      ctx.saveGState(); ctx.clip(to: CGRect(x: 0, y: 0, width: CGFloat(L), height: CGFloat(H) - cima - 24))
      if let iy = sc.inclina {
        let tt = sc.inclinaTempo ?? [0, D], u = (sc.entra ?? false) ? easeOut(fra(t, tt[0], tt[1])) : easeInOut3(fra(t, tt[0], tt[1]))
        let ix = sc.inclinaX ?? [0, 0]
        telefonoInclinato(ctx, sW: sW, sH: sH, centro: centro, scala: assesta * deriva, gradiY: iy[0] + (iy[1] - iy[0]) * u, gradiX: ix[0] + (ix[1] - ix[0]) * u, ombra: ti.ombra, barraScura: barraScura, schermo: disegno)
      } else {
        // zoom verso il punto dell'azione: «avanti» si avvicina, «indietro» parte vicino e si allontana
        var scala = assesta * deriva, sx: CGFloat = 0, sy: CGFloat = 0
        if let z = sq.info.zoom {
          let forza = CGFloat(sc.forza ?? 1.6), indietro = sc.movimento == "indietro"
          let da = sc.da ?? (indietro ? 0.2 : 0.18), a = sc.a ?? (indietro ? 0.85 : 0.8)
          let u = CGFloat(easeInOut(fra(t, D * da, D * a)))
          let k = 1 + (forza - 1) * (indietro ? 1 - u : u)
          let f = sW / CGFloat(sq.immagini[0].width)
          let lx = CGFloat(z.x + z.w / 2) * f - sW / 2, ly = sH / 2 - sH * BARRA - CGFloat(z.y + z.h / 2) * f
          sx = -lx * (k - 1) * scala; sy = -ly * (k - 1) * scala; scala *= k
        }
        ctx.translateBy(x: centro.x + sx, y: centro.y + sy); ctx.scaleBy(x: scala, y: scala)
        corpoTelefono(ctx, sW: sW, sH: sH, ombra: ti.ombra, barraScura: barraScura, schermo: disegno)
      }
      ctx.restoreGState()
      // il telefono sfuma sotto i titoli, nel colore del fondo
      let yb = CGFloat(H) - cima - 24
      let col = ti.luce > 0 ? versoBianco(ti.fondo, ti.luce * 0.75) : rgb(ti.fondo)
      let sf = CGGradient(colorsSpace: spazio, colors: [col, col.copy(alpha: 0)!] as CFArray, locations: [0, 1])!
      ctx.drawLinearGradient(sf, start: CGPoint(x: 0, y: yb + 2), end: CGPoint(x: 0, y: yb - 90), options: [])
    }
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
