#!/usr/bin/env python3
"""Bộ ca routine bài CueZen từ video YouTube bi-a (dựng 30/11/2026).

    python3 test-bai-video.py            chạy bộ ca trên mã thật
    python3 test-bai-video.py --tu-kiem  dựng từng bản hỏng (gỡ đúng dòng chặn), đòi đúng ca đó đỏ

Các lối hỏng canh ở đây đều CÂM: clip trận đấu lọt vào lô (bài viết về một ván đấu), bài có
nháy kép trong tiêu đề hoặc trỏ chéo sai tên (link chết), bài thiếu đường dẫn nguồn (lượt sau
viết trùng), tin Zalo dài dòng hoặc đi nhầm hộ có người thứ hai, YouTube chặn mà video bị ghi
"không phụ đề" (mất vĩnh viễn khỏi kho), chuỗi JS thoát sai nháy (app trắng màn lúc dựng).
"""
import importlib.util
import json
import os
import subprocess
import sys
import tempfile

THU = os.path.dirname(os.path.abspath(__file__))
NODE = '/opt/homebrew/bin/node'


def nap(ten, duong):
    spec = importlib.util.spec_from_file_location(ten, duong)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


LO = {'ngay': '2026-12-01', 'ung_vien': [{'id': 'AAAAAAAAAAA', 'kenh': 'Pool School'},
                                         {'id': 'BBBBBBBBBBB', 'kenh': 'Dr Dave'}]}
KEYS = {'oth_practice'}
TITLES = {'Tập cho ra trình: luyện có cấu trúc thay vì ném bi ra chạy'}


def bai_tot():
    return {'ket': 'viet',
            'danh_gia': [{'id': 'AAAAAAAAAAA', 'ket': 'dung', 'ly_do': 'dạy cụ thể cách rút bi'},
                         {'id': 'BBBBBBBBBBB', 'ket': 'de_sau', 'ly_do': 'tốt, để hôm khác'}],
            'bai': {'key': 'oth_v_rut_bi', 'tag': 'Kiến thức khác',
                    'title': 'Cú trô: giữ cơ thẳng và đưa cơ hết đà',
                    'intro': ('Nhiều người chơi phong trào rút bi không về vì đánh mạnh mà cơ dừng sớm. '
                              'Bài này rút từ video của kênh Pool School, người dạy giải thích vì sao '
                              'đưa cơ hết đà quan trọng hơn lực tay.'),
                    'body': [{'h': 'Vì sao rút không về', 'p': 'Người dạy nói cơ dừng ngay khi chạm bi là lỗi hay gặp nhất (phút 2).'},
                             {'h': 'Đưa cơ hết đà', 'p': 'Hãy để đầu cơ đi qua chỗ bi cái chừng một gang tay. (Xem "Tập cho ra trình: luyện có cấu trúc thay vì ném bi ra chạy".)'},
                             {'h': 'Ba việc làm được ngay', 'p': '1) Đặt bi cái cách bi mục tiêu một gang.\n2) Rút mười cú.\n3) Ghi số cú về đúng chỗ.'},
                             {'h': 'Nguồn', 'p': 'Kênh Pool School, video về cú rút: https://www.youtube.com/watch?v=AAAAAAAAAAA'}]},
            'tom_tat': 'Vì sao cú rút không về và cách đưa cơ hết đà.'}


CA = {}


def ca(ten):
    def boc(fn):
        CA[ten] = fn
        return fn
    return boc


def M(mods):
    return mods['kiem'], mods['quet'], mods['chen']


# ── cổng bài ──────────────────────────────────────────────────────────────────

@ca('A01 bài đúng khuôn phải QUA (đối chứng)')
def _(m):
    kb, _q, _c = M(m)
    loi = kb.kiem(bai_tot(), LO, KEYS, TITLES)
    assert loi == [], loi


@ca('C01 nháy kép thẳng trong tiêu đề phải CHẶN')
def _(m):
    kb, _q, _c = M(m)
    b = bai_tot()
    b['bai']['title'] = 'Cú rút: "đưa cơ" hết đà'
    assert any('nháy kép' in x for x in kb.kiem(b, LO, KEYS, TITLES))


@ca('C02 key trùng bài đã có phải CHẶN')
def _(m):
    kb, _q, _c = M(m)
    b = bai_tot()
    b['bai']['key'] = 'oth_v_trung'
    assert any('đã có' in x for x in kb.kiem(b, LO, KEYS | {'oth_v_trung'}, TITLES))


