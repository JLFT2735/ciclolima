import Foundation
import HealthKit

/// Lee de la app Salud lo que midió el Apple Watch durante un viaje: pisos subidos, pasos, pulso y entrenamientos.
/// Sirve sin app propia en el reloj (con Apple ID gratis Sideloadly la quita): el reloj ya guarda todo en Salud.
/// Necesita el permiso com.apple.developer.healthkit (solo lo trae CicloLima-salud.ipa); sin él, avisa con un error.
final class Salud {
    static let shared = Salud()
    private let store = HKHealthStore()

    private var tipos: Set<HKObjectType> {
        var s: Set<HKObjectType> = [HKObjectType.workoutType()]
        for id in [HKQuantityTypeIdentifier.flightsClimbed, .stepCount, .heartRate] {
            if let t = HKObjectType.quantityType(forIdentifier: id) { s.insert(t) }
        }
        return s
    }

    /// ¿La firma con la que se instaló trae el permiso de Salud? (el perfil que puso Sideloadly en la app)
    /// nil = no se sabe (no hay perfil). Registro del 22-dic: con Apple ID gratis, al tocar el interruptor no pasaba nada.
    func permisoEnFirma() -> Bool? {
        guard let url = Bundle.main.url(forResource: "embedded", withExtension: "mobileprovision"),
              let d = try? Data(contentsOf: url) else { return nil }
        return String(decoding: d, as: UTF8.self).contains("com.apple.developer.healthkit")
    }

    func permiso(_ fin0: @escaping (Bool, String?) -> Void) {
        var listo = false
        let fin: (Bool, String?) -> Void = { ok, err in DispatchQueue.main.async { if !listo { listo = true; fin0(ok, err) } } }
        guard HKHealthStore.isHealthDataAvailable() else { fin(false, "Este equipo no tiene la app Salud"); return }
        if permisoEnFirma() == false { fin(false, "firma: la instalación no trae el permiso de Salud"); return }
        // si Salud no contesta, no se queda esperando para siempre
        DispatchQueue.main.asyncAfter(deadline: .now() + 12) { fin(false, "Salud no respondió") }
        store.requestAuthorization(toShare: nil, read: tipos) { ok, err in fin(ok && err == nil, err?.localizedDescription) }
    }

    /// [inicio ms, fin ms, valor, ¿del reloj?]
    func leer(desde: Date, hasta: Date, _ fin: @escaping ([String: Any]) -> Void) {
        let pred = HKQuery.predicateForSamples(withStart: desde, end: hasta, options: [])
        let orden = [NSSortDescriptor(key: HKSampleSortIdentifierStartDate, ascending: true)]
        var out: [String: Any] = [:]
        let g = DispatchGroup()
        let lista: [(String, HKQuantityTypeIdentifier, HKUnit)] = [
            ("pisos", .flightsClimbed, .count()),
            ("pasos", .stepCount, .count()),
            ("pulso", .heartRate, HKUnit.count().unitDivided(by: .minute()))
        ]
        let lock = NSLock()
        for (clave, id, unidad) in lista {
            guard let tipo = HKObjectType.quantityType(forIdentifier: id) else { continue }
            g.enter()
            let q = HKSampleQuery(sampleType: tipo, predicate: pred, limit: 2000, sortDescriptors: orden) { _, res, _ in
                let filas: [[Any]] = (res as? [HKQuantitySample] ?? []).map { s in
                    let reloj = s.device?.model == "Watch" || (s.sourceRevision.productType ?? "").hasPrefix("Watch")
                    return [s.startDate.timeIntervalSince1970 * 1000, s.endDate.timeIntervalSince1970 * 1000, s.quantity.doubleValue(for: unidad), reloj]
                }
                lock.lock(); out[clave] = filas; lock.unlock()
                g.leave()
            }
            store.execute(q)
        }
        g.enter()
        let wq = HKSampleQuery(sampleType: HKObjectType.workoutType(), predicate: pred, limit: 20, sortDescriptors: orden) { _, res, _ in
            let filas: [[Any]] = (res as? [HKWorkout] ?? []).map { w in
                [w.startDate.timeIntervalSince1970 * 1000, w.endDate.timeIntervalSince1970 * 1000, Int(w.workoutActivityType.rawValue)]
            }
            lock.lock(); out["entrenos"] = filas; lock.unlock()
            g.leave()
        }
        store.execute(wq)
        g.notify(queue: .main) { fin(out) }
    }
}
