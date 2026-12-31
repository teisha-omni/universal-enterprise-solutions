// New versioned layout. Legacy copies must continue to use the original renderer,
// ensuring released digests and reconciliation stay unchanged.
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const base='https://universalenterprisesolutions.com';
const str=(x,max=5000)=>typeof x==='string'&&x.trim()&&x.length<=max;
export function officialSource(url){
 if(typeof url!=='string'||url.length>1500)return false;
 try{const u=new URL(url);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&!u.hash&&!u.search&&((u.hostname==='www.federalregister.gov'&&/^\/documents\/[\w/-]+$/.test(u.pathname))||(u.hostname==='www.acquisition.gov'&&/^\/far\/[a-z0-9./-]+\/?$/.test(u.pathname)));}catch{return false;}
}
const validTool=t=>t==null||(str(t.heading,300)&&Array.isArray(t.columns)&&t.columns.length>=2&&t.columns.length<=4&&t.columns.every(x=>str(x,300))&&Array.isArray(t.rows)&&t.rows.length>=1&&t.rows.length<=12&&t.rows.every(r=>Array.isArray(r)&&r.length===t.columns.length&&r.every(x=>str(x,300)))&&(t.note==null||typeof t.note==='string'&&t.note.length<=1000));
export function validateBranded(c){
 return c?.layout==='ues-navy-v1'&&Array.isArray(c.fields)&&c.fields.length===9&&c.fields.every(s=>str(s,12000))
 &&/^\d{2,4}$/.test(c.issue_number||'')&&Array.isArray(c.sources)&&c.sources.length>0&&c.sources.length<=12
 &&c.sources.every(x=>Array.isArray(x)&&x.length===3&&/^\d{4}-\d{2}-\d{2}$/.test(x[0])&&str(x[1],600)&&officialSource(x[2]))
 &&validTool(c.tool)&&validTool(c.comparison)&&(c.cta==null||str(c.cta.heading,250)&&str(c.cta.body,1000))
 &&(c.source_note==null||typeof c.source_note==='string'&&c.source_note.length<=2000);
}
function card(t){
 if(!t)return '';
 return `<div style="background:#f4f7fa;border:1px solid #d7e2eb;padding:18px;margin:22px 0"><strong style="font:bold 12px Arial;letter-spacing:1px;color:#41627a">${esc(t.heading.toUpperCase())}</strong><table width="100%" cellspacing="0" cellpadding="8" style="border-collapse:collapse;font:14px/1.45 Arial;color:#19344b;margin-top:12px"><thead><tr>${t.columns.map(x=>'<th align="left" style="background:#e7f0f7;border-bottom:1px solid #d7e2eb">'+esc(x)+'</th>').join('')}</tr></thead><tbody>${t.rows.map(r=>'<tr>'+r.map(x=>'<td valign="top" style="border-bottom:1px solid #d7e2eb">'+esc(x)+'</td>').join('')+'</tr>').join('')}</tbody></table>${t.note?'<p style="font:13px/1.5 Arial;color:#576d80;margin:12px 0 0">'+esc(t.note)+'</p>':''}</div>`;
}
export function renderBranded(c,address,link){
 if(!validateBranded(c))throw Error('Invalid branded draft');
 const [edition,subject,preview,title,intro,...sections]=c.fields;
 const topic=edition.split(' / ').at(-1),day=edition.split(' / ')[0];
 const cta=c.cta||{heading:'Discuss your project with UES.',body:'UES provides principal-led management consulting, regulatory coordination and project delivery support.'};
 const footer='Universal Enterprise Solutions, LLC · '+esc(address)+'<br>'+ (link?'<a style="color:#175c91" href="'+esc(link)+'">Unsubscribe</a>':'Preview only · Personal unsubscribe link added at delivery');
 const resources=c.sources.map(([date,name,url])=>'<p style="margin:6px 0"><a style="color:#175c91" href="'+esc(url)+'">'+esc(name)+'</a> · '+esc(date)+'</p>').join('');
 return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#ffffff" style="max-width:640px;margin:auto;table-layout:fixed;overflow-wrap:anywhere;font:16px/1.6 Arial,Helvetica,sans-serif;color:#19344b;background:#fff">
 <tr><td style="border-top:5px solid #104578;padding:22px 5%;background:#fff"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td width="105" valign="middle"><img src="${base}/ues-emblem.png" width="94" height="94" alt="UES sunrise emblem" style="display:block;border:0;width:94px;height:94px"></td><td valign="middle" style="padding-left:12px;color:#123a64;font:bold 16px/1.3 Arial;letter-spacing:1.5px">UNIVERSAL<br>ENTERPRISE SOLUTIONS<br><span style="font:11px/1.5 Arial;color:#41627a;letter-spacing:.6px">Solutions that work. Results that last.</span></td></tr></table><p style="font:11px Arial;color:#637e94;letter-spacing:1px;margin:12px 0 0">STRATEGY / COMPLIANCE / EXECUTION</p></td></tr>
 <tr><td bgcolor="#0c3157" style="padding:14px 5%;color:#fff"><div style="display:none;max-height:0;overflow:hidden">${esc(preview)}</div><strong style="letter-spacing:2px;font:700 14px Arial">UES / INSIGHTS</strong> <span style="font:11px Arial">ISSUE ${esc(c.issue_number)} · ${esc(day)}${(c.promoted_reserve||c.bonus)?' · BONUS':''}</span></td></tr>
 <tr><td bgcolor="#e7f0f7" style="padding:28px 5%;border-bottom:3px solid #79a8ce"><p style="font:bold 11px Arial;color:#245b84;letter-spacing:2px;margin:0 0 12px">${esc(topic.toUpperCase())} / DECISION SERIES</p><h1 style="font:bold 34px/1.12 Arial;color:#102f50;letter-spacing:-1px;margin:0 0 14px">${esc(subject)}</h1><p style="font:17px/1.5 Arial;color:#294e6a;margin:0">${esc(preview)}</p></td></tr>
 <tr><td style="padding:28px 5%;font:16px/1.6 Arial"><h2 style="font:bold 23px/1.25 Arial;color:#143755;margin:0 0 12px">${esc(title)}</h2><p>${esc(intro)}</p>${card(c.tool)}
 ${sections.slice(0,3).map((text,i)=>{const parts=text.split(' | '),heading=parts.length>1?parts.shift():'';return `<div style="border-bottom:1px solid #e2e8ed;padding:16px 0"><strong style="color:#133b62;background:#e7f0f7;padding:4px 8px">0${i+1}</strong> &nbsp; <strong style="color:#173b60">${esc(heading)}</strong><p style="margin:8px 0 0">${esc(parts.join(' | '))}</p>${i===2?card(c.comparison):''}</div>`}).join('')}
 <div style="background:#f1f6fa;border-left:4px solid #266497;padding:18px;margin:22px 0"><strong style="font:700 12px Arial;color:#41627a;letter-spacing:1px">YOUR ACTION LIST</strong>${sections[3].split(' | ').map(x=>'<p style="margin:8px 0">□ &nbsp;'+esc(x)+'</p>').join('')}</div><h2 style="font:bold 18px Arial;color:#173b60">Official reading</h2>${resources}<p style="font:14px/1.55 Arial;color:#465f74">${esc(c.source_note||'Check the specific solicitation and applicable rules.')}</p></td></tr>
 <tr><td bgcolor="#123b64" style="padding:26px 5%;color:#fff"><p style="font:700 11px Arial;color:#b9d1e4;letter-spacing:1px">PRINCIPAL-LED ADVISORY</p><h2 style="font:bold 22px/1.35 Arial;color:#fff;margin:0 0 10px">${esc(cta.heading)}</h2><p style="font:15px/1.55 Arial;color:#e5edf5">${esc(cta.body)}</p><table role="presentation" cellspacing="0" cellpadding="0"><tr><td bgcolor="#ffffff" style="border-radius:3px;padding:12px 16px"><a style="font:bold 15px Arial;color:#123b64;text-decoration:none" href="${base}/#contact">Discuss your project with UES →</a></td></tr></table></td></tr>
 <tr><td style="padding:22px 5%;font:12px/1.5 Arial;color:#607489;border-top:1px solid #dae3eb">${footer}<br><a href="${base}/" style="color:#175c91">universalenterprisesolutions.com</a></td></tr></table>`;
}
