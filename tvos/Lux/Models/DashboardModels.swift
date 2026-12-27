import Foundation

enum Decode {
    static func value<T: Decodable, K: CodingKey>(_ c: KeyedDecodingContainer<K>, _ key: K, _ fallback: T) -> T {
        (try? c.decodeIfPresent(T.self, forKey: key)) ?? fallback
    }
}

struct SourceStatus: Codable, Hashable {
    var id: String
    var name: String
    var enabled: Bool
    var status: String
    var message: String?
    var collectedAt: String?

    enum CodingKeys: String, CodingKey {
        case id, name, enabled, status, message, collectedAt
    }

    init(id: String = "", name: String = "", enabled: Bool = false, status: String = "unconfigured", message: String? = nil, collectedAt: String? = nil) {
        self.id = id
        self.name = name
        self.enabled = enabled
        self.status = status
        self.message = message
        self.collectedAt = collectedAt
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = Decode.value(c, .id, "")
        name = Decode.value(c, .name, "")
        enabled = Decode.value(c, .enabled, false)
        status = Decode.value(c, .status, "unconfigured")
        message = try? c.decodeIfPresent(String.self, forKey: .message)
        collectedAt = try? c.decodeIfPresent(String.self, forKey: .collectedAt)
    }
}

struct HistoryPoint: Codable, Hashable, Identifiable {
    var time: String?
    var value: Double
    var id: String { "\(time ?? "")-\(value)" }

    enum CodingKeys: String, CodingKey {
        case time, value
    }

    init(time: String? = nil, value: Double = 0) {
        self.time = time
        self.value = value
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        time = try? c.decodeIfPresent(String.self, forKey: .time)
        value = Decode.value(c, .value, 0)
    }
}

struct SpeedSample: Codable, Hashable, Identifiable {
    var idValue: String
    var time: String?
    var downloadMbps: Double?
    var uploadMbps: Double?
    var pingMs: Double?
    var jitterMs: Double?
    var lossPct: Double?
    var status: String
    var server: String
    var id: String { idValue }

    enum CodingKeys: String, CodingKey {
        case id, time, downloadMbps, uploadMbps, pingMs, jitterMs, lossPct, status, server
    }

    init(idValue: String = UUID().uuidString, time: String? = nil, downloadMbps: Double? = nil, uploadMbps: Double? = nil, pingMs: Double? = nil, jitterMs: Double? = nil, lossPct: Double? = nil, status: String = "completed", server: String = "") {
        self.idValue = idValue
        self.time = time
        self.downloadMbps = downloadMbps
        self.uploadMbps = uploadMbps
        self.pingMs = pingMs
        self.jitterMs = jitterMs
        self.lossPct = lossPct
        self.status = status
        self.server = server
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        if let n = try? c.decodeIfPresent(Int.self, forKey: .id) {
            idValue = String(n)
        } else {
            idValue = Decode.value(c, .id, UUID().uuidString)
        }
        time = try? c.decodeIfPresent(String.self, forKey: .time)
        downloadMbps = try? c.decodeIfPresent(Double.self, forKey: .downloadMbps)
        uploadMbps = try? c.decodeIfPresent(Double.self, forKey: .uploadMbps)
        pingMs = try? c.decodeIfPresent(Double.self, forKey: .pingMs)
        jitterMs = try? c.decodeIfPresent(Double.self, forKey: .jitterMs)
        lossPct = try? c.decodeIfPresent(Double.self, forKey: .lossPct)
        status = Decode.value(c, .status, "unknown")
        server = Decode.value(c, .server, "")
    }

    func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: CodingKeys.self)
        try c.encode(idValue, forKey: .id)
        try c.encodeIfPresent(time, forKey: .time)
        try c.encodeIfPresent(downloadMbps, forKey: .downloadMbps)
        try c.encodeIfPresent(uploadMbps, forKey: .uploadMbps)
        try c.encodeIfPresent(pingMs, forKey: .pingMs)
        try c.encodeIfPresent(jitterMs, forKey: .jitterMs)
        try c.encodeIfPresent(lossPct, forKey: .lossPct)
        try c.encode(status, forKey: .status)
        try c.encode(server, forKey: .server)
    }
}

struct SpeedtestInfo: Codable, Hashable {
    var downloadMbps: Double?
    var uploadMbps: Double?
    var pingMs: Double?
    var jitterMs: Double?
    var lossPct: Double?
    var status: String
    var testedAt: String?
    var server: String
    var history: [SpeedSample]
    var sparkline: [HistoryPoint]

    enum CodingKeys: String, CodingKey {
        case downloadMbps, uploadMbps, pingMs, jitterMs, lossPct, status, testedAt, server, history
        case sparkline
    }

    init(
        downloadMbps: Double? = nil,
        uploadMbps: Double? = nil,
        pingMs: Double? = nil,
        jitterMs: Double? = nil,
        lossPct: Double? = nil,
        status: String = "unconfigured",
        testedAt: String? = nil,
        server: String = "",
        history: [SpeedSample] = [],
        sparkline: [HistoryPoint] = []
    ) {
        self.downloadMbps = downloadMbps
        self.uploadMbps = uploadMbps
        self.pingMs = pingMs
        self.jitterMs = jitterMs
        self.lossPct = lossPct
        self.status = status
        self.testedAt = testedAt
        self.server = server
        self.history = history
        self.sparkline = sparkline
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        downloadMbps = try? c.decodeIfPresent(Double.self, forKey: .downloadMbps)
        uploadMbps = try? c.decodeIfPresent(Double.self, forKey: .uploadMbps)
        pingMs = try? c.decodeIfPresent(Double.self, forKey: .pingMs)
        jitterMs = try? c.decodeIfPresent(Double.self, forKey: .jitterMs)
        lossPct = try? c.decodeIfPresent(Double.self, forKey: .lossPct)
        status = Decode.value(c, .status, "unconfigured")
        testedAt = try? c.decodeIfPresent(String.self, forKey: .testedAt)
        server = Decode.value(c, .server, "")
        history = Decode.value(c, .history, [])
        sparkline = Decode.value(c, .sparkline, [])
    }
}

struct WanInfo: Codable, Hashable {
    var ip: String
    var publicIp: String
    var rxBytes: Double?
    var txBytes: Double?
    var rxBps: Double?
    var txBps: Double?
    var rxHistory: [HistoryPoint]
    var txHistory: [HistoryPoint]

    enum CodingKeys: String, CodingKey {
        case ip, publicIp, rxBytes, txBytes, rxBps, txBps, rxHistory, txHistory
    }

    init(ip: String = "", publicIp: String = "", rxBytes: Double? = nil, txBytes: Double? = nil, rxBps: Double? = nil, txBps: Double? = nil, rxHistory: [HistoryPoint] = [], txHistory: [HistoryPoint] = []) {
        self.ip = ip
        self.publicIp = publicIp
        self.rxBytes = rxBytes
        self.txBytes = txBytes
        self.rxBps = rxBps
        self.txBps = txBps
        self.rxHistory = rxHistory
        self.txHistory = txHistory
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        ip = Decode.value(c, .ip, Decode.value(c, .publicIp, ""))
        publicIp = Decode.value(c, .publicIp, ip)
        rxBytes = try? c.decodeIfPresent(Double.self, forKey: .rxBytes)
        txBytes = try? c.decodeIfPresent(Double.self, forKey: .txBytes)
        rxBps = try? c.decodeIfPresent(Double.self, forKey: .rxBps)
        txBps = try? c.decodeIfPresent(Double.self, forKey: .txBps)
        rxHistory = Decode.value(c, .rxHistory, [])
        txHistory = Decode.value(c, .txHistory, [])
    }
}

struct VpnInfo: Codable, Hashable {
    var ip: String
    var state: String
    var healthy: Bool

    enum CodingKeys: String, CodingKey {
        case ip, state, healthy
    }

    init(ip: String = "", state: String = "unknown", healthy: Bool = false) {
        self.ip = ip
        self.state = state
        self.healthy = healthy
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        ip = Decode.value(c, .ip, "")
        state = Decode.value(c, .state, "unknown")
        healthy = Decode.value(c, .healthy, false)
    }
}

struct NamedCount: Codable, Hashable, Identifiable {
    var name: String
    var count: Int
    var id: String { name }

    enum CodingKeys: String, CodingKey {
        case name, count
    }

    init(name: String = "", count: Int = 0) {
        self.name = name
        self.count = count
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        name = Decode.value(c, .name, "")
        count = Decode.value(c, .count, 0)
    }
}

struct AdGuardInfo: Codable, Hashable {
    var queries: Int
    var blocked: Int
    var allowed: Int
    var blockPercent: Double
    var blockRatePct: Double
    var avgProcessingMs: Double?
    var timeUnits: String
    var hourlyQueries: [Double]
    var hourlyBlocked: [Double]
    var topBlocked: [NamedCount]
    var topQueried: [NamedCount]
    var topClients: [NamedCount]
    var topUpstreams: [NamedCount]
    var topBlockedDomains: [NamedCount]
    var topQueriedDomains: [NamedCount]
    var topBlockedDomain: String

