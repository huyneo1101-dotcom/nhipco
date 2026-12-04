#!/usr/bin/env python3
"""Cổng kiểm bài CueZen viết từ video YouTube, trước khi chèn vào `nguon/app.jsx`.

    python3 kiem-bai.py <bai/ngày.json> <lo/ngày.json>
    python3 kiem-bai.py --mui <bài.json | bài.md>     chỉ soát mùi A.I một bài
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

# ── KHỬ MÙI A.I (Huy chốt 30/11/2026: "Khi viết bài cho app Cuezen phải khử mùi A.I") ──────────
# Mẫu lấy thẳng từ `QuanSu/khu-mui-ai.py`, bản gốc duy nhất của bảng từ Huy đã chê; ở đây chỉ CHỌN
# nhóm áp được cho văn dạy kỹ thuật xưng "bạn". Không dùng điểm và ngưỡng 10 của file ấy: ngưỡng đo
# theo bài quân sự, bài CueZen chấm 117-121 mà phần lớn điểm là chặn oan. Ở đây mỗi chỗ dính là
# một dòng LOI, phiên viết lại đúng câu đó.
# Đo 30/11/2026 trên 03 bài thật (oth_decide, oth_practice, oth_v_choke_easy):
#   GIỮ, chỗ dính là mùi thật: "không phải A mà B" 3-8 chỗ/bài · "Điều này cho thấy" 1-2 · phủ định
#   kép 1 · "theo nhận xét của người tổng hợp" 2 (người viết tự xưng giữa bài).
#   BỎ CẢ NHÓM, chặn oan giọng dạy: khẩu ngữ (31-56 chỗ/bài: "bi cái" là thuật ngữ, "rồi · thì ·
#   chạy bi · kiểu" là văn nói đúng thể) · khâu nối hồi chỉ ("cú ấy · trận ấy") · khuôn tự chế
#   (5/8 chỗ oan: "đứng ở chỗ muốn đặt bi cái", "câu hỏi đúng là") · vân tay hình thức (trỏ chéo
#   bắt buộc dùng nháy kép thẳng; gạch dài đã có phép riêng ở trên) · tự khai thiếu nguồn ("phụ đề
#   không nói rõ" là việc luật cấm bịa đòi) · chép ví dụ luật, các phép cấp đoạn (đo theo bài quân sự).
#   BỎ TỪNG MẪU trong nhóm giữ: liệt kê ở LOAI_TRU, mỗi mẫu một lý do.
KHU_MUI = '/Users/Huy/Claude/App/QuanSu/khu-mui-ai.py'
HAM_MUI = [
    ('không phải A mà B', 'do_khong_phai_ma_la'),
    ('phủ định kép', 'do_phu_dinh_kep'),
]
BANG_MUI = [
    ('giọng giảng giải', 'GIANG_GIAI'),
    ('quy chuẩn IV', 'QUY_CHUAN_IV'),
    ('dịch sát', 'DICH_SAT_DANH_HOA'),
    ('ẩn dụ tự bịa', 'AN_DU_TU_BIA'),
    ('cụm thừa', 'THUA'),
    ('chủ ngữ tự chế', 'CHU_NGU_TU_CHE'),
    ('danh hoá chủ ngữ', 'DANH_HOA_CHU_NGU'),
    ('hệ quả tất yếu', 'HE_QUA_TAT_YEU'),
    ('làm yếu ý', 'LAM_YEU_Y'),
    ('động từ vận động', 'DONG_TU_VAN_DONG'),
    ('nói vòng', 'NOI_VONG_VE_THUA'),
    ('ngoặc Pháp', 'DAU_NGOAC_PHAP'),
]
# Khoá = chuỗi con của regex gốc. Regex gốc bị sửa thì khoá hết khớp và mẫu được ÁP (cổng chặt hơn,
# không lỏng đi); ca C22 của bộ test báo khoá lệch để dọn.
LOAI_TRU = {
    'GIANG_GIAI': {r'hãy (hình dung|tưởng tượng|thử)': 'bài dạy xưng "bạn", "hãy thử" là lời hướng dẫn đúng thể'},
    'QUY_CHUAN_IV': {
        r'(?:[Ôô]ng|[Bb]à)\s+(?!Rịa': 'gọi "ông/bà + tên" là cách dẫn lời người dạy trong bài',
        r'\bphù hợp với\b': '"cơ phù hợp với tay" là cách nói thường của bài dạy',
        r'\bgắn với\b': 'giong-van.md xếp "gắn với" vào nhóm đọc bằng mắt, máy bắt thì chặn nhầm',
        r'\btheo hướng\b': 'hướng đi của bi là nghĩa đen',
        r'đáng kể|mạnh mẽ|sâu sắc': '"lệch đáng kể", "đánh tương đối nhẹ" là mô tả cú đánh',
        r'\bkhông chỉ\b[^.;:]{1,120}\bmà còn\b': 'giong-van.md: chỉ sai khi một vế không mang tin, máy không phân được',
        r'\bvừa (?!qua': '"vừa đưa cơ vừa thở ra" là mô tả động tác',
    },
    'DICH_SAT_DANH_HOA': {
        r'\bphần\b(?!': '"phần ngọn cơ", "phần bình luận" là danh từ thường',
        r'(lên|xuống|ra|vào|sang) (tới|đến)': '"vào tới chung kết, hạng ba" là cách nói kết quả giải',
    },
    'AN_DU_TU_BIA': {
        r'\brời\b(?!': '"đầu bạn rời khỏi cú đánh" là nghĩa thường',
        r'\bvòng cung\b': '"cú vung vòng cung" là thuật ngữ đường đưa cơ (stroke arc)',
    },
    'NOI_VONG_VE_THUA': {r'(ngày|giờ|phút|đồng|người|lần|ai) nào\b': '"không trượt lần nào" là cách ghi kết quả bài tập'},
}
# Bỏ cả HỌ mẫu theo lý do ghi ở bảng gốc (phải khớp ≥01 mẫu, ca C22 canh).
# Họ "âm tiết lẻ là nửa từ ghép" (22 mẫu): văn nói dùng động từ một âm tiết là đúng thể. Đo 30/11
# trên 08 bài: 04/04 chỗ dính đều oan ("các trò 9 bi", "làm bạn khổ", "bị hổ đuổi").
LOAI_TRU_HO = {'AN_DU_TU_BIA': 'là nửa của từ ghép'}
# Mẫu riêng của bài CueZen, không có trong bảng quân sự.
MUI_RIENG = [
    (r'\bngười tổng hợp\b', 'người viết tự xưng giữa bài; ý nối của người viết thì nói thẳng ý, '
                            'còn lời ai thì ghi tên người đó'),
    # Mẫu của máy đo khử mùi bài Hơi thở (30/11/2026, _tam/khumui/soi-ban-sua.py), 44 chỗ mùi mà cổng cũ cho qua.
    (r'(?:^|[.!?:]\s+|\n)đây (?:chính )?là\b', 'câu mở "Đây là/Đây chính là": mở thẳng bằng dữ kiện'),
    (r'chứ không\b', 'khuôn đối lập "chứ không": nói thẳng điều đúng'),
    (r'thay vì\b', '"thay vì" làm màu: viết "không… mà…" thẳng hoặc bỏ vế sau'),
    (r'\bvd\b\.?:?', 'viết tắt "vd": viết "ví dụ"'),
]
# Chữ in hoa để nhấn (DUY NHẤT, THỞ RA) và emoji ngoài nhãn nút app: regex không có cờ hoa/thường nên làm bằng mã.
VIET_TAT = {'BXH', 'WPA', 'UK', 'US', 'USA', 'EU', 'APA', 'BCA', 'VNPA', 'CSI', 'WNT', 'WPC', 'HLV',
            'TV', 'OK', 'ID', 'VN', 'II', 'III', 'IV', 'VI', 'VII', 'VIII', 'IX', 'XI', 'XII',
            'DUPR', 'ESPN', 'DNA', 'TPHCM', 'TP', 'HCM', 'MC', 'FPS', 'BPM', 'LED', 'PGA', 'NBA',
            'NFL', 'MMA', 'UFC', 'GPS', 'PDF', 'SEA', 'IQ', 'ADHD', 'GP', 'CLB', 'AI', 'CEO',
            'MVP', 'RPM', 'HP', 'PR', 'VS', 'CTE', 'BCAPL', 'APL', 'ACS', 'UPA', 'ESP', 'NYC',
            'PBIA', 'BHE', 'EPBF', 'FHE', 'WPBA', 'TAOM', 'SPM', 'CPBA', 'SBA', 'SCMP', 'GMA', 'TPA',
            'DAZN', 'KAMUI', 'COVID'}
HOA = re.compile(r'\b(\w{2,})\b')
NUT_APP = ('⟳', '🎯', '🔔', '🫁', '🗺', '🧘', '🎱', '📓', '📈', '📚')
EMOJI = re.compile(r'[\U0001F300-\U0001FAFF☀-➿⭐⬆↔-⇿]')


def mui_hoa_emoji(chu):
    """Chữ in hoa để nhấn và emoji lạ trong bài (khoá trong ngoặc: tên riêng/viết tắt có sẵn được qua)."""
    loi = []
    for m in HOA.finditer(re.sub(r'\(Xem[^()]*\)', '', chu)):  # ruột trỏ chéo là tiêu đề bài khác
        w = m.group(1)
        if not w.isupper() or any(c.isdigit() for c in w) or w in VIET_TAT or (w.isascii() and len(w) <= 2):
            continue
        loi.append('[CueZen] chữ in hoa để nhấn "%s" — viết thường; muốn nhấn thì đổi cách đặt câu' % w)
    # "&": bỏ ruột trỏ chéo (Xem …), bỏ tên đặt trong nháy (tiêu đề bài khác có "&"), cho qua tên riêng
    # hai vế viết hoa ("The Boom & Freezer Show", "Tâm & Thân"); còn lại viết "và".
    t = re.sub(r'\(Xem[^()]*\)', '', chu)
    t = re.sub(r'"[^"\n]{1,90}"|“[^”\n]{1,90}”', '', t)
    for m in re.finditer(r'(\S+)\s*&\s*(\S+)', t):
        a, b = m.group(1), m.group(2)
        if not (a[:1].isupper() and b[:1].isupper()):
            loi.append('[CueZen] ký hiệu "&" trong «…%s…» — viết "và" (tên riêng hai vế viết hoa thì được)'
                       % ' '.join(m.group(0).split()))
    for m in EMOJI.finditer(chu):
        if m.group(0) not in NUT_APP:
            loi.append('[CueZen] emoji "%s" ngoài nhãn nút app — bỏ' % m.group(0))
    return loi
# Thuật ngữ bi-a dịch sát chữ Anh mà Huy sửa tay trên bản 06 bài Kiến thức, 30/11/2026
# (Huy chỉ sửa 01-02 chỗ làm mẫu cho mỗi lỗi; bảng đủ ở NhipCo/CLAUDE.md mục thuật ngữ).
THUAT_NGU = [
    (r'\bcú rút\b', 'draw gọi là "cú trô"'),
    (r'\bthoát băng\b', 'kick gọi là "a băng"'),
    (r'\bném bi ra\b', 'gọi là "rải bi ra"'),
    (r'\bđi hết bàn\b', 'runout gọi là "dọn bàn"'),
    (r'\bbi trong tay\b', 'ball in hand gọi là "đặt bi"'),
    (r'\btheo cơ\b', 'follow-through gọi là "đưa cơ"'),
    (r'\bphòng bi\b(?!-)', 'pool hall gọi là "quán bi-a"'),
    (r'\bgieo xúc xắc\b', 'thành ngữ dịch sát, viết "chấp nhận rủi ro"'),
    (r'\bbán cú\b', 'sell out gọi là "ra phơi"'),
    (r'\bdâng bàn\b', 'gọi là "biếu bàn"'),
    (r'\b(?:đánh|hôm|đêm) liên đoàn\b', 'league gọi là "đánh giải"'),
    (r'\bđi cặp với\b', 'viết "đi kèm với"'),
    (r'\btrận ở ghế\b', 'chair game gọi là "kỹ năng ngồi chờ"'),
    (r'\bđiểm\s*\(diamond\)|\bmỗi điểm\b|\b(?:lùi|tiến)(?: lại| thêm)? (?:một|nửa) điểm\b',
     'diamond gọi là "chấm"'),
]
BO_KHUON = '"không A (,) mà B"'
_KM = {}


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


def nap_khu_mui():
    if 'm' not in _KM:
        import importlib.util
        spec = importlib.util.spec_from_file_location('khu_mui_ai', KHU_MUI)
        m = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(m)
        _KM['m'] = m
    return _KM['m']


def mau_ap(km, ten_bang):
    """Các dòng của một bảng sau khi bỏ mẫu loại trừ."""
    bo = LOAI_TRU.get(ten_bang, {})
    ho = LOAI_TRU_HO.get(ten_bang)
    return [d for d in getattr(km, ten_bang)
            if not any(k in d[0] for k in bo) and not (ho and ho in d[1])]


def loai_tru_lech(km, loai_tru=None):
    """Khoá loại trừ nào khớp khác ĐÚNG 01 mẫu gốc ⇒ trả về để dọn (ca C22)."""
    lech = []
    for ten_bang, bo in (LOAI_TRU if loai_tru is None else loai_tru).items():
        bang = getattr(km, ten_bang, [])
        for k in bo:
            so = sum(1 for d in bang if k in d[0])
            if so != 1:
                lech.append('%s: khoá %r khớp %d mẫu' % (ten_bang, k, so))
    if loai_tru is None:
        for ten_bang, ho in LOAI_TRU_HO.items():
            if not any(ho in d[1] for d in getattr(km, ten_bang, [])):
                lech.append('%s: họ %r khớp 0 mẫu' % (ten_bang, ho))
    return lech


def chu_de_soi(b):
    """Tiêu đề, mở bài, thân bài trừ đoạn Nguồn; bỏ ruột trỏ chéo (đó là tiêu đề bài khác)."""
    phan = [b.get('title'), b.get('intro')]
    for d in b.get('body') or []:
        if isinstance(d, dict) and nfc(d.get('h')) != 'Nguồn':
            phan += [d.get('h'), d.get('p')]
    chu = '.\n'.join(nfc(x) for x in phan if x)
    return MAU_XEM.sub('', chu)


def mui_ai(chu):
    """Trả danh sách chỗ còn mùi A.I. Không nạp được bảng gốc thì KÊU, không cho qua."""
    chu = nfc(chu)
    try:
        km = nap_khu_mui()
    except Exception as e:
        return ['không nạp được cổng mùi %s (%r): bài chưa được soát, sửa cổng trước' % (KHU_MUI, e)]
    loi = []
    for nhan, ham in HAM_MUI:
        _d, ghi = getattr(km, ham)(chu)
        for g in ghi:
            if not g.startswith('    "'):
                continue
            # Bỏ khuôn tổng quát "không A (,) mà B" (bài quân sự cấm cứng theo QD-199 dù biết chặn
            # oan). Ở văn dạy, "mà" hay mang nghĩa "nhưng" hoặc "thiếu": "rút không về vì đánh mạnh
            # mà cơ dừng sớm", "chơi 9 bi mà không phấn" (đo 30/11: 04/06 chỗ riêng của khuôn này
            # là oan, 02 chỗ còn lại trùng chỗ khuôn "không phải… mà" đã bắt).
            if BO_KHUON in g:
                continue
            loi.append('[%s] %s' % (nhan, g.strip()))
    loi += mui_hoa_emoji(chu)
    dong_mau = [(nhan, d) for nhan, ten in BANG_MUI for d in mau_ap(km, ten)]
    dong_mau += [('CueZen', d) for d in MUI_RIENG]
    dong_mau += [('thuật ngữ bi-a', d) for d in THUAT_NGU]
    for nhan, d in dong_mau:
        for m in re.finditer(d[0], chu, re.I):
            a, z = max(0, m.start() - 30), min(len(chu), m.end() + 30)
            ngu_canh = ' '.join(chu[a:z].split())
            loi.append('[%s] "%s" trong «…%s…» — %s' % (nhan, m.group(0)[:40], ngu_canh, d[1][:120]))
    return loi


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
    loi += ['mùi A.I ' + x for x in mui_ai(chu_de_soi(b))]
    return loi


def main(argv):
    if len(argv) == 2 and argv[0] == '--mui':
        # Chỉ soát mùi một bài: file bài của routine, object bài {title,intro,body}, hoặc chữ trần.
        try:
            chu = open(argv[1], encoding='utf-8').read()
        except OSError as e:
            print('KHONG_DOC_DUOC %r' % (e,))
            return 2
        try:
            o = json.loads(chu)
            chu = chu_de_soi(o.get('bai', o))
        except (ValueError, AttributeError):
            pass
        loi = mui_ai(chu)
        for l in loi:
            print('LOI mùi A.I', l)
        print('DAT' if not loi else 'TRUOT %d chỗ' % len(loi))
        return 0 if not loi else 1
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
