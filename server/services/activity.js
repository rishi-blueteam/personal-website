import { OWNER, REPO, BRANCH, BASE, ghHeaders } from "../auth/core.js";
async function get(path){const r=await fetch(BASE+path,{headers:ghHeaders(),signal:AbortSignal.timeout(5000)});if(!r.ok)throw Error("GitHub request failed");return r.json();}
export async function repositoryActivity(){
 const now=new Date();const first=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate()-13));
 const days=Array.from({length:14},(_,i)=>({date:new Date(+first+i*86400000).toISOString().slice(0,10),count:0}));
 const base=`/repos/${encodeURIComponent(OWNER)}/${encodeURIComponent(REPO)}/commits`;
 const q=new URLSearchParams({sha:BRANCH,since:first.toISOString(),per_page:"100"});
 const rows=await get(base+"?"+q);if(!Array.isArray(rows))throw Error("Invalid commits");
 const commits=rows.map(c=>({full:c.sha,sha:c.sha.slice(0,7),message:String(c.commit.message).split("\n")[0].slice(0,250),date:c.commit.committer.date}));
 for(const c of commits){const day=days.find(d=>d.date===c.date.slice(0,10));if(day)day.count++;}
 const details=await Promise.allSettled(commits.slice(0,5).map(c=>get(base+"/"+encodeURIComponent(c.full))));
 const files=[];const seen=new Set();for(let i=0;i<details.length;i++){const d=details[i];if(d.status!=="fulfilled")continue;for(const f of d.value.files||[]){if(seen.has(f.filename))continue;seen.add(f.filename);files.push({name:f.filename,status:f.status,sha:commits[i].sha});}}
 return {count:commits.length,truncated:rows.length===100,days,commits:commits.slice(0,8).map(({full,...c})=>c),files:files.slice(0,12),partial:details.some(d=>d.status!=="fulfilled")};
}
