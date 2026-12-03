// Phase 4.2: server-owned catalog schemas. No coercion or mutation.
export class CatalogValidationError extends Error {}
function requireValid(ok, path, rule) {
    if (!ok) throw new CatalogValidationError(`${path}: ${rule}`);
}
function shape(v, required, optional, path) {
    requireValid(v !== null && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype, path, 'expected object');
    const allowed = new Set([...required, ...optional]);
    requireValid(Object.keys(v).every(k => allowed.has(k)), path, 'unexpected field');
    requireValid(required.every(k => Object.hasOwn(v,k)), path, 'missing required field');
}
function text(v, max, path, empty = false) {
    requireValid(typeof v === 'string' && v.length <= max && (empty || v.trim().length > 0), path, `expected ${empty ? 'optional-text' : 'nonempty text'} up to ${max} characters`);
    requireValid(!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(v), path, 'invalid control character');
}
function list(v, max, path, fn) {
    requireValid(Array.isArray(v) && v.length <= max, path, `expected array of at most ${max} entries`);
    v.forEach((x,i) => fn(x, `${path}[${i}]`));
}
function id(v,p) { text(v,100,p); requireValid(/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(v),p,'expected lowercase hyphenated identifier'); }
function unique(v, p) { requireValid(new Set(v).size === v.length,p,'duplicate identifier'); }
function enumeration(v, choices,p) { requireValid(choices.includes(v),p,'unsupported value'); }
function labels(v,p) { list(v,100,p,(x,q)=>text(x,200,q)); }
function bool(v,p) { requireValid(typeof v === 'boolean',p,'expected boolean'); }
function date(v,p) {
    text(v,10,p); requireValid(/^\d{4}-(?:0[1-9]|1[0-2])(?:-(?:0[1-9]|[12]\d|3[01]))?$/.test(v),p,'expected YYYY-MM or YYYY-MM-DD');
    if(v.length===10) { const d=new Date(v+'T00:00:00Z'); requireValid(Number.isFinite(d.getTime()) && d.toISOString().slice(0,10)===v,p,'invalid calendar date'); }
}
// Inspect encoded path segments as well as raw syntax. Do not rewrite valid URLs.
function safePath(v,p) {
    let s=v;
    for(let i=0;i<5;i++) {
        requireValid(!/[\\\x00-\x1f\x7f]/.test(s) && !s.split('/').some(x=>x==='.'||x==='..'),p,'unsafe path');
        let next;
        try { next=decodeURIComponent(s); } catch { requireValid(i>0,p,'invalid URL encoding'); return; }
        if(next===s) return;
        s=next;
    }
    requireValid(false,p,'excessive URL encoding');
}
function location(v,p,{relative=false,external=true,empty=false,na=false}={}) {
    text(v,2048,p,empty);
    if((empty && v==='')||(na && v==='NA')) return;
    requireValid(v===v.trim() && !/[\\\x00-\x1f\x7f]/.test(v) && (!/^https:\/\//i.test(v) || !v.includes(' ')),p,'unsafe URL characters');
    if(external && /^https:\/\//i.test(v)) {
        requireValid(/^https:\/\/[^/?#]+/i.test(v),p,'missing HTTPS authority');
        let u; try { u=new URL(v); } catch { requireValid(false,p,'invalid HTTPS URL'); }
        requireValid(u.protocol==='https:' && u.hostname && !u.username && !u.password,p,'expected HTTPS URL without credentials');
        // URL normalizes dot segments; inspect original path first.
        const rawPath=v.replace(/^https:\/\/[^/?#]+/i,'').split(/[?#]/,1)[0];
        safePath(rawPath,p); return;
    }
    requireValid(relative && !/^[\/]|[:?#]/.test(v),p,'expected safe relative path or HTTPS URL');
    safePath(v,p);
    // Encoded delimiters must not transform a relative reference into a URL or absolute path.
    let decoded=v; for(let i=0;i<5;i++){let n;try{n=decodeURIComponent(decoded)}catch{break}if(n===decoded)break;decoded=n;}
    requireValid(!/^[\/]|[:?#]/.test(decoded),p,'unsafe encoded relative path');
}
export function validateCatalogSchema(file,v) {
    if(file==='js/skills-data.js') {
        shape(v,['skills'],[],'catalog');
        list(v.skills,100,'skills',(x,p)=>{
            shape(x,['title','desc','skills','icon','mark','link','linkLabel'],[],p);
            text(x.title,200,p+'.title'); text(x.desc,4000,p+'.desc',true); labels(x.skills,p+'.skills');
            enumeration(x.icon,['code','network','shield','wrench','layers','chat'],p+'.icon');
            enumeration(x.mark,['code','network','radar','monitor','columns','people'],p+'.mark');
            location(x.link,p+'.link',{relative:true}); text(x.linkLabel,200,p+'.linkLabel');
        }); return v;
    }
    const projects=file==='js/projects-data.js';
    requireValid(projects||file==='js/writeups-data.js','catalog','unknown catalog');
    shape(v,['basePath','siteRoot','githubOwners','categories','items',projects?'starAll':'viewsProvider'],[],'catalog');
    enumeration(v.basePath,[projects?'../assets/projects/':'../assets/writeups/'],'basePath');
    enumeration(v.siteRoot,['../'],'siteRoot');
    list(v.githubOwners,50,'githubOwners',(x,p)=>{text(x,100,p);requireValid(/^[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?$/.test(x),p,'invalid owner');});
    if(projects) bool(v.starAll,'starAll'); else requireValid(v.viewsProvider===null,'viewsProvider','only null supported');
    list(v.categories,100,'categories',(x,p)=>{shape(x,['id','label'],[],p);id(x.id,p+'.id');text(x.label,200,p+'.label');});
    unique(v.categories.map(x=>x.id),'categories');
    const categories=new Set(v.categories.map(x=>x.id));
    list(v.items,1000,'items',(x,p)=>{
        shape(x,projects?['id','category','title','summary','skills','image','github','readme']:['id','category','title','summary','tags','platform'],projects?['featured']:['date','thumbnail','readme','path','url','views'],p);
        id(x.id,p+'.id'); requireValid(categories.has(x.category),p+'.category','unknown category');
        text(x.title,200,p+'.title'); text(x.summary,10000,p+'.summary',true);
        if(projects){
            labels(x.skills,p+'.skills'); if(Object.hasOwn(x,'featured'))bool(x.featured,p+'.featured');
            location(x.image,p+'.image',{relative:true,na:true}); location(x.github,p+'.github',{empty:true}); location(x.readme,p+'.readme',{empty:true,relative:true});
        }else{
            labels(x.tags,p+'.tags'); text(x.platform,200,p+'.platform',true);
            if(Object.hasOwn(x,'date'))date(x.date,p+'.date');
            if(Object.hasOwn(x,'thumbnail'))location(x.thumbnail,p+'.thumbnail',{relative:true});
            const sources=['readme','path','url'].filter(k=>Object.hasOwn(x,k));
            requireValid(sources.length===1,p,'exactly one content source required');
            const k=sources[0]; location(x[k],p+'.'+k,{relative:k==='path',external:k!=='path'});
            if(Object.hasOwn(x,'views'))requireValid(Number.isSafeInteger(x.views)&&x.views>=0,p+'.views','expected nonnegative safe integer');
        }
    });
    unique(v.items.map(x=>x.id),'items'); return v;
}
