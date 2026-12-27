import { describe, expect, it } from "vitest";
import {
  counterRateHistory,
  joinContainerTelemetry,
  shapeContainersDetailed,
  shapeHostTelemetry,
  shapeWan,
} from "../src/lib/dashboard.js";

describe("dashboard rate history", () => {
  it("derives per-host RX/TX rates from cumulative net counters", () => {
    const hosts = shapeHostTelemetry({
      cpu: [{ time: "2026-12-27T11:00:10Z", host: "odin", cpu: "cpu-total", usage_idle: 70 }],
      net: [
        { time: "2026-12-27T11:00:00Z", host: "odin", interface: "eth0", bytes_recv: 1_000, bytes_sent: 400 },
        { time: "2026-12-27T11:00:10Z", host: "odin", interface: "eth0", bytes_recv: 2_000, bytes_sent: 900 },
        { time: "2026-12-27T11:00:00Z", host: "loki", interface: "eth0", bytes_recv: 5_000, bytes_sent: 1_000 },
        { time: "2026-12-27T11:00:10Z", host: "loki", interface: "eth0", bytes_recv: 6_500, bytes_sent: 1_400 },
      ],
      disk: [{ time: "2026-12-27T11:00:10Z", host: "odin", path: "/", used_percent: 55, used: 550, total: 1000 }],
    });

    const odin = hosts.find((host) => host.host === "odin");
    const loki = hosts.find((host) => host.host === "loki");
    expect(odin?.network.rxBps).toBe(100);
    expect(odin?.network.txBps).toBe(50);
    expect(odin?.rxHistory).toEqual([{ time: "2026-12-27T11:00:10Z", value: 100 }]);
    expect(odin?.txHistory).toEqual([{ time: "2026-12-27T11:00:10Z", value: 50 }]);
    expect(odin?.network.rxHistory).toEqual(odin?.rxHistory);
    expect(loki?.rxHistory[0]?.value).toBe(150);
    expect(loki?.txHistory[0]?.value).toBe(40);
    expect(odin?.diskPercent).toBe(55);
  });

  it("exposes host swap utilization from mem samples", () => {
    const hosts = shapeHostTelemetry({
      cpu: [{ time: "2026-12-27T11:00:10Z", host: "odin", cpu: "cpu-total", usage_idle: 70 }],
      mem: [{ time: "2026-12-27T11:00:10Z", host: "odin", used_percent: 48, swap_used: 1_200, swap_total: 8_000, swap_used_percent: 15 }],
    });
    expect(hosts[0]?.mem.swapPercent).toBe(15);
    expect(hosts[0]?.mem.swapUsedBytes).toBe(1200);
    expect(hosts[0]?.mem.swapTotalBytes).toBe(8000);
  });

  it("converts cumulative WAN counters into non-negative Mbps rates", () => {
    const wan = shapeWan(
      { ip: "203.0.113.10", bytes_recv: 2_500_000, bytes_sent: 500_000 },
      [
        { time: "2026-12-27T11:00:10Z", bytes_recv: 2_500_000, bytes_sent: 500_000 },
        { time: "2026-12-27T11:00:00Z", bytes_recv: 1_250_000, bytes_sent: 250_000 },
        { time: "2026-12-27T10:59:50Z", bytes_recv: 0, bytes_sent: 0 },
      ],
      [],
    );

    expect(wan.rxBps).toBe(125000);
    expect(wan.txBps).toBe(25000);
    expect(wan.rxHistory.map((point) => point.value)).toEqual([1, 1]);
    expect(wan.txHistory.map((point) => point.value)).toEqual([0.2, 0.2]);
    expect(wan.rxHistory.every((point) => point.value >= 0)).toBe(true);
  });

  it("keeps already-rate WAN samples when the series fluctuates", () => {
    const history = counterRateHistory(
      [
        { time: "2026-12-27T11:00:00Z", bytes_recv: 40 },
        { time: "2026-12-27T11:00:10Z", bytes_recv: 55 },
        { time: "2026-12-27T11:00:20Z", bytes_recv: 42 },
      ],
      ["bytes_recv"],
      { asMbps: true },
    );
    expect(history.map((point) => point.value)).toEqual([40, 55, 42]);
  });

  it("drops negative WAN counter deltas after a reset", () => {
    const history = counterRateHistory(
      [
        { time: "2026-12-27T11:00:00Z", bytes_recv: 9_000_000 },
        { time: "2026-12-27T11:00:10Z", bytes_recv: 10_250_000 },
        { time: "2026-12-27T11:00:20Z", bytes_recv: 100 },
        { time: "2026-12-27T11:00:30Z", bytes_recv: 1_250_100 },
      ],
      ["bytes_recv"],
      { asMbps: true },
    );
    expect(history.map((point) => point.value)).toEqual([1, 1]);
    expect(history.every((point) => point.value >= 0)).toBe(true);
  });

  it("computes per-container live network and disk I/O rates from sample deltas", () => {
    const detailed = shapeContainersDetailed(
      [{ Id: "abc", Names: ["/plex"], Image: "plex", State: "running", Status: "Up 2 hours", Created: 1700000000 }],
      {},
    );
    const joined = joinContainerTelemetry(detailed, {
      docker_container_net: [
        { time: "2026-12-27T11:00:00Z", container_name: "plex", rx_bytes: 4_000, tx_bytes: 1_000 },
        { time: "2026-12-27T11:00:10Z", container_name: "plex", rx_bytes: 9_000, tx_bytes: 3_000 },
      ],
      docker_container_blkio: [
        {
          time: "2026-12-27T11:00:00Z",
          container_name: "plex",
          io_service_bytes_recursive_read: 2_000,
          io_service_bytes_recursive_write: 500,
        },
        {
          time: "2026-12-27T11:00:10Z",
          container_name: "plex",
          io_service_bytes_recursive_read: 4_000,
          io_service_bytes_recursive_write: 1_500,
        },
      ],
    });

    expect(joined.items[0]?.netRxBytes).toBe(9000);
    expect(joined.items[0]?.netTxBytes).toBe(3000);
    expect(joined.items[0]?.netRxBps).toBe(500);
    expect(joined.items[0]?.netTxBps).toBe(200);
    expect(joined.items[0]?.blockReadBps).toBe(200);
    expect(joined.items[0]?.blockWriteBps).toBe(100);
  });

  it("sorts unhealthy and high-usage containers ahead of idle ones", () => {
    const detailed = shapeContainersDetailed(
      [
        { Id: "1", Names: ["/idle"], State: "running", Status: "Up 2 days" },
        { Id: "2", Names: ["/busy"], State: "running", Status: "Up 2 days" },
        { Id: "3", Names: ["/dead"], State: "exited", Status: "Exited (0) 3 hours ago" },
      ],
      {},
    );
    const joined = joinContainerTelemetry(detailed, {
      docker_container_cpu: [
        { time: "2026-12-27T11:00:10Z", container_name: "idle", usage_percent: 2 },
        { time: "2026-12-27T11:00:10Z", container_name: "busy", usage_percent: 48 },
        { time: "2026-12-27T11:00:10Z", container_name: "dead", usage_percent: 0 },
      ],
      docker_container_mem: [
        { time: "2026-12-27T11:00:10Z", container_name: "idle", usage_percent: 4 },
        { time: "2026-12-27T11:00:10Z", container_name: "busy", usage_percent: 18 },
        { time: "2026-12-27T11:00:10Z", container_name: "dead", usage_percent: 0 },
      ],
    });
    expect(joined.items.map((item) => item.name)).toEqual(["dead", "busy", "idle"]);
  });
});
