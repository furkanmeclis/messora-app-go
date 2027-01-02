// Checks ios/CallStackTree.swift with made-up data. Not part of the app (the
// pod takes ios/ only) and not run by CI. From modules/messora-native:
//
//   swiftc -swift-version 5 -parse-as-library ios/CallStackTree.swift \
//     tests/call-stack-tree.swift -o /tmp/call-stack-tree && /tmp/call-stack-tree
import Foundation

let uuid = "0A1B2C3D-0000-4000-8000-00000000ABCD"

/// One thread in MetricKit's form, its frames nested from the top one.
func thread(_ binary: String, frames: Int, crashed: Bool) -> [String: Any] {
  var frame: [String: Any]?
  for i in (0..<frames).reversed() {
    var next: [String: Any] = [
      "binaryName": binary, "binaryUUID": uuid, "offsetIntoBinaryTextSegment": 1000 + i,
      "address": 4_300_000_000 + i, "sampleCount": 1,
    ]
    if let inner = frame { next["subFrames"] = [inner] }
    frame = next
  }
  return ["threadAttributed": crashed, "callStackRootFrames": frame.map { [$0] } ?? []]
}

func tree(_ threads: [[String: Any]]) -> Data {
  return try! JSONSerialization.data(withJSONObject: ["callStackPerThread": true, "callStacks": threads])
}

struct Read {
  var truncated = false
  var threads: [(crashed: Bool, frames: [[String: Any]])] = []
}

func read(_ text: String) -> Read {
  guard let root = try? JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any] else {
    fatalError("not valid JSON: \(text.prefix(200))")
  }
  var out = Read(truncated: root["truncated"] as? Bool ?? false)
  for stack in root["callStacks"] as! [[String: Any]] {
    var frames: [[String: Any]] = []
    var next = (stack["callStackRootFrames"] as! [[String: Any]]).first
    while let frame = next {
      frames.append(frame)
      next = (frame["subFrames"] as? [[String: Any]])?.first
    }
    out.threads.append((stack["threadAttributed"] as! Bool, frames))
  }
  return out
}

var failed = 0
func check(_ ok: Bool, _ what: String) {
  print(ok ? "ok    \(what)" : "FAIL  \(what)")
  if !ok { failed += 1 }
}

@main
struct Main {
  static func main() {
    let limit = 32_000

    // Everything fits: nothing is lost, the crashed thread comes first.
    var text = CallStackTree.compact(
      tree([thread("UIKitCore", frames: 3, crashed: false), thread("Messora", frames: 4, crashed: true)]),
      limit: limit)
    var got = read(text)
    check(got.threads.map { $0.crashed } == [true, false] && got.threads.map { $0.frames.count } == [4, 3],
          "short tree: crashed thread first, every frame")
    check(!got.truncated, "short tree: not marked as cut")
    let top = got.threads[0].frames[0]
    check(top["binaryName"] as? String == "Messora" && top["binaryUUID"] as? String == uuid
            && top["offsetIntoBinaryTextSegment"] as? Int == 1000, "top frame keeps binary, UUID and offset")
    check(!text.contains("address") && !text.contains("sampleCount"), "other fields go")

    // The case of issue 315: the crashed thread lies behind the cut.
    let long = (0..<40).map { _ in thread("libsystem_kernel.dylib", frames: 60, crashed: false) }
      + [thread("Messora", frames: 50, crashed: true)]
    let data = tree(long)
    check(!String(decoding: data, as: UTF8.self).prefix(limit).contains("Messora"), "the old cut lost the thread")
    text = CallStackTree.compact(data, limit: limit)
    got = read(text)
    check(text.utf8.count <= limit, "long tree: within the limit (\(text.utf8.count))")
    check(got.threads[0].crashed && got.threads[0].frames.count == 50, "long tree: crashed thread whole")
    check(got.threads.count > 1 && got.truncated, "long tree: other threads too, marked as cut")

    // Limits of every size give valid JSON.
    var valid = true
    for small in stride(from: 300, through: 32_000, by: 317) {
      let part = CallStackTree.compact(data, limit: small)
      let back = read(part)
      if part.utf8.count > small || back.threads.first?.crashed != true { valid = false }
    }
    check(valid, "any limit: valid JSON with the crashed thread")

    got = read(CallStackTree.compact(tree([thread("Messora", frames: 200, crashed: true),
                                           thread("UIKitCore", frames: 5, crashed: false)]), limit: 8_000))
    check(got.threads.count == 2 && got.threads[0].frames.count > 10, "deep crashed thread leaves room for others")

    // No frames, no crashed thread, odd values.
    got = read(CallStackTree.compact(tree([thread("Messora", frames: 0, crashed: true)]), limit: limit))
    check(got.threads[0].crashed && got.threads[0].frames.isEmpty, "a thread without frames stays")
    got = read(CallStackTree.compact(tree([thread("Messora", frames: 2, crashed: false)]), limit: limit))
    check(got.threads.count == 1 && !got.threads[0].crashed, "no thread is marked as crashed by us")
    text = CallStackTree.compact(
      tree([["threadAttributed": true, "callStackRootFrames": [[
        "binaryName": "ada@example.com\"", "binaryUUID": "not-a-uuid",
        "offsetIntoBinaryTextSegment": 905_551_112_233, "note": "secret",
        "subFrames": [["binaryName": "Messora", "offsetIntoBinaryTextSegment": 7]],
      ] as [String: Any]]]]), limit: limit)
    got = read(text)
    check(got.threads[0].frames.count == 2 && got.threads[0].frames[1]["offsetIntoBinaryTextSegment"] as? Int == 7,
          "a frame with invalid values keeps its place")
    check(!text.contains("ada") && !text.contains("not-a") && !text.contains("9055") && !text.contains("secret"),
          "invalid values and unknown fields go")

    // Not readable: cut as before.
    check(CallStackTree.compact(Data("{\"callStacks\":[{".utf8), limit: 5) == "{\"cal", "broken JSON is cut as it is")
    check(CallStackTree.compact(Data(), limit: limit) == "", "empty data")
    for depth in [200, 250, 300, 600] {
      let out = CallStackTree.compact(tree([thread("Messora", frames: depth, crashed: true)]), limit: 1_000_000)
      print("note  \(depth) frames deep: \(out.contains("address") ? "cut as it is" : "read")")
    }

    print(failed == 0 ? "all passed" : "\(failed) failed")
    exit(failed == 0 ? 0 : 1)
  }
}
