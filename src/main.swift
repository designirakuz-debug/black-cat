import AppKit
import ServiceManagement
import WebKit

/// Одно оповещение. Помодоро, почта и календарь показываются одинаково, через `Cat.notify`.
struct Alert {
    struct Button { let label: String; let cmd: String }
    let title: String, text: String, buttons: [Button]
}

final class CatPanel: NSPanel {
    override var canBecomeKey: Bool { false }
    override func constrainFrameRect(_ r: NSRect, to s: NSScreen?) -> NSRect { r }   // кот может сидеть у самого края
}
final class CatWebView: WKWebView {
    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
}

final class Cat: NSObject, NSApplicationDelegate, WKScriptMessageHandler, NSMenuDelegate {
    enum Phase: String { case idle, work, rest }

    let size = NSSize(width: 640, height: 480)
    let store = UserDefaults.standard
    var panel: CatPanel!, web: CatWebView!, status: NSStatusItem!
    var ready = false

    // MARK: запуск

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

        let page = Bundle.main.resourceURL!.appendingPathComponent("web/index.html")
        web.loadFileURL(page, allowingReadAccessTo: page.deletingLastPathComponent())

        status = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        status.button?.font = .monospacedDigitSystemFont(ofSize: NSFont.systemFontSize(for: .regular), weight: .regular)
        status.button?.image = NSImage(systemSymbolName: "cat.fill", accessibilityDescription: "Black cat")
            ?? NSImage(systemSymbolName: "pawprint.fill", accessibilityDescription: "Black cat")   // на старых macOS значка кота нет
        let menu = NSMenu(); menu.delegate = self
        status.menu = menu

        NotificationCenter.default.addObserver(forName: NSApplication.didChangeScreenParametersNotification, object: nil, queue: .main) { [weak self] _ in
            self?.restorePosition()
        }
        // Клик мимо окошка закрывает его. Оповещение так не закрыть: в нём нужно выбрать действие.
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

    // MARK: окно

    /// Обычно кот живёт на рабочем столе, под окнами. Пока идёт работа, он поверх окон. Во время оповещения он поверх всего, даже полноэкранного видео.
    func applyLevel() {
        panel.level = current != nil ? .screenSaver : phase == .work ? .statusBar : NSWindow.Level(rawValue: Int(CGWindowLevelForKey(.desktopIconWindow)) + 1)
        panel.collectionBehavior = [.canJoinAllSpaces, .stationary, .ignoresCycle, .fullScreenAuxiliary]   // не менять на ходу: иначе окно не всегда появляется над полноэкранным видео
        panel.orderFrontRegardless()
    }

    func restorePosition() {
        if store.object(forKey: "x") != nil {
            place(NSPoint(x: store.double(forKey: "x"), y: store.double(forKey: "y")))
        } else if let v = NSScreen.main?.visibleFrame {
            place(NSPoint(x: v.maxX - 160, y: v.minY))
        }
    }

    /// Точка, где кот сидит: середина нижнего края окна.
    var seat: NSPoint { NSPoint(x: panel.frame.midX, y: panel.frame.minY) }

    func place(_ p: NSPoint) {
        let screens = NSScreen.screens
        guard let screen = screens.first(where: { $0.frame.insetBy(dx: -1, dy: -1).contains(p) }) ?? NSScreen.main ?? screens.first else { return }
        let v = screen.visibleFrame, w = store.double(forKey: "cat"), half = w / 2
        let x = min(max(p.x, v.minX + half), v.maxX - half)
        let y = min(max(p.y, v.minY), max(v.minY, v.maxY - w * 0.74 - 210))   // сверху остаётся место для сообщения
        panel.setFrame(NSRect(x: x - size.width / 2, y: y, width: size.width, height: size.height), display: true)
        js("setLayout", w, x - v.minX, v.maxX - x)
    }

    // MARK: мышь

    var lastMouse = NSPoint.zero, idleTicks = 0
    var drag: (start: NSPoint, seat: NSPoint, moved: Bool)?

