import Charts
import MapKit
import SwiftUI

struct RingGauge: View {
    let percent: Double?
    let label: String
    var size: CGFloat = 92
    var line: CGFloat = 10
    var tint: Color? = nil

    var body: some View {
        let value = min(max((percent ?? 0) / 100, 0), 1)
        let color = tint ?? LuxTheme.gaugeColor(percent)
        ZStack {
            Circle()
                .stroke(LuxTheme.cardAlt, lineWidth: line)
            Circle()
                .trim(from: 0, to: value)
                .stroke(color, style: StrokeStyle(lineWidth: line, lineCap: .round))
                .rotationEffect(.degrees(-90))
            VStack(spacing: 2) {
                Text(LuxFormat.percent(percent))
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

struct InlineRingGauge: View {
    let percent: Double?
    let title: String
    let subtitle: String
    var tint: Color
    var size: CGFloat = 78

    var body: some View {
        HStack(spacing: 12) {
            RingGauge(percent: percent, label: "", size: size, line: 8, tint: tint)
            VStack(alignment: .leading, spacing: 3) {
                Text(title)
                    .font(.system(size: 16, weight: .bold))
                    .foregroundStyle(LuxTheme.text)
                Text(subtitle)
                    .font(.system(size: 13, weight: .semibold))
                    .foregroundStyle(LuxTheme.muted)
                    .lineLimit(1)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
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
            Text(LuxFormat.percent(percent))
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
            ring(load5, scale: scale, inset: 16, color: LuxTheme.violet)
            ring(load1, scale: scale, inset: 32, color: LuxTheme.mint)
            VStack(spacing: 2) {
                Text("LOAD")
                    .font(.system(size: 11, weight: .bold))
                    .foregroundStyle(LuxTheme.muted)
                Text(LuxFormat.load(load1))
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
            Text(LuxFormat.percent(core.totalPct))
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
    var color: Color = LuxTheme.mint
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
        .padding(18)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .background(LuxTheme.card)
        .overlay(RoundedRectangle(cornerRadius: 16).stroke(LuxTheme.border, lineWidth: 1))
        .clipShape(RoundedRectangle(cornerRadius: 16))
    }
}

struct StatusPill: View {
    let text: String
    var tint: Color = LuxTheme.mint

    var body: some View {
        Text(text)
            .font(.system(size: 13, weight: .bold))
            .foregroundStyle(LuxTheme.canvas)
            .padding(.horizontal, 10)
            .padding(.vertical, 4)
            .background(tint)
            .clipShape(Capsule())
    }
}

struct SpecBadge: View {
    let symbol: String
    let label: String
    let value: String

    var body: some View {
        HStack(spacing: 10) {
            ZStack {
                Circle()
                    .fill(LuxTheme.cardAlt)
                    .frame(width: 36, height: 36)
                Image(systemName: symbol)
                    .font(.system(size: 15, weight: .semibold))
                    .foregroundStyle(LuxTheme.accent)
            }
            VStack(alignment: .leading, spacing: 2) {
                Text(label)
                    .font(.system(size: 12, weight: .semibold))
                    .foregroundStyle(LuxTheme.muted)
                Text(value)
                    .font(.system(size: 16, weight: .bold))
                    .foregroundStyle(LuxTheme.text)
                    .lineLimit(1)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

struct MiniSparkline: View {
    let values: [Double]
    var tint: Color = LuxTheme.accent

    var body: some View {
        Chart {
            ForEach(Array(values.enumerated()), id: \.offset) { index, value in
                LineMark(
                    x: .value("i", index),
                    y: .value("v", value),
                    series: .value("Series", "spark")
                )
                .interpolationMethod(.catmullRom)
                .foregroundStyle(tint)
            }
        }
        .chartXAxis(.hidden)
        .chartYAxis(.hidden)
        .chartLegend(.hidden)
    }
}

struct ChartPoint: Identifiable {
    var id: String
    var label: String
    var value: Double
    var series: String
}

struct AreaTrendChart: View {
    let title: String
    let metric: String
    var alert: String? = nil
    var warning: Bool = false
    let points: [ChartPoint]
    var secondary: [ChartPoint] = []
    var tint: Color = LuxTheme.accent
    var secondaryTint: Color = LuxTheme.mint

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Text(title)
                    .font(.system(size: 16, weight: .bold))
                    .foregroundStyle(LuxTheme.text)
                Spacer()
                if let alert {
                    StatusPill(text: alert, tint: warning ? LuxTheme.warn : LuxTheme.mint)
                } else {
                    Text(metric)
                        .font(.system(size: 14, weight: .semibold, design: .monospaced))
                        .foregroundStyle(LuxTheme.muted)
                }
            }
            Chart {
                ForEach(points) { point in
                    AreaMark(
                        x: .value("Time", point.label),
                        y: .value("Value", point.value),
                        series: .value("Series", seriesName(point, fallback: "primary"))
                    )
                    .foregroundStyle(
                        LinearGradient(
                            colors: [tint.opacity(0.38), tint.opacity(0.02)],
                            startPoint: .top,
                            endPoint: .bottom
                        )
                    )
                    LineMark(
                        x: .value("Time", point.label),
                        y: .value("Value", point.value),
                        series: .value("Series", seriesName(point, fallback: "primary"))
                    )
                    .interpolationMethod(.catmullRom)
                    .foregroundStyle(tint)
                    .lineStyle(StrokeStyle(lineWidth: 2.2))
                }
                ForEach(secondary) { point in
                    LineMark(
                        x: .value("Time", point.label),
                        y: .value("Value", point.value),
                        series: .value("Series", seriesName(point, fallback: "secondary"))
                    )
                    .interpolationMethod(.catmullRom)
                    .foregroundStyle(secondaryTint)
                    .lineStyle(StrokeStyle(lineWidth: 2.0))
                }
            }
            .chartXAxis(.hidden)
            .chartYAxis {
                AxisMarks(position: .leading, values: yMarks) { value in
                    AxisValueLabel {
                        if let number = value.as(Double.self) {
                            Text(LuxFormat.compactDecimal(number))
                                .font(.system(size: 11, weight: .semibold))
                                .foregroundStyle(LuxTheme.muted)
                        }
                    }
                }
            }
            .chartLegend(.hidden)
        }
    }

    private var yMarks: [Double] {
        let values = (points + secondary).map(\.value)
        guard let minValue = values.min(), let maxValue = values.max() else { return [0, 1] }
        if minValue == maxValue { return [minValue, maxValue + 1] }
        return [minValue, maxValue]
    }

    private func seriesName(_ point: ChartPoint, fallback: String) -> String {
        point.series.isEmpty ? fallback : point.series
    }
}

struct NamedBar: Identifiable {
    var name: String
    var value: Double
    var tint: Color
    var id: String { name }
}

struct HorizontalBreakdownChart: View {
    let title: String
    let rows: [NamedBar]
    var unitSuffix: String = ""

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(title)
                .font(.system(size: 16, weight: .bold))
                .foregroundStyle(LuxTheme.text)
            Chart(rows) { row in
                BarMark(
                    x: .value("Value", row.value),
                    y: .value("Name", row.name)
                )
                .foregroundStyle(row.tint)
                .cornerRadius(8)
            }
            .chartXAxis {
                AxisMarks(values: .automatic(desiredCount: 3)) { value in
                    AxisValueLabel {
                        if let number = value.as(Double.self) {
                            Text(LuxFormat.compactDecimal(number) + unitSuffix)
                                .font(.system(size: 11, weight: .semibold))
                                .foregroundStyle(LuxTheme.muted)
                        }
                    }
                }
            }
            .chartYAxis {
                AxisMarks { _ in
                    AxisValueLabel()
                        .font(.system(size: 12, weight: .semibold))
                        .foregroundStyle(LuxTheme.text)
                }
            }
            .chartLegend(.hidden)
        }
    }
}

struct VerticalUsageChart: View {
    let title: String
    let rangeLabel: String
    let points: [ChartPoint]
    var tint: Color = LuxTheme.mint

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Text(title)
                    .font(.system(size: 16, weight: .bold))
                    .foregroundStyle(LuxTheme.text)
                Spacer()
                Text(rangeLabel)
                    .font(.system(size: 13, weight: .semibold))
                    .foregroundStyle(LuxTheme.muted)
            }
            Chart(points) { point in
                BarMark(
                    x: .value("Time", point.label),
                    y: .value("Value", point.value)
                )
                .foregroundStyle(tint)
                .cornerRadius(8)
            }
            .chartXAxis(.hidden)
            .chartYAxis {
                AxisMarks(position: .leading, values: yMarks) { value in
                    AxisValueLabel {
                        if let number = value.as(Double.self) {
                            Text(LuxFormat.compactDecimal(number))
                                .font(.system(size: 11, weight: .semibold))
                                .foregroundStyle(LuxTheme.muted)
                        }
                    }
                }
            }
            .chartLegend(.hidden)
        }
    }

    private var yMarks: [Double] {
        let values = points.map(\.value)
        guard let minValue = values.min(), let maxValue = values.max() else { return [0, 1] }
        return [minValue, maxValue]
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

enum ChartSeries {
    static func history(_ points: [HistoryPoint], prefix: String) -> [ChartPoint] {
        points.enumerated().map { index, point in
            ChartPoint(id: "\(prefix)-\(index)", label: point.time ?? "\(index)", value: point.value, series: prefix)
        }
    }

    static func fallback(value: Double?, prefix: String, count: Int = 12) -> [ChartPoint] {
        let base = value ?? 0
        return (0..<count).map { index in
            ChartPoint(id: "\(prefix)-\(index)", label: "\(index)", value: base, series: prefix)
        }
    }

    static func positiveMetric(_ value: Double?) -> Double? {
        guard let value, value > 0 else { return nil }
        return value
    }

    static func failedSample(_ sample: SpeedSample) -> Bool {
        let status = sample.status.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        return status == "failed" || status == "fail" || status == "error"
    }

    static func speedSamples(_ history: [SpeedSample], series: String, value: (SpeedSample) -> Double?) -> [ChartPoint] {
        history.enumerated().compactMap { index, sample in
            guard !failedSample(sample), let plotted = positiveMetric(value(sample)) else { return nil }
            return ChartPoint(
                id: "\(series)-\(index)",
                label: sample.time ?? "\(index)",
                value: plotted,
                series: series
            )
        }
    }

    static func bitrateSamples(_ streams: [StreamItem], prefix: String) -> [ChartPoint] {
        streams.enumerated().compactMap { index, stream in
            guard let plotted = positiveMetric(stream.bitrateMbps) else { return nil }
            return ChartPoint(
                id: "\(prefix)-\(index)",
                label: stream.title,
                value: plotted,
                series: prefix
            )
        }
    }
}
