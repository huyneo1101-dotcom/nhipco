#!/usr/bin/env python3
"""Quét kênh YouTube bi-a, chọn video DẠY KIẾN THỨC (không phải clip trận đấu), lấy phụ đề,
dựng lô cho phiên Claude viết 01 bài mục «Kiến thức khác» của CueZen (Huy giao 30/11/2026).

    PY=/Users/Huy/Claude/TomTatYouTube/.venv/bin/python
    $PY quet.py                 # quét RSS, cập nhật kho ứng viên, xin phụ đề, ghi lô hôm nay
    $PY quet.py --ngay 2026-12-01
    $PY quet.py --khong-mang    # chỉ dựng lô từ kho ứng viên đã có (dùng khi thử)

Phải chạy bằng `.venv/bin/python` của TomTatYouTube: `youtube-transcript-api` chỉ cài ở đó.

Nguồn kênh: 106 kênh nhóm `bia` trong `TomTatYouTube/kenh.json` (danh sách lokidj360 đăng ký,
Huy tự đăng nhập 31/10/2026), cộng/trừ theo `kenh.json` cùng thư mục: `day` là kênh dạy hoặc
podcast (cộng điểm), `bo` là kênh chỉ phát trận, highlight, hoặc không phải bi-a (bỏ hẳn).

Lọc 03 tầng, đều bằng máy, 0 token:
  (i)   siêu dữ liệu: bỏ Shorts, đang phát trực tiếp, sắp công chiếu, dưới 4 phút, trên 150 phút,
        ngôn ngữ âm thanh khai rõ mà không phải tiếng Anh/Việt;
  (ii)  tiêu đề: có dấu hiệu trận đấu (vs, highlights, final, race to, chung kết…) mà KHÔNG có
        từ dạy học thì bỏ; còn lại chấm điểm theo từ dạy học + kênh dạy + độ mới;
  (iii) phụ đề: chỉ nhận phụ đề tiếng Anh hoặc tiếng Việt (gốc, không phải bản dịch máy),
        dưới 2.500 ký tự là video quá mỏng, bỏ.
Phán xét cuối cùng (video có thật sự dạy được gì không, có trùng bài đã có không) là việc
của phiên Claude đọc lô.

Thoát: 0 = có lô (dòng cuối stdout là đường dẫn lô) · 3 = không còn ứng viên nào có phụ đề
· 4 = YouTube đang chặn lấy phụ đề · 2 = lỗi khác (mất khoá API, mất danh sách kênh).
"""
import importlib.util
import json
import os
import re
import sys
import time
from datetime import datetime, timedelta, timezone

THU_MUC = os.path.dirname(os.path.abspath(__file__))
APP = os.path.dirname(THU_MUC)
TTYT = '/Users/Huy/Claude/TomTatYouTube'
SO = os.environ.get('VKT_SO') or os.path.join(THU_MUC, 'so-video.json')
KENH_RIENG = os.path.join(THU_MUC, 'kenh.json')
THU_LO = os.environ.get('VKT_LO') or os.path.join(THU_MUC, 'lo')
THU_LT = os.environ.get('VKT_LT') or os.path.join(THU_MUC, 'loi-thoai')
THU_BAI = os.environ.get('VKT_BAI') or os.path.join(THU_MUC, 'bai')
APP_JSX = os.environ.get('VKT_APP_JSX') or os.path.join(APP, 'nguon', 'app.jsx')
# Kho phụ đề đã tải sẵn từ trước (đều là bản gốc `en-orig`, đổi sang chữ bằng
# `_tam/bullseye-congcu/vtt2txt.py`): 99 video Bullseye Billiards tải 03-04/11/2026, mới dùng 11.
# Dùng được cả khi YouTube chặn lấy phụ đề, nên lượt bị chặn vẫn ra bài. Khuôn file: các dòng
# `TIEU_DE:` `URL:` `DO_DAI_GIAY:` ở đầu, lời thoại sau dòng `PHU_DE:`.
KHO_SAN = [(os.path.join(APP, '_tam', 'bullseye', 'txt'), 'Bullseye Billiards')]

GIAY_MIN = 4 * 60
GIAY_MAX = 150 * 60
CHU_MIN = 2500          # phụ đề ngắn hơn: video mỏng, không đủ dựng một bài
SO_UNG_VIEN_LO = 3      # số video có phụ đề đưa vào lô mỗi ngày
TRAN_XIN = 6            # trần số lần xin phụ đề mỗi lượt (YouTube chặn khi xin dồn)
NGHI_XIN = 2.0
DIEM_MIN = 2
NGAY_MOI = 7            # video đăng trong 07 ngày được cộng điểm "mới"

