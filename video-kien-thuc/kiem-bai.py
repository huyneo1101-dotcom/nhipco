#!/usr/bin/env python3
"""Cổng kiểm bài CueZen viết từ video YouTube, trước khi chèn vào `nguon/app.jsx`.

    python3 kiem-bai.py <bai/ngày.json> <lo/ngày.json>
    Thoát 0 = đạt · 1 = còn lỗi (in từng lỗi một dòng) · 2 = không đọc được file.

Phiên Claude viết bài chạy cổng này rồi tự sửa cho tới khi đạt; `chen-bai.py` chạy lại đúng cổng
này trước khi chèn, nên bài trượt không bao giờ vào app dù phiên có báo xong.

Khuôn file bài (phiên ghi):
  {"ket": "viet" | "khong_co_bai",
   "danh_gia": [{"id": "<id video trong lô>", "ket": "dung" | "bo" | "de_sau", "ly_do": "…"}],
   "bai": {"key": "oth_v_…", "tag": "Kiến thức khác", "title": "…", "intro": "…",
           "body": [{"h": "…", "p": "…"}, …, {"h": "Nguồn", "p": "… https://www.youtube.com/watch?v=<id> …"}]},
   "tom_tat": "1-2 câu cho tin Zalo"}

Vì sao từng phép kiểm (mỗi lỗi đều KHÔNG phát ra tiếng nếu lọt vào app):
  · key trùng ⇒ hai bài cùng key, React vẽ lệch và trạng thái ghim/lưu trữ dính sang bài kia;
  · nháy kép thẳng trong tiêu đề ⇒ bộ tách cụm (Xem "…") cắt đôi, không link nào trỏ tới được;
  · trỏ chéo không khớp ĐÚNG NGUYÊN tiêu đề ⇒ hiện chữ thường, không bấm được;
  · thiếu đoạn Nguồn kèm đường dẫn video ⇒ người đọc không kiểm lại được, và lượt sau không biết
    video đó đã dùng (sổ dò id video trong app để khỏi viết trùng);
  · video dùng không nằm trong lô ⇒ phiên viết từ trí nhớ, không phải từ phụ đề (cấm bịa).
"""
import json
import re
import sys
import unicodedata

APP_JSX = '/Users/Huy/Claude/App/NhipCo/nguon/app.jsx'
TAG = 'Kiến thức khác'
MAU_KEY = re.compile(r'^oth_v_[a-z0-9_]{3,40}$')
DOAN_MIN, DOAN_MAX = 4, 12
TIEU_DE_MAX = 110
CHU_VIET = re.compile(r'[ăâđêôơưáàảãạấầẩẫậắằẳẵặéèẻẽẹếềểễệíìỉĩịóòỏõọốồổỗộớờởỡợúùủũụứừửữựýỳỷỹỵ]',
                      re.I)
EMOJI = re.compile('[\U0001F300-\U0001FAFF☀-➿\U0001F000-\U0001F2FF]')
MAU_XEM = re.compile(r'\(Xem "([^"]+)"(?: trong "([^"]+)")?\.\)')


def nfc(s):
    return unicodedata.normalize('NFC', s or '')


def bai_dang_co(duong=APP_JSX):
    chu = open(duong, encoding='utf-8').read()
    keys, titles = set(), set()
    for m in re.finditer(r"\{\s*key:\s*'([a-z0-9_]+)',\s*tag:\s*'([^']+)',\s*title:\s*'((?:[^'\\]|\\.)*)'",
                         chu):
        keys.add(m.group(1))
        titles.add(nfc(m.group(3).replace("\\'", "'")))
    return keys, titles


