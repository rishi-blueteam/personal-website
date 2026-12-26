import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
Object.assign(process.env,{ADMIN_SECRET:'fixture-only',SESSION_SECRET:'a'.repeat(64),ADMIN_TOTP_SECRET:'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP',GITHUB_TOKEN:'fixture-only',UPSTASH_REDIS_REST_URL:'https://redis.example.test',UPSTASH_REDIS_REST_TOKEN:'fixture-only'});
const {default:handler}=await import('../api/admin.js');
const file='js/skills-data.js';const text=readFileSync(new URL('../'+file,import.meta.url),'utf8');
let writes=0, reads=0, remote=text, missing=false, ttl=250000;
globalThis.fetch=async(url,opts)=>{if(String(url).includes('redis.example.test'))return Response.json({result:ttl});if(!String(url).startsWith('https://api.github.com/'))throw Error('Unexpected network');if(opts.method==='PUT'){writes++; const body=JSON.parse(opts.body);assert.equal(body.sha,'fixture-sha');assert.match(Buffer.from(body.content,'base64').toString(),/window.SKILLS_CONFIG = /);return Response.json({commit:{sha:'fixture-commit'},content:{}});}reads++;return missing?new Response('',{status:404}):Response.json({content:Buffer.from(remote).toString('base64'),sha:'fixture-sha'});};
async function call(method,body={},query={},authenticated=true,origin='https://www.r-secops.in'){const res={headers:{},setHeader(k,v){this.headers[k]=v},end(s){this.body=s}};await handler({method,body,query,headers:{origin,'content-type':'application/json',cookie:authenticated?'__Host-rsecops_session='+'b'.repeat(64):''}},res);return res;}
test('schema-invalid writes rejected before any GitHub request; invalid remote fails closed',async()=>{
 const get=await call('GET',{}, {file});assert.equal(get.statusCode,200);const data=JSON.parse(get.body);const baseline=reads;
 for(const mutate of [v=>v.skills[0].link='javascript:marker',v=>v.skills[0].icon='invalid',v=>v.skills[0].extra=true,v=>delete v.skills[0].desc]){
  const bad=structuredClone(data.catalog);mutate(bad);const res=await call('POST',{file,catalog:bad});assert.equal(res.statusCode,400);assert.equal(writes,0);assert.equal(reads,baseline);assert.equal(typeof JSON.parse(res.body).error,'string');
 }
 const invalid=structuredClone(data.catalog);invalid.skills[0].link='javascript:marker';remote='window.SKILLS_CONFIG = '+JSON.stringify(invalid)+';';
 assert.equal((await call('GET',{}, {file})).statusCode,502);assert.equal((await call('POST',{file,catalog:data.catalog})).statusCode,502);assert.equal(writes,0);
 remote=text;assert.equal((await call('POST',{file,catalog:data.catalog})).statusCode,200);assert.equal(writes,1);
});
