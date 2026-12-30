// MDViewer: Markdown を読むためだけの macOS アプリ。編集・通信はしない
import AppKit
import WebKit
import UniformTypeIdentifiers

let mdExt: Set<String> = ["md", "markdown", "mdown"]
let imageExt: Set<String> = ["png", "jpg", "jpeg", "gif", "webp", "svg", "heic", "bmp", "tiff"]

/// 本文中のローカル画像だけを渡す
final class ImageHandler: NSObject, WKURLSchemeHandler {
    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url, let c = URLComponents(url: url, resolvingAgainstBaseURL: false),
              let path = c.queryItems?.first(where: { $0.name == "p" })?.value else { return task.didFailWithError(URLError(.badURL)) }
        let file = URL(fileURLWithPath: path)
        guard imageExt.contains(file.pathExtension.lowercased()), let data = try? Data(contentsOf: file) else { return task.didFailWithError(URLError(.fileDoesNotExist)) }
        let mime = UTType(filenameExtension: file.pathExtension)?.preferredMIMEType ?? "application/octet-stream"
        task.didReceive(URLResponse(url: url, mimeType: mime, expectedContentLength: data.count, textEncodingName: nil))
        task.didReceive(data); task.didFinish()
    }
    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}
}

final class DropWebView: WKWebView {
    var onDrop: ((URL) -> Void)?
    override func draggingEntered(_ s: NSDraggingInfo) -> NSDragOperation { .copy }
    override func performDragOperation(_ s: NSDraggingInfo) -> Bool {
        guard let u = s.draggingPasteboard.readObjects(forClasses: [NSURL.self], options: [.urlReadingFileURLsOnly: true])?.first as? URL else { return false }
        onDrop?(u); return true
    }
}

final class Viewer: NSObject, NSWindowDelegate, WKScriptMessageHandler, WKNavigationDelegate {
    let window: NSWindow
    let web: DropWebView
    var root: URL?, file: URL?, stamp: Date?, ready = false, pending: URL?, timer: Timer?
    var onClose: (() -> Void)?

