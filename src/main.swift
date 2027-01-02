import AppKit
import ServiceManagement
import WebKit

/// One alert. Alerts are shown through `Cat.notify`.
struct Alert {
    struct Button { let label: String; let cmd: String; var icon = "" }   // with an icon, the label is only for VoiceOver
    let title: String, text: String, buttons: [Button]
}

final class CatPanel: NSPanel {
    override var canBecomeKey: Bool { false }
    override func constrainFrameRect(_ r: NSRect, to s: NSScreen?) -> NSRect { r }   // the cat may sit right at the edge
}
final class CatWebView: WKWebView {
    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
}

/// Apple has no plank symbol, so this one is drawn here: a person on their forearms, seen from the side.
func plankIcon(_ ink: NSColor) -> NSImage {
    NSImage(size: NSSize(width: 20, height: 14), flipped: true) { _ in
        ink.setStroke(); ink.setFill()
        NSBezierPath(ovalIn: NSRect(x: 0.5, y: 2, width: 4.2, height: 4.2)).fill()
        func line(_ width: CGFloat, _ points: [NSPoint]) {
            let p = NSBezierPath(); p.lineWidth = width; p.lineCapStyle = .round; p.lineJoinStyle = .round
            p.move(to: points[0]); points.dropFirst().forEach { p.line(to: $0) }; p.stroke()
        }
        line(2.8, [NSPoint(x: 6, y: 6), NSPoint(x: 12, y: 8)])                              // back
        line(2.0, [NSPoint(x: 12, y: 8), NSPoint(x: 18.6, y: 11.4)])                        // legs
        line(1.8, [NSPoint(x: 6, y: 6.5), NSPoint(x: 6, y: 11.8), NSPoint(x: 1.6, y: 11.8)]) // arm on the floor
        return true
    }
}

/// A menu row with a switch on the right. The menu stays open, so you see it flip.
final class ToggleRow: NSView {
    let title: String, symbol: String, flip: () -> Bool
    var on: Bool
    init(_ title: String, _ symbol: String, on: Bool, flip: @escaping () -> Bool) {
        self.title = title; self.symbol = symbol; self.on = on; self.flip = flip
        let w = (title as NSString).size(withAttributes: [.font: NSFont.menuFont(ofSize: 0)]).width
        super.init(frame: NSRect(x: 0, y: 0, width: ceil(w) + 100, height: 24))
        autoresizingMask = .width
        setAccessibilityElement(true); setAccessibilityRole(.checkBox); setAccessibilityLabel(title); setAccessibilityValue(on)
    }
    required init?(coder: NSCoder) { nil }
    override var isFlipped: Bool { true }
    override func draw(_ dirty: NSRect) {
        let hot = enclosingMenuItem?.isHighlighted ?? false, ink: NSColor = hot ? .white : .labelColor
        if hot { NSColor.selectedContentBackgroundColor.setFill(); NSBezierPath(roundedRect: bounds.insetBy(dx: 5, dy: 0), xRadius: 8, yRadius: 8).fill() }
        let image = symbol == "plank" ? plankIcon(ink) : NSImage(systemSymbolName: symbol, accessibilityDescription: nil)?.withSymbolConfiguration(.init(pointSize: 13, weight: .regular).applying(.init(paletteColors: [ink])))
        if let i = image {
            i.draw(in: NSRect(x: 24 - i.size.width / 2, y: 12 - i.size.height / 2, width: i.size.width, height: i.size.height), from: .zero, operation: .sourceOver, fraction: 1, respectFlipped: true, hints: nil)
        }
        let f = NSFont.menuFont(ofSize: 0)
        (title as NSString).draw(at: NSPoint(x: 39, y: (24 - ceil(f.ascender - f.descender)) / 2), withAttributes: [.font: f, .foregroundColor: ink])
        // The switch: 32 x 18, black when on (the brand colour), grey when off.
        let t = NSRect(x: bounds.width - 46, y: 3, width: 32, height: 18)
        let dark = effectiveAppearance.bestMatch(from: [.aqua, .darkAqua]) == .darkAqua
        (on ? (dark ? NSColor(red: 0.83, green: 0.18, blue: 0, alpha: 1) : .black) : NSColor.gray.withAlphaComponent(0.35)).setFill()
        let track = NSBezierPath(roundedRect: t, xRadius: 9, yRadius: 9); track.fill()
        if hot { NSColor.white.setStroke(); track.stroke() }
        NSColor.white.setFill(); NSBezierPath(ovalIn: NSRect(x: on ? t.maxX - 16 : t.minX + 2, y: 5, width: 14, height: 14)).fill()
    }
    @objc func press() { _ = accessibilityPerformPress() }
    override func mouseUp(with e: NSEvent) { press() }
    override func accessibilityPerformPress() -> Bool { on = flip(); setAccessibilityValue(on); needsDisplay = true; return true }
}

