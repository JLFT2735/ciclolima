import Foundation
import AVFoundation
import CoreLocation
import Capacitor
import ActivityKit

/// Voz de navegación de CicloLima.
/// Usa la sesión de audio como las apps de navegación: modo .voicePrompt,
/// baja el volumen de la música mientras habla (duckOthers) y lo devuelve al terminar.
/// Con UIBackgroundModes "audio" + "location" sigue hablando con la pantalla bloqueada.
/// Muestra la navegación en la pantalla de bloqueo y en la Dynamic Island (Actividad en vivo: liveStart/liveUpdate/liveEnd).
/// También da la brújula del iPhone (evento "heading") para girar el mapa cuando vas lento o detenido.
@objc(VozPlugin)
public class VozPlugin: CAPPlugin, CAPBridgedPlugin, AVSpeechSynthesizerDelegate, CLLocationManagerDelegate {
    public let identifier = "VozPlugin"
    public let jsName = "Voz"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "speak", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "voices", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "startHeading", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stopHeading", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "liveStart", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "liveUpdate", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "liveEnd", returnType: CAPPluginReturnPromise),
        // asistente de voz (Escucha.swift): escuchar y Apple Intelligence en el iPhone
        CAPPluginMethod(name: "listen", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stopListen", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "aiStatus", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "ai", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "siriReply", returnType: CAPPluginReturnPromise),
        // Apple Watch (Reloj.swift)
        CAPPluginMethod(name: "watchSend", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "watchStatus", returnType: CAPPluginReturnPromise),
        // sensores del Apple Watch leídos de la app Salud (Salud.swift)
        CAPPluginMethod(name: "saludPermiso", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "salud", returnType: CAPPluginReturnPromise),
        // contestar sí / no moviendo la cabeza con los AirPods (Cabeza.swift)
        CAPPluginMethod(name: "cabeza", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "cabezaParar", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "cabezaEstado", returnType: CAPPluginReturnPromise)
    ]

    private let synth = AVSpeechSynthesizer()
    private var pending: [ObjectIdentifier: CAPPluginCall] = [:]
    private var releaseWork: DispatchWorkItem?
    private var headingManager: CLLocationManager?
    /// pedidos de Siri esperando respuesta de la página (CicloSiri.swift, en el target App)
    private var siriWaiting: [String: NSObject] = [:]

    override public func load() {
        synth.delegate = self
        synth.usesApplicationAudioSession = true
        RelojPuente.shared.onMessage = { [weak self] m in self?.notifyListeners("reloj", data: m) }
        RelojPuente.shared.activar()
        NotificationCenter.default.addObserver(forName: Notification.Name("CicloSiri"), object: nil, queue: .main) { [weak self] n in
            guard let self = self, let box = n.object as? NSObject else { return }
            let id = UUID().uuidString
            self.siriWaiting[id] = box
            let cmd = n.userInfo?["cmd"] as? String ?? "", text = n.userInfo?["text"] as? String ?? ""
            self.notifyListeners("siri", data: ["id": id, "cmd": cmd, "text": text])
        }
    }

    /// la página contesta un pedido de Siri; Siri lo dice por los AirPods
    /// manda al reloj la navegación, un giro (vibra), una pregunta o un aviso
    @objc func watchSend(_ call: CAPPluginCall) {
        var d: [String: Any] = [:]
        for (k, v) in call.options { if let k = k as? String, !(v is NSNull) { d[k] = v } }
        DispatchQueue.main.async { RelojPuente.shared.enviar(d); call.resolve() }
    }

    @objc func watchStatus(_ call: CAPPluginCall) {
        DispatchQueue.main.async { call.resolve(RelojPuente.shared.estado()) }
    }

    @objc func saludPermiso(_ call: CAPPluginCall) {
        Salud.shared.permiso { ok, err in
            if ok { call.resolve(["ok": true]) } else { call.reject(err ?? "Sin permiso para leer Salud") }
        }
    }

