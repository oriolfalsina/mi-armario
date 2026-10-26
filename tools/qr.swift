// Genera un código QR en PNG con Core Image (macOS). Todo local.
// Uso:  qr <texto> <salida.png>
import Foundation
import CoreImage

let args = CommandLine.arguments
guard args.count >= 3, let filter = CIFilter(name: "CIQRCodeGenerator") else {
  FileHandle.standardError.write("Uso: qr <texto> <salida.png>\n".data(using: .utf8)!)
  exit(1)
}
filter.setValue(args[1].data(using: .utf8), forKey: "inputMessage")
filter.setValue("M", forKey: "inputCorrectionLevel")
guard let code = filter.outputImage else { exit(2) }
// Cada módulo del QR a 12 píxeles, sin suavizar, para que se lea bien desde la pantalla.
let image = code.transformed(by: CGAffineTransform(scaleX: 12, y: 12))
try CIContext().writePNGRepresentation(of: image, to: URL(fileURLWithPath: args[2]), format: .RGBA8, colorSpace: CGColorSpace(name: CGColorSpace.sRGB)!)
