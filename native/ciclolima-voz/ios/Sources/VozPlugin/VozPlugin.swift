import Foundation
import AVFoundation
import Capacitor

/// Voz de navegación de CicloLima.
/// Usa la sesión de audio como las apps de navegación: modo .voicePrompt,
/// baja el volumen de la música mientras habla (duckOthers) y lo devuelve al terminar.
/// Con UIBackgroundModes "audio" + "location" sigue hablando con la pantalla bloqueada.
@objc(VozPlugin)
public class VozPlugin: CAPPlugin, CAPBridgedPlugin, AVSpeechSynthesizerDelegate {
    public let identifier = "VozPlugin"
    public let jsName = "Voz"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "speak", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "voices", returnType: CAPPluginReturnPromise)
    ]

    private let synth = AVSpeechSynthesizer()
    private var pending: [ObjectIdentifier: CAPPluginCall] = [:]
    private var releaseWork: DispatchWorkItem?

    override public func load() {
        synth.delegate = self
        synth.usesApplicationAudioSession = true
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
            guard let self = self, !self.synth.isSpeaking, self.pending.isEmpty else { return }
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
            utterance.preUtteranceDelay = 0.05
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
