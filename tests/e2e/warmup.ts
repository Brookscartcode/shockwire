/** Warm the production server so the first parallel tests don't hit cold routes. */
export default async function warmup() {
  const base = `http://localhost:${process.env.E2E_PORT ?? 3100}`;
  const routes = ["/", "/booming", "/declining", "/social", "/profile", "/hotspots", "/database", "/settings", "/stocks/NVDA", "/methodology", "/api/quotes?symbols=NVDA"];
  for (let pass = 0; pass < 2; pass++) {
    await Promise.all(routes.map((r) => fetch(base + r).then((res) => res.text()).catch(() => "")));
  }
}