# Dấu hiệu clip trận đấu / phát lại giải. So trên tiêu đề đã hạ chữ thường.
MAU_TRAN = re.compile(
    r'\bvs\.?\b|\bv\.\s|highlight|\bfinals?\b|semi.?final|quarter.?final|\bround of \d|'
    r'\bround \d|race to \d|\blive\b|livestream|\bstream|\bday \d|\btable \d|\btv table|'
    r'full match|\bmatch\b|championship|\bopen 20\d\d|\bclassic 20\d\d|\bcup 20\d\d|'
    r'\bleague\b|money game|gambl|\bset \d|\bleg \d|'
    r'chung kết|bán kết|tứ kết|\bvòng \d|\btrận\b|giải đấu|\bgiải\b|\bkèo\b|\bđối đầu\b|'
    r'\bpart \d+\b.*\bvs\b')
# Bỏ HẲN dù tiêu đề có từ dạy học: buổi tập quay nguyên ca của Bullseye, Huy chốt 03/11/2026 bỏ
# 34 buổi này khi làm đợt podcast (tiêu đề kiểu "Training Session - 8-Ball Safety Shot D.1").
MAU_BO_HAN = re.compile(r'training session')
# Từ dạy học. Đếm số cụm khác nhau xuất hiện, trần 03.
MAU_DAY = [
    r'how to', r'\btips?\b', r'lesson', r'\bdrills?\b', r'\blearn', r'secret', r'mistake',
    r'technique', r'\baim(ing)?\b', r'\bstroke', r'position(al)? play', r'\bposition\b',
    r'\bsafet(y|ies)\b', r'\bbreak(ing)?\b', r'\benglish\b', r'side ?spin', r'\bspin\b',
    r'\bdraw\b', r'\bfollow\b', r'\bstun\b', r'\bkick', r'\bbank', r'\bmental', r'practi[cs]e',
    r'beginner', r'explain', r'tutorial', r'\bwhy\b', r'improve', r'\bcoach', r'podcast',
    r'interview', r'fundamental', r'cue ?ball control', r'\bpattern', r'pre.?shot', r'routine',
    r'\bstance\b', r'\bbridge\b', r'\bgrip\b', r'\bjump', r'mass[eé]', r'deflection', r'squirt',
    r'\bthrow\b', r'speed control', r'run ?out', r'exercise', r'training', r'advice', r'\bguide',
    r'\brules?\b', r'strateg', r'tactic', r'pressure', r'confiden', r'\bfocus', r'\bmindset',
    r'\bmyth', r'\bscience\b', r'\bphysics\b', r'\bwhat is\b', r'\bhow\b',
    r'hướng dẫn', r'\bcách\b', r'\bmẹo\b', r'kỹ thuật', r'kĩ thuật', r'bài tập', r'chiến thuật',
    r'tâm lý', r'luyện', r'\bhọc\b',
]
MAU_DAY_RE = [re.compile(m) for m in MAU_DAY]
NGON_NGU_NHAN = ('en', 'vi')


def gio_vn():
    return datetime.now(timezone(timedelta(hours=7)))


def nap_tom_tat():
    """Dùng lại hàm RSS, siêu dữ liệu, phụ đề của TomTatYouTube/quet.py (một bản gốc, mục 18)."""
    spec = importlib.util.spec_from_file_location('ttyt_quet', os.path.join(TTYT, 'quet.py'))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


# ── sổ ────────────────────────────────────────────────────────────────────────

def doc_so(duong=None):
    duong = duong or SO
    if not os.path.exists(duong):
        return {'ung_vien': {}, 'da_xu_ly': {}}
    with open(duong, encoding='utf-8') as f:
        d = json.load(f)  # hỏng thì NỔ: nuốt là video cũ quay lại mà không ai biết
    d.setdefault('ung_vien', {})
    d.setdefault('da_xu_ly', {})
    return d


def ghi_so(so, duong=None):
    duong = duong or SO
    tam = duong + '.tam'
    with open(tam, 'w', encoding='utf-8') as f:
        json.dump(so, f, ensure_ascii=False, indent=1)
    os.replace(tam, duong)


