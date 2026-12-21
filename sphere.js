'use strict';
// Sample the equidistant fisheye in its native projection. The edge of the
// exposed disk is 1.994 radians from zenith. No pixels below it are synthesized.
function makeRenderer(canvas) {
 const fmt={alpha:false,antialias:false,preserveDrawingBuffer:true,depth:false,powerPreference:'low-power'}
 let gl=canvas.getContext('webgl2',fmt)||canvas.getContext('webgl',fmt)
 const rad=Math.PI/180
 let ctx, source, cpu, pixels, dim, program, tex, view, size
 const failed=()=>{throw Error('WebGL')}
 function init() {
  program=gl.createProgram()
  function shader(kind,code){
   const sh=gl.createShader(kind)
   gl.shaderSource(sh,code)
   gl.compileShader(sh)
   if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))failed()
   gl.attachShader(program,sh)
   gl.deleteShader(sh)
  }
  shader(gl.VERTEX_SHADER,'attribute vec2 a; void main(){gl_Position=vec4(a,0.,1.);}')
  shader(gl.FRAGMENT_SHADER,`
    precision highp float;
    uniform vec4 eye;
    uniform vec3 screen;
    uniform sampler2D sphere;
    void main(){
      vec2 q=(gl_FragCoord.xy-.5*screen.xy)*screen.z;
      float z=eye.w-q.y*eye.z, up=eye.z+q.y*eye.w;
      vec2 horizontal=vec2(eye.y*q.x+eye.x*z,eye.y*z-eye.x*q.x);
      float len=max(length(horizontal),.000001);
      vec2 uv=vec2(.5)+(atan(len,up)/3.988)*horizontal/len;
      gl_FragColor=texture2D(sphere,uv);
    }`)
  gl.linkProgram(program)
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))failed()
  gl.useProgram(program)
  const b=gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER,b)
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW)
  const a=gl.getAttribLocation(program,'a')
  gl.vertexAttribPointer(a,2,gl.FLOAT,false,0,0); gl.enableVertexAttribArray(a)
  view=gl.getUniformLocation(program,'eye');size=gl.getUniformLocation(program,'screen')
 }
 if(gl){try{init()}catch(e){const copy=canvas.cloneNode();canvas.replaceWith(copy);canvas=copy;gl=null}}
 if(!gl)ctx=canvas.getContext('2d',{alpha:false})
 const max=gl ? gl.getParameter(gl.MAX_TEXTURE_SIZE):2048
 function upload(img) {
  if(gl){
   const next=gl.createTexture()
   gl.bindTexture(gl.TEXTURE_2D,next)
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE)
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
   const mip=!!(window.WebGL2RenderingContext && gl instanceof WebGL2RenderingContext)||!(img.width&(img.width-1))
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,mip?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR)
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img)
   if(mip)gl.generateMipmap(gl.TEXTURE_2D)
   if(gl.getError()!==gl.NO_ERROR){
    gl.deleteTexture(next);gl.bindTexture(gl.TEXTURE_2D,tex);failed()
   }
   if(tex)gl.deleteTexture(tex)
   tex=next
  }else{
   const temp=document.createElement('canvas')
   dim=temp.width=temp.height=Math.min(max,img.width)
   const g=temp.getContext('2d',{willReadFrequently:true})
   g.drawImage(img,0,0,dim,dim)
   pixels=g.getImageData(0,0,dim,dim).data
   temp.width=temp.height=1
  }
  source=img
 }
 function draw(cam,moving=false) {
  if(!source)return
  const w=canvas.clientWidth,h=canvas.clientHeight
  if(!w||!h)return
  const limit=gl?(moving?2500000:6100000):(moving?160000:1300000)
  const scale=Math.min(devicePixelRatio||1,Math.sqrt(limit/w/h),gl?8192/w:2560/w)
  const W=Math.max(1,Math.round(w*scale)),H=Math.max(1,Math.round(h*scale))
  if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H;cpu=null}
  const a=cam.yaw*rad,b=cam.pitch*rad,sa=Math.sin(a),ca=Math.cos(a),sb=Math.sin(b),cb=Math.cos(b),k=2*Math.tan(cam.fov*rad/2)/H
  if(gl){
   gl.viewport(0,0,W,H)
   gl.uniform4f(view,sa,ca,sb,cb)
   gl.uniform3f(size,W,H,k)
   gl.drawArrays(gl.TRIANGLES,0,3)
  }else{
   // Bilinear software path for mobile webviews with hardware rendering off.
   if(!cpu)cpu=ctx.createImageData(W,H)
   const out=cpu.data, l=dim*4,c=(dim-1)/2,rd=dim/3.988
   for(let y=0,pos=0;y<H;y++){
    const t=(H*.5-y-.5)*k, z=cb-t*sb,up=sb+t*cb
    for(let x=0;x<W;x++,pos+=4){
     const r=(x+.5-W*.5)*k, d=Math.max(.0000001,Math.sqrt(r*r+z*z)),m=rd*Math.atan2(d,up)/d
     const u=c+(ca*r+sa*z)*m,v=c+(ca*z-sa*r)*m
     const i=u|0,j=v|0,du=u-i,dv=v-j
     let n=(i+j*dim)*4
     for(let b=0;b<3;b++,n++){
      out[pos+b]=(pixels[n]*(1-du)+pixels[n+4]*du)*(1-dv)+(pixels[n+l]*(1-du)+pixels[n+l+4]*du)*dv
     }
     out[pos+3]=255
    }
   }
   ctx.putImageData(cpu,0,0)
  }
 }
 canvas.addEventListener('webglcontextlost',e=>e.preventDefault())
 canvas.addEventListener('webglcontextrestored',()=>{tex=null;init();if(source)upload(source);window.dispatchEvent(new Event('resize'))})
 return {max,upload,draw}
}
