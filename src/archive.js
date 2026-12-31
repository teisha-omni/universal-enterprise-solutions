import { validateBranded } from "../editorial/worker/branded.mjs";
const site = 'https://universalenterprisesolutions.com';
const root = '/insights/';
const topics = {
  'Bid readiness': 'Government contract bid decisions: is the proposal worth the cost?',
  'Partner commitments': 'How to evaluate teaming partners for government contracts',
  Pricing: 'Government contract pricing: costs your estimate may miss',
  Amendments: 'How to track solicitation amendments and bid deadlines',
  'Past performance': 'Choosing past performance examples for a government bid',
  Mobilization: 'Contract mobilization: preparing for the first day of work',
  Changes: 'How to handle requests outside the contract scope',
  Invoicing: 'Contract invoicing: how to prevent payment delays',
  Pipeline: 'How to prioritize government contracting opportunities',
  Quality: 'Contract quality control and acceptance criteria',
  Continuity: 'Staffing continuity for critical contract roles',
  Closeout: 'Contract closeout documentation checklist'
};
const escape = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');

// Approval may designate a reserve instead of the original. Never fall back to
// the original when the approved reserve is absent. Select no recipient data.
export const released = `
SELECT i.issue_date,
 CASE WHEN i.approved=i.preview THEN i.copy ELSE r.copy END AS article
FROM insights_issues i
LEFT JOIN insights_reserves r ON i.approved<>i.preview
 AND r.batch=i.batch AND r.preview=i.approved
WHERE length(i.approved)=64 AND i.release_after<=?
 AND EXISTS(SELECT 1 FROM insights_delivery d WHERE d.issue_date=i.issue_date
 AND length(d.provider)>0 AND d.state NOT IN ('pending','reserved','cancelled'))
ORDER BY i.issue_date DESC`;

function edition({issue_date: date, article}) {
  if (!article || !/^\d{4}-\d\d-\d\d$/.test(date)) return;
  let copy; try{copy=JSON.parse(article);}catch{return;}
  const {fields:f,sources} = copy;
  if (copy.layout==='ues-navy-v1' ? !validateBranded(copy) :
      copy.layout!=null || !Array.isArray(f) || f.length!==9 || !f.every(x=>typeof x==='string' && x.trim()) ||
      !Array.isArray(sources) || !sources.every(x=>Array.isArray(x) && x.length===3 &&
        x.every(y=>typeof y==='string') && /^https:\/\/www\.federalregister\.gov\/documents\/[\w/-]+$/.test(x[2]))) return;
  const topic=f[0].replace(/^\d{4}-\d\d-\d\d \/ /,'');
  const title=Object.hasOwn(topics,topic) ? topics[topic] : f[1];
  const slug=topic.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'') || 'brief';
  return {date,title,description:f[2],path:root+date+'-'+slug+'/',f,sources,branded:copy.layout==='ues-navy-v1'?copy:null};
}

