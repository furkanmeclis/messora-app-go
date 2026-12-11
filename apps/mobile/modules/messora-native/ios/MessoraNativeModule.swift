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

// MARK: - iPad sidebar

/**
 * Paints the iPad tab sidebar (UITabBarController's sidebar) with the app
 * theme's surface. iOS has no public setting for the sidebar's background,
 * so this finds the sidebar's list view and its container and paints them.
 *
 * Nothing here depends on private class names: the sidebar is the collection
 * view under the tab bar controller's view that is not inside a tab's own
 * content. When a future iOS lays it out differently, nothing is painted
 * (the system look stays) and `apply()` answers "not-found", which the app
 * reports so we notice.
 */
final class SidebarPainter: NSObject {
  static let shared = SidebarPainter()

  private var color: UIColor?

  /// Paints with `color` (nil stops painting at the next sidebar change)
  /// and answers with the result once the sidebar is found, or after a few
  /// tries a short while apart (the sidebar is built after it shows).
  func paint(_ color: UIColor?, done: @escaping (String) -> Void) {
    self.color = color
    attempt(left: 4, done: done)
  }

  private func attempt(left: Int, done: @escaping (String) -> Void) {
    let status = apply()
    if status == "not-found" && left > 0 {
      DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) {
        self.attempt(left: left - 1, done: done)
      }
      return
    }
    done(status)
  }

  /// "painted", "hidden" (no sidebar on screen), "off" (no colour set),
  /// "unsupported" (before iOS 18) or "not-found" (no tab bar controller
  /// or no sidebar list in it).
  @discardableResult
  func apply() -> String {
    let status = applyOnce()
    SidebarProbe.write(status)  // TEMP-SIDEBAR-PROBE
    return status
  }

  private func applyOnce() -> String {
    guard #available(iOS 18.0, *) else { return "unsupported" }
    // Not there yet (the tabs mount after the app's first screen), or a
    // new iOS hosts it differently: retried, then reported.
    guard let tabs = Self.tabBarController() else { return "not-found" }
    if tabs.sidebar.delegate == nil { tabs.sidebar.delegate = self }
    guard let color = color else { return "off" }
    if tabs.sidebar.isHidden { return "hidden" }

    let content = (tabs.viewControllers ?? []).compactMap { $0.isViewLoaded ? $0.view : nil }
    let skip = Set(content.map(ObjectIdentifier.init))
    guard let list = Self.firstList(in: tabs.view, skipping: skip),
          list.bounds.width > 40 else { return "not-found" }

    // The sidebar column: the highest view above the list that is no wider
    // than the list and holds no tab content. Never anything wider, which
    // could lie over the content (iPadOS overlays the sidebar).
    let width = list.bounds.width
    var container: UIView = list
    while let parent = container.superview, parent !== tabs.view,
          parent.bounds.width <= width + 1,
          !content.contains(where: { $0.isDescendant(of: parent) }) {
      container = parent
    }
    if container !== list { container.backgroundColor = color }
    Self.paint(container, color, maxWidth: width + 1)
    return "painted"
  }

  /// The app's tab bar controller. react-native-screens hosts it inside
  /// React Native's views rather than as a child view controller, so it is
  /// found through the views: a controller's view answers it as `next`.
  static func tabBarController() -> UITabBarController? {
    for scene in UIApplication.shared.connectedScenes {
      guard let windows = (scene as? UIWindowScene)?.windows else { continue }
      for window in windows {
        if let found = find(window.rootViewController) ?? find(in: window) { return found }
      }
    }
    return nil
  }

  private static func find(in view: UIView) -> UITabBarController? {
    if let tabs = view.next as? UITabBarController { return tabs }
    for sub in view.subviews {
      if let found = find(in: sub) { return found }
    }
    return nil
  }

  private static func find(_ controller: UIViewController?) -> UITabBarController? {
    guard let controller = controller else { return nil }
    if let tabs = controller as? UITabBarController { return tabs }
    for child in controller.children {
      if let found = find(child) { return found }
    }
    return find(controller.presentedViewController)
  }

  private static func firstList(in view: UIView, skipping skip: Set<ObjectIdentifier>) -> UICollectionView? {
    if skip.contains(ObjectIdentifier(view)) || view is UITabBar { return nil }
    if let list = view as? UICollectionView { return list }
    for sub in view.subviews {
      if let found = firstList(in: sub, skipping: skip) { return found }
    }
    return nil
  }

  /// Materials become the colour; rows, buttons and bars keep their look.
  private static func paint(_ view: UIView, _ color: UIColor, maxWidth: CGFloat) {
    if view is UICollectionReusableView || view is UIControl || view is UINavigationBar { return }
    if view.bounds.width > maxWidth { return }
    if let effect = view as? UIVisualEffectView {
      effect.effect = nil
      effect.backgroundColor = color
    } else if let list = view as? UICollectionView {
      list.backgroundView = nil
      list.backgroundColor = color
    } else if (view.backgroundColor?.cgColor.alpha ?? 0) > 0 {
      view.backgroundColor = color
    }
    for sub in view.subviews { paint(sub, color, maxWidth: maxWidth) }
  }
}

@available(iOS 18.0, *)
extension SidebarPainter: UITabBarController.Sidebar.Delegate {
  // Shown again (rotation, the sidebar button): paint the new views too.
  func tabBarController(
    _ tabBarController: UITabBarController,
    sidebarVisibilityWillChange sidebar: UITabBarController.Sidebar,
    animator: any UITabBarController.Sidebar.Animating
  ) {
    animator.addCompletion { self.apply() }
    DispatchQueue.main.async { self.apply() }
    DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { self.apply() }
  }
}

// TEMP-SIDEBAR-PROBE: what the painter sees, for the simulator check.
enum SidebarProbe {
  static func write(_ status: String) {
    var out = "status=\(status)\n"
    if #available(iOS 18.0, *) {
      for scene in UIApplication.shared.connectedScenes {
        for window in (scene as? UIWindowScene)?.windows ?? [] {
          if let tabs = SidebarPainter.tabBarController(), window === tabs.view.window {
            out += "hidden=\(tabs.sidebar.isHidden) vcs=\(tabs.viewControllers?.count ?? -1)\n"
            dump(tabs.view, 0, &out)
          }
        }
      }
    }
    let url = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
      .appendingPathComponent("sidebar-probe.txt")
    try? out.write(to: url, atomically: true, encoding: .utf8)
  }
  private static func find(_ c: UIViewController?) -> UITabBarController? {
    guard let c = c else { return nil }
    if let t = c as? UITabBarController { return t }
    for k in c.children { if let f = find(k) { return f } }
    return find(c.presentedViewController)
  }
  private static func dump(_ v: UIView, _ d: Int, _ out: inout String) {
    if d > 14 || out.count > 60_000 { return }
    let a = v.backgroundColor?.cgColor.alpha ?? 0
    let bg = v.backgroundColor.map { String(describing: $0) } ?? "-"
    out += String(repeating: " ", count: d) + "\(type(of: v)) \(Int(v.frame.minX)),\(Int(v.frame.minY)) \(Int(v.bounds.width))x\(Int(v.bounds.height)) a=\(a) bg=\(bg)\n"
    if String(describing: type(of: v)).hasPrefix("RCT") { return }
    for s in v.subviews { dump(s, d + 1, &out) }
  }
}
