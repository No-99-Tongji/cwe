import AppKit
import Foundation

let directory = URL(fileURLWithPath: CommandLine.arguments.dropFirst().first ?? "public/assets/initials")
let files = try FileManager.default.contentsOfDirectory(
  at: directory,
  includingPropertiesForKeys: nil
).filter { $0.pathExtension.lowercased() == "png" }.sorted { $0.lastPathComponent < $1.lastPathComponent }

func isCanvasWhite(_ data: UnsafeMutablePointer<UInt8>, _ offset: Int) -> Bool {
  let red = Int(data[offset])
  let green = Int(data[offset + 1])
  let blue = Int(data[offset + 2])
  let alpha = Int(data[offset + 3])
  return alpha > 0 && min(red, green, blue) >= 232 && max(red, green, blue) - min(red, green, blue) <= 28
}

for file in files {
  guard let source = NSBitmapImageRep(data: try Data(contentsOf: file)),
        let pixels = source.bitmapData,
        source.samplesPerPixel >= 4 else {
    fputs("Skipped \(file.lastPathComponent): unsupported bitmap.\n", stderr)
    continue
  }

  let pixelWidth = source.pixelsWide
  let pixelHeight = source.pixelsHigh
  let bytesPerRow = source.bytesPerRow
  var queued = Array(repeating: false, count: pixelWidth * pixelHeight)
  var queue: [Int] = []
  queue.reserveCapacity(pixelWidth * 2 + pixelHeight * 2)

  func enqueueIfCanvas(_ x: Int, _ y: Int) {
    guard x >= 0, x < pixelWidth, y >= 0, y < pixelHeight else { return }
    let index = y * pixelWidth + x
    guard !queued[index] else { return }
    let offset = y * bytesPerRow + x * source.samplesPerPixel
    guard isCanvasWhite(pixels, offset) else { return }
    queued[index] = true
    queue.append(index)
  }

  for x in 0..<pixelWidth {
    enqueueIfCanvas(x, 0)
    enqueueIfCanvas(x, pixelHeight - 1)
  }
  for y in 0..<pixelHeight {
    enqueueIfCanvas(0, y)
    enqueueIfCanvas(pixelWidth - 1, y)
  }

  var cursor = 0
  while cursor < queue.count {
    let index = queue[cursor]
    cursor += 1
    let x = index % pixelWidth
    let y = index / pixelWidth
    let offset = y * bytesPerRow + x * source.samplesPerPixel
    pixels[offset + 3] = 0
    enqueueIfCanvas(x - 1, y)
    enqueueIfCanvas(x + 1, y)
    enqueueIfCanvas(x, y - 1)
    enqueueIfCanvas(x, y + 1)
  }

  var minX = pixelWidth
  var minY = pixelHeight
  var maxX = -1
  var maxY = -1
  for y in 0..<pixelHeight {
    for x in 0..<pixelWidth {
      let offset = y * bytesPerRow + x * source.samplesPerPixel
      guard pixels[offset + 3] > 0 else { continue }
      minX = min(minX, x)
      minY = min(minY, y)
      maxX = max(maxX, x)
      maxY = max(maxY, y)
    }
  }

  guard maxX >= minX, maxY >= minY else {
    fputs("Skipped \(file.lastPathComponent): no foreground remained.\n", stderr)
    continue
  }

  let padding = max(8, Int(Double(max(pixelWidth, pixelHeight)) * 0.025))
  minX = max(0, minX - padding)
  minY = max(0, minY - padding)
  maxX = min(pixelWidth - 1, maxX + padding)
  maxY = min(pixelHeight - 1, maxY + padding)
  let croppedWidth = maxX - minX + 1
  let croppedHeight = maxY - minY + 1

  guard let output = NSBitmapImageRep(
    bitmapDataPlanes: nil,
    pixelsWide: croppedWidth,
    pixelsHigh: croppedHeight,
    bitsPerSample: 8,
    samplesPerPixel: 4,
    hasAlpha: true,
    isPlanar: false,
    colorSpaceName: .deviceRGB,
    bitmapFormat: .alphaNonpremultiplied,
    bytesPerRow: 0,
    bitsPerPixel: 0
  ), let outputPixels = output.bitmapData else {
    fputs("Skipped \(file.lastPathComponent): could not allocate output.\n", stderr)
    continue
  }

  for y in 0..<croppedHeight {
    for x in 0..<croppedWidth {
      let sourceOffset = (y + minY) * bytesPerRow + (x + minX) * source.samplesPerPixel
      let outputOffset = y * output.bytesPerRow + x * 4
      outputPixels[outputOffset] = pixels[sourceOffset]
      outputPixels[outputOffset + 1] = pixels[sourceOffset + 1]
      outputPixels[outputOffset + 2] = pixels[sourceOffset + 2]
      outputPixels[outputOffset + 3] = pixels[sourceOffset + 3]
    }
  }

  guard let png = output.representation(using: NSBitmapImageRep.FileType.png, properties: [:]) else {
    fputs("Skipped \(file.lastPathComponent): could not encode PNG.\n", stderr)
    continue
  }
  try png.write(to: file, options: .atomic)
  print("Cut out \(file.lastPathComponent)")
}