@ca('C03 đoạn Nguồn thiếu đường dẫn video đã dùng phải CHẶN')
def _(m):
    kb, _q, _c = M(m)
    b = bai_tot()
    b['bai']['body'][-1]['p'] = 'Kênh Pool School.'
    assert any('Nguồn thiếu' in x for x in kb.kiem(b, LO, KEYS, TITLES))


@ca('C04 video trong lô không được chấm phải CHẶN')
def _(m):
    kb, _q, _c = M(m)
    b = bai_tot()
    b['danh_gia'] = b['danh_gia'][:1]
    assert any('chưa có dòng danh_gia' in x for x in kb.kiem(b, LO, KEYS, TITLES))


@ca('C05 gạch dài trong bài phải CHẶN')
def _(m):
    kb, _q, _c = M(m)
    b = bai_tot()
    b['bai']['body'][0]['p'] += ' — rồi rút.'
    assert any('gạch dài' in x for x in kb.kiem(b, LO, KEYS, TITLES))


@ca('C06 trỏ chéo không khớp đúng nguyên tiêu đề phải CHẶN')
def _(m):
    kb, _q, _c = M(m)
    b = bai_tot()
    b['bai']['body'][1]['p'] = 'Xem thêm. (Xem "Tập cho ra trình".)'
    assert any('trỏ chéo' in x for x in kb.kiem(b, LO, KEYS, TITLES))


@ca('C07 video "dung" không nằm trong lô (viết từ trí nhớ) phải CHẶN')
def _(m):
    kb, _q, _c = M(m)
    b = bai_tot()
    b['danh_gia'].append({'id': 'ZZZZZZZZZZZ', 'ket': 'dung', 'ly_do': 'x'})
    assert any('không nằm trong lô' in x for x in kb.kiem(b, LO, KEYS, TITLES))


def them_cau(b, cau):
    b['bai']['body'][0]['p'] += ' ' + cau
    return b


@ca('C18 mùi A.I "không phải A mà là B" phải CHẶN')
def _(m):
    kb, _q, _c = M(m)
    b = them_cau(bai_tot(), 'Lỗi này không phải do tay yếu mà là do đầu nghĩ quá nhiều.')
    assert any('mùi A.I [không phải A mà B]' in x for x in kb.kiem(b, LO, KEYS, TITLES))


@ca('C19 mùi A.I "Điều này cho thấy" phải CHẶN')
def _(m):
    kb, _q, _c = M(m)
    b = them_cau(bai_tot(), 'Điều này cho thấy lực tay ít quan trọng hơn đường cơ.')
    assert any('mùi A.I [quy chuẩn IV]' in x for x in kb.kiem(b, LO, KEYS, TITLES))


@ca('C20 người viết tự xưng "người tổng hợp" phải CHẶN')
def _(m):
    kb, _q, _c = M(m)
    b = them_cau(bai_tot(), 'Theo nhận xét của người tổng hợp, cú rút cần cổ tay lỏng.')
    assert any('mùi A.I [CueZen]' in x for x in kb.kiem(b, LO, KEYS, TITLES))


@ca('C21 phủ định kép phải CHẶN')
def _(m):
    kb, _q, _c = M(m)
    b = them_cau(bai_tot(), 'Không phải người không biết run mới đánh tốt.')
    assert any('mùi A.I [phủ định kép]' in x for x in kb.kiem(b, LO, KEYS, TITLES))


@ca('C24 thuật ngữ bi-a dịch sát Huy đã sửa (cú rút, thoát băng, theo cơ, đi hết bàn…) phải CHẶN')
def _(m):
    kb, _q, _c = M(m)
    for cau in ['Hôm nay tập cú rút ngắn.', 'Ép đối thủ phải thoát băng.', 'Giữ tay yên khi theo cơ.',
                'Phá rồi cố đi hết bàn.', 'Đối thủ được bi trong tay.', 'Mỗi điểm đánh 10 cú.',
                'Trượt thì biết mình đã gieo xúc xắc.', 'Ông sang một phòng bi khác.']:
        loi = kb.kiem(them_cau(bai_tot(), cau), LO, KEYS, TITLES)
        assert any('mùi A.I [thuật ngữ bi-a]' in x for x in loi), cau


