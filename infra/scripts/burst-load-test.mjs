#!/usr/bin/env node
/**
 * CueDeck v2 Burst Load Test (Zero-Dependency Node 20 Script)
 *
 * Fires 200 multi-source URL save requests (YouTube, YouTube Shorts, Blog,
 * LinkedIn, X, and Other links — including Idea-to-Build saves with notes &
 * priority) at http://localhost:4000/api/v1/items, verifies p50/p95/p99 save
 * latency (<150ms SLO), and polls ingestion completion plus RabbitMQ &
 * Prometheus telemetry.
 *
 * Usage:
 *   node infra/scripts/burst-load-test.mjs
 *   node infra/scripts/burst-load-test.mjs --count=200 --concurrency=20
 *   node infra/scripts/burst-load-test.mjs --dry-run
 */

import { performance } from "node:perf_hooks";

const DEFAULT_CONFIG = {
  apiUrl: process.env.CUEDECK_API_URL || "http://localhost:4000/api/v1",
  rabbitmqMgmtUrl: process.env.RABBITMQ_MGMT_URL || "http://localhost:15672",
  rabbitmqUser: process.env.RABBITMQ_USER || "cuedeck",
  rabbitmqPass: process.env.RABBITMQ_PASS || "cuedeck_dev_password",
  prometheusUrl: process.env.PROMETHEUS_URL || "http://localhost:9090",
  email: process.env.CUEDECK_LOADTEST_EMAIL || "loadtest@cuedeck.dev",
  password: process.env.CUEDECK_LOADTEST_PASSWORD || "CueDeckLoadTest123!",
  token: process.env.CUEDECK_TOKEN || "",
  count: 200,
  concurrency: 20,
  targetP99Ms: 150,
  pollTimeoutSec: 60,
  pollIntervalMs: 2000,
  dryRun: false,
};

function parseArgs(argv) {
  const cfg = { ...DEFAULT_CONFIG };
  for (const arg of argv) {
    if (arg === "--dry-run") {
      cfg.dryRun = true;
    } else if (arg === "--help" || arg === "-h") {
      printUsage();
      process.exit(0);
    } else if (arg.startsWith("--")) {
      const [rawKey, ...rest] = arg.slice(2).split("=");
      const value = rest.join("=");
      switch (rawKey) {
        case "api-url":
          cfg.apiUrl = value.replace(/\/$/, "");
          break;
        case "rabbitmq-mgmt-url":
          cfg.rabbitmqMgmtUrl = value.replace(/\/$/, "");
          break;
        case "prometheus-url":
          cfg.prometheusUrl = value.replace(/\/$/, "");
          break;
        case "email":
          cfg.email = value;
          break;
        case "password":
          cfg.password = value;
          break;
        case "token":
          cfg.token = value;
          break;
        case "count":
          cfg.count = Math.max(1, Number.parseInt(value, 10) || 200);
          break;
        case "concurrency":
          cfg.concurrency = Math.max(1, Number.parseInt(value, 10) || 20);
          break;
        case "target-p99-ms":
          cfg.targetP99Ms = Math.max(1, Number.parseFloat(value) || 150);
          break;
        case "poll-timeout-sec":
          cfg.pollTimeoutSec = Math.max(0, Number.parseInt(value, 10) || 60);
          break;
        default:
          console.warn(`Unknown option: --${rawKey}`);
      }
    }
  }
  return cfg;
}

function printUsage() {
  console.log(`CueDeck v2 Burst Load Test (Node 20+, zero dependencies)

Options:
  --count=200                                Number of URL save requests to fire (default: 200)
  --concurrency=20                           Concurrent in-flight requests (default: 20)
  --api-url=http://localhost:4000/api/v1     CueDeck API base URL
  --rabbitmq-mgmt-url=http://localhost:15672 RabbitMQ Management HTTP URL
  --prometheus-url=http://localhost:9090     Prometheus base URL
  --email=loadtest@cuedeck.dev               Auth email (auto-register or login)
  --password=...                             Auth password
  --token=...                                Optional pre-existing Bearer JWT
  --target-p99-ms=150                        SLO threshold in ms (default: 150)
  --poll-timeout-sec=60                      Max seconds to poll async ingestion completion (0 skips)
  --dry-run                                  Validate payload generation & stats without network calls
`);
}

const IDEA_PRIORITIES = ["high", "medium", "low"];

