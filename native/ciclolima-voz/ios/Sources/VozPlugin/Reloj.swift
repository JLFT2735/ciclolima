import Foundation
import WatchConnectivity
import UserNotifications
import UIKit

/// Puente con el Apple Watch (native/watch/CicloLimaWatch.swift).
/// Del reloj llegan marcas («hay / no hay ciclovía», «gradas»), respuestas y el resumen de sensores → evento "reloj" de VozPlugin.
/// La página manda la navegación (watchSend): el próximo giro, la llegada y si vas por ciclovía.
///
/// Sin la app del reloj (con Apple ID gratis Sideloadly la quita del ipa) se usan notificaciones del iPhone:
/// con el iPhone bloqueado iOS las pasa al reloj, que vibra y muestra los botones
/// «Aquí SÍ hay ciclovía», «Aquí NO hay ciclovía» y «Hay gradas». Al tocarlos llega la misma "marca" que manda la app del reloj.
final class RelojPuente: NSObject, WCSessionDelegate, UNUserNotificationCenterDelegate {
    static let shared = RelojPuente()
    var onMessage: (([String: Any]) -> Void)?
    private var enViaje = false

    func activar() {
        if WCSession.isSupported() {
            WCSession.default.delegate = self
            WCSession.default.activate()
        }
        let c = UNUserNotificationCenter.current()
        c.delegate = self
        let si = UNNotificationAction(identifier: "cy", title: "Aquí SÍ hay ciclovía", options: [])
        let no = UNNotificationAction(identifier: "st", title: "Aquí NO hay ciclovía", options: [])
        let gr = UNNotificationAction(identifier: "gradas", title: "Hay gradas", options: [])
        let rs = UNNotificationAction(identifier: "si", title: "Sí", options: [])
        let rn = UNNotificationAction(identifier: "no", title: "No", options: [])
        c.setNotificationCategories([UNNotificationCategory(identifier: "ciclo", actions: [si, no, gr], intentIdentifiers: [], options: []),
                                     UNNotificationCategory(identifier: "sino", actions: [rs, rn], intentIdentifiers: [], options: [])])
        // las notificaciones solo pasan al reloj con el iPhone bloqueado: al bloquearlo se repite la de «en viaje» con los botones
        NotificationCenter.default.addObserver(forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: .main) { [weak self] _ in
            guard let self = self, self.enViaje, !self.relojInstalado() else { return }
            self.notificarViaje()
        }
    }

    private func relojInstalado() -> Bool {
        guard WCSession.isSupported() else { return false }
        let s = WCSession.default
        return s.activationState == .activated && s.isPaired && s.isWatchAppInstalled
    }

    private func notificarViaje() {
        notificar(id: "viaje", titulo: "CicloLima en viaje",
                  cuerpo: "Si la ciclovía del mapa está mal, toca aquí: «Aquí SÍ / NO hay ciclovía» o «Hay gradas».", sonido: false)
    }

    func estado() -> [String: Any] {
        guard WCSession.isSupported() else { return ["soporta": false, "avisos": true] }
        let s = WCSession.default
        guard s.activationState == .activated else { return ["soporta": true, "activo": false, "avisos": true] }
        return ["soporta": true, "activo": true, "emparejado": s.isPaired, "instalada": s.isWatchAppInstalled, "alcanzable": s.isReachable, "avisos": !s.isWatchAppInstalled]
    }

    func enviar(_ d: [String: Any]) {
        if WCSession.isSupported() {
            let s = WCSession.default
            if s.activationState == .activated, s.isPaired, s.isWatchAppInstalled {
                // la navegación queda guardada: el reloj la ve aunque abra la app después
                if (d["t"] as? String) == "nav" { try? s.updateApplicationContext(d) }
                if s.isReachable { s.sendMessage(d, replyHandler: nil, errorHandler: nil) }
                return
            }
        }
        aviso(d)
    }

    // MARK: sin app del reloj → notificaciones