@ca('C25 mùi bài Hơi thở: câu mở "Đây là/Đây chính là", "chứ không", "thay vì", "vd:" phải CHẶN')
def _(m):
    kb, _q, _c = M(m)
    for cau in ['Đây là cách tập ngắn nhất.', 'Hơi thở kéo bạn lên. Đây chính là chuỗi nút Reset.',
                'Cứ tập kỹ thuật chứ không dựa vào lời tự nhủ.', 'Neo thành thói quen, thay vì thứ chỉ nhớ lúc căng.',
                'Gắn vào routine (vd: đứng sau bàn rồi thở ra).']:
        loi = kb.kiem(them_cau(bai_tot(), cau), LO, KEYS, TITLES)
        assert any('mùi A.I [CueZen]' in x for x in loi), cau


@ca('C26 mùi bài Hơi thở: chữ in hoa để nhấn, "&" ngoài tên riêng, emoji ngoài nhãn nút app phải CHẶN')
def _(m):
    kb, _q, _c = M(m)
    for cau in ['Hơi thở là cần gạt DUY NHẤT bạn điều khiển được.', 'Nhịp thở giữa các cú & giữa ván.',
                'Thở thật chậm 😀 trước cú đánh.', 'Nhớ THỞ RA trước khi cúi xuống.']:
        loi = kb.kiem(them_cau(bai_tot(), cau), LO, KEYS, TITLES)
        assert any('mùi A.I [CueZen]' in x for x in loi), cau


@ca('C27 đối chứng mùi bài Hơi thở: viết tắt có sẵn, nhãn nút app, tên riêng có "&", trỏ chéo có "&", "đây là" giữa câu phải QUA')
def _(m):
    kb, _q, _c = M(m)
    b = them_cau(bai_tot(), 'Theo WPA và DUPR, nút ⟳ đặt lại nhịp thở. Tab Tâm & Thân có mục này. '
                            'Podcast The Boom & Freezer Show nói về nó. Bạn nhớ rằng đây là bước đầu. '
                            'Ví dụ: đứng sau bàn rồi thở ra. (Xem "Áp lực & khoảnh khắc căng" và "Ổn định của QUYẾT ĐỊNH".)')
    assert kb.kiem(b, LO, KEYS, TITLES) == [], kb.kiem(b, LO, KEYS, TITLES)


@ca('A04 giọng dạy bi-a (bi cái, rồi, thì, cú ấy, hãy thử, các trò 9 bi, mà không phấn) phải QUA (đối chứng)')
def _(m):
    kb, _q, _c = M(m)
    b = them_cau(bai_tot(), 'Bi cái đứng ở chỗ ấy rồi thì hãy thử rút nhẹ. Ở các trò 9 bi, đánh mà không '
                            'phấn thì bi cái lệch. Đầu bạn rời khỏi cú đánh. Mười cú không trượt lần nào '
                            'thì lùi xa thêm. Chọn cơ phù hợp với tay, cú ấy đi theo hướng băng dài. '
                            'Cú vung vòng cung làm lệch bi, tự trách chỉ làm bạn khổ, não như bị hổ '
                            'đuổi. Đội ấy vẫn vào tới hạng ba.')
    assert kb.kiem(b, LO, KEYS, TITLES) == [], kb.kiem(b, LO, KEYS, TITLES)


@ca('C22 khoá loại trừ mẫu lệch bảng gốc khu-mui-ai.py phải bị BÁO')
def _(m):
    kb, _q, _c = M(m)
    km = kb.nap_khu_mui()
    assert kb.loai_tru_lech(km) == [], kb.loai_tru_lech(km)
    assert kb.loai_tru_lech(km, {'GIANG_GIAI': {'xqzxqz không khớp mẫu nào': 'x'}})


@ca('C23 không nạp được khu-mui-ai.py thì phải CHẶN, không cho qua im lặng')
def _(m):
    kb, _q, _c = M(m)
    goc, kb.KHU_MUI = kb.KHU_MUI, '/khong/co/khu-mui-ai.py'
    kb._KM.clear()
    try:
        assert any('không nạp được cổng mùi' in x for x in kb.kiem(bai_tot(), LO, KEYS, TITLES))
    finally:
        kb.KHU_MUI = goc
        kb._KM.clear()


