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
    var status: String
    var server: String
    var id: String { idValue }

    enum CodingKeys: String, CodingKey {
        case id, time, downloadMbps, uploadMbps, pingMs, status, server
    }

    init(idValue: String = UUID().uuidString, time: String? = nil, downloadMbps: Double? = nil, uploadMbps: Double? = nil, pingMs: Double? = nil, status: String = "completed", server: String = "") {
        self.idValue = idValue
        self.time = time
        self.downloadMbps = downloadMbps
        self.uploadMbps = uploadMbps
        self.pingMs = pingMs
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
        try c.encode(status, forKey: .status)
        try c.encode(server, forKey: .server)
    }
}

struct SpeedtestInfo: Codable, Hashable {
    var downloadMbps: Double?
    var uploadMbps: Double?
    var pingMs: Double?
    var jitterMs: Double?
    var status: String
    var testedAt: String?
    var server: String
    var history: [SpeedSample]
    var sparkline: [HistoryPoint]

    init(
        downloadMbps: Double? = nil,
        uploadMbps: Double? = nil,
        pingMs: Double? = nil,
        jitterMs: Double? = nil,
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
    var rxHistory: [HistoryPoint]
    var txHistory: [HistoryPoint]

    init(ip: String = "", publicIp: String = "", rxBytes: Double? = nil, txBytes: Double? = nil, rxHistory: [HistoryPoint] = [], txHistory: [HistoryPoint] = []) {
        self.ip = ip
        self.publicIp = publicIp
        self.rxBytes = rxBytes
        self.txBytes = txBytes
        self.rxHistory = rxHistory
        self.txHistory = txHistory
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        ip = Decode.value(c, .ip, Decode.value(c, .publicIp, ""))
        publicIp = Decode.value(c, .publicIp, ip)
        rxBytes = try? c.decodeIfPresent(Double.self, forKey: .rxBytes)
        txBytes = try? c.decodeIfPresent(Double.self, forKey: .txBytes)
        rxHistory = Decode.value(c, .rxHistory, [])
        txHistory = Decode.value(c, .txHistory, [])
    }
}

struct VpnInfo: Codable, Hashable {
    var ip: String
    var state: String
    var healthy: Bool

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
    var avgProcessingMs: Double?
    var topBlocked: [NamedCount]
    var topQueried: [NamedCount]
    var topBlockedDomain: String

    init(
        queries: Int = 0,
        blocked: Int = 0,
        allowed: Int = 0,
        blockPercent: Double = 0,
        avgProcessingMs: Double? = nil,
        topBlocked: [NamedCount] = [],
        topQueried: [NamedCount] = [],
        topBlockedDomain: String = ""
    ) {
        self.queries = queries
        self.blocked = blocked
        self.allowed = allowed
        self.blockPercent = blockPercent
        self.avgProcessingMs = avgProcessingMs
        self.topBlocked = topBlocked
        self.topQueried = topQueried
        self.topBlockedDomain = topBlockedDomain
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        queries = Decode.value(c, .queries, 0)
        blocked = Decode.value(c, .blocked, 0)
        allowed = Decode.value(c, .allowed, 0)
        blockPercent = Decode.value(c, .blockPercent, 0)
        avgProcessingMs = try? c.decodeIfPresent(Double.self, forKey: .avgProcessingMs)
        topBlocked = Decode.value(c, .topBlocked, [])
        topQueried = Decode.value(c, .topQueried, [])
        topBlockedDomain = Decode.value(c, .topBlockedDomain, topBlocked.first?.name ?? "")
    }
}

struct HostCpu: Codable, Hashable {
    var usagePercent: Double?
    var time: String?
}

struct HostMem: Codable, Hashable {
    var usedPercent: Double?
    var used: Double?
    var total: Double?
    var available: Double?
    var time: String?
}

struct HostSystem: Codable, Hashable {
    var load1: Double?
    var load5: Double?
    var load15: Double?
    var uptime: Double?
    var nCpus: Double?
    var time: String?
}

struct HostInfo: Codable, Hashable, Identifiable {
    var host: String
    var online: Bool
    var cpu: HostCpu?
    var mem: HostMem?
    var system: HostSystem?
    var cpuPercent: Double?
    var memPercent: Double?
    var uptimeSeconds: Double?
    var load1: Double?
    var id: String { host }