    func trackMouse() {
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
        // Мышь стоит: проверяем реже, вдруг под ней появилось сообщение.
        guard moved || idleTicks % 6 == 0, panel.frame.insetBy(dx: -60, dy: -60).contains(m) || !panel.ignoresMouseEvents else { return }
        js("mouse", m.x - panel.frame.minX, panel.frame.maxY - m.y, moved)
    }

    func userContentController(_ c: WKUserContentController, didReceive msg: WKScriptMessage) {
        guard let b = msg.body as? [String: Any] else { return }
        if b["ready"] != nil { ready = true; place(seat); pushTimer() }
        if let hot = b["hot"] as? Bool { panel.ignoresMouseEvents = !hot }
        if b["down"] != nil { drag = (NSEvent.mouseLocation, seat, false) }
        if b["menu"] != nil {
            let menu = NSMenu(); menuNeedsUpdate(menu)
            DispatchQueue.main.async { menu.popUp(positioning: nil, at: NSEvent.mouseLocation, in: nil) }
        }
        if let cmd = b["cmd"] as? String { run(cmd) }
    }

    // MARK: оповещения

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
        current = a; panelOpen = false; shownAt = Date(); rings = 1
        // Кот приходит на тот экран, где сейчас курсор.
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
        js("showBubble", ["title": a.title, "text": a.text, "alert": alert, "buttons": a.buttons.map { ["label": $0.label, "cmd": $0.cmd] }] as [String: Any])
    }
    func ring() { if store.bool(forKey: "sound") { NSSound(named: "Glass")?.play() } }

    // MARK: помодоро

    var phase = Phase.idle, end = Date(), paused: TimeInterval?, done = 0, total: TimeInterval = 0
    var minute: Double { store.double(forKey: "secondsPerMinute") }   // для проверки можно ускорить время
    var workMin: Int { store.integer(forKey: "work") }
    /// Каждый четвёртый перерыв не короче 15 минут.
    var restMin: Int { let r = store.integer(forKey: "rest"); return done > 0 && done % 4 == 0 ? max(r, 15) : r }
    var remain: TimeInterval { max(0, paused ?? end.timeIntervalSinceNow) }
    var clock: String { let s = Int(remain.rounded(.up)); return String(format: "%02d:%02d", s / 60, s % 60) }

    func start(_ p: Phase, minutes: Int) {
        phase = p; paused = nil; total = Double(minutes) * minute; end = Date().addingTimeInterval(total)
        saveTimer()
        pushTimer()
    }

    /// Таймер переживает перезапуск кота.
    func saveTimer() {
        store.set(["phase": phase.rawValue, "end": end, "paused": paused ?? -1, "done": done, "total": total] as [String: Any], forKey: "timer")
    }
    func restoreTimer() {
        guard let d = store.dictionary(forKey: "timer"), let p = Phase(rawValue: d["phase"] as? String ?? ""), let e = d["end"] as? Date,
              e.timeIntervalSinceNow > -3600 else { return }   // старше часа уже неважно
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
                notify(Alert(title: "Great work!", text: "\(Int((total / minute).rounded())) minutes done. Time to stretch.",
                             buttons: [.init(label: "\(restMin) min break", cmd: "rest"), .init(label: "5 more min", cmd: "extend")]))
            } else {
                notify(Alert(title: "Break's over", text: "Purr. Another round?",
                             buttons: [.init(label: "Focus \(workMin) min", cmd: "work"), .init(label: "Finish", cmd: "stop")]))
            }
        }
        // Оповещение не заметили: ещё два звонка с интервалом в минуту.
        if current != nil, rings < 3, Date().timeIntervalSince(shownAt) > Double(rings) * 60 { rings += 1; ring() }
        pushTimer()
    }

    var lastPill = "", wasWorking = false
    func pushTimer() {
        let cls = paused != nil ? "paused" : phase == .rest ? "rest" : "work"
        let key = "\(phase)\(cls)\(clock)\(ready)"
        guard key != lastPill else { return }
        lastPill = key
        // Кота может не быть видно под окнами, поэтому время есть и вверху экрана.
        status.button?.imagePosition = .imageLeading
        setStatusTitle(phase == .idle ? "" : " " + clock)
        // Пока идёт работа, кот читает книгу; на паузе поднимает глаза; на перерыве отдыхает.
        if (phase == .work) != wasWorking { wasWorking = phase == .work; applyLevel() }
        js("cat.setWork", phase == .work ? "book" : NSNull(), paused != nil)
        js("setTimer", ["show": phase != .idle, "time": clock, "cls": cls] as [String: Any])
        if panelOpen, phase != .idle { js("setText", panelText) }
    }
    // Ширина значка в строке меню постоянная, пока идёт таймер: измеряется один раз по образцу «00:00».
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
    var panelText: String { "\(clock) left." }

    /// Окошко по клику на кота.
    func togglePanel() {
        if panelOpen { panelOpen = false; js("hideBubble") } else { openPanel() }
    }
    func clickedOutside() {
        guard panelOpen, current == nil else { return }
        panelOpen = false; js("hideBubble")
    }
    func openPanel() {
        guard current == nil else { return }
        panelOpen = true
        if phase == .idle {
            show(Alert(title: "Ready to focus?", text: "\(workMin) min work, \(restMin) min break.",
                       buttons: [.init(label: "Start", cmd: "work")]), alert: false)
        } else {
            show(Alert(title: paused != nil ? "Paused" : phase == .work ? "Focusing" : "On a break", text: panelText,
                       buttons: [.init(label: paused == nil ? "Pause" : "Resume", cmd: "pause"), .init(label: "Stop", cmd: "stop")]), alert: false)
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
        if current != nil { nextAlert() } else { panelOpen = false; js("hideBubble") }
    }

    // MARK: меню (правый клик по коту или значок вверху экрана)

    func menuNeedsUpdate(_ menu: NSMenu) {
        menu.removeAllItems()
        func add(_ title: String, _ to: NSMenu, on: Bool = false, _ action: @escaping () -> Void) {
            let i = NSMenuItem(title: title, action: #selector(pickItem(_:)), keyEquivalent: "")
            i.target = self; i.representedObject = action; i.state = on ? .on : .off
            to.addItem(i)
        }
        func sub(_ title: String) -> NSMenu {
            let i = NSMenuItem(title: title, action: nil, keyEquivalent: ""), m = NSMenu()
            i.submenu = m; menu.addItem(i); return m
        }
        if phase == .idle {
            add("Start pomodoro", menu) { self.run("work") }
        } else {
            add(paused == nil ? "Pause (\(clock))" : "Resume (\(clock))", menu) { self.run("pause") }
            add("Stop timer", menu) { self.run("stop") }
        }
        let len = sub("Length")
        for (w, r) in [(45, 15), (25, 5), (50, 10)] {
            add("\(w) min work, \(r) min break", len, on: workMin == w) { self.store.set(w, forKey: "work"); self.store.set(r, forKey: "rest") }
        }
        add("Test alert in 10 seconds", menu) {
            DispatchQueue.main.asyncAfter(deadline: .now() + 10) {
                self.notify(Alert(title: "Meow! Just a test", text: "This is how I'll get your attention.", buttons: [.init(label: "Got it", cmd: "dismiss")]))
            }
        }
        menu.addItem(.separator())
        let sz = sub("Cat size")
        for (name, w) in [("Small", 110.0), ("Medium", 150.0), ("Large", 210.0)] {
            add(name, sz, on: store.double(forKey: "cat") == w) { self.store.set(w, forKey: "cat"); self.place(self.seat) }
        }
        add("Sound", menu, on: store.bool(forKey: "sound")) { self.store.set(!self.store.bool(forKey: "sound"), forKey: "sound") }
        let login = SMAppService.mainApp
        add("Open at login", menu, on: login.status == .enabled) {
            do { if login.status == .enabled { try login.unregister() } else { try login.register() } }
            catch { NSSound.beep(); NSLog("login item: \(error)") }
        }
        menu.addItem(.separator())
        add("Quit", menu) { NSApp.terminate(nil) }
    }
    @objc func pickItem(_ i: NSMenuItem) { (i.representedObject as? () -> Void)?() }
}

let app = NSApplication.shared
let cat = Cat()
app.delegate = cat
app.setActivationPolicy(.accessory)
app.run()