@ca('A02 ngày không có bài, chấm đủ video, phải QUA (đối chứng)')
def _(m):
    kb, _q, _c = M(m)
    b = {'ket': 'khong_co_bai', 'danh_gia': [{'id': 'AAAAAAAAAAA', 'ket': 'bo', 'ly_do': 'clip trận'},
                                              {'id': 'BBBBBBBBBBB', 'ket': 'bo', 'ly_do': 'quảng cáo'}]}
    assert kb.kiem(b, LO, KEYS, TITLES) == []


# ── lọc video ─────────────────────────────────────────────────────────────────

@ca('C08 clip trận đấu (vs, Final) phải bị LOẠI')
def _(m):
    _k, q, _c = M(m)
    assert q.cham({'tieu_de': 'Shaw vs Filler | 2026 US Open Final'}) is None
    assert q.cham({'tieu_de': 'Chung kết Pool 9 bi: Quyết Chiến vs Hoàng Sao'}) is None


@ca('C09 buổi Training Session của Bullseye phải bị LOẠI (Huy chốt 03/11/2026)')
def _(m):
    _k, q, _c = M(m)
    assert q.cham({'tieu_de': 'Bullseye Billiards Training Session - 8-Ball Safety Shot D.1'}) is None


@ca('A03 video dạy có chữ vs vẫn phải GIỮ (đối chứng)')
def _(m):
    _k, q, _c = M(m)
    d = q.cham({'tieu_de': 'How to Choose Draw vs Stun: Cue Ball Control Lesson', 'kenh_day': True})
    assert d is not None and d >= q.DIEM_MIN, d


@ca('C10 video ngắn dưới 4 phút, tiếng Nhật, đang phát trực tiếp phải bị LOẠI')
def _(m):
    _k, q, _c = M(m)
    assert q.ly_do_loai_meta({'giay': 170, 'truc_tiep': 'none'}, None, 'x') == 'ngan'
    assert q.ly_do_loai_meta({'giay': 900, 'truc_tiep': 'none', 'ngon_ngu': 'ja'}, None, 'x') == 'ngon_ngu'
    assert q.ly_do_loai_meta({'giay': 900, 'truc_tiep': 'live'}, None, 'x') == 'truc_tiep'
    assert q.ly_do_loai_meta({'giay': 900, 'truc_tiep': 'none', 'ngon_ngu': 'en-US'}, None, 'x') is None


@ca('C11 YouTube chặn thì video KHÔNG bị ghi "không phụ đề", kho sẵn vẫn được dùng')
def _(m):
    _k, q, _c = M(m)
    with tempfile.TemporaryDirectory() as t:
        san = os.path.join(t, 'SSSSSSSSSSS.txt')
        open(san, 'w', encoding='utf-8').write('TIEU_DE: x\nPHU_DE:\n' + 'lời ' * 900)
        q.THU_LT = t
        so = {'ung_vien': {}, 'da_xu_ly': {}}
        ds = [{'id': 'NNNNNNNNNNN', 'tieu_de': 'How to aim'}, {'id': 'MMMMMMMMMMM', 'tieu_de': 'Tips'},
              {'id': 'SSSSSSSSSSS', 'tieu_de': 'Podcast', 'co_san': san}]
        co, chan = q.lay_phu_de(None, ds, so, '2026-12-01', lay=lambda vid: ('bi_chan', 'IpBlocked'),
                                nghi=0)
        assert chan == 2, chan
        assert 'NNNNNNNNNNN' not in so['da_xu_ly'] and 'MMMMMMMMMMM' not in so['da_xu_ly'], so
        assert [v['id'] for v in co] == ['SSSSSSSSSSS'], co


@ca('C12 phụ đề không phải tiếng Anh/Việt phải bị LOẠI')
def _(m):
    _k, q, _c = M(m)
    with tempfile.TemporaryDirectory() as t:
        q.THU_LT = t
        so = {'ung_vien': {}, 'da_xu_ly': {}}
        co, _ = q.lay_phu_de(None, [{'id': 'JJJJJJJJJJJ', 'tieu_de': 'x'}], so, 'd', nghi=0,
                             lay=lambda vid: ('co', {'ngon_ngu': 'ja', 'tu_sinh': True, 'chu': 'a ' * 3000}))
        assert co == [] and so['da_xu_ly']['JJJJJJJJJJJ']['ket'] == 'ngon_ngu_phu_de'


# ── chèn bài, tin Zalo ────────────────────────────────────────────────────────

