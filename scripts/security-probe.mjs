import {mkdtempSync,readFileSync,writeFileSync,mkdirSync,cpSync,rmSync,existsSync} from "node:fs";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {spawnSync} from "node:child_process";
import assert from "node:assert/strict";
const root=process.cwd(),output=resolve(root,"security-probe-evidence");
const scratch=mkdtempSync(join(tmpdir(),"bliic-dependency-probe-"));
mkdirSync(output,{recursive:true});
const steps=[];
function run(label,args,cwd=scratch,timeout=120000){
  const r=spawnSync(args[0],args.slice(1),{cwd,encoding:"utf8",timeout,maxBuffer:8*1024*1024,env:{...process.env,CI:"true"}});
  const record={label,command:args,status:r.status,signal:r.signal,error:r.error?.message??null};
  steps.push(record);
  writeFileSync(join(output,label+".log"),(r.stdout??"")+"\n"+(r.stderr??""));
  console.log(JSON.stringify(record));
  if(r.status!==0||r.error)throw new Error(label+" failed");
}
try{
  const manifest=JSON.parse(readFileSync(join(root,"package.json"),"utf8"));
  // Candidate only: tar v8 is a major API change; do not modify checkout manifest/lockfile.
  manifest.overrides={...manifest.overrides,"@capacitor/cli":{...manifest.overrides?.["@capacitor/cli"],tar:"8.0.5"}};
  // Isolated candidate: major transitive versions require native and web acceptance.
  manifest.overrides={...manifest.overrides,rimraf:{...manifest.overrides?.rimraf,glob:"14.0.6"},"glob@14.0.6":{minimatch:"11.0.10"}};
  writeFileSync(join(scratch,"package.json"),JSON.stringify(manifest,null,2)+"\n");
  cpSync(join(root,"package-lock.json"),join(scratch,"package-lock.json"));
  if(existsSync(join(root,".npmrc")))cpSync(join(root,".npmrc"),join(scratch,".npmrc"));
  run("registry-metadata",["npm","view","tar@8.0.5","version","engines","dist.integrity","--json"]);
  run("lock-resolution",["npm","install","--package-lock-only","--ignore-scripts","--no-audit","--no-fund"]);
  cpSync(join(scratch,"package.json"),join(output,"candidate-package.json"));
  cpSync(join(scratch,"package-lock.json"),join(output,"candidate-package-lock.json"));
  run("clean-install",["npm","ci","--no-audit","--no-fund"]);
  run("dependency-tree",["npm","ls","tar","--all","--json"]);
  // Confirm the CLI resolves the candidate tar from its own module path.
  run("cli-extract-api",["node","-e","const {createRequire}=require('node:module');const r=createRequire(require.resolve('@capacitor/cli/package.json'));if(typeof r('tar').extract!=='function')process.exit(1);console.log(r.resolve('tar'));"]);
  const resolved=JSON.parse(readFileSync(join(scratch,"package-lock.json"),"utf8"));
  const tarPackages=Object.entries(resolved.packages).filter(([p])=>p.endsWith("/node_modules/tar")||p==="node_modules/tar");
  assert.ok(tarPackages.length>0&&tarPackages.every(([,p])=>p.version==="8.0.5"),"Unexpected tar resolution");
  run("candidate-audit",["npm","audit","--audit-level=low"]);
  // Use only synthetic web assets and fresh template; never mutate existing native project.
  mkdirSync(join(scratch,"dist"),{recursive:true});
  writeFileSync(join(scratch,"dist/index.html"),"<!doctype html><title>Isolated CLI fixture</title>");
  writeFileSync(join(scratch,"capacitor.config.json"),JSON.stringify({appId:"net.diofis.bliic.probe",appName:"BliicProbe",webDir:"dist"}));
  run("fresh-android-add",["npx","--no-install","cap","add","android"]);
  assert.ok(existsSync(join(scratch,"android/app/src/main/AndroidManifest.xml")),"Fresh template missing");
  run("fresh-android-sync",["npx","--no-install","cap","sync","android"]);
  assert.ok(existsSync(join(scratch,"android/app/src/main/assets/public/index.html")),"Web assets missing");
  // Validate actual project sync and compile under candidate dependencies, without copying its build outputs.
  rmSync(join(scratch,"android"),{recursive:true,force:true});
  cpSync(join(root,"android"),join(scratch,"android"),{recursive:true,filter:path=>!/(^|[\\/])(build|\.gradle|\.idea)([\\/]|$)/.test(path)});
  rmSync(join(scratch,"capacitor.config.json"));
  cpSync(join(root,"capacitor.config.ts"),join(scratch,"capacitor.config.ts"));
  rmSync(join(scratch,"dist"),{recursive:true,force:true});
  for(const dir of ["src","public","scripts","fixtures"])cpSync(join(root,dir),join(scratch,dir),{recursive:true});
  assert.ok(existsSync(join(scratch,"fixtures/ibp.sample.json")),"Tracked catalogue test fixture missing");
  for(const file of ["index.html","vite.config.ts","tsconfig.json"])cpSync(join(root,file),join(scratch,file));
  run("candidate-unit",["npm","test"]);
  run("candidate-build",["npm","run","build"]);
  run("candidate-dist",["npm","run","verify:dist"]);
  run("candidate-browser",["npm","run","test:browser"],scratch,150000);
  run("candidate-project-sync",["npx","--no-install","cap","sync","android"]);
  run("candidate-android-compile",["./gradlew",":app:assembleDebug",":app:assembleDebugAndroidTest","--no-daemon"],join(scratch,"android"),240000);
  writeFileSync(join(output,"result.json"),JSON.stringify({status:"pass",steps},null,2));
}catch(e){
  writeFileSync(join(output,"result.json"),JSON.stringify({status:"fail",error:String(e),steps},null,2));
  throw e;
}finally{rmSync(scratch,{recursive:true,force:true});}
