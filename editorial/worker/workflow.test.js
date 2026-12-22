import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import worker, { run, research } from "./index.js";
const now = new Date("2027-01-04T16:00:00Z");
const lookup = () =>
  research(now, async () =>
    Response.json({
      results: [
        {
          title: "<Rule>",
          html_url: "https://www.federalregister.gov/documents/2027/01/01/test",
          publication_date: "2027-01-01",
        },
        {
          title: "Fake",
          html_url: "https://example.org/",
          publication_date: "2027-01-01",
        },
      ],
    }),
  );
test("review, approval, consent, idempotency, unsubscribe and report", async (t) => {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync(new URL("./setup.sql", import.meta.url), "utf8"));
  db.exec(`CREATE TABLE subscribers(id INTEGER PRIMARY KEY,email TEXT,status TEXT,confirmed_at TEXT,unsubscribed_at TEXT,unsubscribe_token_hash TEXT);
 INSERT INTO subscribers VALUES(1,'test@example.invalid','Confirmed','y',null,'a'),(2,'pending@example.invalid','Pending Confirmation',null,null,null),(3,'removed@example.invalid','Confirmed','y','y','c')`);
  const DB = {
    prepare: (q) => ({
      bind: (...a) => ({
        first: () => db.prepare(q).get(...a),
        run: () => db.prepare(q).run(...a),
        all: () => ({ results: db.prepare(q).all(...a) }),
      }),
    }),
    batch: (xs) => xs.map((x) => x.run()),
  };
  const env = {
    DB,
    MODE: "review",
    ADDRESS: "test address",
    REVIEWER: "editor@example.invalid",
    RESEND_API_KEY: "fake",
    ORIGIN: "https://ues-insights-review.test.workers.dev",
  };
  const messages = [];
  const tick = () =>
    run(
      env,
      now,
      async (e, k, m) => {
        messages.push(m);
        return "fake-id";
      },
      lookup,
    );
  await tick();
  await tick();
  assert.equal(messages.length, 1);
  assert.match(messages[0].html, /&lt;Rule&gt;/);
  assert.doesNotMatch(messages[0].html, /Fake/);
  env.MODE = "delivery";
  env.APPROVED_DIGEST = "wrong";
  await tick();
  assert.equal(messages.length, 1);
  env.APPROVED_DIGEST = db
    .prepare("SELECT preview FROM insights_issues")
    .get().preview;
  await tick();
  assert.deepEqual(messages[1].to, ["test@example.invalid"]);
  const link = messages[1].headers["List-Unsubscribe"].slice(1, -1);
  const status = () =>
    db.prepare("SELECT status FROM subscribers WHERE id=1").get().status;
  await worker.fetch(new Request(link), env);
  assert.equal(status(), "Confirmed");
  await worker.fetch(new Request(link, { method: "POST" }), env);
  assert.equal(status(), "Unsubscribed");
  db.exec(
    "UPDATE subscribers SET status='Confirmed',unsubscribe_token_hash='new' WHERE id=1",
  );
  await worker.fetch(new Request(link, { method: "POST" }), env);
  assert.equal(status(), "Confirmed");
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ last_event: "delivered" }),
  );
  await tick();
  await tick();
  assert.equal(messages.length, 3);
  assert.match(messages[2].text, /delivered 1/);
  env.ADDRESS = "changed";
  await assert.rejects(tick, /changed/);
});
test("disabled and unavailable sources", async () => {
  await run({ MODE: "off" });
  await assert.rejects(
    research(now, async () => new Response("", { status: 403 })),
  );
  await assert.rejects(
    research(now, async () => Response.json({ results: [] })),
  );
});
test("ambiguous provider failure leaves a single reservation", async () => {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync(new URL("./setup.sql", import.meta.url), "utf8"));
  db.exec(`CREATE TABLE subscribers(id INTEGER PRIMARY KEY,email TEXT,status TEXT,confirmed_at TEXT,unsubscribed_at TEXT,unsubscribe_token_hash TEXT);
 INSERT INTO subscribers VALUES(1,'test@example.invalid','Confirmed','y',null,'a')`);
  const DB = {
    prepare: (q) => ({
      bind: (...a) => ({
        first: () => db.prepare(q).get(...a),
        run: () => db.prepare(q).run(...a),
        all: () => ({ results: db.prepare(q).all(...a) }),
      }),
    }),
    batch: (xs) => xs.map((x) => x.run()),
  };
  const env = {
    DB,
    MODE: "review",
    ADDRESS: "test address",
    REVIEWER: "editor@example.invalid",
    RESEND_API_KEY: "fake",
    ORIGIN: "https://ues-insights-review.test.workers.dev",
  };
  let attempts = 0;
  const mail = async (e, k) => {
    if (k.startsWith("issue-")) {
      attempts++;
      throw Error("timeout");
    }
  };
  await run(env, now, mail, lookup);
  env.MODE = "delivery";
  env.APPROVED_DIGEST = db
    .prepare("SELECT preview FROM insights_issues")
    .get().preview;
  await assert.rejects(run(env, now, mail, lookup), /timeout/);
  await run(env, new Date("2027-02-01T12:00:00Z"), mail, lookup);
  assert.equal(attempts, 1);
  assert.equal(
    db.prepare("SELECT report FROM insights_issues").get().report,
    "reserved 1",
  );
});