    enum CodingKeys: String, CodingKey {
        case queries, blocked, allowed, blockPercent, blockRatePct, avgProcessingMs, timeUnits, hourlyQueries
        case hourlyBlocked, topBlocked, topQueried, topClients, topUpstreams, topBlockedDomains, topQueriedDomains
        case topBlockedDomain
    }

    init(
        queries: Int = 0,
        blocked: Int = 0,
        allowed: Int = 0,
        blockPercent: Double = 0,
        blockRatePct: Double? = nil,
        avgProcessingMs: Double? = nil,
        timeUnits: String = "hours",
        hourlyQueries: [Double] = [],
        hourlyBlocked: [Double] = [],
        topBlocked: [NamedCount] = [],
        topQueried: [NamedCount] = [],
        topClients: [NamedCount] = [],
        topUpstreams: [NamedCount] = [],
        topBlockedDomains: [NamedCount] = [],
        topQueriedDomains: [NamedCount] = [],
        topBlockedDomain: String = ""
    ) {
        self.queries = queries
        self.blocked = blocked
        self.allowed = allowed
        self.blockPercent = blockPercent
        self.blockRatePct = blockRatePct ?? blockPercent
        self.avgProcessingMs = avgProcessingMs
        self.timeUnits = timeUnits
        self.hourlyQueries = hourlyQueries
        self.hourlyBlocked = hourlyBlocked
        self.topBlocked = topBlocked
        self.topQueried = topQueried
        self.topClients = topClients
        self.topUpstreams = topUpstreams
        self.topBlockedDomains = topBlockedDomains.isEmpty ? topBlocked : topBlockedDomains
        self.topQueriedDomains = topQueriedDomains.isEmpty ? topQueried : topQueriedDomains
        self.topBlockedDomain = topBlockedDomain
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        queries = Decode.value(c, .queries, 0)
        blocked = Decode.value(c, .blocked, 0)
        allowed = Decode.value(c, .allowed, 0)
        blockPercent = Decode.value(c, .blockPercent, Decode.value(c, .blockRatePct, 0))
        blockRatePct = Decode.value(c, .blockRatePct, blockPercent)
        avgProcessingMs = try? c.decodeIfPresent(Double.self, forKey: .avgProcessingMs)
        timeUnits = Decode.value(c, .timeUnits, "hours")
        hourlyQueries = Self.decodeSeries(c, .hourlyQueries)
        hourlyBlocked = Self.decodeSeries(c, .hourlyBlocked)
        topBlocked = Decode.value(c, .topBlocked, Decode.value(c, .topBlockedDomains, []))
        topQueried = Decode.value(c, .topQueried, Decode.value(c, .topQueriedDomains, []))
        topClients = Decode.value(c, .topClients, [])
        topUpstreams = Decode.value(c, .topUpstreams, [])
        topBlockedDomains = Decode.value(c, .topBlockedDomains, topBlocked)
        topQueriedDomains = Decode.value(c, .topQueriedDomains, topQueried)
        topBlockedDomain = Decode.value(c, .topBlockedDomain, topBlocked.first?.name ?? "")
    }

    private static func decodeSeries(_ c: KeyedDecodingContainer<CodingKeys>, _ key: CodingKeys) -> [Double] {
        if let values = try? c.decodeIfPresent([Double].self, forKey: key) { return values }
        if let values = try? c.decodeIfPresent([Int].self, forKey: key) { return values.map(Double.init) }
        return []
    }
}

struct HostCore: Codable, Hashable, Identifiable {
    var id: String
    var sysPct: Double?
    var userPct: Double?
    var iowaitPct: Double?
    var totalPct: Double?

    enum CodingKeys: String, CodingKey {
        case id, sysPct, userPct, iowaitPct, totalPct
    }

    init(id: String, sysPct: Double? = nil, userPct: Double? = nil, iowaitPct: Double? = nil, totalPct: Double? = nil) {
        self.id = id
        self.sysPct = sysPct
        self.userPct = userPct
        self.iowaitPct = iowaitPct
        self.totalPct = totalPct
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = Decode.value(c, .id, "cpu0")
        sysPct = try? c.decodeIfPresent(Double.self, forKey: .sysPct)
        userPct = try? c.decodeIfPresent(Double.self, forKey: .userPct)
        iowaitPct = try? c.decodeIfPresent(Double.self, forKey: .iowaitPct)
        totalPct = try? c.decodeIfPresent(Double.self, forKey: .totalPct)
    }
}

struct HostCpu: Codable, Hashable {
    var usagePercent: Double?
    var sysPct: Double?
    var userPct: Double?
    var iowaitPct: Double?
    var stealPct: Double?
    var idlePct: Double?
    var cores: [HostCore]
    var coreCount: Double?
    var uptimeSeconds: Double?
    var load1: Double?
    var load5: Double?
    var load15: Double?
    var tempC: Double?
    var time: String?

    enum CodingKeys: String, CodingKey {
        case usagePercent, sysPct, userPct, iowaitPct, stealPct, idlePct, cores, coreCount
        case uptimeSeconds, load1, load5, load15, tempC, time
    }

    init(
        usagePercent: Double? = nil,
        sysPct: Double? = nil,
        userPct: Double? = nil,
        iowaitPct: Double? = nil,
        stealPct: Double? = nil,
        idlePct: Double? = nil,
        cores: [HostCore] = [],
        coreCount: Double? = nil,
        uptimeSeconds: Double? = nil,
        load1: Double? = nil,
        load5: Double? = nil,
        load15: Double? = nil,
        tempC: Double? = nil,
        time: String? = nil
    ) {
        self.usagePercent = usagePercent
        self.sysPct = sysPct
        self.userPct = userPct
        self.iowaitPct = iowaitPct
        self.stealPct = stealPct
        self.idlePct = idlePct
        self.cores = cores
        self.coreCount = coreCount
        self.uptimeSeconds = uptimeSeconds
        self.load1 = load1
        self.load5 = load5
        self.load15 = load15
        self.tempC = tempC
        self.time = time
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        usagePercent = try? c.decodeIfPresent(Double.self, forKey: .usagePercent)
        sysPct = try? c.decodeIfPresent(Double.self, forKey: .sysPct)
        userPct = try? c.decodeIfPresent(Double.self, forKey: .userPct)
        iowaitPct = try? c.decodeIfPresent(Double.self, forKey: .iowaitPct)
        stealPct = try? c.decodeIfPresent(Double.self, forKey: .stealPct)
        idlePct = try? c.decodeIfPresent(Double.self, forKey: .idlePct)
        cores = Decode.value(c, .cores, [])
        coreCount = try? c.decodeIfPresent(Double.self, forKey: .coreCount)
        uptimeSeconds = try? c.decodeIfPresent(Double.self, forKey: .uptimeSeconds)
        load1 = try? c.decodeIfPresent(Double.self, forKey: .load1)
        load5 = try? c.decodeIfPresent(Double.self, forKey: .load5)
        load15 = try? c.decodeIfPresent(Double.self, forKey: .load15)
        tempC = try? c.decodeIfPresent(Double.self, forKey: .tempC)
        time = try? c.decodeIfPresent(String.self, forKey: .time)
    }
}

struct HostMem: Codable, Hashable {
    var usedPercent: Double?
    var used: Double?
    var total: Double?
    var available: Double?
    var freeBytes: Double?
    var usedBytes: Double?
    var cachedBytes: Double?
    var totalBytes: Double?
    var usedPct: Double?
    var swapUsedBytes: Double?
    var swapTotalBytes: Double?
    var swapPercent: Double?
    var time: String?

    enum CodingKeys: String, CodingKey {
        case usedPercent, used, total, available, freeBytes, usedBytes, cachedBytes, totalBytes
        case usedPct, swapUsedBytes, swapTotalBytes, swapPercent, time
    }

