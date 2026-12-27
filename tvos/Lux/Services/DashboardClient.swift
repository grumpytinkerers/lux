import Foundation

enum DashboardClientError: LocalizedError {
    case badURL
    case http(Int)
    case decoding

    var errorDescription: String? {
        switch self {
        case .badURL: return "Server URL is invalid"
        case .http(let code): return "Server returned HTTP \(code)"
        case .decoding: return "Dashboard payload could not be decoded"
        }
    }
}

struct DashboardClient {
    func fetch(serverURL: String, token: String) async throws -> DashboardPayload {
        let trimmed = serverURL.trimmingCharacters(in: .whitespacesAndNewlines).trimmingCharacters(in: CharacterSet(charactersIn: "/"))
        guard let url = URL(string: trimmed + "/api/v1/dashboard") else {
            throw DashboardClientError.badURL
        }
        var request = URLRequest(url: url)
        request.timeoutInterval = 12
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        let bearer = token.trimmingCharacters(in: .whitespacesAndNewlines)
        if !bearer.isEmpty {
            request.setValue("Bearer \(bearer)", forHTTPHeaderField: "Authorization")
        }
        let (data, response) = try await URLSession.shared.data(for: request)
        let code = (response as? HTTPURLResponse)?.statusCode ?? 0
        guard (200..<300).contains(code) else {
            throw DashboardClientError.http(code)
        }
        do {
            return try JSONDecoder().decode(DashboardPayload.self, from: data)
        } catch {
            throw DashboardClientError.decoding
        }
    }
}