    override init() {
        let conf = WKWebViewConfiguration()
        conf.setURLSchemeHandler(ImageHandler(), forURLScheme: "mdimg")
        web = DropWebView(frame: NSRect(x: 0, y: 0, width: 1180, height: 820), configuration: conf)
        window = NSWindow(contentRect: web.frame, styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
        super.init()
        conf.userContentController.add(self, name: "app")
        web.navigationDelegate = self
        web.registerForDraggedTypes([.fileURL])
        web.onDrop = { [weak self] in self?.open($0) }
        window.contentView = web
        window.isReleasedWhenClosed = false
        window.delegate = self
        window.title = "MDViewer"
        window.minSize = NSSize(width: 520, height: 360)
        window.center()
        let page = Bundle.main.url(forResource: "viewer", withExtension: "html")!
        web.loadFileURL(page, allowingReadAccessTo: page.deletingLastPathComponent())
        timer = Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { [weak self] _ in self?.reloadIfChanged() }
    }

    func open(_ url: URL) {
        guard ready else { pending = url; return }
        var dir: ObjCBool = false
        guard FileManager.default.fileExists(atPath: url.path, isDirectory: &dir) else { return send("fail", ["message": "ファイルが見つかりません: \(url.path)"]) }
        if dir.boolValue {
            root = url.standardizedFileURL
            let list = files()
            guard let first = list.first(where: { ["readme.md", "index.md"].contains($0.lastPathComponent.lowercased()) || $0.lastPathComponent.hasPrefix("00") }) ?? list.first
            else { return send("fail", ["message": "このフォルダに Markdown がありません"]) }
            show(first)
        } else {
            let u = url.standardizedFileURL
            guard mdExt.contains(u.pathExtension.lowercased()) || u.pathExtension.lowercased() == "txt" else { return send("fail", ["message": "Markdown ではないファイルです: \(u.lastPathComponent)"]) }
            if root == nil || !u.path.hasPrefix(root!.path + "/") { root = u.deletingLastPathComponent() }
            show(u)
        }
    }

    /// root から 3 階層、最大 2000 件
    func files() -> [URL] {
        guard let root, let e = FileManager.default.enumerator(at: root, includingPropertiesForKeys: nil, options: [.skipsHiddenFiles, .skipsPackageDescendants]) else { return [] }
        var out: [URL] = []
        for case let u as URL in e {
            if e.level > 3 || u.lastPathComponent == "node_modules" { e.skipDescendants(); continue }
            if mdExt.contains(u.pathExtension.lowercased()) { out.append(u.standardizedFileURL); if out.count >= 2000 { break } }
        }
        return out.sorted { $0.path.localizedStandardCompare($1.path) == .orderedAscending }
    }

    /// 一覧に添える題名(先頭 2KB にある最初の見出し)
    var titles: [String: (Date?, String)] = [:]
    func title(_ u: URL) -> String {
        let m = modified(u); if let t = titles[u.path], t.0 == m { return t.1 }
        var t = ""
        if let h = try? FileHandle(forReadingFrom: u) {
            let s = String(decoding: (try? h.read(upToCount: 2048)) ?? Data(), as: UTF8.self); try? h.close()
            t = s.split(separator: "\n").first { $0.hasPrefix("# ") }.map { String($0.dropFirst(2)).trimmingCharacters(in: .whitespaces) } ?? ""
        }
        titles[u.path] = (m, t); return t
    }

    func modified(_ u: URL) -> Date? { (try? FileManager.default.attributesOfItem(atPath: u.path))?[.modificationDate] as? Date }

    func show(_ u: URL, keepScroll: Bool = false) {
        guard let data = try? Data(contentsOf: u) else { return send("fail", ["message": "読み込めません。システム設定で「書類」へのアクセスを許可してください: \(u.path)"]) }
        let text = String(data: data, encoding: .utf8) ?? String(data: data, encoding: .shiftJIS) ?? String(decoding: data, as: UTF8.self)
        file = u; stamp = modified(u)
        window.title = u.lastPathComponent; window.representedURL = u
        NSDocumentController.shared.noteNewRecentDocumentURL(u)
        let base = root?.path ?? ""
        send("show", ["path": u.path, "text": text, "root": base, "keep": keepScroll,
                      "files": files().map { ["path": $0.path, "rel": String($0.path.dropFirst(base.count + 1)), "title": title($0)] }])
    }

    func reloadIfChanged() {
        guard let file, let m = modified(file), m != stamp else { return }
        show(file, keepScroll: true)
    }

    func send(_ kind: String, _ body: [String: Any]) {
        web.callAsyncJavaScript("window.receive(kind, body)", arguments: ["kind": kind, "body": body], in: nil, in: .page) { r in
            if case .failure(let e) = r { NSLog("MDViewer js: \(e)") }
        }
    }

    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        guard let d = m.body as? [String: String], let v = d["value"] else { return }
        switch d["kind"] {
        case "open": open(URL(fileURLWithPath: v))
        case "web": if let u = URL(string: v), ["http", "https", "mailto"].contains(u.scheme ?? "") { NSWorkspace.shared.open(u) }
        case "reveal": NSWorkspace.shared.activateFileViewerSelecting([URL(fileURLWithPath: v)])   // 実行はせず Finder で示すだけ
        default: break
        }
    }

    func webView(_ w: WKWebView, didFinish n: WKNavigation!) { ready = true; if let p = pending { pending = nil; open(p) } }
    func webView(_ w: WKWebView, decidePolicyFor a: WKNavigationAction) async -> WKNavigationActionPolicy {
        a.navigationType == .other && a.request.url?.isFileURL == true ? .allow : .cancel
    }
    func windowWillClose(_ n: Notification) {
        timer?.invalidate(); web.configuration.userContentController.removeAllScriptMessageHandlers(); onClose?()
    }
}

final class App: NSObject, NSApplicationDelegate {
    var viewers: [Viewer] = []
    var current: Viewer? { viewers.first { $0.window.isKeyWindow } ?? viewers.last }

