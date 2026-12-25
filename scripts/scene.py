"""물건 그림(img/*.webp)과 상표 자리(img/labels.json)를 만듭니다. 사진이 아니라 scene.glsl로 빛을 계산해 그린 그림입니다.
이름.webp는 불을 켠 하얀 스튜디오, 이름-n.webp는 불을 끈 영화 장면이고, 둘은 물건 자리가 똑같습니다.
준비: pip install playwright pillow, 그래픽 장치가 있는 컴퓨터
실행: python scripts/scene.py [이름 ...] [--quick]"""
import base64, io, json, math, os, sys
from PIL import Image
from playwright.sync_api import sync_playwright

W, H, SPP = 1600, 900, 210
# 이름: 모양 번호, 카메라, 바라보는 곳, 화면에 담는 높이, 색 다섯(뒤의 빛, 불빛 셋), 물건 색 둘, 상표 자리(가운데 x, y, z와 너비, 높이), 씨앗
def scene(n, cam, aim, tall, glow, lights, tint, label, seed, plate=0): return dict(n=n, cam=cam, aim=aim, tall=tall, glow=glow, lights=lights, tint=tint, label=label, seed=seed, plate=plate)
AMBER, CREAM, RED, TEAL, PINK, BLUE, WHITE, GOLD, GREEN = (1, .55, .18), (1, .86, .66), (1, .16, .10), (.16, .75, .72), (1, .32, .55), (.25, .45, 1), (.85, .92, 1), (1, .72, .30), (.45, .9, .35)
SCENES = {
  'jar': scene(0, (0, .74, 5.0), (0, .43, 0), 1.40, (.17, .055, .030), (AMBER, CREAM, RED), ((.79, .79, .78), (.83, .83, .82)), (0, .29, .5, .60, .44), .0),
  'mask': scene(0, (0, .74, 5.0), (0, .43, 0), 1.40, (.018, .085, .080), (TEAL, CREAM, GREEN), ((.62, .78, .68), (.90, .91, .88)), (0, .29, .5, .60, .44), 1.0),
  'bottle': scene(1, (0, 1.05, 7.2), (0, .92, 0), 2.36, (.030, .075, .040), (AMBER, GOLD, GREEN), ((.5, .5, .5), (.5, .5, .5)), (0, .47, .363, .56, .46), 2.0),
  'choco': scene(2, (0, .72, 5.2), (0, .47, 0), 1.46, (.030, .045, .150), (GOLD, CREAM, BLUE), ((.21, .009, .018), (.80, .62, .40)), (.14, .42, .12, .80, .52), 3.0, 1),
  'tube': scene(3, (0, .82, 6.0), (0, .68, 0), 2.02, (.190, .080, .030), (AMBER, TEAL, CREAM), ((.60, .76, .82), (.90, .91, .91)), (0, .83, .17, .40, .66), 4.0),
  'gummy': scene(5, (0, .66, 5.2), (0, .52, 0), 1.52, (.120, .025, .110), (PINK, TEAL, CREAM), ((.90, .30, .035), (.9, .9, .9)), (0, .50, .17, .60, .62), 5.0, 1),
  'cracker': scene(6, (0, .66, 5.2), (0, .50, 0), 1.48, (.200, .040, .015), (RED, AMBER, CREAM), ((.80, .70, .50), (.9, .9, .9)), (0, .49, .16, .72, .60), 6.0, 1),
  'bread': scene(7, (0, .62, 5.0), (0, .40, 0), 1.26, (.150, .095, .035), (CREAM, AMBER, WHITE), ((.93, .66, .22), (.9, .9, .9)), (0, .36, .24, .84, .42), 7.0, 1),
  'liner': scene(8, (0, .92, 6.0), (0, .69, 0), 1.96, (.075, .025, .100), (PINK, CREAM, BLUE), ((.1, .1, .1), (.1, .1, .1)), (.09, .62, .03, .56, .84), 8.0),
  'pen': scene(12, (0, .92, 6.0), (0, .69, 0), 1.96, (.018, .045, .130), (WHITE, BLUE, AMBER), ((.9, .9, .9), (.03, .10, .45)), (.09, .62, .03, .56, .84), 9.0),
  'pencil': scene(13, (0, .92, 6.0), (0, .69, 0), 1.96, (.045, .070, .060), (WHITE, GREEN, CREAM), ((.9, .9, .9), (.02, .22, .16)), (.09, .62, .03, .56, .84), 10.0),
  'nails': scene(9, (0, .88, 6.0), (0, .65, 0), 1.86, (.170, .040, .075), (PINK, WHITE, GOLD), ((.86, .28, .36), (.9, .9, .9)), (0, .33, .03, .66, .48), 11.0),
  'lipstick': scene(10, (0, .72, 5.2), (-.02, .48, 0), 1.46, (.130, .020, .035), (GOLD, RED, CREAM), ((.9, .9, .9), (.9, .9, .9)), (.20, .50, .10, .50, .82), 12.0),
  'box': scene(14, (0, .74, 5.2), (0, .45, 0), 1.46, (.055, .050, .048), (CREAM, WHITE, AMBER), ((.40, .255, .135), (.58, .44, .28)), (.14, .42, .34, .76, .56), 15.0, 1),
  'tin': scene(11, (0, .82, 5.2), (0, .33, 0), 1.18, (.020, .060, .075), (GOLD, CREAM, TEAL), ((.020, .055, .130), (.9, .9, .9)), (0, .24, .425, .64, .27), 13.0),
}
# 다섯 물건이 함께 선 첫 화면 장면. 자리는 scene.glsl의 seat와 같아야 합니다. (x, z, 돌린 각도, 상표)
GROUP = {'n': 30, 'cam': (0, 1.42, 10.0), 'aim': (.13, .93, 0), 'tall': 2.56, 'glow': (.150, .045, .028), 'lights': (AMBER, CREAM, RED), 'tint': ((1, 1, 1), (1, 1, 1)), 'seed': 14.0, 'plate': 0}
SEATS = {'gummy': (-1.70, .06, .24), 'bottle': (-.80, -.26, -.10), 'jar': (.16, .12, .05), 'tube': (.98, -.12, -.08), 'choco': (1.98, -.02, -.22)}
TALL = {'gummy': (1.04, .84), 'bottle': (1.91, .72), 'jar': (.815, 1.03), 'tube': (1.385, .66), 'choco': (.95, 1.34)}
ROW = {**SCENES['jar'], 'n': 20, 'cam': (0, 1.25, 5.0), 'aim': (0, .42, 0), 'glow': (.045, .016, .010), 'wall': 1, 'tall': 1.36}
JS = '''async ([glsl,den,W,H,spp,u3,u2,u1,ui,noise])=>{
 const c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('webgl2',{powerPreference:'high-performance'});g.getExtension('EXT_color_buffer_float');
 const sh=(t,s)=>{const x=g.createShader(t);g.shaderSource(x,s);g.compileShader(x);if(!g.getShaderParameter(x,g.COMPILE_STATUS))throw new Error(g.getShaderInfoLog(x));return x};
 const pr=f=>{const p=g.createProgram();g.attachShader(p,sh(g.VERTEX_SHADER,`#version 300 es\\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}`));g.attachShader(p,sh(g.FRAGMENT_SHADER,f));g.linkProgram(p);if(!g.getProgramParameter(p,g.LINK_STATUS))throw new Error(g.getProgramInfoLog(p));return p};
 const mk=()=>{const t=g.createTexture();g.bindTexture(g.TEXTURE_2D,t);g.texStorage2D(g.TEXTURE_2D,1,g.RGBA32F,W,H);for(const k of [g.TEXTURE_MIN_FILTER,g.TEXTURE_MAG_FILTER])g.texParameteri(g.TEXTURE_2D,k,g.NEAREST);for(const k of [g.TEXTURE_WRAP_S,g.TEXTURE_WRAP_T])g.texParameteri(g.TEXTURE_2D,k,g.CLAMP_TO_EDGE);const f=g.createFramebuffer();g.bindFramebuffer(g.FRAMEBUFFER,f);g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.TEXTURE_2D,t,0);return[t,f]};
 const p=pr(glsl),q=pr(den);let A=mk(),B=mk();g.useProgram(p);const u=n=>g.getUniformLocation(p,n);
 g.uniform2f(u('R'),W,H);g.uniform1i(u('prev'),0);for(const k in u3)g.uniform3f(u(k),...u3[k]);for(const k in u2)g.uniform2f(u(k),...u2[k]);for(const k in u1)g.uniform1f(u(k),u1[k]);for(const k in ui)g.uniform1i(u(k),ui[k]);
 g.viewport(0,0,W,H);g.enable(g.SCISSOR_TEST);g.activeTexture(g.TEXTURE0);
 const bands=async(n,rest)=>{for(let k=0;k<n;k++){const a=Math.floor(H*k/n),b=Math.floor(H*(k+1)/n);g.scissor(0,a,W,b-a);g.drawArrays(g.TRIANGLES,0,3);if(rest){g.finish();await new Promise(r=>setTimeout(r))}}};
 for(let f=0;f<spp;f++){g.bindTexture(g.TEXTURE_2D,A[0]);g.bindFramebuffer(g.FRAMEBUFFER,B[1]);g.uniform1i(u('F'),f);await bands(Math.max(1,Math.round(H/300)));if(f%4===3){g.finish();await new Promise(r=>setTimeout(r))}[A,B]=[B,A]}
 let ref=[1,1,1];
 if(ui.LIT){const w=W>>2,h=Math.round(H*.05),px=new Float32Array(w*h*4);g.bindFramebuffer(g.FRAMEBUFFER,A[1]);g.readPixels(0,2,w,h,g.RGBA,g.FLOAT,px);ref=[0,1,2].map(k=>{const v=[];for(let x=0;x+8<=w;x+=8){let s=0,n=0;for(let y=0;y<h;y++)for(let i=x;i<x+8;i++){const j=(y*w+i)*4,c=px[j+3]%1024;s+=px[j+k];n+=c}if(n>99)v.push(s/n)}v.sort((a,b)=>b-a);return v[v.length>>2]??1.8})} // 그림자가 닿지 않는 바닥을 하양으로 맞춥니다
 g.useProgram(q);const v=n=>g.getUniformLocation(q,n);g.uniform1i(v('src'),0);g.uniform2i(v('S'),W,H);g.uniform3f(v('ref'),...ref);g.uniform1i(v('LIT'),ui.LIT);g.uniform1f(v('noise'),noise);
 for(let pass=0;pass<2;pass++){g.uniform1i(v('pass'),pass);g.bindTexture(g.TEXTURE_2D,A[0]);g.bindFramebuffer(g.FRAMEBUFFER,B[1]);await bands(pass?24:1,pass);[A,B]=[B,A]}
 g.disable(g.SCISSOR_TEST);g.bindFramebuffer(g.FRAMEBUFFER,A[1]);const px=new Float32Array(W*H*4);g.readPixels(0,0,W,H,g.RGBA,g.FLOAT,px);
 const im=new ImageData(W,H);for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=(y*W+x)*4,j=((H-1-y)*W+x)*4;for(let k=0;k<3;k++)im.data[j+k]=px[i+k]*255+(ui.LIT&&px[i+k]>.992?.5:Math.random()-.5);im.data[j+3]=255}
 const d=document.createElement('canvas');d.width=W;d.height=H;d.getContext('2d').putImageData(im,0,0);return d.toDataURL('image/png').split(',')[1];
}'''
# 첫 번째 단계는 밝기를 화면에 맞추고, 두 번째 단계는 주변의 닮은 무늬끼리 평균을 내어 거친 입자를 지웁니다.
DENOISE = '''#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D src; uniform ivec2 S; uniform vec3 ref; uniform int LIT, pass; uniform float noise; out vec4 o;
vec3 at(ivec2 p){ return texelFetch(src,clamp(p,ivec2(0),S-1),0).rgb; }
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);
  if(pass==0){ vec4 a=texelFetch(src,p,0); float sky=floor(a.a/1024.),n=a.a-sky*1024.; vec3 x=max((a.rgb/ref+sky)/(n+sky),0.);
    if(LIT==1){ const float s=.72; x=mix(x,s+(1.-s)*(1.-exp(-(x-s)/(1.-s)*1.9))/(1.-exp(-1.9)),step(vec3(s),x)); }
    else { x*=1.18; x=(x*(2.51*x+.03))/(x*(2.43*x+.59)+.14); }
    x=clamp(x,0.,1.); o=vec4(mix(12.92*x,1.055*pow(x,vec3(1./2.4))-.055,step(vec3(.0031308),x)),1.); return; }
  // 얼마나 거친지 이 자리에서 잽니다. 테두리를 거친 것으로 잘못 알지 않게, 네 방향 가운데 가장 매끈한 쪽을 믿습니다.
  float s=1e9; ivec2 D[4]=ivec2[4](ivec2(1,0),ivec2(0,1),ivec2(1,1),ivec2(1,-1));
  for(int k=0;k<4;k++){ float e=0.; for(int i=-5;i<=5;i++){ vec3 x=at(p+D[k]*(i-1))-2.*at(p+D[k]*i)+at(p+D[k]*(i+1)); e+=dot(abs(x),vec3(1./3.)); } s=min(s,e/11.*.51); }
  float noise=clamp(s*1.15,noise,.16);
  vec3 sum=vec3(0); float all=0.;
  for(int j=-7;j<=7;j++) for(int i=-7;i<=7;i++){ float d=0.;
    for(int b=-1;b<=1;b++) for(int a=-1;a<=1;a++){ vec3 e=at(p+ivec2(a,b))-at(p+ivec2(i+a,j+b)); d+=dot(e,e); }
    float w=exp(-max(0.,d/27.-2.*noise*noise)/(noise*noise*.55)); sum+=w*at(p+ivec2(i,j)); all+=w; }
  o=vec4(sum/all,1.);
}'''


