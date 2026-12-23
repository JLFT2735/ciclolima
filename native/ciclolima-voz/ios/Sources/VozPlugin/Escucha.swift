import Foundation
import AVFoundation
import AudioToolbox
import Speech
import Capacitor
#if canImport(FoundationModels)
import FoundationModels
#endif

/// Escucha lo que dices (reconocimiento de voz en el iPhone, sin internet si el idioma está descargado).
/// Termina sola cuando te callas ~1,3 s o a los `maxSecs` segundos.
final class Escucha {
    static let shared = Escucha()

    private var engine: AVAudioEngine?
    /// qué falló en cada intento, para el registro
    private(set) var detail = ""
    /// el micrófono ya está abierto
    var onReady: (() -> Void)?
    /// true mientras el micrófono está en uso: la voz de navegación no debe tocar la sesión de audio
    var active: Bool { return done != nil }
    private var request: SFSpeechAudioBufferRecognitionRequest?
    private var task: SFSpeechRecognitionTask?
    private var recognizer: SFSpeechRecognizer?
    private var silenceWork: DispatchWorkItem?
    private var maxWork: DispatchWorkItem?
    private var done: ((String?, String?) -> Void)?
    private var last = ""

    func start(lang: String, maxSecs: Double, partial: @escaping (String) -> Void, done: @escaping (String?, String?) -> Void) {
        if done != nil { finish(text: last) }    // si había otra escucha, termina
        self.done = done
        last = ""
        detail = ""
        SFSpeechRecognizer.requestAuthorization { st in
            DispatchQueue.main.async {
                guard st == .authorized else {
                    self.finish(err: "Permite el reconocimiento de voz: Ajustes → CicloLima → Reconocimiento de voz")
                    return
                }
                let go: (Bool) -> Void = { ok in
                    DispatchQueue.main.async {
                        guard ok else { self.finish(err: "Permite el micrófono: Ajustes → CicloLima → Micrófono"); return }
                        self.begin(lang: lang, maxSecs: maxSecs, partial: partial)
                    }
                }
                if #available(iOS 17.0, *) {
                    AVAudioApplication.requestRecordPermission(completionHandler: go)
                } else {
                    AVAudioSession.sharedInstance().requestRecordPermission(go)
                }
            }
        }
    }

    func stop() { finish(text: last) }

    private func begin(lang: String, maxSecs: Double, partial: @escaping (String) -> Void) {
        guard let rec = SFSpeechRecognizer(locale: Locale(identifier: lang)) ?? SFSpeechRecognizer(locale: Locale(identifier: "es-ES")),
              rec.isAvailable else {
            finish(err: "El reconocimiento de voz no está disponible ahora")
            return
        }
        recognizer = rec
        let req = SFSpeechAudioBufferRecognitionRequest()
        req.shouldReportPartialResults = true
        if rec.supportsOnDeviceRecognition { req.requiresOnDeviceRecognition = true }
        req.contextualStrings = ["sí", "no", "ciclovía", "semáforo", "gradas", "CicloLima", "Casa", "Trabajo", "cuánto me falta", "batería"]
        request = req
        openMic(req: req, attempt: 0, errors: []) { [weak self] in
            self?.recognize(rec: rec, req: req, maxSecs: maxSecs, partial: partial)
        }
    }

    /// Abre el micrófono con hasta 4 intentos. Al pasar de música/voz a micrófono los AirPods cambian de modo y durante
    /// un momento iOS da un formato vacío o un error: por eso se espera y se reintenta, y los últimos intentos usan el micrófono del iPhone.
    private func openMic(req: SFSpeechAudioBufferRecognitionRequest, attempt: Int, errors: [String], ready: @escaping () -> Void) {
        guard done != nil, request === req else { return }   // se canceló mientras esperaba
        let session = AVAudioSession.sharedInstance()
        let bluetooth = attempt < 2
        var step = "categoria"
        do {
            var opts: AVAudioSession.CategoryOptions = [.duckOthers, .defaultToSpeaker]
            if bluetooth { opts.insert(.allowBluetooth) } else { opts.insert(.allowBluetoothA2DP) }
            try session.setCategory(.playAndRecord, mode: .default, options: opts)
            step = "activar"
            try session.setActive(true)
            if !bluetooth, let mic = session.availableInputs?.first(where: { $0.portType == .builtInMic }) {
                try? session.setPreferredInput(mic)
            }
            step = "formato"
            closeEngine()
            let eng = AVAudioEngine()      // nuevo cada vez: uno viejo se queda con el formato de la sesión anterior
            engine = eng
            let input = eng.inputNode
            let fmt = input.outputFormat(forBus: 0)
            guard fmt.sampleRate > 0, fmt.channelCount > 0 else {
                throw NSError(domain: "CicloLima", code: 2, userInfo: [NSLocalizedDescriptionKey: "formato vacío"])
            }
            input.installTap(onBus: 0, bufferSize: 1024, format: fmt) { buf, _ in req.append(buf) }
            step = "motor"
            eng.prepare()
            try eng.start()
            AudioServicesPlaySystemSound(1113)   // tono corto: ya puedes hablar (sirve con el iPhone guardado)
            onReady?()
            ready()
        } catch {
            let ns = error as NSError
            let route = session.currentRoute.inputs.first?.portType.rawValue ?? "sin entrada"
            let list = errors + ["\(attempt + 1):\(step) \(ns.domain) \(ns.code) [\(route)]"]
            closeEngine()
            if attempt >= 3 {
                detail = list.joined(separator: " | ")
                finish(err: "No se pudo usar el micrófono")
                return
            }
            DispatchQueue.main.asyncAfter(deadline: .now() + (attempt == 0 ? 0.35 : 0.6)) { [weak self] in
                self?.openMic(req: req, attempt: attempt + 1, errors: list, ready: ready)
            }
        }
    }

    private func closeEngine() {
        guard let eng = engine else { return }
        if eng.isRunning { eng.stop() }
        eng.inputNode.removeTap(onBus: 0)
        engine = nil
    }

    private func recognize(rec: SFSpeechRecognizer, req: SFSpeechAudioBufferRecognitionRequest, maxSecs: Double, partial: @escaping (String) -> Void) {
        task = rec.recognitionTask(with: req) { [weak self] res, err in
            DispatchQueue.main.async {
                guard let self = self, self.done != nil else { return }
                if let res = res {
                    let t = res.bestTranscription.formattedString
                    if t != self.last { self.last = t; partial(t); self.armSilence() }
                    if res.isFinal { self.finish(text: t) }
                } else if err != nil {
                    self.finish(text: self.last)
                }
            }
        }
        let mw = DispatchWorkItem { [weak self] in guard let self = self else { return }; self.finish(text: self.last) }
        maxWork = mw
        DispatchQueue.main.asyncAfter(deadline: .now() + maxSecs, execute: mw)
    }

    /// te callaste: se da por terminada la frase
    private func armSilence() {
        silenceWork?.cancel()
        let w = DispatchWorkItem { [weak self] in guard let self = self else { return }; self.finish(text: self.last) }
        silenceWork = w
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.3, execute: w)
    }

    private func finish(text: String? = nil, err: String? = nil) {
        silenceWork?.cancel(); silenceWork = nil
        maxWork?.cancel(); maxWork = nil
        closeEngine()
        request?.endAudio(); request = nil
        task?.cancel(); task = nil
        let d = done
        done = nil
        if d != nil {
            // devuelve el audio a la música / a la voz de navegación
            try? AVAudioSession.sharedInstance().setPreferredInput(nil)
            try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
        }
        d?(text, err)
    }
}

