import { createServer } from "node:http";

// CI has no hosted database. Serve the published path from the phase 2 seed
// and an empty catalog for the signed-out browser tests.
const path = {
  id: "11111111-1111-4111-8111-111111111111",
  slug: "getting-started-with-blogen",
  title: "Getting started with Blogen",
  purpose: "A short curated path through foundational posts on reading, writing, and thoughtful publishing.",
  estimated_minutes: 24,
  is_published: true,
};

createServer((request, response) => {
  const { pathname, searchParams } = new URL(request.url, "http://localhost");
  response.setHeader("Content-Type", "application/json");
  if (pathname === "/rest/v1/rpc/public_platform_stats") {
    return response.end(JSON.stringify([{ published_posts: 0, authors_with_posts: 0, categories_with_posts: 0 }]));
  }
  if (!["GET", "HEAD"].includes(request.method) || !pathname.startsWith("/rest/v1/")) {
    response.writeHead(404).end();
    return;
  }
  const slug = searchParams.get("slug");
  const matches = pathname === "/rest/v1/reading_paths" &&
    (!slug || slug === "eq." + path.slug) &&
    searchParams.get("is_published") === "eq.true";
  const rows = matches ? [path] : [];
  response.setHeader("Content-Range", matches ? "0-0/1" : "*/0");
  response.end(JSON.stringify(rows));
}).listen(54329, "127.0.0.1");
