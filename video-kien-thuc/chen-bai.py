#!/usr/bin/env python3
"""Chèn bài phiên Claude vừa viết vào CueZen, dựng lại, kiểm, đẩy lên mạng, báo Zalo.

    python3 chen-bai.py <bai/ngày.json> <lo/ngày.json>      # chạy thật
    python3 chen-bai.py <bai> <lo> --khong-day                # chèn + dựng + kiểm, không commit/đẩy/báo

Toàn bộ khâu này là MÁY, không qua phiên Claude: phiên chỉ được ghi đúng một file bài trong
`video-kien-thuc/bai/` (khoá công cụ QD-372, phiên đọc phụ đề lạ). Thứ tự và lý do:
  1. chạy lại `kiem-bai.py` — phiên báo xong chưa chắc bài đã đạt;
  2. chờ ba file `nguon/app.jsx`, `index.html`, `sw.js` sạch trong git (phiên khác đang sửa thì
     chờ, trần 60 phút) — chèn đè lên dòng chưa lưu của phiên khác là commit cuốn mất việc của họ;
  3. chèn bài vào CUỐI mảng `KNOWLEDGE` (neo `];` ngay trước `const IconArchive=`), tăng `CACHE`
     trong `sw.js`, chạy `dung.py` rồi `kiem-cuezen.py`; trượt bước nào thì TRẢ LẠI nguyên bản
     ba file, không để app nửa vời;
  4. commit đúng ba file theo đường dẫn (cấm `git add`, mục 9b), đẩy `main`;
  5. chờ GitHub Pages phục vụ bản mới (trần 6 phút) rồi mới gửi Zalo, để link trong tin mở ra
     đúng bài; quá trần vẫn gửi nhưng ghi rõ bản mạng chưa kịp cập nhật;
  6. ghi sổ `so-video.json`: video dùng ⇒ `viet`, video bị chê ⇒ `bo`, `de_sau` ⇒ giữ lại kho
     ứng viên (tối đa 02 lần hoãn rồi bỏ).

Thoát: 0 = xong (kể cả ngày không có bài) · 1 = bài trượt cổng · 3 = dựng/kiểm trượt, đã trả lại
· 4 = chờ file sạch quá trần · 5 = đẩy lỗi · 2 = lỗi khác.
"""
import importlib.util
import json
import os
import re
import subprocess
import sys
import time
import urllib.request
from datetime import datetime, timedelta, timezone

THU_MUC = os.path.dirname(os.path.abspath(__file__))
APP = os.environ.get('VKT_APP') or os.path.dirname(THU_MUC)
JSX = os.path.join(APP, 'nguon', 'app.jsx')
HTML = os.path.join(APP, 'index.html')
SW = os.path.join(APP, 'sw.js')
SO = os.environ.get('VKT_SO') or os.path.join(THU_MUC, 'so-video.json')
DUNG = '/Users/Huy/Claude/HeThong/dungapp/dung.py'
KIEM_APP = os.path.join(APP, 'kiem-cuezen.py')
DIA_CHI = 'https://huyneo1101-dotcom.github.io/nhipco/'
NEO = '\n];\nconst IconArchive='
HO_ZALO = 'justus_huy'   # «Bot JustUs», chỉ Huy nhận (xem CLAUDE.md của app, mục routine video)
HO_TELE = 'canhan'
TRAN_CHO_SACH = 60 * 60
TRAN_CHO_MANG = 6 * 60
HOAN_TOI_DA = 2
VACH = '━' * 14
DONG_MAX = 45
# launchd chạy với PATH tối giản, không có /opt/homebrew/bin, mà `dung.py` và `kiem-cuezen.py`
# gọi `node` trần: thiếu dòng này thì dựng trượt "No such file: node" (đo 30/11/2026).
MOI_TRUONG = dict(os.environ, PATH='/opt/homebrew/bin:/usr/local/bin:' + os.environ.get('PATH', ''))


def gio_vn():
    return datetime.now(timezone(timedelta(hours=7)))


def nap(ten, duong):
    spec = importlib.util.spec_from_file_location(ten, duong)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def chay(cmd, timeout=600):
    r = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout, env=MOI_TRUONG)
    return r.returncode, (r.stdout or '') + (r.stderr or '')


def bao_tele(chu):
    """Báo lỗi máy móc về Telegram riêng (không phải Zalo: Zalo chỉ chở tin bài mới)."""
    if os.environ.get('VKT_GIA_BAO'):
        with open(os.environ['VKT_GIA_BAO'], 'a', encoding='utf-8') as f:
            f.write('TELE ' + chu + '\n')
        return
    try:
        sys.path.insert(0, '/Users/Huy/Claude/HeThong')
        from routine_lib import bao
        bao(chu)
    except Exception as e:
        print('không báo được Telegram: %r' % (e,), file=sys.stderr)


def js(s):
    return "'" + (s or '').replace('\\', '\\\\').replace("'", "\\'").replace('\r', '') \
        .replace('\n', '\\n') + "'"


