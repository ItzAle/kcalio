const base = process.env.LOAD_BASE_URL ?? "http://127.0.0.1:3000";
const cookie = process.env.LOAD_COOKIE ?? "";
const rounds = Number(process.env.LOAD_ROUNDS ?? "8");
const concurrency = Number(process.env.LOAD_CONCURRENCY ?? "4");

async function hit(path, body) {
  const started = Date.now();
  const response = await fetch(`${base}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(cookie ? { cookie } : {}),
    },
    body: JSON.stringify(body),
  });
  return { status: response.status, ms: Date.now() - started };
}

async function runBatch(label, path, body) {
  const jobs = Array.from({ length: concurrency }, () => hit(path, body));
  const results = await Promise.all(jobs);
  const statuses = results.map((item) => item.status).join(",");
  const avg = Math.round(results.reduce((sum, item) => sum + item.ms, 0) / results.length);
  console.log(`${label} status=${statuses} avgMs=${avg}`);
}

for (let round = 1; round <= rounds; round += 1) {
  console.log(`round ${round}`);
  await runBatch("supermarket-search", "/api/supermarket-search", { query: "leche" });
  await runBatch("generate-menu", "/api/generate-menu", { locale: "es" });
}