    init(
        usedPercent: Double? = nil,
        used: Double? = nil,
        total: Double? = nil,
        available: Double? = nil,
        freeBytes: Double? = nil,
        usedBytes: Double? = nil,
        cachedBytes: Double? = nil,
        totalBytes: Double? = nil,
        usedPct: Double? = nil,
        swapUsedBytes: Double? = nil,
        swapTotalBytes: Double? = nil,
        swapPercent: Double? = nil,
        time: String? = nil
    ) {
        self.usedPercent = usedPercent
        self.used = used
        self.total = total
        self.available = available
        self.freeBytes = freeBytes
        self.usedBytes = usedBytes
        self.cachedBytes = cachedBytes
        self.totalBytes = totalBytes
        self.usedPct = usedPct
        self.swapUsedBytes = swapUsedBytes
        self.swapTotalBytes = swapTotalBytes
        self.swapPercent = swapPercent
        self.time = time
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        usedPercent = try? c.decodeIfPresent(Double.self, forKey: .usedPercent)
        used = try? c.decodeIfPresent(Double.self, forKey: .used)
        total = try? c.decodeIfPresent(Double.self, forKey: .total)
        available = try? c.decodeIfPresent(Double.self, forKey: .available)
        freeBytes = (try? c.decodeIfPresent(Double.self, forKey: .freeBytes)) ?? available
        usedBytes = (try? c.decodeIfPresent(Double.self, forKey: .usedBytes)) ?? used
        cachedBytes = try? c.decodeIfPresent(Double.self, forKey: .cachedBytes)
        totalBytes = (try? c.decodeIfPresent(Double.self, forKey: .totalBytes)) ?? total
        usedPct = (try? c.decodeIfPresent(Double.self, forKey: .usedPct)) ?? usedPercent
        swapUsedBytes = try? c.decodeIfPresent(Double.self, forKey: .swapUsedBytes)
        swapTotalBytes = try? c.decodeIfPresent(Double.self, forKey: .swapTotalBytes)
        swapPercent = try? c.decodeIfPresent(Double.self, forKey: .swapPercent)
        time = try? c.decodeIfPresent(String.self, forKey: .time)
    }
}

struct HostSystem: Codable, Hashable {
    var load1: Double?
    var load5: Double?
    var load15: Double?
    var uptime: Double?
    var nCpus: Double?
    var time: String?

    enum CodingKeys: String, CodingKey {
        case load1, load5, load15, uptime, nCpus, time
    }

    init(load1: Double? = nil, load5: Double? = nil, load15: Double? = nil, uptime: Double? = nil, nCpus: Double? = nil, time: String? = nil) {
        self.load1 = load1
        self.load5 = load5
        self.load15 = load15
        self.uptime = uptime
        self.nCpus = nCpus
        self.time = time
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        load1 = try? c.decodeIfPresent(Double.self, forKey: .load1)
        load5 = try? c.decodeIfPresent(Double.self, forKey: .load5)
        load15 = try? c.decodeIfPresent(Double.self, forKey: .load15)
        uptime = try? c.decodeIfPresent(Double.self, forKey: .uptime)
        nCpus = try? c.decodeIfPresent(Double.self, forKey: .nCpus)
        time = try? c.decodeIfPresent(String.self, forKey: .time)
    }
}

struct HostNetwork: Codable, Hashable {
    var interfaceName: String
    var rxBps: Double?
    var txBps: Double?
    var rxTotalBytes: Double?
    var txTotalBytes: Double?
    var retransPct: Double?
    var tcpActive: Double?
    var tcpPassive: Double?
    var tcpFails: Double?
    var rxHistory: [HistoryPoint]
    var txHistory: [HistoryPoint]

    enum CodingKeys: String, CodingKey {
        case interfaceName = "interface"
        case rxBps, txBps, rxTotalBytes, txTotalBytes, retransPct, tcpActive, tcpPassive, tcpFails
        case rxHistory, txHistory
    }

    init(
        interfaceName: String = "eth0",
        rxBps: Double? = nil,
        txBps: Double? = nil,
        rxTotalBytes: Double? = nil,
        txTotalBytes: Double? = nil,
        retransPct: Double? = nil,
        tcpActive: Double? = nil,
        tcpPassive: Double? = nil,
        tcpFails: Double? = nil,
        rxHistory: [HistoryPoint] = [],
        txHistory: [HistoryPoint] = []
    ) {
        self.interfaceName = interfaceName
        self.rxBps = rxBps
        self.txBps = txBps
        self.rxTotalBytes = rxTotalBytes
        self.txTotalBytes = txTotalBytes
        self.retransPct = retransPct
        self.tcpActive = tcpActive
        self.tcpPassive = tcpPassive
        self.tcpFails = tcpFails
        self.rxHistory = rxHistory
        self.txHistory = txHistory
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        interfaceName = Decode.value(c, .interfaceName, "eth0")
        rxBps = try? c.decodeIfPresent(Double.self, forKey: .rxBps)
        txBps = try? c.decodeIfPresent(Double.self, forKey: .txBps)
        rxTotalBytes = try? c.decodeIfPresent(Double.self, forKey: .rxTotalBytes)
        txTotalBytes = try? c.decodeIfPresent(Double.self, forKey: .txTotalBytes)
        retransPct = try? c.decodeIfPresent(Double.self, forKey: .retransPct)
        tcpActive = try? c.decodeIfPresent(Double.self, forKey: .tcpActive)
        tcpPassive = try? c.decodeIfPresent(Double.self, forKey: .tcpPassive)
        tcpFails = try? c.decodeIfPresent(Double.self, forKey: .tcpFails)
        rxHistory = Decode.value(c, .rxHistory, [])
        txHistory = Decode.value(c, .txHistory, [])
    }
}

struct HostDiskIo: Codable, Hashable {
    var readBps: Double?
    var writeBps: Double?
    var readTotalBytes: Double?
    var writeTotalBytes: Double?

    enum CodingKeys: String, CodingKey {
        case readBps, writeBps, readTotalBytes, writeTotalBytes
    }

    init(readBps: Double? = nil, writeBps: Double? = nil, readTotalBytes: Double? = nil, writeTotalBytes: Double? = nil) {
        self.readBps = readBps
        self.writeBps = writeBps
        self.readTotalBytes = readTotalBytes
        self.writeTotalBytes = writeTotalBytes
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        readBps = try? c.decodeIfPresent(Double.self, forKey: .readBps)
        writeBps = try? c.decodeIfPresent(Double.self, forKey: .writeBps)
        readTotalBytes = try? c.decodeIfPresent(Double.self, forKey: .readTotalBytes)
        writeTotalBytes = try? c.decodeIfPresent(Double.self, forKey: .writeTotalBytes)
    }
}

struct HostInfo: Codable, Hashable, Identifiable {
    var host: String
    var online: Bool
    var cpu: HostCpu?
    var mem: HostMem?
    var system: HostSystem?
    var network: HostNetwork?
    var diskIo: HostDiskIo?
    var cpuPercent: Double?
    var memPercent: Double?
    var uptimeSeconds: Double?
    var load1: Double?
    var load5: Double?
    var load15: Double?
    var tempC: Double?
    var coreCount: Double?
    var cpuHistory: [HistoryPoint]
    var memHistory: [HistoryPoint]
    var rxHistory: [HistoryPoint]
    var txHistory: [HistoryPoint]
    var diskPercent: Double?
    var diskUsedBytes: Double?
    var diskTotalBytes: Double?
    var diskPath: String
    var lanClientCount: Int
    var id: String { host }

    enum CodingKeys: String, CodingKey {
        case host, online, cpu, mem, system, network, diskIo, cpuPercent, memPercent, uptimeSeconds
        case load1, load5, load15, tempC, coreCount, cpuHistory, memHistory
        case rxHistory, txHistory, diskPercent, diskUsedBytes, diskTotalBytes, diskPath, lanClientCount
    }

