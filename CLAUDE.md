# ⛔ ĐỌC TRƯỚC KHI SỬA APP — `index.html` LÀ BẢN DỰNG, KHÔNG PHẢI NGUỒN

Từ 10/08/2026 app này không còn bắt điện thoại người dùng tự dịch mã mỗi lần mở.
Việc dịch chuyển sang Mac lúc dựng bản, nên cấu trúc đổi:

| File | Vai trò |
|---|---|
| `nguon/app.jsx` | **mã app — ĐÂY là chỗ sửa** |
| `nguon/khung.html` | phần HTML bao quanh, chỗ chèn mã đánh dấu `<!--@@APP@@-->` |
| `index.html` | **bản dựng, sinh tự động — CẤM sửa tay** |

Sửa xong `nguon/app.jsx` thì dựng lại, nếu không thì bản chạy vẫn là mã cũ:

```bash
python3 /Users/Huy/Claude/HeThong/dungapp/dung.py /Users/Huy/Claude/App/NhipCo
```

**Vì sao phải có dòng cảnh báo này:** sửa thẳng vào `index.html` vẫn chạy được ngay,
không lỗi nào phát ra — nên không có gì báo cho biết là đã sửa nhầm chỗ. Lần dựng kế
tiếp mới nuốt mất bản sửa ấy. Công cụ có chốt: thấy `index.html` lệch với dấu vân tay
của lần dựng trước thì DỪNG và bắt gộp tay, chứ không ghi đè.

---

# CueZen — bạn đồng hành giữ tập trung khi chơi bi-a (tâm lý, kỹ thuật, nhật ký, rèn luyện)

App tĩnh một-file: toàn bộ UI + logic + CSS trong `index.html` (~5.611 dòng), React 18 qua CDN, JSX dịch sẵn lúc dựng (đo 23/08/2026: `index.html` không nạp `@babel/standalone`). PWA (`manifest.json` + `sw.js`). Deploy tĩnh (host thẳng thư mục gốc, push `main` → live).

## Quy tắc làm việc với file này
- **KHÔNG đọc cả `index.html` (~5.000 dòng)** — dùng grep định vị rồi Read cửa sổ nhỏ (xem skill `bigfile-nav`).
- Sửa nội dung đáng kể → **bump `CACHE` trong `sw.js`** (hiện: `nhipco-v105`).
- Lỗi cú pháp bị bắt ngay lúc `dung.py` chạy, không còn ra trắng màn hình trên máy người dùng. Vẫn kiểm Console sau khi sửa.
- ⛔ **CẤM viết cỡ chữ bằng `px`** — dùng `rem` (`font-size:0.8125rem` thay `13px`, `style={{fontSize:'0.8125rem'}}` thay `fontSize:13`). Từ 14/08/2026 người dùng chọn được cỡ chữ ở Cài đặt, cơ chế là đổi `font-size` của thẻ `<html>` (14/16/18/20px) nên **chỉ cỡ chữ viết bằng rem mới đổi theo**. Một chỗ viết px vẫn hiện đúng ở cỡ Vừa, không lỗi nào phát ra — mãi tới khi người dùng chọn cỡ khác mới lộ ra là chỗ đó đứng im. Quy đổi: chia cho 16.
  - **Ngoại lệ đúng**: `fontSize=` trong `<svg>` (đơn vị là toạ độ viewBox, không phải cỡ chữ trang) · `font-size:34vw` của đồng hồ bấm giờ toàn màn hình · `html{font-size:16px}` ở đầu `khung.html` (chính là cỡ nền) · chữ mẫu "A" trong nút chọn cỡ chữ (phải bày 4 cỡ cạnh nhau).
  - ⚠️ **Ô nhập trong hàng flex phải có `min-width:0`** — `<input>` mặc định rộng theo 20 ký tự, ở cỡ Lớn/Rất lớn bề rộng tối thiểu ấy đẩy cả hàng tràn ngang ra ngoài màn hình. Đã vấp ở `.editrow input`.
  - Nghiệm thu sau khi thêm giao diện mới: mở app rồi chạy phép soi tràn ngang ở **cả 4 cỡ** (đặt `document.documentElement.style.fontSize` rồi so `scrollWidth` với `clientWidth`).

## Dữ liệu (localStorage, tiền tố `nc.`)
Truy cập qua helper `store` (dòng ~798): `store.get(k,def)` / `store.set(k,v)`. Mỗi `set` một khoá `nc.*` tự lên lịch đẩy đồng bộ (`schedulePush`).

| Khoá | Ý nghĩa | Kiểu |
|---|---|---|
| `nc.matches` | Nhật ký trận đấu | mảng |
| `nc.positions` | Thư viện thế bi / vị trí | mảng |
| `nc.mistakes` | Lỗi đã ghi nhận | mảng |
| `nc.training` | Dữ liệu rèn luyện (drill) | mảng/object |
| `nc.plans` / `nc.weekplan` | Kế hoạch tập | mảng/object |
| `nc.ghost` / `nc.ghostTypes` | Ghost game (tự đấu) | object |
| `nc.routine` / `nc.breath` | Quy trình khởi động + thở | object |
| `nc.customcues` `nc.customDrills` `nc.customMistakes` `nc.customProblems` | Nội dung người dùng tự thêm | mảng |
| `nc.knowfav` `nc.knowpin` `nc.knowarchive` `nc.knowrev` | Trạng thái tab Kiến thức | mảng/object |
| `nc.hiddenDrills` `nc.archivedDrills` | Bài tập đã xoá (bài dựng sẵn chỉ ẩn, nút "Hiện lại bài đã xoá" ở cuối thư viện) / bài tập đã lưu trữ (mục "Bài đã lưu trữ" ở cuối thư viện) | mảng key |

(Khoá phụ bỏ qua: `nc.theme`, `nc.fontsize`, `nc.taborder`, `nc.segorder`, `nc.bpm`, `nc._syncAt`, …)