    init(
        host: String,
        online: Bool = false,
        cpu: HostCpu? = nil,
        mem: HostMem? = nil,
        system: HostSystem? = nil,
        cpuPercent: Double? = nil,
        memPercent: Double? = nil,
        uptimeSeconds: Double? = nil,
        load1: Double? = nil
    ) {
        self.host = host
        self.online = online
        self.cpu = cpu
        self.mem = mem
        self.system = system
        self.cpuPercent = cpuPercent
        self.memPercent = memPercent
        self.uptimeSeconds = uptimeSeconds
        self.load1 = load1
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        host = Decode.value(c, .host, "unknown")
        online = Decode.value(c, .online, false)
        cpu = try? c.decodeIfPresent(HostCpu.self, forKey: .cpu)
        mem = try? c.decodeIfPresent(HostMem.self, forKey: .mem)
        system = try? c.decodeIfPresent(HostSystem.self, forKey: .system)
        cpuPercent = (try? c.decodeIfPresent(Double.self, forKey: .cpuPercent)) ?? cpu?.usagePercent
        memPercent = (try? c.decodeIfPresent(Double.self, forKey: .memPercent)) ?? mem?.usedPercent
        uptimeSeconds = (try? c.decodeIfPresent(Double.self, forKey: .uptimeSeconds)) ?? system?.uptime
        load1 = (try? c.decodeIfPresent(Double.self, forKey: .load1)) ?? system?.load1
        if !online {
            online = cpu != nil || mem != nil || system != nil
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
    var city: String
    var country: String
    var recent: Bool

    var hasCoordinate: Bool { lat != nil && lon != nil }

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
        city = Decode.value(c, .city, "")
        country = Decode.value(c, .country, "")
        recent = Decode.value(c, .recent, false)
    }
}

struct StreamsInfo: Codable, Hashable {
    var activeCount: Int
    var totalMbps: Double
    var active: [StreamItem]
    var recent: [StreamItem]

    init(activeCount: Int = 0, totalMbps: Double = 0, active: [StreamItem] = [], recent: [StreamItem] = []) {
        self.activeCount = activeCount
        self.totalMbps = totalMbps
        self.active = active
        self.recent = recent
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        active = Decode.value(c, .active, [])
        recent = Decode.value(c, .recent, [])
        activeCount = Decode.value(c, .activeCount, active.count)
        totalMbps = Decode.value(c, .totalMbps, active.compactMap(\.bitrateMbps).reduce(0, +))
    }
}

struct QueueItem: Codable, Hashable, Identifiable {
    var title: String
    var status: String
    var id: String { "\(title)-\(status)" }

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

struct SabnzbdInfo: Codable, Hashable {
    var status: String
    var speed: String
    var queueCount: Int
    var remaining: String
    var paused: Bool

    init(status: String = "unconfigured", speed: String = "", queueCount: Int = 0, remaining: String = "", paused: Bool = false) {
        self.status = status
        self.speed = speed
        self.queueCount = queueCount
        self.remaining = remaining
        self.paused = paused
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        status = Decode.value(c, .status, "unconfigured")
        speed = Decode.value(c, .speed, "")
        queueCount = Decode.value(c, .queueCount, 0)
        remaining = Decode.value(c, .remaining, "")
        paused = Decode.value(c, .paused, false)
    }
}

struct TdarrInfo: Codable, Hashable {
    var status: String
    var queue: Int
    var transcoding: Int

    init(status: String = "unconfigured", queue: Int = 0, transcoding: Int = 0) {
        self.status = status
        self.queue = queue
        self.transcoding = transcoding
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        status = Decode.value(c, .status, "unconfigured")
        queue = Decode.value(c, .queue, 0)
        transcoding = Decode.value(c, .transcoding, 0)
    }
}

struct SeerrInfo: Codable, Hashable {
    var pending: Int
    var approved: Int
    var processing: Int
    var available: Int
    var total: Int

    init(pending: Int = 0, approved: Int = 0, processing: Int = 0, available: Int = 0, total: Int = 0) {
        self.pending = pending
        self.approved = approved
        self.processing = processing
        self.available = available
        self.total = total
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        pending = Decode.value(c, .pending, 0)
        approved = Decode.value(c, .approved, 0)
        processing = Decode.value(c, .processing, 0)
        available = Decode.value(c, .available, 0)
        total = Decode.value(c, .total, 0)
    }
}

struct ArrInfo: Codable, Hashable {
    var queueCount: Int
    var items: [QueueItem]