final class Cat: NSObject, NSApplicationDelegate, WKScriptMessageHandler, NSMenuDelegate {
    enum Phase: String { case idle, work, rest }

    let size = NSSize(width: 640, height: 480)
    let store = UserDefaults.standard
    var panel: CatPanel!, web: CatWebView!, status: NSStatusItem!
    var ready = false

    // MARK: launch

    func applicationDidFinishLaunching(_ n: Notification) {
        store.register(defaults: ["work": 45, "rest": 15, "cat": 150, "sound": true, "secondsPerMinute": 60])

        restoreTimer()

        let conf = WKWebViewConfiguration()
        conf.userContentController.add(self, name: "app")
        web = CatWebView(frame: NSRect(origin: .zero, size: size), configuration: conf)
        web.setValue(false, forKey: "drawsBackground")

        panel = CatPanel(contentRect: web.frame, styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
        panel.isOpaque = false
        panel.backgroundColor = .clear
        panel.hasShadow = false
        panel.hidesOnDeactivate = false
        panel.isReleasedWhenClosed = false
        panel.ignoresMouseEvents = true
        panel.contentView = web
        applyLevel()
        restorePosition()
        // Opened by macOS at login: nobody is waiting for the cat, so it takes its place quietly.
        let e = NSAppleEventManager.shared().currentAppleEvent
        atLogin = e?.eventID == kAEOpenApplication && e?.paramDescriptor(forKeyword: keyAEPropData)?.enumCodeValue == keyAELaunchedAsLogInItem
        if !atLogin { panel.alphaValue = 0 }   // no flash in the corner before the launch animation

        let page = Bundle.main.resourceURL!.appendingPathComponent("web/index.html")
        web.loadFileURL(page, allowingReadAccessTo: page.deletingLastPathComponent())

        status = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        status.button?.font = .monospacedDigitSystemFont(ofSize: NSFont.systemFontSize(for: .regular), weight: .regular)
        status.button?.image = NSImage(systemSymbolName: "cat.fill", accessibilityDescription: "Black cat")
            ?? NSImage(systemSymbolName: "pawprint.fill", accessibilityDescription: "Black cat")   // older macOS has no cat symbol
        let menu = NSMenu(); menu.delegate = self
        status.menu = menu

        NotificationCenter.default.addObserver(forName: NSApplication.didChangeScreenParametersNotification, object: nil, queue: .main) { [weak self] _ in
            if self?.loading == false { self?.restorePosition() }
        }
        // A click outside closes the bubble. An alert stays until you pick an action.
        NSEvent.addGlobalMonitorForEvents(matching: [.leftMouseDown, .rightMouseDown]) { [weak self] _ in self?.clickedOutside() }
        let fast = Timer(timeInterval: 1.0 / 30, repeats: true) { [weak self] _ in self?.trackMouse() }
        let slow = Timer(timeInterval: 0.5, repeats: true) { [weak self] _ in self?.tick() }
        RunLoop.main.add(fast, forMode: .common)
        RunLoop.main.add(slow, forMode: .common)
    }

    func js(_ fn: String, _ args: Any...) {
        guard ready, let d = try? JSONSerialization.data(withJSONObject: args), let s = String(data: d, encoding: .utf8) else { return }
        web.evaluateJavaScript("\(fn)(...\(s)); 0")
    }

    // MARK: greeting (so that opening the app is always noticed)

    var atLogin = false, loading = false, greeting = false

    func after(_ s: Double, _ f: @escaping () -> Void) { DispatchQueue.main.asyncAfter(deadline: .now() + s, execute: f) }

    func launched() {
        if atLogin { return }
        if phase == .idle, !store.bool(forKey: "welcomed") { wakeUp() } else { greet() }
        after(0.1) { self.panel.alphaValue = 1 }
    }

    /// Opening the app again while it runs: the cat comes out.
    func applicationShouldHandleReopen(_ app: NSApplication, hasVisibleWindows: Bool) -> Bool { greet(); return false }

    /// The very first launch: the cat wakes up in the middle of the screen, then jumps to its corner, so you see where it lives.
    func wakeUp() {
        loading = true
        let corner = panel.frame.origin, m = NSEvent.mouseLocation
        if let f = (NSScreen.screens.first { $0.frame.contains(m) } ?? NSScreen.main)?.frame {
            panel.setFrameOrigin(NSPoint(x: f.midX - size.width / 2, y: f.midY - 165))   // 165: the middle of the card
        }
        applyLevel()
        js("loader")
        after(2.8) {
            let flight = NSWorkspace.shared.accessibilityDisplayShouldReduceMotion ? 0.01 : 0.8
            self.js("leaveLoader", flight * 1000)
            self.fly(to: corner, seconds: flight) {
                self.loading = false; self.greeting = true
                self.store.set(true, forKey: "welcomed")
                self.place(self.seat); self.applyLevel()
                self.after(0.3) { self.hello() }
            }
        }
    }

    func fly(to end: NSPoint, seconds: Double, then done: @escaping () -> Void) {
        let a = panel.frame.origin, began = Date()
        let t = Timer(timeInterval: 1.0 / 60, repeats: true) { [weak self] t in
            guard let self else { return t.invalidate() }
            let p = min(1, Date().timeIntervalSince(began) / seconds)
            self.panel.setFrameOrigin(NSPoint(x: a.x + (end.x - a.x) * p, y: a.y + (end.y - a.y) * p + 440 * p * (1 - p)))
            if p == 1 { t.invalidate(); done() }
        }
        RunLoop.main.add(t, forMode: .common)
    }

    /// Every other launch: the cat jumps out above the windows and says hello. An alert is above everything already.
    func greet() {
        guard ready, !loading, !greeting, current == nil else { return }
        greeting = true
        if phase != .work { js(panel.alphaValue == 1 && !covered ? "hop" : "rise") }   // already in sight: a hop is enough
        after(0.05) { self.applyLevel() }
        after(0.85) { self.hello() }
    }
    func hello() {
        guard greeting, current == nil, !panelOpen else { return }
        guard phase == .idle else { return openPanel() }
        panelOpen = true
        show(Alert(title: "Hi! I live here.", text: "Click me when you want to focus.",
                   buttons: [.init(label: "Start \(workMin) min", cmd: "work"), .init(label: "Later", cmd: "dismiss")]), alert: false)
    }

    /// Do windows hide the cat's place on the desktop? Nine points of the cat against the frames of ordinary windows; this needs no permission.
    var covered: Bool {
        let list = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]] ?? []
        let frames = list.compactMap { i -> CGRect? in
            guard i[kCGWindowLayer as String] as? Int == 0, (i[kCGWindowAlpha as String] as? Double ?? 1) > 0.5,
                  let b = i[kCGWindowBounds as String] as? NSDictionary else { return nil }
            return CGRect(dictionaryRepresentation: b)
        }
        let w = store.double(forKey: "cat"), top = NSScreen.screens.first?.frame.maxY ?? 0   // window lists count y from the top
        return [-0.3, 0, 0.3].allSatisfy { dx in [0.1, 0.35, 0.6].allSatisfy { dy in
            frames.contains { $0.contains(CGPoint(x: seat.x + w * dx, y: top - seat.y - w * dy)) }
        } }
    }

    func closePanel() {
        panelOpen = false; js("hideBubble")
        guard greeting else { return }
        greeting = false
        if phase == .work { return applyLevel() }
        guard covered else { return applyLevel() }   // nothing to hide under: the cat just stays where it sits
        js("sink")
        after(0.45) { self.applyLevel() }
    }

    // MARK: window

    /// The cat normally lives on the desktop, under windows. During work it stays above windows. When the app is opened, the cat also comes above windows to say hello. During an alert it is above everything, even full-screen video.
    func applyLevel() {
        panel.level = current != nil ? .screenSaver : phase == .work || greeting || loading ? .statusBar : NSWindow.Level(rawValue: Int(CGWindowLevelForKey(.desktopIconWindow)) + 1)
        panel.collectionBehavior = [.canJoinAllSpaces, .stationary, .ignoresCycle, .fullScreenAuxiliary]   // do not change on the fly: the window may then fail to appear over full-screen video
        panel.orderFrontRegardless()
    }

    func restorePosition() {
        if store.object(forKey: "x") != nil {
            place(NSPoint(x: store.double(forKey: "x"), y: store.double(forKey: "y")))
        } else if let v = NSScreen.main?.visibleFrame {
            place(NSPoint(x: v.maxX - 160, y: v.minY))
        }
    }

    /// Where the cat sits: the middle of the bottom edge of the window.
    var seat: NSPoint { NSPoint(x: panel.frame.midX, y: panel.frame.minY) }

    func place(_ p: NSPoint) {
        let screens = NSScreen.screens
        guard let screen = screens.first(where: { $0.frame.insetBy(dx: -1, dy: -1).contains(p) }) ?? NSScreen.main ?? screens.first else { return }
        let v = screen.visibleFrame, w = store.double(forKey: "cat"), half = w / 2
        let x = min(max(p.x, v.minX + half), v.maxX - half)
        let y = min(max(p.y, v.minY), max(v.minY, v.maxY - w * 0.74 - 210))   // leave room for the bubble above
        panel.setFrame(NSRect(x: x - size.width / 2, y: y, width: size.width, height: size.height), display: true)
        js("setLayout", w, x - v.minX, v.maxX - x)
    }

    // MARK: mouse

    var lastMouse = NSPoint.zero, idleTicks = 0
    var drag: (start: NSPoint, seat: NSPoint, moved: Bool)?

    func trackMouse() {
        if loading { return }
        let m = NSEvent.mouseLocation
        if var d = drag {
            if NSEvent.pressedMouseButtons & 1 == 1 {
                if hypot(m.x - d.start.x, m.y - d.start.y) > 4 { d.moved = true }
                drag = d
                if d.moved { place(NSPoint(x: d.seat.x + m.x - d.start.x, y: d.seat.y + m.y - d.start.y)) }
            } else {
                drag = nil
                if d.moved { home = nil; store.set(seat.x, forKey: "x"); store.set(seat.y, forKey: "y") }
                else if current == nil { togglePanel() }
            }
            return
        }
        let moved = m != lastMouse
        lastMouse = m
        idleTicks = moved ? 0 : idleTicks + 1
        // Mouse is still: check less often, in case a bubble appeared under it.
        guard moved || idleTicks % 6 == 0, panel.frame.insetBy(dx: -60, dy: -60).contains(m) || !panel.ignoresMouseEvents else { return }
        js("mouse", m.x - panel.frame.minX, panel.frame.maxY - m.y, moved)
    }

    func userContentController(_ c: WKUserContentController, didReceive msg: WKScriptMessage) {
        guard let b = msg.body as? [String: Any] else { return }
        if b["ready"] != nil { ready = true; place(seat); pushTimer(); launched() }
        if let hot = b["hot"] as? Bool { panel.ignoresMouseEvents = !hot }
        if b["down"] != nil { drag = (NSEvent.mouseLocation, seat, false) }
        if b["menu"] != nil {
            let menu = NSMenu(); menuNeedsUpdate(menu)
            DispatchQueue.main.async { menu.popUp(positioning: nil, at: NSEvent.mouseLocation, in: nil) }
        }
        if let cmd = b["cmd"] as? String { run(cmd) }
    }

    // MARK: alerts

    var current: Alert?, queue: [Alert] = [], home: NSPoint?
    var panelOpen = false, shownAt = Date(), rings = 0

    func notify(_ a: Alert) {
        queue.append(a)
        if current == nil { nextAlert() }
    }

    func nextAlert() {
        if queue.isEmpty {
            guard current != nil else { return }
            current = nil
            js("hideBubble")
            place(home ?? seat); home = nil
            applyLevel()
            return
        }
        let a = queue.removeFirst()
        current = a; panelOpen = false; greeting = false; shownAt = Date(); rings = 1
        // The cat comes to the screen the cursor is on.
        let m = NSEvent.mouseLocation
        if home == nil, let s = NSScreen.screens.first(where: { $0.frame.contains(m) }), !s.frame.contains(NSPoint(x: seat.x, y: seat.y + 1)) {
            home = seat
            place(NSPoint(x: s.visibleFrame.maxX - 200, y: s.visibleFrame.minY))
        } else { place(seat) }
        applyLevel()
        show(a, alert: true)
        ring()
    }

    func show(_ a: Alert, alert: Bool) {
        js("showBubble", ["title": a.title, "text": a.text, "alert": alert, "buttons": a.buttons.map { ["label": $0.label, "cmd": $0.cmd, "icon": $0.icon] }] as [String: Any])
    }
    /// A soft harp (web/alert.m4a, made for this app): work is done, the break is over, or a test alert.
    lazy var chime = Bundle.main.url(forResource: "alert", withExtension: "m4a", subdirectory: "web").flatMap { NSSound(contentsOf: $0, byReference: true) }
    func ring() { if store.bool(forKey: "sound") { chime?.stop(); chime?.play() } }

    // MARK: pomodoro

    var phase = Phase.idle, end = Date(), paused: TimeInterval?, done = 0, total: TimeInterval = 0
    var minute: Double { store.double(forKey: "secondsPerMinute") }   // time can be sped up for testing
    var workMin: Int { store.integer(forKey: "work") }
    /// Every fourth break is at least 15 minutes.
    var restMin: Int { let r = store.integer(forKey: "rest"); return done > 0 && done % 4 == 0 ? max(r, 15) : r }
    var remain: TimeInterval { max(0, paused ?? end.timeIntervalSinceNow) }
    var clock: String { let s = Int(remain.rounded(.up)); return String(format: "%02d:%02d", s / 60, s % 60) }

    /// Healthy breaks (off by default): every break comes with one small thing to do, in turn. Each one can be switched off.
    let ideas: [(name: String, symbol: String, text: String)] = [
        ("Plank", "plank", "Hold a plank for 1 minute."),
        ("Abs", "figure.core.training", "Do 15 crunches."),
        ("Water", "drop", "Drink a glass of water."),
        ("Jump rope", "figure.jumprope", "Jump rope for 2 minutes."),
        ("Squats", "figure.strengthtraining.functional", "Do 15 squats."),
        ("Stretch", "figure.flexibility", "Stretch your neck and back."),
        ("Eye exercises", "eye", "Do some eye exercises."),
        ("Fresh air", "wind", "Open a window for fresh air."),
    ]
    var skipped: [String] { store.stringArray(forKey: "skip") ?? [] }
    /// The first switched-on idea at or after `start`, wrapping around. Nil when all are off.
    func ideaIndex(from start: Int) -> Int? {
        let off = skipped
        return ideas.indices.map { (start + $0) % ideas.count }.first { !off.contains(ideas[$0].name) }
    }
    var idea: String? { store.bool(forKey: "healthy") ? ideaIndex(from: store.integer(forKey: "idea")).map { ideas[$0].text } : nil }

    func start(_ p: Phase, minutes: Int) {
        phase = p; paused = nil; total = Double(minutes) * minute; end = Date().addingTimeInterval(total)
        saveTimer()
        pushTimer()
    }

    /// The timer survives a restart of the app.
    func saveTimer() {
        store.set(["phase": phase.rawValue, "end": end, "paused": paused ?? -1, "done": done, "total": total] as [String: Any], forKey: "timer")
    }
    func restoreTimer() {
        guard let d = store.dictionary(forKey: "timer"), let p = Phase(rawValue: d["phase"] as? String ?? ""), let e = d["end"] as? Date,
              e.timeIntervalSinceNow > -3600 else { return }   // older than an hour no longer matters
        let left = d["paused"] as? Double ?? -1
        phase = p; end = e; paused = left >= 0 ? left : nil; done = d["done"] as? Int ?? 0
        total = d["total"] as? Double ?? Double(workMin) * minute
    }

    func tick() {
        if phase != .idle, paused == nil, remain <= 0 {
            let was = phase
            phase = .idle
            defer { saveTimer() }
            if was == .work {
                done += 1
                store.set(ideaIndex(from: store.integer(forKey: "idea") + 1) ?? 0, forKey: "idea")
                notify(Alert(title: "Great work!", text: "\(Int((total / minute).rounded())) minutes done.\n\(idea ?? "Time to stretch.")",
                             buttons: [.init(label: "\(restMin) min break", cmd: "rest"), .init(label: "5 more min", cmd: "extend")]))
            } else {
                notify(Alert(title: "Break's over", text: "Purr. Another round?",
                             buttons: [.init(label: "Focus \(workMin) min", cmd: "work"), .init(label: "Finish", cmd: "stop")]))
            }
        }
        // Alert not noticed: two more rings, a minute apart.
        if current != nil, rings < 3, Date().timeIntervalSince(shownAt) > Double(rings) * 60 { rings += 1; ring() }
        pushTimer()
    }

    var lastPill = "", wasWorking = false
    func pushTimer() {
        let cls = paused != nil ? "paused" : phase == .rest ? "rest" : "work"
        let key = "\(phase)\(cls)\(clock)\(ready)"
        guard key != lastPill else { return }
        lastPill = key
        // The cat may be hidden under windows, so the time is in the menu bar too.
        status.button?.imagePosition = .imageLeading
        setStatusTitle(phase == .idle ? "" : " " + clock)
        // During work the cat reads; when paused it looks up; on a break it rests.
        if (phase == .work) != wasWorking { wasWorking = phase == .work; applyLevel() }
        js("cat.setWork", phase == .work ? "book" : NSNull(), paused != nil)
        js("setTimer", ["show": phase != .idle, "time": clock, "cls": cls] as [String: Any])
        if panelOpen, phase != .idle { js("setText", panelText) }
    }
    // The menu bar item keeps a fixed width while the timer runs, measured once from "00:00".
    lazy var statusWidth: CGFloat = {
        guard let b = status.button else { return NSStatusItem.variableLength }
        let old = b.title; b.title = " 00:00"
        defer { b.title = old }
        return ceil(b.fittingSize.width)
    }()
    func setStatusTitle(_ t: String) {
        status.length = t.isEmpty ? NSStatusItem.variableLength : statusWidth
        status.button?.title = t
    }
    var panelText: String { "\(clock) left." + (phase == .rest ? idea.map { "\n" + $0 } ?? "" : "") }

    /// The bubble shown when the cat is clicked.
    /// A real cat's purr (web/purr.m4a: Big Sound Bank #0436, CC0), played when you click the cat.
    lazy var purr = Bundle.main.url(forResource: "purr", withExtension: "m4a", subdirectory: "web").flatMap { NSSound(contentsOf: $0, byReference: true) }
    func togglePanel() {
        if panelOpen { closePanel() } else {
            openPanel()
            if panelOpen && store.bool(forKey: "sound") { purr?.stop(); purr?.play() }
        }
    }
    func clickedOutside() {
        guard panelOpen, current == nil else { return }
        closePanel()
    }
    func openPanel() {
        guard current == nil else { return }
        panelOpen = true
        if phase == .idle {
            show(Alert(title: "Ready to focus?", text: "\(workMin) min work, \(restMin) min break.",
                       buttons: [.init(label: "Start", cmd: "work")]), alert: false)
        } else {
            show(Alert(title: paused != nil ? "Paused" : phase == .work ? "Focusing" : "On a break", text: panelText,
                       buttons: [.init(label: paused == nil ? "Pause" : "Resume", cmd: "pause", icon: paused == nil ? "pause" : "play"), .init(label: "Stop", cmd: "stop", icon: "stop")]), alert: false)
        }
    }

    func run(_ cmd: String) {
        switch cmd {
        case "panel": togglePanel(); return
        case "work": start(.work, minutes: workMin)
        case "rest": start(.rest, minutes: restMin)
        case "extend": done = max(0, done - 1); start(.work, minutes: 5)
        case "pause":
            if let p = paused { end = Date().addingTimeInterval(p); paused = nil } else { paused = remain }
        case "stop": phase = .idle; paused = nil; done = 0
        default: break   // dismiss
        }
        saveTimer()
        pushTimer()
        if current != nil { nextAlert() } else { closePanel() }
    }

    // MARK: menu (right-click the cat, or the menu bar icon)

    func menuNeedsUpdate(_ menu: NSMenu) {
        menu.removeAllItems()
        func icon(_ name: String) -> NSImage? { name.isEmpty ? nil : NSImage(systemSymbolName: name, accessibilityDescription: nil) }
        func add(_ title: String, _ to: NSMenu, _ symbol: String = "", on: Bool = false, _ action: @escaping () -> Void) {
            let i = NSMenuItem(title: title, action: #selector(pickItem(_:)), keyEquivalent: "")
            i.target = self; i.representedObject = action; i.state = on ? .on : .off; i.image = icon(symbol)
            to.addItem(i)
        }
        @discardableResult
        func toggle(_ title: String, _ symbol: String, on: Bool, in parent: NSMenu? = nil, _ flip: @escaping () -> Bool) -> NSMenuItem {
            let i = NSMenuItem(title: title, action: nil, keyEquivalent: "")
            let row = ToggleRow(title, symbol, on: on, flip: flip)
            i.view = row; i.target = row; i.action = #selector(ToggleRow.press); (parent ?? menu).addItem(i)  // an action keeps the row enabled, so it highlights
            return i
        }
        func sub(_ title: String, _ symbol: String) -> NSMenu {
            let i = NSMenuItem(title: title, action: nil, keyEquivalent: ""), m = NSMenu()
            i.submenu = m; i.image = icon(symbol); menu.addItem(i); return m
        }
        if phase == .idle {
            add("Start pomodoro", menu, "play") { self.run("work") }
        } else {
            add(paused == nil ? "Pause (\(clock))" : "Resume (\(clock))", menu, paused == nil ? "pause" : "play") { self.run("pause") }
            add("Stop timer", menu, "stop") { self.run("stop") }
        }
        let len = sub("Length", "alarm")
        for (w, r) in [(45, 15), (25, 5), (50, 10)] {
            add("\(w) min work, \(r) min break", len, on: workMin == w) { self.store.set(w, forKey: "work"); self.store.set(r, forKey: "rest") }
        }
        // Healthy breaks: its own submenu, with the main switch first and the list under it.
        let breaks = sub("Healthy breaks", "heart"), healthy = store.bool(forKey: "healthy")
        var breakRows: [NSMenuItem] = []
        toggle("Healthy breaks", "heart", on: healthy, in: breaks) {
            let v = !self.store.bool(forKey: "healthy"); self.store.set(v, forKey: "healthy")
            breakRows.forEach { $0.isHidden = !v }; return v
        }
        breaks.addItem(.separator())
        breakRows = [breaks.items.last!] + ideas.map { idea in
            toggle(idea.name, idea.symbol, on: !skipped.contains(idea.name), in: breaks) {
                var off = self.skipped
                if off.contains(idea.name) { off.removeAll { $0 == idea.name } } else { off.append(idea.name) }
                self.store.set(off, forKey: "skip"); return !off.contains(idea.name)
            }
        }
        breakRows.forEach { $0.isHidden = !healthy }
        add("Test alert in 10 seconds", menu, "bell") {
            DispatchQueue.main.asyncAfter(deadline: .now() + 10) {
                self.notify(Alert(title: "Meow! Just a test", text: "This is how I'll\nget your attention.", buttons: [.init(label: "Got it", cmd: "dismiss")]))
            }
        }
        menu.addItem(.separator())
        let sz = sub("Cat size", "arrow.up.left.and.arrow.down.right")
        for (name, w) in [("Small", 110.0), ("Medium", 150.0), ("Large", 210.0)] {
            add(name, sz, on: store.double(forKey: "cat") == w) { self.store.set(w, forKey: "cat"); self.place(self.seat) }
        }
        toggle("Sound", "speaker.wave.2", on: store.bool(forKey: "sound")) { let v = !self.store.bool(forKey: "sound"); self.store.set(v, forKey: "sound"); return v }
        let login = SMAppService.mainApp
        toggle("Open at login", "laptopcomputer", on: login.status == .enabled) {
            do { if login.status == .enabled { try login.unregister() } else { try login.register() } }
            catch { NSSound.beep(); NSLog("login item: \(error)") }
            return login.status == .enabled
        }
        menu.addItem(.separator())
        add("Quit", menu, "rectangle.portrait.and.arrow.right") { NSApp.terminate(nil) }
    }
    @objc func pickItem(_ i: NSMenuItem) { (i.representedObject as? () -> Void)?() }
}

let app = NSApplication.shared
let cat = Cat()
app.delegate = cat
app.setActivationPolicy(.accessory)
app.run()
