import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import worker, { run as execute, research } from "./index.js";
import calendar from "./calendar.js";
async function run(env, time = new Date(), mail, lookup, delay = 0, cron = "*/15 * * * *") {
  const original = Date.now;
  Date.now = () => time.getTime() + delay;
  try {
    return await execute(env, time, mail, lookup, { cron, scheduledTime: time.getTime() });
  } finally {
    Date.now = original;
  }
}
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
  assert.match(messages[1].html, /32 hours × \$75 = \$2,400/);
  assert.match(messages[1].html, /ues-emblem\.png/);
  assert.match(messages[1].html, /#0c3157/);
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
  const extra = db.prepare("SELECT * FROM insights_issues WHERE json_extract(copy,'$.bonus')=1 AND release_after>? ORDER BY release_after LIMIT 1").get(clock.getTime());
  assert.ok(extra);
  env.APPROVED_DIGESTS = extra.preview;
  clock = new Date(extra.release_after);
  await tick();
  assert.equal(messages.length, 6);
  assert.equal(messages[5].subject, JSON.parse(extra.copy).fields[1]);
  await tick();
  assert.equal(messages.length, 7);
  const schedule = db.prepare("SELECT issue_date,copy FROM insights_issues WHERE batch=(SELECT MAX(batch) FROM insights_issues) ORDER BY issue_date").all();
  assert.equal(schedule.length,6);
  assert.equal(schedule.filter(r=>JSON.parse(r.copy).bonus===true).length,2);
  assert.equal(new Set(schedule.map(r=>r.issue_date)).size,6);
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


test("legacy reserve can still be selected once; promoted reserves never regenerate or replace", async()=>{
 const {db,env}=reviewFixture();
 const mails=[];const mail=async(e,k,m)=>{mails.push(m);return "mock-receipt";};
 await run(env,now,mail,lookup);
 const batch=db.prepare("SELECT MAX(batch) AS b FROM insights_issues").get().b;
 const row=db.prepare("SELECT * FROM insights_issues ORDER BY issue_date LIMIT 1").get();
 const legacy=JSON.parse(row.copy);delete legacy.layout;delete legacy.issue_number;
 const reserve='legacy-bonus-1';
 db.prepare("INSERT INTO insights_reserves(issue_date,copy,batch) VALUES(?,?,?)").run(reserve,JSON.stringify(legacy),batch);
 await run(env,now,mail,lookup);
 const reference=db.prepare("SELECT preview FROM insights_reserves WHERE issue_date=?").get(reserve).preview;
 assert.ok(reference);
 const promoted={...JSON.parse(row.copy),promoted_reserve:reserve};
 db.prepare("INSERT INTO insights_issues(issue_date,copy,batch,release_after) VALUES(?,?,?,?)").run("2027-01-10",JSON.stringify(promoted),batch,now.getTime()+6*86400000);
 await run(env,now,mail,lookup);
 const latest=mails.at(-1).html;assert.match(latest,/2027-01-10/);assert.doesNotMatch(latest,/legacy-bonus-1/);
 env.MODE="delivery";env.APPROVED_DIGESTS=row.issue_date+":"+reference;
 await run(env,new Date(row.release_after),mail,lookup);
 assert.equal(db.prepare("SELECT count(*) AS n FROM insights_delivery").get().n,0);
});
test("synthetic six-date branded batch has valid sources and fresh approval digests",async()=>{
 const {db,env}=reviewFixture(),mails=[];
 const dates=["2027-01-06","2027-01-13","2027-01-20","2027-01-27","2027-01-11","2027-01-22"];
 // All values below are synthetic (calendar starters are public repository fixtures).
 const plan=dates.map((date,i)=>({date,copy:{layout:"ues-navy-v1",issue_number:String(i+1).padStart(2,"0"),fields:[date+" / "+calendar[i][0],...calendar[i].slice(1)],sources:[["2026-12-30","Official example source","https://www.acquisition.gov/far/52.237-1"]],tool:{heading:i===0?"Illustrative bid budget":i===1?"Illustrative teaming commitment card":"Illustrative decision tool",columns:["Item","Example"],rows:[["Example","One"]],note:"Synthetic"},cta:{heading:"Discuss your project",body:"Example statement"}}}));
 const batch=Date.parse("2026-12-30T03:45:59Z");for(const {date,copy} of plan){
  db.prepare("INSERT INTO insights_issues(issue_date,copy,batch,release_after,preview) VALUES(?,?,?,?,?)").run(date,JSON.stringify(copy),batch,Date.parse(date+"T03:45:59Z"),"a".repeat(64));
 }
 const reviewTime=new Date("2026-12-31T16:17:00Z");
 const tick=(time=reviewTime)=>run(env,time,async(e,k,m)=>{mails.push(m);return "mock-receipt";},lookup);
 await tick();assert.equal(mails.length,1);assert.deepEqual(mails[0].to,[env.REVIEWER]);
 assert.equal(new Set(mails[0].html.match(/[a-f0-9]{64}/g)).size,6);
 assert.match(mails[0].html,/ues-emblem\.png/);assert.match(mails[0].html,/ILLUSTRATIVE BID BUDGET/);assert.match(mails[0].html,/ILLUSTRATIVE TEAMING COMMITMENT CARD/);
 const rs=db.prepare("SELECT * FROM insights_issues").all();assert.equal(rs.length,6);assert.ok(rs.every(r=>r.preview!=="a".repeat(64)));
 env.MODE="delivery";env.APPROVED_DIGESTS="a".repeat(64);await tick(new Date("2027-01-06T04:00:00Z"));assert.equal(mails.length,1);assert.equal(db.prepare("SELECT count(*) AS n FROM insights_delivery").get().n,0);
 env.APPROVED_DIGESTS=rs.find(x=>x.issue_date==='2027-01-06').preview;await tick(new Date("2027-01-06T04:00:00Z"));assert.equal(mails.length,2);assert.deepEqual(mails[1].to,["test@example.invalid"]);assert.match(mails[1].html,/Unsubscribe/);
});

test("only the release cron slot can start subscriber delivery", async () => {
  const {db, env} = reviewFixture();
  const mails = [];
  const mail = async (_, key) => { mails.push(key); return "mock"; };
  await run(env, now, mail, lookup, 0, "17 16 * * *");
  assert.equal(mails.length, 1);
  const slot = Date.parse("2027-01-11T16:15:00Z");
  db.prepare("UPDATE insights_issues SET release_after=? WHERE issue_date=?")
    .run(slot, "2027-01-11");
  env.MODE = "delivery";
  env.APPROVED_DIGESTS = db.prepare("SELECT preview FROM insights_issues ORDER BY release_after").get().preview;
  await execute(env, new Date(slot), mail, lookup);
  for (const [offset, delay, cron] of [
    [-900000, 0], [0, -1], [0, 120000], [0, 900000], [0, 0, "manual"],
    [120000, 0, "17 16 * * *"], [900000, 0], [16 * 3600000, 0],
  ]) await run(env, new Date(slot + offset), mail, lookup, delay, cron);
  assert.equal(db.prepare("SELECT count(*) n FROM insights_delivery").get().n, 0);
  assert.equal(mails.length, 1);
  await run(env, new Date(slot + 59000), mail, lookup, 30000);
  assert.equal(mails.length, 2);
  db.exec("UPDATE insights_delivery SET state='pending'");
  await run(env, new Date(slot), mail, lookup, 95000);
  await run(env, new Date(slot + 900000), mail, lookup);
  assert.equal(mails.length, 2);
});
