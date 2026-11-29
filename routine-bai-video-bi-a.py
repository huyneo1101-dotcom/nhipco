#!/usr/bin/env python3
"""LaunchAgent hằng ngày `com.huy.routine-bai-video-bi-a` — mỗi ngày 01 bài Kiến thức khác cho
CueZen, rút từ video YouTube bi-a dạy kiến thức (Huy giao 30/11/2026). Ba chặng:

  1. MÁY quét (0 token): `video-kien-thuc/quet.py` đọc RSS 77 kênh bi-a, loại clip trận đấu,
     lấy phụ đề 03 video điểm cao nhất, ghi lô. YouTube chặn thì nhặt từ kho phụ đề đã tải sẵn.
  2. PHIÊN Claude Opus (`bai-video-bi-a`, khoá công cụ QD-372 vì đọc lời thoại lạ): chọn 01
     video, viết 01 bài, ghi `video-kien-thuc/bai/<ngày>.json`, tự chạy `kiem-bai.py`.
  3. MÁY chèn (0 token): `video-kien-thuc/chen-bai.py` kiểm lại, chèn, dựng, đẩy, chờ bản mạng,
     gửi Zalo «Bot JustUs» hộ `justus_huy`.

Vì sao tách chặng: phiên đọc lời thoại người lạ viết nên chỉ được ĐỌC và GHI một file; mọi việc
có tác động (sửa app, đẩy GitHub, gửi tin) là mã cố định, không theo lời ai trong video.

Chạy tay: `python3 routine-bai-video-bi-a.py [--chi-quet] [--khong-day]`.
"""
import importlib.util
import json
import os
import subprocess
import sys
from datetime import datetime, timedelta, timezone

APP = '/Users/Huy/Claude/App/NhipCo'
VKT = os.path.join(APP, 'video-kien-thuc')
PY_VENV = '/Users/Huy/Claude/TomTatYouTube/.venv/bin/python'
HEADLESS = os.environ.get('ROUTINE_HEADLESS_PY') or '/Users/Huy/Claude/HeThong/routine-claude-headless.py'
TASK = 'bai-video-bi-a'
MODEL = 'opus'


def gio_vn():
    return datetime.now(timezone(timedelta(hours=7)))


def bao(chu):
    sys.path.insert(0, '/Users/Huy/Claude/HeThong')
    try:
        from routine_lib import bao as _bao
        _bao(chu)
    except Exception as e:
        print('không báo được: %r' % (e,), file=sys.stderr)


def doc_so():
    p = os.path.join(VKT, 'so-video.json')
    if not os.path.exists(p):
        return {}
    return json.load(open(p, encoding='utf-8'))


def chen(ngay, them):
    bai = os.path.join(VKT, 'bai', ngay + '.json')
    lo = os.path.join(VKT, 'lo', ngay + '.json')
    r = subprocess.run(['/usr/local/bin/python3', os.path.join(VKT, 'chen-bai.py'), bai, lo] + them,
                       capture_output=True, text=True, timeout=3 * 3600)
    print(r.stdout[-2000:], r.stderr[-2000:])
    return r.returncode


def bai_treo(so):
    """Ngày có file bài + lô mà máy chưa chèn (lượt trước trượt ở chặng 3). Cũ nhất trước."""
    xong = set(so.get('bai_da_xu_ly', {}))
    thu = os.path.join(VKT, 'bai')
    if not os.path.isdir(thu):
        return []
    ra = []
    for ten in sorted(os.listdir(thu)):
        ngay = ten[:-5]
        if ten.endswith('.json') and ngay not in xong and \
                os.path.exists(os.path.join(VKT, 'lo', ngay + '.json')):
            ra.append(ngay)
    return ra


def main(argv):
    ngay = gio_vn().strftime('%Y-%m-%d')
    them = ['--khong-day'] if '--khong-day' in argv else []
    so = doc_so()
    for cu in bai_treo(so):
        if cu != ngay:
            print('chèn bài treo ngày', cu, '→ mã', chen(cu, them))
    so = doc_so()
    if ngay in so.get('bai_da_xu_ly', {}):
        print('hôm nay đã có bài (%s), bỏ lượt' % so['bai_da_xu_ly'][ngay])
        return 0
    bai = os.path.join(VKT, 'bai', ngay + '.json')
    if not os.path.exists(bai):
        r = subprocess.run([PY_VENV, os.path.join(VKT, 'quet.py'), '--ngay', ngay],
                           capture_output=True, text=True, timeout=1800)
        print(r.stdout[-3000:], r.stderr[-2000:])
        if r.returncode == 4:
            bao('🟡 Bài CueZen từ video %s: YouTube chặn lấy phụ đề, kho phụ đề sẵn cũng hết. '
                'Không mở phiên viết, mai thử lại.' % ngay)
            return 0
        if r.returncode == 3:
            bao('🟡 Bài CueZen từ video %s: hết video dạy kiến thức có phụ đề trong kho ứng viên. '
                'Cần thêm kênh vào video-kien-thuc/kenh.json.' % ngay)
            return 0
        if r.returncode != 0:
            bao('🔴 Bài CueZen từ video %s: máy quét trượt mã %d:\n%s'
                % (ngay, r.returncode, (r.stdout + r.stderr)[-500:]))
            return 2
        if '--chi-quet' in argv:
            return 0
        spec = importlib.util.spec_from_file_location('routine_claude_headless', HEADLESS)
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        rc = mod.chay_task(TASK, model=MODEL)
        if rc != 0:
            return rc  # chay_task đã tự báo Telegram
        if not os.path.exists(bai):
            bao('🔴 Bài CueZen từ video %s: phiên viết chạy xong mà KHÔNG ghi file bài %s.'
                % (ngay, bai))
            return 2
    return chen(ngay, them)


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
