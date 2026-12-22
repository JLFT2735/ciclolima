import SwiftUI
import WatchKit
import WatchConnectivity
import CoreMotion
import HealthKit

/// CicloLima en el Apple Watch.
/// - Muestra el próximo giro y la llegada que manda el iPhone, y vibra distinto para izquierda y derecha.
/// - Botones grandes para corregir el mapa donde estás: «Aquí SÍ / NO hay ciclovía» y «Hay gradas».
///   El botón principal es lo contrario de lo que dice el mapa, y se toca también con el doble toque (Series 9 o más nuevo).
/// - Mientras navegas o grabas, mide con los sensores del reloj y cada 5 s manda un resumen al iPhone:
///   movimiento de la muñeca (vibración del piso, giros del brazo), barómetro (subidas: puentes, gradas),
///   pasos y pisos subidos, actividad (bici, caminando, quieto) y pulso si Salud lo permite.
///   Con eso el iPhone sabe si vas rodando, caminando o cargando el scooter por unas gradas.
@main
struct CicloLimaWatchApp: App {
    @StateObject private var m = Reloj.shared
    var body: some Scene {
        WindowGroup { Vista().environmentObject(m) }
    }
}

final class Reloj: NSObject, ObservableObject, WCSessionDelegate, WKExtendedRuntimeSessionDelegate, HKLiveWorkoutBuilderDelegate {
    static let shared = Reloj()

    @Published var texto = "Abre CicloLima en el iPhone"
    @Published var dist = ""
    @Published var eta = ""
    @Published var icono = "bicycle"
    @Published var carril = ""          // "cy" ciclovía, "st" pista, "walk" a pie, "rec" grabando
    @Published var activo = false
    @Published var estado = ""
    @Published var aviso = ""
    @Published var pregunta: String? = nil
    @Published var midiendo = false

    private let motion = CMMotionManager()
    private let altimetro = CMAltimeter()
    private let podometro = CMPedometer()
    private let actividad = CMMotionActivityManager()
    private let salud = HKHealthStore()
    private var workout: HKWorkoutSession?
    private var builder: HKLiveWorkoutBuilder?
    private var extra: WKExtendedRuntimeSession?
    private var timer: Timer?
    private var preguntaId = ""

    // lo medido en la ventana de 5 s
    private var n = 0, acc2 = 0.0, accMax = 0.0, rot2 = 0.0, gravZ = 0.0
    private var altAhora: Double?, altAntes: Double?
    private var pasos = 0, pasosAntes = 0, pisos = 0, pisosAntes = 0
    private var act = "", conf = 0
    private var pulso: Double?

    override init() {
        super.init()
        if WCSession.isSupported() {
            WCSession.default.delegate = self
            WCSession.default.activate()
        }
    }

    // MARK: sensores
    func empezar() {
        guard !midiendo else { return }
        midiendo = true
        mantenerDespierto()
        if motion.isDeviceMotionAvailable {
            motion.deviceMotionUpdateInterval = 1.0 / 25.0
            motion.startDeviceMotionUpdates(to: .main) { [weak self] d, _ in
                guard let self = self, let d = d else { return }
                let a = d.userAcceleration, r = d.rotationRate
                let am = a.x * a.x + a.y * a.y + a.z * a.z
                self.n += 1
                self.acc2 += am
                self.accMax = max(self.accMax, am.squareRoot())
                self.rot2 += r.x * r.x + r.y * r.y + r.z * r.z
                self.gravZ += d.gravity.z
            }
        }
        if CMAltimeter.isRelativeAltitudeAvailable() {
            altimetro.startRelativeAltitudeUpdates(to: .main) { [weak self] d, _ in
                if let d = d { self?.altAhora = d.relativeAltitude.doubleValue }
            }
        }
        if CMPedometer.isStepCountingAvailable() {
            pasos = 0; pasosAntes = 0; pisos = 0; pisosAntes = 0
            podometro.startUpdates(from: Date()) { [weak self] d, _ in
                guard let d = d else { return }
                DispatchQueue.main.async {
                    self?.pasos = d.numberOfSteps.intValue
                    self?.pisos = d.floorsAscended?.intValue ?? 0
                }
            }
        }
        if CMMotionActivityManager.isActivityAvailable() {
            actividad.startActivityUpdates(to: .main) { [weak self] a in
                guard let a = a else { return }
                self?.act = a.cycling ? "bici" : a.walking ? "camina" : a.running ? "corre" : a.automotive ? "vehiculo" : a.stationary ? "quieto" : ""
                self?.conf = a.confidence.rawValue
            }
        }
        timer = Timer.scheduledTimer(withTimeInterval: 5, repeats: true) { [weak self] _ in self?.resumen() }
    }

    func parar() {
        guard midiendo else { return }
        midiendo = false
        motion.stopDeviceMotionUpdates()
        altimetro.stopRelativeAltitudeUpdates()
        podometro.stopUpdates()
        actividad.stopActivityUpdates()
        timer?.invalidate(); timer = nil
        if let w = workout {
            w.end()
            let b = builder
            b?.endCollection(withEnd: Date()) { _, _ in b?.discardWorkout() }
        }
        workout = nil; builder = nil
        extra?.invalidate(); extra = nil
        estado = ""
    }

