"""Build the self-contained player. The letter mask is rasterised once, offline."""
from base64 import b64encode
from functools import lru_cache
from pathlib import Path
import json
import io
import os
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT/'src'
SCENE = json.loads((SRC/'scene.json').read_text('utf8'))
SHADERS = ('particles.vert','particles.frag','screen.vert','blur.frag','nebula.frag','finish.frag')
MACROS = ''.join(f'#define {row[0]} {i}\n' for i,row in enumerate(SCENE['groups']))

def source(name):
    return (MACROS if name=='particles.vert' else '')+(SRC/name).read_text('utf8')

@lru_cache
def type_atlas():
    u=7
    img = Image.new('L',(160*u,160*u))
    draw = ImageDraw.Draw(img)
    fonts = Path(os.environ.get('WINDIR','C:/Windows'))/'Fonts'
    def text(y,chars,width,size,file,weight=0,opacity=255):
        font=ImageFont.truetype(str(fonts/file),round(size*u))
        if weight:
            font.set_variation_by_axes([weight])
        lengths = [font.getlength(c) for c in chars]
        gap = (width*u-sum(lengths))/(len(chars)-1)
        x = (160-width)*u/2
        for char,advance in zip(chars,lengths):
            draw.text((round(x),round(y*u)),char,opacity,font=font,anchor='ls')
            x += advance + gap
    text(9,'WINTER SYMPHONY · 2026',151,5.95,'seguisb.ttf',opacity=244)
    text(51,'鎏金星河',155,35.6,'NotoSerifSC-VF.ttf',335)
    text(90.5,'圣夜织梦',155,35.6,'NotoSerifSC-VF.ttf',335)
    for x in range(78*u):
        draw.line((4*u+x,110*u,4*u+x,110*u+4),fill=round(220*(1-x/(78*u))**.37))
    text(133,'MERRY CHRISTMAS',152,10.55,'segoeuil.ttf')
    text(156,'CRYSTAL GOLD · 3D PARTICLE COSMOS',151,4.8,'segoeui.ttf')
    return img

def build():
    png = io.BytesIO()
    type_atlas().save(png,format='PNG',optimize=True)
    data = (SRC/'player.html').read_text('utf8')
    data=data.replace('/*__SCENE__*/',json.dumps(SCENE,separators=(',',':')))
    data=data.replace('/*__SHADERS__*/',json.dumps({n:source(n) for n in SHADERS}))
    data=data.replace('__TITLE__',b64encode(png.getvalue()).decode('ascii'))
    data=data.replace('/*__PLAYER__*/',(SRC/'player.js').read_text('utf8'))
    out=ROOT/'index.html'
    out.write_text(data,encoding='utf8')
    print(out, out.stat().st_size)

if __name__=='__main__':
    build()