    init(
        host: String,
        online: Bool = false,
        cpu: HostCpu? = nil,
        mem: HostMem? = nil,
        system: HostSystem? = nil,
        network: HostNetwork? = nil,
        diskIo: HostDiskIo? = nil,
        cpuPercent: Double? = nil,
        memPercent: Double? = nil,
        uptimeSeconds: Double? = nil,
        load1: Double? = nil,
        load5: Double? = nil,
        load15: Double? = nil,
        tempC: Double? = nil,
        coreCount: Double? = nil,
        cpuHistory: [HistoryPoint] = [],
        memHistory: [HistoryPoint] = [],
        rxHistory: [HistoryPoint] = [],
        txHistory: [HistoryPoint] = [],
        diskPercent: Double? = nil,
        diskUsedBytes: Double? = nil,
        diskTotalBytes: Double? = nil,
        diskPath: String = "",
        lanClientCount: Int = 0
    ) {
        self.host = host
        self.online = online
        self.cpu = cpu
        self.mem = mem
        self.system = system
        self.network = network
        self.diskIo = diskIo
        self.cpuPercent = cpuPercent
        self.memPercent = memPercent
        self.uptimeSeconds = uptimeSeconds
        self.load1 = load1
        self.load5 = load5
        self.load15 = load15
        self.tempC = tempC
        self.coreCount = coreCount
        self.cpuHistory = cpuHistory
        self.memHistory = memHistory
        self.rxHistory = rxHistory.isEmpty ? (network?.rxHistory ?? []) : rxHistory
        self.txHistory = txHistory.isEmpty ? (network?.txHistory ?? []) : txHistory
        self.diskPercent = diskPercent
        self.diskUsedBytes = diskUsedBytes
        self.diskTotalBytes = diskTotalBytes
        self.diskPath = diskPath
        self.lanClientCount = lanClientCount
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        host = Decode.value(c, .host, "unknown")
        online = Decode.value(c, .online, false)
        cpu = try? c.decodeIfPresent(HostCpu.self, forKey: .cpu)
        mem = try? c.decodeIfPresent(HostMem.self, forKey: .mem)
        system = try? c.decodeIfPresent(HostSystem.self, forKey: .system)
        network = try? c.decodeIfPresent(HostNetwork.self, forKey: .network)
        diskIo = try? c.decodeIfPresent(HostDiskIo.self, forKey: .diskIo)
        cpuPercent = (try? c.decodeIfPresent(Double.self, forKey: .cpuPercent)) ?? cpu?.usagePercent
        memPercent = (try? c.decodeIfPresent(Double.self, forKey: .memPercent)) ?? mem?.usedPct ?? mem?.usedPercent
        uptimeSeconds = (try? c.decodeIfPresent(Double.self, forKey: .uptimeSeconds)) ?? cpu?.uptimeSeconds ?? system?.uptime
        load1 = (try? c.decodeIfPresent(Double.self, forKey: .load1)) ?? cpu?.load1 ?? system?.load1
        load5 = (try? c.decodeIfPresent(Double.self, forKey: .load5)) ?? cpu?.load5 ?? system?.load5
        load15 = (try? c.decodeIfPresent(Double.self, forKey: .load15)) ?? cpu?.load15 ?? system?.load15
        tempC = (try? c.decodeIfPresent(Double.self, forKey: .tempC)) ?? cpu?.tempC
        coreCount = (try? c.decodeIfPresent(Double.self, forKey: .coreCount)) ?? cpu?.coreCount ?? system?.nCpus
        cpuHistory = Decode.value(c, .cpuHistory, [])
        memHistory = Decode.value(c, .memHistory, [])
        rxHistory = Decode.value(c, .rxHistory, network?.rxHistory ?? [])
        txHistory = Decode.value(c, .txHistory, network?.txHistory ?? [])
        diskPercent = try? c.decodeIfPresent(Double.self, forKey: .diskPercent)
        diskUsedBytes = try? c.decodeIfPresent(Double.self, forKey: .diskUsedBytes)
        diskTotalBytes = try? c.decodeIfPresent(Double.self, forKey: .diskTotalBytes)
        diskPath = Decode.value(c, .diskPath, "")
        lanClientCount = Decode.value(c, .lanClientCount, 0)
        if !online {
            online = cpu != nil || mem != nil || system != nil || network != nil || uptimeSeconds != nil
        }
    }
}

struct XyAlert: Codable, Hashable, Identifiable {
    var id: String
    var title: String
    var message: String
    var severity: String
    var host: String
    var active: Bool

    enum CodingKeys: String, CodingKey {
        case id, title, message, severity, host, active
    }

    init(id: String, title: String, message: String = "", severity: String = "warning", host: String = "", active: Bool = true) {
        self.id = id
        self.title = title
        self.message = message
        self.severity = severity
        self.host = host
        self.active = active
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = Decode.value(c, .id, UUID().uuidString)
        title = Decode.value(c, .title, "Alert")
        message = Decode.value(c, .message, "")
        severity = Decode.value(c, .severity, "warning")
        host = Decode.value(c, .host, "")
        active = Decode.value(c, .active, true)
    }
}

struct XyServer: Codable, Hashable, Identifiable {
    var id: String
    var hostname: String
    var ip: String

    enum CodingKeys: String, CodingKey {
        case id, hostname, ip
    }

    init(id: String, hostname: String, ip: String = "") {
        self.id = id
        self.hostname = hostname
        self.ip = ip
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = Decode.value(c, .id, UUID().uuidString)
        hostname = Decode.value(c, .hostname, "")
        ip = Decode.value(c, .ip, "")
    }
}

struct XyOpsInfo: Codable, Hashable {
    var alerts: [XyAlert]
    var activeCount: Int
    var servers: [XyServer]

    enum CodingKeys: String, CodingKey {
        case alerts, activeCount, servers
    }

    init(alerts: [XyAlert] = [], activeCount: Int = 0, servers: [XyServer] = []) {
        self.alerts = alerts
        self.activeCount = activeCount
        self.servers = servers
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        alerts = Decode.value(c, .alerts, [])
        activeCount = Decode.value(c, .activeCount, alerts.filter(\.active).count)
        servers = Decode.value(c, .servers, [])
    }
}

struct StreamItem: Codable, Hashable, Identifiable {
    var id: String
    var user: String
    var title: String
    var client: String
    var playback: String
    var bitrateMbps: Double?
    var progressPercent: Double?
    var lat: Double?
    var lon: Double?
    var lng: Double?
    var status: String
    var city: String
    var country: String
    var recent: Bool

    var hasCoordinate: Bool { lat != nil && (lon != nil || lng != nil) }
    var longitude: Double? { lng ?? lon }

    enum CodingKeys: String, CodingKey {
        case id, user, title, client, playback, bitrateMbps, progressPercent, lat, lon, lng, status
        case city, country, recent
    }

    init(
        id: String,
        user: String,
        title: String,
        client: String,
        playback: String,
        bitrateMbps: Double? = nil,
        progressPercent: Double? = nil,
        lat: Double? = nil,
        lon: Double? = nil,
        lng: Double? = nil,
        status: String = "",
        city: String = "",
        country: String = "",
        recent: Bool = false
    ) {
        self.id = id
        self.user = user
        self.title = title
        self.client = client
        self.playback = playback
        self.bitrateMbps = bitrateMbps
        self.progressPercent = progressPercent
        self.lat = lat
        self.lon = lon
        self.lng = lng ?? lon
        self.status = status.isEmpty ? playback : status
        self.city = city
        self.country = country
        self.recent = recent
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = Decode.value(c, .id, UUID().uuidString)
        user = Decode.value(c, .user, "Unknown")
        title = Decode.value(c, .title, "Untitled")
        client = Decode.value(c, .client, "Unknown")
        playback = Decode.value(c, .playback, "playing")
        bitrateMbps = try? c.decodeIfPresent(Double.self, forKey: .bitrateMbps)
        progressPercent = try? c.decodeIfPresent(Double.self, forKey: .progressPercent)
        lat = try? c.decodeIfPresent(Double.self, forKey: .lat)
        lon = try? c.decodeIfPresent(Double.self, forKey: .lon)
        lng = (try? c.decodeIfPresent(Double.self, forKey: .lng)) ?? lon
        status = Decode.value(c, .status, playback)
        city = Decode.value(c, .city, "")
        country = Decode.value(c, .country, "")
        recent = Decode.value(c, .recent, false)
    }
}

struct PlexUserStat: Codable, Hashable, Identifiable {
    var name: String
    var plays: Int
    var duration: Double
    var id: String { name }

    enum CodingKeys: String, CodingKey {
        case name, plays, duration
    }

    init(name: String, plays: Int = 0, duration: Double = 0) {
        self.name = name
        self.plays = plays
        self.duration = duration
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        name = Decode.value(c, .name, "Unknown")
        plays = Decode.value(c, .plays, 0)
        duration = Decode.value(c, .duration, 0)
    }
}

struct StreamsInfo: Codable, Hashable {
    var activeCount: Int
    var totalMbps: Double
    var active: [StreamItem]
    var recent: [StreamItem]
    var users: [PlexUserStat]

    enum CodingKeys: String, CodingKey {
        case activeCount, totalMbps, active, recent, users
    }

    init(activeCount: Int = 0, totalMbps: Double = 0, active: [StreamItem] = [], recent: [StreamItem] = [], users: [PlexUserStat] = []) {
        self.activeCount = activeCount
        self.totalMbps = totalMbps
        self.active = active
        self.recent = recent
        self.users = users
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        active = Decode.value(c, .active, [])
        recent = Decode.value(c, .recent, [])
        activeCount = Decode.value(c, .activeCount, active.count)
        totalMbps = Decode.value(c, .totalMbps, active.compactMap(\.bitrateMbps).reduce(0, +))
        users = Decode.value(c, .users, [])
    }
}

struct QueueItem: Codable, Hashable, Identifiable {
    var title: String
    var status: String
    var id: String { "\(title)-\(status)" }

    enum CodingKeys: String, CodingKey {
        case title, status
    }

    init(title: String, status: String = "") {
        self.title = title
        self.status = status
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        title = Decode.value(c, .title, "")
        status = Decode.value(c, .status, "")
    }
}

struct SabDownload: Codable, Hashable, Identifiable {
    var title: String
    var status: String
    var size: String
    var timeleft: String
    var percentage: Double?
    var id: String { "\(title)-\(status)" }

    enum CodingKeys: String, CodingKey {
        case title, status, size, timeleft, percentage
    }

    init(title: String, status: String = "", size: String = "", timeleft: String = "", percentage: Double? = nil) {
        self.title = title
        self.status = status
        self.size = size
        self.timeleft = timeleft
        self.percentage = percentage
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        title = Decode.value(c, .title, "Download")
        status = Decode.value(c, .status, "")
        size = Decode.value(c, .size, "")
        timeleft = Decode.value(c, .timeleft, "")
        percentage = try? c.decodeIfPresent(Double.self, forKey: .percentage)
    }
}