@ca('C13 chuỗi có nháy đơn và xuống dòng phải ra JS hợp lệ, đọc lại đúng nguyên văn')
def _(m):
    _k, _q, c = M(m)
    b = bai_tot()['bai']
    b['body'][0]['p'] = "Câu có nháy ' đơn, gạch \\ ngược\nvà dòng mới."
    js = c.bai_sang_js(b)
    r = subprocess.run([NODE, '-e', 'const o=eval("["+process.argv[1]+"]")[0];'
                        'process.stdout.write(JSON.stringify(o))', js], capture_output=True, text=True)
    assert r.returncode == 0, r.stderr
    assert json.loads(r.stdout)['body'][0]['p'] == b['body'][0]['p']


@ca('C14 neo cuối mảng KNOWLEDGE không duy nhất phải NỔ, không chèn bừa')
def _(m):
    _k, _q, c = M(m)
    b = bai_tot()['bai']
    chu = 'const KNOWLEDGE=[\n  {key:1},\n];\nconst IconArchive=1;'
    assert "oth_v_rut_bi" in c.chen_vao(chu, b)
    for xau in ('const KNOWLEDGE=[];', chu + chu):
        try:
            c.chen_vao(xau, b)
        except ValueError:
            continue
        raise AssertionError('chèn được vào chuỗi neo sai')


@ca('C15 tin Zalo: đi hộ justus_huy, dòng ≤45 ký tự, đường dẫn đứng riêng một dòng')
def _(m):
    _k, _q, c = M(m)
    assert c.HO_ZALO == 'justus_huy', c.HO_ZALO
    b = bai_tot()['bai']
    b['title'] = 'Cú rút bi: giữ cơ thẳng, đưa cơ hết đà và để cổ tay thả lỏng suốt cú đánh'
    tin = c.dung_tin(b, 'Bài giải thích vì sao cú rút không về và ba bước tập lại cho chuẩn ngay tại bàn.',
                     'Pool School', '2026-12-01')
    for d in tin.split('\n'):
        if d.startswith('http'):
            assert d == c.DIA_CHI + '?bai=oth_v_rut_bi', d
        else:
            assert len(d) <= c.DONG_MAX, d
    assert '\n' + c.DIA_CHI + '?bai=' in tin


@ca('C16 video hoãn quá 02 lần phải rời kho ứng viên')
def _(m):
    _k, _q, c = M(m)
    so = {'ung_vien': {'BBBBBBBBBBB': {'id': 'BBBBBBBBBBB', 'hoan': 2}}, 'da_xu_ly': {}}
    c.ghi_so_sau(so, bai_tot(), LO, '2026-12-01')
    assert 'BBBBBBBBBBB' not in so['ung_vien'] and so['da_xu_ly']['BBBBBBBBBBB']['ket'] == 'hoan_qua_tran'
    assert so['da_xu_ly']['AAAAAAAAAAA']['key'] == 'oth_v_rut_bi'


@ca('C17 tăng số CACHE của sw.js')
def _(m):
    _k, _q, c = M(m)
    assert "nhipco-v70" in c.tang_cache("x\nconst CACHE = 'nhipco-v69';\n")


