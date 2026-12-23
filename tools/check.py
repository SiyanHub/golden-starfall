"""Check the offline build and decode both full movies at a small probe size."""
from pathlib import Path
from fractions import Fraction
import json
import subprocess as sp
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
def verify(filename, width, height):
    target = str(ROOT/filename)
    info=json.loads(sp.check_output(['ffprobe','-v','error','-show_streams','-of','json',target]))
    (v,)=info['streams']
    assert v['codec_name']=='h264' and v['pix_fmt']=='yuv420p'
    assert (v['width'],v['height'])==(width,height)
    assert Fraction(v['avg_frame_rate'])==60
    assert abs(float(v['duration'])-1084/60)<.002
    size='320:180' if width>height else '180:320'
    raw=sp.check_output(['ffmpeg','-nostdin','-v','error','-xerror','-i',target,
                         '-vf','scale='+size+':flags=area,format=gray',
                         '-fps_mode','passthrough','-f','rawvideo','-'])
    pixels=np.frombuffer(raw,np.uint8).reshape(-1,320*180)
    assert len(pixels)==1084
    peak=np.max(pixels,axis=1)
    repeats=np.sum(np.all(pixels[1:]==pixels[:-1],axis=1))
    assert peak.min()>100 and not repeats, (peak.min(), repeats)
    print(filename, width, height, len(pixels),'frames, no blank or repeated frames')

html=(ROOT/'index.html').read_text('utf-8')
assert '__SCENE__' not in html and '__SHADERS__' not in html
assert 'data:image/png;base64,' in html and 'https://' not in html
assert (ROOT/'src'/'player.js').read_text('utf-8') in html
print('Inline scripts and title present')
verify('鎏金星河.mp4',2560,1440)
verify('鎏金星河-竖屏.mp4',1080,1920)