function decisionTool(t){
 if(!t)return '';
 return '<aside><h2>'+escape(t.heading)+'</h2><div style="overflow-x:auto"><table style="border-collapse:collapse;width:100%"><thead><tr>'+t.columns.map(x=>'<th scope="col" style="border:1px solid #ddd;padding:8px;text-align:left">'+escape(x)+'</th>').join('')+'</tr></thead><tbody>'+t.rows.map(r=>'<tr>'+r.map(x=>'<td style="border:1px solid #ddd;padding:8px">'+escape(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'+(t.note?'<p>'+escape(t.note)+'</p>':'')+'</aside>';
}
function articleBody({f,sources,date,branded}) {
  const sections=f.slice(5,8).map((text,i)=>{
    const parts=text.split(' | ');
    const heading=parts.length>1 ? parts.shift() : ['Contracting','Compliance','Project delivery'][i];
    return '<h2>'+escape(heading)+'</h2><p>'+escape(parts.join(' | '))+'</p>';
  }).join('');
  return `<p class="intro">${escape(f[3])}</p><p>${escape(f[4])}</p>${decisionTool(branded?.tool)}${sections}${decisionTool(branded?.comparison)}
  <aside><h2>This week’s checklist</h2><ul>${f[8].split(' | ').map(t=>'<li>'+escape(t)+'</li>').join('')}</ul></aside>
  <h2>${branded?'Official reading':'Federal Register reading list'}</h2><ul>${sources.map(([day,label,url])=>`<li><a href="${escape(url)}">${escape(label)}</a> · ${escape(day)}</li>`).join('')}</ul>
  ${branded?.source_note?'<p>'+escape(branded.source_note)+'</p>':''}
  ${branded?.cta?'<h2>'+escape(branded.cta.heading)+'</h2><p>'+escape(branded.cta.body)+'</p>':''}
  <p><a href="/#contracting">Explore our contracting services</a> · <a href="/#contact">Discuss your project</a></p>
  <a href="/insights/">← All editions</a>`;
}

function html(items,item) {
  const title=item?.title || 'Government contracting and compliance insights';
  const description=item?.description || 'Read UES Insights for practical guidance on bidding, regulatory changes and delivering government contracts.';
  const url=site+(item?.path || root);
  const org={'@type':'Organization',name:'Universal Enterprise Solutions',url:site+'/'};
  const schema={'@context':'https://schema.org',url,description,...(item ?
    {'@type':'Article',headline:title,datePublished:item.date,author:org,publisher:org,mainEntityOfPage:url} :
    {'@type':'CollectionPage',name:title,publisher:org})};
  const list=items.map(x=>`<section><time>${x.date}</time><h2><a href="${x.path}">${escape(x.title)}</a></h2><p>${escape(x.description)}</p></section>`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${escape(title)} | UES Insights</title><link rel="canonical" href="${url}">
  <meta name="description" content="${escape(description)}"><meta property="og:title" content="${escape(title)}">
  <meta property="og:description" content="${escape(description)}"><meta property="og:url" content="${url}">
  <meta property="og:type" content="${item?'article':'website'}"><meta property="og:image" content="${site}/social-preview-v2.png">
  <script type="application/ld+json">${JSON.stringify(schema).replaceAll('<','\\u003c')}</script>
  <style>body{margin:0;color:#142b45;background:#faf9f6;font:18px/1.65 system-ui;overflow-wrap:anywhere}
  nav,footer{background:#142b45;color:white;padding:22px 6%;display:flex;align-items:center;justify-content:space-between;gap:20px;flex-wrap:wrap}
  a{color:#175476;text-underline-offset:4px}nav a,footer a{color:white}main{max-width:740px;margin:6vh auto;padding:0 6% 6vh}
  h1,h2{font:normal clamp(34px,5vw,56px)/1.1 Georgia;margin:18px 0}h2{font-size:28px;margin-top:32px}
  small,time{font:bold 14px system-ui;letter-spacing:2px;color:#765523}section{border-top:1px solid #bcaf97;padding:24px 0}
  aside{background:#eee9dd;padding:12px 24px;border-left:4px solid #986e2c}.intro{font-size:1.23em}li{margin-bottom:12px}</style></head>
  <body><nav><a href="/">Universal Enterprise Solutions</a><a href="/#insights">Subscribe</a></nav>
  <main><article><small>UES INSIGHTS ${item?' / '+item.date:''}</small><h1>${escape(title)}</h1>
  ${item?articleBody(item):`<p class="intro">${description}</p>${list || '<aside>Our first edition is coming soon. <a href="/#insights">Subscribe to receive it by email</a>.</aside>'}`}
  </article></main><footer><a href="/#insights">Subscribe to UES Insights</a><a href="/privacy">Privacy</a></footer></body></html>`;
}

export async function archive(request,env,path) {
  const xml=path==='/sitemap.xml';
  const respond=(body,status=200)=>new Response(request.method==='HEAD'?null:body,{status,headers:{
    'Content-Type':(xml?'application/xml':'text/html')+'; charset=utf-8','Cache-Control':'no-cache'}});
  let items;
  try {
    const rows=env.DB ? (await env.DB.prepare(released).bind(Date.now()).all()).results : [];
    items=rows.map(edition).filter(Boolean);
  } catch {
    if (xml) return env.ASSETS.fetch(request);
    return respond('Insights temporarily unavailable',503);
  }
  if (xml) {
    const base=await env.ASSETS.fetch(new Request(site+path));
    if (!base.ok) return respond('',503);
    const links=[root,...items.map(x=>x.path)].map(p=>'<url><loc>'+site+p+'</loc></url>').join('\n');
    return respond((await base.text()).replace('</urlset>',links+'</urlset>'));
  }
  const item=items.find(x=>x.path===path);
  return item || path===root ? respond(html(items,item)) : respond('Edition unavailable',404);
}

