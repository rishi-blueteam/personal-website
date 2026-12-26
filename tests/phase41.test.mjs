import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseCatalog, serializeCatalog } from '../server/security/catalog-parser.js';
const names = ['skills','projects','writeups'];
for (const [i,name] of names.entries()) {
 const file=`js/${name}-data.js`, text=readFileSync(new URL('../'+file,import.meta.url),'utf8');
 test(`${name}: valid round trip and count`,()=>{const data=parseCatalog(file,text);assert.equal((data.skills||data.items).length,[8,15,8][i]);assert.deepEqual(parseCatalog(file,serializeCatalog(file,data)),data);});
 test(`${name}: rejects executable suffix, malformed wrapper, wrong global`,()=>{for(const bad of [text+'globalThis.marker=1;',text.replace('window.','other.'),text.replace(' = {',' = (()=>({'),text.replace(' = {',' = {bad:')])assert.throws(()=>parseCatalog(file,bad));});
}
const file='js/skills-data.js';
test('dangerous keys, bad shape, large data, depth and nonfinite numbers rejected',()=>{for(const bad of [JSON.parse('{"skills":[],"__proto__":{}}'),{skills:[{title:'x',skills:3}]},{skills:[],x:'x'.repeat(500001)},{skills:[],x:Infinity},{skills:[],x:Array.from({length:22}).reduce(x=>[x],0)}])assert.throws(()=>serializeCatalog(file,bad));});
test('HTML-like and script-like text remains data',()=>{const input={skills:[{title:'</script> globalThis.marker=1;',skills:['x'],desc:'',icon:'code',mark:'code',link:'blogs.html',linkLabel:'View Evidence'}]};assert.deepEqual(parseCatalog(file,serializeCatalog(file,input)),input);assert.ok(!serializeCatalog(file,input).includes('</script>'));});
