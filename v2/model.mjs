// Version 2: project geometry is in millimetres, independent of generated stitches.
export const MACHINE={id:'brother-se625',width:100,height:100};
export const HOOPS={'100x100':{width:100,height:100},'60x20':{width:60,height:20}};
export function hoopField(project){const h=HOOPS[project?.hoop||'100x100'];if(!h)throw Error('hoop');return {...h,x:(100-h.width)/2,y:(100-h.height)/2};}
export const LIMITS={objects:200,points:100000,commands:300000,pixels:1000000,bytes:24*1024*1024};
export const clone=x=>JSON.parse(JSON.stringify(x));
export const MODES=['auto','fill','satin','running','bean'],PATTERNS=['normal','brick','diamond','crosshatch','contour','radial','spiral','motif','gradient'],UNDERLAYS=['light','normal','heavy'];
const num=(v,a,b)=>typeof v==='number'&&Number.isFinite(v)&&v>=a&&v<=b;
const int=(v,a,b)=>Number.isInteger(v)&&num(v,a,b);
const check=(ok,code)=>{if(!ok)throw Error(code);};
const str=(v,n)=>typeof v==='string'&&v.length<=n;
const point=p=>Array.isArray(p)&&p.length===2&&p.every(v=>num(v,-300,300));
export const newProject=()=>({version:2,machine:MACHINE.id,hoop:'100x100',name:'Untitled',fabric:'cotton',objects:[]});
export const defaults=()=>({mode:'auto',spacing:.35,angle:45,pull:.18,underlay:'normal',pattern:'normal'});
export function makeObject(kind,geometry,opt={}){
 return {id:opt.id||crypto.randomUUID(),name:opt.name||kind,kind,geometry,color:opt.color??0x172554,visible:true,transform:{x:0,y:0,rotation:0,scale:1,...opt.transform},settings:{...defaults(),...opt.settings}};
}
export function validateProject(p){
 check(p&&p.version===2&&p.machine===MACHINE.id&&str(p.name,100)&&['cotton','denim','polo','tshirt','towel','fleece'].includes(p.fabric),'project');
 check(p.hoop===undefined||Object.hasOwn(HOOPS,p.hoop),'hoop');
 check(Array.isArray(p.objects)&&p.objects.length<=LIMITS.objects,'objects');
 const ids=new Set();let pts=0,cmd=0,pix=0;
 for(const o of p.objects){
  check(o&&str(o.id,100)&&o.id&&!ids.has(o.id)&&str(o.name,100)&&typeof o.visible==='boolean'&&int(o.color,0,0xffffff),'object');ids.add(o.id);
  check(o.group===undefined||o.group===null||str(o.group,100),'group');
  const t=o.transform,s=o.settings,g=o.geometry;
  check(t&&num(t.x,-300,300)&&num(t.y,-300,300)&&num(t.rotation,-360,360)&&num(t.scale,.1,4),'transform');
  check(s&&MODES.includes(s.mode)&&PATTERNS.includes(s.pattern)&&UNDERLAYS.includes(s.underlay)&&num(s.spacing,.25,.65)&&num(s.angle,0,179)&&num(s.pull,0,.8),'settings');
  check(s.satinMax===undefined||num(s.satinMax,.5,7),'satin-width');check(s.fineSatin===undefined||typeof s.fineSatin==='boolean','fine-satin');
  check(s.preserveLines===undefined||typeof s.preserveLines==='boolean','preserve-lines');
  check(g&&typeof g==='object','geometry');
  if(['shape','path','satin','appliqueShape'].includes(o.kind)){
   check(Array.isArray(g.paths)&&g.paths.length>0&&g.paths.length<=1000,'paths');
   for(const path of g.paths){check(Array.isArray(path)&&path.length>=(['shape','appliqueShape'].includes(o.kind)?3:2)&&path.every(point),'points');pts+=path.length;}
   if(o.kind==='satin')check(g.paths.length===2,'rails');if(o.kind==='appliqueShape')check(num(g.border,1,5),'border');
  }else if(o.kind==='bezier'){check(Array.isArray(g.nodes)&&g.nodes.length>=2&&g.nodes.length<=2000&&typeof g.closed==='boolean'&&(!g.closed||g.nodes.length>=3)&&g.nodes.every(n=>n&&point(n.p)&&point(n.in)&&point(n.out)),'bezier');pts+=g.nodes.length*3;
  }else if(o.kind==='text'){check(str(g.text,60)&&/^[A-ZÁÉÍÓÚÜÑ0-9 .!?-]+$/i.test(g.text)&&num(g.height,3,40)&&['single','bean','italic'].includes(g.style)&&(!g.arc||num(g.arc,-90,90)),'text');if(g.baseline){check(Array.isArray(g.baseline)&&g.baseline.length>=2&&g.baseline.length<=2000&&g.baseline.every(point),'baseline');pts+=g.baseline.length;}if(g.font){check(typeof g.font.name==='string'&&g.font.name.length<=100&&g.font.version===1&&g.font.glyphs&&typeof g.font.glyphs==='object','font');for(const a of Object.values(g.font.glyphs)){check(a&&num(a.advance,.1,3)&&Array.isArray(a.paths)&&a.paths.length<=40,'glyph');for(const p of a.paths){check(Array.isArray(p)&&p.length>=2&&p.every(q=>point(q)&&q.every(v=>v>=-2&&v<=3)),'glyph-path');pts+=p.length;}}}}
  else if(o.kind==='applique')check(num(g.width,5,85)&&num(g.height,5,85)&&num(g.border,1,5)&&g.border<Math.min(g.width,g.height)/2,'applique');
  else if(o.kind==='mask'){
   check(int(g.w,1,1000)&&int(g.h,1,1000)&&num(g.mmPerPixel,.04,1)&&Array.isArray(g.runs)&&g.runs.length%2===0,'mask');
   let end=0;for(let k=0;k<g.runs.length;k+=2){const a=g.runs[k],n=g.runs[k+1];check(int(a,end,g.w*g.h-1)&&int(n,1,g.w*g.h-a),'runs');end=a+n;}pix+=g.w*g.h;
  }else if(o.kind==='stitches'){
   check(Array.isArray(g.cmds)&&Array.isArray(g.threads)&&g.threads.length>0&&g.threads.length<=255&&g.threads.every(c=>int(c,0,0xffffff))&&num(t.scale,.8,1.2),'stitches');
   cmd+=g.cmds.length;let colors=1,seen=0;for(const c of g.cmds){check(Array.isArray(c)&&c.length>=3&&num(c[0],-300,300)&&num(c[1],-300,300)&&[0,1,2,5].includes(c[2]),'command');if(c[2]===0)seen++;if(c[2]===5){check(seen>0,'color-block');colors++;seen=0;}}check(seen>0&&colors===g.threads.length,'color-block');
  }else throw Error('kind');
  check(pts<=LIMITS.points&&cmd<=LIMITS.commands&&pix<=LIMITS.pixels,'complexity');
 }
 return clone(p);
}
export function encodeProject(p){const s=JSON.stringify(validateProject(p));check(s.length<=LIMITS.bytes,'file-size');return s;}
export function decodeProject(s){check(typeof s==='string'&&s.length<=LIMITS.bytes,'file-size');return validateProject(JSON.parse(s));}
export const rectangle=(w,h)=>[[0,0],[w,0],[w,h],[0,h]];
export const ellipse=(w,h,n=72)=>Array.from({length:n},(_,k)=>[w/2+w/2*Math.cos(k*2*Math.PI/n),h/2+h/2*Math.sin(k*2*Math.PI/n)]);
export function transformPoint(p,t){const a=t.rotation*Math.PI/180,x=p[0]*t.scale,y=p[1]*t.scale;return [t.x+x*Math.cos(a)-y*Math.sin(a),t.y+x*Math.sin(a)+y*Math.cos(a)];}
export function encodeMask(a){const r=[];for(let k=0;k<a.length;){if(!a[k]){k++;continue;}let j=k+1;while(j<a.length&&a[j])j++;r.push(k,j-k);k=j;}return r;}
export function decodeMask(g){const a=new Uint8Array(g.w*g.h);for(let k=0;k<g.runs.length;k+=2)a.fill(1,g.runs[k],g.runs[k]+g.runs[k+1]);return a;}
export function history(initial,limit=30){let current=validateProject(initial),back=[],forward=[];return {get value(){return current;},get canUndo(){return !!back.length;},get canRedo(){return !!forward.length;},set(p){p=validateProject(p);back.push(current);if(back.length>limit)back.shift();current=p;forward=[];return p;},undo(){if(back.length){forward.push(current);current=back.pop();}return current;},redo(){if(forward.length){back.push(current);current=forward.pop();}return current;}};}
