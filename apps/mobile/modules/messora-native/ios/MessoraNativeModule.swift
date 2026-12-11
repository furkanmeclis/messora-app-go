import ExpoModulesCore
import Foundation
import MetricKit
import UIKit

/**
 * Native crashes for the app's own error reporting (docs/MOBILE.md,
 * "Crash and error reports"), and the per-app language.
 *
 * MetricKit hands over crash diagnostics at a later launch (usually the next
 * one, at most once a day). They are written to a small file in Application
 * Support; JavaScript takes them with `takeNativeCrashReports()` and sends
 * them with its own queue. Nothing personal is in them: exception type,
 * signal, termination reason and the call stack tree (addresses and image
 * names).
 */
public class MessoraNativeModule: Module {
  public func definition() -> ModuleDefinition {
    Name("MessoraNative")

    OnCreate {
      CrashCollector.shared.start()
    }

    // Reports collected since the last call, then forgotten.
    AsyncFunction("takeNativeCrashReports") { () -> [[String: Any]] in
      return CrashCollector.shared.take()
    }

    // The app's language in the system settings (Settings › Messora ›
    // Language). nil follows the phone again. Takes effect at the next launch.
    // The iPad sidebar in the theme's surface (SidebarPainter). Answers
    // "painted", "hidden", "off", "unsupported" or "not-found".
    AsyncFunction("paintSidebar") { (color: UIColor?, promise: Promise) in
      SidebarPainter.shared.paint(color) { promise.resolve($0) }
    }.runOnQueue(.main)

    Function("setAppLanguage") { (tag: String?) in
      if let tag = tag, !tag.isEmpty {
        UserDefaults.standard.set([tag], forKey: "AppleLanguages")
      } else {
        UserDefaults.standard.removeObject(forKey: "AppleLanguages")
      }
    }
  }
}

final class CrashCollector: NSObject, MXMetricManagerSubscriber {
  static let shared = CrashCollector()

  private let queue = DispatchQueue(label: "tech.messora.crashes")
  private var started = false
  private let seenKey = "messora.crashes.seenUntil"
  private let maxReports = 20
  private let maxStack = 32_000

  private var fileURL: URL? {
    guard let dir = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first else {
      return nil
    }
    try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    return dir.appendingPathComponent("messora-native-crashes.json")
  }

  func start() {
    queue.sync {
      if started { return }
      started = true
    }
    MXMetricManager.shared.add(self)
    // Payloads delivered before this launch subscribed.
    didReceive(MXMetricManager.shared.pastDiagnosticPayloads)
  }

  func didReceive(_ payloads: [MXDiagnosticPayload]) {
    queue.async {
      let defaults = UserDefaults.standard
      let seenUntil = defaults.double(forKey: self.seenKey)
      var newest = seenUntil
      var reports = self.read()
      for payload in payloads {
        let end = payload.timeStampEnd.timeIntervalSince1970
        if end <= seenUntil { continue }
        newest = max(newest, end)
        for crash in payload.crashDiagnostics ?? [] {
          reports.append(self.report(crash, at: payload.timeStampEnd))
        }
      }
      if newest > seenUntil { defaults.set(newest, forKey: self.seenKey) }
      self.write(Array(reports.suffix(self.maxReports)))
    }
  }

  func take() -> [[String: Any]] {
    return queue.sync {
      let reports = read()
      if let url = fileURL { try? FileManager.default.removeItem(at: url) }
      return reports
    }
  }

  private func report(_ crash: MXCrashDiagnostic, at date: Date) -> [String: Any] {
    var name = "NativeCrash"
    if let type = crash.exceptionType {
      name = "EXC \(type)"
    }
    if let signal = crash.signal {
      name += " (signal \(signal))"
    }
    var message = crash.terminationReason ?? ""
    if let code = crash.exceptionCode {
      message = message.isEmpty ? "code \(code)" : "\(message) · code \(code)"
    }
    let tree = String(data: crash.callStackTree.jsonRepresentation(), encoding: .utf8) ?? ""
    let formatter = ISO8601DateFormatter()
    return [
      "kind": "native_crash",
      "name": name,
      "message": String(message.prefix(1000)),
      "stack": String(tree.prefix(maxStack)),
      "occurred_at": formatter.string(from: date),
      "build_number": crash.metaData.applicationBuildVersion,
      "os_version": String(crash.metaData.osVersion.prefix(40)),
      "device_model": crash.metaData.deviceType,
    ]
  }

  private func read() -> [[String: Any]] {
    guard let url = fileURL, let data = try? Data(contentsOf: url),
          let list = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]] else {
      return []
    }
    return list
  }

  private func write(_ reports: [[String: Any]]) {
    guard let url = fileURL else { return }
    if reports.isEmpty {
      try? FileManager.default.removeItem(at: url)
      return
    }
    if let data = try? JSONSerialization.data(withJSONObject: reports) {
      try? data.write(to: url, options: .atomic)
    }
  }
}
