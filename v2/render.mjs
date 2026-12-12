import {outlines} from './geometry.mjs';
import {decodeMask,transformPoint} from './model.mjs';
const hex=c=>'#'+c.toString(16).padStart(6,'0');
const masks=new WeakMap();
function maskCanvas(o){let cv=masks.get(o.geometry);if(cv)return cv;const g=o.geometry;cv=document.createElement('canvas');cv.width=g.w;cv.height=g.h;const ctx=cv.getContext('2d'),im=ctx.createImageData(g.w,g.h),a=decodeMask(g);
 for(let k=0;k<a.length;k++)if(a[k]){im.data[k*4]=o.color>>16&255;im.data[k*4+1]=o.color>>8&255;im.data[k*4+2]=o.color&255;im.data[k*4+3]=255;}ctx.putImageData(im,0,0);masks.set(o.geometry,cv);return cv;}
export function drawWorkspace(cv,project,{selected=null,view='design',compiled=null,count=Infinity,relief=true,jumps=false,points=[],nodes=false,locations=[]}={}){
 const ctx=cv.getContext('2d'),k=cv.width/100;ctx.setTransform(k,0,0,k,0,0);ctx.fillStyle='#f5f1e8';ctx.fillRect(0,0,100,100);
 ctx.strokeStyle='#d5d2c9';ctx.lineWidth=.09;for(let i=0;i<=100;i+=5){ctx.beginPath();ctx.moveTo(i,0);ctx.lineTo(i,100);ctx.moveTo(0,i);ctx.lineTo(100,i);ctx.stroke();}
 ctx.strokeStyle='#9ea6ad';ctx.lineWidth=.18;ctx.strokeRect(.3,.3,99.4,99.4);ctx.setLineDash([1,1]);ctx.strokeRect(5,5,90,90);ctx.setLineDash([]);
 ctx.font='1.8px system-ui';ctx.fillStyle='#79828b';for(let i=10;i<100;i+=10){ctx.fillText(i,i+.3,2.2);ctx.fillText(i,.4,i-.4);}
 if(view==='stitches'&&compiled?.result){const r=compiled.result;let ci=0,prev=null,seen=0;ctx.lineCap='round';ctx.lineJoin='round';
 for(const c of r.cmds){if(seen>=count)break;const p=[c[0]/10+r.offset[0],c[1]/10+r.offset[1]];if(c[2]===5){ci++;prev=p;continue;}if(c[2]===1){if(jumps&&prev){ctx.strokeStyle='#88929c';ctx.lineWidth=.12;ctx.setLineDash([.8,.8]);ctx.beginPath();ctx.moveTo(...prev);ctx.lineTo(...p);ctx.stroke();ctx.setLineDash([]);}prev=p;continue;}if(c[2]!==0)continue;seen++;if(prev){const col=hex(r.threads[ci]??0);ctx.beginPath();ctx.moveTo(...prev);ctx.lineTo(...p);if(relief){ctx.strokeStyle='#0005';ctx.lineWidth=.43;ctx.stroke();}ctx.strokeStyle=col;ctx.lineWidth=.29;ctx.stroke();if(relief){ctx.strokeStyle='#ffffff44';ctx.lineWidth=.07;ctx.stroke();}}prev=p;}
 for(const l of locations){ctx.strokeStyle=l.kind==='field'?'#b91c1c':'#d97706';ctx.lineWidth=.2;ctx.strokeRect(l.x-.8,l.y-.8,1.6,1.6);}return;}
 for(const o of project.objects){if(!o.visible)continue;const path=outlines(o);ctx.save();ctx.strokeStyle=hex(o.color);ctx.fillStyle=hex(o.color);ctx.lineWidth=.35;
 if(o.kind==='mask'){const t=o.transform;ctx.translate(t.x,t.y);ctx.rotate(t.rotation*Math.PI/180);ctx.scale(t.scale,t.scale);ctx.drawImage(maskCanvas(o),0,0,o.geometry.w*o.geometry.mmPerPixel,o.geometry.h*o.geometry.mmPerPixel);}
 else if(o.kind==='text'){const t=o.transform;ctx.translate(t.x,t.y);ctx.rotate(t.rotation*Math.PI/180);ctx.scale(t.scale,t.scale);ctx.font=o.geometry.height+'px monospace';ctx.textBaseline='top';ctx.fillText(o.geometry.text,0,0);}
 else if(o.kind==='stitches'){let last=null,ci=0;for(const c of o.geometry.cmds){const p=transformPoint(c,o.transform);if(c[2]===5){ci++;last=p;continue;}if(c[2]===0&&last){ctx.strokeStyle=hex(o.geometry.threads[ci]??0);ctx.beginPath();ctx.moveTo(...last);ctx.lineTo(...p);ctx.stroke();}if(c[2]===0||c[2]===1)last=p;}}
 else{ctx.beginPath();for(const p of path){ctx.moveTo(...p[0]);for(const q of p.slice(1))ctx.lineTo(...q);if(o.kind!=='path')ctx.closePath();}if(o.kind==='path'||o.kind==='applique'||['running','bean'].includes(o.settings.mode))ctx.stroke();else ctx.fill('evenodd');}ctx.restore();
 if(o.id===selected){ctx.strokeStyle='#1d63da';ctx.lineWidth=.24;ctx.setLineDash([1,1]);for(const p of path){ctx.beginPath();ctx.moveTo(...p[0]);for(const q of p.slice(1))ctx.lineTo(...q);if(o.kind!=='path')ctx.closePath();ctx.stroke();}ctx.setLineDash([]);if(nodes&&['shape','path'].includes(o.kind)){ctx.fillStyle='#fff';for(const p of path)for(const q of p){ctx.fillRect(q[0]-.6,q[1]-.6,1.2,1.2);ctx.strokeRect(q[0]-.6,q[1]-.6,1.2,1.2);}}}
 }
 if(points.length){ctx.strokeStyle='#2159c5';ctx.fillStyle='#2159c5';ctx.lineWidth=.3;ctx.beginPath();ctx.moveTo(...points[0]);for(const p of points.slice(1))ctx.lineTo(...p);ctx.stroke();for(const p of points){ctx.beginPath();ctx.arc(...p,.55,0,Math.PI*2);ctx.fill();}}
}
export function hitObject(project,p){for(const o of [...project.objects].reverse()){if(!o.visible)continue;const a=outlines(o).flat();let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;for(const q of a){x0=Math.min(x0,q[0]);x1=Math.max(x1,q[0]);y0=Math.min(y0,q[1]);y1=Math.max(y1,q[1]);}if(p[0]>=x0-1&&p[0]<=x1+1&&p[1]>=y0-1&&p[1]<=y1+1)return o.id;}return null;}