const SAMPLE_SOURCES = [
  {
    platform: "youtube",
    buildPayload(runId, index) {
      const videoIds = [
        "dQw4w9WgXcQ",
        "8aGhZQkoFbQ",
        "N3AkSS5hXMA",
        "W6NZfCO5SIk",
        "rfscVS0vtbw",
      ];
      const vid = videoIds[index % videoIds.length];
      return {
        url: `https://www.youtube.com/watch?v=${vid}&cuedeck_burst=${runId}_${index}`,
        sourceType: "youtube",
        title: `Systems Architecture Deep Dive #${index + 1}`,
        authorName: "CueDeck Engineering Talks",
        savedExcerpt:
          "Architectural walkthrough covering durable queues, permanent cover archiving, and instant Meilisearch indexing.",
      };
    },
  },
  {
    platform: "youtube_short",
    buildPayload(runId, index) {
      const shortIds = [
        "kJQP7kiw5Fk",
        "3JZ_D3ELwOQ",
        "fJ9rUzIMcZQ",
        "L_jWHffIx5E",
      ];
      const sid = shortIds[index % shortIds.length];
      return {
        url: `https://www.youtube.com/shorts/${sid}?cuedeck_burst=${runId}_${index}`,
        sourceType: "youtube_short",
        title: `60-Second Postgres Index Trick #${index + 1}`,
        authorName: "CueDeck Quick Tips",
        savedExcerpt:
          "Use partial GIN indexes to keep multi-tenant search queries under 10ms without bloating write throughput.",
      };
    },
  },
  {
    platform: "blog",
    buildPayload(runId, index) {
      const slugs = [
        "distributed-queues-with-rabbitmq",
        "webp-cover-pipelines-in-go",
        "meilisearch-media-items-indexing",
        "offline-first-delta-sync",
        "keda-autoscaling-burst-workers",
      ];
      const slug = slugs[index % slugs.length];
      return {
        url: `https://engineering.cuedeck.dev/posts/${slug}?burst=${runId}_${index}`,
        sourceType: "blog",
        title: `Engineering Note: ${slug.replace(/-/g, " ")} (#${index + 1})`,
        authorName: "CueDeck Staff Engineering",
        savedExcerpt:
          "A concise breakdown of decoupling <150ms link capture from asynchronous cover optimization and full-text search indexing.",
      };
    },
  },
  {
    platform: "linkedin",
    buildPayload(runId, index) {
      return {
        url: `https://www.linkedin.com/posts/cuedeck-engineering_media-pipeline-${runId}-${index}`,
        sourceType: "linkedin",
        title: `How we eliminated broken bookmark previews with MinIO + WebP (#${index + 1})`,
        authorName: "CueDeck Architecture Team",
        savedExcerpt:
          "Third-party CDN URLs expire quickly on social platforms. Archiving permanent covers and blurhash placeholders keeps every card crisp forever.",
      };
    },
  },
  {
    platform: "x",
    buildPayload(runId, index) {
      return {
        url: `https://x.com/cuedeck_eng/status/${1800000000000000000n + BigInt(index)}?burst=${runId}_${index}`,
        sourceType: "x",
        title: `Scaling Go media workers with KEDA (#${index + 1})`,
        authorName: "@cuedeck_eng",
        savedExcerpt:
          "Decoupling save latency (<150ms) from permanent cover archiving and media_items indexing via RabbitMQ queues keeps capture instant across devices.",
      };
    },
  },
  {
    platform: "other",
    buildPayload(runId, index) {
      const resources = [
        "https://github.com/kedacore/keda",
        "https://docs.meilisearch.com/reference/api/search",
        "https://orm.drizzle.team/docs/overview",
        "https://v2.tauri.app/start/",
      ];
      const base = resources[index % resources.length];
      return {
        url: `${base}?cuedeck_burst=${runId}_${index}`,
        sourceType: "other",
        title: `Reference Tooling & Docs Link #${index + 1}`,
        authorName: "Open Source Docs",
        savedExcerpt:
          "Saved reference documentation and implementation blueprint for upcoming CueDeck platform features.",
      };
    },
  },
];

