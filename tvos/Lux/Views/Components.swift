import MapKit
import SwiftUI

struct RingGauge: View {
    let percent: Double?
    let label: String
    var size: CGFloat = 92
    var line: CGFloat = 10

    var body: some View {
        let value = min(max((percent ?? 0) / 100, 0), 1)
        ZStack {
            Circle()
                .stroke(LuxTheme.cardAlt, lineWidth: line)
            Circle()
                .trim(from: 0, to: value)
                .stroke(LuxTheme.gaugeColor(percent), style: StrokeStyle(lineWidth: line, lineCap: .round))
                .rotationEffect(.degrees(-90))
            VStack(spacing: 2) {
                Text(Formatters.percent(percent))
                    .font(.system(size: size * 0.22, weight: .bold, design: .rounded))
                    .foregroundStyle(LuxTheme.text)
                Text(label)
                    .font(.system(size: max(12, size * 0.12), weight: .semibold))
                    .foregroundStyle(LuxTheme.muted)
            }
        }
        .frame(width: size, height: size)
    }
}

struct DonutGauge: View {
    let percent: Double?
    let tint: Color
    var size: CGFloat = 120

    var body: some View {
        let value = min(max((percent ?? 0) / 100, 0), 1)
        ZStack {
            Circle()
                .stroke(LuxTheme.cardAlt, lineWidth: 14)
            Circle()
                .trim(from: 0, to: value)
                .stroke(tint, style: StrokeStyle(lineWidth: 14, lineCap: .round))
                .rotationEffect(.degrees(-90))
            Text(Formatters.percent(percent))
                .font(.system(size: 24, weight: .bold, design: .rounded))
                .foregroundStyle(LuxTheme.text)
        }
        .frame(width: size, height: size)
    }
}

struct LoadRings: View {
    let load1: Double?
    let load5: Double?
    let load15: Double?
    let cores: Double?

    var body: some View {
        let scale = max(cores ?? 1, 1)
        ZStack {
            ring(load15, scale: scale, inset: 0, color: LuxTheme.steal)
            ring(load5, scale: scale, inset: 16, color: LuxTheme.upload)
            ring(load1, scale: scale, inset: 32, color: LuxTheme.good)
            VStack(spacing: 2) {
                Text("LOAD")
                    .font(.system(size: 11, weight: .bold))
                    .foregroundStyle(LuxTheme.muted)
                Text(load1.map { String(format: "%.2f", $0) } ?? "n/a")
                    .font(.system(size: 16, weight: .bold, design: .rounded))
                    .foregroundStyle(LuxTheme.text)
            }
        }
        .frame(width: 140, height: 140)
    }

    private func ring(_ value: Double?, scale: Double, inset: CGFloat, color: Color) -> some View {
        let pct = min(max((value ?? 0) / scale, 0), 1)
        return Circle()
            .trim(from: 0, to: pct)
            .stroke(color, style: StrokeStyle(lineWidth: 8, lineCap: .round))
            .rotationEffect(.degrees(-90))
            .padding(inset)
            .background(
                Circle()
                    .stroke(LuxTheme.cardAlt, lineWidth: 8)
                    .padding(inset)
            )
    }
}

struct CoreDotMatrix: View {
    let cores: [HostCore]

    var body: some View {
        let columns = cores.count > 8 ? 2 : 1
        HStack(alignment: .top, spacing: 18) {
            ForEach(0..<columns, id: \.self) { column in
                VStack(alignment: .leading, spacing: 7) {
                    ForEach(coresInColumn(column, columns: columns)) { core in
                        coreRow(core)
                    }
                }
            }
        }
    }

    private func coresInColumn(_ column: Int, columns: Int) -> [HostCore] {
        guard !cores.isEmpty, columns > 0 else { return [] }
        let split = (cores.count + columns - 1) / columns
        let start = column * split
        let end = min(start + split, cores.count)
        guard start < end else { return [] }
        return Array(cores[start..<end])
    }

