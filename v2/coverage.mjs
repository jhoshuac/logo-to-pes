import {decodeMask} from './model.mjs';
import {outlines} from './geometry.mjs';
// Diagnostic only. 0.4 mm grid and approximate visible top-thread width;
// the physical result depends on stabilizer, tension, material and thread.
export function coverageMap(project,result,E){
 const n=250,step=100/n,expected=new Int32Array(n*n).fill(-1),actual=new Int32Array(n*n).fill(-1);
 let eligible=0;
 for(const o of project.objects){if(!o.visible||!['shape','mask','bezier'].includes(o.kind)||['running','bean'].includes(o.settings.mode)||(o.kind==='bezier'&&!o.geometry.closed)||['contour','crosshatch','radial','spiral','motif','gradient'].includes(o.settings.pattern))continue;
 eligible++;
 if(o.kind==='mask'){const g=o.geometry,a=decodeMask(g),t=o.transform,ang=t.rotation*Math.PI/180,c=Math.cos(ang),s=Math.sin(ang);
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){const dx=(x+.5)*step-t.x,dy=(y+.5)*step-t.y,u=Math.floor((dx*c+dy*s)/(t.scale*g.mmPerPixel)),v=Math.floor((-dx*s+dy*c)/(t.scale*g.mmPerPixel));if(u>=0&&u<g.w&&v>=0&&v<g.h&&a[v*g.w+u])expected[y*n+x]=o.color;}
 }else{const rings=outlines(o);for(let y=0;y<n;y++){const yy=(y+.5)*step,xs=[];for(const p of rings)for(let i=0,j=p.length-1;i<p.length;j=i++){const a=p[i],b=p[j];if((a[1]>yy)!==(b[1]>yy))xs.push(a[0]+(yy-a[1])*(b[0]-a[0])/(b[1]-a[1]));}xs.sort((a,b)=>a-b);
 for(let i=0;i+1<xs.length;i+=2){const a=Math.max(0,Math.ceil(xs[i]/step-.5)),b=Math.min(n,Math.ceil(xs[i+1]/step-.5));if(b>a)expected.fill(o.color,y*n+a,y*n+b);}}}
 }
 if(!eligible||!result)return null;
 let last=null,ci=0;for(const c of result.cmds){const q=[c[0]/10+result.offset[0],c[1]/10+result.offset[1]];
 if(c[2]===E.COLOR_CHANGE){ci++;last=q;continue;}if(c[2]===E.JUMP){last=q;continue;}if(c[2]!==E.STITCH)continue;
 if(last&&!['underlay','tie','travel','basting'].includes(c[3])){const k=Math.max(1,Math.ceil(Math.hypot(q[0]-last[0],q[1]-last[1])/(step*.45)));for(let j=0;j<=k;j++){const x=last[0]+(q[0]-last[0])*j/k,y=last[1]+(q[1]-last[1])*j/k;const ix=Math.floor(x/step),iy=Math.floor(y/step);
 for(let yy=iy-1;yy<=iy+1;yy++)for(let xx=ix-1;xx<=ix+1;xx++)if(xx>=0&&yy>=0&&xx<n&&yy<n&&Math.hypot((xx+.5)*step-x,(yy+.5)*step-y)<=.29)actual[yy*n+xx]=result.threads[ci]??0;}}last=q;}
 const map=new Uint8Array(n*n);let total=0,missing=0,wrong=0;for(let k=0;k<map.length;k++)if(expected[k]>=0){total++;if(actual[k]<0){map[k]=1;missing++;}else if(actual[k]!==expected[k]){map[k]=2;wrong++;}}
 return {map,w:n,h:n,step,total,missing,wrong,ratio:total?1-(missing+wrong)/total:1};
}