/// Modelo de lenguaje de Apple Intelligence: corre dentro del iPhone, sin internet y sin enviar tus datos.
enum IALocal {
    static func status() -> (Bool, String) {
        #if canImport(FoundationModels)
        if #available(iOS 26.0, *) {
            let m = SystemLanguageModel.default
            if case .available = m.availability { return (true, "") }
            return (false, String(describing: m.availability))
        }
        return (false, "requiere iOS 26")
        #else
        return (false, "app compilada sin Apple Intelligence")
        #endif
    }

    static func ask(instructions: String, prompt: String) async throws -> String {
        #if canImport(FoundationModels)
        if #available(iOS 26.0, *) {
            let session = LanguageModelSession(instructions: instructions)
            let r = try await session.respond(to: prompt)
            return r.content
        }
        #endif
        throw NSError(domain: "CicloLima", code: 1, userInfo: [NSLocalizedDescriptionKey: "Apple Intelligence no disponible"])
    }
}

extension VozPlugin {
    @objc func listen(_ call: CAPPluginCall) {
        let lang = call.getString("lang") ?? "es-PE"
        let maxSecs = call.getDouble("maxSecs") ?? 8
        DispatchQueue.main.async {
            Escucha.shared.onReady = { [weak self] in self?.notifyListeners("escucha", data: ["listo": true]) }
            Escucha.shared.start(lang: lang, maxSecs: maxSecs, partial: { [weak self] t in
                self?.notifyListeners("escucha", data: ["text": t])
            }, done: { text, err in
                if let err = err { call.reject(err, Escucha.shared.detail) } else { call.resolve(["text": text ?? ""]) }
            })
        }
    }

    @objc func stopListen(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            Escucha.shared.stop()
            call.resolve()
        }
    }

    @objc func aiStatus(_ call: CAPPluginCall) {
        let (ok, why) = IALocal.status()
        call.resolve(["ok": ok, "why": why])
    }

    @objc func ai(_ call: CAPPluginCall) {
        let instructions = call.getString("instructions") ?? ""
        let prompt = call.getString("prompt") ?? ""
        Task {
            do {
                let t = try await IALocal.ask(instructions: instructions, prompt: prompt)
                call.resolve(["text": t])
            } catch {
                call.reject(error.localizedDescription)
            }
        }
    }
}
