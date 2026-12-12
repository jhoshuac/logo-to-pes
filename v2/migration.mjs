import {newProject,makeObject,encodeMask,validateProject} from './model.mjs';
// Classic editor migration keeps exact raster colors and existing stitch coordinates.
// No auto resize: larger or multi-position legacy designs must be manually reviewed.
export async function migrateClassic(p,E){
 if(!p||p.version!==1||typeof p.paint!=='string'||!p.paint.startsWith('data:image/png;base64,')||p.paint.length>24*1024*1024||!Array.isArray(p.layers)||p.layers.length>150)throw Error('legacy-project');
 const q=newProject();if(p.hoop==='60x20')q.hoop='60x20';q.name='Migrated classic project';if(Object.hasOwn(E.FABRICS,p.fabricKey))q.fabric=p.fabricKey;
 const im=new Image();await new Promise((resolve,reject)=>{im.onload=resolve;im.onerror=reject;im.src=p.paint;});
 if(im.width>2400||im.height>2400||im.width*im.height>2500000)throw Error('legacy-size');
 const cv=document.createElement('canvas');cv.width=im.width;cv.height=im.height;const ctx=cv.getContext('2d');ctx.drawImage(im,0,0);const rgba=ctx.getImageData(0,0,cv.width,cv.height).data,w=cv.width,h=cv.height;
 // Classic painting is limited to the user's known palette. Anti-aliased pixels
 // are assigned to the closest used color, with transparent pixels ignored.
 const colors=Array.isArray(p.used)?p.used.filter(c=>Number.isInteger(c)&&c>=0&&c<=0xffffff).slice(0,64):[],labels=new Int16Array(w*h).fill(-1);
 if(colors.length){for(let k=0;k<labels.length;k++){if(rgba[k*4+3]<128)continue;let best=-1,d=Infinity;for(let j=0;j<colors.length;j++){const c=colors[j],v=(rgba[k*4]-(c>>16&255))**2+(rgba[k*4+1]-(c>>8&255))**2+(rgba[k*4+2]-(c&255))**2;if(v<d){d=v;best=j;}}labels[k]=best;}}
 else if(rgba.some((v,i)=>i%4===3&&v>=128))throw Error('legacy-palette');
 const seq=Array.isArray(p.order)?[...new Set([...p.order.filter(c=>colors.includes(c)),...colors])]:colors;
 for(const c of seq){const j=colors.indexOf(c);let x0=w,x1=-1,y0=h,y1=-1;for(let k=0;k<labels.length;k++)if(labels[k]===j){const x=k%w,y=Math.floor(k/w);x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);}if(x1<0)continue;
 const W=x1-x0+1,H=y1-y0+1;if(W>1000||H>1000)throw Error('legacy-mask-size');const a=new Uint8Array(W*H);for(let y=0;y<H;y++)for(let x=0;x<W;x++)a[y*W+x]=labels[(y+y0)*w+x+x0]===j?1:0;
 q.objects.push(makeObject('mask',{w:W,h:H,mmPerPixel:.125,runs:encodeMask(a)},{name:'#'+c.toString(16).padStart(6,'0'),color:c,transform:{x:x0/8,y:y0/8},settings:{mode:p.bean?'bean':p.satinOn===false?'fill':'auto',angle:Math.max(0,Math.min(179,+p.angle||45)),spacing:Math.max(.25,Math.min(.65,1/(+p.lines||3.3)))}}));}
 for(const L of p.layers){if(!L||!Array.isArray(L.cmds)||!Array.isArray(L.threads)||![L.x,L.y,L.angle,L.scale,L.fx,L.fy].every(Number.isFinite)||L.scale<=0)throw Error('legacy-layer');const r=L.angle*Math.PI/180,c=Math.cos(r),s=Math.sin(r);const cmds=L.cmds.filter(a=>a[2]!==E.END).map(a=>{const x=a[0]*L.scale*L.fx,y=a[1]*L.scale*L.fy;return [L.x+x*c-y*s,L.y+x*s+y*c,a[2],a[3]];});q.objects.push(makeObject('stitches',{cmds,threads:L.threads},{name:String(L.name||'Layer').slice(0,100)}));}
 if(q.hoop==='60x20')for(const o of q.objects){o.transform.x+=20;o.transform.y+=40;}return validateProject(q);
}