def doc_kenh(ttyt_kenh=None, kenh_rieng=None):
    with open(ttyt_kenh or os.path.join(TTYT, 'kenh.json'), encoding='utf-8') as f:
        d = json.load(f)
    tat_ca = [k for k in d['kenh'] if k.get('nhom') == 'bia']
    with open(kenh_rieng or KENH_RIENG, encoding='utf-8') as f:
        r = json.load(f)
    bo = set(r.get('bo', {}))
    day = set(r.get('day', {}))
    ra = []
    for k in tat_ca:
        if k['id'] in bo:
            continue
        ra.append(dict(k, day=k['id'] in day))
    for kid, ten in r.get('them', {}).items():
        if not any(k['id'] == kid for k in ra):
            ra.append({'id': kid, 'ten': ten, 'nhom': 'bia', 'day': True})
    if not ra:
        raise ValueError('không có kênh bi-a nào để quét')
    return ra


# ── chấm điểm ─────────────────────────────────────────────────────────────────

def so_tu_day(tieu_de):
    t = (tieu_de or '').lower()
    return sum(1 for m in MAU_DAY_RE if m.search(t))


def la_tran(tieu_de):
    return bool(MAU_TRAN.search((tieu_de or '').lower()))


def cham(v, bay_gio=None):
    """Điểm của một ứng viên, hoặc None nếu loại theo tiêu đề. Không xét thời lượng."""
    tu = so_tu_day(v.get('tieu_de'))
    if MAU_BO_HAN.search((v.get('tieu_de') or '').lower()):
        return None
    if la_tran(v.get('tieu_de')) and tu == 0:
        return None
    diem = 2 * min(tu, 3) + (3 if v.get('kenh_day') else 0)
    if la_tran(v.get('tieu_de')):
        diem -= 2
    bay_gio = bay_gio or datetime.now(timezone.utc)
    try:
        t = datetime.fromisoformat((v.get('dang_luc') or '').replace('Z', '+00:00'))
        if bay_gio - t <= timedelta(days=NGAY_MOI):
            diem += 2
    except ValueError:
        pass
    g = v.get('giay') or 0
    if g > 90 * 60:
        diem -= 1
    if g < 6 * 60:
        diem -= 1
    return diem


def ly_do_loai_meta(meta, hoi_shorts, vid):
    if meta is None:
        return 'khong_meta'
    if meta.get('truc_tiep') in ('live', 'upcoming'):
        return 'truc_tiep'
    g = meta.get('giay')
    if g is None:
        return 'khong_meta'
    if g < GIAY_MIN:
        return 'ngan'      # gồm cả Shorts
    if g > GIAY_MAX:
        return 'dai'
    nn = (meta.get('ngon_ngu') or '').split('-')[0].lower()
    if nn and nn not in NGON_NGU_NHAN:
        return 'ngon_ngu'
    return None


# ── quét ──────────────────────────────────────────────────────────────────────

def quet_rss(tt, kenh, so, khoa, bay_gio=None):
    """Đọc RSS mọi kênh, thêm video MỚI (chưa có trong sổ) vào kho ứng viên. Trả số đếm."""
    dem = {'kenh': len(kenh), 'kenh_truot': 0, 'video_moi': 0, 'loai_tieu_de': 0,
           'loai_meta': 0, 'vao_kho': 0}
    moi = []
    con = list(kenh)
    for vong in range(2):
        if vong and con:
            time.sleep(20)
        truot = []
        for k in con:
            try:
                ds = tt.doc_rss(tt.tai(tt.RSS % k['id']))
            except Exception:
                truot.append(k)
                continue
            for v in ds:
                if not v['id'] or v['id'] in so['ung_vien'] or v['id'] in so['da_xu_ly']:
                    continue
                if '/shorts/' in (v.get('url') or ''):
                    so['da_xu_ly'][v['id']] = {'ket': 'shorts'}
                    continue
                v['kenh'] = k.get('ten')
                v['kenh_day'] = k.get('day', False)
                moi.append(v)
        con = truot
    dem['kenh_truot'] = len(con)
    dem['video_moi'] = len(moi)
    giu = []
    for v in moi:
        if cham(v, bay_gio) is None:
            so['da_xu_ly'][v['id']] = {'ket': 'tran_dau', 'tieu_de': v['tieu_de'][:120]}
            dem['loai_tieu_de'] += 1
        else:
            giu.append(v)
    meta = tt.lay_meta_api([v['id'] for v in giu], khoa) if giu else {}
    for v in giu:
        m = meta.get(v['id'])
        ly_do = ly_do_loai_meta(m, tt.la_shorts_that, v['id'])
        if ly_do:
            so['da_xu_ly'][v['id']] = {'ket': ly_do}
            dem['loai_meta'] += 1
            continue
        v['giay'] = m['giay']
        v['diem'] = cham(v, bay_gio)
        if v['diem'] < DIEM_MIN:
            so['da_xu_ly'][v['id']] = {'ket': 'diem_thap', 'diem': v['diem']}
            dem['loai_tieu_de'] += 1
            continue
        so['ung_vien'][v['id']] = {
            'id': v['id'], 'url': v['url'], 'tieu_de': v['tieu_de'], 'kenh': v['kenh'],
            'kenh_day': v['kenh_day'], 'dang_luc': v['dang_luc'], 'giay': v['giay'],
            'mo_ta': (v.get('mo_ta') or '')[:600], 'diem': v['diem']}
        dem['vao_kho'] += 1
    return dem


