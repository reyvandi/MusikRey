import Foundation
import WebKit

/// Gets a playable stream URL for a video, the job yt-dlp does on a computer.
///
/// Two things make this native rather than JavaScript. First, YouTube bot-checks requests that arrive through the
/// web view's HTTP stack, while the same request from URLSession gets a plain answer. Second, the `ios` client stops
/// serving a stream after the first couple of megabytes (it wants a proof-of-origin token); `VISIONOS` still hands
/// out URLs the phone can read from beginning to end, and it only answers a session that already has a visitor id.
final class MusikeYouTube: NSObject, WKScriptMessageHandler {
    private weak var webView: WKWebView?

    private static let playerURL = URL(string: "https://www.youtube.com/youtubei/v1/player?prettyPrint=false&alt=json")!
    private static let visitorURL = URL(string: "https://www.youtube.com/youtubei/v1/visitor_id?prettyPrint=false")!
    private static let userAgent =
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 15_7_3) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15"
    /// Clients to try, in order: VISIONOS hands out URLs that need no proof-of-origin token, the others are the
    /// fallbacks YouTube leaves open on some networks.
    private static let clients: [(name: String, version: String, id: String)] = [
        ("VISIONOS", "1.02", "101"),
        ("ANDROID_VR", "1.60.19", "28"),
        ("IOS", "20.10.4", "5"),
    ]
    private static let visitorKey = "musike:visitorData"
    private static let visitorAgeKey = "musike:visitorDataAt"
    private static let visitorTTL: TimeInterval = 24 * 3600

    func attach(_ webView: WKWebView?) {
        self.webView = webView
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.name == "musikeResolve",
              let body = message.body as? [String: Any],
              let request = body["req"] as? Int,
              let id = body["id"] as? String
        else { return }
        resolve(
            videoId: id,
            lang: body["lang"] as? String ?? "en",
            region: body["region"] as? String ?? "US"
        ) { payload in
            DispatchQueue.main.async { [weak self] in
                guard let json = try? JSONSerialization.data(withJSONObject: payload),
                      let text = String(data: json, encoding: .utf8)
                else { return }
                self?.webView?.evaluateJavaScript("window.__musikeResolve && window.__musikeResolve(\(request), \(text))")
            }
        }
    }

    // MARK: - The two requests

    /// The player, with a visitor id YouTube accepts. MusicRey: a downloaded track plays from its file, no network.
    func resolve(videoId: String, lang: String, region: String, skipLocal: Bool = false, done: @escaping ([String: Any]) -> Void) {
        if !skipLocal, let local = MusicReyStore.local(videoId) {
            let duration = Self.int(local.info["duration"])
            MusikeAudio.remember(url: local.url.absoluteString, duration: Double(duration))
            done([
                "url": local.url.absoluteString,
                "mime": local.info["mime"] as? String ?? "audio/mp4",
                "title": local.info["title"] as? String ?? "",
                "duration": duration,
                "client": "local",
                "tried": "downloaded file",
            ])
            return
        }
        visitor(lang: lang, region: region) { [weak self] visitorData in
            guard let self else { return }
            self.tryClient(videoId: videoId, visitorData: visitorData, lang: lang, region: region, at: 0, tried: [], done: done)
        }
    }

    /// `tried` collects "CLIENT=STATUS" for MusicRey's debug info (Settings → Layout → Debug info).
    private func tryClient(
        videoId: String, visitorData: String, lang: String, region: String, at index: Int, tried: [String],
        done: @escaping ([String: Any]) -> Void
    ) {
        guard index < Self.clients.count else {
            NSLog("MusicRey: every YouTube client was refused for %@ (%@)", videoId, tried.joined(separator: ", "))
            done(["error": "YouTube asked for an anti-bot check.", "code": "bot_check", "tried": tried.joined(separator: ", ")])
            return
        }
        let client = Self.clients[index]
        let body = playerBody(videoId: videoId, visitorData: visitorData, lang: lang, region: region, client: client)
        post(Self.playerURL, body, client: client) { [weak self] result in
            guard let self else { return }
            let playability = result?["playabilityStatus"] as? [String: Any]
            let status = playability?["status"] as? String ?? "no answer"
            let reason = (playability?["reason"] as? String).map { " (\($0.prefix(60)))" } ?? ""
            let note = tried + ["\(client.name)=\(status)\(status == "OK" ? "" : reason)"]
            NSLog("MusicRey: %@ -> %@", videoId, note.joined(separator: ", "))
            guard status == "OK" else {
                self.tryClient(videoId: videoId, visitorData: visitorData, lang: lang, region: region, at: index + 1, tried: note, done: done)
                return
            }
            let details = result?["videoDetails"] as? [String: Any] ?? [:]
            let formats = ((result?["streamingData"] as? [String: Any])?["adaptiveFormats"] as? [[String: Any]] ?? [])
                .filter { ($0["mimeType"] as? String)?.hasPrefix("audio/mp4") == true && $0["url"] != nil }
                .sorted { Self.int($0["bitrate"]) > Self.int($1["bitrate"]) }
            guard let best = formats.first, let url = best["url"] as? String else {
                done([
                    "error": "No audio format available for this video.", "code": "no_audio",
                    "client": client.name, "tried": note.joined(separator: ", "),
                ])
                return
            }
            // MusicRey: YouTube sometimes hands out a URL and then refuses to serve it (a client it has started to
            // block, or one that wants a proof-of-origin token past the first megabytes). Ask for a few bytes from
            // the middle of the file first; a refusal moves on to the next client instead of a dead player.
            let length = Self.int(best["contentLength"])
            Self.probe(url, from: length > 0 ? min(length / 2, 4_000_000) : 0) { [weak self] ok, probeNote in
                guard let self else { return }
                let checked = note.dropLast() + ["\(client.name)=OK, stream \(probeNote)"]
                guard ok else {
                    self.tryClient(
                        videoId: videoId, visitorData: visitorData, lang: lang, region: region,
                        at: index + 1, tried: Array(checked), done: done
                    )
                    return
                }
                MusikeAudio.remember(url: url, duration: Double(Self.int(details["lengthSeconds"])))
                done([
                    "url": url,
                    "mime": best["mimeType"] as? String ?? "audio/mp4",
                    "title": details["title"] as? String ?? "",
                    "duration": Self.int(details["lengthSeconds"]),
                    "client": client.name,
                    "tried": checked.joined(separator: ", "),
                ])
            }
        }
    }

    /// MusicRey: whether YouTube serves this stream: 2 KB from `offset`, with a 6-second limit. A network error that
    /// isn't YouTube's answer (timeout, no route) counts as served, so a slow connection doesn't lose every client.
    private static func probe(_ url: String, from offset: Int, done: @escaping (Bool, String) -> Void) {
        guard let target = URL(string: url) else {
            done(false, "bad url")
            return
        }
        var request = URLRequest(url: target, timeoutInterval: 6)
        request.setValue("bytes=\(offset)-\(offset + 2047)", forHTTPHeaderField: "Range")
        URLSession(configuration: .ephemeral).dataTask(with: request) { _, response, error in
            if let code = (response as? HTTPURLResponse)?.statusCode {
                done((200..<300).contains(code), "\(code)")
            } else {
                done(true, "unchecked (\((error as NSError?)?.code ?? 0))")
            }
        }.resume()
    }

    private func playerBody(
        videoId: String, visitorData: String, lang: String, region: String,
        client chosen: (name: String, version: String, id: String)
    ) -> [String: Any] {
        var client = client(lang: lang, region: region, chosen: chosen)
        client["visitorData"] = visitorData
        client["originalUrl"] = "https://www.youtube.com/watch?v=\(videoId)"
        return [
            "videoId": videoId,
            "racyCheckOk": true,
            "contentCheckOk": true,
            "context": ["client": client],
            "playbackContext": ["contentPlaybackContext": ["html5Preference": "HTML5_PREF_WANTS"]],
        ]
    }

    private func client(lang: String, region: String, chosen: (name: String, version: String, id: String)? = nil) -> [String: Any] {
        let picked = chosen ?? Self.clients[0]
        return [
            "clientName": picked.name,
            "clientVersion": picked.version,
            "hl": lang,
            "gl": region,
            "userAgent": "\(Self.userAgent),gzip(gfe)",
            "platform": "DESKTOP",
        ]
    }

    /// The visitor id YouTube handed this install, kept for a day; a request without one is bot-checked.
    private func visitor(lang: String, region: String, done: @escaping (String) -> Void) {
        let defaults = UserDefaults.standard
        let age = Date().timeIntervalSince1970 - defaults.double(forKey: Self.visitorAgeKey)
        if let cached = defaults.string(forKey: Self.visitorKey), !cached.isEmpty, age < Self.visitorTTL {
            done(cached)
            return
        }
        post(Self.visitorURL, ["context": ["client": client(lang: lang, region: region)]], client: Self.clients[0]) { [weak self] json in
            let fresh = ((json?["responseContext"] as? [String: Any])?["visitorData"] as? String) ?? ""
            if !fresh.isEmpty {
                defaults.set(fresh, forKey: Self.visitorKey)
                defaults.set(Date().timeIntervalSince1970, forKey: Self.visitorAgeKey)
            }
            done(fresh.isEmpty ? (defaults.string(forKey: Self.visitorKey) ?? "") : fresh)
            _ = self
        }
    }

    private func post(_ url: URL, _ body: [String: Any], client: (name: String, version: String, id: String), done: @escaping ([String: Any]?) -> Void) {
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.httpBody = try? JSONSerialization.data(withJSONObject: body)
        request.setValue("application/json", forHTTPHeaderField: "content-type")
        request.setValue(client.id, forHTTPHeaderField: "X-YouTube-Client-Name")
        request.setValue(client.version, forHTTPHeaderField: "X-YouTube-Client-Version")
        request.setValue("2", forHTTPHeaderField: "X-Goog-Api-Format-Version")
        request.setValue("https://www.youtube.com", forHTTPHeaderField: "Origin")
        request.setValue(Self.userAgent, forHTTPHeaderField: "User-Agent")
        URLSession(configuration: .ephemeral).downloadTask(with: request) { fileURL, _, error in
            guard error == nil, let fileURL, let data = try? Data(contentsOf: fileURL) else {
                done(nil)
                return
            }
            done(try? JSONSerialization.jsonObject(with: data) as? [String: Any])
        }.resume()
    }

    private static func int(_ value: Any?) -> Int {
        if let n = value as? Int { return n }
        if let s = value as? String { return Int(s) ?? 0 }
        if let n = value as? NSNumber { return n.intValue }
        return 0
    }
}

