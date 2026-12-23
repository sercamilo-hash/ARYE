// Usage: node check_projects.js FOLDER   Sends every saved project to the imitation of Revit and compares what it gets.
// It also proves that no original changed: the file is the one of its revision, and its figures are the ones written down in `kept`.
// `--keep` writes the figures of the projects that have none yet; it never replaces the ones already written.
// FOLDER holds index.json and the project files that travel beside the page. They are private: never copy them here.
const fs=require('fs'),os=require('os'),path=require('path'),vm=require('vm'),{execFileSync}=require('child_process');
const dir=process.argv[2];if(!dir){console.error('Give the folder with index.json');process.exit(2)}
const html=execFileSync('python3',['-B','-c','import sys;sys.path.insert(0,sys.argv[1]);import build;sys.stdout.write(build.build())',__dirname],{encoding:'utf8',maxBuffer:1e8});
const c={structuredClone,console};vm.createContext(c);vm.runInContext([...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]).join('\n;\n')+';globalThis.X={PROCESS,Engine}',c);const{PROCESS,Engine}=c.X;
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'projects-'));let bad=0;
const py=`import sys;sys.path.insert(0,sys.argv[1])
import apply_stage as A,test_apply_stage as T
T.fake_api();d=T.Doc();print(A.apply_stage(sys.argv[2],'all',doc=d));print(A.report(d))`;
const hash=f=>require('crypto').createHash('sha256').update(fs.readFileSync(f)).digest('hex').slice(0,8),list=path.join(dir,'index.json'),cards=JSON.parse(fs.readFileSync(list)),write=process.argv.includes('--keep');
const figures=r=>({units:r.values.units.totals.all,floors:r.values.levels.length-1,height:Math.round(r.outs.massing.sum.height*10)/10,zfa:Math.round(r.outs.massing.sum.zfa)});
cards.forEach((p,n)=>{const own=JSON.parse(fs.readFileSync(path.join(dir,p.file))).inputs||{},i=Engine.defaults();for(const s in own)Object.assign(i[s]=i[s]||{},own[s]);
 const r=Engine.run(i),packs=[],maps={};for(const t of PROCESS.stages){if(r.outs[t.id].hold)continue;const d=Engine.delta(Engine.ops(t,r,i));maps[t.id]=d.now;if(d.set.length)packs.push(Engine.pack(t,d))}
 const f=path.join(tmp,n+'.json');fs.writeFileSync(f,JSON.stringify({schema:'arye-revit/1',stage:'all',packs}));const out=execFileSync('python3',['-B','-c',py,__dirname,f],{encoding:'utf8'});
 const f1=r.outs.massing.sum?figures(r):null,moved=[];if(p.rev!==hash(path.join(dir,p.file)))moved.push('the file is not the one of its revision');if(write&&f1&&!p.kept)p.kept=f1;if(!p.kept)moved.push('no figures kept, run with --keep');else if(JSON.stringify(p.kept)!==JSON.stringify(f1))moved.push(`the original gave ${JSON.stringify(p.kept)}, now ${JSON.stringify(f1)}`);if(moved.length){bad++;console.log('FAIL',n+1,moved.join('; '))}
 const got=Engine.receive({sent:{},practice:{versions:Object.fromEntries(packs.map(q=>[q.stage,q.next])),want:Engine.want(maps)}},out),ok=!!got?.ok;if(!ok)bad++;
 console.log(ok?'ok  ':'FAIL',n+1,ok?'':out.split('\n')[0]+' '+JSON.stringify(got?.rows?.filter(q=>!q.ok)||''))});
if(write)fs.writeFileSync(list,JSON.stringify(cards,null,1));fs.rmSync(tmp,{recursive:true});console.log(bad?bad+' failed':'all passed');process.exit(bad?1:0);
