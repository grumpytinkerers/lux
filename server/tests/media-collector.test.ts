import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { collectSnapshot } from "../src/lib/collect.js";
import {
  shapeArrCalendar,
  shapeArrLibrary,
  shapeMediaPipeline,
  shapePlexLibrary,
  shapeStreams,
  shapeTracearrDailyPlays,
  shapeTracearrStreamMix,
  shapeTracearrUsers,
} from "../src/lib/dashboard.js";
import { setFetch } from "../src/lib/http.js";
import { updateSource } from "../src/lib/settings.js";
import { boot, shutdown } from "./helpers.js";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

const NOW = new Date("2026-12-27T12:00:00Z");

describe("media collector shaping", () => {
  it("shapes Plex library counts and recently added titles", () => {
    const shaped = shapePlexLibrary(
      {
        MediaContainer: {
          Directory: [
            { key: "1", type: "movie", title: "Movies", count: 412 },
            { key: "2", type: "show", title: "Shows", count: 86 },
            { key: "3", type: "artist", title: "Music", count: 54 },
          ],
        },
      },
      {
        episodeCounts: { "2": 1840 },
        recentlyAdded: {
          MediaContainer: {
            Metadata: [
              { title: "Arrival", type: "movie", addedAt: 1766836800 },
              { title: "E5", grandparentTitle: "Severance", type: "episode", addedAt: 1766820000 },
            ],
          },
        },
      },
    );
    expect(shaped.movies).toBe(412);
    expect(shaped.shows).toBe(86);
    expect(shaped.episodes).toBe(1840);
    expect(shaped.music).toBe(54);
    expect(shaped.totalItems).toBe(2392);
    expect(shaped.sections).toBe(3);
    expect(shaped.recentlyAdded).toHaveLength(2);
    expect(shaped.recentlyAdded[0]?.title).toBe("Arrival");
    expect(shaped.recentlyAdded[0]?.type).toBe("movie");
    expect(shaped.recentlyAdded[1]?.title).toBe("Severance - E5");
    expect(shaped.recentlyAdded[0]?.addedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it("shapes Tracearr 14-day plays from activity and history", () => {
    const activity = {
      plays: Array.from({ length: 14 }, (_, index) => ({
        date: `2026-12-${String(index + 14).padStart(2, "0")} 00:00:00`,
        count: 8,
      })),
      quality: { directPlay: 10, directStream: 3, transcode: 4, total: 17 },
    };
    const history = {
      data: [
        { mediaType: "movie", startedAt: "2026-12-14T10:00:00Z", videoDecision: "directplay" },
        { mediaType: "episode", startedAt: "2026-12-14T11:00:00Z", videoDecision: "transcode" },
        { media_type: "movie", started_at: "2026-12-27T08:00:00Z", video_decision: "copy" },
      ],
    };
    const plays = shapeTracearrDailyPlays(activity, history, null, 14, NOW);
    expect(plays).toHaveLength(14);
    expect(plays[0]?.date).toBe("2026-12-14");
    expect(plays[0]?.movies).toBe(1);
    expect(plays[0]?.tv).toBe(1);
    expect(plays[0]?.total).toBe(8);
    expect(plays[13]?.date).toBe("2026-12-27");
    expect(plays[13]?.movies).toBe(1);

    const mix = shapeTracearrStreamMix(activity, history);
    expect(mix.directPlay).toBe(1);
    expect(mix.directStream).toBe(1);
    expect(mix.transcode).toBe(1);
    expect(mix.total).toBe(3);
  });

  it("falls back to Tracearr activity quality and users when history is missing", () => {
    const mix = shapeTracearrStreamMix(
      { quality: { direct_play: 9, direct_stream: 2, transcodes: 5 } },
      null,
    );
    expect(mix).toMatchObject({ directPlay: 9, directStream: 2, transcode: 5, total: 16 });

    const fallback = shapeTracearrStreamMix(null, null, [
      { playback: "direct play" },
      { playback: "transcode" },
      { playback: "direct stream" },
    ]);
    expect(fallback.directPlay).toBe(1);
    expect(fallback.directStream).toBe(1);
    expect(fallback.transcode).toBe(1);

    const users = shapeTracearrUsers(
      { data: [{ username: "David", sessionCount: 42 }, { displayName: "Freya", plays: 11 }] },
      null,
      null,
    );
    expect(users[0]?.name).toBe("David");
    expect(users[0]?.plays).toBe(42);
    expect(users[1]?.name).toBe("Freya");
  });

  it("aggregates Tracearr history into daily plays, mix, users, and geo streams", () => {
    const history = {
      data: [
        {
          id: "h1",
          mediaType: "movie",
          mediaTitle: "Arrival",
          startedAt: "2026-12-20T21:00:00Z",
          durationMs: 7_200_000,
          videoDecision: "directplay",
          user: { username: "David" },
          geoLat: 51.5,
          geoLon: -0.12,
          geoCity: "London",
          geoCountry: "GB",
        },
        {
          id: "h2",
          media_type: "episode",
          media_title: "E5",
          show_title: "Severance",
          started_at: "2026-12-21T21:00:00Z",
          duration_ms: 3_600_000,
          video_decision: "transcode",
          user: { username: "Freya" },
          location: { city: "Manchester", country: "GB", lat: 53.48, lon: -2.24 },
        },
        {
          id: "h3",
          mediaType: "movie",
          mediaTitle: "Heat",
          startedAt: "2026-12-21T22:00:00Z",
          durationMs: 5_400_000,
          isTranscode: false,
          videoDecision: "copy",
          user: { username: "David" },
        },
      ],
    };
    const plays = shapeTracearrDailyPlays(null, history, null, 14, NOW);
    expect(plays.find((day) => day.date === "2026-12-20")?.movies).toBe(1);
    expect(plays.find((day) => day.date === "2026-12-21")?.tv).toBe(1);
    expect(plays.find((day) => day.date === "2026-12-21")?.movies).toBe(1);

    const users = shapeTracearrUsers(null, null, history);
    expect(users[0]?.name).toBe("David");
    expect(users[0]?.plays).toBe(2);
    expect(users[0]?.duration).toBe(12_600);
    expect(users[1]?.name).toBe("Freya");

    const streams = shapeStreams(
      {
        data: [
          {
            id: "s1",
            username: "David",
            mediaTitle: "Arrival",
            player: "Apple TV",
            state: "playing",
            videoDecision: "directplay",
            bitrate: 18000,
            progressMs: 1_800_000,
            durationMs: 7_200_000,
            geoLat: 51.5,
            geoLon: -0.12,
            geoCity: "London",
            geoCountry: "GB",
          },
        ],
        summary: { total: 1, totalBitrate: "18.0 Mbps" },
      },
      null,
      history,
      null,
      { history14d: history },
    );
    expect(streams.active[0]?.playback).toBe("direct play");
    expect(streams.active[0]?.city).toBe("London");
    expect(streams.active[0]?.lat).toBe(51.5);
    expect(streams.active[0]?.progressPercent).toBe(25);
    expect(streams.recent[0]?.city).toBe("London");
    expect(streams.recent[1]?.title).toBe("Severance - E5");
    expect(streams.recent[1]?.city).toBe("Manchester");
    expect(streams.users[0]?.name).toBe("David");
  });

  it("shapes Sonarr and Radarr library counts plus a 7-day calendar", () => {
    const sonarr = shapeArrLibrary(
      [
        { title: "Andor", statistics: { episodeFileCount: 24, sizeOnDisk: 80_000_000_000 } },
        { title: "Severance", statistics: { episodeFileCount: 19, sizeOnDisk: 40_000_000_000 } },
      ],
      "sonarr",
    );
    expect(sonarr.seriesCount).toBe(2);
    expect(sonarr.episodeFileCount).toBe(43);

    const radarr = shapeArrLibrary(
      [
        { title: "Heat", sizeOnDisk: 12_000_000_000 },
        { title: "Arrival", sizeOnDisk: 8_000_000_000 },
      ],
      "radarr",
    );
    expect(radarr.movieCount).toBe(2);
    expect(radarr.sizeOnDiskBytes).toBe(20_000_000_000);

    const episodes = shapeArrCalendar(
      [
        {
          title: "Who Is Alive?",
          airDateUtc: "2026-12-29T02:00:00Z",
          seasonNumber: 2,
          episodeNumber: 8,
          series: { title: "Andor" },
        },
      ],
      "sonarr",
    );
    expect(episodes[0]?.title).toBe("Andor");
    expect(episodes[0]?.mediaType).toBe("tv");
    expect(episodes[0]?.subtitle).toContain("S02E08");

    const movies = shapeArrCalendar(
      [{ title: "Heat 2", digitalRelease: "2026-12-30T00:00:00Z" }],
      "radarr",
    );
    expect(movies[0]?.title).toBe("Heat 2");
    expect(movies[0]?.mediaType).toBe("movie");
    expect(movies[0]?.subtitle).toBe("Digital");
  });

  it("parses SABnzbd queue and history size fields", () => {
    const pipeline = shapeMediaPipeline(
      {
        sabnzbd: {
          queue: {
            status: "Downloading",
            speed: "12.4 MB/s",
            noofslots: 1,
            paused: false,
            day_size: "18.2 GB",
            diskspace1: 842.4,
            slots: [{ filename: "Andor.S2E8", status: "Downloading", percentage: 40 }],
          },
        },
      },
      {
        sabHistory: {
          history: {
            week_size: "96.5 GB",
            month_size: "410.1 GB",
            total_size: "8.4 TB",
          },
        },
      },
    );
    expect(pipeline.sabnzbd.daySize).toBe("18.2 GB");
    expect(pipeline.sabnzbd.weekSize).toBe("96.5 GB");
    expect(pipeline.sabnzbd.monthSize).toBe("410.1 GB");
    expect(pipeline.sabnzbd.totalSize).toBe("8.4 TB");
    expect(pipeline.sabnzbd.diskspace1).toBe(842.4);
    expect(pipeline.sabnzbd.diskspaceGb).toBe(842.4);
  });

  it("surfaces Seerr movie and TV counts with createdAt on requests", () => {
    const pipeline = shapeMediaPipeline(
      { seerr: { pending: 1, approved: 2, processing: 1, available: 4, total: 8, movie: 5, tv: 3 } },
      {
        seerrRequests: {
          results: [
            {
              id: 9,
              type: "tv",
              status: 1,
              createdAt: "2026-12-27T10:00:00Z",
              media: { title: "Andor S2E8", mediaType: "tv" },
              requestedBy: { displayName: "David" },
            },
          ],
        },
      },
    );
    expect(pipeline.seerr.movie).toBe(5);
    expect(pipeline.seerr.tv).toBe(3);
    expect(pipeline.seerr.processing).toBe(1);
    expect(pipeline.seerr.requests[0]?.createdAt).toBe("2026-12-27T10:00:00Z");
    expect(pipeline.seerr.requests[0]?.requestedBy).toBe("David");
  });
});

describe("media collector live extras", () => {
  beforeEach(() => {
    boot();
  });

  afterEach(() => {
    shutdown();
  });

  it("collects Plex, Tracearr, Arr, Seerr, and SABnzbd media extras without calling Tautulli", async () => {
    updateSource("plex", { fields: { token: "plex-token" } });
    updateSource("tautulli", { fields: { apiKey: "tautulli-key" } });
    updateSource("tracearr", { fields: { token: "tracearr-token" } });
    updateSource("seerr", { fields: { apiKey: "seerr-key" } });
    updateSource("sonarr", { fields: { apiKey: "sonarr-key" } });
    updateSource("radarr", { fields: { apiKey: "radarr-key" } });
    updateSource("sabnzbd", { fields: { apiKey: "sab-key" } });

    const seen: string[] = [];
    setFetch(async (input) => {
      const url = String(input);
      seen.push(url);
      if (url.includes("/library/sections/1/all") && !url.includes("type=4")) {
        return jsonResponse({ MediaContainer: { totalSize: 412, size: 0 } });
      }
      if (url.includes("/library/sections/2/all") && url.includes("type=4")) {
        return jsonResponse({ MediaContainer: { totalSize: 1840, size: 0 } });
      }
      if (url.includes("/library/sections/2/all")) {
        return jsonResponse({ MediaContainer: { totalSize: 86, size: 0 } });
      }
      if (url.includes("/library/sections")) {
        return jsonResponse({
          MediaContainer: {
            Directory: [
              { key: "1", type: "movie", title: "Movies", count: 412 },
              { key: "2", type: "show", title: "Shows", count: 86 },
            ],
          },
        });
      }
      if (url.includes("/library/recentlyAdded")) {
        return jsonResponse({
          MediaContainer: {
            Metadata: [{ title: "Arrival", type: "movie", addedAt: 1766836800 }],
          },
        });
      }
      if (url.includes("/status/sessions")) {
        return jsonResponse({ MediaContainer: { size: 0 } });
      }
      if (url.includes("/api/v1/public/activity")) {
        return jsonResponse({
          plays: Array.from({ length: 30 }, (_, index) => ({
            date: `2026-12-${String((index % 27) + 1).padStart(2, "0")} 00:00:00`,
            count: 8,
          })),
          quality: { directPlay: 17, directStream: 3, transcode: 7, total: 27 },
        });
      }
      if (url.includes("/api/v1/public/history") || url.includes("/api/v2/public/history")) {
        return jsonResponse({
          data: Array.from({ length: 14 }, (_, index) => ({
            id: `h${index}`,
            mediaType: index % 2 === 0 ? "movie" : "episode",
            mediaTitle: index % 2 === 0 ? "Arrival" : "E5",
            showTitle: index % 2 === 0 ? null : "Severance",
            startedAt: `2026-12-${String(index + 14).padStart(2, "0")}T12:00:00Z`,
            durationMs: 3_600_000,
            videoDecision: index % 3 === 0 ? "transcode" : index % 3 === 1 ? "directplay" : "copy",
            user: { username: index % 2 === 0 ? "David" : "Freya" },
            geoCity: "London",
            geoCountry: "GB",
            geoLat: 51.5,
            geoLon: -0.12,
          })),
          meta: { total: 14, page: 1, pageSize: 100 },
        });
      }
      if (url.includes("/api/v1/public/streams") || url.includes("/api/v2/public/streams")) {
        return jsonResponse({
          data: [
            {
              id: "s1",
              username: "David",
              mediaTitle: "Arrival",
              player: "Apple TV",
              state: "playing",
              videoDecision: "directplay",
              bitrate: 18000,
              geoLat: 51.5,
              geoLon: -0.12,
              geoCity: "London",
              geoCountry: "GB",
            },
          ],
          summary: { total: 1, totalBitrate: "18.0 Mbps" },
        });
      }
      if (url.includes("/api/v1/public/users")) {
        return jsonResponse({ data: [{ username: "David", sessionCount: 42 }], meta: { total: 1, page: 1, pageSize: 100 } });
      }
      if (url.includes("/api/v2/public/users") && url.includes("/stats")) {
        return jsonResponse({ user_id: "u1", windows: { last_30: { plays: 42, watch_time_ms: 9_000_000 } } });
      }
      if (url.includes("/api/v2/public/users")) {
        return jsonResponse({ data: [{ id: "u1", username: "David", identity_name: "David" }], meta: { nextCursor: null } });
      }
      if (url.includes("/api/v1/public/stats")) {
        return jsonResponse({ error: "missing" }, 404);
      }
      if (url.includes("/api/v1/request/count")) {
        return jsonResponse({ pending: 1, approved: 2, processing: 1, available: 4, total: 8, movie: 5, tv: 3 });
      }
      if (url.includes("/api/v1/request")) {
        return jsonResponse({
          results: [
            {
              id: 3,
              type: "movie",
              status: 1,
              createdAt: "2026-12-27T10:00:00Z",
              media: { title: "Heat 2", mediaType: "movie" },
              requestedBy: { displayName: "David" },
            },
          ],
        });
      }
      if (url.includes("sonarr") && url.includes("/api/v3/series")) {
        return jsonResponse([{ title: "Andor", statistics: { episodeFileCount: 24, sizeOnDisk: 1 } }]);
      }
      if (url.includes("sonarr") && url.includes("/api/v3/calendar")) {
        return jsonResponse([
          { title: "Who Is Alive?", airDateUtc: "2026-12-29T02:00:00Z", seasonNumber: 2, episodeNumber: 8, series: { title: "Andor" } },
        ]);
      }
      if (url.includes("sonarr") && url.includes("/api/v3/queue")) {
        return jsonResponse({ records: [], totalRecords: 0 });
      }
      if (url.includes("radarr") && url.includes("/api/v3/movie")) {
        return jsonResponse([{ title: "Heat", sizeOnDisk: 12_000_000_000 }, { title: "Arrival", sizeOnDisk: 8_000_000_000 }]);
      }
      if (url.includes("radarr") && url.includes("/api/v3/calendar")) {
        return jsonResponse([{ title: "Heat 2", digitalRelease: "2026-12-30T00:00:00Z" }]);
      }
      if (url.includes("radarr") && url.includes("/api/v3/queue")) {
        return jsonResponse({ records: [], totalRecords: 0 });
      }
      if (url.includes("mode=history")) {
        return jsonResponse({ history: { day_size: "18.2 GB", week_size: "96.5 GB", month_size: "410.1 GB", total_size: "8.4 TB" } });
      }
      if (url.includes("mode=queue")) {
        return jsonResponse({
          queue: {
            status: "Idle",
            speed: "0",
            noofslots: 0,
            paused: false,
            diskspace1: "842.4",
            slots: [],
          },
        });
      }
      return jsonResponse({ error: "down" }, 503);
    });

    const snap = await collectSnapshot();
    const dash = snap.dashboard as {
      streams: { active: Array<{ title: string; city: string; lat: number }>; users: Array<{ name: string; plays: number }> };
      media: {
        plex: { movies: number; shows: number; episodes: number; recentlyAdded: Array<{ title: string }> };
        dailyPlays: Array<{ movies: number; tv: number; total: number }>;
        playbackMix: { directPlay: number; transcode: number; total: number };
        tracearr: { playsByDate: Array<{ total: number }>; streamMix: { directPlay: number; transcode: number }; users: Array<{ name: string }> };
        seerr: { movie: number; tv: number; requests: Array<{ createdAt: string; title: string }> };
        sonarr: { seriesCount: number; episodeFileCount: number; upcoming: Array<{ title: string }> };
        radarr: { movieCount: number; sizeOnDiskBytes: number; upcoming: Array<{ title: string }> };
        sabnzbd: { daySize: string; weekSize: string; monthSize: string; totalSize: string; diskspace1: number };
        upcoming: Array<{ title: string }>;
      };
    };

    expect(seen.some((url) => url.includes("/library/sections"))).toBe(true);
    expect(seen.some((url) => url.includes("/library/recentlyAdded"))).toBe(true);
    expect(seen.some((url) => url.includes("/api/v1/public/activity"))).toBe(true);
    expect(seen.some((url) => url.includes("/api/v1/public/history"))).toBe(true);
    expect(seen.some((url) => url.includes("/api/v1/public/users"))).toBe(true);
    expect(seen.some((url) => url.includes("/api/v3/series"))).toBe(true);
    expect(seen.some((url) => url.includes("/api/v3/movie"))).toBe(true);
    expect(seen.some((url) => url.includes("mode=history"))).toBe(true);
    expect(seen.some((url) => url.includes("tautulli"))).toBe(false);
    expect(snap.sources.tautulli).toBeUndefined();
    expect(dash.media.plex.movies).toBe(412);
    expect(dash.media.plex.shows).toBe(86);
    expect(dash.media.plex.episodes).toBe(1840);
    expect((dash.media.plex as { sections?: number }).sections).toBe(2);
    expect(dash.media.plex.recentlyAdded[0]?.title).toBe("Arrival");
    expect(dash.media.dailyPlays).toHaveLength(14);
    expect(dash.media.dailyPlays.some((day) => day.total > 0)).toBe(true);
    expect(dash.media.playbackMix.total).toBeGreaterThan(0);
    expect(dash.media.tracearr.users[0]?.name).toBeTruthy();
    expect(dash.streams.active[0]?.title).toBe("Arrival");
    expect(dash.streams.active[0]?.city).toBe("London");
    expect(dash.streams.active[0]?.lat).toBe(51.5);
    expect(dash.media.seerr.movie).toBe(5);
    expect(dash.media.seerr.tv).toBe(3);
    expect(dash.media.seerr.requests[0]?.title).toBe("Heat 2");
    expect(dash.media.sonarr.seriesCount).toBe(1);
    expect(dash.media.sonarr.episodeFileCount).toBe(24);
    expect(dash.media.sonarr.upcoming[0]?.title).toBe("Andor");
    expect(dash.media.radarr.movieCount).toBe(2);
    expect(dash.media.radarr.sizeOnDiskBytes).toBe(20_000_000_000);
    expect(dash.media.radarr.upcoming[0]?.title).toBe("Heat 2");
    expect(dash.media.sabnzbd.daySize).toBe("18.2 GB");
    expect(dash.media.sabnzbd.weekSize).toBe("96.5 GB");
    expect(dash.media.sabnzbd.diskspace1).toBe(842.4);
    expect(dash.media.upcoming.length).toBeGreaterThan(0);
  });

  it("reads Plex library counts from section totalSize when Directory entries omit count", async () => {
    updateSource("plex", { fields: { token: "plex-token" } });

    const seen: string[] = [];
    setFetch(async (input) => {
      const url = String(input);
      seen.push(url);
      if (url.includes("/library/sections/1/all")) {
        return jsonResponse({ MediaContainer: { totalSize: 721, size: 0 } });
      }
      if (url.includes("/library/sections/2/all") && url.includes("type=4")) {
        return jsonResponse({ MediaContainer: { totalSize: 10845, size: 0 } });
      }
      if (url.includes("/library/sections/2/all")) {
        return jsonResponse({ MediaContainer: { totalSize: 299, size: 0 } });
      }
      if (url.includes("/library/sections/3/all")) {
        return jsonResponse({ MediaContainer: { size: 54 } });
      }
      if (url.includes("/library/sections")) {
        return jsonResponse({
          MediaContainer: {
            Directory: [
              { key: "1", type: "movie", title: "Movies" },
              { key: "2", type: "show", title: "Shows" },
              { key: "3", type: "artist", title: "Music" },
            ],
          },
        });
      }
      if (url.includes("/library/recentlyAdded")) {
        return jsonResponse({ MediaContainer: { Metadata: [] } });
      }
      if (url.includes("/status/sessions")) {
        return jsonResponse({ MediaContainer: { size: 0 } });
      }
      return jsonResponse({ error: "down" }, 503);
    });

    const snap = await collectSnapshot();
    const plex = (snap.dashboard as {
      media: {
        plex: {
          movies: number;
          shows: number;
          episodes: number;
          music: number;
          totalItems: number;
          sections: number;
        };
      };
    }).media.plex;

    expect(seen.some((url) => url.includes("/library/sections/1/all") && !url.includes("type=4"))).toBe(true);
    expect(seen.some((url) => url.includes("/library/sections/2/all") && !url.includes("type=4"))).toBe(true);
    expect(seen.some((url) => url.includes("/library/sections/2/all") && url.includes("type=4"))).toBe(true);
    expect(seen.some((url) => url.includes("/library/sections/3/all") && !url.includes("type=4"))).toBe(true);
    expect(plex.movies).toBe(721);
    expect(plex.shows).toBe(299);
    expect(plex.episodes).toBe(10845);
    expect(plex.music).toBe(54);
    expect(plex.totalItems).toBe(11919);
    expect(plex.sections).toBe(3);
  });
});