struct SabnzbdInfo: Codable, Hashable {
    var status: String
    var speed: String
    var queueCount: Int
    var remaining: String
    var paused: Bool
    var downloads: [SabDownload]
    var daySize: String
    var weekSize: String
    var monthSize: String
    var totalSize: String
    var diskspace1: Double?
    var diskspaceGb: Double?

    enum CodingKeys: String, CodingKey {
        case status, speed, queueCount, remaining, paused, downloads
        case daySize, weekSize, monthSize, totalSize, diskspace1, diskspaceGb
    }

    init(
        status: String = "unconfigured",
        speed: String = "",
        queueCount: Int = 0,
        remaining: String = "",
        paused: Bool = false,
        downloads: [SabDownload] = [],
        daySize: String = "",
        weekSize: String = "",
        monthSize: String = "",
        totalSize: String = "",
        diskspace1: Double? = nil,
        diskspaceGb: Double? = nil
    ) {
        self.status = status
        self.speed = speed
        self.queueCount = queueCount
        self.remaining = remaining
        self.paused = paused
        self.downloads = downloads
        self.daySize = daySize
        self.weekSize = weekSize
        self.monthSize = monthSize
        self.totalSize = totalSize
        self.diskspace1 = diskspace1
        self.diskspaceGb = diskspaceGb ?? diskspace1
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        status = Decode.value(c, .status, "unconfigured")
        speed = Decode.value(c, .speed, "")
        queueCount = Decode.value(c, .queueCount, 0)
        remaining = Decode.value(c, .remaining, "")
        paused = Decode.value(c, .paused, false)
        downloads = Decode.value(c, .downloads, [])
        daySize = Decode.value(c, .daySize, "")
        weekSize = Decode.value(c, .weekSize, "")
        monthSize = Decode.value(c, .monthSize, "")
        totalSize = Decode.value(c, .totalSize, "")
        diskspace1 = try? c.decodeIfPresent(Double.self, forKey: .diskspace1)
        diskspaceGb = (try? c.decodeIfPresent(Double.self, forKey: .diskspaceGb)) ?? diskspace1
    }
}

struct TdarrInfo: Codable, Hashable {
    var status: String
    var queue: Int
    var transcoding: Int
    var workers: Int
    var fps: Double?

    enum CodingKeys: String, CodingKey {
        case status, queue, transcoding, workers, fps
    }

    init(status: String = "unconfigured", queue: Int = 0, transcoding: Int = 0, workers: Int = 0, fps: Double? = nil) {
        self.status = status
        self.queue = queue
        self.transcoding = transcoding
        self.workers = workers
        self.fps = fps
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        status = Decode.value(c, .status, "unconfigured")
        queue = Decode.value(c, .queue, 0)
        transcoding = Decode.value(c, .transcoding, 0)
        workers = Decode.value(c, .workers, transcoding)
        fps = try? c.decodeIfPresent(Double.self, forKey: .fps)
    }
}

struct SeerrRequest: Codable, Hashable, Identifiable {
    var idValue: String
    var title: String
    var mediaType: String
    var requestedBy: String
    var status: String
    var requestedAt: String?
    var createdAt: String?
    var id: String { idValue.isEmpty ? "\(title)-\(requestedBy)" : idValue }

    enum CodingKeys: String, CodingKey {
        case id, title, mediaType, requestedBy, status, requestedAt, createdAt
    }

    init(idValue: String, title: String, mediaType: String, requestedBy: String, status: String, requestedAt: String? = nil, createdAt: String? = nil) {
        self.idValue = idValue
        self.title = title
        self.mediaType = mediaType
        self.requestedBy = requestedBy
        self.status = status
        self.requestedAt = requestedAt ?? createdAt
        self.createdAt = createdAt ?? requestedAt
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        if let n = try? c.decodeIfPresent(Int.self, forKey: .id) {
            idValue = String(n)
        } else {
            idValue = Decode.value(c, .id, "")
        }
        title = Decode.value(c, .title, "Untitled")
        mediaType = Decode.value(c, .mediaType, "movie")
        requestedBy = Decode.value(c, .requestedBy, "Unknown")
        status = Decode.value(c, .status, "pending")
        requestedAt = try? c.decodeIfPresent(String.self, forKey: .requestedAt)
        createdAt = (try? c.decodeIfPresent(String.self, forKey: .createdAt)) ?? requestedAt
        if requestedAt == nil { requestedAt = createdAt }
    }

    func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: CodingKeys.self)
        try c.encode(idValue, forKey: .id)
        try c.encode(title, forKey: .title)
        try c.encode(mediaType, forKey: .mediaType)
        try c.encode(requestedBy, forKey: .requestedBy)
        try c.encode(status, forKey: .status)
        try c.encodeIfPresent(requestedAt, forKey: .requestedAt)
        try c.encodeIfPresent(createdAt, forKey: .createdAt)
    }
}

struct SeerrInfo: Codable, Hashable {
    var pending: Int
    var approved: Int
    var processing: Int
    var available: Int
    var total: Int
    var movie: Int
    var tv: Int
    var requests: [SeerrRequest]
    var pendingRequests: [SeerrRequest]

    enum CodingKeys: String, CodingKey {
        case pending, approved, processing, available, total, movie, tv, requests, pendingRequests
    }

    init(pending: Int = 0, approved: Int = 0, processing: Int = 0, available: Int = 0, total: Int = 0, movie: Int = 0, tv: Int = 0, requests: [SeerrRequest] = [], pendingRequests: [SeerrRequest] = []) {
        self.pending = pending
        self.approved = approved
        self.processing = processing
        self.available = available
        self.total = total
        self.movie = movie
        self.tv = tv
        self.requests = requests
        self.pendingRequests = pendingRequests
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        pending = Decode.value(c, .pending, 0)
        approved = Decode.value(c, .approved, 0)
        processing = Decode.value(c, .processing, 0)
        available = Decode.value(c, .available, 0)
        total = Decode.value(c, .total, 0)
        movie = Decode.value(c, .movie, 0)
        tv = Decode.value(c, .tv, 0)
        requests = Decode.value(c, .requests, [])
        pendingRequests = Decode.value(c, .pendingRequests, requests.filter { $0.status == "pending" })
    }
}

struct UpcomingItem: Codable, Hashable, Identifiable {
    var title: String
    var mediaType: String
    var date: String
    var subtitle: String
    var id: String { "\(mediaType)-\(title)-\(date)" }

    enum CodingKeys: String, CodingKey {
        case title, mediaType, date, subtitle
    }

    init(title: String, mediaType: String = "tv", date: String = "", subtitle: String = "") {
        self.title = title
        self.mediaType = mediaType
        self.date = date
        self.subtitle = subtitle
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        title = Decode.value(c, .title, "Untitled")
        mediaType = Decode.value(c, .mediaType, "tv")
        date = Decode.value(c, .date, "")
        subtitle = Decode.value(c, .subtitle, "")
    }
}

struct ArrInfo: Codable, Hashable {
    var queueCount: Int
    var items: [QueueItem]
    var seriesCount: Int
    var episodeFileCount: Int
    var movieCount: Int
    var sizeOnDiskBytes: Double?
    var upcoming: [UpcomingItem]

    enum CodingKeys: String, CodingKey {
        case queueCount, items, seriesCount, episodeFileCount, movieCount, sizeOnDiskBytes, upcoming
    }

    init(
        queueCount: Int = 0,
        items: [QueueItem] = [],
        seriesCount: Int = 0,
        episodeFileCount: Int = 0,
        movieCount: Int = 0,
        sizeOnDiskBytes: Double? = nil,
        upcoming: [UpcomingItem] = []
    ) {
        self.queueCount = queueCount
        self.items = items
        self.seriesCount = seriesCount
        self.episodeFileCount = episodeFileCount
        self.movieCount = movieCount
        self.sizeOnDiskBytes = sizeOnDiskBytes
        self.upcoming = upcoming
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        items = Decode.value(c, .items, [])
        queueCount = Decode.value(c, .queueCount, items.count)
        seriesCount = Decode.value(c, .seriesCount, 0)
        episodeFileCount = Decode.value(c, .episodeFileCount, 0)
        movieCount = Decode.value(c, .movieCount, 0)
        sizeOnDiskBytes = try? c.decodeIfPresent(Double.self, forKey: .sizeOnDiskBytes)
        upcoming = Decode.value(c, .upcoming, [])
    }
}

struct PlexRecentItem: Codable, Hashable, Identifiable {
    var title: String
    var type: String
    var addedAt: String?
    var id: String { "\(type)-\(title)-\(addedAt ?? "")" }

    enum CodingKeys: String, CodingKey {
        case title, type, addedAt
    }

    init(title: String, type: String = "movie", addedAt: String? = nil) {
        self.title = title
        self.type = type
        self.addedAt = addedAt
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        title = Decode.value(c, .title, "Untitled")
        type = Decode.value(c, .type, "movie")
        addedAt = try? c.decodeIfPresent(String.self, forKey: .addedAt)
    }
}