- Đồng bộ Supabase: **có** (auth email/password + sync bảng theo user). Danh sách khoá đồng bộ nằm trong `SYNC_KEYS` (dòng ~756); sao lưu/xuất-nhập dùng chung danh sách này. Không có SCHEMA_VERSION — migration khi đổi cấu trúc: xem skill `local-store`.

## Bản đồ component chính
- `App` — dòng ~1461. 5 tab (`TAB_DEFS` ~1333, render qua `tabView` ~1351):
  - `pre` 🧘 **Tâm và Thân** → `PreMatch` (Metronome, Breathe, Routine, Cue).
  - `table` 🎱 **Thi đấu** → `AtTable` (LiveTally, DieuBiAdvisor, PositionsView).
  - `log` 📓 **Nhật ký** → `MatchLog` (MatchForm, SummaryView).
  - `train` 📈 **Rèn luyện** → `Training` (DRILLS, PROBLEMS, STRETCHES).
    - Bài tập: `DRILLS` gốc (28 bài, toạ độ cũ, qua `shiftDiaY`) + `PRO_DRILLS` + `DRILLS_XEP` (50 bài thêm 14/12/2026: nhóm `dau` Đầu cơ và `xep` Xếp nhiều bi, toạ độ thật, helper `NB`/`XB`/`CB`/`MK`) đều được `push` vào `DRILLS` ngay sau khối `PRO_DRILLS`. Đếm bài phải đếm trên bản chạy, đếm phần tử trong mảng `DRILLS` gốc chỉ ra 28. "Điểm chết" trong các bài này nghĩa là điểm đánh làm bi cái dừng chết tại chỗ va chạm, hạ thấp dần theo khoảng cách.
  - `know` 📚 **Kiến thức** → `KnowTab`.