def kiem(bai_file, lo, keys, titles):
    """Trả danh sách lỗi (chuỗi). Rỗng = đạt."""
    loi = []
    ket = bai_file.get('ket')
    if ket not in ('viet', 'khong_co_bai'):
        return ['ket phải là "viet" hoặc "khong_co_bai", đang là %r' % (ket,)]
    id_lo = {v['id'] for v in lo.get('ung_vien', [])}
    dg = bai_file.get('danh_gia')
    if not isinstance(dg, list) or not dg:
        loi.append('thiếu danh_gia: mỗi video trong lô phải có một dòng dung/bo/de_sau')
        dg = []
    da_dg = set()
    for d in dg:
        if not isinstance(d, dict) or d.get('id') not in id_lo:
            loi.append('danh_gia có id không nằm trong lô: %r' % (d.get('id') if isinstance(d, dict) else d))
            continue
        if d.get('ket') not in ('dung', 'bo', 'de_sau'):
            loi.append('danh_gia %s: ket phải là dung/bo/de_sau' % d['id'])
        if not (d.get('ly_do') or '').strip():
            loi.append('danh_gia %s: thiếu ly_do' % d['id'])
        da_dg.add(d['id'])
    for vid in sorted(id_lo - da_dg):
        loi.append('video %s trong lô chưa có dòng danh_gia' % vid)
    dung = [d['id'] for d in dg if isinstance(d, dict) and d.get('ket') == 'dung']
    if ket == 'khong_co_bai':
        if dung:
            loi.append('ket khong_co_bai nhưng danh_gia có video "dung"')
        return loi
    if not dung:
        loi.append('ket viet nhưng không video nào "dung"')
    b = bai_file.get('bai')
    if not isinstance(b, dict):
        return loi + ['thiếu object bai']
    key = b.get('key') or ''
    if not MAU_KEY.match(key):
        loi.append('key %r phải khớp oth_v_<chữ thường không dấu, số, gạch dưới>' % key)
    if key in keys:
        loi.append('key %s đã có trong app' % key)
    if b.get('tag') != TAG:
        loi.append('tag phải là %r' % TAG)
    title = nfc(b.get('title'))
    if not title.strip():
        loi.append('thiếu title')
    if '"' in title:
        loi.append('title chứa nháy kép thẳng, dùng nháy cong “ ”')
    if len(title) > TIEU_DE_MAX:
        loi.append('title dài %d ký tự, trần %d' % (len(title), TIEU_DE_MAX))
    if ':' not in title:
        loi.append('title theo khuôn "Chủ đề: ý chốt" (thiếu dấu hai chấm)')
    if title in titles:
        loi.append('title trùng một bài đã có')
    intro = nfc(b.get('intro'))
    if len(intro) < 120:
        loi.append('intro quá ngắn (%d ký tự, tối thiểu 120)' % len(intro))
    body = b.get('body')
    if not isinstance(body, list) or not (DOAN_MIN <= len(body) <= DOAN_MAX):
        loi.append('body phải có %d-%d đoạn {h,p}' % (DOAN_MIN, DOAN_MAX))
        body = body if isinstance(body, list) else []
    chu_het = [title, intro]
    for i, d in enumerate(body, 1):
        if not isinstance(d, dict) or not (d.get('h') or '').strip() or not (d.get('p') or '').strip():
            loi.append('đoạn %d thiếu h hoặc p' % i)
            continue
        if set(d) - {'h', 'p'}:
            loi.append('đoạn %d có khoá lạ %s' % (i, sorted(set(d) - {'h', 'p'})))
        chu_het += [nfc(d['h']), nfc(d['p'])]
    if body and isinstance(body[-1], dict):
        nguon = nfc(body[-1].get('p'))
        if nfc(body[-1].get('h')) != 'Nguồn':
            loi.append('đoạn cuối phải là {h:"Nguồn"}')
        for vid in dung:
            if vid not in nguon:
                loi.append('đoạn Nguồn thiếu đường dẫn video %s' % vid)
    toan = '\n'.join(chu_het)
    if '—' in toan or '–' in toan:
        loi.append('có gạch dài — hoặc –, dùng dấu phẩy hoặc hai chấm')
    if re.search(r'<[a-zA-Z/]', toan):
        loi.append('có thẻ HTML')
    if EMOJI.search(toan):
        loi.append('có emoji')
    if '**' in toan or re.search(r'(^|\n)#', toan):
        loi.append('có cú pháp markdown (** hoặc #)')
    if len(CHU_VIET.findall(toan)) < len(toan) * 0.04:
        loi.append('văn bản không giống tiếng Việt có dấu')
    hop_le = titles | {title}
    for m in MAU_XEM.finditer(toan):
        dich = m.group(2) or m.group(1)
        if nfc(dich) not in hop_le:
            loi.append('trỏ chéo (Xem "%s") không khớp ĐÚNG NGUYÊN tiêu đề bài nào' % dich)
    return loi


def main(argv):
    if len(argv) != 2:
        print(__doc__.split('\n\n')[1])
        return 2
    try:
        bai_file = json.load(open(argv[0], encoding='utf-8'))
        lo = json.load(open(argv[1], encoding='utf-8'))
        keys, titles = bai_dang_co()
    except (OSError, ValueError) as e:
        print('KHONG_DOC_DUOC %r' % (e,))
        return 2
    loi = kiem(bai_file, lo, keys, titles)
    for l in loi:
        print('LOI', l)
    print('DAT' if not loi else 'TRUOT %d lỗi' % len(loi))
    return 0 if not loi else 1


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