// MARK: - MusicRey: downloads for offline listening

/// Where downloaded tracks live: Application Support (iOS keeps it, unlike Caches), excluded from iCloud backup.
/// Each track is "<id>.m4a" plus "<id>.json" with its title, length and format.
enum MusicReyStore {
    private static let idPattern = try! NSRegularExpression(pattern: "^[A-Za-z0-9_-]{11}$")

    static func valid(_ id: String) -> Bool {
        idPattern.firstMatch(in: id, range: NSRange(id.startIndex..., in: id)) != nil
    }

    static var dir: URL {
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        var url = base.appendingPathComponent("MusicRey/downloads", isDirectory: true)
        if !FileManager.default.fileExists(atPath: url.path) {
            try? FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
            var values = URLResourceValues()
            values.isExcludedFromBackup = true
            try? url.setResourceValues(values)
        }
        return url
    }

    static func audio(_ id: String) -> URL { dir.appendingPathComponent("\(id).m4a") }
    static func meta(_ id: String) -> URL { dir.appendingPathComponent("\(id).json") }

    /// The downloaded file and what was saved about it, when this track was downloaded.
    static func local(_ id: String) -> (url: URL, info: [String: Any])? {
        guard valid(id) else { return nil }
        let file = audio(id)
        guard FileManager.default.fileExists(atPath: file.path) else { return nil }
        var info: [String: Any] = [:]
        if let data = try? Data(contentsOf: meta(id)),
           let json = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] {
            info = json
        }
        return (file, info)
    }

    static func size(_ url: URL) -> Int {
        let attributes = try? FileManager.default.attributesOfItem(atPath: url.path)
        return (attributes?[.size] as? NSNumber)?.intValue ?? 0
    }

    /// Every downloaded track: id and size in bytes.
    static func list() -> [[String: Any]] {
        let files = (try? FileManager.default.contentsOfDirectory(at: dir, includingPropertiesForKeys: nil)) ?? []
        return files
            .filter { $0.pathExtension == "m4a" }
            .map { ["id": $0.deletingPathExtension().lastPathComponent, "bytes": size($0)] }
    }

    static func remove(_ id: String) {
        guard valid(id) else { return }
        try? FileManager.default.removeItem(at: audio(id))
        try? FileManager.default.removeItem(at: meta(id))
    }

    static func removeAll() {
        for item in list() {
            if let id = item["id"] as? String { remove(id) }
        }
    }
}