- **Kiến thức**: mảng `KNOWLEDGE` (~3895) là nguồn thật duy nhất. `KnowledgeView` chia **6 mục** qua `secOf`, thứ tự hiển thị trong catbar (Tâm lý đứng đầu, Cơ thủ ngay cạnh — Huy chốt 08/08/2026): `psy` (tag `Tâm lý`, 43 bài, nhóm con `PSY_SUBCATS`, mặc định mở khi vào tab) · `coThu` (tag `Cơ thủ`, 48 bài, **phẳng không nhóm con** — hồ sơ tâm lý cơ thủ đỉnh cao, routine hằng ngày tự thêm) · `tactic` (tag `Chiến thuật`, 22 bài, nhóm con `TAC_SUBCATS`) · `tech` (tag `Kỹ thuật`, 24 bài, nhóm con `TECH_SUBCATS`) · `phys` (`Thể trạng`/`Dinh dưỡng`/`Thể lực`, 17 bài, nhóm con `PHYS_SUBCATS`) · `other` (tag `Kiến thức khác`, từ 04/11/2026, **phẳng không nhóm con**, nút đứng cuối catbar — bài tổng hợp từ phỏng vấn YouTube, hiện là podcast *Cue the Experts* của kênh Bullseye Billiards; ghi chú trích ý theo từng tập ở `_tam/bullseye/ghichu/`, brief giao trợ lý ở `_tam/bullseye-congcu/BRIEF-trich-y.md`). Tổng 154 bài (đo 05/10/2026 bằng `KNOWLEDGE.length` trên bản chạy, sau khi thêm `psy_expect`; `do-kien-thuc.py` đếm ra 147 vì bỏ sót 06 bài Cơ thủ viết dạng nhiều dòng `key: '…'`).
  - Thêm tag mới thì phải sửa **4 chỗ**: `KNOW_CATS` · `secOf` · nút trong `catbar` · bộ lọc nhánh `phys` (nếu không loại trừ, tag mới bị mục Thể chất nuốt — nhánh `phys` hiện loại trừ `Tâm lý`/`Cơ thủ`/`Chiến thuật`/`Kỹ thuật` qua `secOf`). Thêm tag mới còn phải khai vào `TAG_RIENG` của `do-kien-thuc.py`, nếu không phép đo tính tag đó vào mục Thể chất rồi kêu oan.
  - ⚠️ Thêm bài mới vào **4 mục có nhóm con** thì phải khai key vào `TAC_SUBCATS`/`TECH_SUBCATS`/`PHYS_SUBCATS`/`PSY_SUBCATS`, nếu không bài rơi vào rổ "🗂️ Khác" ở cuối mục. Mục `coThu` KHÔNG có subcats — mọi bài `tag:'Cơ thủ'` tự hiện, không cần khai key ở đâu thêm.
  - `PHYS_SUBCATS` nhóm theo **chủ đề**, không theo tag (một nhóm gộp nhiều tag), khác ba mục kia. Bộ lọc mục `phys` vẫn là "mọi tag ngoài các tag có mục riêng", nên `do-kien-thuc.py` khai `PHYS_SUBCATS` với tag `None` để tag mới chưa khai nhóm con vẫn bị kêu.
  - Nút chọn mục (`catbar` trong `KnowledgeView`) dùng class `catbar wrap` (CSS `.catbar.wrap{flex-wrap:wrap;overflow-x:visible}`) — bấm-để-xuống-dòng, KHÔNG phải dải chip kéo ngang như `catbar` trần (vẫn dùng ở `KnowReview`/Training).
  - Trỏ chéo giữa các bài dùng 3 khuôn hợp lệ: `(Xem "tên BÀI".)` · `(Xem "tên GẠCH" trong "tên BÀI".)` · `(Xem bài tập "tên" ở tab Rèn luyện.)`. Tránh dấu ngoặc đơn bên trong cụm `(Xem …)`. **Khuôn `(Xem "tên BÀI".)` giờ bấm được** — `renderKnowText()` (ngay trước `KnowCard`) dò cụm `"..."` khớp đúng `a.title` một bài đang có (bảng tra `KNOW_TITLE_TO_KEY`), biến thành `<span className="klink">` gọi `navToKnowArticle(key)`: bài đang mở (Đọc) nhận ngay qua `_knowNavListeners` (không remount), bài từ Ôn luyện ép `seg='read'` qua `_setKnowSeg` rồi `KnowledgeView` đọc `_knowNavKey` lúc mount. Cụm không khớp tiêu đề nào (tên gạch đầu dòng, tên bài tập ở tab khác) giữ nguyên chữ thường, không link.
    - ⚠️ **Cụm phải chép ĐÚNG NGUYÊN tiêu đề mới bấm được**, tên rút gọn chỉ hiện chữ thường; `do-kien-thuc.py` khớp lỏng (tiền tố, chuỗi con) nên vẫn báo sạch. Đo 05/10/2026: 153/328 cụm đang không bấm được, việc sửa nằm trong `HeThong/SO-VIEC-CHO-NGOAI-GIO.md`.
    - ⚠️ **Tiêu đề bài CẤM chứa nháy kép thẳng `"`**: bộ tách cụm cắt đôi tiêu đề ở dấu nháy nên không link nào trỏ tới bài đó được. Dùng nháy cong “ ” (đã đổi `tac_coldenemy` ngày 05/10/2026; còn 05 bài dính, ghi cùng dòng sổ trên).
    - ⚠️ **`KnowCard` mở bài TRƯỚC rồi mới cuộn** (vá 05/10/2026). Cuộn lúc bài còn gập thì khi vừa đổi mục, trang mới còn ngắn, trình duyệt kẹp vị trí cuộn rồi bỏ dở cú cuộn: từ mục Tâm lý bấm sang bài ở cuối mục Chiến thuật dừng lệch 273-647 điểm ảnh. Đo cuộn phải dùng trình duyệt chạy ngầm (Playwright); khung xem trong app khi bị ẩn chỉ vẽ 01 khung hình mỗi giây nên cuộn mượt cho số sai.
  - `KNOW_CARDS` (~4663) tự sinh thẻ ôn luyện từ mọi mục `body` — thêm bài là tab Ôn luyện tự có thẻ, không phải sửa gì.
  - **Bôi đen một đoạn trong bài → lưu thành câu Nhắc nhở** (từ 14/08/2026). `LuuQuoteBar` (ngay trước `KnowCard`) mắc một listener `selectionchange` ở `document`, `docVungChon()` chỉ nhận vùng chọn nằm trong phần tử mang `data-know-key` — hiện đánh dấu ở `.drillB` của `KnowCard` (Đọc) và thẻ lật của `KnowReview` (Ôn luyện). Câu lưu ra đi vào `nc.customcues` đúng khuôn `Cue` đang đọc, thêm trường `src` (tên bài) hiển thị nhỏ dưới thẻ.
    - **Bài `tag:'Cơ thủ'` thì nhãn câu là TÊN CƠ THỦ**, lấy qua `tenCoThu()`: ưu tiên trường `who` nếu bài có khai, không có thì cắt phần trước dấu hai chấm của `title`. ⚠️ **Routine hằng ngày viết bài mới phải giữ khuôn tiêu đề `Tên: mô tả …`**, đổi khuôn thì quote mất tên người nói mà không lỗi nào phát ra — muốn chắc thì khai thẳng `who:'Tên'` trong bài.
    - Ngưỡng chọn: `QUOTE_NGAN`=12 · `QUOTE_DAI`=500 ký tự, ngoài khoảng đó thanh không hiện (chặn cú chạm nhầm và chặn bôi cả bài). Trùng câu đã có thì báo, không lưu thêm.
    - ⛔ **Thanh đặt ở ĐỈNH màn hình (`top:0`), và KHÔNG tự ẩn khi vùng bôi đen mất** — chỉ ẩn khi bấm Lưu/Bỏ chọn hoặc sau 30 giây. Hai điều này vá cùng một cảnh trên điện thoại (Huy báo 14/08/2026, ảnh chụp Samsung): hệ điều hành dựng menu riêng (Chép · Chia sẻ · Tìm kiếm trên web) đè lên app, đáy màn hình còn thêm thanh "Nhấn để xem kết quả tìm kiếm" cùng ba nút điều hướng — thanh neo ở đáy bị che kín; mà cú chạm ra chỗ trống để dẹp menu ấy lại xoá vùng chọn, nên bản cũ (ẩn sau 600ms khi vùng chọn rỗng) làm nút biến mất đúng lúc sắp bấm được. **Trên máy tính cả hai bản đều chạy tốt, nên lỗi này chỉ lộ ra trên điện thoại thật.**
    - ⚠️ Khi đo bằng khung xem trong app, tab ở trạng thái `hidden` nên **mọi CSS animation đóng băng ở khung hình đầu** — `.quotebar` đo được `top:-55` và `.tabfade` kẹt `transform:translateY(5px)` (transform này biến `position:fixed` thành neo vào `.tabfade` chứ không neo vào màn hình). Đó là ảo ảnh của phép đo: ép `animation:none` trên cả hai rồi mới đọc `getBoundingClientRect`.
  - ⚠️ `data/knowledge.js` (178 KB) là **bản chết**, không được `index.html` hay `sw.js` nạp; đừng sửa nó, cũng đừng lấy làm chuẩn.
- Đồng bộ đám mây: `cloudInit`/`cloudPush`/`cloudApply`/`cloudSnap` (~764–791); `Settings` (~1761) chứa auth + backup.
- 9 theme qua `body.theme-*` (midnight/coffee/court/racing/neon/peach/sage/periwinkle/color) — xem skill `theme-pack`.

