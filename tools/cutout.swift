// Recorta una prenda de su foto con Vision (el mismo motor que «Copiar sujeto» en macOS 14+). Todo local.
// Uso:  cutout <entrada> <salida.png> [giro: 0 | 90 | 180 | 270, en grados en sentido horario]
// Si Vision detecta varios sujetos (p. ej. la prenda y unos pies), se queda con el más grande.
import Foundation
import CoreImage
import Vision

let args = CommandLine.arguments
guard args.count >= 3, let input = CIImage(contentsOf: URL(fileURLWithPath: args[1])) else {
  FileHandle.standardError.write("Uso: cutout <entrada> <salida.png> [giro]\n".data(using: .utf8)!)
  exit(1)
}
let turn = args.count > 3 ? Int(args[3]) ?? 0 : 0
let orientation: CGImagePropertyOrientation = [0: .up, 90: .right, 180: .down, 270: .left][turn] ?? .up
let image = input.oriented(orientation)

let handler = VNImageRequestHandler(ciImage: image)
let request = VNGenerateForegroundInstanceMaskRequest()
do { try handler.perform([request]) } catch { print("error: \(error)"); exit(2) }
guard let result = request.results?.first, !result.allInstances.isEmpty else { print("error: no se encontró ninguna prenda"); exit(3) }

// La pieza más grande: se cuenta cuántos píxeles ocupa la máscara de cada sujeto.
func area(_ instance: Int) -> Int {
  guard let mask = try? result.generateScaledMaskForImage(forInstances: [instance], from: handler) else { return 0 }
  CVPixelBufferLockBaseAddress(mask, .readOnly)
  defer { CVPixelBufferUnlockBaseAddress(mask, .readOnly) }
  let w = CVPixelBufferGetWidth(mask), h = CVPixelBufferGetHeight(mask), row = CVPixelBufferGetBytesPerRow(mask)
  let base = CVPixelBufferGetBaseAddress(mask)!.assumingMemoryBound(to: Float32.self)
  var n = 0
  for y in stride(from: 0, to: h, by: 4) { for x in stride(from: 0, to: w, by: 4) where base[y * row / 4 + x] > 0.5 { n += 1 } }
  return n
}
let best = result.allInstances.max { area($0) < area($1) }!

guard let buffer = try? result.generateMaskedImage(ofInstances: [best], from: handler, croppedToInstancesExtent: true) else { print("error: no se pudo recortar"); exit(4) }
let out = CIImage(cvPixelBuffer: buffer)
let ctx = CIContext()
try ctx.writePNGRepresentation(of: out, to: URL(fileURLWithPath: args[2]), format: .RGBA8, colorSpace: CGColorSpace(name: CGColorSpace.sRGB)!)
print("ok \(result.allInstances.count) sujeto(s)")