function buildBurstPayloads(count, runId) {
  const payloads = [];
  for (let i = 0; i < count; i += 1) {
    const source = SAMPLE_SOURCES[i % SAMPLE_SOURCES.length];
    const body = source.buildPayload(runId, i);
    const isIdea = i % 3 === 0;

    if (isIdea) {
      body.isIdea = true;
      body.ideaPriority = IDEA_PRIORITIES[i % IDEA_PRIORITIES.length];
      body.ideaNotes = `Implement this pattern in CueDeck v2 benchmark run ${runId} (item #${i + 1}).`;
      if (i % 6 === 0) {
        body.repoUrl = `https://github.com/cuedeck/experiments/tree/main/idea-${i + 1}`;
      }
    } else {
      body.isIdea = false;
    }

    payloads.push({
      index: i,
      platform: source.platform,
      isIdea,
      body,
    });
  }
  return payloads;
}

function percentile(sortedValues, p) {
  if (sortedValues.length === 0) return 0;
  const idx = Math.min(
    sortedValues.length - 1,
    Math.max(0, Math.ceil((p / 100) * sortedValues.length) - 1)
  );
  return sortedValues[idx];
}

function computeLatencyStats(samples) {
  if (samples.length === 0) {
    return { count: 0, min: 0, mean: 0, p50: 0, p95: 0, p99: 0, max: 0 };
  }
  const sorted = [...samples].sort((a, b) => a - b);
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  return {
    count: sorted.length,
    min: sorted[0],
    mean: sum / sorted.length,
    p50: percentile(sorted, 50),
    p95: percentile(sorted, 95),
    p99: percentile(sorted, 99),
    max: sorted[sorted.length - 1],
  };
}

async function authenticate(cfg) {
  if (cfg.token) {
    return cfg.token;
  }

  const loginUrl = `${cfg.apiUrl}/auth/login`;
  const registerUrl = `${cfg.apiUrl}/auth/register`;

  let res = await fetch(loginUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: cfg.email, password: cfg.password }),
  });

  if (!res.ok) {
    res = await fetch(registerUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: cfg.email,
        password: cfg.password,
        displayName: "CueDeck Load Tester",
      }),
    });
  }

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(
      `Authentication failed (HTTP ${res.status}): ${body.slice(0, 300)}`
    );
  }

  const data = await res.json();
  const token =
    data.accessToken ||
    data.access_token ||
    data.token ||
    data.data?.accessToken ||
    data.data?.access_token;

  if (!token) {
    throw new Error(
      `Auth response succeeded but no access token field was found: ${JSON.stringify(data).slice(0, 200)}`
    );
  }
  return token;
}

async function runBurst(cfg, token, payloads) {
  const results = new Array(payloads.length);
  let cursor = 0;
  const startedAt = performance.now();

  async function worker() {
    while (true) {
      const idx = cursor;
      cursor += 1;
      if (idx >= payloads.length) return;

      const task = payloads[idx];
      const t0 = performance.now();
      try {
        const res = await fetch(`${cfg.apiUrl}/items`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(task.body),
        });
        const elapsedMs = performance.now() - t0;
        let itemId = null;
        if (res.ok) {
          const json = await res.json().catch(() => ({}));
          itemId = json.id || json.item?.id || json.data?.id || null;
        }
        results[idx] = {
          index: task.index,
          platform: task.platform,
          isIdea: task.isIdea,
          ok: res.ok,
          status: res.status,
          elapsedMs,
          itemId,
        };
      } catch (err) {
        const elapsedMs = performance.now() - t0;
        results[idx] = {
          index: task.index,
          platform: task.platform,
          isIdea: task.isIdea,
          ok: false,
          status: 0,
          elapsedMs,
          itemId: null,
          error: err instanceof Error ? err.message : String(err),
        };
      }
    }
  }

  const workerCount = Math.min(cfg.concurrency, payloads.length);
  await Promise.all(Array.from({ length: workerCount }, () => worker()));
  const totalElapsedMs = performance.now() - startedAt;
  return { results, totalElapsedMs };
}

async function fetchRabbitMQQueues(cfg) {
  const queues = ["ingest.metadata", "ingest.cover", "ingest.search", "ingest.dlq"];
  const authHeader = `Basic ${Buffer.from(`${cfg.rabbitmqUser}:${cfg.rabbitmqPass}`).toString("base64")}`;
  const snapshot = {};

  for (const queue of queues) {
    try {
      const res = await fetch(
        `${cfg.rabbitmqMgmtUrl}/api/queues/%2F/${encodeURIComponent(queue)}`,
        { headers: { Authorization: authHeader } }
      );
      if (!res.ok) {
        snapshot[queue] = { status: `HTTP ${res.status}` };
        continue;
      }
      const q = await res.json();
      snapshot[queue] = {
        ready: q.messages_ready ?? 0,
        unacked: q.messages_unacknowledged ?? 0,
        consumers: q.consumers ?? 0,
      };
    } catch {
      return null;
    }
  }
  return snapshot;
}