## Hệ giao diện (dựng lại 18/12/2026, Huy giao: *"Làm lại cho chuyên nghiệp và đẹp hơn"*)
- **Thế giới hình ảnh**: bàn bi-a dưới đèn chụp ban đêm. Nền nỉ xanh sâu, màu nhấn DUY NHẤT là vàng đồng `--gold`, vòng thở `.orb` là bi cái trắng ngà, thẻ khẩu quyết `.mqhero` có quầng đèn rọi từ mép trên + 03 hạt kim cương băng bàn ngắn ở đáy (mask SVG trong CSS). Ảnh so trước/sau: `~/Claude/CueZen-giao-dien/`.
- **Phông tự lưu ở `fonts/`** (đã cắt còn Latin + tiếng Việt bằng `pyftsubset`): Be Vietnam Pro 400/600/700 cho giao diện, Lora nghiêng cho câu khẩu quyết, câu nhắc, câu Reset (`--font-quote`). `sw.js` nạp cả 04 file vào `CORE`. ⛔ Dự phòng serif đi qua `--chu-serif`, cấm Georgia (`dung.py` chặn: georgia.ttf trên Windows thiếu dấu tiếng Việt).
- **Biến màu mỗi theme** ngoài bộ cũ: `--on-accent` (chữ trên nền `--accent`), `--seg-track`/`--seg-on` (rãnh và nút đang chọn của thanh mục con), `--shadow-pop` (bảng nổi). Bộ tối để `--shadow` gần như không bóng; chỉ 04 bộ sáng có bóng mềm. Thêm theme mới phải khai đủ các biến này, thiếu thì nút đang chọn mất nền mà không lỗi nào phát ra.
- **Biểu tượng**: thành phần `Ico` (bảng `_IC`, nét 1,8 theo `currentColor`) dùng cho nút, chip, tiêu đề, màn trống; `IcoTab` cho thanh dưới; `Logo9` là bi số 9 ở đầu trang (cùng hình `icon.svg`). ⛔ **Cấm emoji làm nút, chip, tiêu đề `.h`/`.h2`, nhãn `<label>` Cài đặt, nhãn nhóm con `label:`** (HO-SO-THIET-KE.md PHẦN V mục ii). Biểu tượng mục con tra qua `SEG_ICO[khoá mục]`, nhãn trong `SEG_DEFS` để chữ trần. Biểu tượng ngày của kế hoạch tuần vẫn lưu emoji trong `nc.weekplan` (dữ liệu cũ), nên đổi lúc vẽ qua `dayIco()`, KHÔNG đổi dữ liệu. Còn để có chủ đích: ✕ ✎ ✓ ＋ (ký tự một màu, không phải emoji), mặt cảm xúc `FEELS` ở form ghi trận.
- **Khuôn thành phần**: `.btn` có `min-height:46px`, `display:inline-flex` + `gap` (đặt `<Ico>` trước chữ là thẳng hàng), không bẻ dòng trừ `.btn.wide`; hàng nhiều nút phải `flexWrap:'wrap'` để cỡ chữ Rất lớn không tràn ngang (đã vấp ở hàng Thích · Bỏ câu · Câu khác). Thanh mục con `Seg` trải hết bề ngang, tối đa 03 nút một hàng. Chọn mục Kiến thức là lưới `.cattiles` 3×2, không còn dải chip. Thẻ bài tập để nhãn nhóm (`.catpill`) TRÊN tên bài, đứng bên trái thì tên bài vỡ 3-4 dòng.
- **Nghiệm thu giao diện**: `HeThong/do-menu-390.py NhipCo` (0 chỗ tràn) + đo tràn ngang ở 04 cỡ chữ + `kiem-cuezen.py`.
- 4 cỡ chữ qua `FONT_SIZES` + `applyFontSize()` (ngay dưới `applyTheme`), ghi vào `document.documentElement.style.fontSize`. **Không đặt class trên `body`** — `applyTheme()` gán đè nguyên `body.className` nên class cỡ chữ để ở đó sẽ bị xoá mỗi lần đổi theme. Cỡ chữ áp ngay lúc nạp mã (trước khi React vẽ) để không nháy một nhịp cỡ mặc định.

## Thư viện (đã pin version)
- react@18.2.0, react-dom@18.2.0, @supabase/supabase-js@2.45.4 (tất cả qua cdn.jsdelivr.net).

## Deploy
- Tĩnh, không CI (không có `netlify.toml` / `.github/workflows`). Remote `huyneo1101-dotcom/nhipco`; host phục vụ thẳng thư mục gốc, push `main` là cập nhật. Xem skill `deploy-static` nếu muốn nối CI/CD.

## Skills dùng chung
Repo có `.claude/skills/` (13 skill từ plugin vibe-pwa-kit): bigfile-nav, local-store, data-backup, web-push, pwa-healthcheck, scaffold-vibe-pwa, supabase-sync, deploy-static, theme-pack, lock-static-app, doc-single-file-app, smoke-test, supabase-security-audit.

## Routine tự động (LaunchAgent) — mục Kiến thức > Tâm lý > "Học từ cơ thủ đỉnh cao"
Huy chốt 08/08/2026: mỗi ngày nghiên cứu thêm cơ thủ mới, mỗi tuần rà bổ sung tin mới vào bài
sẵn có. Cả hai chạy **Sonnet** qua `claude -p` headless (rẻ), phần nghiên cứu/phán xét nội
dung giao subagent `nghien-cuu-tam-ly-co-thu` chạy **Opus** (mục 23 CLAUDE.md gốc).

| | Hằng ngày | Hằng tuần |
|---|---|---|
| LaunchAgent | `com.huy.routine-nghien-cuu-co-thu` (22:00) | `com.huy.routine-tong-hop-kien-thuc-co-thu-tuan` (CN 09:30) |
| Wrapper | `routine-nghien-cuu-co-thu.py` | `routine-tong-hop-kien-thuc-co-thu-tuan.py` |
| SKILL.md | `~/.claude/scheduled-tasks/nghien-cuu-co-thu/` | `~/.claude/scheduled-tasks/tong-hop-kien-thuc-co-thu-tuan/` |
| Việc | Viết bài `psy_pro_*` MỚI cho **01 cơ thủ** lấy từ hàng chờ | Soát các bài `psy_pro_*` đã có, bổ sung `{h,p}` nếu có tin mới thật, đáng kể |