def bai_sang_js(b):
    dong = ["  {key:%s, tag:%s, title:%s," % (js(b['key']), js(b['tag']), js(b['title'])),
            "    intro:%s," % js(b['intro']),
            "    body:["]
    dong += ["      {h:%s, p:%s}," % (js(d['h']), js(d['p'])) for d in b['body']]
    dong.append("    ]},")
    return '\n'.join(dong)


def chen_vao(chu_jsx, b):
    if chu_jsx.count(NEO) != 1:
        raise ValueError('neo cuối mảng KNOWLEDGE xuất hiện %d lần, cần đúng 1' % chu_jsx.count(NEO))
    return chu_jsx.replace(NEO, '\n' + bai_sang_js(b) + NEO)


def tang_cache(chu_sw):
    m = re.search(r"const CACHE = 'nhipco-v(\d+)';", chu_sw)
    if not m:
        raise ValueError('không thấy dòng CACHE trong sw.js')
    return chu_sw.replace(m.group(0), "const CACHE = 'nhipco-v%d';" % (int(m.group(1)) + 1))


def file_sach(app=APP):
    rc, out = chay(['git', '-C', app, 'status', '--porcelain', '--', 'nguon/app.jsx', 'index.html',
                    'sw.js'], timeout=60)
    return rc == 0 and not out.strip()


def ngat_dong(chu, rong=DONG_MAX):
    ra, dong = [], ''
    for tu in chu.split():
        if dong and len(dong) + 1 + len(tu) > rong:
            ra.append(dong)
            dong = tu
        else:
            dong = (dong + ' ' + tu) if dong else tu
    if dong:
        ra.append(dong)
    return ra


def dung_tin(b, tom_tat, kenh, ngay, mang_kip=True):
    """Tin Zalo theo khuôn dễ đọc (congcu/CLAUDE.md, 15/08/2026): tiêu đề, vạch 14, dòng ≤45 ký
    tự, đường dẫn đứng riêng một dòng, chữ thuần."""
    dd = ngay[8:10] + '/' + ngay[5:7]
    dong = ['📚 CUEZEN · BÀI MỚI ' + dd, VACH]
    dong += ngat_dong(b['title'])
    if tom_tat:
        dong.append('')
        dong += ngat_dong(tom_tat)
    dong += [VACH]
    if kenh:
        dong += ngat_dong('Rút từ video kênh ' + kenh)
    dong += ['Mở bài:', DIA_CHI + '?bai=' + b['key']]
    if not mang_kip:
        dong += ['⏳ Bản mạng chưa kịp cập nhật,', 'vài phút nữa mở lại link.']
    return '\n'.join(dong)


def gui_zalo(chu):
    if os.environ.get('VKT_GIA_BAO'):
        with open(os.environ['VKT_GIA_BAO'], 'a', encoding='utf-8') as f:
            f.write('ZALO ' + chu + '\n')
        return 0
    sys.path.insert(0, '/Users/Huy/Claude/congcu')
    from bao_hai_kenh import bao
    rc, kq = bao(chu, ho=HO_ZALO, ho_tele=HO_TELE)
    print('gửi:', kq)
    return rc


def cho_mang(key, tran=TRAN_CHO_MANG):
    het = time.time() + tran
    while time.time() < het:
        try:
            req = urllib.request.Request(DIA_CHI + '?t=%d' % time.time(),
                                         headers={'Cache-Control': 'no-cache'})
            with urllib.request.urlopen(req, timeout=20) as r:
                # Bản dựng đổi dạng chuỗi (key: 'x' có dấu cách) nên dò id trần, đủ riêng vì
                # mọi key bài video mang tiền tố oth_v_.
                if key.encode() in r.read():
                    return True
        except Exception:
            pass
        time.sleep(20)
    return False


def ghi_so_sau(so, bai_file, lo, ngay):
    by_id = {v['id']: v for v in lo['ung_vien']}
    for d in bai_file.get('danh_gia', []):
        vid = d['id']
        if d['ket'] == 'dung':
            so['ung_vien'].pop(vid, None)
            so['da_xu_ly'][vid] = {'ket': 'viet', 'ngay': ngay, 'key': bai_file['bai']['key']}
        elif d['ket'] == 'bo':
            so['ung_vien'].pop(vid, None)
            so['da_xu_ly'][vid] = {'ket': 'bo', 'ngay': ngay, 'ly_do': d.get('ly_do', '')[:200]}
        else:
            v = so['ung_vien'].get(vid) or dict(by_id.get(vid, {}))
            v['hoan'] = v.get('hoan', 0) + 1
            if v['hoan'] > HOAN_TOI_DA:
                so['ung_vien'].pop(vid, None)
                so['da_xu_ly'][vid] = {'ket': 'hoan_qua_tran', 'ngay': ngay}
            else:
                so['ung_vien'][vid] = v
    so.setdefault('bai_da_xu_ly', {})[ngay] = bai_file.get('bai', {}).get('key') or 'khong_co_bai'


