import SwiftUI
import WidgetKit
import ActivityKit

/// Pantalla de bloqueo y Dynamic Island de CicloLima (Actividad en vivo).
/// La app la inicia al tocar "Ir" o "Grabar" y la actualiza en cada giro (plugin Voz: liveStart/liveUpdate/liveEnd).

@main
struct CicloLimaWidgetBundle: WidgetBundle {
    var body: some Widget {
        CicloNavLiveActivity()
    }
}

// Colores del tramo (los mismos de la app)
private func laneColor(_ lane: String) -> Color {
    switch lane {
    case "cy": return Color(red: 0.20, green: 0.78, blue: 0.35)    // ciclovía
    case "st": return Color(red: 1.00, green: 0.62, blue: 0.04)    // pista
    case "walk": return Color(red: 0.69, green: 0.32, blue: 0.87)  // a pie
    case "rec": return Color(red: 1.00, green: 0.23, blue: 0.19)   // grabando
    default: return Color(red: 0.04, green: 0.52, blue: 1.00)
    }
}

private func laneLabel(_ lane: String) -> String {
    switch lane {
    case "cy": return "Ciclovía"
    case "st": return "Por la pista"
    case "walk": return "A pie"
    case "rec": return "Grabando"
    default: return ""
    }
}

/// Ícono del giro dentro de un cuadrado redondeado del color del tramo
private struct TurnTile: View {
    let icon: String
    let lane: String
    var size: CGFloat = 54
    var body: some View {
        ZStack {
            RoundedRectangle(cornerRadius: size * 0.28, style: .continuous)
                .fill(laneColor(lane))
            Image(systemName: icon)
                .font(.system(size: size * 0.52, weight: .bold))
                .foregroundColor(.white)
        }
        .frame(width: size, height: size)
    }
}

private struct LaneChip: View {
    let lane: String
    var body: some View {
        let label = laneLabel(lane)
        if !label.isEmpty {
            HStack(spacing: 4) {
                Circle().fill(laneColor(lane)).frame(width: 7, height: 7)
                Text(label).font(.caption2.weight(.semibold))
            }
            .padding(.horizontal, 8).padding(.vertical, 3)
            .background(Capsule().fill(Color.white.opacity(0.14)))
        }
    }
}

struct CicloNavLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: CicloNavAttributes.self) { ctx in
            // ---------- pantalla de bloqueo ----------
            let s = ctx.state
            VStack(alignment: .leading, spacing: 10) {
                HStack(alignment: .center, spacing: 14) {
                    TurnTile(icon: s.icon, lane: s.lane)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(s.dist)
                            .font(.system(size: 30, weight: .bold, design: .rounded))
                            .monospacedDigit()
                            .lineLimit(1).minimumScaleFactor(0.7)
                        Text(s.text)
                            .font(.system(size: 15, weight: .medium))
                            .foregroundColor(.white.opacity(0.85))
                            .lineLimit(2)
                    }
                    Spacer(minLength: 0)
                }
                HStack(spacing: 8) {
                    if !s.eta.isEmpty {
                        Text(s.lane == "rec" ? s.eta : "Llegas \(s.eta)")
                            .font(.subheadline.weight(.semibold)).monospacedDigit()
                    }
                    Text(s.remain).font(.subheadline).foregroundColor(.white.opacity(0.65)).monospacedDigit().lineLimit(1)
                    Spacer(minLength: 0)
                    if !s.batt.isEmpty {
                        Label(s.batt, systemImage: "battery.75").font(.caption.weight(.semibold)).labelStyle(.titleAndIcon)
                    }
                    LaneChip(lane: s.lane)
                }
            }
            .foregroundColor(.white)
            .padding(16)
            .activityBackgroundTint(Color(red: 0.07, green: 0.07, blue: 0.09))
            .activitySystemActionForegroundColor(.white)
        } dynamicIsland: { ctx in
            let s = ctx.state
            return DynamicIsland {
                // ---------- isla expandida (al mantenerla presionada) ----------
                DynamicIslandExpandedRegion(.leading) {
                    TurnTile(icon: s.icon, lane: s.lane, size: 46).padding(.leading, 4)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    Text(s.dist)
                        .font(.system(size: 26, weight: .bold, design: .rounded))
                        .monospacedDigit().lineLimit(1).minimumScaleFactor(0.6)
                        .padding(.trailing, 4)
                }
                DynamicIslandExpandedRegion(.center) {
                    Text(s.text).font(.system(size: 15, weight: .semibold)).lineLimit(2)
                        .multilineTextAlignment(.center)
                }
                DynamicIslandExpandedRegion(.bottom) {
                    HStack(spacing: 8) {
                        if !s.eta.isEmpty {
                            Text(s.lane == "rec" ? s.eta : "Llegas \(s.eta)").font(.caption.weight(.semibold)).monospacedDigit()
                        }
                        Text(s.remain).font(.caption).foregroundColor(.secondary).lineLimit(1)
                        Spacer(minLength: 0)
                        if !s.batt.isEmpty { Text("🔋 \(s.batt)").font(.caption.weight(.semibold)) }
                        LaneChip(lane: s.lane)
                    }
                    .padding(.horizontal, 4)
                }
            } compactLeading: {
                // ---------- isla compacta ----------
                Image(systemName: s.icon)
                    .font(.system(size: 15, weight: .bold))
                    .foregroundColor(laneColor(s.lane))
            } compactTrailing: {
                Text(s.dist)
                    .font(.system(size: 14, weight: .semibold, design: .rounded))
                    .monospacedDigit()
                    .foregroundColor(laneColor(s.lane))
            } minimal: {
                Image(systemName: s.icon)
                    .font(.system(size: 13, weight: .bold))
                    .foregroundColor(laneColor(s.lane))
            }
            .keylineTint(laneColor(s.lane))
        }
    }
}
