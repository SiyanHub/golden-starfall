"""GPU renderer for stills and the 60 fps film. Uses the player shaders directly."""
from build import ROOT, SCENE, type_atlas, source
from PIL import Image
import argparse
import subprocess
import time
import moderngl as gl

def sample(t):
    table=SCENE['camera']
    idx=0
    while idx<len(table)-2 and t>table[idx+1][0]:
        idx+=1
    a,b=table[idx:idx+2]
    dt=b[0]-a[0]
    v=min(1,max(0,(t-a[0])/dt))
    def value(j):
        def slope(i):
            if i<=0 or i==len(table)-1:
                return 0
            p,q,r=table[i-1:i+2]
            d0=(q[j]-p[j])/(q[0]-p[0])
            d1=(r[j]-q[j])/(r[0]-q[0])
            return 0 if d0*d1<=0 else (2*d0*d1)/(d0+d1)
        return a[j]+(b[j]-a[j])*v*v*(3-2*v)+dt*v*(1-v)*((1-v)*slope(idx)-v*slope(idx+1))
    return tuple(value(i) for i in (1,2,3))

class Renderer:
    def __init__(self,w,h,scale=1.,density=1.):
        self.w,self.h=w,h
        self.density=density
        self.ctx=c=gl.create_standalone_context()
        print(c.info['GL_RENDERER'],w,h,scale,flush=True)
        self.passes={}
        for name in ('particles','nebula','blur','finish'):
            def shader(filename):
                return '#version 330\n'+source(filename)
            program=c.program(vertex_shader=shader(('particles' if name=='particles' else 'screen')+'.vert'),
                              fragment_shader=shader(name+'.frag'))
            self.passes[name]=program,c.vertex_array(program,[])
        def target(x,y,fmt='f2'):
            tex=c.texture((x,y),4,dtype=fmt)
            tex.repeat_x=tex.repeat_y=False
            tex.filter=(gl.LINEAR,gl.LINEAR)
            return c.framebuffer([tex])
        self.field=target(round(w*scale),round(h*scale))
        self.blur=[target(max(1,round(w*.5**i)),max(1,round(h*.5**i))) for i in range(1,6)]
        self.bg=target(1536,768)
        self.out=target(w,h,'f1')
        mask=type_atlas()
        self.title=c.texture(mask.size,1,mask.tobytes())
        self.title.build_mipmaps()
        self.title.repeat_x=self.title.repeat_y=False
        self.bg.use()
        self.passes['nebula'][1].render(vertices=3)
        c.blend_func=gl.ONE,gl.ONE

    def frame(self,t,heading=1.,orbit=0.,zoom=1.,pitch=0.,exposure=1.):
        c=self.ctx
        self.field.use()
        self.field.clear()
        c.enable(gl.PROGRAM_POINT_SIZE|gl.BLEND)
        p,v=self.passes['particles']
        p['size'].value=self.field.size
        p['camera'].value=sample(t)
        p['time'].value=t
        p['heading'].value=heading
        p['orbit'].value=orbit
        p['pitch'].value=pitch
        p['zoom'].value=zoom
        for i,(group,count,start,end) in enumerate(SCENE['groups']):
            if t<start or end and t>=end: continue
            density=1 if count<8000 else self.density
            p['group'].value=i
            p['density'].value=density
            v.render(mode=gl.POINTS,vertices=round(count*density))
        c.disable(gl.BLEND)
        p,v=self.passes['blur']
        source=self.field
        for dest in self.blur:
            dest.use()
            source.color_attachments[0].use(0)
            p['delta'].value=tuple(1./d for d in dest.size)
            v.render(vertices=3)
            source=dest
        self.out.use()
        p,v=self.passes['finish']
        p['time'].value=t
        p['size'].value=self.out.size
        p['exposure'].value=exposure
        p['heading'].value=heading
        for i,(name,tex) in enumerate(zip(('field','b0','b1','b2','b3','b4','skyMap','lettering'),
            [f.color_attachments[0] for f in (self.field,*self.blur,self.bg)]+[self.title])):
            tex.use(i)
            p[name].value=i
        v.render(vertices=3)
        return self.out.read(components=3,alignment=1)
    def save(self,t,file,**args):
        data=self.frame(t,**args)
        img=Image.frombytes('RGB',self.out.size,data,'raw','RGB',0,-1)
        img.save(file)
    def film(self,out,fps=60,length=SCENE['duration'],start=0.,encoder='h264_nvenc',**args):
        opts=['-preset','p6','-tune','hq','-rc','vbr','-cq','18','-b:v','0','-maxrate','82M' if self.w>1920 else '56M','-bufsize','132M' if self.w>1920 else '85M','-spatial-aq','1','-aq-strength','7','-rc-lookahead','32'] if encoder=='h264_nvenc' else ['-preset','fast','-crf','15']
        cmd=['ffmpeg','-nostdin','-hide_banner','-loglevel','error','-y','-f','rawvideo',
             '-pix_fmt','rgb24','-s',str(self.w)+'x'+str(self.h),'-framerate',str(fps),'-i','pipe:0',
             '-an','-vf','vflip,scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p',
             '-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',
             '-c:v',encoder]+opts+['-movflags','+faststart',str(out)]
        begin=time.perf_counter()
        n=round(length*fps)
        with subprocess.Popen(cmd,stdin=subprocess.PIPE) as f:
            for i in range(n):
                f.stdin.write(self.frame(start+i/fps,**args))
                if i%120==0:
                    print(i,'/',n,round(time.perf_counter()-begin,2),'s',flush=True)
            f.stdin.close()
            if f.wait(): raise RuntimeError('Encoding failed')
        print(out,out.stat().st_size,round(time.perf_counter()-begin,2),'s',flush=True)

if __name__=='__main__':
    ap=argparse.ArgumentParser()
    ap.add_argument('frames',nargs='*',type=float)
    ap.add_argument('--width','-W',type=int,default=1600)
    ap.add_argument('--height','-H',type=int,default=900)
    ap.add_argument('--scale',type=float,default=1.)
    ap.add_argument('--density',type=float,default=1.)
    ap.add_argument('--exposure',type=float,default=1.)
    ap.add_argument('--plain',action='store_true')
    ap.add_argument('--tag',default='key')
    ap.add_argument('--movie')
    ap.add_argument('--start',type=float,default=0.)
    ap.add_argument('--seconds',type=float,default=SCENE['duration'])
    ap.add_argument('--fps',type=int,default=60)
    ap.add_argument('--encoder',default='h264_nvenc')
    a=ap.parse_args()
    (ROOT/'work').mkdir(exist_ok=True)
    r=Renderer(a.width,a.height,a.scale,a.density)
    opts=dict(exposure=a.exposure,heading=0. if a.plain else 1.)
    for x in a.frames:
        r.save(x,ROOT/'work'/f'{a.tag}-{x:g}.png',**opts)
    if a.movie:
        r.film(ROOT/a.movie,a.fps,a.seconds,a.start,a.encoder,**opts)
    print('GL:',r.ctx.error)