// Usage: node test_ui.js page.html [folder for screenshots]. Needs Playwright. Uses the page as a person would, on a phone and on a computer.
const {chromium,devices}=require('playwright'),path=require('path');
(async()=>{const file='file://'+path.resolve(process.argv[2]),out=process.argv[3],b=await chromium.launch();let bad=0;
const ok=(n,x,extra='')=>{if(!x)bad++;console.log((x?'ok   ':'FAIL ')+n+(x?'':' '+extra))},shot=(p,n)=>out&&p.screenshot({path:path.join(out,n+'.png')});
const V=['home','lot','zoning','rules','feasibility','concept','mix','blocking','massing','pyrevit','revit','who'];
const open=async o=>{const p=await(await b.newContext(o)).newPage();p.on('pageerror',e=>ok('no script errors',false,e.message));await p.goto(file);return p};
const {defaultBrowserType,...iphone}=devices['iPhone 13'],{defaultBrowserType:_,...small}=devices['iPhone SE'];
const go=(p,v)=>p.evaluate(v=>document.querySelector(`nav [data-v="${v}"]`).click(),v),pop=p=>p.locator('#pop');
async function phone(){const p=await open(iphone);
 await p.tap('nav .menu');ok('phone: the stage list opens',await p.locator('nav .sheet').isVisible());await shot(p,'menu');await p.tap('nav [data-v=concept]');ok('phone: choosing a stage closes the list',!await p.locator('nav .sheet').isVisible()&&(await p.textContent('h1')).startsWith('Concept'));
 await p.tap('h1 .tip');ok('phone: a tap opens the explanation',await pop(p).isVisible());const r=await pop(p).boundingBox();ok('phone: the explanation fits',r.x>=0&&r.x+r.width<=390&&r.y>=0);await shot(p,'tip');await p.tap('h1 .tip');ok('phone: a second tap closes it',!await pop(p).isVisible());
 const s=p.locator('.fields input[type=range]').first(),before=await p.locator('.mini').innerHTML(),a0=await p.evaluate(()=>localStorage['arye-lot-to-revit-v2']);
 await s.evaluate(q=>{q.value=q.min;q.dispatchEvent(new Event('input',{bubbles:true}))});await p.waitForTimeout(300);ok('phone: the drawing follows the slider',await p.locator('.mini').innerHTML()!==before);ok('phone: nothing is kept until release',await p.evaluate(()=>localStorage['arye-lot-to-revit-v2'])===a0);
 await s.evaluate(q=>q.dispatchEvent(new Event('change',{bubbles:true})));ok('phone: approved stages ask for review',(await p.textContent('#toast')).includes('review again'));await shot(p,'changed');await p.tap('[data-back]');ok('phone: undo restores the drawing',await p.locator('.mini').innerHTML()===before);
 await p.tap('[data-more] summary');await p.locator('[data-more] select').first().selectOption({index:1});ok('phone: more decisions stay open after a change',await p.locator('[data-more][open]').count()===1);
 await go(p,'blocking');await p.locator('.cards').scrollIntoViewIfNeeded();await shot(p,'cards');await p.locator('.cards button:text("Choose")').first().click();ok('phone: an option can be chosen',(await p.textContent('#toast')).length>5)}
async function fits(o,n,w){const p=await open(o);for(const v of V){await go(p,v);const r=await p.evaluate(()=>{const d=document.querySelector('.dock'),q=[...(d?.children||[])].filter(e=>e.offsetWidth).map(e=>e.getBoundingClientRect());return{wide:document.documentElement.scrollWidth-innerWidth,dock:q.every(r=>r.left>=0&&r.right<=innerWidth+1&&r.height<=64)}});if(r.wide>0||!r.dock)ok(`${n}: ${v} fits`,false,JSON.stringify(r))}ok(`${n}: checked the twelve pages`,true)}
async function desk(){const p=await open({viewport:{width:1280,height:900}});await go(p,'rules');await p.hover('h1 .tip');ok('computer: hover opens the explanation',await pop(p).isVisible());await p.mouse.move(700,880);ok('computer: moving away closes it',!await pop(p).isVisible());
 await p.focus('nav [data-v=who]');for(let i=0;i<2;i++)await p.keyboard.press('Tab');ok('computer: the keyboard opens the explanation',await pop(p).isVisible());await p.keyboard.press('Escape');ok('computer: Escape closes it',!await pop(p).isVisible());
 for(const v of ['home','concept','blocking','who']){await go(p,v);await p.waitForTimeout(100);await shot(p,'desk-'+v)}}
async function dark(){const p=await open({...iphone,colorScheme:'dark'});for(const v of ['home','blocking','massing']){await go(p,v);await shot(p,'dark-'+v)}}
await Promise.all([phone(),desk(),dark(),fits(iphone,'iPhone 13'),fits(small,'small phone'),fits({viewport:{width:820,height:1100}},'tablet'),fits({viewport:{width:844,height:390},hasTouch:true},'phone on its side')]);
await b.close();console.log(bad?bad+' failed':'all passed');process.exit(bad?1:0)})()