    private func coreRow(_ core: HostCore) -> some View {
        HStack(spacing: 5) {
            Text(core.id.replacingOccurrences(of: "cpu", with: ""))
                .font(.system(size: 12, weight: .semibold, design: .monospaced))
                .foregroundStyle(LuxTheme.muted)
                .frame(width: 20, alignment: .trailing)
            ForEach(0..<10, id: \.self) { index in
                Capsule()
                    .fill(index < filledDots(core.totalPct) ? LuxTheme.gaugeColor(core.totalPct) : LuxTheme.cardAlt)
                    .frame(width: 9, height: 18)
            }
            Text(Formatters.percent(core.totalPct))
                .font(.system(size: 12, weight: .medium, design: .monospaced))
                .foregroundStyle(LuxTheme.text)
                .frame(width: 40, alignment: .trailing)
        }
    }

    private func filledDots(_ percent: Double?) -> Int {
        Int(round(min(max((percent ?? 0) / 10, 0), 10)))
    }
}

struct MetricColumn: View {
    let title: String
    let value: String
    var color: Color = LuxTheme.good
    var valueSize: CGFloat = 20

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(title)
                .font(.system(size: max(13, valueSize * 0.52), weight: .semibold))
                .foregroundStyle(LuxTheme.muted)
            Text(value)
                .font(.system(size: valueSize, weight: .bold, design: .rounded))
                .foregroundStyle(color)
                .lineLimit(1)
        }
    }
}

struct SectionCard<Content: View>: View {
    let title: String
    @ViewBuilder var content: () -> Content

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(title)
                .font(.system(size: 16, weight: .bold))
                .foregroundStyle(LuxTheme.muted)
            content()
        }
        .padding(16)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .background(LuxTheme.card)
        .overlay(RoundedRectangle(cornerRadius: 16).stroke(LuxTheme.border, lineWidth: 1))
        .clipShape(RoundedRectangle(cornerRadius: 16))
    }
}

struct IpPill: View {
    let title: String
    let value: String
    @Environment(\.isFocused) private var focused

    var body: some View {
        Button(action: {}) {
            HStack(spacing: 8) {
                Text(title)
                    .font(.system(size: 14, weight: .bold))
                    .foregroundStyle(LuxTheme.muted)
                Text(value.isEmpty ? "n/a" : value)
                    .font(.system(size: 18, weight: .semibold, design: .monospaced))
                    .foregroundStyle(LuxTheme.text)
                    .blur(radius: focused ? 0 : 6)
            }
        }
        .buttonStyle(PillButtonStyle())
    }
}

struct StreamMapView: View {
    let streams: [StreamItem]
    var interactive: Bool = true

    var body: some View {
        let pins = streams.filter(\.hasCoordinate)
        Map(initialPosition: .region(region(for: pins))) {
            ForEach(pins) { stream in
                Marker(stream.title, coordinate: CLLocationCoordinate2D(latitude: stream.lat ?? 0, longitude: stream.longitude ?? 0))
            }
        }
        .mapStyle(.standard)
        .allowsHitTesting(interactive)
    }

    private func region(for pins: [StreamItem]) -> MKCoordinateRegion {
        guard let first = pins.first, let lat = first.lat, let lon = first.longitude else {
            return MKCoordinateRegion(center: CLLocationCoordinate2D(latitude: 54.0, longitude: -2.5), span: MKCoordinateSpan(latitudeDelta: 8, longitudeDelta: 8))
        }
        let lats = pins.compactMap(\.lat)
        let lons = pins.compactMap(\.longitude)
        let minLat = lats.min() ?? lat
        let maxLat = lats.max() ?? lat
        let minLon = lons.min() ?? lon
        let maxLon = lons.max() ?? lon
        return MKCoordinateRegion(
            center: CLLocationCoordinate2D(latitude: (minLat + maxLat) / 2, longitude: (minLon + maxLon) / 2),
            span: MKCoordinateSpan(latitudeDelta: max(1.2, (maxLat - minLat) * 1.6), longitudeDelta: max(1.2, (maxLon - minLon) * 1.6))
        )
    }
}

struct HourlyPoint: Identifiable {
    var hour: Int
    var queries: Double
    var blocked: Double
    var id: Int { hour }
}