struct PlexLibraryInfo: Codable, Hashable {
    var movies: Int
    var shows: Int
    var episodes: Int
    var music: Int
    var totalItems: Int
    var recentlyAdded: [PlexRecentItem]

    enum CodingKeys: String, CodingKey {
        case movies, shows, episodes, music, totalItems, recentlyAdded
    }

    init(movies: Int = 0, shows: Int = 0, episodes: Int = 0, music: Int = 0, totalItems: Int = 0, recentlyAdded: [PlexRecentItem] = []) {
        self.movies = movies
        self.shows = shows
        self.episodes = episodes
        self.music = music
        self.totalItems = totalItems
        self.recentlyAdded = recentlyAdded
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        movies = Decode.value(c, .movies, 0)
        shows = Decode.value(c, .shows, 0)
        episodes = Decode.value(c, .episodes, 0)
        music = Decode.value(c, .music, 0)
        totalItems = Decode.value(c, .totalItems, movies + shows + episodes + music)
        recentlyAdded = Decode.value(c, .recentlyAdded, [])
    }
}

struct PlayDay: Codable, Hashable, Identifiable {
    var date: String
    var movies: Int
    var tv: Int
    var total: Int
    var id: String { date }

    enum CodingKeys: String, CodingKey {
        case date, movies, tv, total
    }

    init(date: String, movies: Int = 0, tv: Int = 0, total: Int = 0) {
        self.date = date
        self.movies = movies
        self.tv = tv
        self.total = total == 0 ? movies + tv : total
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        date = Decode.value(c, .date, "")
        movies = Decode.value(c, .movies, 0)
        tv = Decode.value(c, .tv, 0)
        total = Decode.value(c, .total, movies + tv)
    }
}

struct StreamMix: Codable, Hashable {
    var directPlay: Int
    var directStream: Int
    var transcode: Int
    var total: Int

    enum CodingKeys: String, CodingKey {
        case directPlay, directStream, transcode, total
    }

    init(directPlay: Int = 0, directStream: Int = 0, transcode: Int = 0, total: Int = 0) {
        self.directPlay = directPlay
        self.directStream = directStream
        self.transcode = transcode
        self.total = total == 0 ? directPlay + directStream + transcode : total
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        directPlay = Decode.value(c, .directPlay, 0)
        directStream = Decode.value(c, .directStream, 0)
        transcode = Decode.value(c, .transcode, 0)
        total = Decode.value(c, .total, directPlay + directStream + transcode)
    }
}

struct TracearrMediaInfo: Codable, Hashable {
    var dailyPlays: [PlayDay]
    var playsByDate: [PlayDay]
    var streamMix: StreamMix
    var users: [PlexUserStat]
    var topUsers: [PlexUserStat]
    var recent: [StreamItem]

    enum CodingKeys: String, CodingKey {
        case dailyPlays, playsByDate, streamMix, users, topUsers, recent
    }

    init(
        dailyPlays: [PlayDay] = [],
        playsByDate: [PlayDay] = [],
        streamMix: StreamMix = StreamMix(),
        users: [PlexUserStat] = [],
        topUsers: [PlexUserStat] = [],
        recent: [StreamItem] = []
    ) {
        self.dailyPlays = dailyPlays.isEmpty ? playsByDate : dailyPlays
        self.playsByDate = playsByDate.isEmpty ? self.dailyPlays : playsByDate
        self.streamMix = streamMix
        self.users = users.isEmpty ? topUsers : users
        self.topUsers = topUsers.isEmpty ? self.users : topUsers
        self.recent = recent
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        let decodedDaily = Decode.value(c, .dailyPlays, [PlayDay]())
        let decodedPlays = Decode.value(c, .playsByDate, [PlayDay]())
        dailyPlays = decodedDaily.isEmpty ? decodedPlays : decodedDaily
        playsByDate = decodedPlays.isEmpty ? dailyPlays : decodedPlays
        streamMix = Decode.value(c, .streamMix, StreamMix())
        let decodedUsers = Decode.value(c, .users, [PlexUserStat]())
        let decodedTop = Decode.value(c, .topUsers, [PlexUserStat]())
        users = decodedUsers.isEmpty ? decodedTop : decodedUsers
        topUsers = decodedTop.isEmpty ? users : decodedTop
        recent = Decode.value(c, .recent, [])
    }
}

struct MediaPipeline: Codable, Hashable {
    var sabnzbd: SabnzbdInfo
    var tdarr: TdarrInfo
    var seerr: SeerrInfo
    var sonarr: ArrInfo
    var radarr: ArrInfo
    var plex: PlexLibraryInfo
    var tracearr: TracearrMediaInfo
    var dailyPlays: [PlayDay]
    var playbackMix: StreamMix
    var upcoming: [UpcomingItem]

    enum CodingKeys: String, CodingKey {
        case sabnzbd, tdarr, seerr, sonarr, radarr, plex, tracearr, dailyPlays, playbackMix, upcoming
    }

    enum LegacyCodingKeys: String, CodingKey {
        case playsByDate
    }

    init(
        sabnzbd: SabnzbdInfo = SabnzbdInfo(),
        tdarr: TdarrInfo = TdarrInfo(),
        seerr: SeerrInfo = SeerrInfo(),
        sonarr: ArrInfo = ArrInfo(),
        radarr: ArrInfo = ArrInfo(),
        plex: PlexLibraryInfo = PlexLibraryInfo(),
        tracearr: TracearrMediaInfo = TracearrMediaInfo(),
        dailyPlays: [PlayDay] = [],
        playbackMix: StreamMix = StreamMix(),
        upcoming: [UpcomingItem] = []
    ) {
        self.sabnzbd = sabnzbd
        self.tdarr = tdarr
        self.seerr = seerr
        self.sonarr = sonarr
        self.radarr = radarr
        self.plex = plex
        self.tracearr = tracearr
        self.dailyPlays = dailyPlays.isEmpty ? tracearr.dailyPlays : dailyPlays
        self.playbackMix = playbackMix.total == 0 ? tracearr.streamMix : playbackMix
        self.upcoming = upcoming
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        sabnzbd = Decode.value(c, .sabnzbd, SabnzbdInfo())
        tdarr = Decode.value(c, .tdarr, TdarrInfo())
        seerr = Decode.value(c, .seerr, SeerrInfo())
        sonarr = Decode.value(c, .sonarr, ArrInfo())
        radarr = Decode.value(c, .radarr, ArrInfo())
        plex = Decode.value(c, .plex, PlexLibraryInfo())
        tracearr = Decode.value(c, .tracearr, TracearrMediaInfo())
        let decodedDaily = Decode.value(c, .dailyPlays, [PlayDay]())
        let legacy = try decoder.container(keyedBy: LegacyCodingKeys.self)
        let decodedPlays = Decode.value(legacy, .playsByDate, [PlayDay]())
        dailyPlays = decodedDaily.isEmpty ? (decodedPlays.isEmpty ? tracearr.dailyPlays : decodedPlays) : decodedDaily
        playbackMix = Decode.value(c, .playbackMix, tracearr.streamMix)
        upcoming = Decode.value(c, .upcoming, sonarr.upcoming + radarr.upcoming)
    }
}

struct DiskTemp: Codable, Hashable, Identifiable {
    var device: String
    var host: String
    var celsius: Double?
    var id: String { "\(host)-\(device)" }

    enum CodingKeys: String, CodingKey {
        case device, host, celsius
    }

    init(device: String, host: String = "", celsius: Double? = nil) {
        self.device = device
        self.host = host
        self.celsius = celsius
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        device = Decode.value(c, .device, "disk")
        host = Decode.value(c, .host, "")
        celsius = try? c.decodeIfPresent(Double.self, forKey: .celsius)
    }
}

struct StorageAlert: Codable, Hashable, Identifiable {
    var level: String
    var message: String
    var id: String { "\(level)-\(message)" }

    enum CodingKeys: String, CodingKey {
        case level, message
    }

    init(level: String, message: String) {
        self.level = level
        self.message = message
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        level = Decode.value(c, .level, "warning")
        message = Decode.value(c, .message, "")
    }
}

struct SmartDisk: Codable, Hashable, Identifiable {
    var host: String
    var device: String
    var tempC: Double?
    var errors: Int
    var health: String
    var id: String { "\(host)-\(device)" }

    enum CodingKeys: String, CodingKey {
        case host, device, tempC, errors, health
    }

    init(host: String, device: String, tempC: Double? = nil, errors: Int = 0, health: String = "ok") {
        self.host = host
        self.device = device
        self.tempC = tempC
        self.errors = errors
        self.health = health
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        host = Decode.value(c, .host, "")
        device = Decode.value(c, .device, "")
        tempC = try? c.decodeIfPresent(Double.self, forKey: .tempC)
        errors = Decode.value(c, .errors, 0)
        health = Decode.value(c, .health, "unknown")
    }
}

struct StorageDisk: Codable, Hashable, Identifiable {
    var host: String
    var path: String
    var device: String
    var usedPercent: Double?
    var used: Double?
    var total: Double?
    var id: String { "\(host)-\(path)-\(device)" }

