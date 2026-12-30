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
function reviewFixture() {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync(new URL("./setup.sql", import.meta.url), "utf8"));
  db.exec(`CREATE TABLE subscribers(id INTEGER PRIMARY KEY,email TEXT,status TEXT,confirmed_at TEXT,unsubscribed_at TEXT,unsubscribe_token_hash TEXT);
 INSERT INTO subscribers VALUES(1,'test@example.invalid','Confirmed','y',null,'a'),(2,'pending@example.invalid','Pending Confirmation',null,null,null),(3,'removed@example.invalid','Confirmed','y','y','c')`);
  const DB = {
    prepare: (q) => ({
      run: () => db.prepare(q).run(),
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
    RESEND_INSIGHTS_API_KEY: "fake",
    ORIGIN: "https://ues-insights-review.test.workers.dev",
  };
  return {db,env};
}
test("review, approval, consent, idempotency, unsubscribe and report", async (t) => {
  const {db,env} = reviewFixture();
  const messages = [];
  let clock = now;
  const tick = () =>
    run(
      env,
      clock,
      async (e, k, m) => {
        messages.push(m);
        return "fake-id";
      },
      lookup,
    );
  await tick();
  env.MODE = " REVIEW ";
  env.ORIGIN = " https://UES-INSIGHTS-REVIEW.test.workers.dev/ ";
  await tick();
  env.MODE = "review";
  assert.equal(messages.length, 1);
  assert.equal(new Set(messages[0].html.match(/[a-f0-9]{64}/g)).size, 6);
  for (const date of ["2027-01-11", "2027-01-18", "2027-01-25", "2027-02-01"])
    assert.ok(messages[0].html.includes(date));
  assert.match(messages[0].html, /&lt;Rule&gt;/);
  assert.doesNotMatch(messages[0].html, /Fake/);
  env.MODE = "delivery";
  env.APPROVED_DIGESTS = "wrong";
  await tick();
  assert.equal(messages.length, 1);
  env.APPROVED_DIGESTS = db
    .prepare("SELECT preview FROM insights_issues")
    .get().preview;
  await tick();
  assert.equal(messages.length, 1);
  assert.deepEqual(messages[0].to, [env.REVIEWER]);
  clock = new Date(now.getTime() + 7 * 86400000 - 1);
  await tick();
  assert.equal(messages.length, 1);
  clock = new Date(clock.getTime() + 1);
  await tick();
  assert.deepEqual(messages[1].to, ["test@example.invalid"]);
  const link = messages[1].headers["List-Unsubscribe"].slice(1, -1);
  assert.match(messages[1].html, /ILLUSTRATIVE BID BUDGET/);
  assert.match(messages[1].html, /#c8ec74/);
  assert.ok(messages[1].html.includes(link));
  assert.doesNotMatch(messages[1].html, /Approval reference|Preview only|<script/);
  const status = () =>
    db.prepare("SELECT status FROM subscribers WHERE id=1").get().status;
  await worker.fetch(new Request(link), env);
  assert.equal(status(), "Confirmed");
  await worker.fetch(new Request(link, { method: "POST" }), env);
  assert.equal(status(), "Unsubscribed");
  db.exec(
    "UPDATE subscribers SET status='Confirmed',unsubscribed_at=NULL,unsubscribe_token_hash='new' WHERE id=1",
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
  clock = new Date(now.getTime() + 14 * 86400000);
  await tick();
  assert.equal(messages.length, 3);
  clock = new Date(now.getTime() + 28 * 86400000);
  await tick();
  assert.equal(messages.length, 4);
  assert.match(messages[3].html, /2027-02-08/);
  await tick();
  assert.equal(messages.length, 4);
  const old = db
    .prepare(
      "SELECT preview FROM insights_issues WHERE issue_date='2027-02-08'",
    )
    .get().preview;
  db.exec(
    "UPDATE insights_issues SET copy=json_set(copy,'$.fields[1]','Revised subject') WHERE issue_date='2027-02-08'",
  );
  await tick();
  assert.equal(messages.length, 5);
  assert.match(messages[4].html, /Revised subject/);
  assert.equal(messages[4].html.match(/[a-f0-9]{64}/g).length, 1);
  env.APPROVED_DIGESTS = old;
  clock = new Date(clock.getTime() + 7 * 86400000);
  await tick();
  assert.equal(messages.length, 5);
  const extra = db
    .prepare(
      "SELECT * FROM insights_reserves ORDER BY batch DESC,issue_date LIMIT 1",
    )
    .get();
  env.APPROVED_DIGESTS = "2027-02-15:" + extra.preview;
  clock = new Date(clock.getTime() + 7 * 86400000);
  await tick();
  assert.equal(messages.length, 6);
  assert.equal(messages[5].subject, JSON.parse(extra.copy).fields[1]);
  await tick();
  assert.equal(messages.length, 7);
  env.APPROVED_DIGESTS = "2027-02-22:" + extra.preview;
  clock = new Date(clock.getTime() + 7 * 86400000);
  await tick();
  assert.equal(messages.length, 7);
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
    RESEND_INSIGHTS_API_KEY: "fake",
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
  env.APPROVED_DIGESTS = db
    .prepare("SELECT preview FROM insights_issues")
    .get().preview;
  await assert.rejects(
    run(env, new Date(now.getTime() + 7 * 86400000), mail, lookup),
    /timeout/,
  );
  await run(env, new Date("2027-02-01T12:00:00Z"), mail, lookup);
  assert.equal(attempts, 1);
  assert.equal(
    db.prepare("SELECT report FROM insights_issues").get().report,
    "reserved 1",
  );
});

test("review diagnostics list keys only and never promote an invalid delivery mode", async () => {
  const env = {MODE:"review", REVIEWER:" private@example.invalid ", RESEND_INSIGHTS_API_KEY:"private", ORIGIN:" https://ues-insights-review.test.workers.dev/ "};
  await assert.rejects(run(env), { message:"Missing or invalid review settings: DB, ADDRESS" });
  await assert.rejects(run({...env,ORIGIN:env.ORIGIN.trim()+"bad",REVIEWER:"bad",RESEND_INSIGHTS_API_KEY:" "}),
    {message:"Missing or invalid review settings: DB, ADDRESS, RESEND_INSIGHTS_API_KEY, REVIEWER, ORIGIN"});
  await assert.rejects(run({...env,MODE:"DELIVERY"}), /Invalid MODE/);
});

test("review recovery is single-use, scoped to the reviewer and preserves approval references", async () => {
  const {db,env} = reviewFixture();
  const sent = [];
  const tick = () => run(env, now, async (_, key, msg) => {
    sent.push({key,msg});
    return "receipt";
  },lookup);
  await tick();
  env.REVIEW_RETRY_ID = "review-recovery-01";
  await tick();
  await tick();
  assert.equal(sent.length,2);
  assert.notEqual(sent[0].key,sent[1].key);
  assert.deepEqual(sent[0].msg,sent[1].msg);
  assert.deepEqual(sent[1].msg.to,[env.REVIEWER]);
  assert.equal(db.prepare("SELECT receipt FROM insights_review_retries").get().receipt,"receipt");
  env.MODE = "delivery";
  await assert.rejects(tick(),/requires review mode/);
  env.MODE = "review";
  env.REVIEW_RETRY_ID = "review-recovery-02";
  await assert.rejects(run(env, now, async () => {throw Error("timeout")},lookup), /timeout/);
  await tick();
  assert.equal(sent.length,2);
  assert.equal(db.prepare("SELECT count(*) AS n FROM insights_delivery").get().n,0);
});
