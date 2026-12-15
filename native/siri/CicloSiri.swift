import AppIntents
import Foundation

// Atajos de Siri: manos libres con AirPods y el iPhone guardado.
//   «Oye Siri, hablar con CicloLima» → Siri pregunta «¿Qué necesitas?» → lo que digas lo resuelve la app
//   «Oye Siri, CicloLima cuánto me falta», «… aquí hay ciclovía», «… aquí no hay ciclovía», «… aquí hay semáforo»
// Este archivo va en el target App (lo agrega scripts/add-widget.rb). Habla con la página a través de
// VozPlugin (aviso "CicloSiri" del NotificationCenter → evento "siri" → la página contesta con siriReply).

/// La respuesta llega una sola vez: de la página, o el aviso de que la app no respondió a tiempo.
@objc final class SiriRespuesta: NSObject {
    private var done = false
    private let fn: (String) -> Void
    init(_ fn: @escaping (String) -> Void) { self.fn = fn }
    @objc func answer(_ t: String) {
        DispatchQueue.main.async {
            if self.done { return }
            self.done = true
            self.fn(t)
        }
    }
}

enum SiriPuente {
    static func ask(_ cmd: String, _ text: String = "") async -> String {
        await withCheckedContinuation { (cont: CheckedContinuation<String, Never>) in
            let box = SiriRespuesta { cont.resume(returning: $0) }
            DispatchQueue.main.async {
                NotificationCenter.default.post(name: Notification.Name("CicloSiri"), object: box, userInfo: ["cmd": cmd, "text": text])
            }
            DispatchQueue.main.asyncAfter(deadline: .now() + 9) {
                box.answer("CicloLima no respondió. Ábrela una vez y vuelve a intentarlo.")
            }
        }
    }
}

@available(iOS 16.0, *)
struct HablarIntent: AppIntent {
    static var title: LocalizedStringResource = "Hablar con CicloLima"
    static var openAppWhenRun: Bool = false
    @Parameter(title: "Pedido", requestValueDialog: "¿Qué necesitas?")
    var pedido: String
    func perform() async throws -> some IntentResult & ProvidesDialog {
        let t = await SiriPuente.ask("hablar", pedido)
        return .result(dialog: "\(t)")
    }
}

@available(iOS 16.0, *)
struct CuantoFaltaIntent: AppIntent {
    static var title: LocalizedStringResource = "Cuánto me falta"
    static var openAppWhenRun: Bool = false
    func perform() async throws -> some IntentResult & ProvidesDialog {
        let t = await SiriPuente.ask("eta")
        return .result(dialog: "\(t)")
    }
}

@available(iOS 16.0, *)
struct HayCicloviaIntent: AppIntent {
    static var title: LocalizedStringResource = "Aquí hay ciclovía"
    static var openAppWhenRun: Bool = false
    func perform() async throws -> some IntentResult & ProvidesDialog {
        let t = await SiriPuente.ask("cyc")
        return .result(dialog: "\(t)")
    }
}

@available(iOS 16.0, *)
struct NoHayCicloviaIntent: AppIntent {
    static var title: LocalizedStringResource = "Aquí no hay ciclovía"
    static var openAppWhenRun: Bool = false
    func perform() async throws -> some IntentResult & ProvidesDialog {
        let t = await SiriPuente.ask("nocyc")
        return .result(dialog: "\(t)")
    }
}

@available(iOS 16.0, *)
struct SemaforoIntent: AppIntent {
    static var title: LocalizedStringResource = "Aquí hay semáforo"
    static var openAppWhenRun: Bool = false
    func perform() async throws -> some IntentResult & ProvidesDialog {
        let t = await SiriPuente.ask("sem")
        return .result(dialog: "\(t)")
    }
}

@available(iOS 16.0, *)
struct CicloAtajos: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(intent: HablarIntent(), phrases: [
            "Hablar con \(.applicationName)",
            "Oye \(.applicationName)",
            "Pregúntale a \(.applicationName)"
        ])
        AppShortcut(intent: CuantoFaltaIntent(), phrases: [
            "\(.applicationName) cuánto me falta",
            "Cuánto me falta en \(.applicationName)"
        ])
        AppShortcut(intent: HayCicloviaIntent(), phrases: [
            "\(.applicationName) aquí hay ciclovía",
            "Hay ciclovía en \(.applicationName)"
        ])
        AppShortcut(intent: NoHayCicloviaIntent(), phrases: [
            "\(.applicationName) aquí no hay ciclovía",
            "No hay ciclovía en \(.applicationName)"
        ])
        AppShortcut(intent: SemaforoIntent(), phrases: [
            "\(.applicationName) aquí hay semáforo",
            "Hay semáforo en \(.applicationName)"
        ])
    }
}