/// The `musicreyDownload` bridge: { req, op: "download" | "delete" | "deleteAll" | "list", id?, lang?, region? }.
/// Answers through window.__musicreyDownload(req, result); progress through window.__musicreyDownloadProgress(id, 0…1).
final class MusicReyDownloads: NSObject, WKScriptMessageHandler, URLSessionDownloadDelegate {
    private weak var webView: WKWebView?
    private weak var youtube: MusikeYouTube?
    /// Download task id → (request number, track id, what to save next to the file).
    private var jobs: [Int: (req: Int, id: String, meta: [String: Any])] = [:]
    private var lastProgress: [Int: Double] = [:]
    private lazy var session = URLSession(configuration: .default, delegate: self, delegateQueue: OperationQueue.main)

    func attach(_ webView: WKWebView?, youtube: MusikeYouTube) {
        self.webView = webView
        self.youtube = youtube
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.name == "musicreyDownload",
              let body = message.body as? [String: Any],
              let req = body["req"] as? Int,
              let op = body["op"] as? String
        else { return }
        let id = body["id"] as? String ?? ""
        switch op {
        case "list":
            reply(req, ["items": MusicReyStore.list()])
        case "delete":
            MusicReyStore.remove(id)
            reply(req, ["ok": true])
        case "deleteAll":
            MusicReyStore.removeAll()
            reply(req, ["ok": true])
        case "download":
            download(req: req, id: id, lang: body["lang"] as? String ?? "en", region: body["region"] as? String ?? "US")
        default:
            reply(req, ["error": "Unknown operation \(op)"])
        }
    }

