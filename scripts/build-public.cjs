const fs=require("node:fs"), path=require("node:path");
const root=path.resolve(__dirname,".."), out=path.join(root,"dist");
fs.rmSync(out,{recursive:true,force:true});fs.mkdirSync(out,{recursive:true});
for(const f of ["index.html","admin-kx9f2.html","CNAME","assets","css","html","js"]){const src=path.join(root,f);if(!fs.existsSync(src))continue;fs.cpSync(src,path.join(out,f),{recursive:true,filter:p=>{const rel=path.relative(root,p).replaceAll("\\","/");return rel!=="html/admin-kx9f2.html"&&!fs.lstatSync(p).isSymbolicLink();}});}
console.log("Public output built: server modules, local assessment and MFA utility excluded");