# ── bản hỏng cho --tu-kiem: (file, chuỗi gốc, chuỗi thay, ca phải đỏ) ──────────
HONG = [
    ('kiem-bai.py', "    if '\"' in title:", "    if False:", 'C01'),
    ('kiem-bai.py', "    if key in keys:", "    if False:", 'C02'),
    ('kiem-bai.py', "            if vid not in nguon:", "            if False:", 'C03'),
    ('kiem-bai.py', "    for vid in sorted(id_lo - da_dg):", "    for vid in []:", 'C04'),
    ('kiem-bai.py', "    if '—' in toan or '–' in toan:", "    if False:", 'C05'),
    ('kiem-bai.py', "        if nfc(dich) not in hop_le:", "        if False:", 'C06'),
    ('kiem-bai.py', "        if not isinstance(d, dict) or d.get('id') not in id_lo:",
     "        if not isinstance(d, dict):", 'C07'),
    ('kiem-bai.py', "    ('không phải A mà B', 'do_khong_phai_ma_la'),\n", "", 'C18'),
    ('kiem-bai.py', "    ('quy chuẩn IV', 'QUY_CHUAN_IV'),\n", "", 'C19'),
    ('kiem-bai.py', "    (r'\\bngười tổng hợp\\b',", "    (r'xqzxqz',", 'C20'),
    ('kiem-bai.py', "    ('phủ định kép', 'do_phu_dinh_kep'),\n", "", 'C21'),
    ('kiem-bai.py', "LOAI_TRU_HO = {'AN_DU_TU_BIA': 'là nửa của từ ghép'}", "LOAI_TRU_HO = {}", 'A04'),
    ('kiem-bai.py', "        r'\\bvòng cung\\b': '", "        r'xqzxqz': '", 'A04'),
    ('kiem-bai.py', "            if BO_KHUON in g:", "            if False:", 'A04'),
    ('kiem-bai.py', "            if so != 1:", "            if False:", 'C22'),
    ('kiem-bai.py', "        return ['không nạp được cổng mùi", "        return [] or ['", 'C23'),
    ('kiem-bai.py', "    loi += ['mùi A.I ' + x for x in mui_ai(chu_de_soi(b))]", "    pass", 'C18'),
    ('kiem-bai.py', "    dong_mau += [('thuật ngữ bi-a', d) for d in THUAT_NGU]\n", "", 'C24'),
    ('kiem-bai.py', "    (r'thay vì\\b',", "    (r'xqzxqz',", 'C25'),
    ('kiem-bai.py', "    loi += mui_hoa_emoji(chu)\n", "", 'C26'),
    ('quet.py', "    if la_tran(v.get('tieu_de')) and tu == 0:", "    if False:", 'C08'),
    ('quet.py', "MAU_BO_HAN = re.compile(r'training session')", "MAU_BO_HAN = re.compile(r'xqzxqz')", 'C09'),
    ('quet.py', "    if g < GIAY_MIN:", "    if False:", 'C10'),
    ('quet.py', "        if tt_ == 'bi_chan':", "        if False:", 'C11'),
    ('quet.py', "        if ma not in NGON_NGU_NHAN:", "        if False:", 'C12'),
    ('chen-bai.py', """.replace("'", "\\\\'")""", "", 'C13'),
    ('chen-bai.py', "    if chu_jsx.count(NEO) != 1:", "    if False:", 'C14'),
    ('chen-bai.py', "HO_ZALO = 'justus_huy'", "HO_ZALO = 'vochong'", 'C15'),
    ('chen-bai.py', "            if v['hoan'] > HOAN_TOI_DA:", "            if False:", 'C16'),
]


def nap_bo(thu):
    return {'kiem': nap('kb', os.path.join(thu, 'kiem-bai.py')),
            'quet': nap('qt', os.path.join(thu, 'quet.py')),
            'chen': nap('cb', os.path.join(thu, 'chen-bai.py'))}


def chay_ca(mods, chi=None):
    do = []
    for ten, fn in CA.items():
        if chi and not ten.startswith(chi):
            continue
        try:
            fn(mods)
        except Exception as e:
            do.append((ten, repr(e)[:200]))
    return do


def main(argv):
    if '--tu-kiem' not in argv:
        do = chay_ca(nap_bo(THU))
        for ten, e in do:
            print('ĐỎ', ten, e)
        print('%d/%d ca xanh' % (len(CA) - len(do), len(CA)))
        return 1 if do else 0
    do = chay_ca(nap_bo(THU))
    if do:
        print('mã thật còn ca đỏ, sửa trước:', do)
        return 1
    hong_lot = []
    for ten_file, goc, thay, ca_do in HONG:
        with tempfile.TemporaryDirectory() as t:
            for f in ('kiem-bai.py', 'quet.py', 'chen-bai.py'):
                chu = open(os.path.join(THU, f), encoding='utf-8').read()
                if f == ten_file:
                    if chu.count(goc) != 1:
                        hong_lot.append('%s: chuỗi gốc khớp %d lần (bản hỏng không dựng được): %r'
                                        % (ca_do, chu.count(goc), goc))
                        break
                    chu = chu.replace(goc, thay)
                open(os.path.join(t, f), 'w', encoding='utf-8').write(chu)
            else:
                if not chay_ca(nap_bo(t), chi=ca_do):
                    hong_lot.append('%s: bản hỏng (%s) vẫn xanh' % (ca_do, ten_file))
    for x in hong_lot:
        print('LỌT', x)
    print('%d ca · %d bản hỏng · %d lọt' % (len(CA), len(HONG), len(hong_lot)))
    return 1 if hong_lot else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
