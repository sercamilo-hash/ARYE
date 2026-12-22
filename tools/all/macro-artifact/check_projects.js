// Usage: node check_projects.js FOLDER   Sends every saved project to the imitation of Revit and compares what it gets.
// FOLDER holds index.json and the project files that travel beside the page. They are private: never copy them here.
const fs=require('fs'),os=require('os'),path=require('path'),vm=require('vm'),{execFileSync}=require('child_process');
const dir=process.argv[2];if(!dir){console.error('Give the folder with index.json');process.exit(2)}
const html=execFileSync('python3',['-B','-c','import sys;sys.path.insert(0,sys.argv[1]);import build;sys.stdout.write(build.build())',__dirname],{encoding:'utf8',maxBuffer:1e8});
const c={structuredClone,console};vm.createContext(c);vm.runInContext([...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]).join('\n;\n')+';globalThis.X={PROCESS,Engine}',c);const{PROCESS,Engine}=c.X;
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'projects-'));let bad=0;
const py=`import sys;sys.path.insert(0,sys.argv[1])
import apply_stage as A,test_apply_stage as T
T.fake_api();d=T.Doc();print(A.apply_stage(sys.argv[2],'all',doc=d));print(A.report(d))`;
JSON.parse(fs.readFileSync(path.join(dir,'index.json'))).forEach((p,n)=>{const own=JSON.parse(fs.readFileSync(path.join(dir,p.file))).inputs||{},i=Engine.defaults();for(const s in own)Object.assign(i[s]=i[s]||{},own[s]);
 const r=Engine.run(i),packs=[],maps={};for(const t of PROCESS.stages){if(r.outs[t.id].hold)continue;const d=Engine.delta(Engine.ops(t,r,i));maps[t.id]=d.now;if(d.set.length)packs.push(Engine.pack(t,d))}
 const f=path.join(tmp,n+'.json');fs.writeFileSync(f,JSON.stringify({schema:'arye-revit/1',stage:'all',packs}));const out=execFileSync('python3',['-B','-c',py,__dirname,f],{encoding:'utf8'});
 const got=Engine.receive({sent:{},practice:{versions:Object.fromEntries(packs.map(q=>[q.stage,q.next])),want:Engine.want(maps)}},out),ok=!!got?.ok;if(!ok)bad++;
 console.log(ok?'ok  ':'FAIL',n+1,ok?'':out.split('\n')[0]+' '+JSON.stringify(got?.rows?.filter(q=>!q.ok)||''))});
fs.rmSync(tmp,{recursive:true});console.log(bad?bad+' failed':'all passed');process.exit(bad?1:0);
