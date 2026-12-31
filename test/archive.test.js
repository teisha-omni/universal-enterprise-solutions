import {test} from 'node:test';
import {DatabaseSync} from 'node:sqlite';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import worker from '../src/index.js';
import calendar from '../editorial/worker/calendar.js';

const host='https://universalenterprisesolutions.com';
const a='a'.repeat(64), b='b'.repeat(64);
const copy=n=>JSON.stringify({fields:calendar[n],sources:[['2026-01-01','<script>unsafe</script>','https://www.federalregister.gov/documents/test']]});
function setup(){
  const db=new DatabaseSync(':memory:');
  db.exec(readFileSync('editorial/worker/setup.sql','utf8'));
  db.prepare("INSERT INTO insights_issues(issue_date,copy,preview,batch,release_after) VALUES('2026-01-01',?,?,1,0)").run(copy(0),a);
  const env={ENVIRONMENT:'production',DB:{prepare:sql=>({bind:now=>({all:()=>({results:db.prepare(sql).all(now)})})})},
    ASSETS:{fetch:()=>new Response(readFileSync('public/sitemap.xml'))}};
  return {db,get:(path,method='GET')=>worker.fetch(new Request(host+path,{method}),env)};
}
const path='/insights/2026-01-01-bid-readiness/';
test('only released issues with a provider receipt enter the archive and sitemap',async()=>{
  const {db,get}=setup();
  async function hidden(){
    assert.equal((await get(path)).status,404);
    for(const uri of ['/insights/','/sitemap.xml']) assert.doesNotMatch(await (await get(uri)).text(),/bid-readiness|\$2,400/);
  }
  await hidden();
  db.exec("UPDATE insights_issues SET approved=preview; INSERT INTO insights_delivery(issue_date,subscriber,generation,token,state) VALUES('2026-01-01',1,'secret','secret-token','pending')");
  await hidden();
  db.exec("UPDATE insights_delivery SET provider='private-id',state='accepted'; UPDATE insights_issues SET release_after=9999999999999");
  await hidden();
  db.exec('UPDATE insights_issues SET release_after=0');
  const page=await get(path);
  assert.equal(page.headers.get('X-Robots-Tag'),null);
  const body=await page.text();
  assert.ok(body.includes(host+path));
  assert.equal(JSON.parse(body.match(/json">(.+?)<\/script>/)[1])['@type'],'Article');
  assert.doesNotMatch(body,/private-id|secret|a{64}|<script>unsafe/);
  assert.equal((await get(path,'HEAD')).body,null);
  for(const uri of ['/insights/','/sitemap.xml']) assert.ok((await (await get(uri)).text()).includes(path));
});
test('a replacement publishes only the selected bonus',async()=>{
  const {db,get}=setup();
  db.prepare('UPDATE insights_issues SET approved=?').run(b);
  db.exec("INSERT INTO insights_delivery(issue_date,subscriber,generation,token,state,provider) VALUES('2026-01-01',1,'secret','secret-token','delivered','receipt')");
  assert.equal((await get(path)).status,404);
  db.prepare("INSERT INTO insights_reserves VALUES('bonus-1',1,?,?)").run(copy(4),b);
  const xml=await (await get('/sitemap.xml')).text();
  assert.doesNotMatch(xml,/bid-readiness/);
  assert.match(xml,/past-performance/);
  assert.match(await (await get('/insights/2026-01-01-past-performance/')).text(),/Choosing past performance/);
});

test('branded approved article accepts official acquisition source and renders decision tools',async()=>{
 const {db,get}=setup();
 const synthetic={layout:'ues-navy-v1',issue_number:'01',fields:calendar[0],sources:[['2026-01-01','Official source','https://www.acquisition.gov/far/52.237-1']],tool:{heading:'Illustrative tool',columns:['Item','Cost'],rows:[['Example','$1']],note:'Hypothetical'}};
 db.prepare("UPDATE insights_issues SET copy=?,approved=preview").run(JSON.stringify(synthetic));
 assert.equal((await get(path)).status,404);
 db.exec("INSERT INTO insights_delivery(issue_date,subscriber,generation,token,provider,state) VALUES('2026-01-01',1,'secret','secret-token','receipt','accepted')");
 const html=await(await get(path)).text();assert.match(html,/Illustrative tool/);assert.match(html,/acquisition\.gov\/far\/52\.237-1/);assert.doesNotMatch(html,/secret-token|a{64}/);
});
