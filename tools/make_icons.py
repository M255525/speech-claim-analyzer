# 產生 PWA 圖示：程式自繪「對話框裡的逐字稿＋四色畫線」，沒有外部素材。
import os
from PIL import Image, ImageDraw
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'icons'); os.makedirs(out, exist_ok=True)
def draw(size, pad, round_bg):
    s = 4 * size; im = Image.new('RGBA', (s, s), (0, 0, 0, 0) if round_bg else '#24324A'); d = ImageDraw.Draw(im)
    if round_bg: d.rounded_rectangle([0, 0, s - 1, s - 1], radius=s * .2, fill='#24324A')
    w = s * (1 - 2 * pad); X = lambda v: s * pad + w * v
    d.rounded_rectangle([X(.06), X(.1), X(.94), X(.78)], radius=w * .09, fill='#FFFFFF')
    d.polygon([(X(.22), X(.76)), (X(.44), X(.76)), (X(.24), X(.95))], fill='#FFFFFF')
    for i, (a, b, c) in enumerate(((.17, .62, '#0B9A7F'), (.34, .83, '#2B6FDB'), (.17, .48, '#E0A100'), (.4, .76, '#D0416F'))):
        y = .22 + i * .14
        d.rounded_rectangle([X(.17), X(y), X(.83), X(y + .035)], radius=w * .017, fill='#C3CCD9')
        d.rounded_rectangle([X(a), X(y + .045), X(b), X(y + .085)], radius=w * .02, fill=c)
    return im.resize((size, size), Image.LANCZOS)
draw(192, .08, True).save(os.path.join(out, 'icon-192.png')); draw(512, .08, True).save(os.path.join(out, 'icon-512.png')); draw(512, .18, False).convert('RGB').save(os.path.join(out, 'icon-maskable-512.png'))