def main(argv):
    args = [a for a in argv if not a.startswith('--')]
    khong_day = '--khong-day' in argv
    if len(args) != 2:
        print(__doc__.split('\n\n')[1])
        return 2
    duong_bai, duong_lo = args
    kb = nap('kiem_bai', os.path.join(THU_MUC, 'kiem-bai.py'))
    qt = nap('vkt_quet', os.path.join(THU_MUC, 'quet.py'))
    try:
        bai_file = json.load(open(duong_bai, encoding='utf-8'))
        lo = json.load(open(duong_lo, encoding='utf-8'))
    except (OSError, ValueError) as e:
        bao_tele('🔴 Bài CueZen từ video: không đọc được file bài %s (%r)' % (duong_bai, e))
        return 2
    ngay = lo['ngay']
    so = qt.doc_so(SO)
    if ngay in so.get('bai_da_xu_ly', {}):
        print('lô %s đã xử lý (%s), bỏ qua' % (ngay, so['bai_da_xu_ly'][ngay]))
        return 0
    keys, titles = kb.bai_dang_co(JSX)
    loi = kb.kiem(bai_file, lo, keys, titles)
    if loi:
        bao_tele('🔴 Bài CueZen từ video %s TRƯỢT cổng, chưa đưa vào app:\n%s'
                 % (ngay, '\n'.join('· ' + x for x in loi[:8])))
        return 1
    if bai_file['ket'] == 'khong_co_bai':
        ghi_so_sau(so, bai_file, lo, ngay)
        qt.ghi_so(so, SO)
        print('KHONG_CO_BAI', '; '.join('%s=%s' % (d['id'], d['ket']) for d in bai_file['danh_gia']))
        return 0
    b = bai_file['bai']
    het = time.time() + TRAN_CHO_SACH
    while not file_sach():
        if time.time() > het:
            bao_tele('🔴 Bài CueZen %s CHƯA vào app: ba file nguồn có thay đổi chưa lưu của phiên '
                     'khác suốt 60 phút. Bài nằm ở %s, lượt sau tự chèn.' % (b['key'], duong_bai))
            return 4
        time.sleep(60)
    goc_jsx = open(JSX, encoding='utf-8').read()
    goc_sw = open(SW, encoding='utf-8').read()
    goc_html = open(HTML, encoding='utf-8').read()

    def tra_lai():
        for p, c in ((JSX, goc_jsx), (SW, goc_sw), (HTML, goc_html)):
            with open(p, 'w', encoding='utf-8') as f:
                f.write(c)

    try:
        with open(JSX, 'w', encoding='utf-8') as f:
            f.write(chen_vao(goc_jsx, b))
        with open(SW, 'w', encoding='utf-8') as f:
            f.write(tang_cache(goc_sw))
        for cmd in (['python3', DUNG, APP], ['python3', KIEM_APP]):
            rc, out = chay(cmd)
            if rc != 0:
                raise RuntimeError('%s trượt mã %d: %s' % (os.path.basename(cmd[1]), rc, out[-600:]))
    except Exception as e:
        tra_lai()
        chay(['python3', DUNG, APP])
        bao_tele('🔴 Bài CueZen %s: dựng/kiểm app trượt, đã trả lại bản cũ.\n%s' % (b['key'], e))
        return 3
    if khong_day:
        print('ĐÃ CHÈN + DỰNG + KIỂM (không đẩy)', b['key'])
        return 0
    rc, out = chay(['git', '-C', APP, 'commit', 'nguon/app.jsx', 'index.html', 'sw.js', '-m',
                    'CueZen: bài Kiến thức khác từ video YouTube, %s\n\n%s' % (b['title'], b['key'])])
    if rc != 0:
        bao_tele('🔴 Bài CueZen %s: commit lỗi:\n%s' % (b['key'], out[-400:]))
        return 5
    for lan in range(4):
        rc, out = chay(['git', '-C', APP, 'push', 'origin', 'main'], timeout=120)
        if rc == 0:
            break
        time.sleep(2 ** (lan + 1) * 5)
    if rc != 0:
        bao_tele('🔴 Bài CueZen %s đã commit nhưng ĐẨY lỗi 4 lần:\n%s' % (b['key'], out[-400:]))
        return 5
    ghi_so_sau(so, bai_file, lo, ngay)
    qt.ghi_so(so, SO)
    kip = cho_mang(b['key'])
    kenh = ''
    dung = [d['id'] for d in bai_file['danh_gia'] if d['ket'] == 'dung']
    for v in lo['ung_vien']:
        if v['id'] in dung:
            kenh = v.get('kenh') or ''
            break
    rc = gui_zalo(dung_tin(b, bai_file.get('tom_tat', ''), kenh, ngay, kip))
    print('XONG', b['key'], 'mạng kịp' if kip else 'mạng CHƯA kịp', 'zalo rc=%s' % rc)
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