    private func aviso(_ d: [String: Any]) {
        let t = d["t"] as? String ?? ""
        switch t {
        case "nav":
            let on = d["on"] as? Bool ?? false
            if on && !enViaje {
                enViaje = true
                pedirPermiso { self.notificarViaje() }
            } else if !on && enViaje {
                enViaje = false
                let c = UNUserNotificationCenter.current()
                c.removeAllDeliveredNotifications()
                if let txt = d["text"] as? String, !txt.isEmpty { notificar(id: "fin", titulo: txt, cuerpo: "Viaje terminado.", sonido: true) }
            }
        case "giro":
            let izq = (d["dir"] as? String) == "izq", pre = d["pre"] as? Bool ?? false
            let txt = d["text"] as? String ?? (izq ? "Gira a la izquierda" : "Gira a la derecha")
            notificar(id: "giro", titulo: (izq ? "⬅️ " : "➡️ ") + (pre ? "Pronto" : "Ahora") + (izq ? " a la izquierda" : " a la derecha"),
                      cuerpo: txt, sonido: true)
        case "pregunta" where d["sino"] != nil:
            // pregunta para aprender sin micrófono: «Sí» / «No» en la notificación (y en el reloj)
            let n = UNMutableNotificationContent()
            n.title = "❓ CicloLima"
            n.body = (d["q"] as? String) ?? ""
            n.categoryIdentifier = "sino"
            n.threadIdentifier = "viaje"
            n.sound = .default
            n.userInfo = ["id": (d["id"] as? String) ?? ""]
            let c = UNUserNotificationCenter.current()
            c.delegate = self
            c.add(UNNotificationRequest(identifier: "pregunta", content: n, trigger: nil))
        case "aviso", "pregunta":
            let txt = (d["text"] as? String) ?? (d["q"] as? String) ?? ""
            if !txt.isEmpty { notificar(id: "aviso", titulo: "⚠️ CicloLima", cuerpo: txt, sonido: true) }
        default: break
        }
    }

    private func pedirPermiso(_ luego: @escaping () -> Void) {
        let c = UNUserNotificationCenter.current()
        c.getNotificationSettings { s in
            if s.authorizationStatus == .notDetermined {
                c.requestAuthorization(options: [.alert, .sound]) { ok, _ in if ok { DispatchQueue.main.async(execute: luego) } }
            } else if s.authorizationStatus == .authorized || s.authorizationStatus == .provisional {
                DispatchQueue.main.async(execute: luego)
            }
        }
    }

    private func notificar(id: String, titulo: String, cuerpo: String, sonido: Bool) {
        let n = UNMutableNotificationContent()
        n.title = titulo
        n.body = cuerpo
        n.categoryIdentifier = "ciclo"
        n.threadIdentifier = "viaje"
        if sonido { n.sound = .default }   // con sonido el reloj vibra
        let c = UNUserNotificationCenter.current()
        c.delegate = self
        // el mismo id reemplaza al anterior: en el reloj queda solo el último giro
        c.add(UNNotificationRequest(identifier: id, content: n, trigger: nil))
    }

    // con la app abierta en pantalla no salen encima del mapa (ya lo ves y lo escuchas); la de «en viaje» queda en el centro de notificaciones
    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification,
                                withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
        completionHandler(notification.request.identifier == "viaje" ? [.list] : [])
    }

    // botones de la notificación (en el iPhone o en el reloj) → la misma marca que manda la app del reloj
    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse,
                                withCompletionHandler completionHandler: @escaping () -> Void) {
        let a = response.actionIdentifier
        if a == "cy" || a == "st" || a == "gradas" {
            DispatchQueue.main.async { self.onMessage?(["t": "marca", "v": a, "notif": true]) }
        } else if a == "si" || a == "no" {
            let id = response.notification.request.content.userInfo["id"] as? String ?? ""
            DispatchQueue.main.async { self.onMessage?(["t": "respuesta", "id": id, "si": a == "si"]) }
        }
        completionHandler()
    }

    // MARK: WCSession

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
