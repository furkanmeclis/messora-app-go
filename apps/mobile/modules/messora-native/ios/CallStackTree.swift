import Foundation

/**
 * Makes MetricKit's call stack tree fit an error report (docs/MOBILE.md,
 * "Error reports"). The tree lists every thread and is often far longer than
 * a report may be; cut as it comes, it can lose the thread that crashed.
 *
 * The result has MetricKit's own form, is always valid JSON and holds only
 * what the server reads: the crashed thread first, and of each frame the
 * binary, its UUID and the offset in it. Foundation only, so that
 * tests/call-stack-tree.swift runs without Xcode.
 */
enum CallStackTree {
  private struct Thread {
    var crashed: Bool
    var frames: [String]  // each an object without its closing brace
  }

  /// The tree in at most `limit` characters. What cannot be read (not
  /// MetricKit's form, or nested deeper than JSONSerialization goes) is cut
  /// as it is.
  static func compact(_ json: Data, limit: Int) -> String {
    guard let root = (try? JSONSerialization.jsonObject(with: json)) as? [String: Any],
          let stacks = root["callStacks"] as? [[String: Any]], !stacks.isEmpty else {
      return String(String(decoding: json, as: UTF8.self).prefix(limit))
    }
    let all = stacks.map {
      Thread(crashed: $0["threadAttributed"] as? Bool ?? false, frames: frames(of: $0))
    }
    return encode(all.filter { $0.crashed } + all.filter { !$0.crashed }, limit: limit)
  }

  /// A thread's frames, from where it was to its outermost caller.
  private static func frames(of stack: [String: Any]) -> [String] {
    var out: [String] = []
    var left = Array((stack["callStackRootFrames"] as? [[String: Any]] ?? []).reversed())
    while let frame = left.popLast() {
      out.append(fields(of: frame))
      left.append(contentsOf: (frame["subFrames"] as? [[String: Any]] ?? []).reversed())
    }
    return out
  }

  /// Only values in their valid form, so nothing needs escaping. The server
  /// has the same rules.
  private static func fields(of frame: [String: Any]) -> String {
    var out: [String] = []
    if let name = frame["binaryName"] as? String,
       name.range(of: "^[0-9A-Za-z._+-]{1,100}\\z", options: .regularExpression) != nil {
      out.append("\"binaryName\":\"\(name)\"")
    }
    if let text = frame["binaryUUID"] as? String, let uuid = UUID(uuidString: text) {
      out.append("\"binaryUUID\":\"\(uuid.uuidString)\"")
    }
    if let offset = frame["offsetIntoBinaryTextSegment"] as? Int, (0...999_999_999).contains(offset) {
      out.append("\"offsetIntoBinaryTextSegment\":\(offset)")
    }
    return "{" + out.joined(separator: ",")
  }

  /// Too long: the other threads lose their outermost frames first, then go
  /// from the last. The crashed thread is shortened only beyond half of the
  /// room.
  private static func encode(_ threads: [Thread], limit: Int) -> String {
    let head = "{\"callStackPerThread\":true,\"callStacks\":["
    let whole = threads.map { encode($0, frames: $0.frames.count) }
    let full = head + whole.joined(separator: ",") + "]}"
    if full.utf8.count <= limit { return full }

    let tail = "],\"truncated\":true}"
    let room = limit - head.utf8.count - tail.utf8.count
    var fitting: [String] = []
    for keep in [64, 32, 16, 8] {
      fitting = []
      var used = 0
      for thread in threads {
        var count = thread.crashed ? thread.frames.count : min(thread.frames.count, keep)
        var text = encode(thread, frames: count)
        while thread.crashed, text.utf8.count > room / 2, count > 1 {
          count = count * 3 / 4
          text = encode(thread, frames: count)
        }
        if used + text.utf8.count + 1 > room { break }
        used += text.utf8.count + 1
        fitting.append(text)
      }
      if fitting.count == threads.count { break }
    }
    return head + fitting.joined(separator: ",") + tail
  }

  private static func encode(_ thread: Thread, frames count: Int) -> String {
    var out = "{\"threadAttributed\":\(thread.crashed),\"callStackRootFrames\":["
    for (i, frame) in thread.frames.prefix(count).enumerated() {
      out += frame
      if i < count - 1 { out += frame == "{" ? "\"subFrames\":[" : ",\"subFrames\":[" }
    }
    return out + String(repeating: "}]", count: count) + (count == 0 ? "]" : "") + "}"
  }
}
