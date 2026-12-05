import Foundation
import ActivityKit

/// Datos de la "Actividad en vivo" de CicloLima (pantalla de bloqueo y Dynamic Island).
/// Este archivo está DOS veces, igual: en el plugin (native/ciclolima-voz) y en el widget (native/widget).
/// iOS los une por el nombre del tipo, así que nombre y campos tienen que ser idénticos en los dos.
@available(iOS 16.1, *)
public struct CicloNavAttributes: ActivityAttributes {
    public struct ContentState: Codable, Hashable {
        public var dist: String      // "200 m" hasta el próximo giro (o km recorridos si graba)
        public var text: String      // "Gira a la derecha en Av. Brasil"
        public var icon: String      // nombre de SF Symbol: arrow.turn.up.right, flag.checkered…
        public var eta: String       // "10:12 p. m."
        public var remain: String    // "3,2 km · 12 min"
        public var lane: String      // "cy" ciclovía, "st" pista, "walk" a pie, "rec" grabando
        public var batt: String      // "58%" (scooter) o ""
        public init(dist: String, text: String, icon: String, eta: String, remain: String, lane: String, batt: String) {
            self.dist = dist; self.text = text; self.icon = icon; self.eta = eta
            self.remain = remain; self.lane = lane; self.batt = batt
        }
    }
    public var dest: String
    public init(dest: String) { self.dest = dest }
}