    enum CodingKeys: String, CodingKey {
        case host, path, device, usedPercent, used, total
    }

    init(host: String, path: String, device: String = "", usedPercent: Double? = nil, used: Double? = nil, total: Double? = nil) {
        self.host = host
        self.path = path
        self.device = device
        self.usedPercent = usedPercent
        self.used = used
        self.total = total
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        host = Decode.value(c, .host, "")
        path = Decode.value(c, .path, "")
        device = Decode.value(c, .device, "")
        usedPercent = try? c.decodeIfPresent(Double.self, forKey: .usedPercent)
        used = try? c.decodeIfPresent(Double.self, forKey: .used)
        total = try? c.decodeIfPresent(Double.self, forKey: .total)
    }
}

struct StorageInfo: Codable, Hashable {
    var device: String
    var usedBytes: Double?
    var totalBytes: Double?
    var usedTb: Double?
    var totalTb: Double?
    var usedPercent: Double?
    var raidState: String
    var raidLevel: String
    var activeDisks: Double?
    var failedDisks: Int
    var smartErrorCount: Int
    var temps: [DiskTemp]
    var alerts: [StorageAlert]
    var disks: [StorageDisk]
    var smart: [SmartDisk]

    enum CodingKeys: String, CodingKey {
        case device, usedBytes, totalBytes, usedTb, totalTb, usedPercent, raidState, raidLevel
        case activeDisks, failedDisks, smartErrorCount, temps, alerts, disks, smart
    }

    init(
        device: String = "md0",
        usedBytes: Double? = nil,
        totalBytes: Double? = nil,
        usedTb: Double? = nil,
        totalTb: Double? = nil,
        usedPercent: Double? = nil,
        raidState: String = "unconfigured",
        raidLevel: String = "raid5",
        activeDisks: Double? = nil,
        failedDisks: Int = 0,
        smartErrorCount: Int = 0,
        temps: [DiskTemp] = [],
        alerts: [StorageAlert] = [],
        disks: [StorageDisk] = [],
        smart: [SmartDisk] = []
    ) {
        self.device = device
        self.usedBytes = usedBytes
        self.totalBytes = totalBytes
        self.usedTb = usedTb
        self.totalTb = totalTb
        self.usedPercent = usedPercent
        self.raidState = raidState
        self.raidLevel = raidLevel
        self.activeDisks = activeDisks
        self.failedDisks = failedDisks
        self.smartErrorCount = smartErrorCount
        self.temps = temps
        self.alerts = alerts
        self.disks = disks
        self.smart = smart
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        device = Decode.value(c, .device, "md0")
        usedBytes = try? c.decodeIfPresent(Double.self, forKey: .usedBytes)
        totalBytes = try? c.decodeIfPresent(Double.self, forKey: .totalBytes)
        usedTb = try? c.decodeIfPresent(Double.self, forKey: .usedTb)
        totalTb = try? c.decodeIfPresent(Double.self, forKey: .totalTb)
        usedPercent = try? c.decodeIfPresent(Double.self, forKey: .usedPercent)
        raidState = Decode.value(c, .raidState, "unconfigured")
        raidLevel = Decode.value(c, .raidLevel, "raid5")
        activeDisks = try? c.decodeIfPresent(Double.self, forKey: .activeDisks)
        failedDisks = Decode.value(c, .failedDisks, 0)
        smartErrorCount = Decode.value(c, .smartErrorCount, 0)
        temps = Decode.value(c, .temps, [])
        alerts = Decode.value(c, .alerts, [])
        disks = Decode.value(c, .disks, [])
        smart = Decode.value(c, .smart, [])
    }
}

struct ContainerItem: Codable, Hashable, Identifiable {
    var idValue: String
    var name: String
    var names: [String]
    var image: String?
    var state: String
    var status: String
    var healthy: Bool
    var health: String
    var host: String
    var cpuPercent: Double?
    var cpuPct: Double?
    var memBytes: Double?
    var memUsedBytes: Double?
    var memLimitBytes: Double?
    var memPercent: Double?
    var memPct: Double?
    var netRxBytes: Double?
    var netTxBytes: Double?
    var blockReadBytes: Double?
    var blockWriteBytes: Double?
    var netRxBps: Double?
    var netTxBps: Double?
    var blockReadBps: Double?
    var blockWriteBps: Double?
    var uptimeSeconds: Double?
    var uptime: Double?
    var id: String { idValue.isEmpty ? name : idValue }

    enum CodingKeys: String, CodingKey {
        case id, name, names, image, state, status, healthy, health, host
        case cpuPercent, cpuPct, memBytes, memUsedBytes, memLimitBytes, memPercent, memPct
        case netRxBytes, netTxBytes, blockReadBytes, blockWriteBytes
        case netRxBps, netTxBps, blockReadBps, blockWriteBps, uptimeSeconds, uptime
    }

    init(
        idValue: String,
        name: String,
        names: [String] = [],
        image: String? = nil,
        state: String = "unknown",
        status: String = "",
        healthy: Bool = false,
        health: String = "",
        host: String = "odin",
        cpuPercent: Double? = nil,
        cpuPct: Double? = nil,
        memBytes: Double? = nil,
        memUsedBytes: Double? = nil,
        memLimitBytes: Double? = nil,
        memPercent: Double? = nil,
        memPct: Double? = nil,
        netRxBytes: Double? = nil,
        netTxBytes: Double? = nil,
        blockReadBytes: Double? = nil,
        blockWriteBytes: Double? = nil,
        netRxBps: Double? = nil,
        netTxBps: Double? = nil,
        blockReadBps: Double? = nil,
        blockWriteBps: Double? = nil,
        uptimeSeconds: Double? = nil,
        uptime: Double? = nil
    ) {
        self.idValue = idValue
        self.name = name
        self.names = names
        self.image = image
        self.state = state
        self.status = status
        self.healthy = healthy
        self.health = health.isEmpty ? (healthy ? "healthy" : state) : health
        self.host = host
        self.cpuPercent = cpuPercent
        self.cpuPct = cpuPct ?? cpuPercent
        self.memBytes = memBytes
        self.memUsedBytes = memUsedBytes ?? memBytes
        self.memLimitBytes = memLimitBytes
        self.memPercent = memPercent
        self.memPct = memPct ?? memPercent
        self.netRxBytes = netRxBytes
        self.netTxBytes = netTxBytes
        self.blockReadBytes = blockReadBytes
        self.blockWriteBytes = blockWriteBytes
        self.netRxBps = netRxBps
        self.netTxBps = netTxBps
        self.blockReadBps = blockReadBps
        self.blockWriteBps = blockWriteBps
        self.uptimeSeconds = uptimeSeconds
        self.uptime = uptime ?? uptimeSeconds
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        idValue = Decode.value(c, .id, "")
        names = Decode.value(c, .names, [])
        name = Decode.value(c, .name, names.first ?? "container")
        image = try? c.decodeIfPresent(String.self, forKey: .image)
        state = Decode.value(c, .state, "unknown")
        status = Decode.value(c, .status, "")
        healthy = Decode.value(c, .healthy, state == "running")
        health = Decode.value(c, .health, healthy ? "healthy" : state)
        host = Decode.value(c, .host, "odin")
        cpuPercent = try? c.decodeIfPresent(Double.self, forKey: .cpuPercent)
        cpuPct = (try? c.decodeIfPresent(Double.self, forKey: .cpuPct)) ?? cpuPercent
        memBytes = try? c.decodeIfPresent(Double.self, forKey: .memBytes)
        memUsedBytes = (try? c.decodeIfPresent(Double.self, forKey: .memUsedBytes)) ?? memBytes
        memLimitBytes = try? c.decodeIfPresent(Double.self, forKey: .memLimitBytes)
        memPercent = try? c.decodeIfPresent(Double.self, forKey: .memPercent)
        memPct = (try? c.decodeIfPresent(Double.self, forKey: .memPct)) ?? memPercent
        netRxBytes = try? c.decodeIfPresent(Double.self, forKey: .netRxBytes)
        netTxBytes = try? c.decodeIfPresent(Double.self, forKey: .netTxBytes)
        blockReadBytes = try? c.decodeIfPresent(Double.self, forKey: .blockReadBytes)
        blockWriteBytes = try? c.decodeIfPresent(Double.self, forKey: .blockWriteBytes)
        netRxBps = try? c.decodeIfPresent(Double.self, forKey: .netRxBps)
        netTxBps = try? c.decodeIfPresent(Double.self, forKey: .netTxBps)
        blockReadBps = try? c.decodeIfPresent(Double.self, forKey: .blockReadBps)
        blockWriteBps = try? c.decodeIfPresent(Double.self, forKey: .blockWriteBps)
        uptimeSeconds = try? c.decodeIfPresent(Double.self, forKey: .uptimeSeconds)
        uptime = (try? c.decodeIfPresent(Double.self, forKey: .uptime)) ?? uptimeSeconds
    }

