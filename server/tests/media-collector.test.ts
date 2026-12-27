import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { collectSnapshot } from "../src/lib/collect.js";
import {
  shapeArrCalendar,
  shapeArrLibrary,
  shapeMediaPipeline,
  shapePlexLibrary,
  shapeTautulliPlays,
  shapeTautulliStreamMix,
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
    expect(shaped.recentlyAdded).toHaveLength(2);
    expect(shaped.recentlyAdded[0]?.title).toBe("Arrival");
    expect(shaped.recentlyAdded[0]?.type).toBe("movie");
    expect(shaped.recentlyAdded[1]?.title).toBe("Severance - E5");
    expect(shaped.recentlyAdded[0]?.addedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it("shapes Tautulli 14-day plays and stream-type mix", () => {
    const plays = shapeTautulliPlays({
      response: {
        data: {
          categories: Array.from({ length: 16 }, (_, index) => `2026-12-${String(index + 12).padStart(2, "0")}`),
          series: [
            { name: "Movies", data: Array.from({ length: 16 }, (_, index) => index) },
            { name: "TV", data: Array.from({ length: 16 }, (_, index) => index + 2) },
            { name: "Music", data: Array.from({ length: 16 }, () => 1) },
          ],
        },
      },
    });
    expect(plays).toHaveLength(14);
    expect(plays[0]?.date).toBe("2026-12-14");
    expect(plays[13]?.movies).toBe(15);
    expect(plays[13]?.tv).toBe(17);
    expect(plays[13]?.total).toBe(33);

    const mix = shapeTautulliStreamMix({
      response: {
        data: {
          categories: ["2026-12-26", "2026-12-27"],
          series: [
            { name: "Direct Play", data: [4, 6] },
            { name: "Direct Stream", data: [1, 2] },
            { name: "Transcode", data: [3, 1] },
          ],
        },
      },
    });
    expect(mix).toEqual({ directPlay: 10, directStream: 3, transcode: 4, total: 17 });

    const fallback = shapeTautulliStreamMix(null, [
      { playback: "direct play" },
      { playback: "transcode" },
      { playback: "direct stream" },
    ]);
    expect(fallback.directPlay).toBe(1);
    expect(fallback.directStream).toBe(1);
    expect(fallback.transcode).toBe(1);
    expect(fallback.total).toBe(3);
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

  it("collects Plex, Tautulli, Arr, Seerr, and SABnzbd media extras", async () => {
    updateSource("plex", { fields: { token: "plex-token" } });
    updateSource("tautulli", { fields: { apiKey: "tautulli-key" } });
    updateSource("seerr", { fields: { apiKey: "seerr-key" } });
    updateSource("sonarr", { fields: { apiKey: "sonarr-key" } });
    updateSource("radarr", { fields: { apiKey: "radarr-key" } });
    updateSource("sabnzbd", { fields: { apiKey: "sab-key" } });

    const seen: string[] = [];
    setFetch(async (input) => {
      const url = String(input);
      seen.push(url);
      if (url.includes("/library/sections/2/all")) {
        return jsonResponse({ MediaContainer: { totalSize: 1840, size: 0 } });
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
      if (url.includes("cmd=get_plays_by_date")) {
        return jsonResponse({
          response: {
            data: {
              categories: Array.from({ length: 14 }, (_, index) => `2026-12-${String(index + 14).padStart(2, "0")}`),
              series: [
                { name: "Movies", data: Array.from({ length: 14 }, () => 3) },
                { name: "TV", data: Array.from({ length: 14 }, () => 5) },
              ],
            },
          },
        });
      }
      if (url.includes("cmd=get_plays_by_stream_type")) {
        return jsonResponse({
          response: {
            data: {
              series: [
                { name: "Direct Play", data: [8, 9] },
                { name: "Direct Stream", data: [2, 1] },
                { name: "Transcode", data: [3, 4] },
              ],
            },
          },
        });
      }
      if (url.includes("cmd=get_users")) {
        return jsonResponse({ response: { data: [{ friendly_name: "David", plays: 42, duration: 9000 }] } });
      }
      if (url.includes("cmd=get_home_stats")) {
        return jsonResponse({ response: { data: { top_users: [{ user: "David", total_plays: 42 }] } } });
      }
      if (url.includes("cmd=get_activity")) {
        return jsonResponse({ response: { data: { stream_count: 0, sessions: [] } } });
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
      media: {
        plex: { movies: number; shows: number; episodes: number; recentlyAdded: Array<{ title: string }> };
        tautulli: { playsByDate: Array<{ movies: number; tv: number; total: number }>; streamMix: { directPlay: number; transcode: number; total: number } };
        seerr: { movie: number; tv: number; requests: Array<{ createdAt: string; title: string }> };
        sonarr: { seriesCount: number; episodeFileCount: number; upcoming: Array<{ title: string }> };
        radarr: { movieCount: number; sizeOnDiskBytes: number; upcoming: Array<{ title: string }> };
        sabnzbd: { daySize: string; weekSize: string; monthSize: string; totalSize: string; diskspace1: number };
        upcoming: Array<{ title: string }>;
      };
    };

    expect(seen.some((url) => url.includes("/library/sections"))).toBe(true);
    expect(seen.some((url) => url.includes("/library/recentlyAdded"))).toBe(true);
    expect(seen.some((url) => url.includes("cmd=get_plays_by_date"))).toBe(true);
    expect(seen.some((url) => url.includes("cmd=get_plays_by_stream_type"))).toBe(true);
    expect(seen.some((url) => url.includes("/api/v3/series"))).toBe(true);
    expect(seen.some((url) => url.includes("/api/v3/movie"))).toBe(true);
    expect(seen.some((url) => url.includes("mode=history"))).toBe(true);
    expect(dash.media.plex.movies).toBe(412);
    expect(dash.media.plex.shows).toBe(86);
    expect(dash.media.plex.episodes).toBe(1840);
    expect(dash.media.plex.recentlyAdded[0]?.title).toBe("Arrival");
    expect(dash.media.tautulli.playsByDate).toHaveLength(14);
    expect(dash.media.tautulli.playsByDate[0]?.total).toBe(8);
    expect(dash.media.tautulli.streamMix.directPlay).toBe(17);
    expect(dash.media.tautulli.streamMix.transcode).toBe(7);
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
});