    private func download(req: Int, id: String, lang: String, region: String) {
        guard MusicReyStore.valid(id) else {
            reply(req, ["error": "Invalid track id"])
            return
        }
        if let local = MusicReyStore.local(id) {
            reply(req, ["ok": true, "bytes": MusicReyStore.size(local.url), "already": true])
            return
        }
        guard let youtube else {
            reply(req, ["error": "Resolver unavailable"])
            return
        }
        youtube.resolve(videoId: id, lang: lang, region: region, skipLocal: true) { [weak self] result in
            DispatchQueue.main.async {
                guard let self else { return }
                guard let link = result["url"] as? String, let url = URL(string: link) else {
                    let reason = result["error"] as? String ?? "No stream"
                    NSLog("MusicRey download %@ failed: %@ (%@)", id, reason, result["tried"] as? String ?? "")
                    self.reply(req, ["error": reason, "tried": result["tried"] as? String ?? ""])
                    return
                }
                var request = URLRequest(url: url)
                request.setValue("bytes=0-", forHTTPHeaderField: "Range")
                let task = self.session.downloadTask(with: request)
                self.jobs[task.taskIdentifier] = (req, id, [
                    "title": result["title"] as? String ?? "",
                    "duration": result["duration"] ?? 0,
                    "mime": result["mime"] as? String ?? "audio/mp4",
                    "client": result["client"] as? String ?? "",
                ])
                NSLog("MusicRey download %@ started (%@)", id, result["client"] as? String ?? "")
                task.resume()
            }
        }
    }

    func urlSession(_ session: URLSession, downloadTask: URLSessionDownloadTask, didWriteData bytesWritten: Int64, totalBytesWritten: Int64, totalBytesExpectedToWrite: Int64) {
        guard let job = jobs[downloadTask.taskIdentifier], totalBytesExpectedToWrite > 0 else { return }
        let fraction = Double(totalBytesWritten) / Double(totalBytesExpectedToWrite)
        // At most every 5 %, so the web view isn't flooded.
        if fraction - (lastProgress[downloadTask.taskIdentifier] ?? 0) < 0.05 && fraction < 1 { return }
        lastProgress[downloadTask.taskIdentifier] = fraction
        webView?.evaluateJavaScript("window.__musicreyDownloadProgress && window.__musicreyDownloadProgress(\"\(job.id)\", \(fraction))")
    }

    func urlSession(_ session: URLSession, downloadTask: URLSessionDownloadTask, didFinishDownloadingTo location: URL) {
        guard let job = jobs[downloadTask.taskIdentifier] else { return }
        let status = (downloadTask.response as? HTTPURLResponse)?.statusCode ?? 0
        guard status == 200 || status == 206 else {
            jobs[downloadTask.taskIdentifier] = nil
            reply(job.req, ["error": "HTTP \(status) from YouTube"])
            return
        }
        let target = MusicReyStore.audio(job.id)
        do {
            try? FileManager.default.removeItem(at: target)
            try FileManager.default.moveItem(at: location, to: target)
            var meta = job.meta
            let bytes = MusicReyStore.size(target)
            meta["bytes"] = bytes
            if let data = try? JSONSerialization.data(withJSONObject: meta) {
                try? data.write(to: MusicReyStore.meta(job.id))
            }
            jobs[downloadTask.taskIdentifier] = nil
            NSLog("MusicRey download %@ done, %ld bytes", job.id, bytes)
            reply(job.req, ["ok": true, "bytes": bytes])
        } catch {
            jobs[downloadTask.taskIdentifier] = nil
            reply(job.req, ["error": "Saving failed: \(error.localizedDescription)"])
        }
    }

    func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
        lastProgress[task.taskIdentifier] = nil
        guard let error, let job = jobs[task.taskIdentifier] else { return }
        jobs[task.taskIdentifier] = nil
        NSLog("MusicRey download %@ failed: %@", job.id, error.localizedDescription)
        reply(job.req, ["error": error.localizedDescription])
    }

    private func reply(_ req: Int, _ payload: [String: Any]) {
        guard let json = try? JSONSerialization.data(withJSONObject: payload),
              let text = String(data: json, encoding: .utf8)
        else { return }
        webView?.evaluateJavaScript("window.__musicreyDownload && window.__musicreyDownload(\(req), \(text))")
    }
}
