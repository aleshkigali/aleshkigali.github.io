"""照片进网站前的处理：缩小、糊掉路人和车牌、去掉拍摄信息和定位。

平时不用自己跑：tools/serve.py 打开网站，点“编辑”里的“加一张”就会用到这里。
最早那五张是写在下面 PHOTOS 里做的，要重做就 python3 tools/photos.py <原图文件夹>。
糊的地方按原图像素写：(中心 x, 中心 y, 半宽, 半高)。
"""
import io
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image, ImageCms, ImageDraw, ImageFilter, ImageOps, UnidentifiedImageError

SIZE = (1600, 1500)
PHOTOS = {
    'alley': ('小巷.jpg', [(487, 1742, 34, 36), (512, 1745, 26, 30), (808, 1722, 178, 32), (1117, 1740, 44, 50)]),
    'street': ('大街.webp', [(166, 869, 20, 8), (62, 836, 12, 11), (91, 836, 11, 11), (445, 826, 9, 9), (552, 820, 20, 11), (638, 816, 11, 11)]),
    'arch': ('拱门.jpg', [(738, 1792, 32, 34), (968, 1716, 36, 34), (1021, 1724, 28, 30), (1106, 1720, 28, 28), (1279, 1694, 22, 24), (1296, 1732, 18, 34)]),
    'roofs': ('屋顶.jpg', []),
    'paris': ('巴黎.jpg', [(1390, 1450, 38, 30), (1338, 1480, 36, 24)]),
}


def heic(data):
    """iPhone 的 HEIC，Pillow 不认识，用 macOS 自带的 sips 转。"""
    with tempfile.TemporaryDirectory() as folder:
        src, out = Path(folder, 'in'), Path(folder, 'out.jpg')
        src.write_bytes(data)
        subprocess.run(['/usr/bin/sips', '-s', 'format', 'jpeg', '-s', 'formatOptions', '95', str(src), '--out', str(out)],
                       check=True, capture_output=True, timeout=60)
        return out.read_bytes()


def read(data):
    """读一张原图，返回 (摆正了的图, 拍摄日期或空)。返回的图不带任何拍摄信息。"""
    try:
        im = Image.open(io.BytesIO(data))
    except UnidentifiedImageError:
        im = Image.open(io.BytesIO(heic(data)))
    exif = im.getexif()
    taken = str(exif.get_ifd(0x8769).get(0x9003) or exif.get(0x0132) or '')[:10].replace(':', '.')
    icc = im.info.get('icc_profile')
    im = ImageOps.exif_transpose(im)
    if icc and im.mode == 'RGB':        # 手机的广色域不转的话，网页上会发灰
        try:
            im = ImageCms.profileToProfile(im, ImageCms.ImageCmsProfile(io.BytesIO(icc)), ImageCms.createProfile('sRGB'))
        except ImageCms.PyCMSError:
            pass
    im = im.convert('RGB')
    im.info = {}                        # Pillow 存图时会把这里的备注、XMP 带上，里面可能有定位
    return im, taken if len(taken) == 10 and taken.replace('.', '').isdigit() and taken > '1900' else ''


def shrink(im):
    im = im.copy()
    im.thumbnail(SIZE, Image.LANCZOS)
    return im


def blur(im, spots):
    k = im.width / 1500
    for x, y, w, h in spots:
        edge = 5 * k + 2
        radius = max(14 * k, min(w, h) * .6)
        pad = int(radius * 3 + edge * 3)
        box = (max(0, int(x - w - pad)), max(0, int(y - h - pad)), min(im.width, int(x + w + pad)), min(im.height, int(y + h + pad)))
        part = im.crop(box)
        mask = Image.new('L', part.size)
        cx, cy = x - box[0], y - box[1]
        ImageDraw.Draw(mask).ellipse((cx - w - edge, cy - h - edge, cx + w + edge, cy + h + edge), fill=255)
        part.paste(part.filter(ImageFilter.GaussianBlur(radius)), mask=mask.filter(ImageFilter.GaussianBlur(edge / 2)))
        im.paste(part, box[:2])
    return im


def store(im, target):
    im.save(target, 'JPEG', quality=82, optimize=True, progressive=True)


if __name__ == '__main__':
    src, out = Path(sys.argv[1]), Path(__file__).resolve().parents[1] / 'photos'
    for name, (file, spots) in PHOTOS.items():
        im = shrink(blur(read((src / file).read_bytes())[0], spots))
        store(im, out / f'{name}.jpg')
        print(name, im.size, (out / f'{name}.jpg').stat().st_size // 1024, 'KB')
