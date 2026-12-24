import Foundation
import CoreMotion

/// Contestar «sí» o «no» moviendo la cabeza con los AirPods (como al contestar una llamada en iOS 18):
/// asentir = sí, negar (girar a los lados) = no.
/// Lee el sensor de movimiento de los AirPods (CMHeadphoneMotionManager). No depende de cómo vengan los ejes:
/// separa el giro alrededor de la vertical (la gravedad) — eso es negar — del giro alrededor de un eje horizontal — eso es asentir.
/// Para no confundir un vistazo a los lados (ir y volver = 2 golpes) pide al menos 3 golpes alternados en 1,6 s.
final class Cabeza: NSObject, CMHeadphoneMotionManagerDelegate {
    static let shared = Cabeza()

    private let mm = CMHeadphoneMotionManager()
    private let cola = OperationQueue()
    private var fin: (([String: Any]) -> Void)?
    private var sesion = 0
    private(set) var conectado = false

    // estado del detector (solo se toca en `cola`)
    private var n = 0
    private var suave = [0.0, 0.0, 0.0]          // velocidad suavizada: eje horizontal x, eje horizontal y, vertical
    private var signo = [0, 0, 0]
    private var golpes: [(t: Double, canal: Int)] = []
    private var maxV = [0.0, 0.0, 0.0]

    private let umbral = 1.1      // rad/s (~63°/s): un movimiento de cabeza a propósito
    private let ventana = 1.6     // s
    private let minGolpes = 3

    override init() {
        super.init()
        cola.maxConcurrentOperationCount = 1
        mm.delegate = self
    }

    func headphoneMotionManagerDidConnect(_ manager: CMHeadphoneMotionManager) { conectado = true }
    func headphoneMotionManagerDidDisconnect(_ manager: CMHeadphoneMotionManager) { conectado = false }

    func estado() -> [String: Any] {
        var a = "?"
        switch CMHeadphoneMotionManager.authorizationStatus() {
        case .authorized: a = "ok"
        case .denied: a = "negado"
        case .restricted: a = "restringido"
        case .notDetermined: a = "pendiente"
        @unknown default: a = "?"
        }
        return ["disponible": mm.isDeviceMotionAvailable, "permiso": a, "conectado": conectado]
    }

    /// espera un gesto hasta `secs` segundos; contesta {gesto:"si"|"no"|null, muestras, motivo|err}
    func esperar(secs: Double, _ done: @escaping ([String: Any]) -> Void) {
        DispatchQueue.main.async {
            self.terminar(["gesto": NSNull(), "motivo": "reemplazada"])
            guard self.mm.isDeviceMotionAvailable else {
                done(["gesto": NSNull(), "err": "sin sensor de audífonos", "muestras": 0]); return
            }
            if CMHeadphoneMotionManager.authorizationStatus() == .denied {
                done(["gesto": NSNull(), "err": "permiso negado (Ajustes → CicloLima → Movimiento y forma física)", "muestras": 0]); return
            }
            self.sesion += 1
            let s = self.sesion
            self.fin = done
            self.cola.addOperation {
                self.n = 0; self.suave = [0, 0, 0]; self.signo = [0, 0, 0]; self.golpes = []; self.maxV = [0, 0, 0]
            }
            self.mm.startDeviceMotionUpdates(to: self.cola) { [weak self] m, e in
                guard let self = self else { return }
                if let m = m { self.muestra(m, s) }
                else if let e = e {
                    DispatchQueue.main.async { if self.sesion == s { self.terminar(["gesto": NSNull(), "err": e.localizedDescription]) } }
                }
            }
            // sin datos a los 3 s: AirPods no puestos, no compatibles o iOS no los da en segundo plano
            DispatchQueue.main.asyncAfter(deadline: .now() + 3) {
                guard self.sesion == s, self.fin != nil else { return }
                self.cola.addOperation {
                    let sin = self.n == 0
                    DispatchQueue.main.async { if sin && self.sesion == s { self.terminar(["gesto": NSNull(), "err": "sin datos de los audífonos"]) } }
                }
            }
            DispatchQueue.main.asyncAfter(deadline: .now() + max(0.5, secs)) {
                if self.sesion == s { self.terminar(["gesto": NSNull(), "motivo": "tiempo"]) }
            }
        }
    }

    func parar() { DispatchQueue.main.async { self.terminar(["gesto": NSNull(), "motivo": "cancelada"]) } }

    private func terminar(_ r: [String: Any]) {
        guard let f = fin else { return }
        fin = nil
        sesion += 1
        mm.stopDeviceMotionUpdates()
        var r = r
        cola.addOperation {
            r["muestras"] = self.n
            r["max"] = self.maxV.map { (($0 * 100).rounded()) / 100 }
            DispatchQueue.main.async { f(r) }
        }
    }

    private func muestra(_ m: CMDeviceMotion, _ s: Int) {
        n += 1
        let g = m.gravity, w = m.rotationRate
        let gl = sqrt(g.x * g.x + g.y * g.y + g.z * g.z)
        guard gl > 0.5 else { return }
        let gx = g.x / gl, gy = g.y / gl, gz = g.z / gl
        // giro alrededor de la vertical (negar) y lo que queda (asentir)
        let v = w.x * gx + w.y * gy + w.z * gz
        let hx = w.x - v * gx, hy = w.y - v * gy, hz = w.z - v * gz
        // lo horizontal en dos ejes perpendiculares a la gravedad (e1, e2), para no perder el signo del movimiento
        let r: (Double, Double, Double) = abs(gz) < 0.9 ? (0, 0, 1) : (1, 0, 0)
        var e1 = (r.1 * gz - r.2 * gy, r.2 * gx - r.0 * gz, r.0 * gy - r.1 * gx)   // r × g
        let el = sqrt(e1.0 * e1.0 + e1.1 * e1.1 + e1.2 * e1.2)
        guard el > 0.1 else { return }
        e1 = (e1.0 / el, e1.1 / el, e1.2 / el)
        let e2 = (gy * e1.2 - gz * e1.1, gz * e1.0 - gx * e1.2, gx * e1.1 - gy * e1.0)  // g × e1
        let h1 = hx * e1.0 + hy * e1.1 + hz * e1.2
        let h2 = hx * e2.0 + hy * e2.1 + hz * e2.2
        let crudo = [h1, h2, v]
        for i in 0..<3 {
            suave[i] = 0.55 * suave[i] + 0.45 * crudo[i]
            maxV[i] = max(maxV[i], abs(suave[i]))
        }
        let t = m.timestamp
        let horiz = sqrt(suave[0] * suave[0] + suave[1] * suave[1]), vert = abs(suave[2])
        for i in 0..<3 {
            let a = abs(suave[i])
            guard a > umbral else { continue }
            // que domine: asentir no debe contar como negar y al revés
            let otro = i == 2 ? horiz : vert
            guard a > 1.5 * otro else { continue }
            let sg = suave[i] > 0 ? 1 : -1
            if sg != signo[i] {
                signo[i] = sg
                golpes.append((t, i))
            }
        }
        golpes = golpes.filter { t - $0.t <= ventana }
        let si = golpes.filter { $0.canal < 2 }.count, no = golpes.filter { $0.canal == 2 }.count
        var gesto: String?
        if si >= minGolpes && no <= 1 { gesto = "si" }
        else if no >= minGolpes && si <= 1 { gesto = "no" }
        if let gesto = gesto {
            golpes = []
            DispatchQueue.main.async { if self.sesion == s { self.terminar(["gesto": gesto, "motivo": "gesto"]) } }
        }
    }
}
