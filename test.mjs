import assert from "node:assert/strict";
import test from "node:test";
import { createAppServer } from "./server.mjs";

async function withServer(run) {
  const server = createAppServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  try {
    await run(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve())),
    );
  }
}

async function postTriage(baseUrl, body, { raw } = {}) {
  const response = await fetch(`${baseUrl}/api/triage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: raw ?? JSON.stringify(body),
  });
  return { status: response.status, data: await response.json() };
}

test("empty input returns 400 invalid_input", async () => {
  await withServer(async (baseUrl) => {
    for (const body of [{ text: "" }, { text: "   " }, {}, { text: 1 }, null]) {
      const { status, data } = await postTriage(
        baseUrl,
        body,
        body === null ? { raw: "not-json" } : undefined,
      );
      assert.equal(status, 400);
      assert.equal(data.status, "invalid_input");
    }
  });
});

test("model timeout returns manual_review and clears draft fields", async () => {
  await withServer(async (baseUrl) => {
    const { status, data } = await postTriage(baseUrl, {
      text: "Нужна помощь [timeout]",
    });
    assert.equal(status, 200);
    assert.deepEqual(data, {
      status: "manual_review",
      topic: null,
      draft: null,
    });
  });
});

test("model error / bad payload return manual_review", async () => {
  await withServer(async (baseUrl) => {
    for (const marker of ["[error]", "[bad-json]", "[bad-topic]", "[empty-draft]"]) {
      const { status, data } = await postTriage(baseUrl, {
        text: `Заявка ${marker}`,
      });
      assert.equal(status, 200);
      assert.equal(data.status, "manual_review");
      assert.equal(data.topic, null);
      assert.equal(data.draft, null);
    }
  });
});

test("successful triage returns topic and draft", async () => {
  await withServer(async (baseUrl) => {
    const { status, data } = await postTriage(baseUrl, {
      text: "Подскажите стоимость доставки",
    });
    assert.equal(status, 200);
    assert.equal(data.status, "ready");
    assert.equal(data.topic, "pricing");
    assert.equal(typeof data.draft, "string");
    assert.ok(data.draft.trim());
  });
});