def id_da_dung(duong=None):
    """Id video đã làm nguồn cho một bài trong app (dò đường dẫn YouTube trong nguồn)."""
    chu = open(duong or APP_JSX, encoding='utf-8').read()
    return set(re.findall(r'(?:watch\?v=|youtu\.be/)([A-Za-z0-9_-]{11})', chu))


def nap_kho_san(so, da_dung, kho=None):
    """Thêm video trong kho phụ đề sẵn vào kho ứng viên (một lần mỗi video). Trả số thêm."""
    them = 0
    for thu, kenh in (kho if kho is not None else KHO_SAN):
        if not os.path.isdir(thu):
            continue
        for ten in sorted(os.listdir(thu)):
            if not ten.endswith('.txt'):
                continue
            vid = ten[:-4]
            if vid in so['ung_vien'] or vid in so['da_xu_ly']:
                continue
            if vid in da_dung:
                so['da_xu_ly'][vid] = {'ket': 'da_co_trong_app'}
                continue
            dau = {}
            with open(os.path.join(thu, ten), encoding='utf-8') as f:
                for dong in f:
                    if dong.startswith('PHU_DE:'):
                        break
                    if ':' in dong and dong.split(':', 1)[0] in ('TIEU_DE', 'URL', 'DO_DAI_GIAY'):
                        k, v = dong.split(':', 1)
                        dau[k] = v.strip()
            v = {'id': vid, 'url': dau.get('URL') or 'https://www.youtube.com/watch?v=' + vid,
                 'tieu_de': dau.get('TIEU_DE', ''), 'kenh': kenh, 'kenh_day': True,
                 'dang_luc': '', 'mo_ta': '', 'co_san': os.path.join(thu, ten)}
            try:
                v['giay'] = int(dau.get('DO_DAI_GIAY') or 0)
            except ValueError:
                v['giay'] = 0
            d = cham(v)
            if d is None or d < DIEM_MIN:
                so['da_xu_ly'][vid] = {'ket': 'tran_dau' if d is None else 'diem_thap'}
                continue
            v['diem'] = d
            so['ung_vien'][vid] = v
            them += 1
    return them


def xep_ung_vien(so, bay_gio=None):
    """Thứ tự xin phụ đề: điểm chấm lại theo ngày hôm nay (độ mới đổi theo thời gian), rồi mới."""
    ds = []
    for v in list(so['ung_vien'].values()):
        d = cham(v, bay_gio)
        if d is None:   # mẫu loại vừa siết thì ứng viên cũ cũng phải rời kho
            so['ung_vien'].pop(v['id'], None)
            so['da_xu_ly'][v['id']] = {'ket': 'tran_dau', 'tieu_de': v['tieu_de'][:120]}
            continue
        v['diem'] = d
        ds.append(v)
    return sorted(ds, key=lambda v: (v['diem'], v.get('dang_luc') or ''), reverse=True)


def xuong_dong(chu, rong=600):
    """Lời thoại tự sinh là một dòng liền; ngắt ~600 ký tự để phiên đọc từng khúc."""
    ra, dong = [], ''
    for tu in chu.split(' '):
        if len(dong) + len(tu) + 1 > rong and dong:
            ra.append(dong)
            dong = tu
        else:
            dong = (dong + ' ' + tu) if dong else tu
    if dong:
        ra.append(dong)
    return '\n'.join(ra)