    @objc func salud(_ call: CAPPluginCall) {
        let desde = Date(timeIntervalSince1970: (call.getDouble("desde") ?? 0) / 1000)
        let hasta = Date(timeIntervalSince1970: (call.getDouble("hasta") ?? 0) / 1000)
        Salud.shared.leer(desde: desde, hasta: hasta) { call.resolve($0) }
    }

    @objc func cabeza(_ call: CAPPluginCall) {
        Cabeza.shared.esperar(secs: call.getDouble("secs") ?? 10) { call.resolve($0) }
    }

    @objc func cabezaParar(_ call: CAPPluginCall) {
        Cabeza.shared.parar(); call.resolve()
    }

    @objc func cabezaEstado(_ call: CAPPluginCall) {
        DispatchQueue.main.async { call.resolve(Cabeza.shared.estado()) }
    }

    @objc func siriReply(_ call: CAPPluginCall) {
        let id = call.getString("id") ?? "", text = call.getString("text") ?? ""
        DispatchQueue.main.async {
            if let box = self.siriWaiting.removeValue(forKey: id) {
                _ = box.perform(NSSelectorFromString("answer:"), with: text)
            }
            call.resolve()
        }
    }

    // MARK: Actividad en vivo (pantalla de bloqueo y Dynamic Island)

    @available(iOS 16.1, *)
    private func liveState(_ call: CAPPluginCall) -> CicloNavAttributes.ContentState {
        return CicloNavAttributes.ContentState(
            dist: call.getString("dist") ?? "", text: call.getString("text") ?? "",
            icon: call.getString("icon") ?? "arrow.up", eta: call.getString("eta") ?? "",
            remain: call.getString("remain") ?? "", lane: call.getString("lane") ?? "",
            batt: call.getString("batt") ?? "")
    }

    @objc func liveStart(_ call: CAPPluginCall) {
        guard #available(iOS 16.2, *) else { call.reject("Requiere iOS 16.2"); return }
        guard ActivityAuthorizationInfo().areActivitiesEnabled else {
            call.reject("Actividades en vivo desactivadas (Ajustes → CicloLima)"); return
        }
        let st = liveState(call), dest = call.getString("dest") ?? "CicloLima"
        Task {
            for a in Activity<CicloNavAttributes>.activities { await a.end(nil, dismissalPolicy: .immediate) }
            do {
                let a = try Activity.request(attributes: CicloNavAttributes(dest: dest),
                                             content: ActivityContent(state: st, staleDate: nil), pushType: nil)
                call.resolve(["id": a.id])
            } catch {
                call.reject("No se pudo iniciar: \(error.localizedDescription)")
            }
        }
    }

    @objc func liveUpdate(_ call: CAPPluginCall) {
        guard #available(iOS 16.2, *) else { call.resolve(); return }
        let st = liveState(call)
        Task {
            for a in Activity<CicloNavAttributes>.activities {
                // si la app deja de actualizar (se cerró), iOS la muestra atenuada a los 3 min
                await a.update(ActivityContent(state: st, staleDate: Date().addingTimeInterval(180)))
            }
            call.resolve()
        }
    }

    @objc func liveEnd(_ call: CAPPluginCall) {
        guard #available(iOS 16.2, *) else { call.resolve(); return }
        let hasFinal = call.getString("text") != nil, st = liveState(call)
        Task {
            for a in Activity<CicloNavAttributes>.activities {
                if hasFinal {
                    // "Llegaste" se queda unos segundos en la pantalla de bloqueo
                    await a.end(ActivityContent(state: st, staleDate: nil), dismissalPolicy: .after(Date().addingTimeInterval(20)))
                } else {
                    await a.end(nil, dismissalPolicy: .immediate)
                }
            }
            call.resolve()
        }
    }

    // MARK: brújula