async function queryPrometheus(cfg, expr) {
  try {
    const url = new URL(`${cfg.prometheusUrl}/api/v1/query`);
    url.searchParams.set("query", expr);
    const res = await fetch(url);
    if (!res.ok) return null;
    const json = await res.json();
    if (json.status !== "success") return null;
    return json.data?.result ?? [];
  } catch {
    return null;
  }
}

async function pollIngestionCompletion(cfg, token, itemIds) {
  if (cfg.pollTimeoutSec <= 0 || itemIds.length === 0) {
    return null;
  }

  const tracked = new Set(itemIds);
  const deadline = Date.now() + cfg.pollTimeoutSec * 1000;
  let lastSummary = { pending: tracked.size, ready: 0, partial: 0, failed: 0 };

  console.log(
    `\nPolling ingestion completion for ${tracked.size} items (timeout: ${cfg.pollTimeoutSec}s)...`
  );

  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${cfg.apiUrl}/items?limit=${Math.max(250, tracked.size)}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const json = await res.json();
        const items = Array.isArray(json)
          ? json
          : Array.isArray(json.items)
            ? json.items
            : Array.isArray(json.data)
              ? json.data
              : [];

        const counts = { pending: 0, ready: 0, partial: 0, failed: 0 };
        let matched = 0;
        for (const item of items) {
          if (!tracked.has(item.id)) continue;
          matched += 1;
          const st = item.ingestStatus || item.ingest_status || "pending";
          if (st in counts) counts[st] += 1;
          else counts.pending += 1;
        }
        if (matched < tracked.size) {
          counts.pending += tracked.size - matched;
        }
        lastSummary = counts;

        const rmq = await fetchRabbitMQQueues(cfg);
        const rmqSummary = rmq
          ? Object.entries(rmq)
              .map(([k, v]) =>
                typeof v.ready === "number" ? `${k}=${v.ready}(unacked:${v.unacked})` : `${k}=${v.status}`
              )
              .join(" ")
          : "rabbitmq-unreachable";

        console.log(
          `  [poll] ready=${counts.ready} partial=${counts.partial} pending=${counts.pending} failed=${counts.failed} | ${rmqSummary}`
        );

        if (counts.pending === 0) {
          return { completed: true, counts };
        }
      }
    } catch (err) {
      console.warn(
        `  [poll] transient error: ${err instanceof Error ? err.message : String(err)}`
      );
    }

    await new Promise((resolve) => setTimeout(resolve, cfg.pollIntervalMs));
  }

  return { completed: false, counts: lastSummary };
}

async function printPrometheusTelemetry(cfg) {
  const [ingestJobs, coverP95, dlqDepth] = await Promise.all([
    queryPrometheus(cfg, "sum by (source_type, status) (cuedeck_ingest_jobs_total)"),
    queryPrometheus(
      cfg,
      "histogram_quantile(0.95, sum by (le) (rate(cuedeck_cover_processing_duration_seconds_bucket[5m])))"
    ),
    queryPrometheus(cfg, 'sum(rabbitmq_queue_messages_ready{queue="ingest.dlq"})'),
  ]);

  if (!ingestJobs && !coverP95 && !dlqDepth) {
    console.log("\nPrometheus telemetry: unreachable (skipping).");
    return;
  }

  console.log("\n=== Prometheus Telemetry Snapshot ===");
  if (ingestJobs && ingestJobs.length > 0) {
    for (const row of ingestJobs) {
      console.log(
        `  cuedeck_ingest_jobs_total{source_type="${row.metric.source_type || "unknown"}", status="${row.metric.status || "unknown"}"} = ${row.value?.[1]}`
      );
    }
  } else {
    console.log("  cuedeck_ingest_jobs_total: no samples yet");
  }

  if (coverP95 && coverP95.length > 0) {
    const val = Number.parseFloat(coverP95[0].value?.[1] ?? "NaN");
    console.log(
      `  cover_processing_p95: ${Number.isFinite(val) ? `${(val * 1000).toFixed(1)} ms` : "n/a"}`
    );
  }
  if (dlqDepth && dlqDepth.length > 0) {
    console.log(`  ingest.dlq ready depth: ${dlqDepth[0].value?.[1]}`);
  }
}