    private func r2(_ x: Double) -> Double { (x * 100).rounded() / 100 }

    private func resumen() {
        let k = Double(max(n, 1))
        let vib = (acc2 / k).squareRoot(), giro = (rot2 / k).squareRoot(), muneca = gravZ / k
        var subida = 0.0
        if let a = altAhora, let b = altAntes { subida = a - b }
        altAntes = altAhora
        let p = pasos - pasosAntes, f = pisos - pisosAntes
        pasosAntes = pasos; pisosAntes = pisos
        var d: [String: Any] = ["t": "sensores", "vib": r2(vib), "pico": r2(accMax), "giro": r2(giro), "muneca": r2(muneca),
                                "alt": r2(subida), "pasos": p, "pisos": f, "act": act, "conf": conf, "n": n]
        if let h = pulso { d["fc"] = Int(h) }
        n = 0; acc2 = 0; accMax = 0; rot2 = 0; gravZ = 0
        estado = (f > 0 || subida > 1.5) && p >= 6 ? "Subiendo" : p >= 6 ? "Caminando" : act == "bici" || vib > 0.06 ? "Rodando" : "Detenido"
        if let h = pulso { estado += " · \(Int(h)) lpm" }
        enviar(d)
    }

    /// el reloj sigue midiendo con la muñeca baja: entrenamiento de ciclismo (si Salud lo permite) o sesión extendida
    private func mantenerDespierto() {
        guard HKHealthStore.isHealthDataAvailable() else { sesionExtendida(); return }
        let leer: Set<HKObjectType> = [HKQuantityType.quantityType(forIdentifier: .heartRate)!]
        salud.requestAuthorization(toShare: [HKObjectType.workoutType()], read: leer) { ok, _ in
            DispatchQueue.main.async {
                if ok && self.midiendo { self.entrenamiento() } else if self.midiendo { self.sesionExtendida() }
            }
        }
    }

    private func entrenamiento() {
        let c = HKWorkoutConfiguration()
        c.activityType = .cycling
        c.locationType = .outdoor
        do {
            let w = try HKWorkoutSession(healthStore: salud, configuration: c)
            let b = w.associatedWorkoutBuilder()
            b.dataSource = HKLiveWorkoutDataSource(healthStore: salud, workoutConfiguration: c)
            b.delegate = self
            w.startActivity(with: Date())
            b.beginCollection(withStart: Date()) { _, _ in }
            workout = w; builder = b
        } catch {
            sesionExtendida()
        }
    }

    private func sesionExtendida() {
        guard extra == nil else { return }
        let s = WKExtendedRuntimeSession()
        s.delegate = self
        s.start()
        extra = s
    }

    func extendedRuntimeSessionDidStart(_ extendedRuntimeSession: WKExtendedRuntimeSession) {}
    func extendedRuntimeSessionWillExpire(_ extendedRuntimeSession: WKExtendedRuntimeSession) {}
    func extendedRuntimeSession(_ extendedRuntimeSession: WKExtendedRuntimeSession, didInvalidateWith reason: WKExtendedRuntimeSessionInvalidationReason, error: Error?) {
        DispatchQueue.main.async { self.extra = nil }
    }

    func workoutBuilderDidCollectEvent(_ workoutBuilder: HKLiveWorkoutBuilder) {}
    func workoutBuilder(_ workoutBuilder: HKLiveWorkoutBuilder, didCollectDataOf collectedTypes: Set<HKSampleType>) {
        guard let t = HKQuantityType.quantityType(forIdentifier: .heartRate), collectedTypes.contains(t),
              let q = workoutBuilder.statistics(for: t)?.mostRecentQuantity() else { return }
        let v = q.doubleValue(for: HKUnit.count().unitDivided(by: .minute()))
        DispatchQueue.main.async { self.pulso = v }
    }

    // MARK: marcas y respuestas
    func marcar(_ v: String) {
        WKInterfaceDevice.current().play(.success)
        enviar(["t": "marca", "v": v, "ts": Date().timeIntervalSince1970 * 1000], seguro: true)
        mostrar(v == "cy" ? "Anotado: hay ciclovía" : v == "st" ? "Anotado: no hay ciclovía" : "Anotado: hay gradas")
    }

    func responder(_ si: Bool) {
        WKInterfaceDevice.current().play(.click)
        enviar(["t": "respuesta", "id": preguntaId, "si": si], seguro: true)
        pregunta = nil
    }

    private func mostrar(_ t: String) {
        aviso = t
        DispatchQueue.main.asyncAfter(deadline: .now() + 3) { if self.aviso == t { self.aviso = "" } }
    }