    func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: CodingKeys.self)
        try c.encode(idValue, forKey: .id)
        try c.encode(name, forKey: .name)
        try c.encode(names, forKey: .names)
        try c.encodeIfPresent(image, forKey: .image)
        try c.encode(state, forKey: .state)
        try c.encode(status, forKey: .status)
        try c.encode(healthy, forKey: .healthy)
        try c.encode(health, forKey: .health)
        try c.encode(host, forKey: .host)
        try c.encodeIfPresent(cpuPercent, forKey: .cpuPercent)
        try c.encodeIfPresent(cpuPct, forKey: .cpuPct)
        try c.encodeIfPresent(memBytes, forKey: .memBytes)
        try c.encodeIfPresent(memUsedBytes, forKey: .memUsedBytes)
        try c.encodeIfPresent(memLimitBytes, forKey: .memLimitBytes)
        try c.encodeIfPresent(memPercent, forKey: .memPercent)
        try c.encodeIfPresent(memPct, forKey: .memPct)
        try c.encodeIfPresent(netRxBytes, forKey: .netRxBytes)
        try c.encodeIfPresent(netTxBytes, forKey: .netTxBytes)
        try c.encodeIfPresent(blockReadBytes, forKey: .blockReadBytes)
        try c.encodeIfPresent(blockWriteBytes, forKey: .blockWriteBytes)
        try c.encodeIfPresent(netRxBps, forKey: .netRxBps)
        try c.encodeIfPresent(netTxBps, forKey: .netTxBps)
        try c.encodeIfPresent(blockReadBps, forKey: .blockReadBps)
        try c.encodeIfPresent(blockWriteBps, forKey: .blockWriteBps)
        try c.encodeIfPresent(uptimeSeconds, forKey: .uptimeSeconds)
        try c.encodeIfPresent(uptime, forKey: .uptime)
    }
}

struct ContainersInfo: Codable, Hashable {
    var total: Int
    var running: Int
    var healthy: Int
    var items: [ContainerItem]

    enum CodingKeys: String, CodingKey {
        case total, running, healthy, items
    }

    init(total: Int = 0, running: Int = 0, healthy: Int = 0, items: [ContainerItem] = []) {
        self.total = total
        self.running = running
        self.healthy = healthy
        self.items = items
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        items = Decode.value(c, .items, [])
        total = Decode.value(c, .total, items.count)
        running = Decode.value(c, .running, items.filter { $0.state == "running" }.count)
        healthy = Decode.value(c, .healthy, items.filter(\.healthy).count)
    }
}

struct LanClient: Codable, Hashable, Identifiable {
    var hostname: String
    var device: String
    var ip: String
    var mac: String
    var group: String
    var band: String
    var rxBytes: Double
    var txBytes: Double
    var rxBps: Double?
    var txBps: Double?
    var bytes: Double
    var id: String { mac.isEmpty ? "\(hostname)-\(ip)" : mac }

    enum CodingKeys: String, CodingKey {
        case hostname, device, ip, mac, group, band, rxBytes, txBytes, rxBps, txBps, bytes
    }

    init(
        hostname: String,
        ip: String,
        mac: String = "",
        device: String = "",
        group: String = "",
        band: String = "",
        rxBytes: Double = 0,
        txBytes: Double = 0,
        rxBps: Double? = nil,
        txBps: Double? = nil,
        bytes: Double = 0
    ) {
        self.hostname = hostname
        self.device = device.isEmpty ? hostname : device
        self.ip = ip
        self.mac = mac
        self.group = group
        self.band = band
        self.rxBytes = rxBytes
        self.txBytes = txBytes
        self.rxBps = rxBps
        self.txBps = txBps
        self.bytes = bytes == 0 ? rxBytes + txBytes : bytes
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        hostname = Decode.value(c, .hostname, Decode.value(c, .device, "client"))
        device = Decode.value(c, .device, hostname)
        ip = Decode.value(c, .ip, "")
        mac = Decode.value(c, .mac, "")
        group = Decode.value(c, .group, "")
        band = Decode.value(c, .band, "")
        rxBytes = Decode.value(c, .rxBytes, 0)
        txBytes = Decode.value(c, .txBytes, 0)
        rxBps = try? c.decodeIfPresent(Double.self, forKey: .rxBps)
        txBps = try? c.decodeIfPresent(Double.self, forKey: .txBps)
        bytes = Decode.value(c, .bytes, rxBytes + txBytes)
    }
}

struct AlertSummary: Codable, Hashable {
    var level: String
    var count: Int
    var message: String

    enum CodingKeys: String, CodingKey {
        case level, count, message
    }

    init(level: String = "ok", count: Int = 0, message: String = "All clear") {
        self.level = level
        self.count = count
        self.message = message
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        level = Decode.value(c, .level, "ok")
        count = Decode.value(c, .count, 0)
        message = Decode.value(c, .message, count == 0 ? "All clear" : "\(count) active")
    }
}

struct UptimeInfo: Codable, Hashable {
    var host: String
    var seconds: Double?

    enum CodingKeys: String, CodingKey {
        case host, seconds
    }

    init(host: String = "valhal", seconds: Double? = nil) {
        self.host = host
        self.seconds = seconds
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        host = Decode.value(c, .host, "valhal")
        seconds = try? c.decodeIfPresent(Double.self, forKey: .seconds)
    }
}

struct DashboardPayload: Codable, Hashable {
    var generatedAt: String
    var cacheTtlSeconds: Int
    var sources: [String: SourceStatus]
    var hosts: [HostInfo]
    var wan: WanInfo
    var vpn: VpnInfo
    var speedtest: SpeedtestInfo
    var adguard: AdGuardInfo
    var streams: StreamsInfo
    var media: MediaPipeline
    var storage: StorageInfo
    var containers: ContainersInfo
    var lanClients: [LanClient]
    var xyops: XyOpsInfo
    var alerts: AlertSummary
    var uptime: UptimeInfo
    var glance: String
    var sleipnir: String
    var logoText: String?

    enum CodingKeys: String, CodingKey {
        case generatedAt, cacheTtlSeconds, sources, hosts, wan, vpn, speedtest, adguard, streams
        case media, storage, containers, lanClients, xyops, alerts, uptime, glance, sleipnir, logoText
    }

    init(
        generatedAt: String = "",
        cacheTtlSeconds: Int = 30,
        sources: [String: SourceStatus] = [:],
        hosts: [HostInfo] = [],
        wan: WanInfo = WanInfo(),
        vpn: VpnInfo = VpnInfo(),
        speedtest: SpeedtestInfo = SpeedtestInfo(),
        adguard: AdGuardInfo = AdGuardInfo(),
        streams: StreamsInfo = StreamsInfo(),
        media: MediaPipeline = MediaPipeline(),
        storage: StorageInfo = StorageInfo(),
        containers: ContainersInfo = ContainersInfo(),
        lanClients: [LanClient] = [],
        xyops: XyOpsInfo = XyOpsInfo(),
        alerts: AlertSummary = AlertSummary(),
        uptime: UptimeInfo = UptimeInfo(),
        glance: String = "unconfigured",
        sleipnir: String = "unconfigured",
        logoText: String? = nil
    ) {
        self.generatedAt = generatedAt
        self.cacheTtlSeconds = cacheTtlSeconds
        self.sources = sources
        self.hosts = hosts
        self.wan = wan
        self.vpn = vpn
        self.speedtest = speedtest
        self.adguard = adguard
        self.streams = streams
        self.media = media
        self.storage = storage
        self.containers = containers
        self.lanClients = lanClients
        self.xyops = xyops
        self.alerts = alerts
        self.uptime = uptime
        self.glance = glance
        self.sleipnir = sleipnir
        self.logoText = logoText
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        generatedAt = Decode.value(c, .generatedAt, "")
        cacheTtlSeconds = Decode.value(c, .cacheTtlSeconds, 30)
        sources = Decode.value(c, .sources, [:])
        hosts = Decode.value(c, .hosts, [])
        wan = Decode.value(c, .wan, WanInfo())
        vpn = Decode.value(c, .vpn, VpnInfo())
        speedtest = Decode.value(c, .speedtest, SpeedtestInfo())
        adguard = Decode.value(c, .adguard, AdGuardInfo())
        streams = Decode.value(c, .streams, StreamsInfo())
        media = Decode.value(c, .media, MediaPipeline())
        storage = Decode.value(c, .storage, StorageInfo())
        containers = Decode.value(c, .containers, ContainersInfo())
        lanClients = Decode.value(c, .lanClients, [])
        xyops = Decode.value(c, .xyops, XyOpsInfo())
        alerts = Decode.value(c, .alerts, AlertSummary())
        uptime = Decode.value(c, .uptime, UptimeInfo())
        glance = Decode.value(c, .glance, "unconfigured")
        sleipnir = Decode.value(c, .sleipnir, "unconfigured")
        logoText = try? c.decodeIfPresent(String.self, forKey: .logoText)
    }
}
