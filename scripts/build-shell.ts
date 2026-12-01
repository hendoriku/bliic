// Generate a versioned, allowlisted app-shell worker from exact dist bytes.
import { createHash } from "node:crypto";
import { readFileSync,readdirSync,writeFileSync,existsSync } from "node:fs";
import { resolve,relative } from "node:path";
const root=resolve("dist");
const files=["index.html","manifest.webmanifest","favicon.svg","favicon.png","favicon.ico","apple-touch-icon.png","icon-192.png","icon-512.png"];
for(const entry of readdirSync(resolve(root,"assets"),{recursive:true,withFileTypes:true})){
  if(entry.isFile())files.push(relative(root,resolve(entry.parentPath,entry.name)).replaceAll("\\","/"));
}
if(existsSync(resolve(root,"fonts/Captura-Regular.woff2")))files.push("fonts/Captura-Regular.woff2");
files.sort();
const template=readFileSync("scripts/shell-worker.js","utf8");
const hash=createHash("sha256").update(template);
for(const file of files)hash.update(file).update("\0").update(readFileSync(resolve(root,file)));
const version=hash.digest("hex").slice(0,24);
writeFileSync(resolve(root,"sw.js"),"const SHELL_FILES = "+JSON.stringify(files)+";\nconst SHELL_VERSION = "+JSON.stringify(version)+";\n"+template);
console.log("App shell "+version+": "+files.length+" files");