    init(queueCount: Int = 0, items: [QueueItem] = []) {
        self.queueCount = queueCount
        self.items = items
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        items = Decode.value(c, .items, [])
        queueCount = Decode.value(c, .queueCount, items.count)
    }
}

struct MediaPipeline: Codable, Hashable {
    var sabnzbd: SabnzbdInfo
    var tdarr: TdarrInfo
    var seerr: SeerrInfo
    var sonarr: ArrInfo
    var radarr: ArrInfo

    init(sabnzbd: SabnzbdInfo = SabnzbdInfo(), tdarr: TdarrInfo = TdarrInfo(), seerr: SeerrInfo = SeerrInfo(), sonarr: ArrInfo = ArrInfo(), radarr: ArrInfo = ArrInfo()) {
        self.sabnzbd = sabnzbd
        self.tdarr = tdarr
        self.seerr = seerr
        self.sonarr = sonarr
        self.radarr = radarr
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        sabnzbd = Decode.value(c, .sabnzbd, SabnzbdInfo())
        tdarr = Decode.value(c, .tdarr, TdarrInfo())
        seerr = Decode.value(c, .seerr, SeerrInfo())
        sonarr = Decode.value(c, .sonarr, ArrInfo())
        radarr = Decode.value(c, .radarr, ArrInfo())
    }
}

struct DiskTemp: Codable, Hashable, Identifiable {
    var device: String
    var host: String
    var celsius: Double?
    var id: String { "\(host)-\(device)" }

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
    var cpuPercent: Double?
    var memBytes: Double?
    var memPercent: Double?
    var uptimeSeconds: Double?
    var id: String { idValue.isEmpty ? name : idValue }

    enum CodingKeys: String, CodingKey {
        case id, name, names, image, state, status, healthy, cpuPercent, memBytes, memPercent, uptimeSeconds
    }

    init(
        idValue: String,
        name: String,
        names: [String] = [],
        image: String? = nil,
        state: String = "unknown",
        status: String = "",
        healthy: Bool = false,
        cpuPercent: Double? = nil,
        memBytes: Double? = nil,
        memPercent: Double? = nil,
        uptimeSeconds: Double? = nil
    ) {
        self.idValue = idValue
        self.name = name
        self.names = names
        self.image = image
        self.state = state
        self.status = status
        self.healthy = healthy
        self.cpuPercent = cpuPercent
        self.memBytes = memBytes
        self.memPercent = memPercent
        self.uptimeSeconds = uptimeSeconds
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
        cpuPercent = try? c.decodeIfPresent(Double.self, forKey: .cpuPercent)
        memBytes = try? c.decodeIfPresent(Double.self, forKey: .memBytes)
        memPercent = try? c.decodeIfPresent(Double.self, forKey: .memPercent)
        uptimeSeconds = try? c.decodeIfPresent(Double.self, forKey: .uptimeSeconds)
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
        try c.encodeIfPresent(cpuPercent, forKey: .cpuPercent)
        try c.encodeIfPresent(memBytes, forKey: .memBytes)
        try c.encodeIfPresent(memPercent, forKey: .memPercent)
        try c.encodeIfPresent(uptimeSeconds, forKey: .uptimeSeconds)
    }
}

struct ContainersInfo: Codable, Hashable {
    var total: Int
    var running: Int
    var healthy: Int
    var items: [ContainerItem]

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
    var ip: String
    var mac: String
    var rxBytes: Double
    var txBytes: Double
    var bytes: Double
    var id: String { mac.isEmpty ? "\(hostname)-\(ip)" : mac }

    init(hostname: String, ip: String, mac: String = "", rxBytes: Double = 0, txBytes: Double = 0, bytes: Double = 0) {
        self.hostname = hostname
        self.ip = ip
        self.mac = mac
        self.rxBytes = rxBytes
        self.txBytes = txBytes
        self.bytes = bytes == 0 ? rxBytes + txBytes : bytes
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        hostname = Decode.value(c, .hostname, "client")
        ip = Decode.value(c, .ip, "")
        mac = Decode.value(c, .mac, "")
        rxBytes = Decode.value(c, .rxBytes, 0)
        txBytes = Decode.value(c, .txBytes, 0)
        bytes = Decode.value(c, .bytes, rxBytes + txBytes)
    }
}

struct AlertSummary: Codable, Hashable {
    var level: String
    var count: Int
    var message: String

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
        sleipnir: String = "unconfigured"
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
    }
}