async function main() {
  const cfg = parseArgs(process.argv.slice(2));
  const runId = Date.now().toString(36);
  const payloads = buildBurstPayloads(cfg.count, runId);

  const byPlatform = payloads.reduce((acc, p) => {
    acc[p.platform] = (acc[p.platform] || 0) + 1;
    return acc;
  }, {});
  const ideasCount = payloads.filter((p) => p.isIdea).length;

  console.log("=== CueDeck v2 Burst Load Test ===");
  console.log(`Target API:   ${cfg.apiUrl}/items`);
  console.log(`Requests:     ${cfg.count} (concurrency=${cfg.concurrency})`);
  console.log(`Sources:      ${JSON.stringify(byPlatform)}`);
  console.log(`Intents:      ideas=${ideasCount}, watch_or_read_once=${cfg.count - ideasCount}`);
  console.log(`SLO Target:   p99 < ${cfg.targetP99Ms}ms`);

  if (cfg.dryRun) {
    const synthetic = payloads.map((_, i) => 12 + ((i * 7) % 85));
    const stats = computeLatencyStats(synthetic);
    console.log("\n[dry-run] Payload generation & latency math verified:");
    console.log(
      `  sample p50=${stats.p50.toFixed(1)}ms p95=${stats.p95.toFixed(1)}ms p99=${stats.p99.toFixed(1)}ms`
    );
    console.log(`  sample idea payload[0]:     ${JSON.stringify(payloads[0].body)}`);
    console.log(`  sample standard payload[5]: ${JSON.stringify(payloads[5].body)}`);
    process.exit(0);
  }

  console.log("\nAuthenticating...");
  const token = await authenticate(cfg);

  console.log(`Firing ${cfg.count} burst save requests...`);
  const { results, totalElapsedMs } = await runBurst(cfg, token, payloads);

  const succeeded = results.filter((r) => r.ok);
  const failed = results.filter((r) => !r.ok);
  const ideaSucceeded = succeeded.filter((r) => r.isIdea).length;
  const allLatencies = results.map((r) => r.elapsedMs);
  const stats = computeLatencyStats(allLatencies);
  const rps = (results.length / (totalElapsedMs / 1000)).toFixed(1);

  console.log("\n=== Save API Burst Results ===");
  console.log(`Total time:   ${(totalElapsedMs / 1000).toFixed(2)}s (${rps} req/s)`);
  console.log(`Succeeded:    ${succeeded.length}/${results.length} (ideas=${ideaSucceeded})`);
  console.log(`Failed:       ${failed.length}/${results.length}`);
  console.log(`Latency min:  ${stats.min.toFixed(1)} ms`);
  console.log(`Latency mean: ${stats.mean.toFixed(1)} ms`);
  console.log(`Latency p50:  ${stats.p50.toFixed(1)} ms`);
  console.log(`Latency p95:  ${stats.p95.toFixed(1)} ms`);
  console.log(`Latency p99:  ${stats.p99.toFixed(1)} ms (SLO < ${cfg.targetP99Ms} ms)`);
  console.log(`Latency max:  ${stats.max.toFixed(1)} ms`);

  if (failed.length > 0) {
    console.log("\nSample failures:");
    for (const f of failed.slice(0, 5)) {
      console.log(
        `  #${f.index} (${f.platform}): status=${f.status} ${f.error ? `error=${f.error}` : ""}`
      );
    }
  }

  const itemIds = succeeded.map((r) => r.itemId).filter(Boolean);
  const pollResult = await pollIngestionCompletion(cfg, token, itemIds);
  if (pollResult) {
    console.log(
      `\nIngestion Poll Result (${pollResult.completed ? "COMPLETED" : "TIMED OUT"}): ${JSON.stringify(pollResult.counts)}`
    );
  }

  const finalRmq = await fetchRabbitMQQueues(cfg);
  if (finalRmq) {
    console.log("\n=== RabbitMQ Queue Snapshot ===");
    for (const [queue, info] of Object.entries(finalRmq)) {
      console.log(`  ${queue.padEnd(16)} ${JSON.stringify(info)}`);
    }
  } else {
    console.log("\nRabbitMQ Management API: unreachable (skipping).");
  }

  await printPrometheusTelemetry(cfg);

  const sloPassed = failed.length === 0 && stats.p99 < cfg.targetP99Ms;
  console.log(`\nOverall SLO Status: ${sloPassed ? "PASS" : "FAIL"}`);
  process.exit(sloPassed ? 0 : 1);
}

main().catch((err) => {
  console.error(`Load test fatal error: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
