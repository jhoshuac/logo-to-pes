// WebGL2 instanced round thread geometry. No external dependencies or textures.
// Each instance corresponds to one actual visible needle-to-needle segment.
export function segmentsFor(result,count=Infinity){
 const data=[];if(!result)return new Float32Array();let last=null,ci=0,n=0;
 for(const c of result.cmds){if(n>=count)break;const p=[c[0]/10+result.offset[0],c[1]/10+result.offset[1]];
 if(c[2]===5){ci++;last=p;continue;}if(c[2]===1){last=p;continue;}if(c[2]!==0)continue;n++;
 if(last&&Math.hypot(p[0]-last[0],p[1]-last[1])>.015){const color=result.threads[ci]??0;data.push(...last,...p,(color>>16&255)/255,(color>>8&255)/255,(color&255)/255,n);}
 last=p;}return new Float32Array(data);
}
function shader(gl,type,source){const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;}
const vertex=`#version 300 es
precision highp float;
layout(location=0) in vec2 uv;
layout(location=1) in vec4 endpoints;
layout(location=2) in vec4 thread;
uniform float tilt,yaw,zoom,thickness,mode;
out vec3 col;out vec3 normal;out vec2 fabricUV;out float shadeMode;
vec3 rotate(vec3 p){float c=cos(yaw),s=sin(yaw);vec3 q=vec3(c*p.x-s*p.y,s*p.x+c*p.y,p.z);return vec3(q.x,q.y*cos(tilt)-q.z*sin(tilt),q.y*sin(tilt)+q.z*cos(tilt));}
void main(){
 vec3 p;vec3 n;shadeMode=mode;
 if(mode<.5){p=vec3(uv*100.,-.15);n=vec3(0,0,1);col=vec3(.87,.84,.78);}
 else{
 float t=uv.x,a=uv.y;vec2 d=endpoints.zw-endpoints.xy;float len=max(.015,length(d));vec2 along=d/len;vec2 across=vec2(-along.y,along.x);
 float h=.10+.10*sin(3.14159265*t),slope=.10*3.14159265*cos(3.14159265*t)/len;
 vec3 N=normalize(vec3(across,0.));vec3 B=normalize(vec3(-along*slope,1.));
 n=normalize(N*cos(a)+B*sin(a));p=vec3(mix(endpoints.xy,endpoints.zw,t),h+min(.05,thread.w*.0000002))+n*thickness;
 col=thread.rgb;
 }
 fabricUV=p.xy;normal=rotate(n);vec3 q=rotate(vec3(p.x-50.,50.-p.y,p.z));gl_Position=vec4(q.xy*zoom/72.,-q.z/150.,1.);
}`;
const fragment=`#version 300 es
precision highp float;
in vec3 col;in vec3 normal;in vec2 fabricUV;in float shadeMode;
uniform float sheen;out vec4 frag;
void main(){vec3 n=normalize(normal),light=normalize(vec3(-.35,.6,.8));float diffuse=.42+.55*max(0.,dot(n,light));float spec=pow(max(0.,dot(n,normalize(light+vec3(0,0,1)))),18.)*sheen;
 float weave=shadeMode<.5?.92+.08*sin(fabricUV.x*42.)*sin(fabricUV.y*42.):1.;
 frag=vec4(clamp(col*diffuse*weave+spec*.38,0.,1.),1.);
}`;
export function createThreadView(canvas){
 const gl=canvas.getContext('webgl2',{antialias:true,alpha:false});if(!gl)throw Error('webgl-unavailable');
 const program=gl.createProgram();gl.attachShader(program,shader(gl,gl.VERTEX_SHADER,vertex));gl.attachShader(program,shader(gl,gl.FRAGMENT_SHADER,fragment));gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));gl.useProgram(program);
 const tube=[];for(let i=0;i<5;i++)for(let j=0;j<8;j++){const a=i/5,b=(i+1)/5,c=j*Math.PI/4,d=(j+1)*Math.PI/4;tube.push(a,c,b,c,b,d,a,c,b,d,a,d);}
 const mesh=gl.createBuffer(),instance=gl.createBuffer(),plane=gl.createBuffer(),vao=gl.createVertexArray(),ground=gl.createVertexArray();
 gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,mesh);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(tube),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
 gl.bindBuffer(gl.ARRAY_BUFFER,instance);for(const [slot,offset] of [[1,0],[2,16]]){gl.enableVertexAttribArray(slot);gl.vertexAttribPointer(slot,4,gl.FLOAT,false,32,offset);gl.vertexAttribDivisor(slot,1);}
 gl.bindVertexArray(ground);gl.bindBuffer(gl.ARRAY_BUFFER,plane);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([0,0,1,0,1,1,0,0,1,1,0,1]),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
 const u=(k,v)=>gl.uniform1f(gl.getUniformLocation(program,k),v);
 let n=0,source=null;
 return {draw(result,{count=Infinity,tilt=35,yaw=0,zoom=1,finish='rayon'}={}){
 if(source!==result){const data=segmentsFor(result);if(data.length/8>120000)throw Error('3d-complexity');gl.bindBuffer(gl.ARRAY_BUFFER,instance);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);n=data.length/8;source=result;this.data=data;}
 // Count actual stitches, not segments (zero-length locks are omitted).
 let a=0,b=n;while(a<b){const m=(a+b)>>1;if(this.data[m*8+7]<=count)a=m+1;else b=m;}
 gl.viewport(0,0,canvas.width,canvas.height);gl.clearColor(.89,.91,.94,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);gl.useProgram(program);u('tilt',tilt*Math.PI/180);u('yaw',yaw*Math.PI/180);u('zoom',zoom);u('thickness',.14);u('sheen',finish==='matte'?.12:finish==='metallic'?1.1:.55);
 gl.bindVertexArray(ground);u('mode',0);gl.drawArrays(gl.TRIANGLES,0,6);gl.bindVertexArray(vao);u('mode',1);gl.drawArraysInstanced(gl.TRIANGLES,0,tube.length/2,a);
 },dispose(){gl.deleteBuffer(mesh);gl.deleteBuffer(instance);gl.deleteBuffer(plane);gl.deleteVertexArray(vao);gl.deleteVertexArray(ground);gl.deleteProgram(program);}};
}