    @objc func startHeading(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard CLLocationManager.headingAvailable() else {
                call.reject("Este iPhone no tiene brújula")
                return
            }
            if self.headingManager == nil {
                let m = CLLocationManager()
                m.delegate = self
                m.headingFilter = 2          // grados: no avisar por cambios más chicos
                m.headingOrientation = .portrait
                self.headingManager = m
            }
            self.headingManager?.startUpdatingHeading()
            call.resolve()
        }
    }

    @objc func stopHeading(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.headingManager?.stopUpdatingHeading()
            call.resolve()
        }
    }

    public func locationManager(_ manager: CLLocationManager, didUpdateHeading newHeading: CLHeading) {
        // norte verdadero si iOS lo sabe (necesita ubicación); si no, el magnético
        let h = newHeading.trueHeading >= 0 ? newHeading.trueHeading : newHeading.magneticHeading
        guard newHeading.headingAccuracy >= 0 else { return }   // < 0 = lectura no válida
        notifyListeners("heading", data: ["h": h, "acc": newHeading.headingAccuracy])
    }

    public func locationManagerShouldDisplayHeadingCalibration(_ manager: CLLocationManager) -> Bool {
        return false
    }

    private func activateSession() {
        releaseWork?.cancel()
        let session = AVAudioSession.sharedInstance()
        do {
            try session.setCategory(.playback, mode: .voicePrompt, options: [.duckOthers, .interruptSpokenAudioAndMixWithOthers])
            try session.setActive(true)
        } catch {
            print("CicloLima voz: no se pudo activar el audio: \(error)")
        }
    }

    /// Devuelve el volumen a la música un momento después de la última frase.
    private func scheduleRelease() {
        releaseWork?.cancel()
        let work = DispatchWorkItem { [weak self] in
            // si el micrófono está abierto no se suelta el audio: antes esto lo apagaba a medio dictado
            guard let self = self, !self.synth.isSpeaking, self.pending.isEmpty, !Escucha.shared.active else { return }
            try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
        }
        releaseWork = work
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.5, execute: work)
    }

    @objc func speak(_ call: CAPPluginCall) {
        let text = call.getString("text") ?? ""
        let voiceId = call.getString("voice")
        let lang = call.getString("lang") ?? "es-MX"
        let rate = call.getFloat("rate") ?? 1.0
        let flush = call.getBool("flush") ?? false
        DispatchQueue.main.async {
            if Escucha.shared.active { call.resolve(); return }   // te está escuchando: no habla encima
            if flush { self.synth.stopSpeaking(at: .immediate) }
            self.activateSession()
            let utterance = AVSpeechUtterance(string: text)
            if let id = voiceId, let voice = AVSpeechSynthesisVoice(identifier: id) {
                utterance.voice = voice
            } else {
                utterance.voice = AVSpeechSynthesisVoice(language: lang)
            }
            utterance.rate = min(AVSpeechUtteranceMaximumSpeechRate, max(AVSpeechUtteranceMinimumSpeechRate, AVSpeechUtteranceDefaultSpeechRate * rate))
            utterance.volume = 1.0
            utterance.pitchMultiplier = 1.0
            // un respiro al empezar: con AirPods se perdía la primera sílaba mientras baja la música
            utterance.preUtteranceDelay = self.synth.isSpeaking ? 0.05 : 0.2
            self.pending[ObjectIdentifier(utterance)] = call
            self.synth.speak(utterance)
        }
    }

    @objc func stop(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.synth.stopSpeaking(at: .immediate)
            call.resolve()
        }
    }

    @objc func voices(_ call: CAPPluginCall) {
        let list = AVSpeechSynthesisVoice.speechVoices()
            .filter { $0.language.hasPrefix("es") }
            .map { voice -> [String: Any] in
                var quality = voice.quality == .enhanced ? "enhanced" : "default"
                if #available(iOS 16.0, *), voice.quality == .premium { quality = "premium" }
                return ["id": voice.identifier, "name": voice.name, "lang": voice.language, "quality": quality, "q": quality]
            }
        call.resolve(["voices": list])
    }

    private func finished(_ utterance: AVSpeechUtterance) {
        DispatchQueue.main.async {
            self.pending.removeValue(forKey: ObjectIdentifier(utterance))?.resolve()
            if self.pending.isEmpty { self.scheduleRelease() }
        }
    }

    public func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
        finished(utterance)
    }

    public func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didCancel utterance: AVSpeechUtterance) {
        finished(utterance)
    }
}
