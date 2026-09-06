#!/usr/bin/env python3
"""LaunchAgent hằng tuần — rà các bài 'Học từ cơ thủ đỉnh cao' đã có, bổ sung tin mới nếu có.

Anh em với `routine-nghien-cuu-co-thu.py` (chạy hằng ngày, viết bài MỚI). File này KHÔNG viết
bài mới, chỉ soát và bổ sung — xem chi tiết trong SKILL.md của task.
"""
import importlib.util
import os
import sys

HERE = '/Users/Huy/Claude/HeThong'
HEADLESS = os.environ.get('ROUTINE_HEADLESS_PY') or os.path.join(
    HERE, 'routine-claude-headless.py')


def nap():
    spec = importlib.util.spec_from_file_location('routine_claude_headless', HEADLESS)
    if spec is None or spec.loader is None:
        raise ImportError('không nạp được %s' % HEADLESS)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


# Lịch LaunchAgent vẫn nổ mỗi Chủ Nhật 09:30, nhưng cổng dưới chỉ cho qua Chủ Nhật đầu
# tháng — tức hằng THÁNG. Huy chốt 06/09/2026 qua bảng chọn "cắt 02 job bi-a": lượt này
# ăn 21,7 triệu quy đổi, ĐẮT NHẤT MỖI LƯỢT trong toàn bộ 13 routine có gọi model, mà việc
# nó làm chỉ là soát lại 46 bài đã có để bổ sung tin mới — chi phí tăng dần theo số bài
# trong khi thu về giảm dần. Hạ sang hằng tháng cắt ~49 triệu mỗi 14 ngày.
def cong_tan_suat() -> bool:
    """True nếu hôm nay được chạy. Chặn TRƯỚC khi nạp module headless nên tốn 0 token."""
    sys.path.insert(0, HERE)
    try:
        from routine_lib import hom_nay_co_chay
    except Exception:
        return True  # thiếu thư viện thì cứ chạy, đừng chết âm thầm
    chay, ly_do = hom_nay_co_chay(chi_tuan_dau_thang=True)
    if not chay:
        print('bỏ lượt: %s' % ly_do)
    return chay


if __name__ == '__main__':
    if not cong_tan_suat():
        sys.exit(0)
    try:
        mod = nap()
    except Exception as e:
        sys.path.insert(0, HERE)
        try:
            from routine_lib import bao, gio_vn
            bao('🔴 Routine tổng hợp kiến thức cơ thủ (tuần) KHÔNG chạy được lúc %s — %r' % (gio_vn(), e))
        except Exception:
            pass
        print('không nạp được %s: %r' % (HEADLESS, e), file=sys.stderr)
        sys.exit(2)
    sys.exit(mod.chay_task('tong-hop-kien-thuc-co-thu-tuan'))
