# 鎏金星河 · 圣夜织梦

双击 [index.html](index.html) 即可在支持 WebGL 2 的浏览器中离线观看。约 18 秒后，镜头停在全景，树和星河继续旋转。想直接看到整棵树，按 G。

## 观看与操作

单击画面或将鼠标移到下边缘可唤出播放栏。拖动改变角度，滚轮或双指捏合缩放，双击恢复视角。

| 按键 | 操作 |
| --- | --- |
| 空格 | 暂停或继续 |
| R | 从星环开场重新播放 |
| G | 跳到圣诞树全景 |
| T | 隐藏或显示片尾题字，隐藏后树会居中 |
| F | 切换全屏，取决于浏览器支持 |
| ← / → | 后退或前进一秒 |
| 0 | 复位角度与缩放 |

网页内置粒子、着色器和一张题字贴图。仓库提供 [画面预览](预览.png) 和离线网页。视频文件可在本机按下方命令生成，放在网页同级目录后可用于不支持 WebGL 2 的设备。

![鎏金星河全景](预览.png)

画面参考 [深海协议《圣诞树做好了》](https://www.douyin.com/video/7717703782704040655)。用程序重建粒子、光晕、星云和镜头，粒子轨迹与原片会有差异。网页和视频均为无声版。

## 修改与导出

- `src/scene.json` 控制镜头关键帧和各组粒子数量。每行镜头参数依次是时间、目标高度、距离和俯角。
- `src/particles.vert` 计算空间位置与动画。`src/particles.frag` 绘制星芒。其余着色器生成星云、光晕和最终色彩。
- `src/player.html` 和 `src/player.js` 管理实时渲染、触摸与键盘操作。地址末尾可加 `?loop` 循环整段动画，或加 `?t=15.35&plain` 直接看无字全景。
- `tools/build.py` 中的 `type_atlas()` 生成题字，修改后重新打包网页和渲染视频即可。

仅重新构建时需要 Python 和 Pillow。本机字体使用 Noto Serif SC 与 Segoe UI。离线渲染还用到 ModernGL、OpenGL 3.3 和 FFmpeg。验证脚本使用 NumPy 及 ffprobe。以下命令在项目根目录运行，输出会覆盖对应的生成文件。

```powershell
python tools/build.py
python tools/render.py -W 2560 -H 1440 --movie "鎏金星河.mp4"
python tools/render.py -W 1080 -H 1920 --movie "鎏金星河-竖屏.mp4"
python tools/check.py
```

视频默认使用 NVIDIA H.264 硬件编码。其他设备可指定 `--encoder libx264`。要导出无字视频，增加 `--plain`，并用 `--movie` 指定新的文件名。