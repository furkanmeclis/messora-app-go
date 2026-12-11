import UIKit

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
  /// "unsupported" (before iOS 18, or no tab bar controller) or "not-found".
  @discardableResult
  func apply() -> String {
    guard #available(iOS 18.0, *) else { return "unsupported" }
    guard let tabs = Self.tabBarController() else { return "unsupported" }
    if tabs.sidebar.delegate == nil { tabs.sidebar.delegate = self }
    guard let color = color else { return "off" }
    if tabs.sidebar.isHidden { return "hidden" }

    let content = (tabs.viewControllers ?? []).compactMap { $0.isViewLoaded ? $0.view : nil }
    let skip = Set(content.map(ObjectIdentifier.init))
    guard let list = Self.firstList(in: tabs.view, skipping: skip) else { return "not-found" }

    // The highest view above the list that holds no tab content.
    var container: UIView = list
    while let parent = container.superview, parent !== tabs.view,
          !content.contains(where: { $0.isDescendant(of: parent) }) {
      container = parent
    }
    container.backgroundColor = color
    Self.paint(container, color)
    return "painted"
  }

  private static func tabBarController() -> UITabBarController? {
    for scene in UIApplication.shared.connectedScenes {
      guard let windows = (scene as? UIWindowScene)?.windows else { continue }
      for window in windows {
        if let found = find(window.rootViewController) { return found }
      }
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
  private static func paint(_ view: UIView, _ color: UIColor) {
    if view is UICollectionReusableView || view is UIControl || view is UINavigationBar { return }
    if let effect = view as? UIVisualEffectView {
      effect.effect = nil
      effect.backgroundColor = color
    } else if let list = view as? UICollectionView {
      list.backgroundView = nil
      list.backgroundColor = color
    } else if (view.backgroundColor?.cgColor.alpha ?? 0) > 0 {
      view.backgroundColor = color
    }
    for sub in view.subviews { paint(sub, color) }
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
  }
}