    func make() -> Viewer {
        let v = Viewer(); viewers.append(v)
        v.onClose = { [weak self, weak v] in self?.viewers.removeAll { $0 === v } }
        v.window.makeKeyAndOrderFront(nil); return v
    }
    func applicationDidFinishLaunching(_ n: Notification) {
        menu()
        let args = CommandLine.arguments.dropFirst().filter { !$0.hasPrefix("-") }
        for a in args where viewers.isEmpty { make().open(URL(fileURLWithPath: a)) }
        if viewers.isEmpty { _ = make() }
        if let out = ProcessInfo.processInfo.environment["MDVIEWER_SNAPSHOT"] { snapshot(out) }
        NSApp.activate(ignoringOtherApps: true)
    }
    /// 開発用: 表示を画像に保存して終了する。MDVIEWER_JS があれば撮る前に実行し、結果を出力する
    func snapshot(_ out: String) {
        DispatchQueue.main.asyncAfter(deadline: .now() + 2) { [self] in
            guard let w = viewers.first?.web else { exit(2) }
            w.evaluateJavaScript(ProcessInfo.processInfo.environment["MDVIEWER_JS"] ?? "document.title") { r, e in
                print("js:", r ?? "nil", e.map { "\($0)" } ?? "")
                DispatchQueue.main.asyncAfter(deadline: .now() + 2) {
                    print("title:", w.title ?? "")
                    w.takeSnapshot(with: nil) { i, e in
                        if let d = i?.tiffRepresentation, let png = NSBitmapImageRep(data: d)?.representation(using: .png, properties: [:]) { try? png.write(to: URL(fileURLWithPath: out)) } else { print("snapshot:", e ?? "nil") }
                        exit(0)
                    }
                }
            }
        }
    }
    func application(_ a: NSApplication, open urls: [URL]) {
        for u in urls { (viewers.first { $0.file == nil && $0.pending == nil } ?? make()).open(u) }
        NSApp.activate(ignoringOtherApps: true)
    }
    func applicationShouldHandleReopen(_ a: NSApplication, hasVisibleWindows f: Bool) -> Bool { if !f { _ = make() }; return true }

    @objc func newWindow() { _ = make() }
    @objc func openPanel() {
        let p = NSOpenPanel(); p.canChooseDirectories = true; p.canChooseFiles = true
        p.message = "Markdown のファイルかフォルダを選んでください"
        if p.runModal() == .OK, let u = p.url { (current ?? make()).open(u) }
    }
    @objc func js(_ s: NSMenuItem) { current?.web.evaluateJavaScript(s.representedObject as! String) }
    @objc func zoom(_ s: NSMenuItem) { guard let w = current?.web else { return }; w.pageZoom = s.tag == 0 ? 1 : min(3, max(0.5, w.pageZoom + CGFloat(s.tag) * 0.1)) }
    @objc func reveal() { if let f = current?.file { NSWorkspace.shared.activateFileViewerSelecting([f]) } }

    func menu() {
        let bar = NSMenu()
        func sub(_ t: String, _ items: [NSMenuItem]) { let i = NSMenuItem(), m = NSMenu(title: t); items.forEach(m.addItem); i.submenu = m; bar.addItem(i) }
        func it(_ t: String, _ s: Selector?, _ k: String, _ o: Any? = nil, tag: Int = 0) -> NSMenuItem { let i = NSMenuItem(title: t, action: s, keyEquivalent: k); i.representedObject = o; i.tag = tag; return i }
        sub("MDViewer", [it("MDViewer を隠す", #selector(NSApplication.hide(_:)), "h"), .separator(), it("MDViewer を終了", #selector(NSApplication.terminate(_:)), "q")])
        sub("ファイル", [it("新しいウインドウ", #selector(newWindow), "n"), it("開く…", #selector(openPanel), "o"), it("Finder で表示", #selector(reveal), "R"), .separator(), it("閉じる", #selector(NSWindow.performClose(_:)), "w")])
        sub("編集", [it("コピー", #selector(NSText.copy(_:)), "c"), it("ペースト", #selector(NSText.paste(_:)), "v"), it("すべてを選択", #selector(NSText.selectAll(_:)), "a"), .separator(), it("ページ内を検索", #selector(js(_:)), "f", "focusFind()")])
        sub("表示", [it("戻る", #selector(js(_:)), "[", "goBack()"), it("サイドバー", #selector(js(_:)), "b", "toggleSide()"), .separator(), it("拡大", #selector(zoom(_:)), "+", tag: 1), it("縮小", #selector(zoom(_:)), "-", tag: -1), it("実際のサイズ", #selector(zoom(_:)), "0")])
        NSApp.mainMenu = bar
    }
}

let app = NSApplication.shared
let delegate = App()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
