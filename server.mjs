import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { classify } from "./mock-ai.mjs";

const html = await readFile(new URL("./index.html", import.meta.url));
const ALLOWED_TOPICS = new Set(["delivery", "pricing", "other"]);
const MODEL_TIMEOUT_MS = 300;

function json(response, status, body) {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(body));
}

async function readRawBody(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  return Buffer.concat(chunks).toString("utf8");
}

function isValidModelResult(result) {
  return (
    result &&
    typeof result === "object" &&
    ALLOWED_TOPICS.has(result.topic) &&
    typeof result.draft === "string" &&
    result.draft.trim() !== ""
  );
}

export async function handleTriage(request, response) {
  let payload;
  try {
    payload = JSON.parse(await readRawBody(request));
  } catch {
    return json(response, 400, { status: "invalid_input" });
  }

  const text = payload?.text;
  if (typeof text !== "string" || text.trim() === "") {
    return json(response, 400, { status: "invalid_input" });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), MODEL_TIMEOUT_MS);

  try {
    let raw;
    try {
      raw = await classify(text, { signal: controller.signal });
    } catch {
      return json(response, 200, {
        status: "manual_review",
        topic: null,
        draft: null,
      });
    }

    let result;
    try {
      result = JSON.parse(raw);
    } catch {
      return json(response, 200, {
        status: "manual_review",
        topic: null,
        draft: null,
      });
    }

    if (!isValidModelResult(result)) {
      return json(response, 200, {
        status: "manual_review",
        topic: null,
        draft: null,
      });
    }

    return json(response, 200, {
      status: "ready",
      topic: result.topic,
      draft: result.draft,
    });
  } finally {
    clearTimeout(timer);
  }
}

export function createAppServer() {
  return createServer(async (request, response) => {
    if (request.method === "GET" && request.url === "/") {
      response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      response.end(html);
      return;
    }
    if (request.method !== "POST" || request.url !== "/api/triage") {
      return json(response, 404, { status: "not_found" });
    }
    try {
      await handleTriage(request, response);
    } catch {
      json(response, 500, { status: "server_error" });
    }
  });
}

const isDirectRun =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectRun) {
  const port = Number(process.env.PORT || 3000);
  createAppServer().listen(port, "127.0.0.1", () => {
    console.log(`Listening on http://127.0.0.1:${port}`);
  });
}
