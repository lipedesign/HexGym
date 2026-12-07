// O corpo do PUT /api/data em gzip (RFC 1952), como o openGym 1.4.6 manda quando o servidor diz
// gzip_body (escolha 6 do plano da fase 5A). O Compression da Apple faz o DEFLATE cru (o
// COMPRESSION_ZLIB, sem o cabeçalho do zlib), pela compression_stream; o cabeçalho de 10 bytes e o
// fim, com o CRC-32 e o tamanho, são feitos aqui, porque o Compression não os escreve. O servidor
// confere os dois no zlib.gunzipSync.

import Compression
import Foundation

enum Gzip {
  struct Failed: Error {}

  // O cabeçalho: a assinatura, o método DEFLATE, nenhuma opção, sem horário, nenhuma dica de
  // compressão e o sistema desconhecido (255).
  private static let header: [UInt8] = [0x1f, 0x8b, 0x08, 0x00, 0, 0, 0, 0, 0x00, 0xff]

  static func compress(_ data: Data) throws -> Data {
    var out = Data(header)
    out.append(try deflate(data))
    var crc = crc32(data).littleEndian
    var size = UInt32(truncatingIfNeeded: data.count).littleEndian
    withUnsafeBytes(of: &crc) { out.append(contentsOf: $0) }
    withUnsafeBytes(of: &size) { out.append(contentsOf: $0) }
    return out
  }

  // O DEFLATE cru, em pedaços de 64 KiB, até a compression_stream dizer que acabou.
  private static func deflate(_ data: Data) throws -> Data {
    let stream = UnsafeMutablePointer<compression_stream>.allocate(capacity: 1)
    defer { stream.deallocate() }
    guard compression_stream_init(stream, COMPRESSION_STREAM_ENCODE, COMPRESSION_ZLIB) == COMPRESSION_STATUS_OK else { throw Failed() }
    defer { compression_stream_destroy(stream) }
    let chunk = 64 * 1024
    let buffer = UnsafeMutablePointer<UInt8>.allocate(capacity: chunk)
    defer { buffer.deallocate() }
    var out = Data()
    var empty: UInt8 = 0
    let status: compression_status = data.withUnsafeBytes { raw in
      withUnsafeMutablePointer(to: &empty) { none in
        stream.pointee.src_ptr = UnsafePointer(raw.bindMemory(to: UInt8.self).baseAddress ?? UnsafePointer(none))
        stream.pointee.src_size = raw.count
        var status = COMPRESSION_STATUS_OK
        repeat {
          stream.pointee.dst_ptr = buffer
          stream.pointee.dst_size = chunk
          status = compression_stream_process(stream, Int32(COMPRESSION_STREAM_FINALIZE.rawValue))
          if status == COMPRESSION_STATUS_ERROR { break }
          out.append(buffer, count: chunk - stream.pointee.dst_size)
        } while status == COMPRESSION_STATUS_OK
        return status
      }
    }
    guard status == COMPRESSION_STATUS_END else { throw Failed() }
    return out
  }

  // O CRC-32 do gzip (o polinômio 0xEDB88320, refletido), pela tabela de 256 entradas.
  private static let table: [UInt32] = (0..<256).map { n in
    var c = UInt32(n)
    for _ in 0..<8 { c = c & 1 == 1 ? 0xedb8_8320 ^ (c >> 1) : c >> 1 }
    return c
  }

  static func crc32(_ data: Data) -> UInt32 {
    var crc: UInt32 = 0xffff_ffff
    data.withUnsafeBytes { raw in
      for byte in raw { crc = table[Int((crc ^ UInt32(byte)) & 0xff)] ^ (crc >> 8) }
    }
    return crc ^ 0xffff_ffff
  }
}