    // MARK: iPhone
    /// seguro = si el iPhone no está al alcance, se guarda y llega después (marcas y respuestas)
    private func enviar(_ d: [String: Any], seguro: Bool = false) {
        let s = WCSession.default
        guard WCSession.isSupported(), s.activationState == .activated else { return }
        if s.isReachable {
            s.sendMessage(d, replyHandler: nil) { _ in if seguro { s.transferUserInfo(d) } }
        } else if seguro {
            s.transferUserInfo(d)
        }
    }

    private func recibir(_ m: [String: Any]) {
        switch m["t"] as? String ?? "" {
        case "nav":
            activo = m["on"] as? Bool ?? false
            texto = m["text"] as? String ?? ""
            if !activo && texto.isEmpty { texto = "Abre CicloLima en el iPhone" }
            dist = m["dist"] as? String ?? ""
            eta = m["eta"] as? String ?? ""
            icono = m["icon"] as? String ?? "bicycle"
            carril = m["lane"] as? String ?? ""
            if activo { empezar() } else { parar() }
        case "giro":
            // izquierda: toques hacia abajo; derecha: hacia arriba. Aviso previo («En 200 metros…»): uno; al girar: dos
            let dir = m["dir"] as? String ?? "", pre = m["pre"] as? Bool ?? false
            let h: WKHapticType = dir == "izq" ? .directionDown : dir == "der" ? .directionUp : .notification
            WKInterfaceDevice.current().play(h)
            if !pre { DispatchQueue.main.asyncAfter(deadline: .now() + 0.45) { WKInterfaceDevice.current().play(h) } }
        case "pregunta":
            pregunta = m["q"] as? String
            preguntaId = m["id"] as? String ?? ""
            WKInterfaceDevice.current().play(.notification)
        case "aviso":
            mostrar(m["text"] as? String ?? "")
        default:
            break
        }
    }

    func session(_ session: WCSession, activationDidCompleteWith activationState: WCSessionActivationState, error: Error?) {
        let c = session.receivedApplicationContext
        DispatchQueue.main.async { if !c.isEmpty { self.recibir(c) } }
    }
    func session(_ session: WCSession, didReceiveMessage message: [String: Any]) {
        DispatchQueue.main.async { self.recibir(message) }
    }
    func session(_ session: WCSession, didReceiveApplicationContext applicationContext: [String: Any]) {
        DispatchQueue.main.async { self.recibir(applicationContext) }
    }
}

struct Vista: View {
    @EnvironmentObject var m: Reloj

    var body: some View {
        ScrollView {
            VStack(spacing: 8) {
                HStack(alignment: .top, spacing: 6) {
                    Image(systemName: m.icono).font(.title2)
                    VStack(alignment: .leading, spacing: 1) {
                        if !m.dist.isEmpty { Text(m.dist).font(.headline) }
                        Text(m.texto).font(.footnote).lineLimit(3)
                    }
                    Spacer(minLength: 0)
                }
                if !m.eta.isEmpty || !m.estado.isEmpty {
                    Text([m.eta, m.estado].filter { !$0.isEmpty }.joined(separator: " · "))
                        .font(.caption2).foregroundStyle(.secondary).frame(maxWidth: .infinity, alignment: .leading)
                }
                if let q = m.pregunta {
                    Text(q).font(.headline).multilineTextAlignment(.center)
                    HStack {
                        Button("Sí") { m.responder(true) }.tint(.red).dobleToque()
                        Button("No") { m.responder(false) }
                    }
                } else {
                    // principal (doble toque): lo contrario de lo que dice el mapa aquí
                    let hay = m.carril != "cy"
                    Button { m.marcar(hay ? "cy" : "st") } label: {
                        Label(hay ? "Aquí SÍ hay ciclovía" : "Aquí NO hay ciclovía", systemImage: hay ? "checkmark.circle" : "xmark.circle")
                            .frame(maxWidth: .infinity)
                    }
                    .tint(hay ? .green : .orange)
                    .dobleToque()
                    Button { m.marcar(hay ? "st" : "cy") } label: {
                        Text(hay ? "No hay ciclovía" : "Sí hay ciclovía").frame(maxWidth: .infinity)
                    }
                    .tint(hay ? .orange : .green)
                    Button { m.marcar("gradas") } label: {
                        Label("Hay gradas", systemImage: "figure.stairs").frame(maxWidth: .infinity)
                    }
                    .tint(.red)
                }
                if !m.aviso.isEmpty { Text(m.aviso).font(.caption).foregroundStyle(.green) }
                if !m.activo {
                    Text("Empieza un viaje en el iPhone: el reloj mide y te avisa los giros.")
                        .font(.caption2).foregroundStyle(.secondary).multilineTextAlignment(.center)
                }
            }
            .padding(.horizontal, 2)
        }
    }
}

extension View {
    /// doble toque (juntar índice y pulgar dos veces): watchOS 11, Series 9 o más nuevo
    @ViewBuilder func dobleToque() -> some View {
        if #available(watchOS 11.0, *) { self.handGestureShortcut(.primaryAction) } else { self }
    }
}