# ---- 상표 자리. 상표에 그린 점(1000분의 1 단위)을 그림의 점으로 옮기는 행렬을 셈합니다.
sub = lambda a, b: [x - y for x, y in zip(a, b)]
dot = lambda a, b: sum(x * y for x, y in zip(a, b))
unit = lambda a: [x / math.sqrt(dot(a, a)) for x in a]
cross = lambda a, b: [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
def fov(s): return 2 * math.atan(s['tall'] / 2 / math.dist(s['cam'], s['aim']))


def matrix(s, label, w, h, seat=(0, 0, 0), flat=False):
    f = unit(sub(s['aim'], s['cam'])); x = unit(cross(f, [0, 1, 0])); y = cross(x, f); k = 2 * math.tan(fov(s) / 2)
    lx, ly, lz, lw, lh = label; px, pz, a = seat; c, n = math.cos(-a), math.sin(-a)
    def at(u, v):
        p = [px + c * u + n * lz, v, pz - n * u + c * lz]; d = sub(p, s['cam']); z = s['tall'] if flat else dot(d, f) * k
        return w / 2 + dot(d, x) / z * h, h / 2 - dot(d, y) / z * h
    o, r, b = at(lx - lw / 2, ly + lh / 2), at(lx + lw / 2, ly + lh / 2), at(lx - lw / 2, ly - lh / 2)
    m = [(r[0] - o[0]) / lw, (r[1] - o[1]) / lw, (b[0] - o[0]) / lh, (b[1] - o[1]) / lh]
    return [round(v / 1000, 5) for v in m] + [round(o[0], 1), round(o[1], 1), round(lw * 1000), round(lh * 1000)]


SIZE = {'shelf': (2000, 900, 230), 'row': (512, 544, 420)}
if __name__ == '__main__':
    names = [] if '--labels' in sys.argv else [a for a in sys.argv[1:] if not a.startswith('-')] or [*SCENES, 'shelf', 'row']  # --labels는 상표 자리만 다시 적습니다
    quick = '--quick' in sys.argv; out = os.environ.get('OUT', 'img'); os.makedirs(out, exist_ok=True)
    all_ = {**SCENES, 'shelf': GROUP, 'row': ROW}
    places = {k: matrix(s, s['label'], W, H) for k, s in SCENES.items()}
    places['row'] = matrix(ROW, ROW['label'], *SIZE['row'][:2], flat=True)
    places['shelf'] = {}
    for k, v in SEATS.items():
        tall, wide = TALL[k]; body = matrix(GROUP, (0, tall / 2, 0, wide, tall), *SIZE['shelf'][:2], seat=v)
        places['shelf'][k] = matrix(GROUP, SCENES[k]['label'], *SIZE['shelf'][:2], seat=v) + [round(body[4] + body[0] * body[6] / 2, 1), round(body[5], 1), round(body[0] * body[6], 1), round(body[3] * body[7], 1)]
    json.dump(places, open(f'{out}/labels.json', 'w'), separators=(',', ':'))
    glsl = open('scripts/scene.glsl', encoding='utf-8').read()
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist']); g = b.new_page(); g.set_default_timeout(580000)
        for name in names:
            s = all_[name]; w, h, spp = SIZE.get(name, (W, H, SPP))
            if name == 'shelf': w, h = w * 13 // 10, h * 13 // 10  # 하나씩 가까이 비추므로 더 크게 그립니다. 자리는 2000x900으로 적습니다
            if '--day' not in sys.argv and '--night' in sys.argv: spp = spp * 9 // 5  # 어두운 장면은 거친 점이 잘 보여서 더 오래 계산합니다
            if quick: w, h, spp = w * 7 // 20, h * 7 // 20, 40
            u3 = {'CAM': s['cam'], 'AIM': s['aim'], 'G0': s['glow'], 'K1': s['lights'][0], 'K2': s['lights'][1], 'K3': s['lights'][2], 'T1': s['tint'][0], 'T2': s['tint'][1], 'LC': s.get('label', (0,) * 5)[:3]}
            for lit in ((1,) if '--day' in sys.argv else (0,) if '--night' in sys.argv else (1, 0)):
                png = g.evaluate(JS, [glsl, DENOISE, w, h, spp, u3, {'LS': s.get('label', (0,) * 5)[3:]}, {'FOV': s['tall'] if name == 'row' else fov(s), 'SEED': s['seed'], 'WALL': s.get('wall', 0)}, {'SCN': s['n'], 'LIT': lit, 'PLATE': s['plate']}, .55 / math.sqrt(spp)])
                im = Image.open(io.BytesIO(base64.b64decode(png))).convert('RGB'); file = f"{out}/{name}{'' if lit else '-n'}"
                if quick: im.save(file + '.png'); continue
                im.save(file + '.webp', quality=82, method=6)
                if name != 'row': im.resize((w // 2, h // 2), Image.LANCZOS).save(file + '-s.webp', quality=78, method=6)
            print(name, flush=True)
        b.close()
