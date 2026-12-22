import Foundation
import WatchConnectivity

/// Puente con el Apple Watch (native/watch/CicloLimaWatch.swift).
/// Del reloj llegan marcas («hay / no hay ciclovía», «gradas»), respuestas y el resumen de sensores → evento "reloj" de VozPlugin.
/// La página manda la navegación (watchSend): el próximo giro, la llegada y si vas por ciclovía.
final class RelojPuente: NSObject, WCSessionDelegate {
    static let shared = RelojPuente()
    var onMessage: (([String: Any]) -> Void)?

    func activar() {
        guard WCSession.isSupported() else { return }
        WCSession.default.delegate = self
        WCSession.default.activate()
    }

    func estado() -> [String: Any] {
        guard WCSession.isSupported() else { return ["soporta": false] }
        let s = WCSession.default
        guard s.activationState == .activated else { return ["soporta": true, "activo": false] }
        return ["soporta": true, "activo": true, "emparejado": s.isPaired, "instalada": s.isWatchAppInstalled, "alcanzable": s.isReachable]
    }

    func enviar(_ d: [String: Any]) {
        guard WCSession.isSupported() else { return }
        let s = WCSession.default
        guard s.activationState == .activated, s.isPaired, s.isWatchAppInstalled else { return }
        // la navegación queda guardada: el reloj la ve aunque abra la app después
        if (d["t"] as? String) == "nav" { try? s.updateApplicationContext(d) }
        if s.isReachable { s.sendMessage(d, replyHandler: nil, errorHandler: nil) }
    }

    func session(_ session: WCSession, activationDidCompleteWith activationState: WCSessionActivationState, error: Error?) {}
    func sessionDidBecomeInactive(_ session: WCSession) {}
    func sessionDidDeactivate(_ session: WCSession) { session.activate() }
    func session(_ session: WCSession, didReceiveMessage message: [String: Any]) {
        DispatchQueue.main.async { self.onMessage?(message) }
    }
    func session(_ session: WCSession, didReceiveUserInfo userInfo: [String: Any] = [:]) {
        DispatchQueue.main.async { self.onMessage?(userInfo) }
    }
}