⚠️ **Giờ chạy 22:00 và MỖI NGÀY ĐÚNG 01 BÀI do Huy chốt 06/09/2026** (*"chuyển routine kiến
thức tâm lý cơ thủ sang 10h tối hàng ngày. mỗi ngày chỉ làm 1 bài"*). Bỏ hẳn mức 03 cơ thủ/buổi
Huy siết 14/08/2026; mốc 19:00 của lần chốt ấy cũng hết hiệu lực. 22:00 vẫn dưới trần 22:30 —
phiên Claude mở cửa sổ hạn mức 5 giờ trượt, khởi 22:00 thì khép 03:00, chưa trùm mốc quét tin
04:00. Mốc gốc 07:15 bỏ vì nằm trong cửa sổ mà mốc quét tin đã mở, hai việc giành hạn mức nhau.

⚠️ **Đổi giờ thì sửa bảng `BANG_LICH` trong `HeThong/don-lich-routine.py` rồi nạp lại, đừng chỉ
sửa thẳng plist** — sửa file plist KHÔNG tự áp dụng, launchd giữ nguyên lịch cũ trong bộ nhớ
cho tới khi được nạp lại. `launchctl bootout` bị chặn ở `permissions.deny` nên gọi thẳng hàm
`nap_lai(label, đường_dẫn)` của `don-lich-routine.py` (bootout + bootstrap đi liền, đo 06/09/2026
là đường ăn). Nghiệm thu bằng `launchctl print gui/$(id -u)/<label> | grep Hour`, không tin file
plist trên đĩa.

- **Hàng chờ cơ thủ**: `co-thu-nghien-cuu-hang-cho.json` (cùng thư mục) — `hang_cho` rỗng thì
  routine tự bổ sung cơ thủ mới từ BXH công khai, không dừng. Nạp 08/08/2026: **top 50 Fargo
  Rate** (pool 9 bi, đọc từ `fargorate.com/top-ten-lists`), xếp đúng thứ tự hạng. `hang_cho`
  **luôn giữ đủ 50 người** — mỗi người rời hàng chờ thì routine nối thêm một người theo hạng
  kế tiếp. `hang_cho` là mảng **chuỗi tên thuần**, routine lấy phần tử đầu; đừng đổi sang
  object. Bảng hạng 1-60 (kèm tên đúng như FargoRate viết, quốc gia, rating) nằm ở trường
  `bang_xep_hang_fargorate.bang_hang` cùng file, dùng để tra khi tên tiếng Việt hoá không khớp
  nguồn nước ngoài. ⚠️ Trang FargoRate dựng bảng bằng JS — `WebFetch` trả khung rỗng, phải mở
  bằng trình duyệt (`preview_start` + `get_page_text`).
- **Thiếu tư liệu thì nhảy người kế tiếp, trần 04 người một buổi** (Huy chốt 08/08/2026, đổi
  hẳn cách cũ là dừng tới hôm sau). Hạng Fargo không đi kèm độ phủ truyền thông, nên nhóm hạng
  sau có thể vài người liên tiếp không có phỏng vấn tiếng Anh.
- **Nguồn tư liệu tính cả YouTube Shorts** (Huy chốt 08/08/2026) — kênh giải đấu cắt nhiều đoạn
  hỏi-đáp 30-60 giây, thường là chỗ duy nhất có lời cơ thủ ít xuất hiện truyền thông. Trích dẫn
  từ Shorts hợp lệ nhưng phải ghi rõ là Shorts kèm độ dài. Chỉ được kết luận "không đủ tư liệu"
  sau khi đi hết cả 05 đường tìm nguồn trong `agents/nghien-cuu-tam-ly-co-thu.md`.
- **Rào chắn của routine tự-làm** nằm ở mục cuối `SKILL.md`, canh bằng
  `python3 /Users/Huy/Claude/HeThong/soi-skill-tu-lam.py <SKILL.md>` (mã 0 là đủ rào). Sửa
  SKILL thì chạy lại cổng này trong cùng lượt.
- **Hồ sơ đầy đủ** (nguồn, trích dẫn nguyên văn + dịch) nằm ở file `<Tên>-tam-ly-tu-phong-van.md`
  cùng thư mục — bản tóm tắt trong `index.html` phải khớp với bản đầy đủ này khi có bổ sung.
- Điểm chèn bài mới trong `index.html`: neo `{key:'fitness', tag:'Thể lực', ...}` (chèn NGAY
  TRƯỚC nó). Bài mới đặt `tag:'Cơ thủ'` (từ 08/08/2026, KHÔNG còn `tag:'Tâm lý'`) — mục Cơ thủ
  hiển thị phẳng, không có mảng `keys:[...]` con nào cần khai thêm.
- ⛔ **Cấm bịa trích dẫn** — luật số một trong `nghien-cuu-tam-ly-co-thu.md`. Không đủ tư liệu
  công khai thật thì routine bỏ qua cơ thủ đó, ghi vào `khong_du_tu_lieu`, KHÔNG viết hồ sơ giả.

### ⛔ Phụ đề tự động không phải tiếng Anh: không dùng làm nguồn trích dẫn

Đo 14/08/2026 trên 20 video phỏng vấn cơ thủ Philippines: 12 video có mục phụ đề `fil` nhưng
chỉ **02** là nhận dạng gốc đúng tiếng Filipino, còn lại là bản dịch máy từ ngôn ngữ YouTube
nghe nhầm — video Carlo Biado trả về `lang=id&tlang=fil`, cho ra chữ vô nghĩa kiểu "nasira ang
hubbul ng sonokerep". Bản `vi` hỏng y hệt vì dịch từ chính bản sai đó. Dấu hiệu nhận ra bản
dịch máy: URL phụ đề mang tham số `tlang=`, hoặc khoá ngôn ngữ không có bản `<mã>-orig` đi kèm.

Huy chốt cùng ngày: **không đầu tư thêm vào hướng nguồn tiếng Philippines** — đã thử đường tự
nghe lại bằng `mlx_whisper` và bỏ, vì cỡ model `small` chạy 25 phút vẫn chưa xong một video
23,5 phút trên máy M1 8GB. Cơ thủ không có phỏng vấn tiếng Anh thì cứ xếp `khong_du_tu_lieu`
theo quy trình cũ, đừng dựng lại đường nghe lại.

⛔ **Phụ đề tiếng Anh cũng phải lấy khoá `en-orig`, cấm `en`** (đo 03/11/2026, kênh Bullseye
Billiards). Video có rãnh lồng tiếng tự động thì khoá `en` của yt-dlp gom bản gốc lẫn hàng chục
bản dịch máy `tlang=en` từ các rãnh lồng tiếng, rồi lấy nguồn ĐẦU: 06/08 file `.en.vtt` tải về là
bản dịch, có tập câu đảo trật tự không đọc được, có tập ra "taco" (tiếng Tây Ban Nha) thay cho
"cue". Bản dịch trôi chảy vẫn hỏng vì phần chép nguyên văn không khớp lời thật. Đúng một bản
`en.vtt` khớp từng byte với `en-orig.vtt`, nên không thể suy từ một video ra cả kênh.

## Routine bài Kiến thức khác từ video YouTube bi-a (dựng 30/11/2026)

Huy giao 30/11/2026: *"Tìm các kênh về bi a trên youtube… không phải clip trận đấu mà các clip
có thể thu thập kiến thức về bi a… Mỗi ngày tự tìm các video mới để update thêm bài. Gửi noti
qua bot zalo justus khi có bài mới."* Mỗi ngày ĐÚNG 01 bài, tag `Kiến thức khác`, key `oth_v_*`,
chèn ở CUỐI mảng `KNOWLEDGE` (neo `];` ngay trước `const IconArchive=`).

| Chặng | Ai làm | File |
|---|---|---|
| Lịch | LaunchAgent `com.huy.routine-bai-video-bi-a` 21:15 hằng ngày, bọc `caffeinate -i` | `routine-bai-video-bi-a.py` |
| 1. Quét | máy, 0 token, chạy bằng `TomTatYouTube/.venv/bin/python` | `video-kien-thuc/quet.py` |
| 2. Viết | phiên `claude -p --model opus --effort high`, KHOÁ CÔNG CỤ: chỉ đọc, chỉ ghi `video-kien-thuc/bai/**`, chỉ chạy `kiem-bai.py` | `~/.claude/scheduled-tasks/bai-video-bi-a/SKILL.md` |
| 3. Chèn | máy: kiểm lại, chèn, tăng `CACHE`, `dung.py`, `kiem-cuezen.py`, commit theo đường dẫn, đẩy `main`, chờ Pages, gửi Zalo | `video-kien-thuc/chen-bai.py` |
| Cổng | bài phải `DAT` mới vào app, gồm cả soát mùi A.I | `video-kien-thuc/kiem-bai.py` |
| Bộ ca | 31 ca · 29 bản hỏng, nạp `khoe.py` | `video-kien-thuc/test-bai-video.py --tu-kiem` |

- **Nguồn kênh**: 106 kênh nhóm `bia` của `TomTatYouTube/kenh.json` (danh sách lokidj360 đăng
  ký). `video-kien-thuc/kenh.json` khai 43 kênh `day` (dạy hoặc podcast, cộng điểm) và 29 kênh
  `bo` (chỉ phát trận, highlight, không phải bi-a), phân theo TÊN kênh, chưa đo nội dung. Thêm
  kênh ngoài danh sách đăng ký: khoá `them`.
- **Lọc clip trận đấu bằng tiêu đề**: dấu hiệu trận (vs, highlights, final, race to, chung kết…)
  mà không có từ dạy học thì bỏ; `training session` bỏ HẲN (Huy chốt 03/11/2026 với Bullseye).
  Phán xét cuối là của phiên Opus (`dung`/`bo`/`de_sau`).
- ⚠ **YouTube chặn lấy phụ đề theo địa chỉ mạng rất hay** (đo 30/11/2026 00:2x: cả
  `youtube-transcript-api` lẫn `yt-dlp` cùng `IpBlocked`/429; bản tin YouTube 19:00 bị chặn ở
  bước thử nhiều đêm). Máy xin tối đa 06 lần, bị chặn 02 lần thì thôi xin và nhặt từ **kho phụ
  đề sẵn**: 99 video Bullseye `en-orig` ở `_tam/bullseye/txt/` (88 chưa dùng). Video bị chặn
  KHÔNG bị ghi "không phụ đề", lượt sau xin lại. Kho sẵn cạn mà vẫn bị chặn thì máy báo Telegram
  và không mở phiên (0 token).
- **Tin Zalo đi hộ `justus_huy`** («Bot JustUs», CHỈ Huy nhận), không phải `vochong` (02 người).
  Link trong tin là `…/nhipco/?bai=<key>`: `App` đọc tham số `bai`, mở thẳng bài ở tab Kiến
  thức rồi gỡ tham số khỏi thanh địa chỉ. Máy chỉ gửi sau khi Pages đã phục vụ bản có bài
  (trần 06 phút), quá trần vẫn gửi kèm dòng "bản mạng chưa kịp cập nhật".
- **Sổ** `video-kien-thuc/so-video.json` (ngoài git, repo PUBLIC): `ung_vien` là kho chờ,
  `da_xu_ly` ghi mọi video đã loại hoặc đã viết, `bai_da_xu_ly[ngày]` chặn chạy hai lần một
  ngày. Lô, lời thoại, bài nháp cũng ngoài git. Bài trượt chặng 3 (file nguồn bẩn quá 60 phút,
  đẩy lỗi) thì lượt sau tự chèn lại trước khi quét.
- ⚠ **`launchd` và phiên lệnh Bash của Claude Code không có `/opt/homebrew/bin` trong PATH.** Từ
  18/12/2026 `dung.py` (hàm `tim_node`) và `kiem-cuezen.py` (hàm `_node`) tự tìm node theo PATH rồi
  tới `/opt/homebrew/bin/node`, `/usr/local/bin/node` (ca 19 của `kiem-cuezen.py`, ca 29-30 của
  `dungapp/thu_dung.py`). `chen-bai.py` vẫn tự nối PATH, giữ cũng không hại.
- ⚠ **Bản sao thử lỗi (`app_hong` trong `kiem-cuezen.py`) phải chép đủ mọi file vỏ `CORE` của `sw.js`**:
  thêm file vào `CORE` mà quên chép thì mọi bản sao bị kêu «file vỏ không có trên đĩa», ca 18 đỏ vì lý do
  sai và `--tu-kiem` trượt (vấp 18/12/2026 khi thêm `fonts/`).
- ⛔ **Bài CueZen PHẢI khử mùi A.I** (Huy chốt 30/11/2026: *"Khi viết bài cho app Cuezen phải khử mùi A.I"*). Áp cho MỌI bài Kiến thức, kể cả routine cơ thủ. Cổng máy dựng 30/11/2026, nằm trong
  `kiem-bai.py` (hàm `mui_ai`); soát riêng một bài bất kỳ (JSON bài, object `{title,intro,body}`
  hoặc `.md`): `python3 video-kien-thuc/kiem-bai.py --mui <file>`. Routine cơ thủ đã gắn lệnh này
  vào bước 3 (mục 0) của `nghien-cuu-co-thu/SKILL.md` từ 04/12/2026.
  - Mẫu lấy thẳng từ bảng của `QuanSu/khu-mui-ai.py` (bản gốc duy nhất), KHÔNG dùng điểm và
    ngưỡng 10 của file ấy: ngưỡng đo theo bài quân sự, bài CueZen chấm 117-121 mà phần lớn là
    chặn oan. Ở đây mỗi chỗ dính là một dòng LOI, không ngưỡng.
  - GIỮ (mùi thật, đo trên 03 bài 30/11): "không phải A mà B" · "chứ không phải" · "X không A,
    X B" · phủ định kép · "Điều này cho thấy" · "người tổng hợp" tự xưng · ẩn dụ tự bịa ("vế còn
    lại"). BỎ, vì chặn oan giọng dạy xưng "bạn": khẩu ngữ ("bi cái" là thuật ngữ; "rồi · thì ·
    chạy bi" đúng thể) · "cú ấy" · khuôn tự chế · ngoặc kép thẳng (trỏ chéo bắt buộc) · khuôn tổng
    quát "không A mà B" ("đánh mạnh mà cơ dừng sớm") · họ âm tiết lẻ ("làm bạn khổ", "bị hổ
    đuổi") · "vòng cung" (đường đưa cơ) · "vào tới hạng ba". Lý do từng mẫu ghi tại `LOAI_TRU`.
  - Bảng gốc bên QuanSu đổi mẫu thì khoá loại trừ hết khớp, mẫu được ÁP (cổng chặt lên chứ không
    lỏng đi); ca C22 báo khoá lệch. Không nạp được file gốc thì mọi bài bị chặn (ca C23).
  - Gốc của mùi cũ: luật 1 của SKILL từng DẠY phiên viết "Điều này cho thấy, theo nhận xét của
    người tổng hợp" để tách ý nối khỏi lời người dạy. Đã sửa luật 1 cùng ngày.
  - **Đã khử mùi cả 162 bài** (30/11/2026, commit `85b213b`, bộ đệm `nhipco-v72`): 06 trợ lý Opus
    viết lại theo khuôn `_tam/khumui/BRIEF-khu-mui.md` (Huy duyệt qua bài thử `psy_breath`), máy soát
    `_tam/khumui/soi-ban-sua.py` (giữ dữ kiện: key, số mục body, mọi con số, trỏ chéo; đếm mùi), máy
    ghép `_tam/khumui/ghep.py` thay đúng chuỗi tại chỗ và tự đổi trỏ chéo theo 121 tiêu đề mới. Đo sau
    ghép trên app: gạch dài 0 (trước 1.063) · `chứ không` 0 (156) · `thay vì` 3 (115) · `Đây là` 1 (127).
    Thư mục `_tam/` ngoài git. Từ 04/12/2026 cổng `--mui` bắt cả chữ in hoa để nhấn, câu mở `Đây là/Đây chính là`,
    `chứ không`, `thay vì`, `vd:`, `&` (trừ tên riêng hai vế viết hoa và ruột trỏ chéo), emoji ngoài nhãn nút app
    (mẫu chép từ `_tam/khumui/soi-ban-sua.py`, đặt ở `MUI_RIENG` + `mui_hoa_emoji` của `kiem-bai.py`, ca C25-C27).
    Bản gốc bài Hơi thở trượt 20 chỗ. Đo trên 169 bài đang có trong app: 02 bài còn dính thật (`oth_practice` tiêu đề có
    `thay vì`, `psy_pro_stefankasper` có `chứ không`), không chặn oan bài nào; mấy bài này chỉ rớt khi soát lại bằng `--mui`.
  - **Đã khử mùi chữ NGOÀI phần Kiến thức** (04/12/2026, bộ đệm `nhipco-v78`): câu nhắc, quy trình, lỗi, bài tập,
    tình huống, khẩu hiệu, chữ giao diện, nhãn mục, cộng 06 bài còn dính cổng. 289 chỗ sửa do 03 trợ lý Opus viết
    theo `_tam/khumui2/BRIEF.md`, máy ghép `_tam/khumui2/ghep.py`, máy đo `_tam/khumui2/do.py` (bỏ chú thích mã).
    Tên tab đổi `Tâm & Thân` ⇒ `Tâm và Thân`; tên lỗi `Cú rút (draw) kém` ⇒ `Cú trô (draw) kém`, `Safety hớ` ⇒ `Phòng thủ hớ`.
    Còn lại có chủ đích: emoji làm nhãn nút, chữ Anh `stun`, `Combo`, `Ghost` chưa có tên Việt chốt.
  - ⛔ **Chuỗi chữ là DỮ LIỆU ở 03 chỗ**: tên lỗi lưu trong `nc.matches` (mảng `mistakes` + khoá `mistakeCounts`),
    nguyên văn câu nhắc là khoá phiếu bỏ câu `nc.cuevotes`/`nc.warvotes`. Đổi chữ ở đó thì thêm cặp cũ ⇒ mới vào
    `DOI_TEN_CU` (ngay trên `store`); `store.get` tự đổi lúc đọc. Thiếu cặp thì lịch sử lỗi cũ tách thành tên lạ và
    câu đã bỏ hiện lại, không lỗi nào phát ra. Tên bài tập, nhóm lỗi, nhãn nhóm con, tag câu nhắc KHÔNG lưu (lịch sử
    tập lưu theo `key`). Đổi tên bài tập thì đổi theo cụm `(Xem bài tập "tên" …)` trong bài Kiến thức.
  - ⚠ Đổi tiêu đề bài thì phải đổi theo cả cụm `(Xem "tên GẠCH" trong "tên BÀI")`: đổi chữ tên
    mục `h` của bài đích làm `do-kien-thuc.py` báo hỏng (vấp 05 cụm lúc khử mùi, đã vá tay).
- ⛔ **Thuật ngữ bi-a Việt — Huy sửa tay 30/11/2026** trên bản Word 06 bài `oth_*` (57 chỗ sửa;
  Huy chỉ sửa 01-02 chỗ làm mẫu cho mỗi lỗi, chỗ lặp còn lại phải tự sửa theo). Gốc lỗi: luật 3
  của SKILL routine từng DẠY bản dịch sát (draw = rút, kick = thoát băng, runout = đi hết bàn,
  ball in hand = bi trong tay); đã sửa cùng ngày. Bảng đổi (cũ ⇒ mới):
  `cú rút` ⇒ cú trô · `theo cơ` ⇒ đưa cơ · `thoát băng` ⇒ a băng · `ném bi ra chạy` ⇒ rải bi ra
  dọn bàn · `đi hết bàn` ⇒ dọn bàn · `bi trong tay` ⇒ đặt bi · `bán cú` ⇒ ra phơi · `dâng bàn` ⇒
  biếu bàn · `điểm` (diamond) ⇒ chấm · `phòng bi` ⇒ quán bi-a · `đánh/hôm liên đoàn` ⇒ đánh giải
  · `ghi bi`/`đánh` (đối với thủ) ⇒ tấn công/công · `trận ở ghế`, `cách dùng ghế` ⇒ kỹ năng ngồi
  chờ · `gieo xúc xắc` ⇒ chấp nhận rủi ro · `đi cặp với` ⇒ đi kèm với · `gom lời` ⇒ tổng hợp lời
  của · `cộng vài ý` ⇒ cộng thêm vài ý · `mất giải` ⇒ thua · `các tay chuyên nghiệp` ⇒ các cơ thủ
  · `One Pocket` trần ⇒ bộ môn One Pocket · `hôm nay… hôm nay… hôm nay` ⇒ hôm nay… hôm sau… hôm
  sau nữa. Cắt: vế dẫn không mang tin ("dạy ở những nơi rất xa nhau nhưng"), mốc thời gian chen
  giữa câu ("giữa thập niên 1990"), chú thích nguồn lẻ cùng một người trong một đoạn ⇒ gom MỘT chú
  thích cuối đoạn. Chưa giải được chắc (đọc lại bản Huy lưu): `cú vung`/`lui` ở bài Cú đánh
  (Huy gõ "ra ngọn", "gậy lại"), `bi đánh dấu`, `đánh bi tản mạn hàng giờ`.
  - Máy canh: `THUAT_NGU` trong `kiem-bai.py` (nhãn `[thuật ngữ bi-a]`, ca C24). `chạy bi` KHÔNG
    nạp máy vì Huy để nguyên ở câu One Pocket; `cú vung` chưa nạp vì chưa chắc từ thay.
  - App đang có: 07 cụm `theo cơ` · `cú rút` · `phòng bi` · `thoát băng` · `bi trong tay` · `đi hết
    bàn` · `ném bi ra chạy` đều về 0 (đo 30/11/2026 sau commit `85b213b`; trước đó 22 · 20 · 14 · 5 ·
    5 · 5 · 3). Thêm theo cùng lượt: `vào bộ` ⇒ vào tư thế · `đưa cơ mấy nhịp` (nhấp thử) ⇒ nhấp cơ,
    để `đưa cơ` chỉ còn nghĩa theo hết cú · `race to N` ⇒ chạm N. Chưa có từ thay: `cú theo`.
  - Bản giải mã chỗ Huy sửa (file trên đĩa chưa được Huy bấm lưu, đọc từ thư mục tự lưu của
    ONLYOFFICE): `/Users/Huy/Claude/CueZen-soi-mui/cho-huy-sua-giai-ma.txt`.
- Chi phí: phiên Opus đọc 01-03 phần đầu lời thoại + 01 lời thoại đầy đủ (podcast dài nhất
  ~60.000 ký tự), trả bằng hạn mức gói Claude của ví routine. Đo lượt đầu 30/11/2026 00:50 (nhật ký `routine-claude-headless`): **363 nghìn token quy đổi**, phiên ~15 phút, bài `oth_v_choke_easy` qua cổng ngay vòng đầu; so với routine cơ thủ 8,4 triệu mỗi lượt thì rẻ hơn ~23 lần.