def lay_phu_de(tt, ds, so, ngay, lay=None, nghi=NGHI_XIN):
    """Xin phụ đề theo thứ tự cho tới khi đủ SO_UNG_VIEN_LO video hoặc chạm TRAN_XIN.
    Trả (danh sách có phụ đề, số lần bị chặn)."""
    lay = lay or tt.lay_loi_thoai
    co, chan, xin = [], 0, 0
    for v in ds:
        if len(co) >= SO_UNG_VIEN_LO:
            break
        if v.get('co_san') and os.path.exists(v['co_san']):
            n = os.path.getsize(v['co_san'])
            co.append(dict(v, loi_thoai=v['co_san'], ky_tu=n, ngon_ngu='en', tu_sinh=True,
                           xem_truoc=open(v['co_san'], encoding='utf-8').read()[:1500]))
            continue
        # Bị chặn 02 lần hoặc chạm trần thì thôi xin mạng, chỉ còn nhặt video có phụ đề sẵn.
        if chan >= 2 or xin >= TRAN_XIN:
            continue
        if xin and nghi:
            time.sleep(nghi)
        xin += 1
        tt_, du = lay(v['id'])
        if tt_ == 'bi_chan':
            chan += 1
            continue
        if tt_ != 'co':
            so['ung_vien'].pop(v['id'], None)
            so['da_xu_ly'][v['id']] = {'ket': 'khong_phu_de', 'ngay': ngay}
            continue
        ma = (du['ngon_ngu'] or '').split('-')[0].lower()
        if ma not in NGON_NGU_NHAN:
            so['ung_vien'].pop(v['id'], None)
            so['da_xu_ly'][v['id']] = {'ket': 'ngon_ngu_phu_de', 'ngay': ngay,
                                       'ngon_ngu': du['ngon_ngu']}
            continue
        if len(du['chu']) < CHU_MIN:
            so['ung_vien'].pop(v['id'], None)
            so['da_xu_ly'][v['id']] = {'ket': 'mong', 'ngay': ngay, 'ky_tu': len(du['chu'])}
            continue
        os.makedirs(THU_LT, exist_ok=True)
        duong = os.path.join(THU_LT, v['id'] + '.txt')
        with open(duong, 'w', encoding='utf-8') as f:
            f.write(xuong_dong(du['chu']) + '\n')
        co.append(dict(v, loi_thoai=duong, ky_tu=len(du['chu']), ngon_ngu=du['ngon_ngu'],
                       tu_sinh=du['tu_sinh'], xem_truoc=du['chu'][:1500]))
    return co, chan


def tieu_de_dang_co(duong=None):
    """key | tag | tiêu đề của mọi bài trong KNOWLEDGE, để phiên khỏi viết trùng và trỏ chéo."""
    chu = open(duong or APP_JSX, encoding='utf-8').read()
    ra = []
    for m in re.finditer(r"\{\s*key:\s*'([a-z0-9_]+)',\s*tag:\s*'([^']+)',\s*title:\s*'((?:[^'\\]|\\.)*)'", chu):
        ra.append('%s | %s | %s' % (m.group(1), m.group(2), m.group(3).replace("\\'", "'")))
    return ra


def main(argv):
    ngay = gio_vn().strftime('%Y-%m-%d')
    if '--ngay' in argv:
        ngay = argv[argv.index('--ngay') + 1]
    khong_mang = '--khong-mang' in argv
    tt = nap_tom_tat()
    so = doc_so()
    dem = {}
    if not khong_mang:
        try:
            khoa = open(os.path.join(TTYT, '.youtube-api-key'), encoding='utf-8').read().strip()
            kenh = doc_kenh()
            dem = quet_rss(tt, kenh, so, khoa)
        except Exception as e:
            print('KHONG_QUET_DUOC %r' % (e,))
            ghi_so(so)
            return 2
        ghi_so(so)
        print('quét: %s' % json.dumps(dem, ensure_ascii=False))
    nap_kho_san(so, id_da_dung())
    ds = xep_ung_vien(so)
    co, chan = lay_phu_de(tt, ds, so, ngay)
    ghi_so(so)
    if not co:
        if chan:
            print('BI_CHAN %d lần' % chan)
            return 4
        print('KHONG_CON_UNG_VIEN kho=%d' % len(so['ung_vien']))
        return 3
    os.makedirs(THU_LO, exist_ok=True)
    os.makedirs(THU_BAI, exist_ok=True)
    ds_bai = tieu_de_dang_co()
    duong_td = os.path.join(THU_LO, 'tieu-de-bai-dang-co.txt')
    with open(duong_td, 'w', encoding='utf-8') as f:
        f.write('\n'.join(ds_bai) + '\n')
    lo = {'ngay': ngay, 'quet': dem, 'bi_chan': chan, 'kho_con': len(so['ung_vien']),
          'tieu_de_bai_dang_co': duong_td, 'ra': os.path.join(THU_BAI, ngay + '.json'),
          'ung_vien': co}
    duong = os.path.join(THU_LO, ngay + '.json')
    with open(duong, 'w', encoding='utf-8') as f:
        json.dump(lo, f, ensure_ascii=False, indent=1)
    with open(os.path.join(THU_LO, 'moi-nhat.txt'), 'w', encoding='utf-8') as f:
        f.write(duong + '\n')
    print(duong)
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
