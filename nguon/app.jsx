
const {useState,useEffect,useRef,useCallback,useMemo} = React;
// State gắn với localStorage: trả về [giá trị, lưu]. `lưu` nhận giá trị hoặc hàm cập nhật,
// ghi vào store ngay trong updater nên chạm nhanh liên tiếp không mất dữ liệu.
function usePersist(key, def){
  const [val,setVal]=useState(()=>store.get(key,def));
  const save=(v)=>{ setVal(prev=>{ const nv=(typeof v==='function')?v(prev):v; store.set(key,nv); return nv; }); };
  return [val, save];
}

/* ---------- Đồng bộ đám mây (Supabase) ---------- */
const SB_URL='https://ltmlueqkajqmduoqghdf.supabase.co';
const SB_KEY='sb_publishable_74Lm6cc0CkoOOzy3A4IRrQ_BX0jHQcg';
let sbc=null; try{ if(window.supabase&&window.supabase.createClient) sbc=window.supabase.createClient(SB_URL,SB_KEY,{auth:{persistSession:true,autoRefreshToken:true}}); }catch(e){}
const SB_OK=!!sbc;
let cloudUser=null, cloudStatus='off';
const cloudSubs=[];
const onCloud=(f)=>{ cloudSubs.push(f); return ()=>{ const i=cloudSubs.indexOf(f); if(i>=0) cloudSubs.splice(i,1); }; };
const cloudNotify=()=>cloudSubs.forEach(f=>{ try{f();}catch(e){} });
const setStatus=(s)=>{ cloudStatus=s; cloudNotify(); };
const getCloudUser=()=>cloudUser, getCloudStatus=()=>cloudStatus;
const SYNC_KEYS=['nc.theme','nc.fontsize','nc.taborder','nc.segorder','nc.breath','nc.bpm','nc.metroSound','nc.shotTotal','nc.shotPhases','nc.routine',
  'nc.matches','nc.mistakes','nc.positions','nc.music','nc.musicMatch','nc.tips','nc.warvotes','nc.cuevotes','nc.customcues','nc.mindsetquotes',
  'nc.plans','nc.customDrills','nc.customProblems','nc.hiddenDrills','nc.hiddenProblems','nc.weakHidden',
  'nc.ghostTypes','nc.training','nc.ghost','nc.liveTally','nc.customMistakes','nc.knowrev','nc.weekplan','nc.knowarchive','nc.knowpin','nc.knowfav','nc.readtable'];
// Nguồn duy nhất cho danh sách key. PREF = cài đặt/giao diện (giữ khi xoá dữ liệu);
// DATA = dữ liệu người dùng (trận, thế bi, lỗi, tập luyện...) + vài key ngày-cục-bộ không đồng bộ.
const PREF_KEYS=['nc.theme','nc.fontsize','nc.taborder','nc.segorder','nc.breath','nc.bpm','nc.metroSound','nc.shotTotal','nc.shotPhases','nc.routine','nc.music','nc.musicMatch'];
const DATA_KEYS=SYNC_KEYS.filter(k=>!PREF_KEYS.includes(k)).concat(['nc.planAdd','nc.planHidden']);
const cloudSnap=()=>{ const d={}; SYNC_KEYS.forEach(k=>{ const v=localStorage.getItem(k); if(v!=null) d[k]=v; }); return d; };
const cloudApply=(data)=>{ if(!data) return; Object.keys(data).forEach(k=>{ if(k.indexOf('nc.')===0 && k!=='nc._syncAt'){ const v=data[k]; try{ localStorage.setItem(k, typeof v==='string'?v:JSON.stringify(v)); }catch(e){} } }); };
const cloudHasLocal=()=>['nc.matches','nc.training','nc.ghost','nc.positions','nc.mistakes','nc.plans','nc.customDrills','nc.customProblems','nc.tips'].some(k=>{ try{ const v=JSON.parse(localStorage.getItem(k)||'null'); return v && (Array.isArray(v)? v.length : Object.keys(v).length); }catch(e){ return false; } });
let pushT=null;
const schedulePush=()=>{ if(!sbc||!cloudUser) return; setStatus('syncing'); clearTimeout(pushT); pushT=setTimeout(cloudPush,1500); };
async function cloudPush(){ if(!sbc||!cloudUser) return; try{ const at=new Date().toISOString();
  const {error}=await sbc.from('nhipco_state').upsert({user_id:cloudUser.id,data:cloudSnap(),updated_at:at});
  if(error) throw error; localStorage.setItem('nc._syncAt',at); setStatus('synced'); }catch(e){ setStatus('error'); } }
async function cloudRow(){ if(!sbc||!cloudUser) return null; try{ const {data,error}=await sbc.from('nhipco_state').select('data,updated_at').eq('user_id',cloudUser.id).maybeSingle(); if(error) throw error; return data; }catch(e){ return null; } }
async function cloudPullOnMount(){ setStatus('syncing'); const row=await cloudRow();
  if(!row){ if(cloudHasLocal()) await cloudPush(); else setStatus('synced'); return; }
  const remoteHas=row.data && Object.keys(row.data).length;
  if(remoteHas && row.updated_at!==localStorage.getItem('nc._syncAt')){ cloudApply(row.data); localStorage.setItem('nc._syncAt',row.updated_at); location.reload(); return; }
  if(!remoteHas && cloudHasLocal()) await cloudPush(); else setStatus('synced'); }
async function cloudFreshLogin(){ setStatus('syncing'); const row=await cloudRow();
  const remoteHas=row && row.data && Object.keys(row.data).length;
  if(remoteHas && cloudHasLocal() && row.updated_at!==localStorage.getItem('nc._syncAt')){
    if(window.confirm('Tài khoản này đã có dữ liệu trên mây.\n\nOK = tải về (ghi đè máy này).\nCancel = đẩy dữ liệu máy này lên mây.')){ cloudApply(row.data); localStorage.setItem('nc._syncAt',row.updated_at); location.reload(); }
    else { await cloudPush(); }
  } else if(remoteHas){ cloudApply(row.data); localStorage.setItem('nc._syncAt',row.updated_at); location.reload(); }
  else { await cloudPush(); } }
async function cloudPullManual(){ setStatus('syncing'); const row=await cloudRow();
  if(row && row.data && Object.keys(row.data).length){ cloudApply(row.data); localStorage.setItem('nc._syncAt',row.updated_at); location.reload(); }
  else { setStatus('synced'); window.alert('Trên mây chưa có dữ liệu.'); } }
async function cloudSignIn(email,pass){ const {data,error}=await sbc.auth.signInWithPassword({email,password:pass}); if(error) throw error; return data; }
async function cloudSignUp(email,pass){ const {data,error}=await sbc.auth.signUp({email,password:pass}); if(error) throw error; return data; }
async function cloudChangePassword(newPass){ const {data,error}=await sbc.auth.updateUser({password:newPass}); if(error) throw error; return data; }
async function cloudSignOut(){ try{ await sbc.auth.signOut(); }catch(e){} localStorage.removeItem('nc._syncAt'); }
function cloudInit(){ if(!sbc) return;
  sbc.auth.getSession().then(({data})=>{ cloudUser=data.session?data.session.user:null; cloudNotify(); if(cloudUser){ cloudPullOnMount(); } });
  sbc.auth.onAuthStateChange((ev,session)=>{ cloudUser=session?session.user:null; if(!cloudUser) setStatus('off'); cloudNotify(); }); }

/* ---------- store ---------- */
const DOI_TEN_CU={"Đẩy cơ thẳng và giữ cơ sau khi bắn — đừng giật tay.": "Đẩy cơ thẳng và giữ cơ sau khi bắn, đừng giật tay.", "Lặp đúng routine mỗi cú — ổn định hơn là xuất thần.": "Mỗi cú lặp đúng quy trình (routine). Ổn định quý hơn xuất thần.", "Cú cuối: mắt dán vào bi mục tiêu, không nhìn theo cơ.": "Cú cuối: mắt dán vào bi mục tiêu, không nhìn theo đầu cơ.", "Nghĩ trước 2–3 bi, đừng chỉ nhìn bi trước mặt.": "Nghĩ trước 2-3 bi, đừng chỉ nhìn bi trước mặt.", "Một cú safety hay đáng giá bằng một cú ăn đẹp.": "Một cú phòng thủ (safety) hay đáng giá bằng một cú ăn đẹp.", "Đưa cơ đều như con lắc — không nhanh dần, không giật.": "Đưa cơ đều như con lắc, không nhanh dần, không giật.", "Phân vân về lực? Chọn nhẹ hơn — dễ kiểm soát vị trí hơn.": "Phân vân về lực? Chọn nhẹ hơn, dễ kiểm soát vị trí hơn.", "Cả trận chỉ là chuỗi từng-cú-một. Thắng cú này trước đã.": "Cả trận chỉ là chuỗi từng cú một. Thắng cú này trước đã.", "Sợ trượt làm tay cứng. Đánh để ăn, không phải để khỏi hỏng.": "Sợ trượt làm tay cứng. Đánh để ăn, đừng đánh để khỏi hỏng.", "Chọn cú thắng nhiều ván nhất, không phải cú trông oách nhất.": "Chọn cú thắng nhiều ván nhất, đừng chọn cú trông đẹp mắt nhất.", "Ra bi cho góc dễ của cú SAU, đừng chỉ lo cú trước mặt.": "Ra bi cho góc dễ của cú sau, đừng chỉ lo cú trước mặt.", "Vị trí \"tạm đẹp\" chắc ăn hơn vị trí \"hoàn hảo\" mà liều.": "Vị trí “tạm đẹp” chắc ăn hơn vị trí “hoàn hảo” mà liều.", "Quyết định xong hết rồi mới cúi — cúi xuống là chỉ việc bắn.": "Quyết định xong hết rồi mới cúi. Cúi xuống là chỉ việc bắn.", "Phá kiểm soát được hơn phá thật mạnh cầu may.": "Phá có kiểm soát đáng hơn phá thật mạnh cầu may.", "Đủ lực tới vị trí là được — thừa lực là mất bi cái.": "Đủ lực tới vị trí là được, thừa lực là mất bi cái.", "100% công lực = không cú nào hời hợt, không phải gồng 100% sức.": "100% công lực nghĩa là không cú nào hời hợt, không phải gồng 100% sức.", "Lỗ – vùng bi cái – lực – đầu cơ – nhịp. Ngoài 5 thứ đó: bỏ.": "Lỗ, vùng bi cái, lực, đầu cơ, nhịp. Ngoài 5 thứ đó thì bỏ.", "Điều bi về VÙNG đánh được là đủ — đừng ép về một chấm nhỏ.": "Điều bi về vùng đánh được là đủ, đừng ép về một chấm nhỏ.", "Đứng bi → cu lê nhẹ → trô ngắn. Xoáy mạnh, nhiều băng là lựa chọn cuối.": "Ưu tiên đứng bi, rồi cu lê nhẹ, rồi trô ngắn. Xoáy mạnh, nhiều băng là lựa chọn cuối.", "Cái làm bạn mệt không phải cú khó — là đứng phân vân quá lâu.": "Bạn mệt vì đứng phân vân quá lâu, ít khi vì cú khó.", "Chưa thấy đường chạy tới bi cuối thì CHƯA cúi xuống.": "Chưa thấy đường chạy tới bi cuối thì chưa cúi xuống.", "Lập xong thứ tự cả bàn + đường bi cái, rồi mới chạm bi.": "Lập xong thứ tự cả bàn và đường bi cái, rồi mới chạm bi.", "Ra zone": "Ra vùng", "Điều bi cái về VÙNG đánh được bi kế — không cần đúng một điểm.": "Điều bi cái về vùng đánh được bi kế, không cần đúng một điểm.", "Kỹ thuật & tư thế": "Kỹ thuật và tư thế", "Ngắm & nhắm": "Ngắm và nhắm", "Cú rút (draw) kém": "Cú trô (draw) kém", "Lực & vị trí bi cái": "Lực và vị trí bi cái", "Tư duy & chọn cú": "Tư duy và chọn cú", "Đánh thấp dưới tâm, cơ ngang, đưa cơ trọn — \"xuyên qua\" bi cái.": "Đánh thấp dưới tâm, cơ ngang, đưa cơ trọn, “xuyên qua” bi cái.", "Vào bàn là để THẮNG — không phải để hy vọng.": "Vào bàn là để thắng, không phải để hy vọng.", "Không có cú may rủi — chỉ có chuẩn bị gặp cơ hội.": "Không có cú may rủi, chỉ có chuẩn bị gặp cơ hội.", "Đầu lạnh, tim nóng — đó là cách thắng.": "Đầu lạnh, tim nóng: đó là cách thắng.", "Người giỏi không đợi cảm hứng — họ dựa vào thói quen.": "Người giỏi không đợi cảm hứng, họ dựa vào thói quen.", "Tự tin không phải là không run — là run mà vẫn bắn chuẩn.": "Tự tin không phải là không run, mà là run vẫn bắn chuẩn.", "Đừng đánh nhanh hơn — hãy đánh chắc hơn.": "Đừng đánh nhanh hơn, hãy đánh chắc hơn.", "Làm chủ bi cái là làm chủ ván cờ.": "Làm chủ bi cái là làm chủ ván đấu.", "Bình tĩnh không phải bẩm sinh — là chọn lựa từng cú.": "Bình tĩnh không phải bẩm sinh, mà là chọn lựa từng cú.", "Khó khăn là bộ lọc — nó loại người vội vàng.": "Khó khăn là bộ lọc, loại bỏ người vội vàng.", "Một safety đúng lúc đáng giá bằng ba cú ăn.": "Một cú phòng thủ đúng lúc đáng giá bằng ba cú ăn.", "Safety hớ": "Phòng thủ hớ"};
// Chữ đã khử mùi 04/12/2026: tên lỗi trong lịch sử trận và phiếu bỏ câu nhắc lưu theo chữ cũ, đổi sang chữ mới lúc đọc.
const doiTenCu=(x)=> (typeof x==='string' && DOI_TEN_CU[x]) || x;
const chuyenDuLieuCu=(k,v)=>{ try{
  if(k==='nc.matches' && Array.isArray(v)) return v.map(m=>{ if(!m||!Array.isArray(m.mistakes)) return m; const mc={}; Object.keys(m.mistakeCounts||{}).forEach(x=>{ mc[doiTenCu(x)]=m.mistakeCounts[x]; }); return {...m, mistakes:m.mistakes.map(doiTenCu), ...(m.mistakeCounts?{mistakeCounts:mc}:{})}; });
  if((k==='nc.cuevotes'||k==='nc.warvotes') && v && typeof v==='object' && !Array.isArray(v)){ const o={}; Object.keys(v).forEach(x=>{ o[doiTenCu(x)]=v[x]; }); return o; }
}catch(e){} return v; };
const mem={};
const store={
  get(k,d){ try{const v=localStorage.getItem(k);return v==null?d:chuyenDuLieuCu(k,JSON.parse(v));}catch(e){return k in mem?mem[k]:d;} },
  set(k,v){ try{localStorage.setItem(k,JSON.stringify(v));}catch(e){mem[k]=v;} if(k.indexOf('nc.')===0 && k!=='nc._syncAt') schedulePush(); }
};

const THEMES=[
  {key:'felt',     name:'Dạ xanh',  c:'#0d2b22', g:'#f4c95d'},
  {key:'midnight', name:'Đêm xanh', c:'#0e1530', g:'#9db4ff'},
  {key:'coffee',   name:'Cà phê',   c:'#231811', g:'#e6a44e'},
  {key:'court',    name:'Sáng',     c:'#e3ede8', g:'#0f9d6b'},
  {key:'racing',     name:'Đỏ đua',        c:'#161311', g:'#ff8a5b'},
  {key:'neon',       name:'Lục dạ quang',  c:'#0c1408', g:'#b6ff5a'},
  {key:'peach',      name:'Đào',           c:'#fff1ea', g:'#e2733e'},
  {key:'sage',       name:'Cỏ xanh',       c:'#eef6ee', g:'#4f9d52'},
  {key:'periwinkle', name:'Tử đinh hương', c:'#eef0fc', g:'#4f5fd6'},
];
function applyTheme(k){ document.body.className = k==='felt' ? '' : 'theme-'+k; store.set('nc.theme',k); }

// Cỡ chữ: mọi cỡ chữ trong CSS và style inline đều viết bằng rem, nên chỉ cần đổi
// font-size của <html> là cả app to/nhỏ theo. Ghi vào style của <html> chứ không đặt
// class trên body — applyTheme() ghi đè nguyên body.className nên class ở đó sẽ mất.
const FONT_SIZES=[
  {key:'s',  name:'Nhỏ',     px:14, vd:'A'},
  {key:'m',  name:'Vừa',     px:16, vd:'A'},
  {key:'l',  name:'Lớn',     px:18, vd:'A'},
  {key:'xl', name:'Rất lớn', px:20, vd:'A'},
];
const FS_MAC_DINH='m';
function fsPx(k){ const f=FONT_SIZES.find(x=>x.key===k); return (f||FONT_SIZES[1]).px; }
function applyFontSize(k){ document.documentElement.style.fontSize=fsPx(k)+'px'; store.set('nc.fontsize',k); }
// Áp ngay lúc nạp mã, trước khi React vẽ — tránh nháy một nhịp cỡ chữ mặc định.
try{ document.documentElement.style.fontSize=fsPx(store.get('nc.fontsize',FS_MAC_DINH))+'px'; }catch(e){}

const DEFAULT_ROUTINE=[
  {t:'Đọc bàn',        s:'Bi nào dễ? Có chùm bi cần phá không?'},
  {t:'Chọn lỗ và bi kế',s:'Đánh bi này để mở đường cho bi sau'},
  {t:'Ngắm đường cơ',  s:'Tâm bi → điểm chạm → lỗ, một đường thẳng'},
  {t:'Tì tay và nhắm',  s:'Vào thế vững, mắt ở điểm chạm'},
  {t:'Đưa cơ thử',     s:'2-3 nhịp nhẹ, thả lỏng cổ tay'},
  {t:'Bắn dứt khoát',  s:'Nhìn bi mục tiêu, đẩy thẳng, giữ cơ'},
];

const CUES=[
  {tag:'Tập trung', t:'Chỉ nghĩ về cú đánh này. Tỉ số để sau.'},
  {tag:'Bình tĩnh', t:'Thua 1 cú không thua cả ván. Thở ra, làm lại.'},
  {tag:'Nhịp độ',   t:'Đừng vội theo nhịp đối thủ. Đánh theo nhịp của bạn.'},
  {tag:'Kỹ thuật',  t:'Đẩy cơ thẳng và giữ cơ sau khi bắn, đừng giật tay.'},
  {tag:'Chiến thuật',t:'Không có cú dễ? Đánh phòng thủ, giấu bi cái.'},
  {tag:'Tự tin',    t:'Bạn đã đánh cú này hàng trăm lần. Tin vào tay mình.'},
  {tag:'Quan sát',  t:'Đối thủ hay để bi ở đâu? Học đường ra bi của họ.'},
  {tag:'Vị trí',    t:'Bi cái đi đâu sau cú này? Đánh để bi cái nằm đẹp.'},
  {tag:'Kiểm soát', t:'Mạnh tay thường hỏng vị trí. Đủ lực là được.'},
  {tag:'Hiện tại',  t:'Bỏ qua cú trước. Bàn lúc này mới quan trọng.'},
  {tag:'Thói quen', t:'Mỗi cú lặp đúng quy trình (routine). Ổn định quý hơn xuất thần.'},
  {tag:'Mắt',       t:'Cú cuối: mắt dán vào bi mục tiêu, không nhìn theo đầu cơ.'},
  {tag:'Hơi thở',   t:'Trước cú khó, hít sâu một hơi rồi mới cúi xuống bàn.'},
  {tag:'Buông bỏ',  t:'Đánh hỏng thì quên ngay. Tiếc nuối làm hỏng cú tiếp theo.'},
  {tag:'Kế hoạch',  t:'Nghĩ trước 2-3 bi, đừng chỉ nhìn bi trước mặt.'},
  {tag:'An toàn',   t:'Khi đang dẫn điểm, chắc chắn quan trọng hơn liều lĩnh.'},
  {tag:'Tốc độ',    t:'Đi chậm lại. Người giỏi không bao giờ vội cúi xuống bàn.'},
  {tag:'Hình dung', t:'Thấy rõ bi cái dừng ở đâu trước khi bạn bắn.'},
  {tag:'Tư thế',    t:'Chân vững, thân yên. Chỉ có tay sau chuyển động.'},
  {tag:'Bản lĩnh',  t:'Ai bình tĩnh hơn người đó thắng. Hãy là người đó.'},
  {tag:'Khởi động', t:'Vài cú đầu cứ đánh chắc để lấy cảm giác cơ.'},
  {tag:'Đọc bàn',   t:'Xử lý bi khó khi nó còn dễ, đừng để dồn về cuối ván.'},
  {tag:'Dứt khoát', t:'Chọn cú rồi thì cam kết. Lưỡng lự là trượt.'},
  {tag:'Kiên nhẫn', t:'Không phải cú nào cũng phải ăn. Chờ cơ hội của mình.'},
  {tag:'Thả lỏng',  t:'Tay run? Thở ra dài, hạ vai xuống, rồi mới đánh.'},
  {tag:'Tĩnh lặng', t:'Tắt tiếng ồn xung quanh. Chỉ còn bạn và đường cơ.'},
  {tag:'Phòng thủ', t:'Một cú phòng thủ (safety) hay đáng giá bằng một cú ăn đẹp.'},
  {tag:'Tôn trọng', t:'Coi nhẹ cú dễ là lúc dễ trượt nhất. Cú nào cũng nghiêm túc.'},
  {tag:'Nhịp tay',  t:'Đưa cơ đều như con lắc, không nhanh dần, không giật.'},
  {tag:'Cam kết',   t:'Đã cúi xuống là bắn. Còn nghi ngờ thì đứng dậy, tính lại.'},
  {tag:'Đơn giản',  t:'Trong các cú cùng ăn được, chọn cú đơn giản nhất.'},
  {tag:'Lực nhẹ',   t:'Phân vân về lực? Chọn nhẹ hơn, dễ kiểm soát vị trí hơn.'},
  {tag:'Trung tâm', t:'Không cần xoáy thì đánh tâm bi. Xoáy thừa là rủi ro thừa.'},
  {tag:'Chấp nhận', t:'Bàn xấu là một phần cuộc chơi. Chơi tốt ván bài mình được chia.'},
  {tag:'Một cú',    t:'Cả trận chỉ là chuỗi từng cú một. Thắng cú này trước đã.'},
  {tag:'Không sợ',  t:'Sợ trượt làm tay cứng. Đánh để ăn, đừng đánh để khỏi hỏng.'},
  {tag:'Khôn ngoan',t:'Thấy cú liều hấp dẫn? Hỏi: an toàn có khôn hơn không?'},
  {tag:'Làm lại',   t:'Sau lỗi: hai hơi thở, đứng thẳng, coi như cú đầu tiên.'},
  {tag:'Kết thúc',  t:'Có cơ hội dọn bàn thì đừng nương tay. Kết liễu gọn.'},
  {tag:'Xác suất',  t:'Chọn cú thắng nhiều ván nhất, đừng chọn cú trông đẹp mắt nhất.'},
  {tag:'Điểm chạm', t:'Cú cuối khoá mắt vào điểm chạm, đừng liếc về phía lỗ.'},
  {tag:'Ra bi',     t:'Ra bi cho góc dễ của cú sau, đừng chỉ lo cú trước mặt.'},
  {tag:'Đủ dùng',   t:'Vị trí “tạm đẹp” chắc ăn hơn vị trí “hoàn hảo” mà liều.'},
  {tag:'Trước khi cúi',t:'Quyết định xong hết rồi mới cúi. Cúi xuống là chỉ việc bắn.'},
  {tag:'Không gồng',t:'Nắm cơ nhẹ như cầm quả trứng. Gồng tay là chệch hướng.'},
  {tag:'Theo hết cú',t:'Giữ đầu cơ đi theo bi thêm một nhịp sau khi chạm.'},
  {tag:'Chân đế',   t:'Trọng tâm vững trước, tay sau mới ổn định được.'},
  {tag:'Một mục tiêu',t:'Mỗi cú chỉ một việc: đưa cơ thẳng qua điểm ngắm.'},
  {tag:'Chậm mà chắc',t:'Rút cơ chậm, dừng một nhịp ở sau, rồi mới đẩy đi.'},
  {tag:'Đừng tham', t:'Không phải bi nào cũng ăn được. Bỏ đúng lúc là khôn.'},
  {tag:'Giải sớm',  t:'Nhìn cả cụm: đâu là bi khó nhất? Xử lý nó khi còn dễ.'},
  {tag:'Không đổi ý',t:'Đổi phương án giữa lúc cúi là nguồn gốc của cú trượt.'},
  {tag:'Hít, thở, bắn',t:'Hít vào khi ngắm, thở nhẹ ra, rồi mới đưa cơ cú cuối.'},
  {tag:'Kệ xung quanh',t:'Không ai đánh thay bạn. Chỉ còn bạn và bi cái.'},
  {tag:'Đường ngắn',t:'Bi cái đi càng ít càng ít sai. Ưu tiên ra bi ngắn.'},
  {tag:'Đầu ván',   t:'Phá có kiểm soát đáng hơn phá thật mạnh cầu may.'},
  {tag:'Giữ lực',   t:'Đủ lực tới vị trí là được, thừa lực là mất bi cái.'},
  {tag:'Lạnh lùng', t:'Dẫn điểm thì càng phải chắc tay, đừng lơi ra vì tự mãn.'},
  {tag:'Nghỉ mắt',  t:'Giữa các cú, rời mắt khỏi bàn vài giây cho đỡ mỏi.'},
  {tag:'Công lực',  t:'100% công lực nghĩa là không cú nào hời hợt, không phải gồng 100% sức.'},
  {tag:'5 thứ',     t:'Lỗ, vùng bi cái, lực, đầu cơ, nhịp. Ngoài 5 thứ đó thì bỏ.'},
  {tag:'Chuẩn tự đặt',t:'Đừng chờ sắp thua mới nghiêm túc. Cú dễ cũng xây bản lĩnh.'},
  {tag:'Vùng, không điểm',t:'Điều bi về vùng đánh được là đủ, đừng ép về một chấm nhỏ.'},
  {tag:'Đường rẻ',  t:'Ưu tiên đứng bi, rồi cu lê nhẹ, rồi trô ngắn. Xoáy mạnh, nhiều băng là lựa chọn cuối.'},
  {tag:'Quyết nhanh',t:'Bạn mệt vì đứng phân vân quá lâu, ít khi vì cú khó.'},
  {tag:'Lạnh và lì', t:'Ít nói. Ít phản ứng. Quyết rõ. Ra ngọn dứt khoát. Đánh xong buông.'},
  {tag:'Bản đồ',    t:'Chưa thấy đường chạy tới bi cuối thì chưa cúi xuống.'},
  {tag:'Đọc trước', t:'Lập xong thứ tự cả bàn và đường bi cái, rồi mới chạm bi.'},
  {tag:'Nghĩ ngược',t:'Bắt đầu từ bi cuối: cần đứng đâu để ăn nó? Lần ngược về hiện tại.'},
  {tag:'Ra vùng',   t:'Điều bi cái về vùng đánh được bi kế, không cần đúng một điểm.'},
];

const GAMES=['9-bi','10-bi'];
// Lỗi gom sẵn theo nhóm; MISTAKES suy ra từ đây (một nguồn duy nhất)
const MISTAKE_CATS=[
  {t:'Kỹ thuật và tư thế', items:['Đẩy cơ lệch','Đưa cơ không thẳng','Giật tay khi bắn','Nhổm người sớm','Cầm cơ quá chặt','Thế đứng chưa vững','Mắt rời điểm chạm']},
  {t:'Ngắm và nhắm',       items:['Ngắm sai điểm chạm','Sai góc cắt','Bù văng sai']},
  {t:'Cú bắn còn kém',    items:['Cú thẳng dài hỏng','Cắt mỏng hỏng','Căn băng kém','Cú phá kém','Cú trô (draw) kém','Cú lê kém','Bắn lỗ xa kém','Cú combo/chùm kém']},
  {t:'Lực và vị trí bi cái',items:['Lực quá mạnh','Lực quá nhẹ','Mất vị trí bi cái','Chết cái','Bi cái đi quá đường','Không tính đường ra bi']},
  {t:'Tư duy và chọn cú',  items:['Bỏ lỡ cú dễ','Tính sai đường bi','Đọc bàn sai','Phá cụm sai thời điểm']},
  {t:'Chiến thuật',       items:['Thiếu phòng thủ','Phòng thủ hớ','Phá bi kém','Không khoá bi']},
  {t:'Tâm lý',            items:['Nóng vội','Mất tập trung','Thiếu kiên nhẫn','Run tay khi căng','Mất bình tĩnh sau lỗi']},
];
const MISTAKES=MISTAKE_CATS.reduce((a,c)=>a.concat(c.items),[]);
const mistakeCat=(m)=>{ const c=MISTAKE_CATS.find(c=>c.items.includes(m)); return c? c.t : classifyMistake(m); };
// Bỏ dấu tiếng Việt + thường hoá, để dò từ khoá trong ghi chú dù viết có/không dấu
const normVN=(s)=> (s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/đ/g,'d');
// Từ khoá (không dấu) → lỗi; quét ghi chú để tự tổng hợp lỗi từ văn bản
const MISTAKE_KW={
  'Đẩy cơ lệch':['day co lech','lech co','co lech','danh lech','dam bi'],
  'Đưa cơ không thẳng':['dua co khong thang','co khong thang','co bi run','dua co run'],
  'Giật tay khi bắn':['giat tay','giat co','bi giat','giut tay'],
  'Nhổm người sớm':['nhom nguoi','nhom dau','nhac dau','ngang dau','dung len som','ngoc dau'],
  'Cầm cơ quá chặt':['cam co chat','siet co','ghi co chat','bop co'],
  'Thế đứng chưa vững':['the dung','tu the','dung khong vung','chan khong vung','dung chua chuan'],
  'Mắt rời điểm chạm':['mat roi','nhin theo co','khong nhin diem cham','roi mat'],
  'Ngắm sai điểm chạm':['ngam sai','sai diem cham','ngam le','nham sai'],
  'Sai góc cắt':['sai goc cat','goc cat sai','cat sai goc'],
  'Bù văng sai':['bu vang','throw','bu xoay','xoay sai','tinh xoay sai','vang bi'],
  'Cú thẳng dài hỏng':['cu thang dai','thang dai','thang xa hong'],
  'Cắt mỏng hỏng':['cat mong','cu cat mong','mong hong','cat le'],
  'Căn băng kém':['can bang','cu bang','bank','danh bang','bi bang'],
  'Cú phá kém':['cu de','cu phe','phe bi','dat bi','cu pha kem'],
  'Cú trô (draw) kém':['rut bi','cu rut','draw','keo bi ve','danh thap'],
  'Cú lê kém':['le bi','cu le','theo bi','follow','cu theo','danh cao'],
  'Bắn lỗ xa kém':['lo xa','cu xa','bi xa lo','vao lo xa','ban lo xa'],
  'Cú combo/chùm kém':['combo','chum bi','cu chum','an doi'],
  'Lực quá mạnh':['qua manh','manh tay','luc manh','danh manh','manh qua'],
  'Lực quá nhẹ':['qua nhe','nhe tay','luc nhe','danh nhe','thieu luc','nhe qua'],
  'Mất vị trí bi cái':['mat vi tri','sai vi tri','vi tri bi cai','position','ra bi xau','khong ra duoc bi','dieu bi loi','dieu bi sai'],
  'Chết cái':['chet cai','bi cai lui','lui lo','scratch','bi cai vao lo','loi bi cai'],
  'Bi cái đi quá đường':['di qua duong','bi cai qua','qua da','di qua tay','luot qua'],
  'Không tính đường ra bi':['khong tinh duong','duong ra bi','khong nghi ra bi','khong tinh ra bi'],
  'Bỏ lỡ cú dễ':['bo lo','cu de','truot cu de','miss de','hong cu de'],
  'Tính sai đường bi':['tinh sai duong','sai duong bi','tinh duong sai'],
  'Đọc bàn sai':['doc ban sai','khong doc ban','ke hoach ban sai','khong co ke hoach'],
  'Phá cụm sai thời điểm':['pha cum','cum bi','tach cum','xu ly cum'],
  'Thiếu phòng thủ':['phong thu','safety','thieu safety','khong phong thu','khong danh safe'],
  'Phòng thủ hớ':['safety ho','phong thu ho','de mo','safe ho'],
  'Phá bi kém':['pha bi','pha phom','break','pha khong tot'],
  'Không khoá bi':['khoa bi','khong khoa','che bi doi thu'],
  'Nóng vội':['nong voi','voi vang','hap tap','danh nhanh','voi'],
  'Mất tập trung':['mat tap trung','lo dang','khong tap trung','xao nhang','phan tam'],
  'Thiếu kiên nhẫn':['thieu kien nhan','khong kien nhan','sot ruot','khong cho'],
  'Run tay khi căng':['run tay','tay run','cang qua run'],
  'Mất bình tĩnh sau lỗi':['mat binh tinh','noi nong','tilt','cau','buc minh'],
};
const scanNote=(note)=>{ const n=normVN(note); if(!n) return []; const out=[]; Object.keys(MISTAKE_KW).forEach(m=>{ if(MISTAKE_KW[m].some(kw=>n.includes(kw))) out.push(m); });
  (store.get('nc.customMistakes',[])||[]).forEach(m=>{ const nm=normVN(m); if(nm && n.includes(nm)) out.push(m); });
  return out; };
const entryMistakes=(arr,key)=>{ const s=new Set(arr[key]||[]); scanNote(arr.note).forEach(x=>s.add(x)); return [...s]; };
// Tự phân loại lỗi TỰ THÊM vào đúng nhóm bằng từ khoá (không dấu) — điểm nhóm nào cao nhất thì chọn.
const MIS_CAT_KW={
  'Kỹ thuật và tư thế':['day co','dua co','giat tay','giat co','nhom nguoi','nhom dau','nhac dau','cam co','siet co','ghi co','bop co','the dung','tu the','dung khong vung','dung chua vung','dung sai','sai chan','the chan','chan','lung','cui','gong','cau tay','vung co','ti tay','tay tru','khuyu','giu co','dua co run','co lech','lech co','mat roi','nhin theo co','vao bo','bo au','tam bi','danh tam','ap phe','vay ap phe','vay phe','nhip','boi lo','danh phan','dung cu'],
  'Ngắm và nhắm':['ngam','nham','diem cham','goc cat','sai goc','bu vang','bu xoay','throw','phan so','ghost','duong ngam','diem chet','nhin diem','tinh diem','can diem'],
  'Cú bắn còn kém':['cat mong','chem mong','mong','cu cat','can bang','danh bang','cu bang','tren bang','bank','cu de','cu phe','de phe','rut bi','cu rut','draw','le bi','cu le','cu theo','follow','lo xa','ban lo','duong xa','combo','chum bi','thang dai','cu xoay','english'],
  'Lực và vị trí bi cái':['qua manh','qua nhe','manh tay','nhe tay','thieu luc','du luc','vi tri bi','bi cai','chet cai','scratch','ra bi','duong ra','di qua duong','qua da','dieu bi','mat vi tri','lui lo','cai lui','di dau','le di dau'],
  'Tư duy và chọn cú':['chon sai','chon lo','sai lo','duong bi','doc ban','ke hoach','thu tu bi','sai thu tu','cum bi','pha cum','tach cum','tinh sai','tinh duong','bo lo','cu de','khong nghi','khong tinh','doc sai','phuong an','du phong','tiep theo','bi tiep','nhin 2 bi','2 bi','gan nhau','bi gan','sao cho vao','khong biet ban','ke tiep','nhin truoc'],
  'Chiến thuật':['safety','safe','phong thu','khoa bi','khong khoa','che bi','snooker','giau bi','pha bi','pha phom','break','de mo'],
  'Tâm lý':['nong voi','voi vang','hap tap','danh nhanh','danh au','choi au','met','mat tap trung','tap trung','lo dang','xao nhang','phan tam','kien nhan','sot ruot','run tay','tay run','run','cang thang','binh tinh','tilt','noi nong','buc minh','so thang','so thua','tu tin','hoi hop','lo lang','hoang','ap luc','chu quan','tieu cuc','nao nung','ap dao','trinh dien','cau toan'],
};
const classifyMistake=(name)=>{
  const n=normVN(name); if(!n) return 'Khác';
  let best='Khác', bestScore=0;
  MISTAKE_CATS.forEach(c=>{ const kws=MIS_CAT_KW[c.t]||[]; let s=0; kws.forEach(kw=>{ if(n.includes(kw)) s++; }); if(s>bestScore){ bestScore=s; best=c.t; } });
  return best;
};
// Gộp lỗi thành các nhóm: preset + lỗi tự thêm đã tự phân loại (còn lại 'Khác').
function groupMistakes(customList){
  const groups=MISTAKE_CATS.map(c=>({t:c.t, items:c.items.slice()}));
  const other=[];
  (customList||[]).forEach(m=>{ const g=groups.find(x=>x.t===classifyMistake(m)); if(g){ if(!g.items.includes(m)) g.items.push(m); } else other.push(m); });
  return {groups, other};
}
// Lỗi tự thêm (ngoài danh mục có sẵn) — lưu để tái dùng & tự dò trong ghi chú các trận sau.
function saveCustomMistake(name){ name=(name||'').trim(); if(!name) return false; const cur=store.get('nc.customMistakes',[])||[]; if(MISTAKES.includes(name)||cur.includes(name)) return false; store.set('nc.customMistakes',[...cur,name]); return true; }
function getCustomMistakes(){ return (store.get('nc.customMistakes',[])||[]).filter(x=>!MISTAKES.includes(x)); }
// Số lần mắc lỗi x trong 1 trận: dùng bảng đánh dấu (mistakeCounts) nếu có, mặc định 1.
const misCount=(m,x)=> (m&&m.mistakeCounts&&m.mistakeCounts[x])||1;
// Gom lỗi thành { tên: số lần } từ danh sách trận (+ danh sách lỗi tự ghi tuỳ chọn).
function aggMistakes(matches, extra){
  const agg={};
  (matches||[]).forEach(m=>entryMistakes(m,'mistakes').forEach(x=>agg[x]=(agg[x]||0)+misCount(m,x)));
  (extra||[]).forEach(e=>entryMistakes(e,'tags').forEach(x=>agg[x]=(agg[x]||0)+1));
  return agg;
}
// Gợi ý cách sửa ngắn gọn cho từng lỗi — dùng để dựng "Kỹ thuật cần tập" trong Tổng hợp.
const FIX_TIPS={
  'Đẩy cơ lệch':'Đưa cơ thẳng trục, khuỷu tay thả dọc; quay video kiểm tra đường cơ.',
  'Đưa cơ không thẳng':'Tập đưa cơ men theo đường kẻ/mép chai, không chạm mép; cổ tay lỏng.',
  'Giật tay khi bắn':'Đưa cơ theo nhịp máy (~55 BPM), thả trọn cú, không tăng tốc phút cuối.',
  'Nhổm người sớm':'Giữ đầu và thân bất động tới khi bi cái chạm băng: “ở yên trong cú”.',
  'Cầm cơ quá chặt':'Nắm cán lỏng; chỉ siết nhẹ đúng lúc cơ chạm bi.',
  'Thế đứng chưa vững':'Chân vững, trọng tâm thấp, cằm trên cơ, tì tay cái chắc.',
  'Mắt rời điểm chạm':'Cú cuối mắt nhìn bi mục tiêu, không nhìn theo bi cái.',
  'Ngắm sai điểm chạm':'Xác định điểm chạm “ma” rồi ngắm tâm bi cái vào đó; đứng sau đường ngắm.',
  'Sai góc cắt':'Ôn hệ ngắm bi ma (ghost ball) hoặc phân số; tập thang cú cắt tăng dần độ mỏng.',
  'Bù văng sai':'Cắt mỏng và lực mạnh thì bù điểm chạm dày hơn chút để trừ độ văng (throw).',
  'Cú thẳng dài hỏng':'Tập cú thẳng dài: nền tảng đưa cơ; giữ yên người sau cú.',
  'Cắt mỏng hỏng':'Ngắm mép ngoài bi mục tiêu, lực vừa đủ; tập thang cú cắt.',
  'Căn băng kém':'Học hệ băng theo chấm trên băng; nhớ lực làm đổi góc phản.',
  'Cú phá kém':'Ôn đề/phé: điểm đánh và lực tạo xoáy; bắt đầu lực vừa cho ổn định.',
  'Cú trô (draw) kém':'Đánh thấp dưới tâm, cơ ngang, đưa cơ trọn, “xuyên qua” bi cái.',
  'Cú lê kém':'Đánh cao trên tâm, đưa cơ nhẹ theo; đừng thúc mạnh.',
  'Bắn lỗ xa kém':'Cú xa cần đường cơ chậm-mượt, giữ yên; tin vào ngắm.',
  'Cú combo/chùm kém':'Ngắm bi trung gian trước; combo cần chuẩn gấp đôi, nên chọn lỗ dễ.',
  'Lực quá mạnh':'Tập cảm giác lực (lag); hình dung điểm dừng trước khi bắn.',
  'Lực quá nhẹ':'Đủ lực đưa bi cái tới đúng vị trí, không rón rén; tập cảm giác lực.',
  'Mất vị trí bi cái':'Tập cú dừng, cú lê, cú trô; luôn nghĩ trước 1 bi.',
  'Chết cái':'Kiểm soát bằng cú dừng, cú trô; tránh đường bi cái đâm về lỗ.',
  'Bi cái đi quá đường':'Giảm lực, chọn đường ngắn; dùng băng để hãm bi cái.',
  'Không tính đường ra bi':'Trước mỗi cú, chỉ ra điểm bi cái sẽ dừng cho viên kế.',
  'Bỏ lỡ cú dễ':'Cú dễ cũng đừng vội, vẫn làm đủ quy trình (routine); tập bài bánh xe nhiều góc.',
  'Tính sai đường bi':'Đi bàn bằng mắt trước; xác nhận đường ra bi rồi mới cúi xuống.',
  'Đọc bàn sai':'Lập kế hoạch 2-3 bi kế; chọn thứ tự mở cụm và giữ đường.',
  'Phá cụm sai thời điểm':'Phá cụm khi có bi cái thuận và bi bảo hiểm; đừng phá lúc bí.',
  'Thiếu phòng thủ':'Không ăn được thì phòng thủ: giấu bi cái sau bi khác.',
  'Phòng thủ hớ':'Cú phòng thủ phải để đối thủ khó; tính cả đường bi cái sau khi khoá.',
  'Phá bi kém':'Chạm dày bi đầu, lực có kiểm soát, giữ bi cái giữa bàn.',
  'Không khoá bi':'Khi dẫn, cân nhắc khoá bi số của đối thủ để ép lỗi.',
  'Nóng vội':'Chậm lại, làm đủ quy trình (routine); hít 1 nhịp trước khi cúi xuống.',
  'Mất tập trung':'Về “điểm mỏ neo”: nhìn cơ, 1 hơi thở, rồi mới vào cú.',
  'Thiếu kiên nhẫn':'Chờ cú chắc; không có thì phòng thủ, đừng ép cú mạo hiểm.',
  'Run tay khi căng':'Thở 4-7-8 một nhịp; siết nhẹ rồi thả vai trước khi bắn.',
  'Mất bình tĩnh sau lỗi':'Lỗi rồi thì bỏ qua; thở 2 hơi làm lại, cú kế là cú mới.',
};
const FEELS=[{v:1,e:'😞'},{v:2,e:'😐'},{v:3,e:'🙂'},{v:4,e:'😄'},{v:5,e:'🔥'}];

const BREATH=[
  {key:'box', name:'Hộp 4-4-4-4', note:'Cân bằng, ổn định nhịp tim, hợp trước cú quan trọng.',
    phases:[['Hít vào',4,1.35],['Giữ',4,1.35],['Thở ra',4,1],['Giữ',4,1]]},
  {key:'478', name:'Thư giãn 4-7-8', note:'Hạ nhịp tim sâu, thư giãn, hợp lúc ngồi chờ đối thủ.',
    phases:[['Hít vào',4,1.35],['Giữ',7,1.35],['Thở ra',8,1]]},
  {key:'coherent', name:'Cân bằng 5-5', note:'Thở đều 5-5, đưa tim và não về cân bằng, hợp giữa các ván.',
    phases:[['Hít vào',5,1.35],['Thở ra',5,1]]},
  {key:'triangle', name:'Tam giác 4-4-6', note:'Thở ra dài hơn hít vào, làm dịu nhanh khi căng thẳng.',
    phases:[['Hít vào',4,1.35],['Giữ',4,1.35],['Thở ra',6,1]]},
  {key:'calm', name:'Xoa dịu 4-6', note:'Không nín thở, thở ra dài, dễ làm ngay tại bàn.',
    phases:[['Hít vào',4,1.35],['Thở ra',6,1]]},
];

/* Thư viện bài tập — dựa trên phương pháp luyện bi-a có hệ thống (deliberate practice):
   mỗi bài có cách đặt bàn, thang điểm đo được, mục tiêu chuẩn, lý do, và lỗi nó sửa. */
const DRILL_CATS={
  fund:{t:'Nền tảng',  c:'#22b07f'},
  pot :{t:'Bi đơn',    c:'#d3a23e'},
  pos :{t:'Vị trí',    c:'#3fb0e0'},
  saf :{t:'Phòng thủ', c:'#9b7bf0'},
  brk :{t:'Phá bi',    c:'#e2724a'},
  men :{t:'Tâm lý',    c:'#1fb6cc'},
};
const W='#f3f1e8', R='#e0556b', Y='#f4c95d', G='#7f8a99'; // màu bi: cái / mục tiêu / phụ / chắn
const DRILLS=[
  {key:'stop',cat:'fund',name:'Cú dừng (stun)',max:10,target:'≥8/10',
    setup:'Bi cái cách bi mục tiêu ~1 viên gạch, đánh đúng tâm bi với lực vừa. Bi cái phải dừng ngay tại điểm chạm, không lăn theo hay lùi về.',
    scoring:'Đếm số lần bi cái dừng trong phạm vi 1 thân bi, trên 10 cú',
    why:'Cú dừng chuẩn là gốc của mọi kiểm soát bi cái. Sai ở đây thì mọi cú ra bi đều lệch theo.',
    fixes:['Đẩy cơ lệch','Giật tay khi bắn','Mất vị trí bi cái','Chết cái'],
    dia:{balls:[{x:22,y:26,c:W},{x:60,y:26,c:R}],line:[24,26,58,26]}},
  {key:'follow_draw',cat:'fund',name:'Lê và trô (follow/draw)',max:10,target:'≥7/10',
    setup:'Cùng một cú thẳng ~1.5 viên gạch: luân phiên đánh cao (bi cái đi theo) và đánh thấp (bi cái lùi về), đặt trước điểm dừng mong muốn cho bi cái.',
    scoring:'Số cú bi cái dừng đúng vùng đã định, trên 10 cú',
    why:'Lê và trô là hai công cụ ra bi chính. Làm chủ điểm đánh trên/dưới tâm và lực là làm chủ vị trí.',
    fixes:['Mất vị trí bi cái','Lực quá mạnh','Lực quá nhẹ','Chết cái'],
    dia:{balls:[{x:40,y:26,c:W},{x:66,y:26,c:R}],line:[43,26,63,26],arrows:[[69,26,86,26],[37,26,18,26]]}},
  {key:'speed',cat:'fund',name:'Cảm giác lực (lag)',max:10,target:'≥6/10',
    setup:'Đẩy bi cái từ vạch đầu chạm băng cuối rồi quay về, cố cho bi dừng càng gần vạch xuất phát càng tốt. 10 lần.',
    scoring:'Số lần bi cái về dừng trong 1 viên gạch quanh vạch, trên 10',
    why:'Lực là nguyên nhân hỏng vị trí số một. Bài này hiệu chỉnh “đồng hồ lực” trong đầu bạn.',
    fixes:['Lực quá mạnh','Lực quá nhẹ'],
    dia:{balls:[{x:16,y:26,c:W}],zone:[16,26,8],arrows:[[21,24,90,24]]}},
  {key:'tempo',cat:'men',name:'Nhịp đưa cơ (máy nhịp)',max:20,target:'≥16/20',
    setup:'Mở tab Rèn luyện, mục Nhịp, đặt ~55 BPM. Mỗi cú: kéo cơ về vào một nhịp, đẩy ra ở nhịp kế. 20 cú thẳng, cổ tay thả lỏng.',
    scoring:'Số cú đưa cơ mượt đúng nhịp, không giật/tăng tốc, trên 20',
    why:'Phần lớn cú trượt do giật hoặc tăng tốc ở cú cuối. Nhịp đều giúp đường cơ ổn định và lặp lại được.',
    fixes:['Giật tay khi bắn','Nóng vội'],
    dia:{balls:[{x:64,y:26,c:W}],stick:[14,26,55,26],arrows:[[34,40,60,40],[60,44,34,44]]}},
  {key:'longpot',cat:'pot',name:'Cú thẳng dài',max:10,target:'≥6/10',
    setup:'Bi mục tiêu sát lỗ góc, bi cái ở đầu bàn đối diện: cú thẳng gần hết chiều dài bàn. 10 lần.',
    scoring:'Số bi vào lỗ, trên 10 cú',
    why:'Cú thẳng dài phơi bày mọi lỗi ngắm và đưa cơ. Vào đều là bằng chứng nền tảng đã vững.',
    fixes:['Đẩy cơ lệch','Bỏ lỡ cú dễ','Thế đứng chưa vững'],
    dia:{balls:[{x:13,y:39,c:W},{x:78,y:13,c:R}],line:[15,38,95,5]}},
  {key:'wagon',cat:'pot',name:'Bánh xe (wagon wheel)',max:6,target:'≥5/6',
    setup:'Đặt 1 bi mục tiêu ở chấm giữa bàn. Lần lượt đặt bi cái ở 6 hướng quanh nó và đánh vào lỗ hợp với từng góc.',
    scoring:'Số bi vào, trên 6 vị trí (đi 2 vòng thì trên 12)',
    why:'Luyện vào lỗ từ mọi góc cắt. Điểm yếu phổ biến là chỉ quen vài góc thuận tay.',
    fixes:['Bỏ lỡ cú dễ','Đẩy cơ lệch'],
    dia:{balls:[{x:50,y:26,c:R},{x:30,y:13,c:W,r:2},{x:50,y:11,c:W,r:2},{x:70,y:13,c:W,r:2},{x:30,y:39,c:W,r:2},{x:50,y:41,c:W,r:2},{x:70,y:39,c:W,r:2}]}},
  {key:'cutladder',cat:'pot',name:'Thang cú cắt',max:5,target:'≥3/5',
    setup:'Cùng bi mục tiêu, tăng dần độ mỏng cú cắt: 15°, 30°, 45°, 60°, 75°. Mỗi mức 3 cú, vào ≥2/3 thì lên mức.',
    scoring:'Mức cắt cao nhất bạn vượt qua (1-5)',
    why:'Cú cắt mỏng là điểm yếu kinh điển. Tập theo bậc giúp mở rộng dần vùng góc tự tin.',
    fixes:['Bỏ lỡ cú dễ'],
    dia:{balls:[{x:24,y:38,c:W},{x:58,y:26,c:R}],line:[27,37,56,27],arrows:[[60,25,92,9]]}},
  {key:'lineup',cat:'pos',name:'Dàn hàng (line-up)',max:15,target:'≥7 liên tiếp',
    setup:'Xếp 10-15 bi dọc theo một đường, đánh lần lượt và ưu tiên ra bi cho viên kế tiếp. Trượt thì dừng đếm.',
    scoring:'Số bi vào liên tiếp trước khi trượt',
    why:'Mô phỏng dọn bàn (run-out) thật: vừa vào lỗ vừa quản vị trí và thứ tự bi, kỹ năng quyết định ván.',
    fixes:['Mất vị trí bi cái'],
    dia:{balls:[{x:16,y:40,c:W},{x:30,y:34,c:R},{x:42,y:30,c:R},{x:54,y:26,c:R},{x:66,y:22,c:R},{x:78,y:18,c:R}],line:[30,34,78,18],arrows:[[19,39,29,35]]}},
  {key:'position3',cat:'pos',name:'Vị trí 3 bi',max:5,target:'≥3/5',
    setup:'Đặt 3 bi. Đánh lần lượt, mỗi cú bi cái phải dừng trong vùng đánh được bi kế. Lặp 5 vòng.',
    scoring:'Số vòng đạt vị trí cả 3 cú, trên 5',
    why:'Tách kỹ năng ra bi khỏi áp lực dọn bàn dài, sửa trực tiếp lỗi “mất vị trí”.',
    fixes:['Mất vị trí bi cái'],
    dia:{balls:[{x:18,y:26,c:W},{x:44,y:15,c:R},{x:63,y:35,c:R},{x:82,y:19,c:R}]}},
  {key:'cuecircle',cat:'pos',name:'Khoanh vùng bi cái',max:10,target:'≥6/10',
    setup:'Hình dung một vòng tròn ~2 viên gạch trên bàn. Cho bi mục tiêu vào lỗ và dừng bi cái trong vòng đó. 10 cú.',
    scoring:'Số cú vừa vào lỗ vừa dừng bi cái trong vùng, trên 10',
    why:'Buộc bạn nghĩ cả chỗ bi cái dừng, ngoài chuyện vào hay không. Tư duy vị trí bắt đầu từ đây.',
    fixes:['Mất vị trí bi cái','Lực quá mạnh'],
    dia:{balls:[{x:30,y:26,c:W},{x:72,y:26,c:R}],zone:[42,30,9]}},
  {key:'safety',cat:'saf',name:'Giấu bi cái (safety)',max:5,target:'≥3/5',
    setup:'Tạo thế không có cú ăn. Đánh phòng thủ để đối thủ bị che (snooker) hoặc không còn cú dễ. 5 tình huống khác nhau.',
    scoring:'Số cú phòng thủ khiến đối thủ bị che hoặc rất khó, trên 5',
    why:'Phòng thủ tốt thắng nhiều ván hơn cú ăn đẹp, mà hầu hết người chơi nghiệp dư bỏ quên.',
    fixes:['Thiếu phòng thủ','Nóng vội'],
    dia:{balls:[{x:26,y:26,c:W},{x:50,y:26,c:G},{x:74,y:26,c:R}]}},
  {key:'bank',cat:'pot',name:'Cú băng (bank)',max:10,target:'≥4/10',
    setup:'Bi mục tiêu giữa bàn, đánh một băng vào lỗ. Đổi vị trí 10 lần, dùng một hệ điểm ngắm cố định để học cảm giác.',
    scoring:'Số bi vào, trên 10 cú',
    why:'Cú băng cho bạn lựa chọn khi không có cú trực tiếp và cứu được nhiều thế bí.',
    fixes:['Căn băng kém'],
    dia:{balls:[{x:28,y:40,c:W},{x:46,y:32,c:R}],line:[31,39,45,33],arrows:[[47,30,64,8],[64,8,89,45]]}},
  {key:'breakdrill',cat:'brk',name:'Phá bi có kiểm soát',max:10,target:'≥6/10',
    setup:'Phá phom đầy đủ. Mục tiêu mỗi cú: bi cái dừng quanh giữa bàn (không lủi lỗ) và phom tản đều/có bi vào. 10 lần.',
    scoring:'Số cú phá đạt (bi cái về giữa, không lủi), trên 10',
    why:'Phá quyết định cả ván trước khi đánh cú nào. Kiểm soát bi cái khi phá quan trọng hơn phá thật mạnh.',
    fixes:['Phá bi kém'],
    dia:{balls:[{x:16,y:26,c:W},{x:60,y:26,c:R},{x:66,y:22,c:Y},{x:66,y:30,c:Y},{x:72,y:18,c:Y},{x:72,y:26,c:Y},{x:72,y:34,c:Y}],arrows:[[19,26,57,26]]}},
  {key:'routine20',cat:'men',name:'20 cú kỷ luật',max:20,target:'≥17/20',
    setup:'20 cú bất kỳ. Mỗi cú phải đủ quy trình (routine) và một hơi thở trước khi cúi. Tự trừ điểm nếu bắn khi chưa thật sẵn sàng.',
    scoring:'Số cú giữ trọn kỷ luật quy trình, trên 20',
    why:'Kỹ thuật chỉ ổn định khi quy trình ổn định. Bài “tâm” nền tảng nhất, nối thẳng với mục Routine.',
    fixes:['Nóng vội','Giật tay khi bắn','Thế đứng chưa vững'],
    dia:{balls:[{x:38,y:26,c:W},{x:68,y:26,c:R}],line:[41,26,66,26],zone:[68,26,7]}},
  {key:'center',cat:'fund',name:'Trúng tâm bi',max:10,target:'≥8/10',
    setup:'Bi cái sát băng đầu, đánh thẳng chạm băng cuối rồi bật về đúng đường cũ, chạm lại đầu cơ. Bi phải về thẳng, không lệch trái/phải. 10 lần.',
    scoring:'Số lần bi cái về đúng trục thẳng, trên 10',
    why:'Trúng tâm bi và đưa cơ thẳng là gốc của mọi cú. Lệch tâm sinh xoáy ngoài ý muốn, hỏng cả ngắm lẫn ra bi.',
    fixes:['Đưa cơ không thẳng','Đẩy cơ lệch','Mắt rời điểm chạm'],
    dia:{balls:[{x:14,y:26,c:W}],line:[16,26,92,26],arrows:[[92,23,18,23]]}},
  {key:'draw_ladder',cat:'fund',name:'Thang cú trô',max:5,target:'≥3/5',
    setup:'Cú thẳng ngắn, đánh thấp để kéo bi cái về. Tăng dần khoảng trô: 1, 2, 3, 4, 5 viên gạch. Mỗi mức 3 cú, đạt thì lên mức.',
    scoring:'Mức trô xa nhất kiểm soát được (1-5)',
    why:'Trô bi là kỹ năng ra bi khó nhất. Tập theo bậc giúp lực trô và cổ tay ổn định, mở rộng dần.',
    fixes:['Cú trô (draw) kém','Mất vị trí bi cái'],
    dia:{balls:[{x:52,y:26,c:W},{x:74,y:26,c:R}],line:[55,26,71,26],arrows:[[49,26,20,26]]}},
  {key:'follow_lane',cat:'pos',name:'Lê bi giữ làn',max:10,target:'≥6/10',
    setup:'Cho bi vào lỗ rồi để bi cái lê tới một vùng đã định ở nửa bàn kia, giữ đường bi cái trong một “làn” hẹp. 10 cú.',
    scoring:'Số cú bi cái dừng đúng làn, trên 10',
    why:'Cú lê (follow) là công cụ ra bi tiến. Kiểm soát làn giúp không bị quá đường bi cái.',
    fixes:['Cú lê kém','Bi cái đi quá đường'],
    dia:{balls:[{x:22,y:30,c:W},{x:46,y:26,c:R}],line:[25,30,45,27],arrows:[[48,25,84,16]],zone:[82,16,8]}},
  {key:'thincut',cat:'pot',name:'Cắt cực mỏng',max:10,target:'≥5/10',
    setup:'Bi mục tiêu gần lỗ, đặt bi cái sao cho góc cắt ~70-80°. Ngắm mép ngoài bi, lực vừa đủ. 10 cú.',
    scoring:'Số bi vào, trên 10 cú',
    why:'Cú cắt mỏng cứu nhiều thế khó. Yếu cắt mỏng khiến bạn bỏ lỡ cơ hội và phải phòng thủ.',
    fixes:['Cắt mỏng hỏng','Sai góc cắt'],
    dia:{balls:[{x:24,y:36,c:W},{x:70,y:22,c:R}],line:[27,35,68,23],arrows:[[72,21,92,10]]}},
  {key:'longrail',cat:'pot',name:'Bắn lỗ xa dọc băng',max:10,target:'≥5/10',
    setup:'Bi mục tiêu sát băng dài, bi cái ở đầu kia bàn: cú xa men băng. 10 cú, đường cơ chậm và mượt.',
    scoring:'Số bi vào, trên 10 cú',
    why:'Cú xa men băng phơi bày lỗi ngắm và tăng tốc cú cuối. Vào đều là bằng chứng nền tảng vững.',
    fixes:['Bắn lỗ xa kém','Cú thẳng dài hỏng'],
    dia:{balls:[{x:14,y:12,c:W},{x:86,y:10,c:R}],line:[16,12,92,9]}},
  {key:'combo',cat:'pot',name:'Combo 2 bi',max:8,target:'≥4/8',
    setup:'2 bi gần thẳng hàng về lỗ; đánh bi 1 để bi 1 đẩy bi 2 vào. Thử 8 thế khác nhau.',
    scoring:'Số combo vào, trên 8',
    why:'Combo cần chính xác gấp đôi. Đọc được combo giúp giải thế bí và ăn nhanh.',
    fixes:['Cú combo/chùm kém','Sai góc cắt'],
    dia:{balls:[{x:22,y:26,c:W},{x:50,y:26,c:R},{x:64,y:26,c:R}],line:[24,26,48,26],arrows:[[66,26,92,26]]}},
  {key:'banksys',cat:'pot',name:'Hệ chấm băng',max:10,target:'≥4/10',
    setup:'Dùng hệ chấm trên băng để đánh 1 băng. Ghi lại điểm ngắm cho từng vị trí rồi lặp cho nhớ. 10 cú.',
    scoring:'Số bi vào, trên 10 cú',
    why:'Đánh băng theo hệ thống ổn định hơn đánh theo cảm giác, cứu nhiều thế không có cú trực tiếp.',
    fixes:['Căn băng kém'],
    dia:{balls:[{x:30,y:38,c:W},{x:50,y:30,c:R}],line:[33,37,49,31],arrows:[[51,29,70,8],[70,8,90,40]]}},
  {key:'break9',cat:'brk',name:'Phá 9-bi chuẩn',max:10,target:'≥6/10',
    setup:'Phá phom 9-bi từ vị trí quen. Mục tiêu: bi 1 chạm dày, có bi vào hoặc bi cái về giữa bàn còn cú kế. 10 lần.',
    scoring:'Số cú phá đạt (vào bi hoặc giữ được thế), trên 10',
    why:'Phá tốt cho bạn lượt và thế. Chạm dày bi 1 và kiểm soát bi cái quan trọng hơn phá thật mạnh.',
    fixes:['Phá bi kém','Cú phá kém'],
    dia:{balls:[{x:14,y:26,c:W},{x:58,y:26,c:R},{x:64,y:22,c:Y},{x:64,y:30,c:Y},{x:70,y:18,c:Y},{x:70,y:26,c:Y},{x:70,y:34,c:Y}],arrows:[[17,26,55,26]]}},
  {key:'snooker_esc',cat:'saf',name:'Thoát snooker',max:8,target:'≥5/8',
    setup:'Đặt bi cái bị che sau một bi chắn. Dùng 1 băng để chạm được bi mục tiêu hợp lệ. 8 thế khác nhau.',
    scoring:'Số lần chạm hợp lệ (không phạm lỗi), trên 8',
    why:'Bị snooker mà thoát sạch giúp tránh mất lượt và không để đối thủ được đặt bi.',
    fixes:['Phòng thủ hớ','Căn băng kém'],
    dia:{balls:[{x:26,y:30,c:W},{x:40,y:30,c:G},{x:78,y:20,c:R}],arrows:[[26,33,50,46],[50,46,80,22]]}},
  {key:'pressure',cat:'men',name:'Cú áp lực (1 cú ăn cả)',max:10,target:'≥7/10',
    setup:'Mỗi cú tự đặt luật “trượt là thua”. Làm đủ quy trình (routine), thở 1 nhịp, bắn dứt khoát. 10 cú vừa khó vừa quan trọng.',
    scoring:'Số cú vào dưới áp lực tự tạo, trên 10',
    why:'Tập bắn khi tim đập nhanh, như ở cú quyết định. Bình tĩnh dưới áp lực luyện được.',
    fixes:['Run tay khi căng','Mất bình tĩnh sau lỗi','Nóng vội'],
    dia:{balls:[{x:24,y:34,c:W},{x:66,y:20,c:R}],line:[27,33,64,21],zone:[66,20,7]}},
  {key:'discipline3',cat:'men',name:'Điểm kỷ luật (3 luật)',max:10,target:'≥8/10',
    setup:'Đánh 10 cú (tập hoặc kèo nhẹ) theo 3 luật: (1) đứng sau bi cái quan sát đủ rồi mới vào tư thế; (2) vào tư thế mà còn đổi ý/chỉnh vặt thì đứng dậy làm lại; (3) trượt xong không than, không tiếc, không giải thích.',
    scoring:'Số cú giữ trọn cả 3 luật, trên 10 (bi vào mà hời hợt thì không tính)',
    why:'Vào lỗ bằng sự cẩu thả vẫn là lỗi kỷ luật, vì cú ấy nuôi thói quen hời hợt. Bài này chấm thái độ, không chấm kết quả.',
    fixes:['Nóng vội','Mất tập trung','Mất bình tĩnh sau lỗi'],
    dia:{balls:[{x:32,y:26,c:W},{x:64,y:26,c:R}],line:[35,26,62,26],zone:[64,26,7]}},
  {key:'cheappath',cat:'pos',name:'Đường rẻ năng lượng',max:5,target:'≥3/5',
    setup:'Xếp 3 bi. Dọn hết chỉ bằng đứng bi, cu lê nhẹ hoặc trô ngắn: cấm áp phê, cấm đi nhiều băng, lực ≤70%. 5 vòng.',
    scoring:'Số vòng dọn hết 3 bi chỉ bằng “đường rẻ”, trên 5',
    why:'Đường ít biến số (ít xoáy, ít băng, lực nhỏ) là đường ít sai số và ít tốn sức nghĩ. Tập cho ưu tiên này thành phản xạ.',
    fixes:['Mất vị trí bi cái','Không tính đường ra bi','Lực quá mạnh'],
    dia:{balls:[{x:20,y:32,c:W},{x:40,y:24,c:R},{x:58,y:34,c:R},{x:76,y:20,c:R}],arrows:[[23,31,37,25]]}},
  {key:'streak10',cat:'men',name:'Chuỗi 10 cú không trượt',max:10,target:'10 liên tiếp',
    setup:'Một cú thẳng vừa tầm (~2 viên gạch), dựng lại y hệt mỗi lần. Vào 10 cú liên tiếp. Trượt một cú là xoá đếm, quay về 1. Không đổi cú cho dễ hơn giữa chừng.',
    scoring:'Chuỗi dài nhất đạt được trong buổi (0-10)',
    why:'Cú thứ 8, thứ 9 mới là bài kiểm tra thật: cú vẫn dễ y như cú đầu, nhưng tay bắt đầu chùn vì sợ mất chuỗi. Không cần đối thủ, bài này vẫn tạo áp lực thật với giá rẻ nhất, và cho thấy rõ bạn hỏng vì kỹ thuật hay vì cái đầu.',
    fixes:['Run tay khi căng','Bỏ lỡ cú dễ','Nóng vội','Giật tay khi bắn'],
    dia:{balls:[{x:34,y:26,c:W},{x:64,y:26,c:R}],line:[37,26,62,26],zone:[64,26,7]}},
  {key:'mapfirst',cat:'pos',name:'Lập bản đồ trước khi bắn',max:10,target:'≥8/10',
    setup:'Xếp 6-8 bi ngẫu nhiên. Trước khi chạm bi nào, phải đọc xong thứ tự cả bàn và hình dung đường bi cái tới từng viên, nói to bản đồ rồi mới bắn. 10 ván. (Hoặc dùng mục 🗺️ Run-out, phần Luyện, để tự chấm thời gian lập bản đồ.)',
    scoring:'Số ván bạn lập đủ bản đồ trước khi chạm bi (dù có dọn hết bàn hay không), trên 10',
    why:'Điểm yếu phổ biến: bắn khi bản đồ chưa đủ trong đầu. Bài này biến “bản đồ trước, bắn sau” thành phản xạ, và rèn tốc độ đọc bàn.',
    fixes:['Không tính đường ra bi','Mất vị trí bi cái','Nóng vội','Đọc bàn sai'],
    dia:{balls:[{x:24,y:22,c:W},{x:38,y:34,c:R},{x:52,y:20,c:R},{x:64,y:38,c:R},{x:74,y:26,c:R},{x:46,y:44,c:R}]}},
];
const drillByKey=(k)=>DRILLS.find(d=>d.key===k);

/* ===== Kế hoạch tuần tự sinh theo điểm yếu ===== */
const WEEK_DOW=['T2','T3','T4','T5','T6','T7','CN'];
const isoMonday=(d)=>{ const x=new Date(d); const off=(x.getDay()+6)%7; x.setDate(x.getDate()-off); x.setHours(0,0,0,0); return x; };
// Trả về "ngày sửa điểm yếu" thứ idx (theo lỗi mắc nhiều nhất còn map được sang bài tập), hoặc null.
function weaknessDay(weak, idx, usedMis){
  let seen=0;
  for(const [mis] of (weak||[])){
    if(usedMis.has(mis)) continue;
    const ds=DRILLS.filter(d=>d.fixes.includes(mis)&&d.key!=='stop');
    if(!ds.length) continue;
    if(seen===idx){ usedMis.add(mis); return {theme:'Sửa: '+mis, icon:'🔧', keys:ds.slice(0,2).map(d=>d.key), sub:'Điểm yếu hay mắc, luyện tập trung'}; }
    seen++;
  }
  return null;
}
// 7 ngày: nền tảng → (yếu#1) → cắt → (yếu#2) → ra bi → (yếu#3/phòng thủ) → tổng duyệt+ghost.
function buildWeekPlan(weak){
  const used=new Set();
  const w0=weaknessDay(weak,0,used), w1=weaknessDay(weak,1,used), w2=weaknessDay(weak,2,used);
  const days=[
    {theme:'Nền tảng',            icon:'🎯', keys:['stop','center'],        sub:'Chuẩn tâm bi và đưa cơ thẳng'},
    w0 || {theme:'Bi đơn (vào lỗ)',icon:'🎱', keys:['longpot','wagon'],      sub:'Vào lỗ từ mọi góc'},
    {theme:'Cú cắt',              icon:'✂️', keys:['cutladder','thincut'],   sub:'Mở rộng vùng góc cắt tự tin'},
    w1 || {theme:'Vị trí và ra bi', icon:'📍', keys:['position3','cuecircle'], sub:'Bi cái dừng đúng vùng'},
    {theme:'Ra bi nâng cao',      icon:'📌', keys:['lineup','follow_lane'],  sub:'Dọn bàn và giữ làn bi cái'},
    w2 || {theme:'Phòng thủ và phá',icon:'🛡️', keys:['safety','break9'],       sub:'Phòng thủ và phá có kiểm soát'},
    {theme:'Tổng duyệt và Ghost',  icon:'🏁', keys:['routine20','pressure'],  sub:'Kỷ luật quy trình và cú áp lực', ghost:true},
  ];
  return {days};
}

/* Thư viện thế khó — tình huống thực tế hay gặp + cách xử lý */
const PROBLEMS=[
  {key:'cluster',name:'Bi cụm (chùm bi dính)',tag:'Phá cụm',
    sit:'Vài bi của bạn dính thành cụm, không bi nào ăn được trực tiếp.',
    fix:'Phá cụm sớm khi còn bi “bảo hiểm” dễ ăn ở chỗ khác. Đừng phá bằng cú mạnh mất kiểm soát: dùng một cú đang ăn để bi cái đi ngang chạm nhẹ rìa cụm, tách 1-2 bi ra mà vẫn giữ được cú kế. Nếu chưa có lợi, đánh phòng thủ và chờ.',
    dia:{balls:[{x:20,y:30,c:W},{x:60,y:24,c:R},{x:64,y:27,c:R},{x:62,y:30,c:R},{x:66,y:31,c:R},{x:40,y:38,c:R}],arrows:[[23,30,55,26]]}},
  {key:'frozen',name:'Bi mục tiêu sát băng',tag:'Sát băng',
    sit:'Bi mục tiêu dính/sát mặt băng, dễ trượt vì băng “nuốt” bi.',
    fix:'Ngắm sao cho bi cái chạm bi và băng gần như cùng lúc. Thêm một chút xoáy ngoài (outside english) để bù độ văng. Lực vừa phải, quá mạnh bi sẽ nhảy khỏi băng. Nếu góc xấu, cân nhắc phòng thủ đẩy bi dọc băng.',
    dia:{balls:[{x:24,y:30,c:W},{x:70,y:8,c:R}],line:[27,29,68,9]}},
  {key:'snooker',name:'Bị che (snooker)',tag:'A băng/giải',
    sit:'Một bi chắn mất đường thẳng tới bi mục tiêu, không đánh thẳng được.',
    fix:'Tính cú a băng (kick): dùng hệ gương (góc tới bằng góc phản) đánh bi cái chạm 1 băng rồi ra bi mục tiêu. Nếu khó ăn, ưu tiên cú giải an toàn: chạm đúng bi mục tiêu (tránh phạm lỗi) và để lại thế khó cho đối thủ.',
    dia:{balls:[{x:22,y:34,c:W},{x:50,y:30,c:G},{x:78,y:22,c:R}],arrows:[[24,33,52,10],[52,10,76,22]]}},
  {key:'thincut',name:'Cú cắt quá mỏng',tag:'Cắt mỏng',
    sit:'Góc cắt rất mỏng (gần 75-80°), xác suất vào thấp và dễ mất bi cái.',
    fix:'Hỏi trước: có đường băng hay combo chắc hơn không? Nếu vẫn cắt thì ngắm điểm chạm thật rõ, lực vừa, không cố ra bi xa (mỏng mà mạnh là mất kiểm soát). Cú phòng thủ hoặc đánh băng thường khôn hơn cú cắt mỏng liều.',
    dia:{balls:[{x:30,y:40,c:W},{x:64,y:26,c:R}],line:[33,39,62,27],arrows:[[66,25,92,18]]}},
  {key:'eightblocked',name:'Bi 8 bị che',tag:'Cuối ván',
    sit:'Còn mỗi bi 8 nhưng đường vào lỗ bị một bi đối thủ chặn.',
    fix:'Ba lựa chọn theo thứ tự an toàn: (1) đổi lỗ khác đang trống; (2) combo hoặc đánh băng nếu đường rõ; (3) nếu cả hai đều rủi ro, đánh phòng thủ giấu bi cái: mất lượt còn hơn để hớ cho đối thủ ăn nốt. Đừng liều cú 50/50 khi đang dẫn.',
    dia:{balls:[{x:26,y:26,c:W},{x:58,y:26,c:G},{x:72,y:26,c:R}],line:[29,26,55,26]}},
  {key:'noposition',name:'Đường ra bi bị chặn',tag:'Ra bi 2 băng',
    sit:'Ăn được bi trước mặt nhưng bi cái sẽ kẹt, không có cú kế.',
    fix:'Đừng chỉ nghĩ “vào lỗ”. Tìm đường ra bi 2 băng: cho bi cái chạm băng rồi quay về vùng trống có cú kế. Chọn lực và xoáy để điều bi cái; nếu không có đường ra tốt, cân nhắc đổi thứ tự bi hoặc đánh chắc và để bi cái an toàn.',
    dia:{balls:[{x:40,y:30,c:W},{x:62,y:20,c:R},{x:24,y:40,c:Y}],arrows:[[42,30,88,44],[88,44,40,46]]}},
  {key:'doublekiss',name:'Nguy cơ “hôn” bi (double kiss)',tag:'Tránh chạm lại',
    sit:'Cắt mỏng bi sát băng, bi cái dễ chạm lại bi mục tiêu lần hai, làm hỏng cú.',
    fix:'Đưa bi cái rời khỏi đường bi mục tiêu ngay sau chạm: thêm chút xoáy phù hợp hoặc đổi góc để bi cái né ra. Nếu không tránh được, chọn cú khác: chạm lại (double kiss) vừa trượt vừa để lại thế xấu.',
    dia:{balls:[{x:26,y:12,c:W},{x:60,y:9,c:R}],line:[29,12,58,10],arrows:[[60,9,84,20]]}},
  {key:'scratchrisk',name:'Dễ chết cái vào lỗ',tag:'Tránh chết cái',
    sit:'Cú thẳng vào lỗ góc, bi cái có xu hướng lăn theo vào luôn lỗ đó.',
    fix:'Dùng cú dừng hoặc trô nhẹ để bi cái không theo. Hoặc lệch một chút cho bi cái đi ngang. Đừng đánh tâm bi lực mạnh, bi cái sẽ theo chân bi mục tiêu xuống lỗ.',
    dia:{balls:[{x:24,y:26,c:W},{x:70,y:16,c:R}],line:[27,25,69,17]}},
  {key:'twoway',name:'Cú hai đường (ăn hoặc an toàn)',tag:'Cú 2 mục đích',
    sit:'Cú khó ~50/50, nếu trượt sẽ tặng thế đẹp cho đối thủ.',
    fix:'Chọn đường sao cho: nếu vào thì tốt, nếu trượt thì bi cái vẫn về chỗ an toàn. Điều chỉnh lực để “trượt cũng an toàn”. Gặp thế 50/50, đó là cú khôn nhất.',
    dia:{balls:[{x:22,y:34,c:W},{x:58,y:22,c:R}],line:[25,33,56,23],arrows:[[60,21,88,10],[60,23,86,40]]}},
  {key:'railcue',name:'Bi cái dính băng',tag:'Cái sát băng',
    sit:'Bi cái sát/dính mặt băng, không đánh thấp hay xoáy mạnh được.',
    fix:'Chỉ đánh được nửa trên hoặc tâm bi. Đưa cơ song song mặt băng, tránh chọc xuống làm nhảy bi. Giảm kỳ vọng ra bi, ưu tiên cú chắc và giữ thế.',
    dia:{balls:[{x:20,y:9,c:W},{x:60,y:24,c:R}],line:[23,10,58,23]}},
  {key:'lastpos',name:'Ra bi cho bi kết (8/9)',tag:'Ra bi kết',
    sit:'Còn bi áp chót; ăn xong phải để bi cái vào đúng chỗ đánh bi 8/9.',
    fix:'Lên kế hoạch ngược: bi kết cần bi cái ở đâu, rồi chọn đường ra bi cho cú áp chót theo đó. Ưu tiên vùng ra bi rộng, bỏ điểm hẹp. Ăn chắc, ra bi khá còn hơn cố hoàn hảo rồi hỏng.',
    dia:{balls:[{x:30,y:36,c:W},{x:52,y:26,c:R},{x:80,y:16,c:Y}],line:[33,35,51,27],arrows:[[53,25,78,17]]}},
  {key:'clustersafe',name:'Phá cụm mà vẫn an toàn',tag:'Phá và thủ',
    sit:'Cần tách cụm bi nhưng nếu tách hớ, đối thủ ăn hết.',
    fix:'Đánh một cú đang ăn sao cho bi cái chạm nhẹ rìa cụm (tách 1 bi) rồi về chỗ khó cho đối thủ. Không có cú ăn đi kèm thì phòng thủ: đẩy nhẹ vào cụm và giấu bi cái, chờ thế tốt hơn.',
    dia:{balls:[{x:22,y:30,c:W},{x:58,y:24,c:R},{x:61,y:27,c:R},{x:59,y:30,c:R},{x:40,y:40,c:Y}],arrows:[[25,30,55,26]]}},
  {key:'longsafe',name:'Phòng thủ đường dài',tag:'Thủ đường dài',
    sit:'Không có cú ăn; cần khóa bi cái xa để đối thủ khó.',
    fix:'Đẩy bi mục tiêu về một đầu bàn và bi cái về đầu kia: càng xa nhau càng khó. Kiểm soát lực để cả hai bi dừng đúng ý. Ẩn được bi cái sau bi khác (snooker) là điểm cộng lớn.',
    dia:{balls:[{x:18,y:26,c:W},{x:80,y:26,c:R}],arrows:[[21,26,40,26],[80,26,90,30]]}},
  {key:'combovsbank',name:'Chọn combo hay đánh băng?',tag:'Ra quyết định',
    sit:'Bi khó ăn trực tiếp; vừa có đường combo vừa có đường băng.',
    fix:'Chọn đường ít biến số hơn: combo cần 2 điểm chạm chuẩn, đánh băng cần đọc góc và lực. Combo gần và thẳng hàng thì ưu tiên combo; góc băng quen tay thì đánh băng. Không rõ đường nào chắc thì phòng thủ.',
    dia:{balls:[{x:24,y:34,c:W},{x:48,y:30,c:R},{x:60,y:30,c:R}],arrows:[[50,29,80,12]]}},
];
// Sơ đồ bài tập/thế khó vẽ cho bàn cũ (tâm y≈27); bàn mới 2:1 có tâm y=30 → dịch xuống 3 để căn giữa.
function shiftDiaY(dia, dy){
  if(!dia) return dia;
  if(dia.balls) dia.balls.forEach(b=>{ b.y+=dy; });
  if(dia.line){ dia.line[1]+=dy; dia.line[3]+=dy; }
  if(dia.stick){ dia.stick[1]+=dy; dia.stick[3]+=dy; }
  if(dia.zone) dia.zone[1]+=dy;
  if(dia.arrows) dia.arrows.forEach(a=>{ a[1]+=dy; a[3]+=dy; });
  return dia;
}
DRILLS.forEach(d=>shiftDiaY(d.dia,3));
PROBLEMS.forEach(p=>shiftDiaY(p.dia,3));

/* Ngày HÔM NAY theo giờ MÁY, không phải giờ UTC.
   toISOString() trả giờ UTC, mà Việt Nam là UTC+7 — nên từ 00:00 tới 06:59 giờ Việt Nam
   nó khai ngày HÔM TRƯỚC (đo 12/08/2026: lúc 00:30 ngày 12/8 nó trả "2026-08-11").
   Buổi tập đêm sẽ bị ghi sang hôm trước, và không lỗi nào phát ra. */
const _p2=n=>String(n).padStart(2,'0');
const todayStr=()=>{ const d=new Date(); return d.getFullYear()+'-'+_p2(d.getMonth()+1)+'-'+_p2(d.getDate()); };
const nowHM=()=> new Date().toTimeString().slice(0,5);
const fmtDate=(s)=>{ if(!s) return ''; const p=s.split('-'); return p.length===3? p[2]+'/'+p[1] : s; };
const uid=(p)=> p+Date.now().toString(36)+Math.floor(Math.random()*1e4).toString(36);

/* ---- Tab (gộp gọn còn 5; cho phép đổi vị trí) ---- */
const TAB_DEFS=[
  {id:'pre',   lab:'Tâm và Thân'},
  {id:'table', lab:'Thi đấu'},
  {id:'log',   lab:'Nhật ký'},
  {id:'train', lab:'Rèn luyện'},
  {id:'know',  lab:'Kiến thức'},
];
const TAB_IDS=TAB_DEFS.map(t=>t.id);
function mergeOrder(saved){
  const base=Array.isArray(saved)? saved.filter(id=>TAB_IDS.includes(id)) : [];
  TAB_IDS.forEach(id=>{ if(!base.includes(id)) base.push(id); });
  return base;
}
// Điều hướng chéo tab: NAV.go(tab, seg). App gán go; tab đích đọc _pendingSeg khi remount (key=tab).
let _pendingSeg=null;   // {tab, seg}
let _pendingLive=null;  // {keys, counts} — từ bảng Đang đấu → mở Ghi trận bên Nhật ký
const NAV={ go:()=>{} };
function takePendingSeg(tab, def){ if(_pendingSeg && _pendingSeg.tab===tab){ const s=_pendingSeg.seg; _pendingSeg=null; return s; } return def; }
// Link trỏ chéo giữa các bài Kiến thức (khuôn (Xem "tên bài".) trong nội dung): bấm vào tên bài
// là mở thẳng bài đó. KnowledgeView đang mở sẵn thì nhận trực tiếp qua _knowNavListeners (không remount);
// đang ở tab Ôn luyện thì ép seg='read' qua _setKnowSeg để KnowledgeView mount mới đọc _knowNavKey.
let _setKnowSeg=null, _knowNavKey=null, _knowNavListeners=[];
function navToKnowArticle(key){
  const hadListener=_knowNavListeners.length>0;
  _knowNavListeners.slice().forEach(fn=>fn(key));
  if(hadListener){ _knowNavKey=null; }
  else { _knowNavKey=key; if(_setKnowSeg) _setKnowSeg('read'); }
}
function takePendingKnowArt(){ const k=_knowNavKey; _knowNavKey=null; return k; }
function subscribeKnowNav(fn){ _knowNavListeners.push(fn); return ()=>{ _knowNavListeners=_knowNavListeners.filter(f=>f!==fn); }; }
function tabView(id){
  switch(id){
    case 'pre': return <PreMatch/>;
    case 'table': return <AtTable/>;
    case 'log': return <MatchLog/>;
    case 'train': return <Training/>;
    case 'know': return <KnowTab/>;
    default: return null;
  }
}
function Seg({val,set,opts}){
  return (
    <div className="modeseg" style={{alignSelf:'center',margin:'4px 0 10px',maxWidth:'100%'}}>
      {opts.map(([k,t])=><button key={k} className={val===k?'on':''} onClick={()=>set(k)}>{t}</button>)}
    </div>
  );
}
/* Các nhóm mục con (segment) cho phép đổi thứ tự */
const SEG_DEFS={
  table:{lab:'Thi đấu',   items:[['breathe','🫁 Nhịp thở'],['anchor','🎯 Neo mắt'],['cue','🔔 Nhắc nhở'],['live','🔴 Đang đấu'],['positions','🎱 Điều bi'],['routine','✓ Routine']]},
  train:{lab:'Rèn luyện', items:[['summary','📊 Tổng hợp'],['drills','🎯 Bài tập'],['runout','🗺️ Run-out'],['clock','⏱ Đồng hồ'],['metro','🎵 Nhịp']]},
  log:  {lab:'Nhật ký',   items:[['log','Lịch sử'],['opps','Đối thủ']]},
  know: {lab:'Kiến thức', items:[['read','📖 Đọc'],['review','🎴 Ôn luyện']]},
};
function segKeys(group){
  const def=SEG_DEFS[group].items.map(i=>i[0]);
  const saved=(store.get('nc.segorder',{})||{})[group];
  const base=Array.isArray(saved)? saved.filter(k=>def.includes(k)) : [];
  def.forEach(k=>{ if(!base.includes(k)) base.push(k); });
  return base;
}
function orderedOpts(group){
  const map={}; SEG_DEFS[group].items.forEach(i=>{ map[i[0]]=i; });
  return segKeys(group).map(k=>map[k]);
}
/* MindTab đã gộp: Nhịp thở + Nhắc nhở chuyển sang tab Thi đấu (AtTable), Nhạc về Tâm và Thân (PreMatch). */

/* ---- Tâm và Thân: mindset + khởi động + nhạc ---- */
const STRETCHES=[
  {n:'Xoay cổ tay',        h:'Đan hai tay, xoay cổ tay theo cả hai chiều.', s:25},
  {n:'Duỗi, gập cổ tay',    h:'Duỗi thẳng tay, kéo nhẹ bàn tay lên rồi xuống.', s:25},
  {n:'Xoay vai',           h:'Xoay hai vai ra sau, rồi ra trước, biên độ rộng.', s:25},
  {n:'Kéo giãn vai sau',   h:'Đưa một tay ngang ngực, tay kia ép nhẹ; đổi bên.', s:25},
  {n:'Nghiêng và xoay cổ',  h:'Nghiêng đầu sang hai bên rồi xoay nhẹ, không giật.', s:20},
  {n:'Vặn nhẹ thân/hông',  h:'Hai tay chống hông, xoay eo mở khớp hông.', s:20},
  {n:'Bung và nắm ngón tay',h:'Nắm chặt rồi xòe mạnh các ngón 10 lần, làm nóng bàn tay.', s:20},
  {n:'Xoay cánh tay',      h:'Vẽ vòng tròn lớn bằng cả cánh tay, đổi hai chiều.', s:20},
  {n:'Ép ngón và cổ tay',   h:'Duỗi thẳng tay, dùng tay kia kéo nhẹ các ngón về sau.', s:20},
  {n:'Nghiêng thân',       h:'Một tay giơ cao, nghiêng người sang bên; đổi bên.', s:20},
  {n:'Hít thở sâu',        h:'Ba hơi thở sâu, thả lỏng vai và hàm trước khi vào trận.', s:15},
];
const WAR_QUOTES=[
  'Vào bàn là để thắng, không phải để hy vọng.',
  'Áp lực là đặc quyền: chỉ kẻ mạnh mới được đứng đây.',
  'Đối thủ cũng đang run. Việc của mày là bình tĩnh hơn.',
  'Mỗi cú là một trận nhỏ. Thắng từng cú là thắng cả ván.',
  'Không có cú may rủi, chỉ có chuẩn bị gặp cơ hội.',
  'Đánh như thể mày đã thắng. Tự tin dẫn đường cơ.',
  'Ai cũng đánh hỏng. Người thắng là người bình tĩnh lại sau cú hỏng.',
  'Tập trung vào cú trước mặt. Cúp vô địch tính sau.',
  'Bàn này là của mày. Cứ đòi lấy nó.',
  'Càng căng càng chậm lại. Bản lĩnh nằm ở hơi thở.',
  'Đầu lạnh, tim nóng: đó là cách thắng.',
  'Đã cầm cơ thì chơi tới cùng. Sợ thua thì đừng đánh.',
  'Người giỏi không đợi cảm hứng, họ dựa vào thói quen.',
  'Lì đòn, giữ vững, kết liễu khi có cơ hội.',
  'Thắng bắt đầu từ cú phá. Vào bàn với khí thế.',
  'Không ai thắng bằng cách sợ thua. Đánh để thắng.',
  'Mỗi cú dễ là một điểm. Đừng coi thường cú nào.',
  'Bình tĩnh khi dẫn, lì đòn khi bị rượt.',
  'Tay vẫn run mà cú bắn vẫn chuẩn, thế là tự tin.',
  'Đối thủ mạnh giúp mày giỏi lên. Cảm ơn rồi đánh bại họ.',
  'Tập trung vào quy trình, điểm số tự tới.',
  'Cú quan trọng nhất là cú tiếp theo.',
  'Thắng cái đầu trước, thắng cái bàn sau.',
  'Áp lực là khi mày quan tâm. Biến nó thành tập trung.',
  'Đừng đánh nhanh hơn, hãy đánh chắc hơn.',
  'Mỗi buổi tập là một viên gạch xây tường thành.',
  'Khi mệt mỏi, kỷ luật thay cho cảm hứng.',
  'Người vô địch là người đứng dậy thêm một lần.',
  'Làm chủ bi cái là làm chủ ván đấu.',
  'Không kiểm soát được đối thủ. Kiểm soát được cú của mày.',
  'Bàn không nói dối. Cứ đánh đúng, nó sẽ trả công.',
  'Thắng nhờ trăm cú nhàm chán, không nhờ một cú xuất thần.',
  'Bình tĩnh do bạn chọn lại ở từng cú, không ai sinh ra đã có.',
  'Đừng chứng minh cho ai. Chỉ đánh cú của mình.',
  'Cú khó cũng chỉ là cú dễ mà mày chưa tập đủ.',
  'Giữ nhịp của mày, đối thủ sẽ phải chơi theo.',
  'Thua một ván, học một bài. Không ván nào phí.',
  'Tay lạnh, đầu tỉnh, mắt trên bi mục tiêu.',
  'Đừng sợ cơ hội. Mày sinh ra để đứng ở đây.',
  'Khó khăn là bộ lọc, loại bỏ người vội vàng.',
  'Một cú phòng thủ đúng lúc đáng giá bằng ba cú ăn.',
  'Đánh chắc khi dẫn, đánh gan khi bị dồn.',
  'Cơ trong tay, thế trong đầu, thắng trong tim.',
  'Mỗi lần cúi xuống bàn là một lời hứa với chính mình.',
];
// Các câu "Mindset chiến đấu" cũ giờ được đưa vào danh sách Nhắc nhở (tag "Chiến đấu").
const WAR_CUES=WAR_QUOTES.map(t=>({tag:'Chiến đấu',t}));
const RESET_LINES=[
  'Một cú là một cú. Thở ra, làm lại.',
  'Quá khứ đã xong. Chỉ còn cú tiếp theo.',
  'Mày kiểm soát hơi thở, là kiểm soát được tay.',
  'Buông cú vừa rồi. Về với bàn lúc này.',
  'Chậm lại. Một hơi thở, một cú đánh.',
  'Bình tĩnh là vũ khí. Hít vào… thở ra…',
];
const RESET_PHASES=[['Hít vào',4,1.35],['Giữ',2,1.35],['Thở ra',6,1]];

/* ---- Nhắc nhở (chuông) — đọc kế hoạch tuần từ localStorage, không phụ thuộc state của Training ---- */
function useWeekReminders(){
  const [tick,setTick]=useState(0);
  useEffect(()=>{ const id=setInterval(()=>setTick(t=>t+1),4000); return ()=>clearInterval(id); },[]);
  return useMemo(()=>{
    const wp=store.get('nc.weekplan',null);
    if(!wp||!Array.isArray(wp.days)||wp.days.length!==7) return [];
    const curWeek=isoMonday(new Date());
    const dk=(d)=>d.toISOString().slice(0,10);
    const curWeekId=dk(curWeek);
    if(wp.week!==curWeekId) return [];
    const recs=store.get('nc.training',[])||[];
    const ghost=store.get('nc.ghost',[])||[];
    const dayDateStr=(i)=>{ const m=new Date(curWeek); m.setDate(m.getDate()+i); return dk(m); };
    const dayDone=(i)=>{ const day=wp.days[i]||{}; const dt=dayDateStr(i); const keys=day.keys||[];
      return recs.some(r=>r.date===dt&&keys.includes(r.drill)) || (day.ghost&&ghost.some(g=>g.date===dt)); };
    const todayIdx=(new Date().getDay()+6)%7;
    const items=[];
    for(let i=0;i<todayIdx;i++){ if(!dayDone(i)) items.push({key:'m'+i, text:'⚪ Bỏ lỡ buổi tập '+(WEEK_DOW[i]||'')+' tuần này'}); }
    if(!dayDone(todayIdx)) items.push({key:'t', text:'🟠 Hôm nay chưa hoàn thành buổi tập'});
    return items;
  },[tick]);
}
function NotifBell(){
  const [open,setOpen]=useState(false);
  const items=useWeekReminders();
  const count=items.length;
  const goTrain=()=>{ setOpen(false); NAV.go('train'); };
  return (
    <div className="notifwrap">
      <button className="iconbtn" onClick={()=>setOpen(o=>!o)} aria-label="Nhắc nhở">
        🔔
        {count>0 && <span className="notifbadge">{count>9?'9+':count}</span>}
      </button>
      {open && <>
        <div className="notifbackdrop" onClick={()=>setOpen(false)}/>
        <div className="notifpanel">
          <div className="notifhead">Nhắc nhở tuần này</div>
          {count===0
            ? <div className="notifempty">✅ Đang đúng kế hoạch tuần này, cứ giữ nhịp nhé!</div>
            : items.map(it=><button key={it.key} className="notifitem" onClick={goTrain}>{it.text}</button>)}
        </div>
      </>}
    </div>
  );
}

/* ================= App ================= */
function App(){
  const [order,setOrder]=useState(()=>mergeOrder(store.get('nc.taborder',null)));
  // Link `?bai=<key>` (tin Zalo báo bài mới) mở thẳng bài đó ở tab Kiến thức, rồi gỡ tham số
  // khỏi thanh địa chỉ để lần tải lại sau về màn mặc định. Key lạ thì bỏ qua, mở như thường.
  const [tab,setTab]=useState(()=>{
    try{
      const k=new URLSearchParams(location.search).get('bai');
      if(k && KNOWLEDGE.some(a=>a.key===k)){
        _knowNavKey=k; _pendingSeg={tab:'know',seg:'read'};
        history.replaceState(null,'',location.pathname);
        return 'know';
      }
    }catch(e){}
    return mergeOrder(store.get('nc.taborder',null))[0];
  });
  const [theme,setTheme]=useState(store.get('nc.theme','felt'));
  const [fsize,setFsize]=useState(store.get('nc.fontsize',FS_MAC_DINH));
  const [settings,setSettings]=useState(false);
  const [reset,setReset]=useState(false);
  const [cuser,setCuser]=useState(getCloudUser());
  const [cstatus,setCstatus]=useState(getCloudStatus());
  const tabRef=useRef(null);
  useEffect(()=>{applyTheme(theme);},[theme]);
  useEffect(()=>{applyFontSize(fsize);},[fsize]);
  useEffect(()=>{ const el=tabRef.current&&tabRef.current.querySelector('.tab.on'); if(el&&el.scrollIntoView) el.scrollIntoView({inline:'center',block:'nearest'}); },[tab,order]);
  useEffect(()=>{ const off=onCloud(()=>{ setCuser(getCloudUser()); setCstatus(getCloudStatus()); }); cloudInit(); return off; },[]);
  const saveOrder=(o)=>{ setOrder(o); store.set('nc.taborder',o); };
  NAV.go=(t,s)=>{ if(s) _pendingSeg={tab:t,seg:s}; setTab(t); };

  return (
    <div className="app">
      <div className="top">
        <div className="brand">
          <div className="logo">◉</div>
          <div><b>CueZen</b><small>Giữ tập trung khi đứng bàn</small></div>
        </div>
        <div style={{display:'flex',gap:8,alignItems:'center'}}>
          <button className="resetBtn" onClick={()=>setReset(true)}>⟳ Reset</button>
          <NotifBell/>
          <button className="iconbtn" onClick={()=>setSettings(true)} aria-label="Cài đặt">⚙️</button>
        </div>
      </div>

      <div className="body"><div key={tab} className="tabfade">{tabView(tab)}</div></div>

      <div className="tabs" ref={tabRef}>
        {order.map(id=>{ const d=TAB_DEFS.find(t=>t.id===id); return d&&<TabBtn key={id} id={id} cur={tab} set={setTab} ico={d.ico} lab={d.lab}/>; })}
      </div>

      {settings && <Settings theme={theme} setTheme={setTheme} fsize={fsize} setFsize={setFsize} order={order} setOrder={saveOrder} cuser={cuser} cstatus={cstatus} close={()=>setSettings(false)}/>}
      {reset && <ResetOverlay close={()=>setReset(false)}/>}
    </div>
  );
}
/* ---------- Biểu tượng nét cho thanh dưới và nhãn mục ----------
   Emoji đổi hình theo từng hệ điều hành và lệch chân dòng, nên thanh điều hướng
   — thứ hiện ở MỌI màn — không được dùng emoji (luật mục 28, điều 6). */
const _sIco={fill:'none',stroke:'currentColor',strokeWidth:1.8,strokeLinecap:'round',strokeLinejoin:'round'};
const _svg=(p,size)=>(<svg viewBox="0 0 24 24" width={size||22} height={size||22} aria-hidden="true" style={{display:'block'}}>{p}</svg>);
function IcoTab({n,size}){
  if(n==='pre')   return _svg(<><circle cx="12" cy="5.2" r="2.2" {..._sIco}/><path d="M12 7.6v5.2M8.4 19.4l3.6-6.6 3.6 6.6M6.6 11.2l5.4 1.6 5.4-1.6" {..._sIco}/></>,size);
  if(n==='table') return _svg(<><circle cx="9.4" cy="14.6" r="5.4" {..._sIco}/><path d="M9.4 11.4v6.4M6.2 14.6h6.4" {..._sIco}/><path d="M13.6 10.4L20.4 3.6" {..._sIco}/><path d="M12 12l2.2 2.2" {..._sIco} strokeWidth="1.2"/></>,size);
  if(n==='log')   return _svg(<><path d="M6.4 3.6h11.2a1.4 1.4 0 0 1 1.4 1.4v14a1.4 1.4 0 0 1-1.4 1.4H6.4a1.4 1.4 0 0 1-1.4-1.4V5a1.4 1.4 0 0 1 1.4-1.4z" {..._sIco}/><path d="M8.8 3.6v16.8M11.6 8.4h4.4M11.6 12h4.4" {..._sIco}/></>,size);
  if(n==='train') return _svg(<><path d="M4 18.4l4.6-5 3.4 3.2 6-7.4" {..._sIco}/><path d="M14.4 9.2h3.8v3.8" {..._sIco}/></>,size);
  if(n==='know')  return _svg(<><path d="M12 6.8C10.4 5.2 8.2 4.6 4.6 4.6v12.8c3.6 0 5.8.6 7.4 2.2 1.6-1.6 3.8-2.2 7.4-2.2V4.6c-3.6 0-5.8.6-7.4 2.2z" {..._sIco}/><path d="M12 6.8v12.8" {..._sIco}/></>,size);
  if(n==='giancơ')return _svg(<><circle cx="12" cy="4.8" r="2" {..._sIco}/><path d="M12 7v4.4M4.8 8.6l7.2 2.8 7.2-2.8M8 19.6l4-8 4 8" {..._sIco}/></>,size);
  if(n==='nhac')  return _svg(<><path d="M9.4 17.2V6.4l8.2-1.8v10.8" {..._sIco}/><circle cx="7.2" cy="17.6" r="2.4" {..._sIco}/><circle cx="15.4" cy="15.4" r="2.4" {..._sIco}/></>,size);
  if(n==='kiem')  return _svg(<><path d="M18.6 4.4l-8 8M5.4 4.4l8.6 8.6" {..._sIco}/><path d="M4.2 17.4l2.6 2.6 3.2-3.2-2.6-2.6zM19.8 17.4l-2.6 2.6-3.2-3.2 2.6-2.6z" {..._sIco}/></>,size);
  return null;
}
function TabBtn({id,cur,set,ico,lab}){
  return <button className={'tab'+(cur===id?' on':'')} onClick={()=>set(id)}>
    <span className="ico"><IcoTab n={id} size={22}/></span>{lab}
  </button>;
}

/* ---------- buzz ---------- */
function buzz(ms){ try{ if(navigator.vibrate) navigator.vibrate(ms); }catch(e){} }
let _ac=null;
function beep(freq,dur,vol){
  freq=freq||880; dur=dur||0.09; vol=vol||0.4;
  try{
    if(!_ac) _ac=new (window.AudioContext||window.webkitAudioContext)();
    const c=_ac; if(c.state==='suspended') c.resume();
    const o=c.createOscillator(), g=c.createGain(), t=c.currentTime;
    o.frequency.value=freq; o.type='sine'; o.connect(g); g.connect(c.destination);
    g.gain.setValueAtTime(0.0001,t);
    g.gain.exponentialRampToValueAtTime(vol,t+0.005);
    g.gain.exponentialRampToValueAtTime(0.0001,t+dur);
    o.start(t); o.stop(t+dur+0.02);
  }catch(e){}
}

/* ================= Đếm nhịp (metronome) ================= */
function Metronome(){
  const [bpm,setBpm]=useState(()=>store.get('nc.bpm',55));
  const [on,setOn]=useState(false);
  const [beat,setBeat]=useState(0);
  const [sound,setSound]=useState(()=>store.get('nc.metroSound',true));
  const acRef=useRef(null), soundRef=useRef(sound), tapRef=useRef([]), timer=useRef(null);
  useEffect(()=>{ soundRef.current=sound; store.set('nc.metroSound',sound); },[sound]);
  useEffect(()=>{ store.set('nc.bpm',bpm); },[bpm]);

  const click=()=>{
    if(!soundRef.current) return;
    try{
      if(!acRef.current) acRef.current=new (window.AudioContext||window.webkitAudioContext)();
      const c=acRef.current; if(c.state==='suspended') c.resume();
      const o=c.createOscillator(), g=c.createGain(), t=c.currentTime;
      o.frequency.value=1000; o.connect(g); g.connect(c.destination);
      g.gain.setValueAtTime(0.0001,t);
      g.gain.exponentialRampToValueAtTime(0.5,t+0.004);
      g.gain.exponentialRampToValueAtTime(0.0001,t+0.05);
      o.start(t); o.stop(t+0.06);
    }catch(e){}
  };
  useEffect(()=>{
    if(!on){ clearInterval(timer.current); return; }
    const tick=()=>{ setBeat(b=>b+1); click(); buzz(25); };
    tick();
    timer.current=setInterval(tick,60000/bpm);
    return ()=>clearInterval(timer.current);
  },[on,bpm]);

  const tap=()=>{
    const t=Date.now(), a=tapRef.current;
    if(a.length && t-a[a.length-1]>2000) a.length=0;
    a.push(t); if(a.length>5) a.shift();
    if(a.length>=2){
      let s=0; for(let i=1;i<a.length;i++) s+=a[i]-a[i-1];
      const b=Math.round(60000/(s/(a.length-1)));
      setBpm(Math.max(30,Math.min(120,b)));
    }
  };
  const ang = on ? (beat%2===0? 15 : -15) : 0;
  return (
    <div className="metro">
      <div className="pendwrap">
        <div className="pend" style={{transform:`rotate(${ang}deg)`,
          transitionDuration:on?(60/bpm)+'s':'.3s',transitionTimingFunction:'ease-in-out'}}>
          <div className="bob"/><div className="arm"/>
        </div>
        <div className="pivot"/>
      </div>
      <div className="bpmbox">
        <button onClick={()=>setBpm(b=>Math.max(30,b-1))}>－</button>
        <div className="bpmnum"><b>{bpm}</b><small>BPM</small></div>
        <button onClick={()=>setBpm(b=>Math.min(120,b+1))}>＋</button>
      </div>
      <input type="range" min="30" max="120" value={bpm} onChange={e=>setBpm(+e.target.value)}/>
      <div className="presets" style={{justifyContent:'center'}}>
        {[50,55,60,72].map(p=><button key={p} className={'chip'+(bpm===p?' on':'')} onClick={()=>setBpm(p)}>{p}</button>)}
        <button className="chip" onClick={tap}>👆 Gõ nhịp</button>
      </div>
      <div className="clockbtns" style={{maxWidth:330}}>
        <button className="btn acc" onClick={()=>setOn(o=>!o)}>{on?'⏸ Dừng':'▶ Bắt đầu'}</button>
        <button className="btn ghost" onClick={()=>setSound(s=>!s)}>{sound?'🔊 Tiếng':'🔇 Tắt tiếng'}</button>
      </div>
      <div className="muted" style={{fontSize:'0.8125rem',textAlign:'center',maxWidth:320,lineHeight:1.5}}>
        Đưa cơ theo tiếng tách để nhịp tay đều và mượt. Chậm (50-60) cho cú chuẩn xác.
      </div>
    </div>
  );
}

/* ================= Nhịp thở (Box / 4-7-8) ================= */
function Breathe(){
  const [pk,setPk]=useState(()=>store.get('nc.breath','box'));
  const pat=BREATH.find(p=>p.key===pk)||BREATH[0];
  const phases=pat.phases;
  const [on,setOn]=useState(false);
  const [pi,setPi]=useState(0);
  const [left,setLeft]=useState(phases[0][1]);
  const [cycles,setCycles]=useState(0);
  const ref=useRef(null);

  useEffect(()=>{ store.set('nc.breath',pk); setOn(false); setPi(0); setLeft(pat.phases[0][1]); setCycles(0); },[pk]);

  useEffect(()=>{
    if(!on){ clearInterval(ref.current); return; }
    ref.current=setInterval(()=>{
      setLeft(l=>{
        if(l>1) return l-1;
        setPi(p=>{ const np=(p+1)%phases.length; if(np===0) setCycles(c=>c+1); buzz(60); return np; });
        return phases[(pi+1)%phases.length][1];
      });
    },1000);
    return ()=>clearInterval(ref.current);
  },[on,pi,pk]);

  const start=()=>{ setPi(0); setLeft(phases[0][1]); setCycles(0); setOn(true); buzz(60); };
  const stop=()=>{ setOn(false); };

  const ph=phases[pi];
  return (
    <div className="breathe">
      <div className="presets" style={{justifyContent:'center'}}>
        {BREATH.map(p=><button key={p.key} className={'chip'+(pk===p.key?' on':'')} onClick={()=>setPk(p.key)}>{p.name}</button>)}
      </div>
      <div className="orb" style={{transform:`scale(${on?ph[2]:1.1})`,transitionDuration: on?ph[1]+'s':'.6s'}}>
        <div>
          <div className="ph">{on?ph[0]:'Sẵn sàng'}</div>
          <div className="ct">{on?left:pat.phases.map(p=>p[1]).join('·')}</div>
        </div>
      </div>
      <div className="sub">
        {pat.note}<br/>
        {on? <b style={{color:'var(--gold)'}}>{cycles} vòng hoàn thành</b> : 'Làm 3-4 vòng để tay vững trước cú khó.'}
      </div>
      {on
        ? <button className="btn ghost wide" onClick={stop}>⏹ Dừng</button>
        : <button className="btn acc wide" onClick={start}>▶ Bắt đầu thở</button>}
    </div>
  );
}

/* ================= Routine ================= */
function Routine(){
  const [steps,setSteps]=useState(()=>store.get('nc.routine',DEFAULT_ROUTINE));
  const [done,setDone]=useState(()=>steps.map(()=>false));
  const [edit,setEdit]=useState(false);

  useEffect(()=>{ setDone(d=> steps.map((_,i)=> d[i]||false)); },[steps]);

  const cur = done.findIndex(x=>!x);
  const toggle=(i)=> setDone(d=> d.map((x,j)=> j===i?!x:x));
  const reset=()=> setDone(steps.map(()=>false));
  const allDone = done.length>0 && done.every(Boolean);

  return (
    <div style={{display:'flex',flexDirection:'column',flex:1}}>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}>
        <div className="h">Quy trình trước cú đánh</div>
        <button className="chip" onClick={()=>setEdit(true)}>✎ Sửa</button>
      </div>
      <div className="steps">
        {steps.map((s,i)=>
          <div key={i} className={'step'+(done[i]?' done':'')+(!done[i]&&i===cur?' cur':'')} onClick={()=>toggle(i)}>
            <div className="n">{done[i]?'✓':i+1}</div>
            <div className="tx">{s.t}{s.s&&<small>{s.s}</small>}</div>
          </div>)}
      </div>
      <div className="rowbtns">
        <button className="btn acc" onClick={reset}>{allDone?'🎯 Xong! Làm lại':'↺ Lượt mới'}</button>
      </div>
      {edit && <RoutineEdit steps={steps} save={(s)=>{setSteps(s);store.set('nc.routine',s);setEdit(false);}}
                close={()=>setEdit(false)}/>}
    </div>
  );
}
function RoutineEdit({steps,save,close}){
  const [list,setList]=useState(steps.map(s=>({...s})));
  const upd=(i,k,v)=>setList(l=>l.map((s,j)=>j===i?{...s,[k]:v}:s));
  const add=()=>setList(l=>[...l,{t:'Bước mới',s:''}]);
  const del=(i)=>setList(l=>l.filter((_,j)=>j!==i));
  return (
    <div className="scrim" onClick={close}>
      <div className="sheet" onClick={e=>e.stopPropagation()}>
        <h3>Sửa quy trình</h3>
        {list.map((s,i)=>
          <div key={i} style={{marginBottom:12,paddingBottom:12,borderBottom:'1px solid var(--line)'}}>
            <div className="editrow">
              <input value={s.t} onChange={e=>upd(i,'t',e.target.value)} placeholder="Tên bước"/>
              <button className="x" onClick={()=>del(i)}>✕</button>
            </div>
            <div className="editrow"><input value={s.s||''} onChange={e=>upd(i,'s',e.target.value)} placeholder="Ghi chú (tuỳ chọn)"/></div>
          </div>)}
        <button className="btn ghost wide" onClick={add} style={{marginBottom:10}}>＋ Thêm bước</button>
        <div className="rowbtns">
          <button className="btn ghost" onClick={()=>{save(DEFAULT_ROUTINE);}}>↺ Mặc định</button>
          <button className="btn" onClick={()=>save(list.filter(s=>s.t.trim()))}>Lưu</button>
        </div>
      </div>
    </div>
  );
}

/* ================= Cue ================= */
function Cue(){
  const [votes,setVotes]=useState(()=>store.get('nc.cuevotes',{}));      // {text:'up'|'down'} — 'down' = tự bỏ khỏi danh sách
  const [custom,setCustom]=useState(()=>store.get('nc.customcues',[]));  // [{tag,t}] do người dùng tạo
  const [newT,setNewT]=useState(''); const [addOpen,setAddOpen]=useState(false);
  const all=[...custom,...CUES,...WAR_CUES];
  const pool=all.filter(c=>votes[c.t]!=='down');
  const pick=(arr,not)=>{ const a=arr.filter(c=>!not||c.t!==not.t); if(!a.length) return arr[0]||null; return a[Math.floor(Math.random()*a.length)]; };
  const [cur,setCur]=useState(()=>{ const p=[...store.get('nc.customcues',[]),...CUES,...WAR_CUES].filter(c=>(store.get('nc.cuevotes',{})[c.t])!=='down'); return p.length?p[Math.floor((Date.now()/1000)%p.length)]:null; });
  const saveV=(v)=>{ setVotes(v); store.set('nc.cuevotes',v); };
  const saveC=(l)=>{ setCustom(l); store.set('nc.customcues',l); };
  const next=()=>setCur(pick(pool,cur));
  const like=()=>{ if(!cur) return; const v={...votes}; if(v[cur.t]==='up') delete v[cur.t]; else v[cur.t]='up'; saveV(v); };
  const dislike=()=>{ if(!cur) return; const v={...votes}; v[cur.t]='down'; saveV(v); const np=all.filter(c=>v[c.t]!=='down'); setCur(np.length?pick(np,cur):null); };
  const addCue=()=>{ const t=newT.trim(); if(t && !all.some(c=>c.t===t)){ const nc={tag:'Của tôi',t}; const l=[nc,...custom]; saveC(l); if(votes[t]==='down'){ const v={...votes}; delete v[t]; saveV(v); } setCur(nc); } setNewT(''); setAddOpen(false); };
  const delCustom=(t)=>{ const l=custom.filter(c=>c.t!==t); saveC(l); const np=[...l,...CUES].filter(c=>votes[c.t]!=='down'); setCur(np.length?pick(np,cur):null); };
  const restore=()=>{ const v={}; Object.keys(votes).forEach(k=>{ if(votes[k]==='up') v[k]='up'; }); saveV(v); const np=all.filter(c=>v[c.t]!=='down'); setCur(np.length?np[Math.floor((Date.now()/1000)%np.length)]:null); };
  const hidden=Object.values(votes).filter(x=>x==='down').length;
  const liked=cur&&votes[cur.t]==='up';
  const isCustom=cur&&custom.some(c=>c.t===cur.t);
  return (
    <div className="cue">
      {(pool.length>0 && cur) ? <>
        <div className="card cuecard" onClick={next}>
          <div className="tag">{cur.tag}</div>
          <div className="t">{cur.t}</div>
          {/* src: tên bài Kiến thức mà câu này được bôi đen lưu ra — để lần theo lại nguồn. */}
          {cur.src && <div className="csrc">📚 {cur.src}</div>}
        </div>
        <div style={{display:'flex',gap:8,marginTop:10}}>
          <button className="btn ghost" style={{flex:'0 0 auto',color:liked?'var(--gold)':'var(--text)'}} onClick={like}>{liked?'❤️':'🤍'} Thích</button>
          <button className="btn ghost" style={{flex:'0 0 auto'}} onClick={dislike}>👎 Bỏ câu</button>
          <button className="btn acc" style={{flex:1}} onClick={next}>🔀 Câu khác</button>
        </div>
        {isCustom && <button className="chip" style={{marginTop:8}} onClick={()=>delCustom(cur.t)}>🗑 Xoá câu của tôi</button>}
      </> : (
        <div className="card" style={{padding:18,textAlign:'center'}}>
          <div className="muted" style={{fontSize:'0.875rem',marginBottom:10}}>Bạn đã bỏ hết câu nhắc.</div>
          {hidden>0 && <button className="btn ghost wide" onClick={restore}>↺ Khôi phục {hidden} câu đã bỏ</button>}
        </div>
      )}
      {addOpen ? (
        <div className="editrow" style={{marginTop:10}}>
          <input value={newT} autoFocus onChange={e=>setNewT(e.target.value)} onKeyDown={e=>{ if(e.key==='Enter') addCue(); }} placeholder="Nhập câu nhắc của bạn…"/>
          <button className="btn acc" style={{flex:'0 0 auto'}} onClick={addCue}>Thêm</button>
        </div>
      ) : (
        <button className="btn ghost wide" style={{marginTop:10}} onClick={()=>setAddOpen(true)}>＋ Tạo câu nhắc nhở</button>
      )}
      {hidden>0 && pool.length>0 && <button className="chip" style={{marginTop:8}} onClick={restore}>↺ Bỏ ẩn {hidden} câu</button>}
      <div className="muted" style={{fontSize:'0.8125rem',marginTop:8}}>Chạm thẻ để đổi câu · 👎 Bỏ câu là tự ẩn khỏi danh sách.</div>
    </div>
  );
}

/* ================= Settings ================= */
function Settings({theme,setTheme,fsize,setFsize,order,setOrder,cuser,cstatus,close}){
  const fileRef=useRef(null);
  const [email,setEmail]=useState(''); const [pass,setPass]=useState(''); const [amsg,setAmsg]=useState(''); const [busy,setBusy]=useState(false);
  const [showPass,setShowPass]=useState(false);
  const [chOpen,setChOpen]=useState(false); const [npass,setNpass]=useState(''); const [npass2,setNpass2]=useState(''); const [npMsg,setNpMsg]=useState(''); const [npBusy,setNpBusy]=useState(false);
  const changePass=async()=>{ if(npass.length<6){ setNpMsg('Mật khẩu tối thiểu 6 ký tự.'); return; } if(npass!==npass2){ setNpMsg('Hai ô mật khẩu chưa khớp.'); return; }
    setNpBusy(true); setNpMsg('');
    try{ await cloudChangePassword(npass); setNpMsg('✓ Đã đổi mật khẩu. Dùng mật khẩu mới này để đăng nhập trên điện thoại.'); setNpass(''); setNpass2(''); }
    catch(err){ setNpMsg('Lỗi: '+(err.message||'không đổi được mật khẩu')); }
    setNpBusy(false); };
  const KEYS=SYNC_KEYS;   // sao lưu dùng chung danh sách với đồng bộ đám mây (một nguồn duy nhất)
  const [sego,setSego]=useState(()=>store.get('nc.segorder',{})||{});
  const segOrderOf=(g)=>{ const def=SEG_DEFS[g].items.map(i=>i[0]); const saved=Array.isArray(sego[g])?sego[g].filter(k=>def.includes(k)):[]; def.forEach(k=>{ if(!saved.includes(k)) saved.push(k); }); return saved; };
  const moveSeg=(g,i,dir)=>{ const arr=segOrderOf(g).slice(); const j=i+dir; if(j<0||j>=arr.length) return; const x=arr[i]; arr[i]=arr[j]; arr[j]=x; const next={...sego,[g]:arr}; setSego(next); store.set('nc.segorder',next); };
  const doAuth=async()=>{ const e=email.trim(); if(!e||!pass){ setAmsg('Nhập email và mật khẩu.'); return; } if(pass.length<6){ setAmsg('Mật khẩu tối thiểu 6 ký tự.'); return; }
    setBusy(true); setAmsg('');
    try{ await cloudSignIn(e,pass); setAmsg(''); cloudFreshLogin(); }
    catch(err){
      if(/invalid login credentials/i.test(err.message||'')){
        try{
          const d=await cloudSignUp(e,pass);
          if(d.session){ setAmsg('Đã tạo tài khoản.'); cloudFreshLogin(); }
          else {
            // Không có session (nếu project bật xác nhận email) → backend đã tự xác nhận, thử đăng nhập lại luôn.
            try{ await cloudSignIn(e,pass); setAmsg('Đã tạo tài khoản.'); cloudFreshLogin(); }
            catch(e3){ setAmsg('Email này đã có tài khoản. Kiểm tra lại mật khẩu rồi thử lại.'); }
          }
        }
        catch(e2){
          if(/already|registered|exists/i.test(e2.message||'')) setAmsg('Email đã có tài khoản. Nhập đúng mật khẩu để đăng nhập.');
          else setAmsg('Lỗi: '+(e2.message||'không đăng ký được'));
        }
      } else setAmsg('Lỗi: '+(err.message||'không đăng nhập được'));
    }
    setBusy(false); };
  const statusTxt={off:'', syncing:'⟳ đang đồng bộ…', synced:'✓ đã đồng bộ', error:'⚠️ lỗi đồng bộ'}[cstatus]||'';
  const moveTab=(i,dir)=>{ const j=i+dir; if(j<0||j>=order.length) return; const o=order.slice(); const x=o[i]; o[i]=o[j]; o[j]=x; setOrder(o); };
  const exportData=()=>{
    const data={}; KEYS.forEach(k=>{ const v=localStorage.getItem(k); if(v!=null) data[k]=v; });
    const blob=new Blob([JSON.stringify({app:'nhipco',version:1,exportedAt:todayStr(),data},null,2)],{type:'application/json'});
    const url=URL.createObjectURL(blob);
    const a=document.createElement('a'); a.href=url; a.download='nhipco-backup-'+todayStr()+'.json';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(url),1500);
  };
  const importData=(e)=>{
    const f=e.target.files&&e.target.files[0]; e.target.value='';
    if(!f) return;
    const r=new FileReader();
    r.onload=()=>{
      try{
        const obj=JSON.parse(r.result); const data=(obj&&obj.data)?obj.data:obj;
        if(!data||typeof data!=='object') throw 0;
        const keys=Object.keys(data).filter(k=>k.indexOf('nc.')===0);
        if(!keys.length) throw 0;
        if(!window.confirm('Nhập sẽ ghi đè dữ liệu hiện tại trên máy này. Tiếp tục?')) return;
        keys.forEach(k=>localStorage.setItem(k, typeof data[k]==='string'?data[k]:JSON.stringify(data[k])));
        if(cuser){ localStorage.removeItem('nc._syncAt'); cloudPush().finally(()=>location.reload()); }
        else location.reload();
      }catch(err){ window.alert('File sao lưu không hợp lệ.'); }
    };
    r.readAsText(f);
  };
  const loadDemo=()=>{
    const d=(n)=>{ const t=new Date(); t.setDate(t.getDate()-n); return t.toISOString().slice(0,10); };
    const M=[
      {id:'demoW1',date:d(1),opp:'Tuấn',result:'W',score:'7-5',game:'9-bi',feel:4,mistakes:['Cắt mỏng hỏng','Nóng vội'],mistakeCounts:{'Cắt mỏng hỏng':3},note:'Phá tốt nhưng cắt mỏng còn run. Giữ đầu yên hơn ở cú quyết định.'},
      {id:'demoL1',date:d(3),opp:'Hùng',result:'L',score:'4-7',game:'10-bi',feel:2,mistakes:['Mất vị trí bi cái','Căn băng kém'],note:'Ra bi kém, hay bị kẹt; đọc bàn sai vài ván.'},
      {id:'demoW2',date:d(6),opp:'Tuấn',result:'W',score:'7-6',game:'9-bi',feel:5,mistakes:['Lực quá mạnh'],note:'Trận hay, bình tĩnh lúc bị rượt.'},
      {id:'demoL2',date:d(9),opp:'Minh',result:'L',score:'5-7',game:'10-bi',feel:3,mistakes:['Bỏ lỡ cú dễ','Run tay khi căng'],mistakeCounts:{'Bỏ lỡ cú dễ':2},note:'Trượt 2 cú dễ ở cuối vì căng tay.'},
      {id:'demoW3',date:d(12),opp:'Hùng',result:'W',score:'7-4',game:'10-bi',feel:4,mistakes:['Nhổm người sớm'],note:'Khá ổn, giữ được nhịp đưa cơ.'},
    ];
    const P=[
      {id:'demoP1',date:d(3),cue:{x:24,y:36},obj:{x:54,y:22},nxt:{x:80,y:38},tip:{x:-0.4,y:0.5},power:0.6,note:'Bi cụm sát băng, điều bi ra bị kẹt.',done:false},
      {id:'demoP2',date:d(6),cue:{x:30,y:20},obj:{x:60,y:34},nxt:{x:40,y:44},tip:{x:0.3,y:-0.5},power:0.5,note:'Rút bi về nhưng quá đà, mất vị trí.',done:false},
    ];
    const T=[
      {id:'demoT1',date:d(2),drill:'stop',score:7,max:10},
      {id:'demoT2',date:d(2),drill:'cutladder',score:3,max:5},
      {id:'demoT3',date:d(4),drill:'lineup',score:9,max:15},
      {id:'demoT4',date:d(7),drill:'follow_draw',score:6,max:10},
    ];
    const merge=(key,demo)=>{ const cur=store.get(key,[])||[]; const ids=new Set(cur.map(x=>x.id)); const add=demo.filter(x=>!ids.has(x.id)); store.set(key,[...add,...cur]); };
    if(!window.confirm('Nạp dữ liệu mẫu (5 trận, 2 thế bi, vài buổi tập) để xem thử? Dữ liệu mẫu được thêm vào dữ liệu hiện có, xoá lại được sau.')) return;
    merge('nc.matches',M); merge('nc.positions',P); merge('nc.training',T);
    if(cuser){ localStorage.removeItem('nc._syncAt'); cloudPush().finally(()=>location.reload()); } else location.reload();
  };
  const clearAll=()=>{
    if(!window.confirm('Xoá toàn bộ dữ liệu (trận, thế bi, lỗi, tập luyện...) trên máy này? Cài đặt và giao diện được giữ lại. Không hoàn tác được.')) return;
    DATA_KEYS.forEach(k=>localStorage.removeItem(k));
    if(cuser){ localStorage.removeItem('nc._syncAt'); cloudPush().finally(()=>location.reload()); } else location.reload();
  };
  return (
    <div className="scrim" onClick={close}>
      <div className="sheet" onClick={e=>e.stopPropagation()}>
        <h3>Cài đặt</h3>
        <div className="field">
          <label>☁️ Đồng bộ đám mây</label>
          {!SB_OK
            ? <div className="muted small">Không kết nối được máy chủ đồng bộ (cần Internet).</div>
            : cuser
              ? <>
                  <div className="muted small">Đã đăng nhập: <b style={{color:'var(--soft)'}}>{cuser.email}</b> {statusTxt&&<span> · {statusTxt}</span>}</div>
                  <div style={{display:'flex',gap:8,marginTop:8}}>
                    <button className="btn ghost" style={{flex:1}} onClick={cloudPullManual}>⟳ Tải dữ liệu mây về</button>
                    <button className="btn ghost" onClick={cloudSignOut}>Đăng xuất</button>
                  </div>
                  <div className="muted" style={{fontSize:'0.71875rem',marginTop:6,lineHeight:1.5}}>Dữ liệu tự lưu lên mây khi bạn thay đổi. Đăng nhập cùng email trên máy khác để dùng chung.</div>
                  {!chOpen
                    ? <button className="btn ghost" style={{marginTop:8,fontSize:'0.8125rem'}} onClick={()=>{setChOpen(true);setNpMsg('');}}>🔑 Đổi mật khẩu</button>
                    : <div style={{marginTop:8,padding:10,border:'1px solid var(--line)',borderRadius:11,background:'var(--card2)'}}>
                        <div className="muted small" style={{marginBottom:8}}>Đặt mật khẩu mới cho <b style={{color:'var(--soft)'}}>{cuser.email}</b> (không cần mật khẩu cũ). Dùng mật khẩu mới này để đăng nhập trên điện thoại.</div>
                        <div style={{display:'flex',gap:6,alignItems:'stretch',marginBottom:6}}>
                          <input type={showPass?'text':'password'} value={npass} onChange={e=>setNpass(e.target.value)} placeholder="Mật khẩu mới (≥6 ký tự)" style={{flex:1,minWidth:0}}/>
                          <button type="button" className="btn ghost" onClick={()=>setShowPass(s=>!s)} style={{padding:'0 12px',fontSize:'1rem'}} aria-label={showPass?'Ẩn mật khẩu':'Hiện mật khẩu'}>{showPass?'🙈':'👁'}</button>
                        </div>
                        <input type={showPass?'text':'password'} value={npass2} onChange={e=>setNpass2(e.target.value)} placeholder="Nhập lại mật khẩu mới" style={{width:'100%'}}/>
                        <div style={{display:'flex',gap:8,marginTop:8}}>
                          <button className="btn acc" style={{flex:1}} disabled={npBusy} onClick={changePass}>{npBusy?'…':'Lưu mật khẩu mới'}</button>
                          <button className="btn ghost" onClick={()=>{setChOpen(false);setNpass('');setNpass2('');setNpMsg('');}}>Huỷ</button>
                        </div>
                        {npMsg && <div className="muted small" style={{marginTop:6,lineHeight:1.5}}>{npMsg}</div>}
                      </div>}
                </>
              : <>
                  <div className="muted small" style={{marginBottom:8}}>Đăng nhập để đồng bộ nhật ký và dữ liệu giữa máy tính với điện thoại.</div>
                  <input type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="Email" style={{marginBottom:6}}/>
                  <div style={{display:'flex',gap:6,alignItems:'stretch'}}>
                    <input type={showPass?'text':'password'} value={pass} onChange={e=>setPass(e.target.value)} placeholder="Mật khẩu (≥6 ký tự)" style={{flex:1,minWidth:0}}/>
                    <button type="button" className="btn ghost" onClick={()=>setShowPass(s=>!s)} style={{padding:'0 12px',fontSize:'1rem'}} aria-label={showPass?'Ẩn mật khẩu':'Hiện mật khẩu'}>{showPass?'🙈':'👁'}</button>
                  </div>
                  <button className="btn acc wide" style={{marginTop:8}} disabled={busy} onClick={doAuth}>{busy?'…':'Đăng nhập / Tạo tài khoản'}</button>
                  {amsg && <div className="muted small" style={{marginTop:6}}>{amsg}</div>}
                </>}
        </div>
        <div className="field">
          <label>🎨 Giao diện</label>
          <div className="swatches">
            {THEMES.map(t=>
              <div key={t.key} className={'sw'+(theme===t.key?' on':'')}
                style={{background:`linear-gradient(145deg,${t.c},${t.g})`}}
                title={t.name} onClick={()=>setTheme(t.key)}/>)}
          </div>
          <div className="muted" style={{fontSize:'0.75rem',marginTop:6}}>{THEMES.find(t=>t.key===theme)?.name}</div>
        </div>
        <div className="field">
          <label>🔠 Cỡ chữ</label>
          <div className="fsrow">
            {FONT_SIZES.map(f=>
              <button key={f.key} type="button" className={'fsbtn'+(fsize===f.key?' on':'')}
                onClick={()=>setFsize(f.key)} aria-pressed={fsize===f.key} aria-label={'Cỡ chữ '+f.name}>
                {/* Chữ mẫu để px, không phải rem — 4 nút phải bày ra 4 cỡ khác nhau cùng lúc.
                    Nhân 1.6 để giữ đúng tỷ lệ giữa 4 cỡ mà mắt vẫn phân biệt được ngay. */}
                <span className="fsa" style={{fontSize:(f.px*1.6)+'px'}}>{f.vd}</span>
                <small>{f.name}</small>
              </button>)}
          </div>
          <div className="muted" style={{fontSize:'0.75rem',marginTop:8,lineHeight:1.5}}>
            Đổi cỡ chữ cho toàn app. Cỡ đang dùng: <b style={{color:'var(--soft)'}}>{FONT_SIZES.find(f=>f.key===fsize)?.name} ({fsPx(fsize)}px)</b>. Đoạn này to nhỏ theo ngay để bạn xem trước khi đóng.
          </div>
        </div>
        <div className="field">
          <label>🔀 Thứ tự tab (thanh dưới)</label>
          <div className="muted" style={{fontSize:'0.75rem',marginBottom:8}}>Dùng ↑ ↓ để đổi vị trí. Tab đầu danh sách sẽ mở khi vào app.</div>
          <div className="reorder">
            {order.map((id,i)=>{ const d=TAB_DEFS.find(t=>t.id===id); if(!d) return null; return (
              <div key={id} className="rrow">
                <span className="rico">{d.ico}</span>
                <span className="rlab">{d.lab}</span>
                <button className="rbtn" disabled={i===0} onClick={()=>moveTab(i,-1)} aria-label="Lên">↑</button>
                <button className="rbtn" disabled={i===order.length-1} onClick={()=>moveTab(i,1)} aria-label="Xuống">↓</button>
              </div>); })}
          </div>
        </div>
        <div className="field">
          <label>🔀 Thứ tự mục con (trong từng tab)</label>
          <div className="muted" style={{fontSize:'0.75rem',marginBottom:8}}>Đổi vị trí các mục bên trong mỗi tab. Mục đầu danh sách sẽ mở trước.</div>
          {Object.keys(SEG_DEFS).map(g=>{ const list=segOrderOf(g); const map={}; SEG_DEFS[g].items.forEach(it=>{ map[it[0]]=it[1]; }); return (
            <div key={g} style={{marginBottom:12}}>
              <div style={{fontSize:'0.75rem',fontWeight:800,color:'var(--soft)',margin:'0 0 6px'}}>{SEG_DEFS[g].lab}</div>
              <div className="reorder">
                {list.map((k,i)=>(
                  <div key={k} className="rrow">
                    <span className="rlab">{map[k]}</span>
                    <button className="rbtn" disabled={i===0} onClick={()=>moveSeg(g,i,-1)} aria-label="Lên">↑</button>
                    <button className="rbtn" disabled={i===list.length-1} onClick={()=>moveSeg(g,i,1)} aria-label="Xuống">↓</button>
                  </div>))}
              </div>
            </div>); })}
        </div>
        <div className="field">
          <label>💾 Sao lưu dữ liệu</label>
          <div className="muted" style={{fontSize:'0.75rem',marginBottom:8,lineHeight:1.5}}>Dữ liệu lưu trên máy này. Xuất file để giữ an toàn hoặc chuyển sang máy/điện thoại khác.</div>
          <div style={{display:'flex',gap:10}}>
            <button className="btn ghost" style={{flex:1}} onClick={exportData}>⬇️ Xuất file</button>
            <button className="btn ghost" style={{flex:1}} onClick={()=>fileRef.current&&fileRef.current.click()}>⬆️ Nhập file</button>
          </div>
          <input ref={fileRef} type="file" accept="application/json,.json" style={{display:'none'}} onChange={importData}/>
        </div>
        <div className="field">
          <label>🎲 Dữ liệu mẫu</label>
          <div className="muted" style={{fontSize:'0.75rem',marginBottom:8,lineHeight:1.5}}>Nạp vài trận và thế bi mẫu để xem app hoạt động thế nào. Hoặc xoá sạch để bắt đầu lại.</div>
          <div style={{display:'flex',gap:10}}>
            <button className="btn ghost" style={{flex:1}} onClick={loadDemo}>🎲 Nạp mẫu</button>
            <button className="btn ghost" style={{flex:1,color:'var(--danger)'}} onClick={clearAll}>🗑 Xoá toàn bộ</button>
          </div>
        </div>
        <div className="muted" style={{fontSize:'0.75rem',lineHeight:1.6,marginTop:8}}>
          <b style={{color:'var(--soft)'}}>Mẹo dùng:</b><br/>
          • <b>Nhịp thở</b>: chọn Hộp hoặc 4-7-8, làm 3-4 vòng khi hồi hộp.<br/>
          • <b>Đếm nhịp</b>: bật tiếng tách, đưa cơ theo nhịp cho đều tay (Gõ nhịp để tự dò BPM).<br/>
          • <b>Routine</b>: chạm tích từng bước, sửa theo thói quen riêng.<br/>
          • <b>Nhật ký → Rèn luyện</b>: ghi lỗi sau mỗi trận, app gợi ý bài tập đúng điểm yếu.
        </div>
        <button className="btn wide" onClick={close} style={{marginTop:14}}>Đóng</button>
      </div>
    </div>
  );
}

/* ================= shared bits ================= */
function Empty({ico,t,s,cta,onCta}){
  return (
    <div className="empty">
      <div className="empty-ic">{ico}</div>
      <div className="empty-t">{t}</div>
      <div className="empty-s">{s}</div>
      {cta && onCta && <button className="btn acc" style={{marginTop:16,padding:'11px 20px'}} onClick={onCta}>{cta}</button>}
    </div>
  );
}
// Một dòng thanh tiến độ có nhãn trái + số phải (dùng chung cho các bảng lỗi/đầu cơ).
function Bar({label, right, val, max}){
  return (
    <div style={{margin:'7px 0'}}>
      <div style={{display:'flex',justifyContent:'space-between',fontSize:'0.8125rem',fontWeight:700,marginBottom:3}}><span>{label}</span><span className="muted">{right}</span></div>
      <div className="mbar"><div style={{width:Math.round(val/(max||1)*100)+'%'}}/></div>
    </div>
  );
}
// Dữ liệu sơ đồ một thế điều bi: bi cái + bi 9 + bi 10 + đường bi cái dự đoán.
function posDia(p){
  return {balls:[{x:p.cue.x,y:p.cue.y,cue:true},{x:p.obj.x,y:p.obj.y,num:9,stripe:'#e8c020'},{x:p.nxt.x,y:p.nxt.y,num:10,stripe:'#2f6fd6'}],
    path:cuePath(p.cue,p.obj,p.tip||{x:0,y:0},p.power!=null?p.power:0.5).pts};
}

/* ================= Nhật ký trận đấu ================= */
// Bảng đánh dấu lỗi khi thi đấu: chạm để +1 mỗi lần mắc lỗi; cuối trận "Hết trận" → Ghi trận.
function LiveTally({onEnd}){
  const [tally,saveT]=usePersist('nc.liveTally',{});
  const [customMis,setCustomMis]=useState(getCustomMistakes);
  // saveT (usePersist) ghi ngay trong updater nên chạm nhanh liên tiếp không mất lượt.
  const bump=(x,d)=>{ saveT(prev=>{ const t={...prev}; const v=(t[x]||0)+d; if(v<=0) delete t[x]; else t[x]=v; return t; }); };
  const onAddCustom=(name)=>{ setCustomMis(getCustomMistakes()); bump(name,1); };
  const clearAll=()=>{ if(Object.keys(tally).length===0) return; if(confirm('Xoá hết đánh dấu lỗi của trận này?')) saveT({}); };
  const total=Object.values(tally).reduce((s,n)=>s+n,0);
  const ticked=Object.entries(tally).sort((a,b)=>b[1]-a[1]);
  return (
    <div style={{display:'flex',flexDirection:'column',flex:1}}>
      <div className="h">🔴 Bảng lỗi trận đang đấu</div>
      <div className="tsub">Mỗi lần mắc lỗi, chạm để +1. Cuối trận bấm “Hết trận” để sang Ghi trận (đã điền sẵn lỗi).</div>
      <div className="statstrip" style={{marginTop:8}}>
        <div className="stat"><b style={{color:'var(--warn)'}}>{total}</b><small>lượt lỗi</small></div>
        <div className="stat"><b style={{color:'var(--gold)'}}>{ticked.length}</b><small>loại lỗi</small></div>
        <div className="stat" style={{justifyContent:'center',display:'flex',alignItems:'center'}}><button className="chip" onClick={clearAll}>🗑 Xoá bảng</button></div>
      </div>
      <button className="btn acc wide" style={{margin:'10px 0 4px'}} onClick={()=>onEnd(Object.keys(tally),{...tally})}>🏁 Hết trận → Ghi trận</button>
      {ticked.length>0 &&
        <div className="card" style={{padding:'12px 14px',marginTop:8}}>
          <div className="drow" style={{marginBottom:6}}><b style={{fontSize:'0.875rem'}}>Đã đánh dấu trận này</b><span className="muted small">chạm − / ＋ để chỉnh</span></div>
          {ticked.map(([x,n])=>(
            <div key={x} className="drow" style={{padding:'6px 0',borderTop:'1px solid var(--line)'}}>
              <span style={{fontSize:'0.8125rem',fontWeight:700,flex:1,minWidth:0}}>{x}</span>
              <div style={{display:'flex',gap:6,alignItems:'center',flex:'none'}}>
                <button className="chip" style={{minWidth:34,fontSize:'1rem',padding:'5px 0'}} onClick={()=>bump(x,-1)} aria-label={'Bớt '+x}>−</button>
                <b style={{minWidth:22,textAlign:'center',color:'var(--gold)'}}>{n}</b>
                <button className="chip" style={{minWidth:34,fontSize:'1rem',padding:'5px 0'}} onClick={()=>bump(x,1)} aria-label={'Thêm '+x}>＋</button>
              </div>
            </div>))}
        </div>}
      <div className="h2">Chạm để đánh dấu lỗi</div>
      {(()=>{ const {groups,other}=groupMistakes(customMis); return <>
        {groups.map(c=>(
          <div key={c.t} style={{marginTop:8}}>
            <div className="muted small" style={{fontWeight:800,margin:'2px 0 5px'}}>{c.t}</div>
            <div className="presets" style={{justifyContent:'flex-start'}}>
              {c.items.map(x=>{ const n=tally[x]||0; return (
                <button key={x} className={'chip'+(n>0?' on':'')} onClick={()=>bump(x,1)}>{x}{n>0?' · '+n:''}</button>); })}
            </div>
          </div>))}
        {other.length>0 &&
          <div style={{marginTop:8}}>
            <div className="muted small" style={{fontWeight:800,margin:'2px 0 5px'}}>🆕 Khác (tự thêm)</div>
            <div className="presets" style={{justifyContent:'flex-start'}}>
              {other.map(x=>{ const n=tally[x]||0; return (
                <button key={x} className={'chip'+(n>0?' on':'')} onClick={()=>bump(x,1)}>{x}{n>0?' · '+n:''}</button>); })}
            </div>
          </div>}
      </>; })()}
      <div style={{marginTop:10}}><CustomMisAdd onAdd={onAddCustom}/></div>
      <div style={{height:8}}/>
    </div>
  );
}
function MatchLog(){
  const [list,save]=usePersist('nc.matches',[]);
  const [form,setForm]=useState(null);
  const [analysis,setAnalysis]=useState(null);
  const [view2,setView2]=useState(orderedOpts('log')[0][0]);
  const [fRes,setFRes]=useState('all'); const [fOpp,setFOpp]=useState('all');
  const [oppSort,setOppSort]=useState('n');   // n=nhiều trận · wr=tỉ lệ thắng · recent=gần đây
  const upsert=(recs)=>{   // recs: mảng 1–2 bản ghi
    const fromLive=form&&form._live;
    const isNew=recs.some(m=>!m.id);
    let next=list.slice();
    recs.forEach(m=>{ if(m.id){ next=next.map(x=>x.id===m.id?m:x); } else { next=[{...m,id:uid('m')},...next]; } });
    save(next); setForm(null);
    if(fromLive) store.set('nc.liveTally',{});   // đã ghi trận từ bảng đánh dấu → xoá bảng
    if(isNew){ const a=analyze(recs); if(a.fresh.length||a.heavy.length||a.detected.length){ setAnalysis(a); setView2('log'); } }
  };
  // Kết thúc trận từ bảng đánh dấu lỗi (tab Thi đấu) → mở Ghi trận với lỗi đã tick sẵn.
  const startFromLive=(keys,counts)=>{ setForm({date:todayStr(),result:'W',game:'10-bi',feel:3,mistakes:keys,mistakeCounts:counts,_live:true}); };
  useEffect(()=>{ if(_pendingLive){ const {keys,counts}=_pendingLive; _pendingLive=null; startFromLive(keys,counts); } },[]);
  // Tự phân tích trận vừa ghi: lỗi mới + lỗi lặp nhiều + lỗi tự dò từ ghi chú
  const analyze=(recs)=>{
    const extra=store.get('nc.mistakes',[]);
    const prior=aggMistakes(list, extra);
    const added={}, detSet=new Set();
    recs.forEach(m=>{ const chips=new Set(m.mistakes||[]); scanNote(m.note).forEach(d=>{ if(!chips.has(d)) detSet.add(d); }); entryMistakes(m,'mistakes').forEach(x=>added[x]=(added[x]||0)+misCount(m,x)); });
    const fresh=[], heavy=[];
    Object.keys(added).forEach(x=>{ if(!prior[x]) fresh.push(x); const total=(prior[x]||0)+added[x]; if(total>=3) heavy.push(x+' ('+total+'×)'); });
    return {fresh,heavy,detected:[...detSet]};
  };
  const del=(id)=>{ save(list.filter(x=>x.id!==id)); setForm(null); };
  const w=list.filter(m=>m.result==='W').length, l=list.filter(m=>m.result==='L').length;
  const rate=(w+l)? Math.round(w/(w+l)*100):0;
  const mc=aggMistakes(list);
  const top=Object.entries(mc).sort((a,b)=>b[1]-a[1]).slice(0,3);
  const view=[...list].sort((a,b)=>(b.date||'').localeCompare(a.date||'')||(b.id>a.id?1:-1));
  // Danh sách đối thủ đã từng ghi — gần nhất lên trước, để lần sau chọn lại
  const oppNames=[]; view.forEach(m=>{ const n=(m.opp||'').trim(); if(n&&!oppNames.includes(n)) oppNames.push(n); });
  // Lọc lịch sử theo kết quả + đối thủ
  const shown=view.filter(m=>(fRes==='all'||m.result===fRes)&&(fOpp==='all'||(m.opp||'').trim()===fOpp));
  // Đối đầu theo từng đối thủ (view đã sắp mới→cũ nên kèo gặp đầu tiên là kèo gần nhất)
  const omap={}, lastHc={};
  view.forEach(m=>{ const n=(m.opp||'').trim(); if(!n) return;
    const hc=(m.handicap||'').trim();
    if(hc&&!lastHc[n]) lastHc[n]=hc;
    const o=omap[n]||(omap[n]={name:n,n:0,w:0,l:0,d:0,games:{},mis:{},last:'',hc:''});
    o.n++; if(m.result==='W')o.w++; else if(m.result==='L')o.l++; else o.d++;
    if(m.game)o.games[m.game]=(o.games[m.game]||0)+1;
    if(hc&&!o.hc)o.hc=hc;
    (m.mistakes||[]).forEach(x=>o.mis[x]=(o.mis[x]||0)+misCount(m,x));
    if((m.date||'')>o.last)o.last=m.date;
  });
  const opps=Object.values(omap).sort((a,b)=>b.n-a.n||(b.last>a.last?1:-1));
  // Tỉ lệ thắng theo đối thủ: xếp hạng + cờ khắc tinh / áp đảo
  const oppWr=(o)=>(o.w+o.l)? Math.round(o.w/(o.w+o.l)*100):0;
  const oppsSorted=[...opps].sort((a,b)=> oppSort==='wr' ? (oppWr(b)-oppWr(a))||(b.n-a.n)
    : oppSort==='recent' ? ((b.last>a.last?1:b.last<a.last?-1:0)||(b.n-a.n))
    : (b.n-a.n||(b.last>a.last?1:-1)));
  const rankTop=opps.filter(o=>o.w+o.l>0).sort((a,b)=>oppWr(b)-oppWr(a)||b.n-a.n).slice(0,8);
  const decisive=opps.filter(o=>o.w+o.l>=2);
  const domin=decisive.length? decisive.reduce((m,o)=>oppWr(o)>oppWr(m)?o:m):null;
  const nemesis=decisive.length? decisive.reduce((m,o)=>oppWr(o)<oppWr(m)?o:m):null;

  return (
    <div style={{display:'flex',flexDirection:'column',flex:1}}>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}>
        <div className="h">Nhật ký trận đấu</div>
        <button className="chip on" onClick={()=>setForm({date:todayStr(),result:'W',game:'10-bi',mistakes:[],feel:3})}>＋ Ghi trận</button>
      </div>

      <Seg val={view2} set={setView2} opts={orderedOpts('log')}/>

      {view2==='log' && analysis && (analysis.fresh.length>0||analysis.heavy.length>0||(analysis.detected&&analysis.detected.length>0)) &&
        <div className="card" style={{padding:'12px 14px',marginTop:8,borderColor:'var(--gold)'}}>
          <div style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}>
            <b style={{fontSize:'0.875rem'}}>🔎 Phân tích trận vừa ghi</b>
            <button onClick={()=>setAnalysis(null)} className="xbtn">✕</button>
          </div>
          {analysis.fresh.length>0 && <div className="small" style={{marginTop:6}}>🆕 <b>Lỗi mới:</b> {analysis.fresh.join(', ')}</div>}
          {analysis.heavy.length>0 && <div className="small" style={{marginTop:6}}>⚠️ <b>Lặp nhiều, nên tập:</b> {analysis.heavy.join(', ')}</div>}
          {analysis.detected&&analysis.detected.length>0 && <div className="small" style={{marginTop:6}}>🔎 <b>Tự nhận ra từ ghi chú:</b> {analysis.detected.join(', ')}</div>}
          <div className="muted small" style={{marginTop:6}}>Mở tab <b>Rèn luyện → Tổng hợp</b> để xem lỗi và bài tập gợi ý; dựng thế bi khó ở <b>Thi đấu → Điều bi</b>.</div>
        </div>}

      {view2==='log' && list.length===0 &&
        <Empty ico="📓" t="Chưa ghi trận nào"
          s="Ghi lại kết quả, đối thủ và lỗi mắc phải sau mỗi trận, app tự tổng kết tỉ lệ thắng và lỗi bạn hay lặp."/>}

      {view2==='log' && list.length>0 && <>
        <div className="statstrip">
          <div className="stat"><b>{list.length}</b><small>trận</small></div>
          <div className="stat"><b style={{color:'var(--ok)'}}>{w}</b><small>thắng</small></div>
          <div className="stat"><b style={{color:'var(--danger)'}}>{l}</b><small>thua</small></div>
          <div className="stat"><b style={{color:'var(--gold)'}}>{rate}%</b><small>tỉ lệ</small></div>
        </div>
        {top.length>0 &&
          <div className="card" style={{padding:'12px 14px',marginTop:8}}>
            <div className="h" style={{marginBottom:8}}>⚠️ Lỗi hay mắc nhất</div>
            <div className="tags">
              {top.map(([m,c])=><span key={m} className="tag2" style={{color:'var(--warn)',borderColor:'var(--warn)'}}>{m} · {c}×</span>)}
            </div>
          </div>}
        {list.length>=4 && <>
          <div className="catbar" style={{marginTop:10}}>
            {[['all','Tất cả'],['W','Thắng'],['L','Thua'],['D','Hòa']].map(([k,t])=>
              <button key={k} className={'chip'+(fRes===k?' on':'')} onClick={()=>setFRes(k)}>{t}</button>)}
          </div>
          {oppNames.length>1 &&
            <div className="catbar" style={{marginTop:2}}>
              <button className={'chip'+(fOpp==='all'?' on':'')} onClick={()=>setFOpp('all')}>Mọi đối thủ</button>
              {oppNames.map(n=><button key={n} className={'chip'+(fOpp===n?' on':'')} onClick={()=>setFOpp(n)}>{n}</button>)}
            </div>}
        </>}
        {shown.length===0
          ? <div className="muted small" style={{textAlign:'center',padding:'22px 0'}}>Không có trận nào khớp bộ lọc.</div>
          : <div className="list">
          {shown.map(m=>{
            const feel=FEELS.find(f=>f.v===m.feel);
            return (
            <div key={m.id} className="card mcard" onClick={()=>setForm(m)}>
              <div className="mtop">
                <div className={'rbadge '+m.result}>{m.result==='W'?'T':m.result==='L'?'B':'H'}</div>
                <div style={{flex:1,minWidth:0}}>
                  <div style={{fontWeight:800}}>{m.opp||'Không rõ đối thủ'}{m.score&&<span className="muted" style={{fontWeight:700}}> · {m.score}</span>}</div>
                  <div className="muted" style={{fontSize:'0.75rem',fontWeight:600}}>{fmtDate(m.date)} · {m.game}{m.handicap? ' · '+m.handicap:''}</div>
                </div>
                {feel&&<div style={{fontSize:'1.375rem'}}>{feel.e}</div>}
              </div>
              {(m.mistakes||[]).length>0 &&
                <div className="tags">{m.mistakes.map(x=><span key={x} className="tag2">{x}</span>)}</div>}
              {m.note&&<div className="muted preline" style={{fontSize:'0.8125rem'}}>“{m.note}”</div>}
            </div>);
          })}
        </div>}
      </>}

      {view2==='opps' && <>
        {opps.length===0
          ? <Empty ico="🧑‍🤝‍🧑" t="Chưa có đối thủ nào" s="Ghi tên đối thủ trong mỗi trận để xem thành tích đối đầu với từng người."/>
          : <>
              {opps.length>=2 &&
                <div className="card" style={{padding:'12px 14px',marginTop:8}}>
                  <div className="h" style={{marginBottom:8}}>🏆 Tỉ lệ thắng theo đối thủ</div>
                  {rankTop.map(o=><Bar key={o.name} label={o.name} right={o.w+'-'+o.l+(o.d?(' ('+o.d+'h)'):'')+' · '+oppWr(o)+'%'} val={o.w} max={o.w+o.l}/>)}
                  {(domin||nemesis) &&
                    <div className="small" style={{marginTop:8,display:'flex',flexWrap:'wrap',gap:'4px 14px'}}>
                      {domin && <span>😤 Áp đảo: <b style={{color:'var(--ok)'}}>{domin.name}</b> ({oppWr(domin)}%)</span>}
                      {nemesis && nemesis!==domin && <span>☠️ Khắc tinh: <b style={{color:'var(--danger)'}}>{nemesis.name}</b> ({oppWr(nemesis)}%)</span>}
                    </div>}
                  <div className="muted small" style={{marginTop:6}}>Thanh = phần thắng trong các trận có phân định (bỏ hòa).</div>
                </div>}
              {opps.length>=2 &&
                <div className="catbar" style={{marginTop:10}}>
                  <span className="muted small" style={{alignSelf:'center',marginRight:2}}>Sắp xếp:</span>
                  {[['n','Nhiều trận'],['wr','Tỉ lệ thắng'],['recent','Gần đây']].map(([k,t])=>
                    <button key={k} className={'chip'+(oppSort===k?' on':'')} onClick={()=>setOppSort(k)}>{t}</button>)}
                </div>}
              <div className="list">
              {oppsSorted.map(o=>{
                const r=(o.w+o.l)? Math.round(o.w/(o.w+o.l)*100):0;
                const gms=Object.entries(o.games).sort((a,b)=>b[1]-a[1]).map(g=>g[0]);
                const tm=Object.entries(o.mis).sort((a,b)=>b[1]-a[1]).slice(0,3);
                return (
                <div key={o.name} className="card mcard" style={{cursor:'default'}}>
                  <div className="mtop">
                    <div className="oav">{o.name.slice(0,1)}</div>
                    <div style={{flex:1,minWidth:0}}>
                      <div style={{fontWeight:800}}>{o.name}</div>
                      <div className="muted" style={{fontSize:'0.75rem',fontWeight:600}}>{o.n} trận · gần nhất {fmtDate(o.last)}{gms.length? ' · '+gms.slice(0,2).join('/'):''}</div>
                    </div>
                    <div style={{textAlign:'right'}}>
                      <b style={{fontSize:'1.25rem',color:'var(--gold)',display:'block',lineHeight:1}}>{r}%</b>
                      <small className="muted" style={{fontSize:'0.625rem',fontWeight:700}}>bạn thắng</small>
                    </div>
                  </div>
                  <div className="hh">
                    <span className="w">{o.w} thắng</span><span className="l">{o.l} thua</span>{o.d>0&&<span className="d">{o.d} hòa</span>}
                  </div>
                  {o.hc &&
                    <div className="muted" style={{fontSize:'0.78125rem',fontWeight:600}}>🎯 Kèo gần nhất: <b style={{color:'var(--gold)'}}>{o.hc}</b></div>}
                  {tm.length>0 &&
                    <div className="tags">{tm.map(([x,c])=><span key={x} className="tag2">{x} · {c}×</span>)}</div>}
                </div>);
              })}
              </div>
            </>}
      </>}

      {/* Điều bi giờ nằm trong tab Thi đấu (PositionsView). Lỗi được rút thẳng từ Nhật ký vào Rèn luyện → Tổng hợp (SummaryView). */}

      {form && <MatchForm init={form} names={oppNames} lastHc={lastHc} onSave={upsert} onDel={del} close={()=>setForm(null)}/>}
    </div>
  );
}
/* ===== Điều bi: CỐ VẤN VẬT LÝ (engine SI chạy trong Web Worker) ===== */
const DB_COL=['#e0a92e','#3f7fd6','#8e5bc7'];              // màu 3 phương án (chip ↔ đường khớp nhau)
const DB_SIP=[[0,0],[2.54,0],[0,1.27],[2.54,1.27],[1.27,0],[1.27,1.27]]; // lỗ (SI): 4 góc + 2 giữa
const DB_FELT_SI=[0,2.54,0,1.27];
function useSolver(){ // tạo 1 Worker từ Blob (engine ở <script id="dieubi-engine">), latest-wins theo gen
  const wref=useRef(null), fnRef=useRef(null), gen=useRef(0), cb=useRef(null), last=useRef(null), busyRef=useRef(false);
  const [busy,setB]=useState(false); const setBusy=(v)=>{ busyRef.current=v; setB(v); };
  const fallback=useCallback((payload,g)=>{ setTimeout(()=>{ if(g!==gen.current) return; let res; // chạy engine trên main-thread (đơ ~1s, có spinner)
    try{ if(!fnRef.current) res=payload.type==='runout'?[]:{potFail:true};
      else if(payload.type==='runout') res=fnRef.current.runoutRoute(payload.layout,payload.felt);
      else if(payload.type==='altshot') res=fnRef.current.rnAltShot(payload.cue,payload.ball,payload.pocket,payload.leave,payload.others,payload.felt);
      else res=fnRef.current.solveFast(payload.cue,payload.nine,payload.pocket,payload.target,{felt:payload.felt,others:payload.others,ten:payload.ten}); }
    catch(e){ res=payload.type==='runout'?[]:{potFail:true}; }
    setBusy(false); if(cb.current) cb.current(res); },20); },[]);
  useEffect(()=>{ let w=null; const src=document.getElementById('dieubi-engine').textContent;
    try{ fnRef.current=new Function(src+'\n;return (typeof solveFast!=="undefined")?{solveFast:solveFast,runoutRoute:runoutRoute,rnAltShot:rnAltShot}:null;')(); }catch(e){ fnRef.current=null; } // engine cho main-thread (dự phòng)
    try{ w=new Worker(URL.createObjectURL(new Blob([src],{type:'application/javascript'})));
      w.onmessage=(e)=>{ if(e.data.gen!==gen.current) return; setBusy(false); if(cb.current) cb.current(e.data.res); };
      w.onerror=()=>{ wref.current=null; if(busyRef.current&&last.current) fallback(last.current,gen.current); }; // Worker bị chặn (vd mở bằng file://) → tự chuyển sang main-thread
      wref.current=w;
    }catch(e){ wref.current=null; }
    return ()=>{ if(w) w.terminate(); };
  },[fallback]);
  const solve=useCallback((payload,onDone)=>{ gen.current++; const g=gen.current; cb.current=onDone; last.current=payload; setBusy(true);
    if(wref.current){ try{ wref.current.postMessage({...payload,gen:g}); }catch(e){ wref.current=null; fallback(payload,g); } }
    else fallback(payload,g); },[fallback]);
  return {solve,busy};
}
function DieuBiAdvisor(){
  const K=80/2.54;                                          // app-units / mét (bàn app FELT=[10,90,10,50])
  const s2a=(p)=>({x:10+p[0]*K, y:10+p[1]*K});              // SI → toạ độ bàn app
  const a2s=(p)=>[(p.x-10)/K, (p.y-10)/K];                  // bàn app → SI
  const [cue,setCue]=useState({x:35,y:23});   // thế mẫu sạch: bắn 9 vào lỗ góc phải-dưới, điều bi cái lên góc phải-trên
  const [nine,setNine]=useState({x:60,y:31});
  const [ten,setTen]=useState({x:82,y:42});
  const [tgt,setTgt]=useState({x:82,y:17});
  const [pk,setPk]=useState(3);
  const [res,setRes]=useState(null);
  const [sel,setSel]=useState(0);
  const {solve,busy}=useSolver();
  const svgRef=useRef(null), drag=useRef(null);
  const P={cue,nine,ten,tgt}, S={cue:setCue,nine:setNine,ten:setTen,tgt:setTgt};
  const toSvg=(e)=>{ const r=svgRef.current.getBoundingClientRect(); if(!r.width||!r.height) return null;
    const cx=e.touches?e.touches[0].clientX:e.clientX, cy=e.touches?e.touches[0].clientY:e.clientY;
    const x=(cx-r.left)/r.width*100, y=(cy-r.top)/r.height*60; if(!isFinite(x)||!isFinite(y)) return null; // guard: tránh NaN làm hỏng state
    return {x:Math.max(FELT[0],Math.min(FELT[1],x)), y:Math.max(FELT[2],Math.min(FELT[3],y))}; };
  const run=()=>solve({cue:a2s(cue),nine:a2s(nine),ten:a2s(ten),pocket:DB_SIP[pk],target:a2s(tgt),felt:DB_FELT_SI},(r)=>{ setRes(r); setSel(0); });
  useEffect(()=>{ const id=setTimeout(run,150); return ()=>clearTimeout(id); },[cue,nine,ten,tgt,pk]); // warm-start: giải lại (debounce) khi đổi bi/đích/lỗ
  const down=(e)=>{ const p=toSvg(e); if(!p) return; let best='cue',bd=1e9; ['cue','nine','ten','tgt'].forEach(k=>{const d=Math.hypot(p.x-P[k].x,p.y-P[k].y); if(d<bd){bd=d;best=k;}}); drag.current=best; S[best](p); };
  const move=(e)=>{ if(!drag.current) return; e.preventDefault(); const p=toSvg(e); if(!p) return; if(res) setRes(null); S[drag.current](p); }; // xoá đường cũ khi bắt đầu kéo
  const up=()=>{ drag.current=null; };
  const opts=(res&&res.options)?res.options:[]; const o=opts[sel];
  const ptsOf=(path)=>path.map(p=>{const a=s2a(p);return a.x.toFixed(1)+','+a.y.toFixed(1);}).join(' ');
  const appTip=o?{x:Math.max(-1,Math.min(1,o.bx)),y:Math.max(-1,Math.min(1,-o.by))}:{x:0,y:0}; // engine by>0=lê ⇒ app tip.y<0 (cao)
  return (
    <div style={{display:'flex',flexDirection:'column',flex:1}}>
      <div className="h">Cố vấn điều bi</div>
      <div className="tsub">Đặt bi cái / 9 / 10, chạm <b>lỗ</b> để chọn lỗ bắn con 9, rồi <b>kéo điểm đích ◌</b> tới chỗ muốn bi cái dừng. App tính đầu cơ · lực · đường bi.</div>
      <div style={{position:'relative'}}>
        <svg ref={svgRef} className="mtable" viewBox="0 0 100 60" preserveAspectRatio="xMidYMid meet"
          style={{width:'100%',maxWidth:'none',touchAction:'none'}}
          onMouseDown={down} onMouseMove={move} onMouseUp={up} onMouseLeave={up}
          onTouchStart={down} onTouchMove={move} onTouchEnd={up}>
          <TableFrame/>
          {DB_SIP.map((sp,i)=>{const a=s2a(sp);return <circle key={'pk'+i} cx={a.x} cy={a.y} r="3.6" fill="none"
            stroke={i===pk?'var(--gold)':'transparent'} strokeWidth="1.7" style={{cursor:'pointer'}}
            onMouseDown={(e)=>{e.stopPropagation();setPk(i);}} onTouchStart={(e)=>{e.stopPropagation();setPk(i);}}/>;})}
          {opts.map((op,i)=> i===sel?null:<polyline key={'p'+i} points={ptsOf(op.path)} fill="none" stroke={DB_COL[i%3]} strokeWidth=".6" strokeDasharray="2 1.6" opacity="0.5" strokeLinejoin="round" pointerEvents="none"/>)}
          {o && <polyline points={ptsOf(o.path)} fill="none" stroke={DB_COL[sel%3]} strokeWidth="1.05" strokeLinejoin="round" strokeLinecap="round" pointerEvents="none"/>}
          {o && o.cloud ? o.cloud.map((c,i)=>{const a=s2a(c);return <circle key={'cl'+i} cx={a.x} cy={a.y} r=".7" fill={DB_COL[sel%3]} opacity=".26" pointerEvents="none"/>;}) : null}
          <circle cx={tgt.x} cy={tgt.y} r="1.8" fill="none" stroke="#efe9d8" strokeWidth=".8" strokeDasharray="1.4 1.2"/>
          <Ball x={ten.x} y={ten.y} r={1.1} b={{num:10,stripe:'#2f6fd6'}}/>
          <Ball x={nine.x} y={nine.y} r={1.1} b={{num:9,stripe:'#e8c020'}}/>
          <Ball x={cue.x} y={cue.y} r={1.1} b={{cue:true}}/>
        </svg>
        {busy && <div className="dbspin-wrap"><div className="ncspin"/></div>}
      </div>
      <div className="poslegend">
        <span><i className="posdot" style={{background:'#f4f1e6'}}/>Bi cái</span>
        <span><i className="posdot" style={{background:'#e8c020'}}/>Bi 9</span>
        <span><i className="posdot" style={{background:'#2f6fd6'}}/>Bi 10</span>
        <span><i className="posdot" style={{background:'#efe9d8',boxShadow:'0 0 0 1px #999 inset'}}/>Đích</span>
      </div>
      {!res ? <div className="tsub" style={{marginTop:10}}>Đang tính…</div>
       : res.potFail ? <div className="card" style={{padding:12,marginTop:10}}><b style={{color:'var(--danger)'}}>Không bắn con 9 vào lỗ này được</b><div className="muted small" style={{marginTop:4}}>Bi cái sai phía / góc cắt &gt; 90°. Chọn lỗ khác hoặc dời bi.</div></div>
       : <div className="card" style={{padding:12,marginTop:10}}>
          <div className="modeseg" style={{margin:'0 0 10px',flexWrap:'wrap',justifyContent:'flex-start'}}>
            {opts.map((op,i)=><button key={i} className={i===sel?'on':''} onClick={()=>setSel(i)} style={i===sel?{borderColor:DB_COL[i%3]}:null}>
              <span style={{display:'inline-block',width:8,height:8,borderRadius:'50%',background:DB_COL[i%3],marginRight:6,verticalAlign:'middle'}}/>
              {op.label} · {Math.round(op.missBy*100)}cm</button>)}
          </div>
          <div style={{display:'flex',gap:12,alignItems:'center',flexWrap:'wrap'}}>
            <svg viewBox="0 0 100 100" style={{width:66,height:66,flex:'none'}}>
              <circle cx="50" cy="50" r="46" fill="#f4f1e6" stroke="var(--line)" strokeWidth="2"/>
              <line x1="50" y1="8" x2="50" y2="92" stroke="#000" strokeOpacity=".12"/>
              <line x1="8" y1="50" x2="92" y2="50" stroke="#000" strokeOpacity=".12"/>
              <circle cx={50+appTip.x*46} cy={50+appTip.y*46} r="9" fill="var(--accent)" stroke="#04231a" strokeWidth="1.5"/>
            </svg>
            <div style={{flex:1,minWidth:150}}>
              <div><b>{tipLabel(appTip)}</b> <span className="muted small">· đầu cơ</span></div>
              <div className="muted small" style={{marginTop:2}}>Lực <b>{o.speed<1.3?'nhẹ':o.speed<2.3?'vừa':'chắc'}</b> · {o.speed.toFixed(1)} m/s</div>
              <div style={{marginTop:6}}>
                {o.onTarget?<span className="chip on">✓ tới đích ({(o.missBy*100).toFixed(1)}cm)</span>:<span className="chip">gần nhất {Math.round(o.missBy*100)}cm</span>}
                {res.potFrag!=null?<span className={'chip'+(res.potFrag<0.9?' on':'')}>pha ăn bi {res.potFrag<0.9?'dễ':res.potFrag<1.9?'vừa':'khó'}</span>:null}
                {o.potRate!=null?<span className={'chip'+(o.potRate>=0.6?' on':'')}>ăn chắc {Math.round(o.potRate*100)}%</span>:null}
                {o.rails>0?<span className="chip">{o.rails} băng</span>:null}
                {o.posSpread!=null&&o.posSpread*100>15?<span className="chip">vùng ra bi ~{Math.round(o.posSpread*100)}cm</span>:null}
                {o.scr>0.5?<span className="chip">⚠ rủi ro lỗ/bi10</span>:null}
              </div>
            </div>
          </div>
        </div>}
    </div>
  );
}
function DieuBiSeg(){
  const [m,setM]=useState('advisor');
  return (
    <div style={{display:'flex',flexDirection:'column',flex:1}}>
      <div className="modeseg" style={{alignSelf:'center',margin:'6px 0 2px'}}>
        <button className={m==='advisor'?'on':''} onClick={()=>setM('advisor')}>🎯 Cố vấn</button>
        <button className={m==='journal'?'on':''} onClick={()=>setM('journal')}>📓 Nhật ký</button>
      </div>
      {m==='advisor'?<DieuBiAdvisor/>:<PositionsView/>}
    </div>
  );
}
function PositionsView(){
  const [positions,savePos]=usePersist('nc.positions',[]);
  const [pform,setPform]=useState(null);
  const upsertPos=(p)=>{ savePos(p.id? positions.map(x=>x.id===p.id?p:x) : [{...p,id:uid('p'),date:todayStr()},...positions]); setPform(null); };
  const delPos=(id)=>savePos(positions.filter(x=>x.id!==id));
  const togglePosDone=(id)=>savePos(positions.map(x=>x.id===id?{...x,done:!x.done}:x));
  const posCard=(p)=>{
    const sug=suggestTip(p.cue,p.obj,p.nxt);
    return (
      <div key={p.id} className="card" style={{padding:12,opacity:p.done?0.72:1}}>
        <MiniTable dia={posDia(p)}/>
        {p.note&&<div className="muted preline" style={{fontSize:'0.8125rem',marginTop:8}}>“{p.note}”</div>}
        <div className="muted small" style={{marginTop:6}}>Bạn đánh: <b style={{color:'var(--accent)'}}>{p.tip?tipLabel(p.tip):'chưa ghi'}</b> · <span style={{color:'var(--gold)'}}>gợi ý: {tipLabel(sug)}</span></div>
        <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginTop:8}}>
          <span className="muted small">{fmtDate(p.date)}</span>
          <div style={{display:'flex',gap:8}}>
            <button className={'chip'+(p.done?' on':'')} onClick={()=>togglePosDone(p.id)}>{p.done?'↩ Tập lại':'✓ Đã tập'}</button>
            <button className="chip" onClick={()=>setPform(p)}>✎</button>
            <button className="xbtn" onClick={()=>delPos(p.id)}>✕</button>
          </div>
        </div>
      </div>);
  };
  const todo=positions.filter(p=>!p.done);
  const tipAgg={}; todo.forEach(p=>{ const l=tipLabel(p.tip); tipAgg[l]=(tipAgg[l]||0)+1; });
  const tipRows=Object.entries(tipAgg).sort((a,b)=>b[1]-a[1]);
  const tMax=Math.max(1,...tipRows.map(r=>r[1]));
  return (
    <div style={{display:'flex',flexDirection:'column',flex:1}}>
      <div className="h">Điều bi</div>
      <button className="btn acc wide" style={{margin:'8px 0 4px'}} onClick={()=>setPform({})}>＋ Thêm tình huống điều bi</button>
      <div className="tsub">Dựng lại thế bi bạn điều lỗi. Tập lại được rồi thì tick "Đã tập".</div>
      <div className="poslegend">
        <span><i className="posdot" style={{background:'#f4f1e6'}}/>Bi cái</span>
        <span><i className="posdot" style={{background:'#e8c020'}}/>Bi 9</span>
        <span><i className="posdot" style={{background:'#2f6fd6'}}/>Bi 10</span>
      </div>
      {todo.length>0 &&
        <div className="card" style={{padding:'12px 14px',marginTop:8}}>
          <div className="drow" style={{marginBottom:8}}><b style={{fontSize:'0.875rem'}}>📊 Đầu cơ và thế bi còn kém</b><span className="muted small">{todo.length} thế cần tập</span></div>
          {tipRows.map(([l,n])=>(
            <Bar key={l} label={'Đầu cơ: '+l} right={n+' thế'} val={n} max={tMax}/>))}
        </div>}
      {positions.length===0 &&
        <Empty ico="🎱" t="Chưa có tình huống nào" s="Bấm nút trên để dựng lại thế bi bạn điều lỗi và rút kinh nghiệm."/>}
      {todo.length>0 && <div className="list">{todo.map(posCard)}</div>}
      {positions.filter(p=>p.done).length>0 && <>
        <div className="h2">✅ Đã tập ({positions.filter(p=>p.done).length})</div>
        <div className="list">{positions.filter(p=>p.done).map(posCard)}</div>
      </>}
      {pform && <PositionEditor init={pform.id?pform:null} onSave={upsertPos} onDel={pform.id?()=>{delPos(pform.id);setPform(null);}:null} close={()=>setPform(null)}/>}
    </div>
  );
}
function SummaryView(){
  const [nonce,setNonce]=useState(0);
  const [stamp,setStamp]=useState(()=>nowHM());
  const reAnalyze=()=>{ setNonce(n=>n+1); setStamp(nowHM()); };
  const matches=store.get('nc.matches',[]);
  const extra=store.get('nc.mistakes',[]);
  const positions=store.get('nc.positions',[]);
  const customDrills=store.get('nc.customDrills',[]);
  const hiddenD=store.get('nc.hiddenDrills',[]);
  const allDrills=[...customDrills,...DRILLS].filter(d=>!hiddenD.includes(d.key));
  const drillsFor=(m)=>allDrills.filter(d=>(d.fixes||[]).includes(m)).map(d=>d.name);
  const allMis=aggMistakes(matches, extra);
  const tech=[], psy=[];
  Object.entries(allMis).forEach(([m,c])=>{ (mistakeCat(m)==='Tâm lý'?psy:tech).push([m,c]); });
  tech.sort((a,b)=>b[1]-a[1]); psy.sort((a,b)=>b[1]-a[1]);
  const techMax=Math.max(1,...tech.map(r=>r[1])), psyMax=Math.max(1,...psy.map(r=>r[1]));
  const todo=positions.filter(p=>!p.done);
  const tipAgg={}; todo.forEach(p=>{ const l=tipLabel(p.tip); tipAgg[l]=(tipAgg[l]||0)+1; });
  const tipRows=Object.entries(tipAgg).sort((a,b)=>b[1]-a[1]); const tMax=Math.max(1,...tipRows.map(r=>r[1]));
  const drillRow=([m,n],mx)=>{ const dr=drillsFor(m); return (
    <div key={m} className="card" style={{padding:'11px 13px'}}>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'baseline',gap:8,marginBottom:4}}><b style={{fontSize:'0.875rem'}}>{m}</b><span className="muted small">{n}×</span></div>
      <div className="mbar" style={{marginBottom:6}}><div style={{width:Math.round(n/mx*100)+'%'}}/></div>
      {FIX_TIPS[m] && <div className="muted" style={{fontSize:'0.78125rem',lineHeight:1.5}}>💡 {FIX_TIPS[m]}</div>}
      {dr.length>0 && <div style={{marginTop:7,display:'flex',flexWrap:'wrap',gap:6,alignItems:'center'}}>
        <span className="muted small">🎯 Nên tập:</span>
        {dr.map(name=><span key={name} className="tag2">{name}</span>)}
      </div>}
    </div>); };
  const empty=!tech.length && !psy.length && !todo.length;
  return (
    <div style={{display:'flex',flexDirection:'column',flex:1}}>
      <div className="h">Tổng hợp từ Nhật ký</div>
      <div className="tsub">Toàn cảnh cần luyện: kỹ thuật, tâm lý và thế bi, rút từ nhật ký của bạn.</div>
      <div className="drow" style={{margin:'8px 0 2px'}}>
        <span className="muted small">🧾 Phân tích {matches.length} trận · lúc {stamp}</span>
        <button className="chip" onClick={reAnalyze}>🔄 Phân tích lại</button>
      </div>
      {empty
        ? <Empty ico="📊" t="Chưa có dữ liệu" s="Ghi vài trận (kèm lỗi và ghi chú), dựng thế bi ở mục Điều bi, app tự tổng hợp về đây."/>
        : <>
          <div className="statstrip">
            <div className="stat"><b>{tech.reduce((s,r)=>s+r[1],0)}</b><small>lỗi kỹ thuật</small></div>
            <div className="stat"><b>{psy.reduce((s,r)=>s+r[1],0)}</b><small>lỗi tâm lý</small></div>
            <div className="stat"><b style={{color:'var(--gold)'}}>{todo.length}</b><small>thế bi cần tập</small></div>
          </div>
          {tech.length>0 && <>
            <div className="h2">🔧 Kỹ thuật cần tập</div>
            <div className="tsub" style={{marginBottom:2}}>Lỗi kỹ thuật hay mắc, kèm cách sửa và bài nên tập.</div>
            <div className="list">{tech.slice(0,8).map(r=>drillRow(r,techMax))}</div>
          </>}
          {psy.length>0 && <>
            <div className="h2">🧠 Tâm lý cần ổn định</div>
            <div className="list">{psy.map(r=>drillRow(r,psyMax))}</div>
          </>}
          {todo.length>0 && <>
            <div className="h2">🎱 Thế bi cần tập ({todo.length})</div>
            {tipRows.length>0 &&
              <div className="card" style={{padding:'12px 14px',marginTop:8}}>
                <div className="drow" style={{marginBottom:8}}><b style={{fontSize:'0.875rem'}}>📊 Đầu cơ còn kém</b><span className="muted small">{todo.length} thế</span></div>
                {tipRows.map(([l,n])=>(
                  <Bar key={l} label={'Đầu cơ: '+l} right={n+' thế'} val={n} max={tMax}/>))}
              </div>}
            <div className="list">
              {todo.slice(0,20).map(p=>{ const sug=suggestTip(p.cue,p.obj,p.nxt); return (
                <div key={p.id} className="card mcard" onClick={()=>NAV.go('table','positions')} title="Mở mục Điều bi"
                  style={{padding:10,display:'flex',gap:10,alignItems:'center',cursor:'pointer'}}>
                  <div style={{width:96,flex:'none'}}><MiniTable dia={posDia(p)}/></div>
                  <div style={{flex:1,minWidth:0}}>
                    {p.note && <div className="preline" style={{fontSize:'0.8125rem',lineHeight:1.4}}>{p.note}</div>}
                    <div className="muted small" style={{marginTop:3}}>bạn đánh: {p.tip?tipLabel(p.tip):'chưa ghi'} · <span style={{color:'var(--gold)'}}>gợi ý: {tipLabel(sug)}</span></div>
                    <div className="muted small" style={{marginTop:2}}>{fmtDate(p.date)} · <span style={{color:'var(--accent)'}}>🎱 Điều bi ›</span></div>
                  </div>
                </div>); })}
            </div>
          </>}
        </>}
    </div>
  );
}
// Ô nhập nhanh 1 lỗi ngoài danh mục: lưu vào nc.customMistakes rồi chọn luôn.
function CustomMisAdd({onAdd}){
  const [v,setV]=useState('');
  const add=()=>{ const name=v.trim(); if(!name) return; saveCustomMistake(name); onAdd(name); setV(''); };
  return (
    <div style={{display:'flex',gap:6,marginTop:6}}>
      <input value={v} onChange={e=>setV(e.target.value)} placeholder="Lỗi khác (tự ghi)…" style={{flex:1,minWidth:0}}
        onKeyDown={e=>{ if(e.key==='Enter'){ e.preventDefault(); add(); } }}/>
      <button type="button" className="btn ghost" style={{padding:'0 14px',flex:'none'}} onClick={add}>＋ Thêm</button>
    </div>
  );
}
function PositionEditor({init,onSave,onDel,close}){
  const [cue,setCue]=useState(init?init.cue:{x:24,y:36});
  const [obj,setObj]=useState(init?init.obj:{x:54,y:22});
  const [nxt,setNxt]=useState(init?init.nxt:{x:80,y:38});
  const [tip,setTip]=useState(init&&init.tip?init.tip:{x:0,y:0});
  const [power,setPower]=useState(init&&init.power!=null?init.power:0.5);
  const [mode,setMode]=useState('tip');   // 'tip': đầu cơ+lực → đường bi ; 'path': kéo đường bi → đầu cơ
  const [dest,setDest]=useState(init&&init.dest?init.dest:{x:40,y:44});
  const [note,setNote]=useState(init?(init.note||''):'');
  const drag=useRef(null), svgRef=useRef(null), tipRef=useRef(null), tdrag=useRef(false);
  const toSvg=(e)=>{ const r=svgRef.current.getBoundingClientRect();
    const cx=e.touches?e.touches[0].clientX:e.clientX, cy=e.touches?e.touches[0].clientY:e.clientY;
    return {x:Math.round(Math.max(FELT[0],Math.min(FELT[1],(cx-r.left)/r.width*100))),
            y:Math.round(Math.max(FELT[2],Math.min(FELT[3],(cy-r.top)/r.height*60)))}; };
  const setter={cue:setCue,obj:setObj,nxt:setNxt,dest:setDest};
  const pos={cue,obj,nxt,dest};
  const keys=mode==='path'?['cue','obj','nxt','dest']:['cue','obj','nxt'];
  const place=(k,p)=>setter[k](p);
  const down=(e)=>{ const p=toSvg(e); let best=keys[0],bd=1e9; keys.forEach(k=>{const d=Math.hypot(p.x-pos[k].x,p.y-pos[k].y); if(d<bd){bd=d;best=k;}}); drag.current=best; place(best,p); };
  const move=(e)=>{ if(!drag.current) return; e.preventDefault(); place(drag.current,toSvg(e)); };
  const up=()=>{ drag.current=null; };
  const tipAt=(e)=>{ const r=tipRef.current.getBoundingClientRect();
    const cx=e.touches?e.touches[0].clientX:e.clientX, cy=e.touches?e.touches[0].clientY:e.clientY;
    let x=(cx-r.left)/r.width*2-1, y=(cy-r.top)/r.height*2-1; const m=Math.hypot(x,y); if(m>1){x/=m;y/=m;}
    setTip({x:Math.round(x*100)/100,y:Math.round(y*100)/100}); };
  const tdown=(e)=>{ if(mode!=='tip') return; tdrag.current=true; e.preventDefault(); tipAt(e); };
  const tmove=(e)=>{ if(!tdrag.current) return; e.preventDefault(); tipAt(e); };
  const tup=()=>{ tdrag.current=false; };
  const sug=suggestTip(cue,obj,nxt);
  const ux=obj.x-cue.x, uy=obj.y-cue.y, ul=Math.hypot(ux,uy)||1, U={x:ux/ul,y:uy/ul}, T={x:-U.y,y:U.x};
  const contact={x:obj.x-U.x*2*3.05, y:obj.y-U.y*2*3.05};
  let effTip=tip, effPower=power, cpPts=[];
  if(mode==='path'){
    const dx=dest.x-contact.x, dy=dest.y-contact.y, dl=Math.hypot(dx,dy)||1;
    const fol=(dx/dl)*U.x+(dy/dl)*U.y, lat=(dx/dl)*T.x+(dy/dl)*T.y;
    effTip={x:Math.max(-1,Math.min(1,Math.round(lat*100)/100)), y:Math.max(-1,Math.min(1,Math.round(-fol*100)/100))};
    effPower=Math.max(0.05,Math.min(1,Math.round(dl/80*100)/100));
    cpPts=[contact,dest];
  } else { cpPts=cuePath(cue,obj,tip,power).pts; }
  return (
    <div className="scrim" onClick={close}>
      <div className="sheet" onClick={e=>e.stopPropagation()}>
        <h3>{init?'Sửa tình huống':'Dựng thế bi'}</h3>
        <div className="muted small" style={{margin:'-8px 0 8px'}}>Kéo bi cái / bi 9 / bi 10 vào vị trí{mode==='path'?'; kéo điểm xanh = đích bi cái':''}.</div>
        <svg ref={svgRef} className="mtable" viewBox="0 0 100 60" preserveAspectRatio="xMidYMid meet"
          style={{width:'100%',maxWidth:'none',touchAction:'none'}}
          onMouseDown={down} onMouseMove={move} onMouseUp={up} onMouseLeave={up}
          onTouchStart={down} onTouchMove={move} onTouchEnd={up}>
          <defs><marker id="cpAh" markerUnits="userSpaceOnUse" markerWidth="7" markerHeight="7" refX="4.6" refY="2.6" orient="auto"><path d="M0,0 L5.2,2.6 L0,5.2 Z" fill="#5fb6ff"/></marker></defs>
          <TableFrame/>
          {cpPts.length>1 && <polyline points={cpPts.map(p=>p.x+','+p.y).join(' ')} fill="none" stroke="#5fb6ff" strokeWidth="1.3" strokeLinejoin="round" strokeDasharray="3 2" markerEnd="url(#cpAh)"/>}
          <Ball x={cue.x} y={cue.y} b={{cue:true}}/>
          <Ball x={obj.x} y={obj.y} b={{num:9,stripe:'#e8c020'}}/>
          <Ball x={nxt.x} y={nxt.y} b={{num:10,stripe:'#2f6fd6'}}/>
          {mode==='path' && <circle cx={dest.x} cy={dest.y} r="3.6" fill="none" stroke="#5fb6ff" strokeWidth="1.6" strokeDasharray="2 1.4"/>}
        </svg>
        <div className="poslegend">
          <span><i className="posdot" style={{background:'#f4f1e6'}}/>Bi cái</span>
          <span><i className="posdot" style={{background:'#e8c020'}}/>Bi 9</span>
          <span><i className="posdot" style={{background:'#2f6fd6'}}/>Bi 10</span>
          <span><i className="posdot" style={{background:'#5fb6ff'}}/>Đường bi cái</span>
        </div>

        <div className="modeseg" style={{alignSelf:'center',margin:'10px 0 2px',maxWidth:'100%'}}>
          <button className={mode==='tip'?'on':''} onClick={()=>setMode('tip')}>🎯 Đầu cơ→Đường bi</button>
          <button className={mode==='path'?'on':''} onClick={()=>setMode('path')}>➡️ Đường bi→Đầu cơ</button>
        </div>

        <div className="field" style={{alignItems:'center',marginTop:6}}>
          <label style={{alignSelf:'flex-start'}}>{mode==='tip'?'Đầu cơ bạn đánh (chạm điểm trên bi cái)':'Đầu cơ tương ứng (app tự tính)'}</label>
          <svg ref={tipRef} className="cueball" viewBox="0 0 100 100"
            onMouseDown={tdown} onMouseMove={tmove} onMouseUp={tup} onMouseLeave={tup}
            onTouchStart={tdown} onTouchMove={tmove} onTouchEnd={tup}
            style={{cursor:mode==='tip'?'pointer':'default'}}>
            <circle cx="50" cy="50" r="46" fill="#f4f1e6" stroke="var(--line)" strokeWidth="2"/>
            <line x1="50" y1="8" x2="50" y2="92" stroke="#000" strokeOpacity=".12" strokeWidth="1"/>
            <line x1="8" y1="50" x2="92" y2="50" stroke="#000" strokeOpacity=".12" strokeWidth="1"/>
            <circle cx={50+sug.x*40} cy={50+sug.y*40} r="10" fill="none" stroke="var(--gold)" strokeWidth="2.5" strokeDasharray="4 3"/>
            <circle cx={50+effTip.x*40} cy={50+effTip.y*40} r="9" fill="var(--accent)" stroke="#04231a" strokeWidth="1.5"/>
          </svg>
          <div className="muted small" style={{marginTop:4,textAlign:'center'}}>Bạn đánh: <b style={{color:'var(--accent)'}}>{tipLabel(effTip)}</b> · lực <b>{Math.round(effPower*100)}%</b><br/><span style={{color:'var(--gold)'}}>Gợi ý đầu cơ tới bi 10: {tipLabel(sug)}</span></div>
        </div>

        {mode==='tip' &&
          <div className="field"><label>Lực đánh: {Math.round(power*100)}%</label>
            <input type="range" min="0" max="100" value={Math.round(power*100)} onChange={e=>setPower(+e.target.value/100)} style={{width:'100%',accentColor:'var(--gold)'}}/></div>}

        <div className="field"><label>Ghi chú (điều bi sai chỗ nào, nên đánh thế nào)</label>
          <textarea rows="3" value={note} onChange={e=>setNote(e.target.value)} placeholder="Ví dụ: định ra giữa bàn nhưng bi cái đi quá, kẹt sau bi 10..."/></div>
        <div className="rowbtns">
          {onDel && <button className="btn ghost" onClick={onDel} style={{color:'var(--danger)',flex:'0 0 auto'}}>🗑 Xoá</button>}
          <button className="btn" onClick={()=>onSave({...(init||{}),cue,obj,nxt,tip:effTip,power:effPower,note:note.trim()})}>Lưu</button>
        </div>
      </div>
    </div>
  );
}
function MatchForm({init,names,lastHc,onSave,onDel,close}){
  const [m,setM]=useState({opp:'',score:'',note:'',handicap:'',score2:'',...init});
  const [two,setTwo]=useState(false);
  const [customMis,setCustomMis]=useState(getCustomMistakes);
  const set=(k,v)=>setM(p=>({...p,[k]:v}));
  const pickOpp=(n)=>setM(p=>({...p,opp:n,handicap:(p.handicap&&p.handicap.trim())?p.handicap:((lastHc&&lastHc[n])||'')}));
  const toggle=(x)=>setM(p=>({...p,mistakes:(p.mistakes||[]).includes(x)?p.mistakes.filter(y=>y!==x):[...(p.mistakes||[]),x]}));
  const onAddCustom=(name)=>{ setCustomMis(getCustomMistakes()); setM(p=>({...p,mistakes:(p.mistakes||[]).includes(name)?p.mistakes:[...(p.mistakes||[]),name]})); };
  const enableTwo=()=>{ setTwo(true); setM(p=>({...p,result2:p.result2||'W'})); };
  const RES=[['W','Thắng'],['D','Hòa'],['L','Thua']];
  const submit=()=>{
    const opp=(m.opp||'').trim(), handicap=(m.handicap||'').trim(), note=(m.note||'').trim();
    if(init.id){ onSave([{...m,opp,handicap,note,score:(m.score||'').trim()}]); return; }
    const mc={}; (m.mistakes||[]).forEach(x=>{ const c=m.mistakeCounts&&m.mistakeCounts[x]; if(c&&c>1) mc[x]=c; });
    const base={date:m.date,opp,handicap,game:m.game,feel:m.feel,mistakes:m.mistakes||[],note,...(Object.keys(mc).length?{mistakeCounts:mc}:{})};
    const out=[{...base,result:m.result,score:(m.score||'').trim()}];
    if(two && m.result2) out.push({...base,result:m.result2,score:(m.score2||'').trim()});
    onSave(out);
  };
  const lhc=lastHc&&lastHc[(m.opp||'').trim()];
  return (
    <div className="scrim" onClick={close}>
      <div className="sheet" onClick={e=>e.stopPropagation()}>
        <h3>{init.id?'Sửa trận':'Ghi trận đấu'}</h3>
        <div className="field"><label>Ngày</label>
          <input type="date" value={m.date} onChange={e=>set('date',e.target.value)}/></div>
        <div className="field"><label>Đối thủ</label>
          <input list="nc-opps" value={m.opp} onChange={e=>set('opp',e.target.value)} placeholder="Tên đối thủ (gõ mới hoặc chọn lại)"/>
          <datalist id="nc-opps">{(names||[]).map(n=><option key={n} value={n}/>)}</datalist>
          {(names||[]).length>0 &&
            <div className="presets" style={{justifyContent:'flex-start',marginTop:4}}>
              {names.slice(0,10).map(n=>
                <button key={n} type="button" className={'chip'+(m.opp===n?' on':'')} onClick={()=>pickOpp(n)}>{n}</button>)}
            </div>}</div>
        <div className="field"><label>Chấp / kèo</label>
          <input value={m.handicap} onChange={e=>set('handicap',e.target.value)} placeholder="Tự ghi, ví dụ: tôi chấp 2 bi"/>
          {lhc && lhc!==m.handicap &&
            <div style={{marginTop:4}}>
              <button type="button" className="chip" onClick={()=>set('handicap',lhc)}>↩ Lần trước: {lhc}</button>
            </div>}</div>
        <div className="field"><label>Thể loại</label>
          <div className="presets" style={{justifyContent:'flex-start'}}>
            {GAMES.map(g=><button key={g} className={'chip'+(m.game===g?' on':'')} onClick={()=>set('game',g)}>{g}</button>)}
          </div></div>
        <div className="field"><label>{!init.id&&two?'Kết quả trận 1':'Kết quả'}</label>
          <div className="modeseg" style={{alignSelf:'flex-start'}}>
            {RES.map(([k,t])=><button key={k} className={m.result===k?'on':''} onClick={()=>set('result',k)}>{t}</button>)}
          </div></div>
        <div className="field"><label>{!init.id&&two?'Tỉ số trận 1 (tuỳ ý)':'Tỉ số (tuỳ ý)'}</label>
          <input value={m.score} onChange={e=>set('score',e.target.value)} placeholder="Ví dụ: 5-3"/></div>
        {!init.id && (two
          ? <>
              <div className="field"><label>Kết quả trận 2 (cùng đối thủ)</label>
                <div className="modeseg" style={{alignSelf:'flex-start'}}>
                  {RES.map(([k,t])=><button key={k} className={m.result2===k?'on':''} onClick={()=>set('result2',k)}>{t}</button>)}
                </div></div>
              <div className="field"><label>Tỉ số trận 2 (tuỳ ý)</label>
                <input value={m.score2} onChange={e=>set('score2',e.target.value)} placeholder="Ví dụ: 5-4"/></div>
              <button type="button" className="chip" style={{alignSelf:'flex-start',marginBottom:8}} onClick={()=>setTwo(false)}>✕ Bỏ trận 2</button>
            </>
          : <button type="button" className="chip" style={{alignSelf:'flex-start',marginBottom:8}} onClick={enableTwo}>＋ Ghi thêm trận 2 (cùng đối thủ)</button>)}
        <div className="field"><label>Phong độ của bạn</label>
          <div className="presets" style={{justifyContent:'flex-start'}}>
            {FEELS.map(f=><button key={f.v} className={'chip'+(m.feel===f.v?' on':'')} style={{fontSize:'1.1875rem'}} onClick={()=>set('feel',f.v)}>{f.e}</button>)}
          </div></div>
        <div className="field"><label>Lỗi mắc phải (chọn nhiều){!init.id&&two?', chung cả 2 trận':''}</label>
          <div className="presets" style={{justifyContent:'flex-start'}}>
            {[...MISTAKES,...customMis].map(x=>{ const on=(m.mistakes||[]).includes(x); const c=m.mistakeCounts&&m.mistakeCounts[x]; return <button key={x} className={'chip'+(on?' on':'')} onClick={()=>toggle(x)}>{x}{on&&c>1?' · '+c:''}</button>; })}
          </div>
          <CustomMisAdd onAdd={onAddCustom}/></div>
        <div className="field"><label>Ghi chú / bài học</label>
          <textarea rows="4" value={m.note} onChange={e=>set('note',e.target.value)}
            placeholder="Rút ra điều gì cho lần sau? Có thể xuống dòng, ghi nhiều ý."/></div>
        <div className="rowbtns">
          {init.id && <button className="btn ghost" onClick={()=>onDel(init.id)} style={{color:'var(--danger)',flex:'0 0 auto'}}>🗑 Xoá</button>}
          <button className="btn" onClick={submit}>{!init.id&&two?'Lưu 2 trận':'Lưu'}</button>
        </div>
      </div>
    </div>
  );
}

/* ================= Tập luyện ================= */
// Lỗ: 4 góc + 2 lỗ giữa băng dài (trên/dưới). Tọa độ dùng cho cả hình vẽ lẫn tính "vào lỗ".
// Bàn tỉ lệ 2:1: vùng chơi 80×40 trong khung 100×60 (viền đều 10).
const POCKETS=[[9,9],[50,8],[91,9],[9,51],[50,52],[91,51]];
const FELT=[10,90,10,50]; // mũi băng = giới hạn di chuyển & phản bi: x0,x1,y0,y1 (2:1)
// Mốc kim cương: băng dài (trên/dưới) 6 mốc chia đều (bỏ vị trí lỗ giữa), băng ngắn (trái/phải) 3 mốc.
const DIAMONDS=(()=>{ const d=[]; [20,30,40,60,70,80].forEach(x=>{d.push([x,4]);d.push([x,56]);}); [20,30,40].forEach(y=>{d.push([4,y]);d.push([96,y]);}); return d; })();
function TableFrame(){
  // Băng cắt HÀM vào lỗ: mỗi băng là polygon, đầu vát 45° chỉ về phía lỗ; mũi băng nằm ở FELT.
  const cushions=[
    "14.5,10 46.5,10 44.5,8 16.5,8", "53.5,10 85.5,10 83.5,8 55.5,8",
    "14.5,50 46.5,50 44.5,52 16.5,52", "53.5,50 85.5,50 83.5,52 55.5,52",
    "10,14.5 10,45.5 8,43.5 8,16.5", "90,14.5 90,45.5 92,43.5 92,16.5",
  ];
  const noses=[[14.5,10,46.5,10],[53.5,10,85.5,10],[14.5,50,46.5,50],[53.5,50,85.5,50],[10,14.5,10,45.5],[90,14.5,90,45.5]];
  return (
    <g>
      <rect x="0" y="0" width="100" height="60" rx="6" fill="#171a1d"/>
      <rect x="1.4" y="1.4" width="97.2" height="57.2" rx="4.6" fill="none" stroke="#34383c" strokeWidth=".5" opacity=".8"/>
      <rect x="6" y="6" width="88" height="48" rx="2.2" fill="#bcc2c6"/>
      {cushions.map((pts,i)=><polygon key={'c'+i} points={pts} fill="#8c9298"/>)}
      {noses.map((n,i)=><line key={'n'+i} x1={n[0]} y1={n[1]} x2={n[2]} y2={n[3]} stroke="#4f565c" strokeWidth=".7" strokeLinecap="round" opacity=".9"/>)}
      {DIAMONDS.map((p,i)=><path key={'d'+i} d={`M ${p[0]} ${p[1]-1} L ${p[0]+1} ${p[1]} L ${p[0]} ${p[1]+1} L ${p[0]-1} ${p[1]} Z`} fill="#e9e3d2"/>)}
      {/* Lỗ: hố ~1.15× bi; miệng (khe hàm băng) rộng hơn — theo chuẩn WPA. */}
      {POCKETS.map((p,i)=>(<g key={'p'+i}><circle cx={p[0]} cy={p[1]} r="2.9" fill="#0c0d0f" stroke="#3d4146" strokeWidth=".35"/><circle cx={p[0]} cy={p[1]} r="2.4" fill="#000"/></g>))}
    </g>
  );
}
function bandPath(cx,cy,r,b){
  const w=Math.sqrt(Math.max(0,r*r-b*b));
  return `M ${cx-w} ${cy-b} L ${cx+w} ${cy-b} A ${r} ${r} 0 0 1 ${cx+w} ${cy+b} L ${cx-w} ${cy+b} A ${r} ${r} 0 0 1 ${cx-w} ${cy-b} Z`;
}
// Màu bi pool 1–15 (1–8 đặc, 9–15 sọc)
const POOL=[null,'#e8c020','#2456c8','#d8412f','#6b3fa0','#e07b1a','#1f8a4c','#7a2230','#1a1a1a',
  '#e8c020','#2456c8','#d8412f','#6b3fa0','#e07b1a','#1f8a4c','#7a2230'];
function Ball({x,y,r,b}){
  r=r||2.1;
  if(b.cue) return <circle cx={x} cy={y} r={r} fill="#f4f1e6" stroke="rgba(0,0,0,.4)" strokeWidth=".5"/>;
  if(b.num!=null) return (
    <g>
      {b.solid
        ? <circle cx={x} cy={y} r={r} fill={b.solid} stroke="rgba(0,0,0,.4)" strokeWidth=".5"/>
        : <><circle cx={x} cy={y} r={r} fill="#f7f4ea" stroke="rgba(0,0,0,.4)" strokeWidth=".5"/>
            <path d={bandPath(x,y,r,r*0.66)} fill={b.stripe}/></>}
      <circle cx={x} cy={y} r={r*0.5} fill="#fff"/>
      <text x={x} y={y} textAnchor="middle" dominantBaseline="central" fontSize={r*0.72} fontWeight="800" fill="#222">{b.num}</text>
    </g>
  );
  return <circle cx={x} cy={y} r={r} fill={b.c} stroke="rgba(0,0,0,.35)" strokeWidth=".5"/>;
}
// Tạo dia.balls cho bài tập tự vẽ: bi cái + các bi số
function customDia(cue,balls){
  return {balls:[{x:cue.x,y:cue.y,cue:true},...balls.map((p,i)=>{ const n=i+1; return n<=8?{x:p.x,y:p.y,num:n,solid:POOL[n]}:{x:p.x,y:p.y,num:n,stripe:POOL[n]}; })]};
}
function tipLabel(t){
  if(!t) return 'tâm bi';
  const ax=Math.abs(t.x);
  // DỌC (trục giữa) — 9 mức đầu cơ, cách đều theo |offset| của R (tip = fraction of R, ±0.5 = sát mép trước khi trượt cơ):
  //  y<0 = ĐÁNH CAO (trên tâm → cu lê/follow) ; y>0 = ĐÁNH THẤP (dưới tâm → trô/rút/draw) ; |y|<0.0625 = tâm bi.
  //  4 mức mỗi phía (xa tâm dần): stun · stun-rút/lê · rút/cu lê · rút/lê tối đa.  Ngưỡng 0.0625/0.1875/0.3125/0.4375.
  const ay=Math.abs(t.y); let v='';
  if(ay>=0.0625){
    const lvl = ay>=0.4375?4:ay>=0.3125?3:ay>=0.1875?2:1; // 1=sát tâm … 4=sát mép
    v = (t.y>0
      ? ['','dưới tâm nhẹ (gần stun)','dưới tâm · stun-trô','trên đáy bi · trô (draw)','sát đáy bi · trô tối đa (max draw)']
      : ['','trên tâm nhẹ (gần stun)','trên tâm · stun-lê','cu lê · theo (follow)','sát đỉnh bi · lê tối đa (max follow)'])[lvl];
  }
  // NGANG: áp phê trái/phải + độ mạnh
  let h='';
  if(ax>=0.14){ const sx=ax>=0.34?' nhiều':(ax>=0.23?'':' nhẹ'); h=(t.x<0?'áp phê trái':'áp phê phải')+sx; }
  if(!v && !h) return 'tâm bi';
  return [v,h].filter(Boolean).join(' · ');
}
// Gợi ý đầu cơ: đánh giá vị trí bi kế so với hướng ngắm để chọn theo/rút + xoáy
function suggestTip(cue,obj,nxt){
  const ax=obj.x-cue.x, ay=obj.y-cue.y, al=Math.hypot(ax,ay)||1, ux=ax/al, uy=ay/al;
  const bx=nxt.x-obj.x, by=nxt.y-obj.y, bl=Math.hypot(bx,by)||1, vx=bx/bl, vy=by/bl;
  const dot=ux*vx+uy*vy;        // bi kế ở phía trước (theo) hay phía sau (rút)
  const cross=ux*vy-uy*vx;      // bi kế lệch trái/phải hướng ngắm
  const y=dot>0.3?-0.55:(dot<-0.3?0.55:0);
  const x=cross>0.3?0.5:(cross<-0.3?-0.5:0);
  return {x,y};
}
// Đường bi cái sau khi chạm bi mục tiêu (mô hình gần đúng: theo/rút + xoáy, nảy băng)
function reflectPath2(p0,d,len,RX){
  const x0=RX[0],x1=RX[1],y0=RX[2],y1=RX[3];
  let p={x:p0.x,y:p0.y}, dx=d.x, dy=d.y; const pts=[{x:p.x,y:p.y}]; let budget=len;
  for(let it=0; it<8 && budget>0.5; it++){
    let tx=Infinity,ty=Infinity;
    if(dx>1e-6) tx=(x1-p.x)/dx; else if(dx<-1e-6) tx=(x0-p.x)/dx;
    if(dy>1e-6) ty=(y1-p.y)/dy; else if(dy<-1e-6) ty=(y0-p.y)/dy;
    const twall=Math.min(tx,ty); const t=Math.min(twall,budget);
    const np={x:p.x+dx*t,y:p.y+dy*t}; pts.push(np); budget-=t; p=np;
    if(t>=twall-1e-9){ if(t===tx)dx=-dx; if(t===ty)dy=-dy; } else break;
  }
  return pts;
}
function cuePath(cue,obj,tip,power){
  const ux=obj.x-cue.x, uy=obj.y-cue.y, ul=Math.hypot(ux,uy)||1; const u={x:ux/ul,y:uy/ul};
  const t={x:-u.y,y:u.x}; const r=3.05;
  const contact={x:obj.x-u.x*2*r, y:obj.y-u.y*2*r};
  const follow=-tip.y, lateral=tip.x;
  let dx=follow*u.x+lateral*t.x, dy=follow*u.y+lateral*t.y;
  const dl=Math.hypot(dx,dy);
  if(dl<0.12) return {contact, pts:[], stop:true};
  dx/=dl; dy/=dl;
  return {contact, pts:reflectPath2(contact,{x:dx,y:dy}, 8+power*80, FELT), stop:false};
}
function MiniTable({dia}){
  if(!dia) return null;
  return (
    <svg className="mtable" viewBox="0 0 100 60" role="img" aria-label="Sơ đồ bàn bi-a">
      <defs>
        <marker id="ncAh" markerUnits="userSpaceOnUse" markerWidth="7" markerHeight="7" refX="4.6" refY="2.6" orient="auto">
          <path d="M0,0 L5.2,2.6 L0,5.2 Z" fill="#ffd166"/>
        </marker>
      </defs>
      <TableFrame/>
      {dia.stick && <line x1={dia.stick[0]} y1={dia.stick[1]} x2={dia.stick[2]} y2={dia.stick[3]}
        stroke="#caa05a" strokeWidth="2.6" strokeLinecap="round"/>}
      {dia.line && <line x1={dia.line[0]} y1={dia.line[1]} x2={dia.line[2]} y2={dia.line[3]}
        stroke="#ffffff" strokeOpacity=".5" strokeWidth=".7" strokeDasharray="2 2"/>}
      {(dia.arrows||[]).map((a,i)=><line key={'a'+i} x1={a[0]} y1={a[1]} x2={a[2]} y2={a[3]}
        stroke="#ffd166" strokeWidth="1.1" strokeOpacity=".95" markerEnd="url(#ncAh)"/>)}
      {dia.zone && <circle cx={dia.zone[0]} cy={dia.zone[1]} r={dia.zone[2]} fill="none"
        stroke="#ffd166" strokeWidth=".8" strokeDasharray="2.2 1.6"/>}
      {dia.path && dia.path.length>1 &&
        <polyline points={dia.path.map(p=>p.x+','+p.y).join(' ')} fill="none" stroke="#5fb6ff"
          strokeWidth="1.2" strokeLinejoin="round" strokeDasharray="3 2"/>}
      {dia.balls.map((b,i)=><Ball key={'b'+i} x={b.x} y={b.y} r={b.r} b={b}/>)}
    </svg>
  );
}
function Spark({vals}){
  if(!vals||vals.length<2) return null;
  const w=72,h=22;
  const pts=vals.map((v,i)=>`${(i/(vals.length-1))*w},${(h-2)-(v/100)*(h-4)}`).join(' ');
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{display:'block'}}>
      <polyline points={pts} fill="none" stroke="var(--accent)" strokeWidth="1.8"
        strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  );
}
function LineChart({vals,color='var(--accent)'}){
  if(!vals||vals.length<2) return <div className="muted small" style={{padding:'6px 0'}}>Cần ≥2 mốc dữ liệu để vẽ.</div>;
  const W=300,H=104,pad=8;
  const x=(i)=> pad + i/(vals.length-1)*(W-2*pad);
  const y=(v)=> (H-pad) - (v/100)*(H-2*pad);
  const pts=vals.map((v,i)=>`${x(i)},${y(v)}`).join(' ');
  const lastI=vals.length-1;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{width:'100%',display:'block'}} preserveAspectRatio="none">
      {[0,50,100].map(g=><line key={g} x1={pad} y1={y(g)} x2={W-pad} y2={y(g)}
        stroke="var(--line)" strokeWidth="1" strokeDasharray="3 4"/>)}
      <polyline points={pts} fill="none" stroke={color} strokeWidth="2.6"
        strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke"/>
      <circle cx={x(lastI)} cy={y(vals[lastI])} r="3.5" fill={color}/>
    </svg>
  );
}
function DrillCard({d,recs,onScore,onDelete,onEdit}){
  const [open,setOpen]=useState(false);
  const last=recs[0];
  const best=recs.length? Math.max(...recs.map(r=>r.score)) : null;
  const vals=recs.slice(0,8).reverse().map(r=>Math.round(r.score/r.max*100));
  const cat=DRILL_CATS[d.cat];
  return (
    <div className="card drillC">
      <div className="drillH" onClick={()=>setOpen(o=>!o)}>
        <span className="catpill" style={{border:'1px solid '+cat.c,color:cat.c}}>{cat.t}{d.custom?' ✎':''}</span>
        <div className="dn"><b>{d.name}</b><small>Mục tiêu {d.target} · đã tập {recs.length} lần</small></div>
        <div className="sc">{last
          ? <><b>{last.score}/{d.max}</b><small>gần nhất</small></>
          : <span className="muted small">chưa tập</span>}</div>
        {onEdit && <button className="chip" onClick={(e)=>{e.stopPropagation();onEdit();}} style={{marginLeft:6,flex:'none'}}>✎</button>}
        {onDelete && <button className="xbtn" onClick={(e)=>{e.stopPropagation();onDelete();}} style={{marginLeft:4}}>✕</button>}
      </div>
      {open &&
        <div className="drillB">
          {d.dia && <MiniTable dia={d.dia}/>}
          <div className="kv"><b>Cách đặt:</b> {d.setup}</div>
          <div className="kv"><b>Chấm điểm:</b> {d.scoring}.</div>
          <div className="kv"><b>Vì sao tập:</b> {d.why}</div>
          {d.fixes&&d.fixes.length>0 &&
            <div className="tags">{d.fixes.map(f=><span key={f} className="tag2">sửa: {f}</span>)}</div>}
          {recs.length>0 &&
            <div className="statline">
              {best!=null && <span>Tốt nhất <b>{best}/{d.max}</b></span>}
              {vals.length>=2 && <span style={{display:'flex',alignItems:'center',gap:6}}>Tiến bộ <Spark vals={vals}/></span>}
            </div>}
          <button className="btn acc sm" style={{alignSelf:'flex-start'}} onClick={()=>onScore(d)}>＋ Ghi điểm buổi tập</button>
        </div>}
    </div>
  );
}
function ScoreModal({d,onSave,close}){
  const [score,setScore]=useState(()=>Math.round(d.max*0.6));
  const [note,setNote]=useState('');
  return (
    <div className="scrim" onClick={close}>
      <div className="sheet" onClick={e=>e.stopPropagation()}>
        <h3>{d.name}</h3>
        <div className="muted small" style={{margin:'-8px 0 6px'}}>{d.scoring} · mục tiêu {d.target}</div>
        <div className="stepper">
          <button onClick={()=>setScore(s=>Math.max(0,s-1))} aria-label="Giảm">－</button>
          <div className="sv">{score}<small>trên {d.max}</small></div>
          <button onClick={()=>setScore(s=>Math.min(d.max,s+1))} aria-label="Tăng">＋</button>
        </div>
        <input type="range" min="0" max={d.max} value={score} onChange={e=>setScore(+e.target.value)}
          style={{width:'100%',accentColor:'var(--gold)',margin:'6px 0 14px'}}/>
        <div className="field"><label>Ghi chú (tuỳ chọn)</label>
          <input value={note} onChange={e=>setNote(e.target.value)} placeholder="Cảm giác, điều cần nhớ cho lần sau..."/></div>
        <button className="btn wide" onClick={()=>onSave({drill:d.key,max:d.max,score,note:note.trim()})}>Lưu kết quả</button>
      </div>
    </div>
  );
}
function SessionBuilder({init,drills,weakKeys,onSave,onDel,close}){
  const [name,setName]=useState(init?init.name:'');
  const [date,setDate]=useState(init?(init.date||todayStr()):todayStr());
  const [keys,setKeys]=useState(init?(init.drills||[]):[]);
  const toggle=(k)=>setKeys(a=>a.includes(k)?a.filter(x=>x!==k):[...a,k]);
  const addWeak=()=>setKeys(a=>[...new Set([...a,...(weakKeys||[])])]);
  return (
    <div className="scrim" onClick={close}>
      <div className="sheet" onClick={e=>e.stopPropagation()}>
        <h3>{init?'Sửa buổi tập':'Thiết kế buổi tập'}</h3>
        <div className="field"><label>Tên buổi tập</label>
          <input value={name} onChange={e=>setName(e.target.value)} placeholder="Ví dụ: Sửa vị trí bi cái / Buổi sáng"/></div>
        <div className="field"><label>Ngày tập</label>
          <input type="date" value={date} onChange={e=>setDate(e.target.value)}/></div>
        {(weakKeys&&weakKeys.length>0) &&
          <button className="btn ghost wide" style={{marginBottom:10}} onClick={addWeak}>🎯 Thêm bài theo điểm yếu của tôi</button>}
        <div className="field"><label>Chọn bài tập ({keys.length})</label>
          {Object.entries(DRILL_CATS).map(([ck,cv])=>{ const ds=drills.filter(d=>d.cat===ck); if(!ds.length) return null; return (
            <div key={ck} style={{marginBottom:6}}>
              <div className="small" style={{margin:'4px 0',color:cv.c,fontWeight:800}}>{cv.t}</div>
              <div className="presets" style={{justifyContent:'flex-start'}}>
                {ds.map(d=><button key={d.key} type="button" className={'chip'+(keys.includes(d.key)?' on':'')} onClick={()=>toggle(d.key)}>{d.name}</button>)}
              </div>
            </div>); })}
        </div>
        <div className="rowbtns">
          {onDel && <button className="btn ghost" onClick={onDel} style={{color:'var(--danger)',flex:'0 0 auto'}}>🗑 Xoá</button>}
          <button className="btn" onClick={()=>{ if(!keys.length) return; onSave({...(init||{}),name:name.trim()||'Buổi tập',date,drills:keys}); }}>Lưu buổi tập</button>
        </div>
      </div>
    </div>
  );
}
function DrillBuilder({init,onSave,close}){
  const iBalls=init&&init.dia? init.dia.balls.filter(b=>b.num!=null).sort((a,b)=>a.num-b.num).map(b=>({x:b.x,y:b.y})) : [{x:54,y:22},{x:70,y:32}];
  const iCue=init&&init.dia? (init.dia.balls.find(b=>b.cue)||{x:20,y:27}) : {x:20,y:27};
  const [name,setName]=useState(init?init.name:''); const [cat,setCat]=useState(init?init.cat:'pot');
  const [max,setMax]=useState(init?init.max:10); const [target,setTarget]=useState(init?(init.target||''):'');
  const [scoring,setScoring]=useState(init?(init.scoring||''):''); const [setup,setSetup]=useState(init?(init.setup||''):'');
  const [cue,setCue]=useState({x:iCue.x,y:iCue.y});
  const [balls,setBalls]=useState(iBalls);
  const drag=useRef(null), svgRef=useRef(null);
  const toSvg=(e)=>{ const r=svgRef.current.getBoundingClientRect();
    const cx=e.touches?e.touches[0].clientX:e.clientX, cy=e.touches?e.touches[0].clientY:e.clientY;
    return {x:Math.round(Math.max(FELT[0],Math.min(FELT[1],(cx-r.left)/r.width*100))),
            y:Math.round(Math.max(FELT[2],Math.min(FELT[3],(cy-r.top)/r.height*60)))}; };
  const place=(k,p)=>{ if(k==='cue') setCue(p); else setBalls(a=>a.map((b,i)=>i===k?p:b)); };
  const down=(e)=>{ const p=toSvg(e); let best='cue',bd=Math.hypot(p.x-cue.x,p.y-cue.y);
    balls.forEach((b,i)=>{const d=Math.hypot(p.x-b.x,p.y-b.y); if(d<bd){bd=d;best=i;}});
    drag.current=best; place(best,p); };
  const move=(e)=>{ if(drag.current==null) return; e.preventDefault(); place(drag.current,toSvg(e)); };
  const up=()=>{ drag.current=null; };
  const addBall=()=>setBalls(a=>a.length>=15?a:[...a,{x:46+(a.length%5)*8, y:24+Math.floor(a.length/5)*7}]);
  const rmBall=()=>setBalls(a=>a.slice(0,-1));
  const dia=customDia(cue,balls);
  return (
    <div className="scrim" onClick={close}>
      <div className="sheet" onClick={e=>e.stopPropagation()}>
        <h3>{init?'Sửa bài tập':'Tạo bài tập'}</h3>
        <div className="muted small" style={{margin:'-8px 0 6px'}}>Kéo bi để đặt vị trí; thêm tối đa 15 bi + bi cái.</div>
        <svg ref={svgRef} className="mtable" viewBox="0 0 100 60" preserveAspectRatio="xMidYMid meet"
          style={{width:'100%',maxWidth:'none',touchAction:'none'}}
          onMouseDown={down} onMouseMove={move} onMouseUp={up} onMouseLeave={up}
          onTouchStart={down} onTouchMove={move} onTouchEnd={up}>
          <TableFrame/>
          {dia.balls.map((b,i)=><Ball key={i} x={b.x} y={b.y} b={b}/>)}
        </svg>
        <div className="ghostform" style={{justifyContent:'center',marginTop:8}}>
          <button className="chip" onClick={rmBall} disabled={!balls.length}>－ Bớt bi</button>
          <span className="muted small">{balls.length} bi + bi cái</span>
          <button className="chip" onClick={addBall} disabled={balls.length>=15}>＋ Thêm bi</button>
        </div>
        <div className="field" style={{marginTop:8}}><label>Tên bài tập</label>
          <input value={name} onChange={e=>setName(e.target.value)} placeholder="Ví dụ: Chạy 6 bi vị trí"/></div>
        <div className="field"><label>Nhóm</label>
          <div className="presets" style={{justifyContent:'flex-start'}}>
            {Object.entries(DRILL_CATS).map(([k,v])=><button key={k} type="button" className={'chip'+(cat===k?' on':'')} onClick={()=>setCat(k)}>{v.t}</button>)}
          </div></div>
        <div className="field"><label>Cách đặt / mô tả</label>
          <textarea rows="2" value={setup} onChange={e=>setSetup(e.target.value)} placeholder="Mô tả cách tập..."/></div>
        <div className="field"><label>Cách chấm điểm</label>
          <input value={scoring} onChange={e=>setScoring(e.target.value)} placeholder="Ví dụ: Số bi vào lỗ liên tiếp"/></div>
        <div style={{display:'flex',gap:10}}>
          <div className="field" style={{flex:1}}><label>Thang điểm tối đa</label>
            <input type="number" value={max} onChange={e=>setMax(Math.max(1,Math.min(50,+e.target.value||1)))}/></div>
          <div className="field" style={{flex:1}}><label>Mục tiêu</label>
            <input value={target} onChange={e=>setTarget(e.target.value)} placeholder="Ví dụ: ≥7/10"/></div>
        </div>
        <button className="btn wide" onClick={()=>{ if(!name.trim()) return;
          onSave({...(init||{}),key:init?init.key:uid('cd'),custom:true,cat,name:name.trim(),max:+max,target:target.trim()||('≥'+Math.round(max*0.7)+'/'+max),
            scoring:scoring.trim()||'Tự chấm theo mục tiêu',setup:setup.trim()||'Bài tập tự tạo.',why:init?(init.why||'Bài tập do bạn thiết kế.'):'Bài tập do bạn thiết kế.',fixes:init?(init.fixes||[]):[],dia}); }}>{init?'Lưu sửa':'Lưu bài tập'}</button>
      </div>
    </div>
  );
}
function ProblemBuilder({init,onSave,close}){
  const iBalls=init&&init.dia? init.dia.balls.filter(b=>b.num!=null).sort((a,b)=>a.num-b.num).map(b=>({x:b.x,y:b.y})) : [{x:52,y:26},{x:72,y:32}];
  const iCue=init&&init.dia? (init.dia.balls.find(b=>b.cue)||{x:22,y:30}) : {x:22,y:30};
  const [name,setName]=useState(init?init.name:''); const [tag,setTag]=useState(init?(init.tag||''):'');
  const [sit,setSit]=useState(init?(init.sit||''):''); const [fix,setFix]=useState(init?(init.fix||''):'');
  const [cue,setCue]=useState({x:iCue.x,y:iCue.y});
  const [balls,setBalls]=useState(iBalls);
  const drag=useRef(null), svgRef=useRef(null);
  const toSvg=(e)=>{ const r=svgRef.current.getBoundingClientRect();
    const cx=e.touches?e.touches[0].clientX:e.clientX, cy=e.touches?e.touches[0].clientY:e.clientY;
    return {x:Math.round(Math.max(FELT[0],Math.min(FELT[1],(cx-r.left)/r.width*100))),
            y:Math.round(Math.max(FELT[2],Math.min(FELT[3],(cy-r.top)/r.height*60)))}; };
  const place=(k,p)=>{ if(k==='cue') setCue(p); else setBalls(a=>a.map((b,i)=>i===k?p:b)); };
  const down=(e)=>{ const p=toSvg(e); let best='cue',bd=Math.hypot(p.x-cue.x,p.y-cue.y);
    balls.forEach((b,i)=>{const d=Math.hypot(p.x-b.x,p.y-b.y); if(d<bd){bd=d;best=i;}}); drag.current=best; place(best,p); };
  const move=(e)=>{ if(drag.current==null) return; e.preventDefault(); place(drag.current,toSvg(e)); };
  const up=()=>{ drag.current=null; };
  const addBall=()=>setBalls(a=>a.length>=15?a:[...a,{x:46+(a.length%5)*8, y:24+Math.floor(a.length/5)*7}]);
  const rmBall=()=>setBalls(a=>a.slice(0,-1));
  const dia=customDia(cue,balls);
  return (
    <div className="scrim" onClick={close}>
      <div className="sheet" onClick={e=>e.stopPropagation()}>
        <h3>{init?'Sửa thế khó':'Thêm thế khó'}</h3>
        <div className="muted small" style={{margin:'-8px 0 6px'}}>Dựng thế bi minh hoạ, rồi ghi cách xử lý.</div>
        <svg ref={svgRef} className="mtable" viewBox="0 0 100 60" preserveAspectRatio="xMidYMid meet"
          style={{width:'100%',maxWidth:'none',touchAction:'none'}}
          onMouseDown={down} onMouseMove={move} onMouseUp={up} onMouseLeave={up}
          onTouchStart={down} onTouchMove={move} onTouchEnd={up}>
          <TableFrame/>
          {dia.balls.map((b,i)=><Ball key={i} x={b.x} y={b.y} b={b}/>)}
        </svg>
        <div className="ghostform" style={{justifyContent:'center',marginTop:8}}>
          <button className="chip" onClick={rmBall} disabled={!balls.length}>－ Bớt bi</button>
          <span className="muted small">{balls.length} bi + bi cái</span>
          <button className="chip" onClick={addBall} disabled={balls.length>=15}>＋ Thêm bi</button>
        </div>
        <div className="field" style={{marginTop:8}}><label>Tên tình huống</label>
          <input value={name} onChange={e=>setName(e.target.value)} placeholder="Ví dụ: Bi kẹt góc"/></div>
        <div className="field"><label>Nhãn ngắn</label>
          <input value={tag} onChange={e=>setTag(e.target.value)} placeholder="Ví dụ: Góc bí"/></div>
        <div className="field"><label>Tình huống</label>
          <textarea rows="2" value={sit} onChange={e=>setSit(e.target.value)} placeholder="Mô tả thế bi khó..."/></div>
        <div className="field"><label>Cách xử lý</label>
          <textarea rows="3" value={fix} onChange={e=>setFix(e.target.value)} placeholder="Nên đánh thế nào..."/></div>
        <button className="btn wide" onClick={()=>{ if(!name.trim()) return;
          onSave({...(init||{}),custom:true,name:name.trim(),tag:tag.trim()||'Tự ghi',sit:sit.trim(),fix:fix.trim()||'(chưa ghi)',dia}); }}>{init?'Lưu sửa':'Lưu thế khó'}</button>
      </div>
    </div>
  );
}
/* ===== Hướng dẫn run-out (tự tạo/ tự đặt/ ảnh + gợi ý đầu cơ từng viên) ===== */
const RN_MINX=15, RN_MAXX=85, RN_MINY=15, RN_MAXY=45, RN_SPOT={x:70,y:30};
const rnClamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function rnInFelt(p){ if(p.x<RN_MINX||p.x>RN_MAXX||p.y<RN_MINY||p.y>RN_MAXY) return false; return POCKETS.every(q=>Math.hypot(p.x-q[0],p.y-q[1])>6); }
function rnSegDist(p,a,b){ const abx=b.x-a.x, aby=b.y-a.y, d2=abx*abx+aby*aby||1e-9; let t=((p.x-a.x)*abx+(p.y-a.y)*aby)/d2; t=Math.max(0,Math.min(1,t)); return Math.hypot(p.x-(a.x+abx*t), p.y-(a.y+aby*t)); }
function genRackOnce(n){
  const all=[{x:RN_SPOT.x,y:RN_SPOT.y}], others=[]; let g=0;
  while(others.length<n-1 && g<4000){ g++; const p={x:RN_MINX+(RN_MAXX-RN_MINX)*Math.random(), y:RN_MINY+(RN_MAXY-RN_MINY)*Math.random()};
    if(!rnInFelt(p)) continue; if(all.some(q=>Math.hypot(p.x-q.x,p.y-q.y)<6.2)) continue; others.push(p); all.push(p); }
  let cue=null; g=0;
  while(!cue && g<4000){ g++; const p={x:RN_MINX+(RN_MAXX-RN_MINX)*Math.random(), y:RN_MINY+(RN_MAXY-RN_MINY)*Math.random()};
    if(rnInFelt(p) && all.every(q=>Math.hypot(p.x-q.x,p.y-q.y)>7)) cue=p; }
  if(!cue) cue={x:24,y:30};
  return {cue, balls:[...others, {x:RN_SPOT.x,y:RN_SPOT.y}], game:n, bih:true}; // BI CẦM TAY: engine đặt bi cái tối ưu cho hình bi mới (cue chỉ là dự phòng)
}
function genRack(n){ // sinh lại tới khi cue có ĐƯỜNG THOÁNG tới bi 1 (khớp ngưỡng traffic ~2.2 đv của engine) → thế mặc định không kẹt ngay cú 1
  let best=null;
  for(let a=0;a<14;a++){ const rk=genRackOnce(n), b0=rk.balls[0];
    const blocked=rk.balls.slice(1).some(q=>rnSegDist(q,rk.cue,b0)<2.2);
    if(!blocked) return rk; best=rk; }
  return best;
}
function rnForce(d){ return d<16?'nhẹ':(d<36?'vừa':'chắc'); }
function rnFollow(tip){ if(!tip) return ''; return tip.y<-0.28?'lê tới (đánh cao)':(tip.y>0.28?'trô về (đánh thấp)':'dừng bi (stun)'); }
function runoutGuide(layout){
  const seq=layout.balls, steps=[], cue0={x:layout.cue.x,y:layout.cue.y};
  for(let i=0;i<seq.length;i++){
    const obj=seq[i], nxt=seq[i+1]; let cuePos;
    if(i===0) cuePos=cue0;
    else { const pv=seq[i-1], dx=obj.x-pv.x, dy=obj.y-pv.y, dl=Math.hypot(dx,dy)||1; cuePos={x:rnClamp(obj.x-dx/dl*9,RN_MINX,RN_MAXX), y:rnClamp(obj.y-dy/dl*9,RN_MINY,RN_MAXY)}; }
    const dObj=Math.hypot(obj.x-cuePos.x,obj.y-cuePos.y);
    let tip=null,path=null,zone=null,force;
    if(nxt){ tip=suggestTip(cuePos,obj,nxt); const cp=cuePath(cuePos,obj,tip,0.42); path=cp.pts;
      const zx=nxt.x-obj.x, zy=nxt.y-obj.y, zl=Math.hypot(zx,zy)||1; zone={x:rnClamp(nxt.x-zx/zl*11,RN_MINX-3,RN_MAXX+3), y:rnClamp(nxt.y-zy/zl*11,RN_MINY-3,RN_MAXY+3), r:8}; force=rnForce(dObj+zl*0.4); }
    else force=rnForce(dObj);
    steps.push({n:i+1,obj,cuePos,tip,path,zone,force,last:!nxt});
  }
  return steps;
}
const RN_K=80/2.54;                               // app-units / mét (bàn app FELT=[10,90,10,50])
const rnA2S=(p)=>[(p.x-10)/RN_K,(p.y-10)/RN_K];   // bàn app {x,y} → SI [x,y]
const rnS2A=(p)=>({x:10+p[0]*RN_K,y:10+p[1]*RN_K});// SI [x,y] → bàn app {x,y}
const RN_PK=['trên-trái','trên-phải','dưới-trái','dưới-phải','giữa-trên','giữa-dưới']; // theo thứ tự POCK engine
// steps[] do engine runoutRoute trả (toạ độ SI). Dựng dia theo toạ độ bàn app.
function rnDia(layout, steps, ov, altOpt){
  const overview=(ov===-1), noRoute=(ov==null || !steps || !steps.length || (ov>=0 && !steps[ov]));
  if(overview || noRoute){ // Tổng quan = cả bàn + mũi tên thứ tự; đang lập map / chưa tính = chỉ bi (giấu thứ tự)
    const cueP=(layout.bih && steps && steps[0] && steps[0].cue)?rnS2A(steps[0].cue):layout.cue; // BIH: bi cái ở chỗ engine đặt (steps[0].cue)
    const balls=[{x:cueP.x,y:cueP.y,cue:true}];
    layout.balls.forEach((b,i)=>{ const n=i+1; balls.push(n<=8?{x:b.x,y:b.y,num:n,solid:POOL[n]}:{x:b.x,y:b.y,num:n,stripe:POOL[n]}); });
    const dia={balls};
    if(overview){ const ar=[]; for(let i=0;i<layout.balls.length-1;i++){ const a=layout.balls[i],b=layout.balls[i+1]; ar.push([a.x,a.y,b.x,b.y]); } dia.arrows=ar; }
    return dia;
  }
  const s0=steps[ov], s=altOpt?{...s0,path:altOpt.path,bx:altOpt.bx,by:altOpt.by,landing:altOpt.landing,rails:altOpt.rails}:s0; // phương án điều bi đang chọn ghi đè path/english/leave
  const cueA=rnS2A(s.cue), tb=rnS2A(s.ballPos);                     // bi mục tiêu Ở VỊ TRÍ CỦA CÚ NÀY (có thể đã dời do combo)
  const balls=[{x:cueA.x,y:cueA.y,cue:true}];                       // bi cái ở VỊ TRÍ CHUỖI của cú này (req: cue theo từng cú)
  (s.remain||[]).forEach(b=>{ const n=b.n, pa=rnS2A(b.p); balls.push(n<=8?{x:pa.x,y:pa.y,num:n,solid:POOL[n]}:{x:pa.x,y:pa.y,num:n,stripe:POOL[n]}); }); // bi CÒN trên bàn của cú này (engine tự mang, đúng cả khi combo đảo thứ tự)
  const dia={balls, targetHi:[tb.x,tb.y]};
  if(!s.potFail){
    dia.line=[cueA.x,cueA.y,tb.x,tb.y];                             // ngắm cue→bi mục tiêu
    if(s.path&&s.path.length>1) dia.path=s.path.map(rnS2A);         // đường bi cái thật (engine)
    if(s.isCombo){ const pkA=rnS2A(s.pocket);
      if(s.comboMode==='combo' && s.comboB){ const Bp=rnS2A(s.comboB); dia.comboLine=[tb.x,tb.y,Bp.x,Bp.y]; dia.potLine=[Bp.x,Bp.y,pkA.x,pkA.y]; dia.pocketHi=[pkA.x,pkA.y]; dia.comboHi=[Bp.x,Bp.y]; } // COMBO dọn chắn: bi mục tiêu → bi B → lỗ (ăn B)
      else if(s.caromX){ const Xp=rnS2A(s.caromX), Bp=rnS2A(s.comboB); dia.comboLine=[tb.x,tb.y,Xp.x,Xp.y]; dia.potLine=[Xp.x,Xp.y,pkA.x,pkA.y]; dia.pocketHi=[pkA.x,pkA.y]; dia.comboHi=[Bp.x,Bp.y]; } // GÃI (carom): bi mục tiêu → điểm gãi (chạm B) → lỗ
    }
    else if(s.pocket){ const pkA=rnS2A(s.pocket); dia.potLine=[tb.x,tb.y,pkA.x,pkA.y]; dia.pocketHi=[pkA.x,pkA.y]; } // bi mục tiêu → lỗ nào
    if(!s.last && s.landing){ const L=rnS2A(s.landing); dia.zone=[L.x,L.y,2.0]; } // điểm bi cái dừng = cue cú kế (phương án chính)
    if(!s.last && s.leaveAlts && s.leaveAlts.length) dia.leaveZones=s.leaveAlts.map(rnS2A); // 2-3 PHƯƠNG ÁN: các VÙNG ĐỂ BI khác cho bi kế (tuỳ chọn)
  }
  return dia;
}
function TipFace({tip,size}){
  const S=size||34, Rr=13,cx=16,cy=16,k=Rr, bx=tip?tip.x:0, by=tip?tip.y:0; // k=Rr: đầu cơ vẽ ĐÚNG vị trí thật trên mặt bi (offset = tip×bán kính); ±0.5 = nửa bán kính (max trước khi trượt cơ). Trước dùng 0.7·Rr → hiện quá gần tâm.
  return (<svg viewBox="0 0 32 32" width={S} height={S} style={{flex:'none'}}>
    <circle cx={cx} cy={cy} r={Rr} fill="#f4f1e6" stroke="#b9b3a2" strokeWidth="1"/>
    <line x1={cx} y1={cy-Rr} x2={cx} y2={cy+Rr} stroke="#d9d3c4" strokeWidth=".7"/>
    <line x1={cx-Rr} y1={cy} x2={cx+Rr} y2={cy} stroke="#d9d3c4" strokeWidth=".7"/>
    <circle cx={cx+bx*k} cy={cy+by*k} r="3.4" fill="#e0556b" stroke="#fff" strokeWidth="1.1"/>
  </svg>);
}
function CoachTable({dia,photo,onClick,cls}){
  return (<svg className={cls||'mtable'} viewBox="0 0 100 60" role="img" aria-label="Bàn bi-a" onClick={onClick} style={{cursor:onClick?'crosshair':'default'}}>
    <defs><marker id="rnAh" markerUnits="userSpaceOnUse" markerWidth="7" markerHeight="7" refX="4.6" refY="2.6" orient="auto"><path d="M0,0 L5.2,2.6 L0,5.2 Z" fill="#ffd166"/></marker></defs>
    <TableFrame/>
    {photo && <image href={photo} x="10" y="10" width="80" height="40" preserveAspectRatio="xMidYMid slice" opacity="0.72"/>}
    {dia.line && <line x1={dia.line[0]} y1={dia.line[1]} x2={dia.line[2]} y2={dia.line[3]} stroke="#fff" strokeOpacity=".55" strokeWidth=".45" strokeDasharray="1.4 1.4"/>}
    {(dia.arrows||[]).map((a,i)=><line key={'a'+i} x1={a[0]} y1={a[1]} x2={a[2]} y2={a[3]} stroke="#ffd166" strokeWidth=".7" strokeOpacity=".85" markerEnd="url(#rnAh)"/>)}
    {dia.comboLine && <line x1={dia.comboLine[0]} y1={dia.comboLine[1]} x2={dia.comboLine[2]} y2={dia.comboLine[3]} stroke="#ff9a3c" strokeWidth=".8" strokeOpacity=".95" strokeDasharray="1.6 1.1"/>}
    {dia.comboHi && <circle cx={dia.comboHi[0]} cy={dia.comboHi[1]} r="1.7" fill="none" stroke="#ff9a3c" strokeWidth=".9"/>}
    {dia.potLine && <line x1={dia.potLine[0]} y1={dia.potLine[1]} x2={dia.potLine[2]} y2={dia.potLine[3]} stroke="#ffd166" strokeWidth=".7" strokeOpacity=".9" strokeDasharray="1.4 1.2" markerEnd="url(#rnAh)"/>}
    {dia.pocketHi && <circle cx={dia.pocketHi[0]} cy={dia.pocketHi[1]} r="3.4" fill="none" stroke="#ffd166" strokeWidth="1.1"/>}
    {dia.path&&dia.path.length>1 && <polyline points={dia.path.map(p=>p.x+','+p.y).join(' ')} fill="none" stroke="#5fb6ff" strokeWidth=".95" strokeLinejoin="round" strokeLinecap="round"/>}
    {dia.zone && <circle cx={dia.zone[0]} cy={dia.zone[1]} r={dia.zone[2]} fill="rgba(95,182,255,.16)" stroke="#5fb6ff" strokeWidth=".7" strokeDasharray="1.6 1.2"/>}
    {(dia.leaveZones||[]).map((z,i)=><g key={'lz'+i}><circle cx={z.x} cy={z.y} r="1.9" fill="rgba(120,200,120,.12)" stroke="#7ec97e" strokeOpacity=".85" strokeWidth=".6" strokeDasharray="1.3 1.1"/><text x={z.x} y={z.y+0.85} textAnchor="middle" fontSize="2.3" fill="#7ec97e" fontWeight="700">{i+2}</text></g>)}
    {dia.targetHi && <circle cx={dia.targetHi[0]} cy={dia.targetHi[1]} r="1.7" fill="none" stroke="#fff" strokeOpacity=".9" strokeWidth=".7"/>}
    {dia.balls.map((b,i)=><Ball key={'b'+i} x={b.x} y={b.y} r={b.r||1.1} b={b}/>)}
  </svg>);
}
function RunoutCoach(){
  const [layout,setLayout]=useState(()=>genRack(9));
  const [mode,setMode]=useState('guide');
  const [shot,setShot]=useState(0);
  const [altSel,setAltSel]=useState(0);   // phương án điều bi đang xem (0=chính)
  const [altShot,setAltShot]=useState(null); // BẤM-MỚI-TÍNH: cú đầy đủ tới vùng để bi phụ {forShot,zi,bx,by,speed,path,landing}
  const [edit,setEdit]=useState(false);
  const [pcue,setPcue]=useState(null);
  const [pballs,setPballs]=useState([]);
  const [photo,setPhoto]=useState(null);
  const [phase,setPhase]=useState('plan');
  const [t0,setT0]=useState(0);
  const [planMs,setPlanMs]=useState(0);
  const [stat,setStat]=usePersist('nc.readtable',{log:[]});
  const [steps,setSteps]=useState([]);   // do engine runoutRoute (Web Worker) tính — toạ độ SI
  const [full,setFull]=useState(false);  // bàn fullscreen
  const {solve,busy}=useSolver();
  const [altBusy,setAltBusy]=useState(false);   // bấm-mới-tính dùng CHUNG worker chính (route đã xong khi bấm)
  const fileRef=useRef(null);
  useEffect(()=>{ setAltSel(0); setAltShot(null); },[shot,steps]);   // đổi cú → về phương án chính
  useEffect(()=>{ const layoutSI={cue:rnA2S(layout.cue), balls:layout.balls.map(rnA2S), bih:!!layout.bih}; // đổi thế bi → giải lại lộ trình (né mọi bi, nối chuỗi cue); bih → engine tự đặt bi cái tối ưu
    solve({type:'runout', layout:layoutSI, felt:[0,2.54,0,1.27]}, (res)=>setSteps(Array.isArray(res)?res.map(s=>{ let o=(typeof s.bx==='number')?{...s,bx:-s.bx}:s; if(o.alts)o={...o,alts:o.alts.map(a=>(typeof a.bx==='number'?{...a,bx:-a.bx}:a))}; return o; }):[])); },[layout]); // ĐỔI english trái↔phải khi hiển thị (theo yêu cầu chủ); path vẫn là physics gốc
  const newRack=(n)=>{ setEdit(false); setPhoto(null); setLayout(genRack(n)); setShot(0); if(mode==='quiz'){ setPhase('plan'); setT0(Date.now()); } };
  const startEdit=()=>{ setPhoto(null); setPcue(null); setPballs([]); setEdit(true); };
  const onFile=(e)=>{ const f=e.target.files&&e.target.files[0]; if(!f) return; const rd=new FileReader(); rd.onload=()=>{ setPhoto(rd.result); setPcue(null); setPballs([]); setEdit(true); }; rd.readAsDataURL(f); e.target.value=''; };
  const svgXY=(e)=>{ const s=e.currentTarget, r=s.getBoundingClientRect(); return {x:(e.clientX-r.left)/r.width*100, y:(e.clientY-r.top)/r.height*60}; };
  const onPlace=(e)=>{ const p=svgXY(e);
    if(pcue && Math.hypot(pcue.x-p.x,pcue.y-p.y)<3.2){ setPcue(null); return; }
    const bi=pballs.findIndex(b=>Math.hypot(b.x-p.x,b.y-p.y)<3.2);
    if(bi>=0){ setPballs(pballs.filter((_,i)=>i!==bi)); return; }
    if(!rnInFelt(p)) return;
    if(!pcue){ setPcue(p); return; }
    if(pballs.length>=10) return;
    setPballs([...pballs,p]);
  };
  const finishEdit=()=>{ if(!(pcue&&pballs.length>=2)) return; setLayout({cue:pcue,balls:pballs,game:pballs.length}); setEdit(false); setShot(0); if(mode==='quiz'){ setPhase('plan'); setT0(Date.now()); } };
  const startQuiz=()=>{ setMode('quiz'); setPhase('plan'); setT0(Date.now()); setShot(0); };
  const reveal=()=>{ setPlanMs(Date.now()-t0); setPhase('reveal'); };
  const score=(ok)=>{ const log=[{ms:planMs,ok},...(stat.log||[])].slice(0,40); setStat({log}); newRack(layout.game); };
  const editDia={balls:[]};
  if(pcue) editDia.balls.push({x:pcue.x,y:pcue.y,cue:true});
  pballs.forEach((b,i)=>{ const n=i+1; editDia.balls.push(n<=8?{x:b.x,y:b.y,num:n,solid:POOL[n]}:{x:b.x,y:b.y,num:n,stripe:POOL[n]}); });
  const planning=(mode==='quiz'&&phase==='plan');
  const curStep=(shot>=0&&steps[shot])?steps[shot]:null;                    // BẤM-MỚI-TÍNH: phương án phụ (vùng ②③) → tính đường bi đầy đủ khi chạm
  const nZones=(curStep&&curStep.leaveAlts&&!curStep.last&&!curStep.isCombo)?curStep.leaveAlts.length:0;
  const curAlt=(altShot&&altShot.forShot===shot&&!altShot.potFail)?altShot:null; // cú phụ ĐÃ tính
  const dispStep=curAlt?{...curStep,bx:curAlt.bx,by:curAlt.by,speed:curAlt.speed,rails:curAlt.rails}:curStep;
  const computeAlt=(zi)=>{ if(!curStep||!curStep.leaveAlts||!curStep.leaveAlts[zi]||altBusy)return; // BẤM-MỚI-TÍNH: worker TẠO MỚI mỗi lần (đáng tin, tự huỷ)
    const others=(curStep.remain||[]).filter(b=>b.n!==curStep.n).map(b=>b.p), sh=shot; setAltBusy(true);
    let w; try{ w=new Worker(URL.createObjectURL(new Blob([document.getElementById('dieubi-engine').textContent],{type:'application/javascript'}))); }catch(e){ setAltBusy(false); return; }
    const done=(res)=>{ setAltBusy(false); setAltShot((res&&!res.potFail)?{forShot:sh,zi,bx:-res.bx,by:res.by,speed:res.speed,path:res.path,landing:res.landing,rails:res.rails}:{forShot:sh,zi,potFail:true}); try{w.terminate();}catch(e){} };
    w.onmessage=(e)=>done(e.data.res); w.onerror=()=>done({potFail:true});
    w.postMessage({type:'altshot',cue:curStep.cue,ball:curStep.ballPos,pocket:curStep.pocket,leave:curStep.leaveAlts[zi],others,felt:[0,2.54,0,1.27],gen:1});
    setTimeout(()=>{ setAltBusy(b=>{ if(b){try{w.terminate();}catch(e){}} return false; }); },12000); }; // an toàn: quá 12s thì thôi
  const mainDia=rnDia(layout, steps, planning?null:shot, curAlt);
  const dbgPos=()=>{ const cueSI=(layout.bih&&steps[0]&&steps[0].cue)?steps[0].cue:rnA2S(layout.cue); const ballsSI=layout.balls.map(rnA2S); const cs=steps[shot<0?0:shot]; return 'cue='+JSON.stringify(cueSI.map(x=>+x.toFixed(3)))+' balls='+JSON.stringify(ballsSI.map(b=>b.map(x=>+x.toFixed(3))))+(cs&&!cs.potFail?(' | cú'+cs.n+' lỗ'+cs.pk+' bx='+(cs.bx||0).toFixed(2)+' by='+(cs.by||0).toFixed(2)+' sp='+(cs.speed||0).toFixed(2)):''); }; // DEBUG: copy toạ độ SI để báo lỗi chính xác
  const log=stat.log||[];
  const avgMs=log.length? log.reduce((s,x)=>s+x.ms,0)/log.length : 0;
  const okRate=log.length? Math.round(log.filter(x=>x.ok).length/log.length*100) : 0;
  const StepList=()=> (
    <div>
      {steps.map((s,i)=>(
        <div key={i} className={'card rnstep'+(i===shot?' on':'')} onClick={()=>!s.potFail&&setShot(i)}>
          <div className="rnnum">{s.n}</div>
          {s.potFail
            ? <div style={{flex:1,minWidth:0,fontSize:'0.8125rem',lineHeight:1.4,color:'var(--danger)'}}><b>Kẹt ở bi {s.n}</b>: {s.reason}. Cần đánh thủ hoặc phá thế trước.</div>
            : <>
                {s.isCombo ? <TipFace tip={{x:s.bx,y:-s.by}}/> : <TipFace tip={s.last?null:{x:s.bx,y:-s.by}}/>}
                <div style={{flex:1,minWidth:0,fontSize:'0.8125rem',lineHeight:1.4}}>
                  {s.isCombo
                    ? <><b>🎯 Bi {s.n} {s.comboMode==='combo'?'combo bi '+s.comboBn:'gãi bi '+s.comboBn} → lỗ {RN_PK[s.pk]}</b> · đầu cơ {tipLabel({x:s.bx,y:-s.by})}<br/><span className="muted">{s.comboMode==='combo'?'kẹt → đẩy bi '+s.comboBn+' vào lỗ (dọn chắn), bi '+s.n+' bắn tiếp':'kẹt → gãi (carom) ăn bi '+s.n} · lực {s.speed<2.3?'vừa':'chắc'}</span></>
                    : s.last
                    ? <b>Bi {s.n} (cuối) → lỗ {RN_PK[s.pk]}. Bắn vào là xong ván.</b>
                    : <><b>Bi {s.n} → lỗ {RN_PK[s.pk]}</b> · đầu cơ {tipLabel({x:s.bx,y:-s.by})}<br/><span className="muted">lực {s.speed<1.3?'nhẹ':s.speed<2.3?'vừa':'chắc'}{s.rails>0?' · '+s.rails+' băng':''} · ra bi cho bi {s.n+1}</span></>}
                </div>
              </>}
        </div>))}
    </div>
  );
  const boardEl=(dia)=>(<div className="rnboardwrap"><CoachTable dia={dia} photo={photo} cls="rnboard"/>{busy&&<div className="dbspin-wrap"><div className="ncspin"/></div>}<button className="rnfull" onClick={()=>setFull(true)} title="Toàn màn hình">⛶</button></div>);
  const clr=steps.filter(s=>!s.potFail).length, stuck=steps.some(s=>s.potFail);
  return (
    <div style={{display:'flex',flexDirection:'column',flex:1}}>
      <div className="h">Hướng dẫn dọn bàn</div>
      <div className="tsub">Tự tạo thế 9/10-bi hoặc tự đặt bi → app tính <b>thứ tự dọn bàn</b>, mỗi viên vào <b>lỗ nào</b>, <b>đầu cơ · lực</b> và <b>đường bi cái</b> (né mọi bi, nối vị trí sang cú sau), giống mục Điều bi.</div>
      <div className="presets" style={{justifyContent:'flex-start'}}>
        <button className="chip" onClick={()=>newRack(9)}>🎲 9-bi</button>
        <button className="chip" onClick={()=>newRack(10)}>🎲 10-bi</button>
        <button className="chip" onClick={startEdit}>✍️ Tự đặt</button>
        <button className="chip" onClick={()=>fileRef.current&&fileRef.current.click()}>📷 Từ ảnh</button>
        <input ref={fileRef} type="file" accept="image/*" style={{display:'none'}} onChange={onFile}/>
      </div>
      {edit
        ? <div className="card" style={{padding:12,marginTop:8}}>
            <div className="tsub" style={{marginTop:0}}>Chạm bàn để đặt <b>bi cái</b> trước, rồi lần lượt <b>bi 1 → N</b>. Chạm vào bi để xoá.{photo?' (đang có ảnh nền)':''}</div>
            <CoachTable dia={editDia} photo={photo} onClick={onPlace}/>
            <div className="presets" style={{justifyContent:'flex-start',marginTop:8}}>
              <button className="btn acc sm" onClick={finishEdit}>✅ Dùng thế này</button>
              <button className="chip" onClick={()=>{setPcue(null);setPballs([]);}}>Xoá hết</button>
              <button className="chip" onClick={()=>{setEdit(false);setPhoto(null);}}>Huỷ</button>
            </div>
            <div className="muted small" style={{marginTop:4}}>Đã đặt: {pcue?'bi cái':'chưa có bi cái'} · {pballs.length} bi {pballs.length<2?'(cần ≥2)':''}</div>
          </div>
        : <>
            <div className="presets" style={{justifyContent:'flex-start',marginTop:2}}>
              <button className={'chip'+(mode==='guide'?' on':'')} onClick={()=>setMode('guide')}>📖 Hướng dẫn</button>
              <button className={'chip'+(mode==='quiz'?' on':'')} onClick={startQuiz}>🎯 Luyện</button>
            </div>
            {planning
              ? <>
                  {boardEl(mainDia)}
                  <div className="tsub">Nhìn thế bi, lập bản đồ dọn cả bàn trong đầu (thứ tự + đầu cơ từng viên). Xong thì bấm.</div>
                  <button className="btn acc wide" style={{marginTop:6}} onClick={reveal}>✅ Đã có bản đồ</button>
                </>
              : <>
                  {mode==='quiz' &&
                    <div className="statstrip" style={{marginTop:6}}>
                      <div className="stat"><b style={{color:'var(--gold)'}}>{(planMs/1000).toFixed(1)}s</b><small>lập bản đồ lần này</small></div>
                      {log.length>0 && <div className="stat"><b>{(avgMs/1000).toFixed(1)}s</b><small>TB {log.length} lần</small></div>}
                      {log.length>0 && <div className="stat"><b>{okRate}%</b><small>khớp</small></div>}
                    </div>}
                  {boardEl(mainDia)}
                  <div className="presets" style={{justifyContent:'flex-start',marginTop:6}}>
                    <button className={'chip'+(shot===-1?' on':'')} onClick={()=>setShot(-1)}>🗺️ Tổng quan</button>
                    <button className="chip" onClick={()=>setShot(Math.max(0,shot-1))}>‹ Cú trước</button>
                    <button className="chip" onClick={()=>setShot(Math.min(steps.length-1,(shot<0?0:shot)+1))}>Cú sau ›</button>
                    <button className="chip" title="Chép toạ độ để báo lỗi" onClick={(e)=>{const t=e.currentTarget,o=t.textContent;try{navigator.clipboard.writeText(dbgPos());t.textContent='✓ Đã chép';}catch(err){t.textContent='(lỗi chép)';}setTimeout(()=>{t.textContent=o;},1500);}}>📋 Chép vị trí</button>
                  </div>
                  {false && nZones>0 && computeAlt && <span/>}{/* bấm-mới-tính tạm ẩn (đang chỉnh độ tin cậy worker); vùng để bi ②③ vẫn hiện trên bàn */}
                  {shot>=0 && steps[shot] && !steps[shot].potFail && dispStep &&
                    <div className="card rncur">
                      {!dispStep.last && <TipFace tip={{x:dispStep.bx,y:-dispStep.by}} size={78}/>}
                      {dispStep.last && dispStep.isCombo && <TipFace tip={{x:dispStep.bx,y:-dispStep.by}} size={78}/>}
                      <div className="rncurinfo">
                        <div className="rncurhead"><span className="rnnum">{dispStep.n}</span><b>{dispStep.isCombo?('🎯 Bi '+dispStep.n+(dispStep.comboMode==='combo'?' combo bi ':' gãi bi ')+dispStep.comboBn+' → lỗ '+RN_PK[dispStep.pk]):('Bi '+dispStep.n+' → lỗ '+RN_PK[dispStep.pk])}</b></div>
                        {dispStep.isCombo
                          ? (dispStep.comboMode==='combo'
                            ? <div style={{marginTop:3}}><b>Combo dọn chắn</b>: bi {dispStep.comboBn} đang cản, đánh bi {dispStep.n} đẩy bi {dispStep.comboBn} vào lỗ {RN_PK[dispStep.pk]} · đầu cơ <b>{tipLabel({x:dispStep.bx,y:-dispStep.by})}</b> · lực {dispStep.speed<2.3?'vừa':'chắc'}<br/><span className="muted">hợp lệ (chạm bi {dispStep.n} trước) · dọn xong bi {dispStep.n} thông → bắn tiếp</span></div>
                            : <div style={{marginTop:3}}><b>Gãi bi (carom)</b>: bi {dispStep.n} gãi vào bi {dispStep.comboBn} rồi lăn vào lỗ {RN_PK[dispStep.pk]} · đầu cơ <b>{tipLabel({x:dispStep.bx,y:-dispStep.by})}</b> · lực {dispStep.speed<2.3?'vừa':'chắc'}<br/><span className="muted">bi {dispStep.n} kẹt (không lỗ trực tiếp) → gãi để ăn{dispStep.last?'':' + ra bi cho bi kế'}</span></div>)
                          : dispStep.last
                          ? <div className="muted" style={{marginTop:3}}>Bi cuối, bắn vào là xong ván.</div>
                          : <div style={{marginTop:3}}>đầu cơ <b>{tipLabel({x:dispStep.bx,y:-dispStep.by})}</b> · lực {dispStep.speed<1.3?'nhẹ':dispStep.speed<2.3?'vừa':'chắc'}{dispStep.rails>0?' · '+dispStep.rails+' băng':''}<br/><span className="muted">ra bi cho bi {dispStep.n+1}{dispStep.leaveAlts&&dispStep.leaveAlts.length?(' · '+(dispStep.leaveAlts.length+1)+' cách điều, vùng xanh ②'+(dispStep.leaveAlts.length>1?'③':'')+' là chỗ để bi khác'):''}</span></div>}
                      </div>
                    </div>}
                  <div className="muted small" style={{marginTop:6}}>{busy?'⏳ Đang tính lộ trình (né mọi bi)…':(stuck?('⚠ Lộ trình dừng ở cú '+(clr+1)+': kẹt, cần đánh thủ'):('✓ Lộ trình sạch '+clr+' bi'))}</div>
                  <div className="tsub" style={{marginTop:4}}>{mode==='quiz'?'Đối chiếu với bản đồ của bạn. Chạm từng cú để xem trên bàn:':'Chạm từng cú để xem đường bi trên bàn:'}</div>
                  <StepList/>
                  {mode==='quiz' &&
                    <div className="presets" style={{justifyContent:'flex-start',marginTop:8}}>
                      <button className="btn acc sm" onClick={()=>score(true)}>👍 Khớp</button>
                      <button className="chip" onClick={()=>score(false)}>👎 Chưa khớp</button>
                      <button className="chip" onClick={()=>newRack(layout.game)}>Thế khác →</button>
                    </div>}
                </>}
          </>}
      {full && <div className="rnfullov" onClick={()=>setFull(false)}>
        {shot>=0 && steps[shot] && !steps[shot].potFail && !steps[shot].last && !steps[shot].isCombo &&
          <div className="rntipfs" onClick={e=>e.stopPropagation()}>
            <TipFace tip={{x:steps[shot].bx,y:-steps[shot].by}} size={186}/>
            <div className="rntiplbl">Bi {steps[shot].n} → lỗ {RN_PK[steps[shot].pk]}<br/>đầu cơ {tipLabel({x:steps[shot].bx,y:-steps[shot].by})}<br/><small>lực {steps[shot].speed<1.3?'nhẹ':steps[shot].speed<2.3?'vừa':'chắc'}{steps[shot].rails>0?' · '+steps[shot].rails+' băng':''}</small></div>
          </div>}
        {shot>=0 && steps[shot] && steps[shot].isCombo &&
          <div className="rntipfs" onClick={e=>e.stopPropagation()}>
            <TipFace tip={{x:steps[shot].bx,y:-steps[shot].by}} size={186}/>
            <div className="rntiplbl">🎯 {steps[shot].comboMode==='combo'?'Combo dọn chắn':'Gãi bi'}<br/>Bi {steps[shot].n} {steps[shot].comboMode==='combo'?'combo bi '+steps[shot].comboBn:'gãi bi '+steps[shot].comboBn} → lỗ {RN_PK[steps[shot].pk]}<br/>đầu cơ {tipLabel({x:steps[shot].bx,y:-steps[shot].by})}<br/><small>lực {steps[shot].speed<2.3?'vừa':'chắc'} · {steps[shot].comboMode==='combo'?'dọn chắn, bắn tiếp':'ăn bi kẹt'}</small></div>
          </div>}
        <div className="rnfullinner" onClick={e=>e.stopPropagation()}>
          <CoachTable dia={mainDia} photo={photo} cls="rnfulltable"/>
          <div className="presets" style={{justifyContent:'center',marginTop:8}}>
            <button className={'chip'+(shot===-1?' on':'')} onClick={()=>setShot(-1)}>🗺️ Tổng quan</button>
            <button className="chip" onClick={()=>setShot(Math.max(0,shot-1))}>‹ Trước</button>
            <button className="chip" onClick={()=>setShot(Math.min(steps.length-1,(shot<0?0:shot)+1))}>Sau ›</button>
            <button className="btn acc sm" onClick={()=>setFull(false)}>✕ Đóng</button>
          </div>
          {shot>=0 && steps[shot] && !steps[shot].potFail && <div className="tsub" style={{textAlign:'center',marginTop:6}}>Cú {steps[shot].n}: {steps[shot].last?('bi cuối → lỗ '+RN_PK[steps[shot].pk]):('lỗ '+RN_PK[steps[shot].pk]+' · đầu cơ '+tipLabel({x:steps[shot].bx,y:-steps[shot].by})+' · lực '+(steps[shot].speed<1.3?'nhẹ':steps[shot].speed<2.3?'vừa':'chắc'))}</div>}
        </div>
      </div>}
    </div>
  );
}
function Training(){
  const matches=store.get('nc.matches',[]);
  const [recs,setRecs]=useState(()=>store.get('nc.training',[]));     // {id,date,drill,score,max,note}
  const [ghost,setGhost]=useState(()=>store.get('nc.ghost',[]));      // {id,date,game,won}
  const [scoring,setScoring]=useState(null);
  const [cat,setCat]=useState('all');
  const [tseg,setTseg]=useState(orderedOpts('train')[0][0]);
  const [plans,setPlans]=useState(()=>store.get('nc.plans',[]));   // buổi tập tự thiết kế
  const [builder,setBuilder]=useState(null);                       // null | {} | bản ghi
  const [customDrills,setCustomDrills]=useState(()=>store.get('nc.customDrills',[]));
  const [hiddenD,setHiddenD]=useState(()=>store.get('nc.hiddenDrills',[]));
  const [hiddenP,setHiddenP]=useState(()=>store.get('nc.hiddenProblems',[]));
  const [weakHide,setWeakHide]=useState(()=>store.get('nc.weakHidden',[]));
  const [planHide,setPlanHide]=useState(()=>{ const ph=store.get('nc.planHidden',null); return (ph&&ph.date===todayStr())?ph.keys:[]; });
  const [planAdd,setPlanAdd]=useState(()=>{ const pa=store.get('nc.planAdd',null); return (pa&&pa.date===todayStr())?pa.keys:[]; });
  const [addPlanOpen,setAddPlanOpen]=useState(false);
  const togglePlanAdd=(k)=>{ const l=planAdd.includes(k)?planAdd.filter(x=>x!==k):[...planAdd,k]; setPlanAdd(l); store.set('nc.planAdd',{date:todayStr(),keys:l}); };
  const [customProblems,setCustomProblems]=useState(()=>store.get('nc.customProblems',[]));
  const [drillBuilder,setDrillBuilder]=useState(null);  // null | {} (mới) | bài (sửa)
  const [pbuilder,setPbuilder]=useState(null);
  const [lessonV,setLessonV]=useState(0);   // ép render khi sửa bài học (nc.matches)
  const addCustomProblem=(p)=>{ const exists=p.key&&customProblems.some(x=>x.key===p.key); const l=exists?customProblems.map(x=>x.key===p.key?p:x):[{...p,key:p.key||uid('cp')},...customProblems]; setCustomProblems(l); store.set('nc.customProblems',l); setPbuilder(null); };
  const clearGhost=()=>{ if(window.confirm('Xoá toàn bộ lịch sử đấu Ghost?')){ setGhost([]); store.set('nc.ghost',[]); } };
  const clearLesson=(id)=>{ const ms=store.get('nc.matches',[]).map(m=>m.id===id?{...m,note:''}:m); store.set('nc.matches',ms); setLessonV(v=>v+1); };
  const savePlans=(l)=>{ setPlans(l); store.set('nc.plans',l); };
  const upsertPlan=(p)=>{ savePlans(p.id? plans.map(x=>x.id===p.id?p:x) : [{...p,id:uid('pl')},...plans]); setBuilder(null); };
  const delPlan=(id)=>{ savePlans(plans.filter(x=>x.id!==id)); setBuilder(null); };
  const addCustomDrill=(d)=>{ const exists=customDrills.some(x=>x.key===d.key); const l=exists?customDrills.map(x=>x.key===d.key?d:x):[d,...customDrills]; setCustomDrills(l); store.set('nc.customDrills',l); setDrillBuilder(null); };
  const hideDrill=(k)=>{ if(customDrills.some(x=>x.key===k)){ const l=customDrills.filter(x=>x.key!==k); setCustomDrills(l); store.set('nc.customDrills',l); } else { const l=[...new Set([...hiddenD,k])]; setHiddenD(l); store.set('nc.hiddenDrills',l); } };
  const restoreDrills=()=>{ setHiddenD([]); store.set('nc.hiddenDrills',[]); };
  const hideProblem=(k)=>{ if(customProblems.some(x=>x.key===k)){ const l=customProblems.filter(x=>x.key!==k); setCustomProblems(l); store.set('nc.customProblems',l); } else { const l=[...new Set([...hiddenP,k])]; setHiddenP(l); store.set('nc.hiddenProblems',l); } };
  const restoreProblems=()=>{ setHiddenP([]); store.set('nc.hiddenProblems',[]); };
  const allProblems=[...customProblems,...PROBLEMS].filter(p=>!hiddenP.includes(p.key));
  const hideWeak=(m)=>{ const l=[...new Set([...weakHide,m])]; setWeakHide(l); store.set('nc.weakHidden',l); };
  const hidePlanItem=(k)=>{ const l=[...new Set([...planHide,k])]; setPlanHide(l); store.set('nc.planHidden',{date:todayStr(),keys:l}); };
  const allDrills=[...customDrills,...DRILLS].filter(d=>!hiddenD.includes(d.key));
  const drillOf=(k)=>allDrills.find(d=>d.key===k)||drillByKey(k);

  const addScore=(r)=>{ const l=[{...r,id:uid('t'),date:todayStr()},...recs]; setRecs(l); store.set('nc.training',l); setScoring(null); };
  const addGhost=(won)=>{ const l=[{id:uid('g'),date:todayStr(),won},...ghost]; setGhost(l); store.set('nc.ghost',l); };
  const recsFor=(k)=>recs.filter(r=>r.drill===k&&typeof r.score==='number');
  const doneToday=(k)=>recs.some(r=>r.drill===k&&r.date===todayStr());

  const scored=recs.filter(r=>typeof r.score==='number');
  const mc={}; matches.forEach(m=>entryMistakes(m,'mistakes').forEach(x=>mc[x]=(mc[x]||0)+1));
  store.get('nc.mistakes',[]).forEach(e=>entryMistakes(e,'tags').forEach(x=>mc[x]=(mc[x]||0)+1));
  const weak=Object.entries(mc).sort((a,b)=>b[1]-a[1]);
  const lessons=matches.filter(m=>m.note&&m.note.trim());

  // Điểm phong độ = trung bình % của 12 lượt chấm gần nhất
  const recent=scored.slice(0,12);
  const skill=recent.length? Math.round(recent.reduce((s,r)=>s+r.score/r.max,0)/recent.length*100):null;

  // Chuỗi ngày luyện liên tiếp (tính cả ghi điểm lẫn đấu ghost)
  const days=new Set([...recs.map(r=>r.date),...ghost.map(g=>g.date)]);
  const dk=(dt)=>dt.toISOString().slice(0,10);
  let streak=0, probe=new Date(dk(new Date()));
  if(!days.has(dk(probe))) probe.setDate(probe.getDate()-1);
  while(days.has(dk(probe))){ streak++; probe.setDate(probe.getDate()-1); }

  // ---- Kế hoạch TUẦN tự sinh theo điểm yếu (xoay vòng 7 ngày) ----
  const curWeek=isoMonday(new Date());
  const curWeekId=dk(curWeek);
  const [weekplan,setWeekplan]=useState(()=>{ const wp=store.get('nc.weekplan',null);
    if(wp&&wp.week===curWeekId&&Array.isArray(wp.days)&&wp.days.length===7) return wp;
    const np={week:curWeekId,...buildWeekPlan(weak)}; store.set('nc.weekplan',np); return np; });
  const [expDay,setExpDay]=useState(null);
  useEffect(()=>{ if(!weekplan||weekplan.week!==curWeekId){ const np={week:curWeekId,...buildWeekPlan(weak)}; setWeekplan(np); store.set('nc.weekplan',np); } },[curWeekId]);
  const regenWeek=()=>{ const np={week:curWeekId,...buildWeekPlan(weak)}; setWeekplan(np); store.set('nc.weekplan',np); setExpDay(null); };
  const todayIdx=(new Date().getDay()+6)%7;
  const dayDateStr=(i)=>{ const m=new Date(curWeek); m.setDate(m.getDate()+i); return dk(m); };
  const dayDone=(i)=>{ const day=weekplan.days[i]||{}; const dt=dayDateStr(i); const keys=day.keys||[];
    return recs.some(r=>r.date===dt&&keys.includes(r.drill)) || (day.ghost&&ghost.some(g=>g.date===dt)); };
  const weekDoneCount=weekplan.days.filter((_,i)=>dayDone(i)).length;
  const todayDay=weekplan.days[todayIdx]||weekplan.days[0];
  // Buổi hôm nay = đúng ngày tương ứng trong kế hoạch tuần
  const plan=(todayDay.keys||[]).map(k=>({d:drillOf(k),role:todayDay.sub})).filter(x=>x.d);

  const lib=cat==='all'? allDrills : allDrills.filter(d=>d.cat===cat);
  const g20=ghost.slice(0,20), gw=g20.filter(x=>x.won).length;
  const grate=g20.length? Math.round(gw/g20.length*100):null;

  // Biểu đồ tiến bộ: điểm từng lượt chấm + tỉ lệ thắng tích lũy theo trận
  const perfVals=[...scored].reverse().map(r=>Math.round(r.score/r.max*100));
  const mSorted=[...matches].sort((a,b)=>(a.date||'').localeCompare(b.date||'')||(a.id>b.id?1:-1));
  let cw=0,cl=0; const winVals=[];
  mSorted.forEach(m=>{ if(m.result==='W')cw++; else if(m.result==='L')cl++; if(cw+cl>0) winVals.push(Math.round(cw/(cw+cl)*100)); });

  return (
    <div style={{display:'flex',flexDirection:'column',flex:1}}>
      <Seg val={tseg} set={setTseg} opts={orderedOpts('train')}/>
      {tseg==='summary' && <SummaryView/>}
      {tseg==='runout' && <RunoutCoach/>}
      {tseg==='clock' && <ShotClock/>}
      {tseg==='metro' && <Metronome/>}
      {tseg==='drills' && <>
      <div className="h">Bài tập</div>
      <div className="tsub">Luyện có mục tiêu, chấm điểm và theo dõi tiến bộ.</div>

      {scored.length>0 &&
        <div className="statstrip">
          <div className="stat"><b style={{color:'var(--gold)'}}>{skill}</b><small>điểm phong độ /100</small></div>
          <div className="stat"><b>{streak}</b><small>ngày liên tiếp</small></div>
          <div className="stat"><b>{scored.length}</b><small>lượt đã chấm</small></div>
        </div>}

      {(perfVals.length>=2 || winVals.length>=2) && <>
        <div className="h2">📈 Tiến bộ</div>
        {perfVals.length>=2 &&
          <div className="card" style={{padding:'12px 14px',marginTop:8}}>
            <div className="chartcap"><span><b>Điểm phong độ</b> theo lượt chấm</span><span>hiện <b>{perfVals[perfVals.length-1]}</b>/100</span></div>
            <LineChart vals={perfVals}/>
          </div>}
        {winVals.length>=2 &&
          <div className="card" style={{padding:'12px 14px',marginTop:8}}>
            <div className="chartcap"><span><b>Tỉ lệ thắng</b> tích lũy</span><span>hiện <b>{winVals[winVals.length-1]}%</b></span></div>
            <LineChart vals={winVals} color="var(--gold)"/>
          </div>}
      </>}

      <div className="h2">📌 Ghi nhớ cách chơi đúng</div>
      <MyTips/>

      <div className="h2" style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}>
        <span>🗓️ Kế hoạch tuần</span>
        <button className="chip" onClick={regenWeek} title="Tạo lại theo điểm yếu mới nhất">🔁 Tạo lại</button>
      </div>
      <div className="tsub" style={{marginTop:2}}>Tự sinh theo điểm yếu (từ Nhật ký) · xoay vòng 7 ngày. Chạm một ngày để xem bài.</div>
      <div className="card" style={{padding:'12px 14px',marginTop:8}}>
        <div className="chartcap"><span><b>Tiến độ tuần</b></span><span>hoàn thành <b>{weekDoneCount}</b>/7 ngày</span></div>
        <div className="mbar" style={{marginTop:4}}><div style={{width:Math.round(weekDoneCount/7*100)+'%'}}/></div>
        <div style={{display:'flex',gap:4,marginTop:10}}>
          {weekplan.days.map((d,i)=>{ const done=dayDone(i); const isToday=i===todayIdx; const sel=expDay===i;
            return (
            <button key={i} onClick={()=>setExpDay(sel?null:i)} title={d.theme}
              style={{flex:1,minWidth:0,display:'flex',flexDirection:'column',alignItems:'center',gap:3,padding:'7px 2px',borderRadius:10,cursor:'pointer',
                border:'1.5px solid '+(isToday?'var(--gold)':sel?'var(--accent)':'var(--line)'),
                background:isToday?'var(--card2)':'transparent',color:'var(--text)'}}>
              <small style={{fontSize:'0.625rem',fontWeight:800,color:isToday?'var(--gold)':'var(--muted)'}}>{WEEK_DOW[i]}</small>
              <span style={{fontSize:'1rem',lineHeight:1}}>{done?'✅':d.icon}</span>
            </button>); })}
        </div>
      </div>
      {expDay!=null && expDay!==todayIdx && (()=>{ const d=weekplan.days[expDay]; if(!d) return null; return (
        <div className="card plan" style={{marginTop:8}}>
          <div style={{display:'flex',justifyContent:'space-between',alignItems:'baseline',gap:8,marginBottom:6}}>
            <b>{d.icon} {WEEK_DOW[expDay]} · {d.theme}</b>
            <small className="muted">{dayDone(expDay)?'đã tập ✅':d.sub}</small>
          </div>
          {(d.keys||[]).map(k=>{ const dr=drillOf(k); if(!dr) return null; return (
            <div key={k} className="planrow">
              <div className="pi">{dayDone(expDay)?'✅':'•'}</div>
              <div className="pt"><b>{dr.name}</b><small>mục tiêu {dr.target}</small></div>
              <button className="btn acc sm" onClick={()=>setScoring(dr)}>Ghi điểm</button>
            </div>); })}
          {d.ghost &&
            <div className="planrow">
              <div className="pi">👻</div>
              <div className="pt"><b>Đấu với Ghost</b><small>ván đo trình cuối tuần</small></div>
              <div style={{display:'flex',gap:6}}>
                <button className="btn acc sm" onClick={()=>addGhost(true)}>Thắng</button>
                <button className="btn ghost sm" onClick={()=>addGhost(false)}>Thua</button>
              </div>
            </div>}
        </div>); })()}

      <div className="h2">{todayDay.icon} Hôm nay · {todayDay.theme}</div>
      <div className="card plan">
        {plan.filter(({d})=>!planHide.includes(d.key)).map(({d,role},i)=>(
          <div key={d.key} className="planrow">
            <div className="pi">{doneToday(d.key)?'✅':i+1}</div>
            <div className="pt"><b>{d.name}</b><small>{role} · mục tiêu {d.target}</small></div>
            <button className="btn acc sm" onClick={()=>setScoring(d)}>{doneToday(d.key)?'Ghi lại':'Ghi điểm'}</button>
            <button className="xbtn" onClick={()=>hidePlanItem(d.key)} style={{marginLeft:2}}>✕</button>
          </div>
        ))}
        {planAdd.filter(k=>!plan.some(p=>p.d.key===k)).map(k=>{ const d=drillOf(k); if(!d) return null; return (
          <div key={k} className="planrow">
            <div className="pi">{doneToday(k)?'✅':'＋'}</div>
            <div className="pt"><b>{d.name}</b><small>bạn thêm · mục tiêu {d.target}</small></div>
            <button className="btn acc sm" onClick={()=>setScoring(d)}>{doneToday(k)?'Ghi lại':'Ghi điểm'}</button>
            <button className="xbtn" onClick={()=>togglePlanAdd(k)} style={{marginLeft:2}}>✕</button>
          </div>); })}
        <div className="planrow">
          <div className="pi">👻</div>
          <div className="pt"><b>Đấu với Ghost</b><small>Kết thúc bằng 1 ván đo trình với chính mình</small></div>
          <div style={{display:'flex',gap:6}}>
            <button className="btn acc sm" onClick={()=>addGhost(true)}>Thắng</button>
            <button className="btn ghost sm" onClick={()=>addGhost(false)}>Thua</button>
          </div>
        </div>
      </div>
      <button className="btn ghost wide" style={{marginTop:8}} onClick={()=>setAddPlanOpen(true)}>＋ Thêm bài vào hôm nay</button>

      <div className="h2">📋 Buổi tập của tôi</div>
      <div className="tsub" style={{marginTop:2}}>Tự lên lịch và thiết kế buổi tập riêng (cho hôm nay hoặc cho từng điểm yếu).</div>
      <button className="btn acc wide" style={{marginTop:8}} onClick={()=>setBuilder({})}>＋ Thiết kế buổi tập</button>
      {plans.length>0 &&
        <div className="list">
          {[...plans].sort((a,b)=>(b.date||'').localeCompare(a.date||'')).map(pl=>(
            <div key={pl.id} className="card" style={{padding:'12px 14px'}}>
              <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:8}}>
                <div style={{minWidth:0}}><b>{pl.name}</b> <span className="muted small">{pl.date===todayStr()?'· hôm nay':(pl.date?'· '+fmtDate(pl.date):'')}</span></div>
                <div style={{display:'flex',gap:8,flex:'none'}}>
                  <button className="chip" onClick={()=>setBuilder(pl)}>✎</button>
                  <button className="xbtn" onClick={()=>delPlan(pl.id)}>✕</button>
                </div>
              </div>
              <div style={{marginTop:8,display:'flex',flexDirection:'column',gap:6}}>
                {(pl.drills||[]).map(k=>{ const d=drillOf(k); if(!d) return null; const rs=recsFor(k);
                  return (
                  <div key={k} className="planrow">
                    <div className="pi">{doneToday(k)?'✅':'•'}</div>
                    <div className="pt"><b>{d.name}</b><small>mục tiêu {d.target}{rs[0]?' · gần nhất '+rs[0].score+'/'+d.max:''}</small></div>
                    <button className="btn acc sm" onClick={()=>setScoring(d)}>{doneToday(k)?'Ghi lại':'Ghi điểm'}</button>
                  </div>); })}
              </div>
            </div>))}
        </div>}

      {weak.filter(([m])=>!weakHide.includes(m)).length>0 && <>
        <div className="h2">🎯 Điểm yếu cần sửa (từ Nhật ký)</div>
        <div className="list">
          {weak.filter(([m])=>!weakHide.includes(m)).map(([mis,c])=>{
            const d=DRILLS.find(x=>x.fixes.includes(mis));
            const rs=d? recsFor(d.key):[];
            const vals=rs.slice(0,8).reverse().map(r=>Math.round(r.score/r.max*100));
            return (
            <div key={mis} className="card drill">
              <div className="drow"><b className="warn">{mis}</b><span style={{display:'flex',alignItems:'center',gap:8}}><span className="muted small">mắc {c} lần</span><button className="xbtn" onClick={()=>hideWeak(mis)}>✕</button></span></div>
              {d && <>
                <div className="dt">{d.name}</div>
                <div className="drow2">
                  {rs[0] && <span className="okbadge">gần nhất {rs[0].score}/{d.max}</span>}
                  {vals.length>=2 && <Spark vals={vals}/>}
                  <button className="btn acc sm" style={{marginLeft:'auto'}} onClick={()=>setScoring(d)}>Tập và ghi điểm</button>
                </div>
              </>}
            </div>);
          })}
        </div>
      </>}

      <div className="h2">📚 Thư viện bài tập</div>
      <div className="catbar">
        <button className={'chip'+(cat==='all'?' on':'')} onClick={()=>setCat('all')}>Tất cả</button>
        {Object.entries(DRILL_CATS).map(([k,v])=>
          <button key={k} className={'chip'+(cat===k?' on':'')} onClick={()=>setCat(k)}>{v.t}</button>)}
      </div>
      <div style={{display:'flex',gap:8,marginTop:8,flexWrap:'wrap'}}>
        <button className="btn acc sm" onClick={()=>setDrillBuilder({})}>＋ Tạo bài tập (tự vẽ bàn)</button>
      </div>
      <div className="list">
        {lib.map(d=><DrillCard key={d.key} d={d} recs={recsFor(d.key)} onScore={setScoring} onDelete={()=>hideDrill(d.key)} onEdit={d.custom?()=>setDrillBuilder(d):undefined}/>)}
      </div>

      <div className="h2">🧩 Thế khó thường gặp</div>
      <div className="tsub" style={{marginTop:2}}>Tình huống thực tế + cách xử lý. Chạm để mở.</div>
      <div style={{display:'flex',gap:8,marginTop:6,flexWrap:'wrap'}}>
        <button className="btn acc sm" onClick={()=>setPbuilder({})}>＋ Thêm thế khó (tự vẽ bàn)</button>
      </div>
      <div className="list">
        {allProblems.map(p=><ProblemCard key={p.key} p={p} onDelete={()=>hideProblem(p.key)} onEdit={p.custom?()=>setPbuilder(p):undefined}/>)}
      </div>

      <div className="h2">👻 Đấu với Ghost</div>
      <GhostSection ghost={ghost} setGhost={setGhost}/>

      <div style={{height:8}}/>
      </>}
      {scoring && <ScoreModal d={scoring} onSave={addScore} close={()=>setScoring(null)}/>}
      {builder && <SessionBuilder init={builder.id?builder:null} drills={allDrills}
        weakKeys={[...new Set(weak.flatMap(([m])=>DRILLS.filter(d=>d.fixes.includes(m)).map(d=>d.key)))]}
        onSave={upsertPlan} onDel={builder.id?()=>delPlan(builder.id):null} close={()=>setBuilder(null)}/>}
      {drillBuilder && <DrillBuilder init={drillBuilder.key?drillBuilder:null} onSave={addCustomDrill} close={()=>setDrillBuilder(null)}/>}
      {pbuilder && <ProblemBuilder init={pbuilder.key?pbuilder:null} onSave={addCustomProblem} close={()=>setPbuilder(null)}/>}
      {addPlanOpen && <div className="scrim" onClick={()=>setAddPlanOpen(false)}>
        <div className="sheet" onClick={e=>e.stopPropagation()}>
          <h3>Thêm bài vào hôm nay</h3>
          <div className="muted small" style={{margin:'-8px 0 8px'}}>Chạm bài để thêm/bỏ khỏi buổi tập hôm nay.</div>
          {Object.entries(DRILL_CATS).map(([ck,cv])=>{ const ds=allDrills.filter(d=>d.cat===ck); if(!ds.length) return null; return (
            <div key={ck} style={{marginBottom:6}}>
              <div className="small" style={{margin:'4px 0',color:cv.c,fontWeight:800}}>{cv.t}</div>
              <div className="presets" style={{justifyContent:'flex-start'}}>
                {ds.map(d=><button key={d.key} type="button" className={'chip'+(planAdd.includes(d.key)?' on':'')} onClick={()=>togglePlanAdd(d.key)}>{d.name}</button>)}
              </div>
            </div>); })}
          <button className="btn wide" style={{marginTop:8}} onClick={()=>setAddPlanOpen(false)}>Xong</button>
        </div>
      </div>}
    </div>
  );
}

/* ================= Tại bàn: shot clock + góc phản xạ ================= */
function AtTable(){
  const [seg,setSeg]=useState(()=>takePendingSeg('table', orderedOpts('table')[0][0]));
  const endLive=(keys,counts)=>{ _pendingLive={keys,counts}; NAV.go('log'); };
  return (
    <div style={{display:'flex',flexDirection:'column',flex:1}}>
      <Seg val={seg} set={setSeg} opts={orderedOpts('table')}/>
      {seg==='breathe' && <Breathe/>}
      {seg==='anchor' && <FocusAnchor/>}
      {seg==='cue' && <Cue/>}
      {seg==='live' && <LiveTally onEnd={endLive}/>}
      {seg==='positions' && <DieuBiSeg/>}
      {seg==='routine' && <Routine/>}
    </div>
  );
}
const PHASE_META=[
  {name:'Suy nghĩ', sub:'đọc bàn · chọn đầu cơ và lực', c:'var(--accent)'},
  {name:'Nhìn điểm chạm và vào tư thế', sub:'ngắm đường cơ · tì tay vững', c:'var(--gold)'},
  {name:'Nhấp và bắn', sub:'nhấp cơ thử · bắn dứt khoát', c:'var(--danger)'},
];
// Mặc định 30s; đọc số giây từng công đoạn từ nc.shotPhases (di sản: suy ra từ nc.shotTotal).
function loadShotDurs(){
  const d=store.get('nc.shotPhases',null);
  if(Array.isArray(d)&&d.length===3) return d.map(x=>Math.max(2,Math.round(x)));
  const t=store.get('nc.shotTotal',30);
  return [Math.max(8,t-10),5,5];
}
function shotPhases(durs){
  return PHASE_META.map((m,i)=>({...m, dur:Math.max(1,Math.round(durs[i]||0))}));
}
function ShotClock(){
  const [durs,setDurs]=useState(loadShotDurs);
  const [run,setRun]=useState(false);
  const ph=shotPhases(durs);
  const total=durs.reduce((s,x)=>s+x,0);
  const saveDurs=(d)=>{ setDurs(d); store.set('nc.shotPhases',d); store.set('nc.shotTotal',d.reduce((s,x)=>s+x,0)); };
  const step=(i,delta)=>{ const d=durs.slice(); d[i]=Math.max(2,Math.min(120,d[i]+delta)); saveDurs(d); };
  const preset=(t)=>saveDurs([Math.max(8,t-10),5,5]);
  return (
    <div style={{display:'flex',flexDirection:'column',gap:14,padding:'2px 0'}}>
      <div className="tsub" style={{textAlign:'center'}}>Luyện nhịp thi đấu: đếm ngược toàn màn hình, chia quy trình theo giây, rung + bíp khi chuyển bước.</div>
      <div className="presets" style={{justifyContent:'center'}}>
        {[30,45,60].map(t=><button key={t} className={'chip'+(total===t?' on':'')} onClick={()=>preset(t)}>{t}s</button>)}
      </div>
      <div className="card" style={{padding:'10px 14px 12px'}}>
        <div className="drow" style={{margin:'4px 0 8px'}}><b className="h" style={{margin:0}}>Phân bổ {total}s</b><span className="muted small">chỉnh từng bước bằng −/＋</span></div>
        {ph.map((p,i)=>(
          <div key={i} className="planrow" style={{alignItems:'center'}}>
            <div className="pi" style={{background:p.c,color:'#04231a',borderColor:p.c,width:'auto',minWidth:40,padding:'0 7px',fontSize:'0.8125rem'}}>{p.dur}s</div>
            <div className="pt" style={{flex:1}}><b>{p.name}</b><small>{p.sub}</small></div>
            <div style={{display:'flex',gap:6,flex:'none'}}>
              <button className="chip" style={{minWidth:34,fontSize:'1rem',padding:'6px 0'}} onClick={()=>step(i,-1)} aria-label={'Giảm '+p.name}>−</button>
              <button className="chip" style={{minWidth:34,fontSize:'1rem',padding:'6px 0'}} onClick={()=>step(i,1)} aria-label={'Tăng '+p.name}>＋</button>
            </div>
          </div>
        ))}
      </div>
      <button className="btn acc wide" onClick={()=>setRun(true)}>▶ Vào chế độ thi đấu (toàn màn hình)</button>
      {run && <ShotClockRun durs={durs} close={()=>setRun(false)}/>}
    </div>
  );
}
function ShotClockRun({durs,close}){
  const ph=shotPhases(durs);
  const total=ph.reduce((s,p)=>s+p.dur,0);
  const bounds=[]; let acc=0; ph.forEach(p=>{ bounds.push(acc+p.dur); acc+=p.dur; });
  const [elapsed,setElapsed]=useState(0);
  const [paused,setPaused]=useState(false);
  const ref=useRef(null), lastPhase=useRef(-1), fired=useRef(false);

  useEffect(()=>{ try{ const el=document.documentElement; if(el.requestFullscreen) el.requestFullscreen().catch(()=>{}); }catch(e){}
    beep(600,0.08,0.4);
    return ()=>{ try{ if(document.fullscreenElement&&document.exitFullscreen) document.exitFullscreen().catch(()=>{}); }catch(e){} };
  },[]);
  useEffect(()=>{
    if(paused){ clearInterval(ref.current); return; }
    ref.current=setInterval(()=>setElapsed(e=>Math.round((e+0.1)*10)/10),100);
    return ()=>clearInterval(ref.current);
  },[paused]);

  const done=elapsed>=total;
  const remaining=Math.max(0,total-elapsed);
  let curIdx=bounds.findIndex(b=>elapsed<b-1e-9); if(curIdx<0) curIdx=ph.length-1;
  useEffect(()=>{
    if(done){ if(!fired.current){ fired.current=true; buzz([300,80,300,80,500]); beep(440,0.2,0.5); setPaused(true);} return; }
    if(curIdx!==lastPhase.current){
      if(lastPhase.current>=0){ buzz(150); beep(curIdx===ph.length-1?780:560,0.11,0.45); }
      lastPhase.current=curIdx;
    }
  });
  const cur=ph[Math.min(curIdx,ph.length-1)];
  const danger=remaining<=5 && !done;
  const reset=()=>{ setElapsed(0); setPaused(false); fired.current=false; lastPhase.current=-1; beep(600,0.08,0.4); };

  return (
    <div className="scOverlay" style={{background:done?'#7a1414':'var(--bg)'}} onClick={()=>!done&&setPaused(p=>!p)}>
      <button className="scClose" onClick={(e)=>{e.stopPropagation();close();}} aria-label="Thoát">✕</button>
      {!done ? <>
        <div className="scStep">Bước {curIdx+1}/{ph.length}</div>
        <div className="scPhase" style={{color:cur.c}}>{cur.name}</div>
        <div className="scSub">{cur.sub}</div>
        <div className={'scNum'+(danger?' pulse':'')} style={{color:danger?'var(--danger)':'var(--text)'}}>{Math.ceil(remaining)}</div>
        <div className="scBar"><div style={{height:'100%',borderRadius:99,width:(remaining/total*100)+'%',background:cur.c,transition:'width .1s linear'}}/></div>
        <div className="scHint">{paused?'⏸ Tạm dừng, chạm để tiếp tục':'chạm bất kỳ đâu để tạm dừng'}</div>
      </> : <>
        <div className="scPhase" style={{color:'#fff'}}>Hết giờ, bắn!</div>
        <div className="scNum" style={{color:'#fff'}}>0</div>
        <button className="btn wide" style={{maxWidth:240,marginTop:10}} onClick={(e)=>{e.stopPropagation();reset();}}>↻ Lặp lại</button>
      </>}
    </div>
  );
}
function reflect(A,B,RX,POCK){
  const x0=RX[0],x1=RX[1],y0=RX[2],y1=RX[3];
  let p={x:A.x,y:A.y}; let dx=B.x-A.x, dy=B.y-A.y; const L=Math.hypot(dx,dy)||1; dx/=L; dy/=L;
  const pts=[{x:p.x,y:p.y}]; let bounces=0, made=false, budget=520;
  for(let it=0; it<14 && budget>0.1; it++){
    let tx=Infinity, ty=Infinity;
    if(dx>1e-6) tx=(x1-p.x)/dx; else if(dx<-1e-6) tx=(x0-p.x)/dx;
    if(dy>1e-6) ty=(y1-p.y)/dy; else if(dy<-1e-6) ty=(y0-p.y)/dy;
    let t=Math.min(tx,ty); if(!isFinite(t)||t<=1e-6) break; t=Math.min(t,budget);
    const np={x:p.x+dx*t,y:p.y+dy*t};
    let hit=null, hitU=Infinity;
    POCK.forEach(q=>{
      const sx=np.x-p.x, sy=np.y-p.y, s2=sx*sx+sy*sy||1;
      let u=((q[0]-p.x)*sx+(q[1]-p.y)*sy)/s2; u=Math.max(0,Math.min(1,u));
      const cxp=p.x+sx*u, cyp=p.y+sy*u; const dist=Math.hypot(q[0]-cxp,q[1]-cyp);
      if(dist<4 && u<hitU){ hit={x:cxp,y:cyp}; hitU=u; }
    });
    if(hit){ pts.push(hit); made=true; break; }
    pts.push(np); budget-=t; p=np;
    if(t===tx) { dx=-dx; bounces++; }
    if(t===ty) { dy=-dy; bounces++; }
  }
  return {pts,made,bounces};
}
function AngleCalc(){
  const [A,setA]=useState({x:24,y:38});
  const [B,setB]=useState({x:62,y:18});
  const drag=useRef(null), svgRef=useRef(null);
  const toSvg=(e)=>{
    const r=svgRef.current.getBoundingClientRect();
    const cx=e.touches?e.touches[0].clientX:e.clientX, cy=e.touches?e.touches[0].clientY:e.clientY;
    return {x:Math.max(FELT[0],Math.min(FELT[1],(cx-r.left)/r.width*100)),
            y:Math.max(FELT[2],Math.min(FELT[3],(cy-r.top)/r.height*60))};
  };
  const down=(e)=>{ const p=toSvg(e);
    drag.current = Math.hypot(p.x-A.x,p.y-A.y)<Math.hypot(p.x-B.x,p.y-B.y)?'A':'B';
    if(drag.current==='A') setA(p); else setB(p); };
  const move=(e)=>{ if(!drag.current) return; e.preventDefault(); const p=toSvg(e); if(drag.current==='A') setA(p); else setB(p); };
  const up=()=>{ drag.current=null; };
  const path=reflect(A,B,FELT,POCKETS);
  return (
    <div style={{display:'flex',flexDirection:'column',gap:12,padding:'2px 0'}}>
      <div className="tsub" style={{textAlign:'center'}}>Kéo <b style={{color:'var(--text)'}}>bi cái</b> (trắng) hoặc <b style={{color:'var(--gold)'}}>mốc hướng</b>, app vẽ đường bi nảy qua các băng (góc tới = góc phản).</div>
      <svg ref={svgRef} className="mtable" viewBox="0 0 100 60" preserveAspectRatio="xMidYMid meet"
        style={{width:'100%',maxWidth:'none',touchAction:'none'}}
        onMouseDown={down} onMouseMove={move} onMouseUp={up} onMouseLeave={up}
        onTouchStart={down} onTouchMove={move} onTouchEnd={up}>
        <defs><marker id="acAh" markerUnits="userSpaceOnUse" markerWidth="7" markerHeight="7" refX="4.6" refY="2.6" orient="auto"><path d="M0,0 L5.2,2.6 L0,5.2 Z" fill="#ffd166"/></marker></defs>
        <TableFrame/>
        <line x1={A.x} y1={A.y} x2={B.x} y2={B.y} stroke="#ffffff" strokeOpacity=".3" strokeWidth=".6" strokeDasharray="2 2"/>
        <polyline points={path.pts.map(p=>p.x+','+p.y).join(' ')} fill="none" stroke="#ffd166" strokeWidth="1.3" strokeLinejoin="round" markerEnd="url(#acAh)"/>
        {path.pts.slice(1,path.made?path.pts.length:-1).map((p,i)=><circle key={'k'+i} cx={p.x} cy={p.y} r="1.5" fill="#fff" opacity=".85"/>)}
        <circle cx={B.x} cy={B.y} r="3" fill="none" stroke="#f4c95d" strokeWidth="1.1" strokeDasharray="2 1.4"/>
        <circle cx={A.x} cy={A.y} r="3.6" fill="#f3f1e8" stroke="rgba(0,0,0,.4)" strokeWidth=".6"/>
      </svg>
      <div className="statline" style={{justifyContent:'center'}}>
        <span>Số băng: <b>{path.bounces}</b></span>
        {path.made && <span style={{color:'var(--ok)'}}>● Vào lỗ!</span>}
        <button className="chip" onClick={()=>{setA({x:24,y:38});setB({x:62,y:18});}}>↺ Đặt lại</button>
      </div>
    </div>
  );
}
function ProblemCard({p,onDelete,onEdit}){
  const [open,setOpen]=useState(false);
  return (
    <div className="card drillC">
      <div className="drillH" onClick={()=>setOpen(o=>!o)}>
        <span className="catpill" style={{border:'1px solid var(--warn)',color:'var(--warn)'}}>{p.tag}</span>
        <div className="dn"><b>{p.name}</b><small>{open?'thu gọn':'xem cách xử lý'}</small></div>
        <span className="muted" style={{fontSize:'1rem'}}>{open?'▾':'▸'}</span>
        {onEdit && <button className="chip" onClick={(e)=>{e.stopPropagation();onEdit();}} style={{marginLeft:6,flex:'none'}}>✎</button>}
        {onDelete && <button className="xbtn" onClick={(e)=>{e.stopPropagation();onDelete();}} style={{marginLeft:4}}>✕</button>}
      </div>
      {open &&
        <div className="drillB">
          {p.dia && <MiniTable dia={p.dia}/>}
          <div className="kv"><b>Tình huống:</b> {p.sit}</div>
          <div className="kv"><b>Cách xử lý:</b> {p.fix}</div>
        </div>}
    </div>
  );
}

/* ================= Kiến thức bi-a ================= */
const KNOWLEDGE=[
  {key:'tac_makeeasy', tag:'Chiến thuật', title:'Chơi cho bi-a tự dễ đi (bài dẫn nhập)',
    intro:'Người giỏi trông nhàn vì cú nào họ cũng dọn đường sẵn cho cú tiếp theo của chính mình, nên toàn được đánh cú dễ, ít khi phải gồng cú khó. Cả mục Tư duy và chiến thuật xoay quanh một ý: đừng cố đánh hay hơn, hãy để lại cho mình cú dễ hơn. Mỗi mục dưới đây có một bài riêng để đọc sâu.',
    body:[
      {h:'Ý gốc: để lại cú dễ, đừng cố cú khó', p:'Trận đấu là chuỗi từng cú một. Người thắng đều đặn là người biến ván khó thành chuỗi cú đơn giản, ít khi nhờ cú xuất thần. Trước mỗi cú, ngoài chuyện vào bi, hãy tự hỏi cú này để lại cho mình cú sau dễ hay khó. Câu hỏi đó đổi cả lối chơi.'},
      {h:'Để lại góc, đừng để bi thẳng', p:'Bi thẳng lỗ nhìn dễ nhưng rất khó điều bi cái đi tiếp. Có một góc nhỏ thì bi cái tự chạy sang cú sau. Chủ động chừa góc là cách dễ hoá số một. (Xem "Đọc bàn và chạy hình cả ván".)'},
      {h:'Đường bi cái ngắn, ít băng', p:'Bi cái đi càng xa, càng qua nhiều băng thì sai số càng lớn. Ưu tiên đứng bi, rồi theo nhẹ, rồi trô ngắn; xoáy mạnh và nhiều băng để làm lựa chọn cuối. Đường càng ngắn càng ít chỗ sai. (Xem "Điều bi tối giản: ưu tiên đường ngắn, ít băng".)'},
      {h:'Nghĩ theo vùng, không theo một chấm', p:'Đừng ép bi cái về đúng một chấm; chỉ cần về vùng còn đánh được cú sau. Vùng cho bạn khoảng sai an toàn, mỗi cú bớt căng ngay, và bạn ít khi rơi vào thế bí.'},
      {h:'Đọc bàn và dọn theo thứ tự', p:'Sắp thứ tự dọn sao cho cú nào cũng mở ra cú kế và cả chuỗi thông tới bi cuối, đừng để dọn xong 4 bi đầu rồi tự bí ở bi thứ 5. Tính cả ván trước khi cúi xuống cú đầu. (Xem "Đọc bàn và chạy hình cả ván".)'},
      {h:'Xử lý bi khó và cụm bi sớm', p:'Bi sát băng, bi kê, cụm bi: giải quyết lúc bi cái còn thuận, đừng dồn về cuối ván khi đã hết lựa chọn. Xử bi khó lúc nó còn dễ xử thì phần còn lại của ván cũng dễ theo. (Xem "Bi khó: bi sát băng, bi kê, bi dính".)'},
      {h:'Lực nhỏ, kiểm soát cao', p:'50-70% lực là đủ cho hầu hết các cú. Lực mạnh làm mất kiểm soát bi cái và làm tay siết lại. Lên trình là học đánh lực nhỏ cho chính xác, và lực nhỏ thì cú nào điều bi cũng dễ hơn.'},
      {h:'Cú xác suất cao, trượt vẫn an toàn', p:'Cú 70% mà trượt vẫn an toàn thường tốt hơn cú 90% mà trượt là biếu bàn. Luôn tính cả hậu quả khi hỏng, ngoài khả năng vào. (Xem "Chơi theo xác suất" và "Khi nào tấn công, khi nào bỏ".)'},
      {h:'Không có cú dễ thì đánh thủ', p:'Bàn bí thì đừng ép cú khó. Nhường lượt đúng cách buộc đối thủ tự hỏng và để phần khó cho họ. Đánh thủ (safety) giữ cho bạn luôn được đánh cú dễ. (Xem "Đánh thủ".)'},
      {h:'Đơn giản hoá quyết định', p:'Ít lựa chọn cầu kỳ thì não ít mệt và ít sai. Quyết xong 4 thứ khi còn đứng (lỗ, vùng bi cái, lực, điểm đặt đầu cơ), cúi xuống chỉ việc ra cơ. (Xem "Đánh tiết kiệm năng lượng".)'},
    ]},
  {key:'percent', tag:'Chiến thuật', title:'Chơi theo xác suất (percentage play)',
    intro:'Người chơi giỏi chọn cú cho mình cơ hội thắng ván cao nhất, ít khi chọn cú đẹp nhất. Chơi theo xác suất nghĩa là quyết định nào cũng nghiêng phần thắng về phía mình qua nhiều ván, không trông vào ăn may một cú.',
    body:[
      {h:'Xác suất trong bi-a là gì', p:'Mỗi cú có hai con số: % vào lỗ và % giữ được thế tốt sau đó. Chơi theo xác suất là chọn phương án có tích hai con số đó cao nhất, xét trên nhiều ván. Cú trông oách nhất hay cú liều ăn ngay một phát thường không phải phương án đó.'},
      {h:'3 câu hỏi trước khi cúi xuống', p:'Trước mỗi cú, tự hỏi nhanh:\n• Cú này mình vào khoảng bao nhiêu %?\n• Vào rồi có ra bi cho cú sau không?\n• Nếu trượt, mình để lại gì cho đối thủ?\nChọn phương án cân bằng nhất giữa dễ vào và an toàn nếu hỏng.'},
      {h:'Cú 70% chắc hơn cú 90% mạo hiểm', p:'Một cú vào 70% mà trượt vẫn an toàn thường tốt hơn cú 90% mà trượt là biếu nguyên bàn. Luôn tính cả hậu quả khi hỏng, đừng chỉ nhìn khả năng vào.'},
      {h:'Bỏ cái tôi, chọn cú xấu mà thắng', p:'Cú thủ hay cú đi vòng nhìn không ngầu nhưng thắng ván nhiều hơn thì vẫn là cú đúng. Bạn đánh để thắng, đừng đánh để biểu diễn cho người xem.'},
      {h:'Đường ra bi ngắn thì ít sai số', p:'Bi cái đi càng xa, sai số càng lớn. Ưu tiên phương án ra bi ngắn, lực vừa, tận dụng góc tự nhiên (theo, trô, tâm bi); xoáy cầu kỳ và lực mạnh để sau cùng.'},
      {h:'Xác suất đổi theo tỉ số', p:'Đang dẫn xa thì chọn cú chắc, giảm rủi ro, ép đối thủ tự hỏng. Đang bị dẫn sắp thua thì chấp nhận cú % thấp hơn để tạo đột biến. Cùng một thế bàn, quyết định đúng tuỳ vào tình thế ván.'},
      {h:'Biết khi nào không ăn', p:'Thiếu cú vừa dễ vào vừa ra bi tốt thì đánh thủ. Nhường lượt đúng lúc để ép đối thủ mắc lỗi cũng là chơi theo xác suất, vì thắng nhờ đối thủ hỏng vẫn là thắng.'},
      {h:'Phá bi và mở ván cũng là xác suất', p:'Chọn cú phá kiểm soát được (giữ bi cái, có bi vào hoặc để lại thế), đừng phá thật mạnh cầu may. Đầu ván đặt mình vào thế % cao thì cả ván nhẹ nhàng hơn.'},
      {h:'Luyện cách nghĩ này thế nào', p:'Sau mỗi ván, xem lại cú nào mình chọn theo cảm hứng, cú nào theo %, rồi ghi vào Nhật ký. Dần dần đầu bạn sẽ tự tính xác suất trước mỗi cú, và bạn thôi tặng ván cho đối thủ.'},
    ]},
  {key:'tac_break', tag:'Chiến thuật', title:'Phá bi: chính xác ở tốc độ cao, không phải sức mạnh',
    intro:'Ván được định đoạt trước khi bạn đánh cú thật đầu tiên. Phá bi là cú duy nhất bạn hoàn toàn chủ động, vậy mà lại là cú nhiều người tập ít nhất: họ chỉ nện thật mạnh rồi hy vọng. Người phá giỏi phá chính xác ở tốc độ cao. Sai điểm chạm một chút là phom mở sai và bạn mất quyền kiểm soát ngay.',
    body:[
      {h:'Mạnh không phải là mục tiêu', p:'Lực chỉ có ích khi được truyền đúng. Đánh 100% mà chạm lệch bi đầu thì năng lượng tán đi khắp nơi: phom mở lệch, bi cái văng loạn, và bạn thường mất lượt dù có bi rơi. Một cú 80% chạm dày thì phom tản đều và bi cái nằm ngoan. Phá bi là môn của độ chính xác ở tốc độ cao.'},
      {h:'Chạm dày bi đầu là tất cả', p:'Chạm dày (full hit) đúng tâm bi đầu thì năng lượng vào phom nhiều nhất và bi cái không văng lung tung. Chạm mỏng dù chỉ vài milimet là bi cái đổi hướng mạnh và phom mở nửa vời. Trước khi nghĩ tới thứ khác, hãy chắc bạn chạm dày được đều đặn.'},
      {h:'Thước đo cú phá là bi cái, không phải số bi rơi', p:'Bi rơi khi phá phần lớn là may. Thứ lặp lại được và quyết định ván là chỗ bi cái dừng. Bi cái đứng quanh giữa bàn thì bạn nhìn được cả bàn và gần như luôn có cú kế. Bi cái lủi lỗ hoặc dính băng thì coi như biếu ván cho đối thủ, dù vừa rơi hai bi.'},
      {h:'Nhìn bi cái, đừng nhìn phom tản', p:'Phản xạ tự nhiên là dõi theo đám bi bung ra vì vui mắt. Người giỏi theo dõi bi cái, vì đó là thứ duy nhất họ điều khiển được và là dữ liệu để chỉnh cú phá sau. Sau mỗi cú phá, câu hỏi đầu tiên là bi cái dừng ở đâu, chuyện có bi nào vào hỏi sau.'},
      {h:'Tăng lực dần, đừng bắt đầu ở 100%', p:'Bắt đầu ở 70-80% lực và chỉ tăng khi đã giữ bi cái ổn định ở mức đó. Tăng lực trước khi có kiểm soát là tập cho chắc cái sai. Rất nhiều người chơi phong trào sẽ phá tốt hơn ngay nếu chịu giảm 20% lực.'},
      {h:'Thân người phải giữ được, không được đổ', p:'Cú phá hỏng thường hỏng ở thân: nhổm người, xoay vai, mất điểm tựa nên đầu cơ chạm lệch. Chân trụ chắc, đầu giữ nguyên tới khi bi cái đi hẳn. Phá xong mà phải bước một bước để lấy lại thăng bằng thì cú đó đã quá sức kiểm soát của bạn.'},
      {h:'Một vị trí, lặp cho thành nếp', p:'Đừng mỗi lần phá một kiểu. Chọn một vị trí đặt bi cái cố định, một điểm chạm cố định, phá đi phá lại tới khi kết quả lặp lại được. Một cú phá ổn định đáng giá hơn nhiều so với cú phá thỉnh thoảng mới nổ đẹp. Ổn định rồi mới thử dịch vị trí để tìm cú tốt hơn.'},
      {h:'Đọc bàn ngay khi bi vừa đứng yên', p:'Phá xong là lúc bạn có nhiều thông tin nhất ván: bàn mở, chưa có gì bị khoá. Đứng lại đọc bàn ngay lúc đó, đừng nhào vào cú dễ nhất trước mắt. Rất nhiều ván mất ở cú thứ hai, ít khi mất ở cú phá. (Xem "Đọc bàn và chạy hình cả ván".)'},
      {h:'Tập phá: bỏ hẳn việc đếm bi rơi', p:'Bài tập: phá 10 lần, mặc kệ có bi vào hay không, chỉ ghi lại bi cái dừng ở đâu. Bi cái về quanh giữa bàn đều đặn nghĩa là cú phá đã lên, phần bi rơi sẽ tự tới sau. (Xem bài tập "Phá bi có kiểm soát" và "Phá 9-bi chuẩn" ở tab Rèn luyện.)'},
    ]},
  {key:'tac_readfast', tag:'Chiến thuật', title:'Đọc bàn nhanh hơn: thấy bản đồ tức thì',
    intro:'Biết cách đọc bàn (nghĩ ngược, bi mồi, chia chặng) là một chuyện; đọc nhanh tới mức vừa nhìn bàn là bản đồ tự hiện ra lại là chuyện khác. Lỗi hay gặp: lập bản đồ còn chậm nên sốt ruột cúi xuống bắn khi bản đồ chưa đủ trong đầu. Tốc độ đọc bàn rèn được, theo các bước dưới đây.',
    body:[
      {h:'Vì sao lúc đầu đọc bàn chậm', p:'Người mới phải tính tay từng cú một nên đọc cả ván rất tốn sức và chậm, tới giữa chừng thì nản, cúi xuống bắn khi mới thấy 2-3 bi đầu. Người giỏi nhanh vì nhận ra mẫu: nhìn cụm bi là thấy ngay hình này chạy kiểu gì. Tốc độ đến từ số mẫu đã gặp nhiều lần; tính nhẩm nhanh giúp được rất ít.'},
      {h:'Chưa đủ bản đồ thì chưa cúi', p:'Đặt một luật cứng: chỉ vào tư thế khi đã thấy đường chạy tới bi cuối (ít nhất 2-3 bi tiếp theo cùng đường bi cái). Chưa thấy thì đứng thêm vài giây, bí thì đánh thủ; tuyệt đối không bắn kiểu cứ đánh rồi tính tiếp. Dấu hiệu bản đồ chưa đủ: còn phân vân thứ tự, chưa biết bi cái đi đâu sau cú này, mắt nhảy loạn giữa các bi.'},
      {h:'Lúc đầu cứ đọc thong thả', p:'Chưa đọc đúng thì đừng ép nhanh. Giai đoạn 1: ván nào cũng đứng đọc thật kỹ, đủ lâu, tới khi lập được bản đồ đúng và đủ, kể cả mất 1-2 phút. Đọc đúng nhiều lần thì não mới gom thành mẫu. Nhanh mà sai thì tập mãi vẫn sai.'},
      {h:'Rồi mới ép nhanh dần', p:'Đọc đúng đã ổn định thì giảm dần thời gian cho phép: thoải mái, rồi 30 giây, 15 giây, tới mức nhìn là thấy luôn. Dùng tab 🗺️ Run-out (chế độ Luyện): app đo thời gian bạn lập bản đồ và cho đối chiếu, bạn theo dõi thời gian giảm dần qua các buổi.'},
      {h:'Bài tập chụp ảnh (photograph)', p:'Liếc bàn khoảng 5 giây rồi quay đi (hoặc nhắm mắt), đọc lại trong đầu thứ tự dọn và bi cái đi đâu ở 3 cú đầu. Quay lại bàn kiểm xem có khớp không. Bài này buộc mắt chụp cả bàn một lần, bỏ thói quét từng bi, nên tốc độ đọc lên rất nhanh.'},
      {h:'Bài tập đọc ngược (reverse drill)', p:'Trước mỗi ván, việc đầu tiên là xác định bi cuối và bi mồi (đứng đâu để ăn bi cuối). Có hai điểm đó thì phần giữa tự nối. Tập riêng thói quen tìm bi mồi trước thì bản đồ hiện ra nhanh, vì bạn có đích để lần ngược. (Xem "Đọc bàn và chạy hình cả ván".)'},
      {h:'Dọn bàn tăng dần (progressive run-out)', p:'Tăng dần độ khó: đọc và chạy sạch 3 bi, được rồi mới lên 4, 5, rồi cả phom. Đừng nhảy vào 9 bi khi 4 bi còn đọc chưa xong. Đọc nhanh cả ván là ghép nhiều bản đồ nhỏ đã thành phản xạ, nên xây từ chuỗi ngắn lên.'},
      {h:'Xem và đoán trước', p:'Xem cơ thủ giỏi đánh: trước mỗi cú, tạm dừng và tự đoán họ sẽ đưa bi cái về đâu, đánh bi nào tiếp, rồi so với thực tế. Cách này mượn kho mẫu của người giỏi; nạp càng nhiều mẫu, bản đồ của bạn hiện càng nhanh.'},
    ]},
  {key:'energy', tag:'Chiến thuật', title:'Đánh tiết kiệm năng lượng',
    intro:'Đánh tiết kiệm năng lượng là ít quyết định, ít chỉnh, ít căng cơ và giữ nhịp ổn định; nó chẳng liên quan gì tới đánh chậm hay đánh lười. Người tốn sức nhất trên bàn thường là người đứng phân vân lâu, ép mình điều bi hoàn hảo và dùng xoáy, lực thừa, ít khi là người đánh nhiều cú khó. Chơi tiết kiệm như vậy giữ được độ sắc tới tận cuối trận.',
    body:[
      {h:'Nghĩ khi đứng, vào tư thế chỉ ra ngọn', p:'Cách tốn năng lượng nhất là vào tư thế rồi vẫn nghĩ, vẫn đổi lực, đổi áp phê, đổi điểm điều bi.\nKhi còn đứng, quyết xong 4 thứ:\n1) Bi mục tiêu vào lỗ nào.\n2) Bi cái cần về vùng nào.\n3) Lực khoảng bao nhiêu.\n4) Đánh tâm, trô, cu lê hay áp phê.\nĐã vào tư thế thì chỉ còn một việc: nhắm điểm chạm, nhấp cơ, ra ngọn. Không bàn lại nữa. Thấy sai thì đứng lên, không chỉnh khi đang cúi. Nguyên tắc này đỡ cho não nhiều nhất.'},
      {h:'Điều bi theo vùng, không theo điểm', p:'Đừng ép bi cái về đúng một chấm nhỏ. Hãy nghĩ bi cái về vùng này là đánh được bi 5, bỏ kiểu nghĩ phải về đúng điểm này mới đánh được bi 5. Người chơi tốn não vì tự ép mình điều quá chính xác, trong khi chỉ cần về góc còn xử lý được. Càng về cuối bàn càng nên chơi theo vùng an toàn, bớt cầu kỳ.'},
      {h:'Chọn đường rẻ nhất, đừng chọn đường đẹp nhất', p:'Đường rẻ là đường ít biến số. Thứ tự ưu tiên:\nĐứng bi hoặc đè tâm, rồi cu lê nhẹ, trô ngắn, áp phê nhẹ; cuối cùng mới tới trô đường dài, nhiều băng, áp phê mạnh.\nCàng nhiều xoáy, nhiều băng, trô sâu, lực lớn thì càng phải kiểm soát nhiều thứ: lực, xoáy, góc bật băng, độ trượt, sai số mặt bàn. Đứng bi hoặc cu lê nhẹ mà vẫn có bi tiếp theo thì chọn ngay, đó là đường tốn ít năng lượng nhất.'},
      {h:'Một nhịp cố định cho cú thường', p:'Nhịp chuẩn: đứng nhìn khoảng 3 giây, vào tư thế, nhấp cơ 2-3 lần, dừng nửa giây, ra ngọn. Không cần chậm, chỉ cần đều.\nCú dễ vẫn giữ nhịp này, không bắn vội. Cú khó cũng giữ nhịp này, không kéo thành 15-20 giây.\nThứ làm bạn mệt là đứng phân vân quá lâu, ít khi là cú khó.'},
      {h:'Mỗi bàn chỉ cần 1-2 cú căng não', p:'Chia cú đánh làm 3 loại:\n• Cú đơn giản: đánh theo nhịp tự động, không nghĩ nhiều.\n• Cú chuyển hình: tính kỹ hơn vì nó quyết định hình bi tiếp theo.\n• Cú then chốt: bi 8/9/10, phá cụm, chạy đạn, ván hill-hill (hai bên cùng chỉ còn thiếu một ván). Chỉ những cú này mới cần dồn tập trung cao độ.\nĐừng dùng 100% não cho mọi cú, hãy để dành cho 1-2 cú quan trọng nhất của bàn đó.'},
      {h:'Đánh đủ tốt, không cần hoàn hảo', p:'Câu tự nhắc: về vùng đánh được là đủ. Không phải cú nào cũng cần đẹp, không phải bi cái nào cũng phải về chuẩn sách giáo khoa. Bi tiếp theo vẫn có góc, vẫn công được, vẫn chạy đạn được thì cú trước đã xong việc. Người trung cấp lên trình nhanh khi bỏ được thói muốn cú nào cũng điều hoàn hảo.'},
      {h:'Giảm lực trung bình 10-15%', p:'Lực mạnh làm bạn siết tay, căng vai, căng mắt và khó kiểm soát bi cái; phần lớn cái mệt đó đến từ việc phải gồng người để giữ thăng bằng. (Xem "Tư thế và đường thẳng cơ thể: nền móng không ai nhìn thấy" ở mục Kỹ thuật.) Rất nhiều cú chỉ cần 60-70% lực. Không cần phá cụm, không đi nhiều băng, không trô đường dài thì giảm lực. Càng lên trình, bi-a càng là môn của lực nhỏ mà chính xác.'},
      {h:'Công thức 4 câu trước mỗi cú', p:'Chỉ hỏi đúng 4 câu: Lỗ nào? Bi cái về vùng nào? Lực mấy? Đánh xong đứng yên nhìn đường bi. Không thêm.\nĐừng sa vào chuỗi hay trô nhỉ, hay cu lê, lỡ non thì sao, lỡ quá thì sao: hỏi nhiều là mất năng lượng. Quyết xong thì đánh.'},
      {h:'Bi khó: chọn phương án ít thiệt hại', p:'Bi khó không nhất thiết phải cố công. Hãy hỏi: nếu đánh hỏng, bi cái và bi mục tiêu sẽ nằm ở đâu? Công vào mà rủi ro cao thì chọn cú vừa công vừa thủ hoặc chạy đạn, khỏi phải gánh áp lực phải vào lên một cú xác suất thấp. Đầu đỡ mệt hơn rất nhiều. (Xem thêm "Chơi theo xác suất".)'},
      {h:'Bài tập 45 phút', p:'• 15 phút: chỉ đánh bi đơn, nhịp mỗi cú phải giống hệt nhau.\n• 15 phút: chạy 3 bi liên tiếp, chỉ được dùng đứng bi, cu lê nhẹ, trô ngắn.\n• 15 phút: xếp 6 bi; mỗi cú nghĩ tối đa 7 giây sau khi đã chọn phương án, chuyện dọn đẹp để sau.\nĐích của bài: có cảm giác đánh được mà không cần căng não.\nCâu nhắc: quyết trước khi vào tư thế, vào tư thế chỉ ra ngọn.'},
    ]},
  {key:'tac_readtable', tag:'Chiến thuật', title:'Đọc bàn và chạy hình cả ván (pattern play)',
    intro:'Người mới nhìn từng cú; người giỏi nhìn cả ván. Trước khi cúi xuống cú đầu tiên, họ đã vẽ sẵn trong đầu thứ tự dọn bi và đường bi cái nối các cú với nhau. Đọc bàn (pattern play) biến một đống bi rời rạc thành chuỗi cú nối nhau mượt, và đó là ranh giới lớn nhất giữa người chơi khá với người chơi hay.',
    body:[
      {h:'Nhìn cả ván, đừng nhìn từng cú', p:'Trước khi đánh, đứng lùi lại và hỏi: dọn theo thứ tự nào thì bi cái đi ít nhất và luôn có cú tiếp? Vào lỗ mà bỏ mặc cú sau là cú nửa vời. Vẽ bản đồ cả ván trong đầu trước, rồi mới cúi xuống cú số một.'},
      {h:'Đọc ngược từ bi cuối', p:'Cách lập kế hoạch tốt nhất là đi ngược: bi cuối (bi 8/9) muốn đánh từ đâu, bi áp chót phải để bi cái tới đó, rồi cứ lùi dần về hiện tại. Nghĩ xuôi dễ dọn 4 bi đầu rồi kẹt ở bi thứ 5; nghĩ ngược giữ cả chuỗi thông suốt tới cuối ván.'},
      {h:'Xác định sớm bi vấn đề', p:'Bi khó, bi sát băng, cụm bi, bi gần lỗ đối thủ… cần được giải quyết đúng lúc, khi bi cái thuận nhất, đừng để tới cuối mới lo. Xoay cả kế hoạch ván quanh việc xử lý bi vấn đề. (Xem "Bi khó: bi sát băng, bi kê, bi dính".)'},
      {h:'Nghĩ theo bi mồi (key ball)', p:'Bi áp chót đưa bạn vào bi quyết định gọi là bi mồi, và đó là bi cần để dành một vị trí ngon. Cả kế hoạch nên hướng tới chỗ vào bi mồi đúng góc để kết ván nhẹ nhàng, an toàn, đừng tính đẹp mấy bi đầu rồi bí ở khúc cuối.'},
      {h:'Chia ván thành từng chặng', p:'Đừng nhồi cả ván vào đầu một lúc. Nghĩ theo cụm 2-3 bi: dọn xong chặng này thì bi cái phải ở đâu để mở chặng sau. Có kế hoạch lớn rồi xử lý theo từng chặng dễ hơn nhiều so với cố tính hoàn hảo 8 cú liền một mạch.'},
      {h:'Ưu tiên góc và đường ra bi tự nhiên', p:'Chọn thứ tự sao cho mỗi cú để lại góc (đừng để bi thẳng) và bi cái đi đường ngắn, tự nhiên tới bi sau. Kế hoạch tốt dùng lực nhỏ, ít băng. (Xem "Điều bi tối giản: ưu tiên đường ngắn, ít băng".)'},
      {h:'Kế hoạch phải mềm', p:'Bàn không chạy đúng ý 100%. Sau mỗi cú, nhìn lại bi cái nằm đâu và chỉnh kế hoạch, đừng bám cứng bản đồ ban đầu. Việc đọc bàn kéo dài suốt ván, quyết một lần rồi thôi là thiếu. (Xem "Kế hoạch B: khi điều bi lệch".)'},
      {h:'Được đặt bi: đặt để mở cả loạt', p:'Khi được đặt bi (ball-in-hand), đừng chỉ đặt cho một cú dễ trước mắt; hãy đặt để mở một chuỗi thông suốt và xử lý luôn bi vấn đề. Một lần đặt bi khôn ngoan có thể mở đường dọn sạch cả bàn.'},
      {h:'Tập đọc bàn', p:'Thói quen dễ rèn: trước mỗi ván, tự nói ra (hoặc ghi vào Nhật ký) thứ tự dọn và đường bi cái dự kiến; đánh xong so lại xem chệch ở đâu. Xem cơ thủ giỏi đánh và đoán trước họ đi bi thế nào. Dần dần bản đồ ván tự hiện ra ngay khi bạn nhìn bàn. (Xem "Đọc bàn nhanh hơn: thấy bản đồ tức thì".)'},
    ]},
  {key:'tac_position_simple', tag:'Chiến thuật', title:'Điều bi tối giản: ưu tiên đường ngắn, ít băng',
    intro:'Điều bi giỏi khác điều bi cầu kỳ. Người mới thích cú bi cái chạy 3 băng về đúng chấm; người giỏi tìm cách để bi cái đi ít nhất mà vẫn có cú sau. Mỗi băng, mỗi vòng xoáy, mỗi centimet bi cái lăn thêm là thêm một cơ hội sai. Điều bi tối giản là chọn đường ít sai số nhất.',
    body:[
      {h:'Bi cái đi càng xa, sai số càng lớn', p:'Lực, xoáy, mặt bàn, băng: mọi thứ cộng dồn sai theo quãng đường. Đưa bi cái 20cm tới góc dễ hơn nhiều so với bắt nó chạy 2 mét qua 2 băng về đúng điểm. Nguyên tắc số một: để bi cái nghỉ gần, đừng bắt nó đi xa.'},
      {h:'Nghĩ theo vùng, không theo điểm', p:'Đừng ép bi cái về đúng một chấm; chỉ cần về vùng còn đánh được bi sau. Ngắm vùng cho bạn khoảng sai an toàn; ngắm điểm biến mỗi cú thành một bài kiểm tra dễ trượt. (Xem "Đánh tiết kiệm năng lượng".)'},
      {h:'Thang ưu tiên đường rẻ', p:'Chọn theo thứ tự khó dần: đứng bi hoặc đè tâm, rồi theo (cu lê) nhẹ, trô ngắn, áp phê nhẹ; cuối cùng mới tới trô dài, nhiều băng, áp phê mạnh. Đứng bi hay theo nhẹ mà vẫn có bi sau thì chọn ngay, đừng phô diễn.'},
      {h:'Lực nhỏ, kiểm soát cao', p:'Lực mạnh khuếch đại mọi sai số và làm bạn siết tay. Rất nhiều cú chỉ cần 50-70% lực. Không cần phá cụm, không cần nhiều băng thì giảm lực. Lên trình điều bi là học đánh lực nhỏ cho chính xác.'},
      {h:'Dùng góc tự nhiên trước, xoáy sau', p:'Bi cái tự lăn tới vùng cần nhờ đường tiếp tuyến hoặc cú theo, cú trô đơn giản thì đừng thêm áp phê cho chắc. Xoáy càng nhiều, biến số càng nhiều (điểm chạm băng đổi, độ trượt đổi). Để vật lý tự nhiên làm việc trước; xoáy là phương án cuối. (Xem "Góc tự nhiên: đường bi cái đáng tin nhất"; căn cứ vật lý ở "Squirt: bi cái không đi theo hướng cây cơ" và "Swerve: bi cái đi đường cong".)'},
      {h:'Một băng hơn hai băng', p:'Mỗi lần chạm băng là một lần nhân sai số: góc ra bị xoáy, tốc độ và độ bám nỉ làm lệch. Ưu tiên phương án 0 hoặc 1 băng. Buộc phải đi nhiều băng thường là dấu hiệu nên xem lại thứ tự dọn bi từ trước. (Xem "Đọc bàn và chạy hình cả ván".)'},
      {h:'Tránh để bi cái dính băng', p:'Bi cái dừng sát băng làm cú sau khó cầm cơ và mất nhiều lựa chọn (không hạ tay đánh thấp được). Điều bi tối giản cần đường ngắn và cần để bi cái ở khu thoáng, dễ đánh cú tiếp; chỗ đứng đẹp quan trọng hơn đúng điểm.'},
      {h:'Ít quyết định thì ít mệt, ít sai', p:'Mỗi lựa chọn cầu kỳ (xoáy gì, mấy băng, lực bao nhiêu) đều đốt năng lượng và mở đường cho sai lầm. Đường đơn giản chính xác hơn và giữ đầu bạn tỉnh táo cho cú then chốt. (Xem "Đánh tiết kiệm năng lượng".)'},
      {h:'Khi nào được phép cầu kỳ', p:'Tối giản vẫn cho phép đi băng hay xoáy. Thế bàn bắt buộc (bi vấn đề, cần né bi chắn) thì cứ dùng, miễn đó là lựa chọn có chủ đích, đừng để thành thói quen. Quy tắc: chỉ trả giá bằng độ phức tạp khi thật sự cần.'},
    ]},
  {key:'tac_tangent', tag:'Chiến thuật', title:'Đường tiếp tuyến và 3 hướng bi cái (theo, trô, đứng)',
    intro:'Điều bi bắt đầu từ việc thấy trước bi cái sẽ chạy đâu sau khi chạm bi mục tiêu. Nắm một quy tắc hình học đơn giản là đường tiếp tuyến, cộng ba hướng cơ bản (theo, trô, đứng), bạn đọc được đường bi cái ở gần như mọi cú. Mọi cách điều bi dựng trên nền này; thiếu nó thì điều bi chỉ là đánh xong rồi ngạc nhiên.',
    body:[
      {h:'Đường tiếp tuyến là gì', p:'Khi bi cái chạm lệch tâm bi mục tiêu (cú cắt), bi mục tiêu đi theo đường nối hai tâm, còn bi cái bật ra theo đường vuông góc với đường đó, gọi là đường tiếp tuyến. Với cú đánh tâm bi (không xoáy dọc), bi cái đi gần đúng đường tiếp tuyến này. Tập nhìn thấy đường tiếp tuyến trước mỗi cú cắt là bước một của điều bi. Bi mục tiêu cũng không đi đúng tuyệt đối đường nối tâm, vì ma sát giữa hai bi kéo nó lệch đi một chút. (Xem "Throw: bi mục tiêu bị ma sát kéo lệch khỏi đường hình học".)'},
      {h:'Cú đứng bi (đè tâm, stun): đi đúng tiếp tuyến', p:'Đánh tâm bi với lực vừa, không theo không trô, bi cái sau va chạm chạy đúng đường tiếp tuyến (90 độ so với hướng bi mục tiêu). Hướng này dễ đoán nhất nên dùng làm mốc để tính hai hướng còn lại. Cú đứng bi là công cụ điều bi chính xác và an toàn nhất.'},
      {h:'Cú theo (cu lê, follow): kéo đường về phía trước', p:'Đánh cao hơn tâm bi, bi cái xoáy tới; sau va chạm nó cong ra trước so với tiếp tuyến (về phía hướng bi mục tiêu). Càng đánh cao và mạnh, bi cái càng chồm theo. Dùng khi cần bi cái tiến lên sau cú đánh.'},
      {h:'Cú trô (draw): kéo đường về phía sau', p:'Đánh thấp hơn tâm bi, bi cái xoáy ngược; sau va chạm nó cong lùi so với đường tiếp tuyến (giật về phía bạn). Càng đánh thấp và dứt khoát, bi cái càng trô mạnh. Dùng khi cần kéo bi cái lùi lại sau khi ăn bi.'},
      {h:'Ba hướng như một cây quạt', p:'Từ điểm va chạm, bi cái có thể đi trong một cây quạt: trô kéo đường lùi về sau, đứng bi đi đúng tiếp tuyến, theo đẩy đường ra trước. Chọn đánh cao, tâm hay thấp là chọn vị trí trong cây quạt đó. Thấy được cây quạt này là thấy gần hết các vị trí bi cái có thể tới. Chọn xong rồi còn phải chạm đúng chỗ đã chọn. (Xem "Điểm chạm đầu cơ" và "Giới hạn trượt cơ" ở mục Kỹ thuật.)'},
      {h:'Cú thẳng (full ball): không có tiếp tuyến', p:'Khi đánh thẳng (chạm chính giữa, bi mục tiêu đi thẳng về lỗ), không có đường tiếp tuyến ngang: bi cái chỉ đứng (đè tâm), tiến (theo) hoặc lùi (trô) trên cùng một đường thẳng. Vì vậy bi thẳng khó điều sang ngang, và nên chừa góc. (Xem "Chơi cho bi-a tự dễ đi".)'},
      {h:'Góc cắt càng mỏng, bi cái đi càng xa', p:'Cú cắt mỏng truyền ít lực sang bi mục tiêu nên bi cái giữ nhiều đà, chạy dài theo tiếp tuyến. Cú cắt dày (gần thẳng) thì bi cái mất nhiều đà, đi ngắn. Đọc được độ dày của cú thì đoán được bi cái đi bao xa để canh lực. (Xem "Cảm giác lực và kiểm soát tốc độ".)'},
      {h:'Áp phê chỉ bẻ đường sau khi chạm băng', p:'Xoáy trái, phải (áp phê) gần như không đổi hướng bi cái ngay sau va chạm; xoáy chủ yếu bẻ góc khi bi cái chạm băng. Điều bi không qua băng thì cứ tính bằng tiếp tuyến cộng theo, trô; để dành áp phê cho lúc cần chỉnh góc bật băng. Chưa cần thì đừng thêm xoáy ngang, vì mỗi lần thêm là mở ra hai hiện tượng lệch chồng lên nhau. (Xem "Điều bi tối giản" và "Cộng gộp squirt và swerve".)'},
      {h:'Tập đoán đường bi cái', p:'Bài tập đơn giản mà đổi trình: trước mỗi cú, nói trước bi cái sẽ dừng ở đâu, rồi đánh và so. Bắt đầu với cú đứng bi (dễ đoán nhất), rồi thêm theo, trô. Đoán đúng dần là lúc bạn đã thấy đường bi cái, và điều bi thành chủ động, hết hên xui. Ghi tiến bộ vào Nhật ký.'},
    ]},
  {key:'tac_natural', tag:'Chiến thuật', title:'Góc tự nhiên: đường bi cái đáng tin nhất',
    intro:'Góc tự nhiên là đường bi cái tự đi sau va chạm khi bạn để vật lý làm việc: đánh tâm bi, để bi cái lăn tự nhiên, không thêm áp phê, không ép lực. Đường này đáng tin và lặp lại được nhất, nên người giỏi lấy nó làm mốc gốc để điều bi: đi theo góc tự nhiên trước, chỉ rời khỏi nó khi buộc phải. Giỏi điều bi phần lớn là biết trước góc tự nhiên và sắp cả ván quanh nó.',
    body:[
      {h:'Góc tự nhiên là gì', p:'Thêm xoáy hay ép lực thì mỗi cú có vô số đường bi cái, nhưng chỉ có một góc tự nhiên: đường bi cái tự chọn khi đánh tâm bi, lăn tự nhiên, không áp phê. Đường này ít biến số nhất nên ít sai số nhất. Học điều bi thực chất là học cảm và tin vào góc tự nhiên trước, rồi mới học cách chỉnh khỏi nó.'},
      {h:'Quy tắc 90°: đường tiếp tuyến (cú đứng bi)', p:'Khi bi cái không lăn, không xoáy lúc chạm bi mục tiêu (cú đè tâm, stun), nó bật ra theo đường tiếp tuyến, vuông góc (90°) với hướng bi mục tiêu đi. Mọi đường bi cái khởi đầu từ đây, và đây cũng là mốc để hiểu góc tự nhiên. (Xem "Đường tiếp tuyến và 3 hướng bi cái".)'},
      {h:'Quy tắc 30°: bi cái lăn tự nhiên', p:'Khi bi cái đang lăn tự nhiên lúc chạm (đánh tâm hoặc hơi cao, đã hết trượt), nó xuất phát trên đường tiếp tuyến nhưng xoáy lên (topspin) lập tức kéo cong nó ra trước. Kết quả: với dải góc cắt rất rộng, từ khoảng 1/4 tới 3/4 bi, bi cái lệch xấp xỉ 30° so với hướng đi ban đầu của chính nó. Con số khoảng 30° ổn định đó là góc tự nhiên.'},
      {h:'Vì sao nên thuộc lòng con số 30°', p:'Độ lệch lớn nhất (khoảng 34°) rơi vào cú nửa bi (half-ball), và vẫn rất gần 30° cho cả dải 1/4-3/4 bi. Nghĩa là ở phần lớn cú cắt, bi cái lăn tự nhiên luôn lệch khoảng 30°; bạn khỏi tính lại từng cú, chỉ cần cảm sẵn con số này. Nhờ vậy góc tự nhiên lặp lại được và thành phản xạ.'},
      {h:'Tiếp tuyến là điểm bắt đầu, góc tự nhiên là điểm kết thúc', p:'Hai mốc nối nhau: bi cái luôn khởi hành theo đường tiếp tuyến (90°), rồi độ lăn tự nhiên (natural roll) kéo nó cong về trước tới khoảng 30° so với đường đi ban đầu. Cú đứng bi dừng ngay ở tiếp tuyến; cú lăn tự nhiên trôi hết đường cong tới góc tự nhiên. Thấy được cả hai mốc là đọc được gần hết đường bi cái không qua băng.'},
      {h:'Góc tự nhiên khi chạm băng', p:'Góc tự nhiên cũng áp cho bật băng: đánh không áp phê thì bi cái nảy khỏi băng theo góc tự nhiên (góc tới xấp xỉ góc phản, chỉnh nhẹ theo lực và độ bám nỉ). Thêm áp phê trái, phải là bi cái lệch khỏi góc tự nhiên và sai số tăng vọt. Điều bi qua băng nên ưu tiên góc tự nhiên, chỉ dùng áp phê khi thật cần bẻ góc.'},
      {h:'Vì sao góc tự nhiên quan trọng', p:'• Ít biến số nhất nên ít sai nhất (không xoáy ngang, không ép lực). • Lặp lại được nên xây được cảm giác, khỏi tính lại từng cú. • Làm mốc để tính mọi đường khác: muốn rộng hơn góc tự nhiên thì thêm theo, thêm lực; hẹp hơn thì thêm trô; lệch ngang sau băng thì áp phê. Luôn xuất phát từ góc tự nhiên rồi mới chỉnh. (Xem "Điều bi tối giản".)'},
      {h:'Cú nửa bi (half-ball) đáng thuộc nhất', p:'Cú chạm nửa bi cho góc tự nhiên rộng nhất (khoảng 30-34°) và lặp lại cực tốt, vì quanh mức nửa bi, góc lệch gần như không đổi dù bạn chạm hơi dày hay hơi mỏng. Rất nhiều bài điều bi kinh điển dựng quanh cú nửa bi. Nhận ra lúc có sẵn cú nửa bi là có ngay một đường điều bi không tốn công.'},
      {h:'Dùng góc tự nhiên trong trận', p:'1) Đọc góc tự nhiên trước mỗi cú: đánh tâm bi lăn tự nhiên thì bi cái trôi khoảng 30° tới đâu? Đường đó đã dẫn tới bi kế thì dùng luôn, khỏi ép xoáy. 2) Sắp thứ tự dọn bi sao cho các cú nối nhau bằng góc tự nhiên, cả loạt sẽ chạy nhẹ. 3) Chỉ rời góc tự nhiên khi buộc phải, vì mỗi lần thêm xoáy hay lực là thêm một lớp sai số. (Xem "Đọc bàn và chạy hình cả ván" và "Chơi cho bi-a tự dễ đi".)'},
      {h:'Ghi nhớ nhanh', p:'Đứng bi (stun): bi cái đi đường tiếp tuyến (90°). Lăn tự nhiên (đánh tâm hoặc hơi cao): bi cái trôi tới góc tự nhiên (khoảng 30° so với hướng đi ban đầu). Không áp phê: nảy băng theo góc tự nhiên. Góc tự nhiên là đường mặc định, rẻ nhất, đáng tin nhất; chỉ dùng xoáy khi thật cần. (Xem "Cảm giác lực và kiểm soát tốc độ" để canh đúng lực đi hết góc tự nhiên.)'},
    ]},
  {key:'tac_speed', tag:'Chiến thuật', title:'Cảm giác lực và kiểm soát tốc độ',
    intro:'Hỏi các cơ thủ giỏi điều gì khó nhất, phần lớn trả lời là kiểm soát lực. Ngắm đúng hướng mà sai lực thì bi cái vẫn đi sai chỗ, mà lực lại là thứ khó nhìn nhất, phải cảm. Điều bi thật ra là điều lực nhiều hơn điều xoáy. Các mục dưới đây là cách rèn cảm giác lực.',
    body:[
      {h:'Lực quan trọng hơn xoáy', p:'Đa số cú điều bi hỏng vì sai lực, ít khi vì sai xoáy: bi cái quá đà hoặc non, chạy quá hoặc thiếu. Đánh tâm bi với đúng lực xử lý được phần lớn tình huống. Trước khi nghĩ tới áp phê hay trô, hãy hỏi lực bao nhiêu. Lực là biến số số một của điều bi.'},
      {h:'Nghĩ lực theo thang, đừng theo cảm hứng', p:'Đặt cho mình một thang lực, ví dụ 1-5: (1) đẩy nhẹ bi cái nhích một chút · (2) đi khoảng nửa bàn · (3) một băng · (4) hai băng · (5) phá, đập. Trước cú, chọn một số trong thang, đừng đánh đại cho tới. Có tên gọi cho từng mức lực thì mới điều khiển được lực.'},
      {h:'Điều bi bằng lực trước, xoáy sau', p:'Rất nhiều vị trí đạt được chỉ bằng đánh tâm với đúng lực (bi cái chạy theo tiếp tuyến, theo hoặc trô một quãng đúng bằng lực). Ưu tiên giải bằng lực; chỉ thêm xoáy khi lực không đủ đưa bi cái tới. Ít biến số thì ít sai. (Xem "Điều bi tối giản" và "Đường tiếp tuyến và 3 hướng bi cái".)'},
      {h:'Lực nhỏ dễ kiểm soát hơn lực lớn', p:'Cùng một sai số phần trăm, lực lớn đẩy bi cái lệch xa hơn nhiều. Lực mạnh còn làm tay siết, phá nhịp đưa cơ. Phân vân thì chọn nhẹ hơn: bi cái đi ngắn thì có lệch cũng gần. Chỉ đánh mạnh khi thật cần (phá cụm, đường dài). (Xem "Chơi cho bi-a tự dễ đi".)'},
      {h:'Lực đến từ nhịp, không từ gồng', p:'Bi cái đi xa nhờ tốc độ đầu cơ lúc chạm, và tốc độ đó đến từ một cú vung mượt và dài; siết tay đẩy mạnh không tạo ra nó. Cầm cơ lỏng, tăng biên độ vung để tăng lực; gồng cơ tay chỉ làm chệch hướng và lực thất thường. Lực êm mới là lực chính xác. (Xem "Cú vung thẳng" và "Nhịp và thời điểm: vì sao cùng một lực lại ra hai kết quả" ở mục Kỹ thuật.)'},
      {h:'Đọc tốc độ mặt bàn hôm nay', p:'Cùng một lực cho quãng đường khác nhau tuỳ nỉ mới hay cũ, ẩm hay khô, băng nảy nhiều hay ít. Vài cú khởi động đầu buổi, đầu trận là để chỉnh lại cảm giác lực theo bàn hôm đó. Bàn nhanh thì giảm lực, bàn nặng thì tăng. (Xem "Vào trận chậm, nóng máy muộn".)'},
      {h:'Đủ lực tới vị trí là được', p:'Đừng cố đưa bi cái về đúng một chấm bằng lực hoàn hảo. Nhắm vùng và chọn lực sao cho lệch nhẹ thì bi cái vẫn nằm trong vùng đánh được. Đủ tới nơi chắc ăn hơn liều cho chuẩn từng phân. (Xem "Điều bi tối giản".)'},
      {h:'Bài tập rèn cảm giác lực', p:'• Đẩy bi cái từ đầu bàn, cố dừng đúng ở băng đối diện, rồi thử dừng ở giữa, ở 3/4. • Đánh một bi rồi bắt bi cái dừng đúng một điểm đánh dấu, tăng dần khoảng cách. • Cùng một cú, tập đi 1 băng, 2 băng, 3 băng về đúng vùng. Chấm điểm và ghi vào Nhật ký; cảm giác lực rèn được như cơ bắp, chỉ cần lặp có mục tiêu.'},
    ]},
  {key:'tac_planb', tag:'Chiến thuật', title:'Kế hoạch B: khi điều bi lệch',
    intro:'Bàn bi hiếm khi chạy đúng 100% ý bạn: bi cái về hơi quá, hơi non, bị vướng hay nằm trớ là chuyện thường ngày. Người bình tĩnh khác người sụp đổ ở cách xử lý khi điều bi lệch, ít khi ở chỗ điều bi hoàn hảo. Kế hoạch B là kỹ năng đọc lại thế bàn để cứu ván, đừng cố đấm một cú xấu.',
    body:[
      {h:'Chấp nhận lệch là bình thường', p:'Đặt kỳ vọng đúng ngay từ đầu: bi cái sẽ có lúc không về đúng chấm. Bực vì bi không về đúng ý chỉ làm hỏng cú sau. Coi bi cái lệch là một phần của trò chơi; việc của bạn là xử lý cho tốt nhất thế bàn trước mặt. (Xem "Chấp nhận may rủi và cú xui".)'},
      {h:'Đứng lên đọc lại', p:'Lỗi lớn nhất khi điều bi lệch là vẫn cúi xuống đánh theo kế hoạch cũ vì đã định thế rồi. Bi cái ở chỗ mới là thế bàn mới. Lùi lại, đọc lại: giờ cú nào là cú tốt nhất? Đừng để quán tính của kế hoạch cũ ép bạn vào một cú xấu.'},
      {h:'Ba câu khi bi cái nằm trớ', p:'(1) Còn cú công nào ăn chắc không? (2) Nếu công, trượt thì để lại gì cho đối thủ? (3) Không có cú chắc thì cú thủ nào tốt? Trả lời gọn ba câu này, đừng ngồi tiếc kế hoạch vừa hỏng. (Xem "Chơi theo xác suất".)'},
      {h:'Đừng gồng cứu kế hoạch bằng cú khó', p:'Khi lệch, cám dỗ lớn là cố một cú % thấp để về lại đường cũ, và đó thường là cú tặng ván. Hạ tham vọng: có khi kế hoạch B chỉ là một cú an toàn đơn giản để giữ lượt hoặc giữ thế, khỏi cố dọn tiếp cho bằng được.'},
      {h:'Bi cái quá hoặc non: đổi lỗ hoặc đổi bi', p:'Bi cái đi quá đà thì có khi cú tiếp không còn, nhưng một bi khác lại thành cú ngon. Kế hoạch B thường là đổi thứ tự dọn, đừng ép bi ban đầu. Linh hoạt đổi bi mục tiêu là cách cứu ván hay bị quên nhất.'},
      {h:'Bị vướng, mất đường: nghĩ tới thủ hoặc chạy đạn', p:'Bi cái bị bi khác chắn hoặc góc quá tệ thì đừng cố công. Chọn đánh thủ (safety), hoặc cú hai đường (vừa thử công vừa để lại thế). Ép một cú không có đường là cách nhanh nhất để mất ván. (Xem "Đánh thủ".)'},
      {h:'Một cú hỏng chưa phải mất ván', p:'Điều bi lệch chỉ tốn của bạn một chút lợi thế, cả ván vẫn còn, trừ khi bạn hoảng rồi đánh ẩu tiếp. Giữ đầu lạnh, xử lý gọn thế mới, và ván vẫn có thể thắng. (Xem "Sau lỗi và kiểm soát cảm xúc".)'},
      {h:'Học từ cú lệch', p:'Sau ván, xem lại: bi cái lệch vì đọc sai (chọn sai đường, sai lực) hay vì đánh sai (non hoặc quá)? Đọc sai thì sửa cách nghĩ điều bi; đánh sai thì luyện cảm giác lực. Ghi vào Nhật ký để lần sau lệch ít hơn. Cứ lệch đi lệch lại cùng một kiểu thì đã tới lúc truy vào lỗi kỹ thuật. (Xem "Bi cái không tới đúng chỗ" và "Điều bi chính xác: bản đồ toàn bộ các yếu tố".)'},
    ]},
  {key:'tac_riskreward', tag:'Chiến thuật', title:'Khi nào tấn công, khi nào bỏ (risk/reward)',
    intro:'Mỗi lượt bạn phải chọn: công (cố vào bi và dọn tiếp) hay thủ (đánh an toàn, nhường lượt để ép đối thủ). Chọn sai, công lúc nên thủ hoặc thủ lúc nên công, âm thầm làm bạn thua nhiều ván hơn cả đánh trượt. Các mục dưới đây là khung để quyết cho đúng.',
    body:[
      {h:'Ba câu trước mỗi lượt', p:'Trước khi chọn công hay thủ, hỏi: (1) Cú công này mình vào bao nhiêu %? (2) Vào rồi có ra bi cho cú sau không? (3) Nếu trượt, mình để lại gì cho đối thủ? Ba con số này quyết định, cảm hứng thì không. (Nền tảng: xem "Chơi theo xác suất".)'},
      {h:'Công khi % cao và trượt vẫn an toàn', p:'Trường hợp dễ nhất: cú vào cao, lỡ trượt cũng không mở bàn cho đối thủ. Cứ công, rủi ro thấp, phần thưởng cao, không cần đắn đo. Nhận ra nhanh nhóm cú này để khỏi tốn não.'},
      {h:'Thủ khi % thấp và trượt là biếu bàn', p:'Ngược lại, cú khó mà trượt thì đối thủ có bàn ngon để dọn sạch. Lúc này thủ gần như luôn đúng, dù cú công nhìn có vẻ được. Đừng đặt cả ván vào một cú % thấp chỉ vì ngại đánh thủ.'},
      {h:'Vùng xám: cân thế trận', p:'Cú công tầm trung (50-70%) thì quyết định tuỳ vào: đối thủ mạnh hay yếu (đối thủ giỏi thì đừng cho họ bàn), phần bàn còn lại (khó thì thủ giữ, dễ thì công), và tỉ số. Không có luật cứng, nhưng có khung để cân nhắc, khỏi đoán mò.'},
      {h:'Thủ không phải là yếu', p:'Nhiều người coi thủ là nhát, và họ sai. Đánh thủ (safety) cũng là tấn công, theo cách khác: ép đối thủ đánh cú khó, tự phạm lỗi, trả lại cho bạn quyền đặt bi. Thắng nhờ đối thủ hỏng cũng là thắng. (Xem "Đánh thủ".)'},
      {h:'Điều chỉnh theo tỉ số', p:'Đang dẫn xa: nghiêng về cú chắc, cú thủ, ép đối thủ tự hỏng, giảm rủi ro. Đang bị dẫn sắp thua: chấp nhận cú % thấp hơn để tạo đột biến. Cùng một thế bàn, quyết định đúng đổi theo tình thế ván. (Xem "Tâm lý khi bị dẫn điểm".)'},
      {h:'Bỏ cái tôi, chọn cú xấu mà thắng', p:'Cú thủ hay cú đi vòng nhìn không ngầu nhưng thắng ván nhiều hơn thì vẫn là cú đúng. Bạn chơi để thắng, đừng chơi để biểu diễn. Cái tôi thích cú đẹp làm hỏng phép cân rủi ro và lợi ích. (Xem "Muốn trình diễn trước người xem" trong "Áp lực và khoảnh khắc căng".)'},
      {h:'Cú hai đường khi lưỡng lự', p:'Phân vân giữa công và thủ thì tìm cú vừa thử vào bi vừa để lại thế thủ nếu trượt. Không phải lúc nào cũng có, nhưng có thì nó gỡ luôn thế khó chọn. Hãy tìm phương án hai trong một trước khi ép mình chọn hẳn một bên.'},
      {h:'Lỗi hay gặp: công theo thói quen', p:'Nhiều người mặc định tới lượt là phải công, chưa từng tính tới thủ. Chỉ cần bắt đầu tự hỏi cú chắc nhất lúc này là gì, kể cả thủ, là bạn đã bớt hẳn số ván tự tặng. Tập dừng lại một nhịp để hỏi trước mỗi lượt.'},
    ]},
  {key:'tac_safety', tag:'Chiến thuật', title:'Đánh thủ (safety): khi nào và đánh thế nào',
    intro:'Đánh thủ (safety) là nửa bị bỏ quên của bi-a. Người mới chỉ biết công; người giỏi biết nhường lượt đúng cách, để lại thế bàn khó cho đối thủ, thường mang về nhiều ván ngang với đánh vào bi. Bạn không cần dọn sạch bàn để thắng, chỉ cần ép đối thủ hỏng trước.',
    body:[
      {h:'Đánh thủ là tấn công theo cách khác', p:'Đánh thủ để buộc đối thủ vào thế không có cú công, dễ phạm lỗi, phải trả lại lượt hoặc nhường bạn quyền đặt bi; bỏ lượt suông thì chưa phải thủ. Một cú thủ hay đặt bạn vào thế chủ động dù không cầm cơ. Hãy coi thủ là một nước kiếm điểm.'},
      {h:'Khi nào chọn thủ', p:'(1) Không có cú công nào ăn chắc. (2) Có cú công nhưng trượt là biếu bàn. (3) Muốn ép đối thủ đang căng hoặc đang tuột đà tự hỏng thêm. (4) Đầu ván hoặc thế bí, giữ an toàn tốt hơn liều. Thiếu cú vừa dễ vào vừa ra bi tốt thì nghĩ ngay tới thủ. (Xem "Khi nào tấn công, khi nào bỏ".) (Xem "Đánh hay phòng thủ: biết tỷ lệ của mình trước khi chọn cú".)'},
      {h:'Nguyên tắc 1: giấu bi cái (snooker)', p:'Cú thủ tốt nhất khiến đối thủ không nhìn thẳng được bi mục tiêu: bi cái nấp sau bi khác, nép sát băng. Đối thủ phải đi băng để chạm bi nên dễ trượt, dễ phạm lỗi. Che tầm nhìn của đối thủ là cách thủ hiệu quả nhất.'},
      {h:'Nguyên tắc 2: kéo xa hai bi', p:'Để bi cái và bi mục tiêu càng xa nhau càng tốt. Khoảng cách lớn làm mọi cú của đối thủ khó hơn: khó ngắm, khó canh lực, khó điều bi. Thủ là tạo khoảng cách và góc xấu cho người cầm cơ kế tiếp.'},
      {h:'Nguyên tắc 3: để lại thế khó, đừng biếu thế dễ', p:'Cú thủ hỏng tệ nhất là để bi mục tiêu ngay gần lỗ hoặc bi cái giữa bàn thoáng. Trước khi đánh thủ, hình dung đối thủ sẽ thấy gì: họ có cú dễ là cú thủ của bạn thất bại. Luôn nghĩ từ chỗ đối thủ đứng.'},
      {h:'Kiểm soát lực là chìa khoá', p:'Hầu hết cú thủ hỏng vì lực: quá mạnh thì bi văng ra thế thoáng, quá nhẹ thì phạm lỗi (không chạm đủ băng theo luật). Thủ đòi cảm giác lực tinh hơn cả cú công. Luyện cú lực nhỏ, dừng bi đúng chỗ. (Xem "Điều bi tối giản".)'},
      {h:'Thủ hai chiều và chừa đường cho mình', p:'Cú hai đường (two-way): vừa chạm bi theo kiểu có thể lọt lỗ, vừa để lại thế thủ nếu không lọt. Luôn chừa cho mình một đường: đừng đánh thủ mà tự nhốt bi cái vào thế lần sau chính mình cũng khó. Cú thủ phải an toàn cho cả ván sau của bạn.'},
      {h:'Đọc luật đặt bi', p:'Giá trị của thủ tuỳ vào luật: phạm lỗi mà đối thủ được đặt bi (như 9 bi) thì thủ càng lợi, vì ép lỗi là ép biếu cả bàn. Biết luật để tính; có khi ép một cú snooker đáng giá hơn cố công. (Luật khác nhau theo thể thức 8/9/10 bi.)'},
      {h:'Tập thủ như tập công', p:'Người chơi nghiệp dư gần như không tập thủ, nên đây là chỗ lên trình nhanh nhất. Bài tập: dựng thế, đặt mục tiêu đưa bi cái và bi mục tiêu về hai vùng định trước, hoặc giấu được bi cái sau bi chắn. Ghi lại tỉ lệ thủ thành công. Thủ giỏi làm đối thủ ức chế hơn cả bị dọn bàn.'},
    ]},
  {key:'tac_hardballs', tag:'Chiến thuật', title:'Bi khó: bi sát băng, bi kê, bi dính',
    intro:'Có những viên bi tự thân đã khó: bi nằm sát băng, bi kê hoặc chắn nhau, bi cái dính sát bi mục tiêu. Người mới gặp là đánh đại rồi hỏng; người giỏi có cách xử lý riêng cho từng loại, và biết lúc nào nên thôi cố công để chọn phương án ít thiệt hại.',
    body:[
      {h:'Nguyên tắc chung: ít thiệt hại hơn cố ăn', p:'Bi khó không bắt buộc phải công. Trước tiên hỏi: nếu đánh hỏng, bi cái và bi mục tiêu nằm đâu? Công mà rủi ro cao thì chọn cú vừa công vừa thủ, hoặc thủ hẳn, hoặc để dành bi khó tới lúc bi cái thuận nhất. Đừng gánh áp lực phải vào lên một cú xác suất thấp. (Xem "Chơi theo xác suất".)'},
      {h:'Bi mục tiêu sát băng: ngắm và lực', p:'Bi nằm sát băng có khe vào lỗ hẹp hơn và dễ chạy băng. Ngắm điểm chạm hơi mỏng về phía lỗ, tránh lực quá mạnh làm bi bám băng rồi văng ra. Bi chạy dọc băng về lỗ thì đánh vừa lực để bi men theo băng, đừng thúc mạnh.'},
      {h:'Bi cái sát băng: cầm cơ đúng', p:'Bi cái dính băng thì bạn mất chỗ hạ tay và không đánh thấp được (dễ nảy cơ, trượt). Chấp nhận đánh tâm hoặc hơi cao, chọn cú đơn giản, lực vừa; đừng cố trô hay áp phê mạnh từ thế sát băng. Ưu tiên đưa bi cái ra thế thoáng cho cú sau. Thế này thành hay bại ở chỗ đặt tay chống. (Xem "Cầu tay: điểm tựa quyết định độ chính xác từng milimet".)'},
      {h:'Bi kê, bi chắn đường', p:'Có bi khác chắn giữa bi cái và bi mục tiêu thì cân nhắc: (1) đánh vòng qua (đường cong nhẹ nếu gần), (2) đi một băng để lách, hoặc (3) quá rủi ro thì thủ, đẩy bi về thế an toàn. Không chắc thì đừng cố lách bi cái qua khe hẹp, vì chạm bi chắn là phạm lỗi.'},
      {h:'Bi cái dính bi mục tiêu', p:'Hai bi chạm nhau thì luật thường cấm đẩy (push). Đánh vào bi cái theo hướng đường nối hai tâm thì bi mục tiêu đi thẳng theo hướng đó; dùng điều này để tính đường. Hướng đó không lọt lỗ thì đánh sao cho bi mục tiêu về thế khó cho đối thủ. Nắm trước luật chạm bi của thể thức đang chơi.'},
      {h:'Cụm bi: phá đúng lúc', p:'Cụm bi dính thì đừng phá bừa. Phá khi bi cái tới được với góc và lực kiểm soát được, tốt nhất là vừa phá vừa có một bi vào hoặc để lại thế. Chừa một bi bảo hiểm (một bi dễ ở chỗ khác) trước khi phá, để phá không đẹp vẫn còn đường. Phá cụm luôn có rủi ro, nên giảm rủi ro bằng thời điểm và lực.'},
      {h:'Bi gần lỗ nhưng góc xấu', p:'Bi sát lỗ chưa chắc dễ nếu bi cái ở góc tệ hoặc bị bi chắn, đừng chủ quan. Có khi nên để dành bi đó làm bi bảo hiểm hoặc bi mồi, dọn bi khác trước rồi quay lại khi có góc thuận. (Xem "Đọc bàn và chạy hình cả ván".)'},
      {h:'Giảm kỳ vọng, giữ bình tĩnh', p:'Bi khó dễ làm bực và siết tay. Chấp nhận là không phải bi nào cũng vào đẹp; mục tiêu là xử lý gọn, đâu cần cú xuất thần: vào được thì tốt, không thì để lại thế khó cho đối thủ. Bình tĩnh chọn phương án ít thiệt hại sẽ thắng cú liều hoa mỹ. (Xem "Áp lực và khoảnh khắc căng".)'},
      {h:'Tập riêng bi khó', p:'Dựng lại các thế khó hay gặp (bi sát băng, bi kê, bi dính) và luyện nhiều lúc không có áp lực, để lúc thật không hoảng. Biết trước loại bi này mình xử thế nào thì bi khó bớt đáng sợ. Ghi lại cách xử hiệu quả vào Nhật ký.'},
    ]},
  {key:'tac_kickbank', tag:'Chiến thuật', title:'Bắn băng và a băng (bank, kick): có hệ thống, đừng đoán',
    intro:'Đa số người chơi coi cú đi băng là chuyện hên xui: nhắm đại, đánh, rồi hy vọng. Vì vậy họ hiếm khi được thưởng, càng hiếm càng né, nên hễ bị che là coi như mất lượt. Thực tế băng có quy luật: bi vào băng thế nào thì ra thế ấy, lặp đi lặp lại. Việc của bạn là học cách cái bàn phản ứng, đừng đoán.',
    body:[
      {h:'Phân biệt bắn băng và a băng', p:'Bắn băng (bank) là đánh bi mục tiêu vào băng rồi bật vào lỗ. A băng (kick) là cho bi cái đi băng trước rồi mới chạm bi mục tiêu, thường để thoát khi bị che. Hai cú dùng chung nguyên lý phản xạ nhưng khác mục đích: bắn băng để ăn bi, a băng để sống sót và phản đòn.'},
      {h:'Ngừng đoán, bắt đầu quan sát', p:'Đổi câu hỏi trong đầu từ chắc bi đi hướng này sang cái bàn này phản ứng thế nào. Mỗi cú đi băng bạn đánh, kể cả cú trượt, là một mẩu dữ liệu nếu bạn chịu nhìn bi chạy tới lúc dừng và ghi nhớ. Người đoán đánh 1000 cú vẫn đoán; người quan sát sau 50 cú đã có cảm giác.'},
      {h:'Học đường tự nhiên trước, tính xoáy sau', p:'Đánh không xoáy, lực vừa thì góc vào gần bằng góc ra; đó là đường nền để mọi phép tính bám vào, dù chính đường nền ấy cũng không đúng tuyệt đối. (Xem "Băng: góc ra không bằng góc vào".) Chưa nắm đường tự nhiên mà thêm áp phê thì chỉ thêm rối: bạn không biết mình sai vì ngắm hay vì xoáy. Học đường không xoáy cho thuộc rồi mới dùng xoáy để tinh chỉnh.'},
      {h:'Dùng các chấm trên thành bàn làm hệ quy chiếu', p:'Các chấm (diamond) trên thành bàn là hệ toạ độ có sẵn. Một hệ đếm cố định, dù đơn giản, giúp bạn lặp lại được cú đánh và biết mình sai bao nhiêu để chỉnh, khỏi mỗi lần lại nhắm mới từ đầu. (Xem bài tập "Hệ chấm băng" ở tab Rèn luyện.)'},
      {h:'Lực làm đổi góc', p:'Cùng một điểm chạm băng, lực mạnh cho góc ra ngắn hơn (bi bật ra gần vuông hơn) vì băng bị ép lún, lực nhẹ cho góc dài hơn. Vì vậy một cú tính đúng vẫn có thể trượt. Chốt một mức lực chuẩn cho các cú đi băng của bạn và giữ nguyên; đổi lực là đổi cả bài toán.'},
      {h:'Hình dung cả đường đi trước khi cúi', p:'Đừng chỉ ngắm điểm chạm băng đầu tiên. Vẽ trong đầu cả hành trình: bi rời cơ, chạm băng ở đâu, bật ra theo đường nào, chạm bi mục tiêu ở mặt nào. Chỉ thấy đoạn đầu thì phần còn lại là hy vọng. Người giỏi cú băng nhìn thấy cả hành trình của bi cái trước khi đánh.'},
      {h:'Một băng cho thuần rồi mới hai băng', p:'Đừng bắt đầu bằng những cú ba băng hoa mỹ. Một băng, lực chuẩn, không xoáy, tập tới khi đoán trúng đường đều đặn. Cú nhiều băng là nhiều cú một băng nối nhau: sai số ở băng đầu bị nhân lên ở băng sau, nên nền phải sạch trước.'},
      {h:'Mỗi bàn một tính nết: chỉnh lại lúc khởi động', p:'Băng mới nảy khác băng cũ, nỉ nhanh khác nỉ chậm, bàn lạnh khác bàn đã ấm. Lúc khởi động, đánh vài cú đi băng chỉ để đo cái bàn hôm nay, đừng bê nguyên cảm giác từ bàn quen sang. Cơ thủ giỏi luôn dành vài phút thử cái bàn trước khi tin vào nó.'},
      {h:'A băng trước, nhảy bi sau', p:'Cơ nhảy làm nhiều người lười học a băng, và họ mất luôn một vũ khí. Một cú a băng tính kỹ ngoài chạm hợp lệ còn có thể vừa thoát vừa để bi cái ở chỗ đối thủ không xử được. Nhảy bi thường chỉ giải quyết cái trước mắt, a băng giải quyết cả thế trận. (Xem "Đánh thủ" và bài tập "Thoát snooker".)'},
      {h:'Có cú băng ổn định là đổi cả lối chơi', p:'Tin được cú đi băng thì bạn hết sợ bị che, và hết sợ bị che thì bạn dám đánh thủ mạnh tay hơn, dám chọn cú an toàn, bớt liều. Kỹ năng này cứu nhiều hơn vài cú lẻ: nó mở ra cả mảng phòng thủ. (Xem "Khi nào tấn công, khi nào bỏ".)'},
    ]},
  {key:'tac_coldenemy', tag:'Chiến thuật', title:'Làm đối thủ “mất tay”: kiểm soát nhịp và thế trận',
    intro:'Ai chơi lâu cũng biết: tay đối thủ nguội đi khi họ ngồi chờ lâu, và khi ra bàn lại chỉ gặp cú khó. Mất tay là tay nguội, mất nhịp và mất tự tin cùng lúc. Cả chiến thuật này gói trong một câu: giữ họ ngồi ghế, và khi họ ra bàn thì đừng cho cú dễ nào để nóng tay lại. Cách làm này hoàn toàn hợp lệ, khác hẳn tiểu xảo quấy rối.',
    body:[
      {h:'Vì sao đối thủ mất tay', p:'Ngồi ngoài lâu thì ba thứ nguội cùng lúc: cơ (mất cảm giác lực), nhịp (rời khỏi guồng) và đầu (bắt đầu nghĩ ngợi, tự nghi). Ra bàn mà cú đầu tiên đã khó thì cả ba càng tệ. Bạn không cần phá đối thủ, chỉ cần tạo điều kiện để họ tự nguội. (Liên quan "Vào trận chậm, nóng máy muộn".)'},
      {h:'Giữ họ trên ghế càng lâu càng tốt', p:'Chạy loạt dài, dọn gọn: mỗi phút họ ngồi là cơ nguội thêm, nhịp mất thêm. Bạn đang ép họ nếm đúng cái khổ của vào trận chậm, ngay giữa trận. Ưu tiên số một là giành và giữ bàn. Ở chiều ngược lại, khi chính bạn bị giữ trên ghế, cũng có cách để không mất tay. (Xem "Bị giữ trên ghế lâu: không để mình “mất tay” khi vào bàn lại".)'},
      {h:'Đánh thủ để họ không có cú nóng tay', p:'Người nguội tay cần một cú dễ để lấy lại cảm giác, nên đừng biếu cú đó, kể cả khi bạn không ăn được. Bắt họ mở màn bằng cú khó, đi băng hoặc gỡ snooker. Đừng để lại cú mượt nào cho họ khởi động lại. (Xem "Đánh thủ".)'},
      {h:'Giấu bi cái, kéo xa, chừa góc xấu', p:'Lần nào ra bàn họ cũng phải xử thế khó, không có cú trơn để lấy đà, nản chồng lên nản. Giấu bi cái sau bi chắn, kéo bi cái và bi mục tiêu ra xa nhau, để lại góc tệ. Nghĩ từ chỗ họ đứng: họ càng ít thấy đường dễ càng tốt.'},
      {h:'Cắt nhịp khi họ đang nóng', p:'Họ đang chạy liền mấy ván (đang lên tay) thì chủ động bẻ nhịp một cách hợp lệ: đi lại, uống nước, dùng quyền nghỉ, chậm lại làm đủ quy trình trước cú đánh; đừng cuốn theo tốc độ hưng phấn của họ. Một ván sạch của bạn có thể tắt đà của họ. (Xem "Đà và động lượng trận đấu".)'},
      {h:'Áp nhịp của mình lên trận', p:'Chơi đều, chậm, chắc. Người bị ép chơi theo nhịp lạ, nhất là chậm hơn nhịp họ thích, dễ mất cảm giác tay và sốt ruột. Đừng để đối thủ quy định tốc độ; giữ guồng của bạn và buộc họ theo.'},
      {h:'Mặt lạnh, đừng tiếp năng lượng cho họ', p:'Không than khi trượt, không ăn mừng lộ liễu khi ăn. Họ không đọc được bạn, không có gì để máu lên; thấy bạn lạnh và đều, họ tự nghi. Giữ mặt lạnh (poker face) vừa giữ bạn ổn định vừa rút năng lượng của đối phương. (Xem "Mặt lạnh".)'},
      {h:'Ép lỗi để được đặt bi', p:'Ở 9/10 bi, một cú snooker tốt buộc họ đánh trớ, dễ phạm lỗi, và bạn được đặt bi. Bạn vừa có lợi thế thế bàn, vừa khoét thêm bực bội và mất tự tin của họ. Biết luật để tính: có khi ép một cú snooker đáng giá hơn cố công.'},
      {h:'Họ vừa ngồi lâu ra bàn: tấn công ngay', p:'Đúng lúc tay họ nguội nhất, đừng cho thời gian nóng lại: dồn tập trung, chọn cú chắc và dứt điểm gọn. Tận dụng quãng họ còn nguội tay trước khi họ tìm lại cảm giác. (Xem "Dứt điểm: bản năng sát thủ khi đang dẫn".)'},
      {h:'Ranh giới giữa chiến thuật và tiểu xảo', p:'Làm đối thủ mất tay bằng thế bàn, nhịp độ và mặt lạnh là chơi đàng hoàng. Phá đối thủ (sharking) bằng cách cố tình gây tiếng động, đứng chắn tầm mắt, nói đểu là chơi xấu, dễ phản tác dụng và tự đốt tập trung của chính bạn. Hãy thắng bằng kiểm soát ván, đừng thắng bằng quấy rối. (Xem "Đối phó tiểu xảo tâm lý".)'},
    ]},
  {key:'tac_racemgmt', tag:'Chiến thuật', title:'Quản lý trận theo tỉ số (race management)',
    intro:'Một trận có tỉ số, có thể thức (chạm mấy ván, race to), có khúc đầu và khúc cuối, nên các cú trong trận không nặng như nhau. Người quản lý trận tốt chỉnh mức rủi ro theo tình thế: lúc nào chơi chắc, lúc nào chấp nhận liều. Cùng một thế bàn, quyết định đúng đổi theo tỉ số. Tầng chiến thuật này đứng trên từng cú.',
    body:[
      {h:'Cùng thế bàn, khác tỉ số thì khác quyết định', p:'Cú công 60% có nên đánh hay không tuỳ tỉ số. Đang dẫn xa: bỏ, chơi chắc. Đang bị dẫn sát thua: đánh, vì cần đột biến. Trước khi chọn công hay thủ, luôn liếc tỉ số. Chiến thuật gồm cả bàn bi, tỉ số và thể thức. (Nền tảng: "Khi nào tấn công, khi nào bỏ".)'},
      {h:'Đang dẫn: giảm rủi ro, ép đối thủ tự hỏng', p:'Đang dẫn thì ưu thế là của bạn, đừng cho không. Nghiêng về cú chắc và cú thủ, tránh cú % thấp, buộc đối thủ phải liều để đuổi. Người đang dẫn mà thua thường vì nôn nóng khép trận bằng cú mạo hiểm, hiếm khi vì chơi quá chắc. (Xem "Dứt điểm" để chắc mà vẫn không rén.)'},
      {h:'Đang bị dẫn: chọn rủi ro có tính toán', p:'Bị dẫn thì phải chấp nhận cú % thấp hơn để tạo đột biến, nhưng liều phải có tính toán, đừng liều loạn. Chia nhỏ mục tiêu: gỡ một ván trước, đừng đòi gỡ hết ngay. Vẫn đánh thủ khi cần, ép đối thủ (đang căng vì sắp thắng) tự sai. (Xem "Tâm lý khi bị dẫn điểm".)'},
      {h:'Ván bản lề: dồn sức', p:'Các ván không nặng như nhau. Ván gỡ hoà, ván vượt lên, ván hill-hill (hai bên cùng chỉ còn thiếu một ván) là ván bản lề: dồn tập trung và chọn lối chơi kỹ nhất cho những ván đó, chơi tiết kiệm ở ván ít quan trọng. Biết ván nào đáng dồn sức thì bạn còn sức cho lúc quyết định. (Xem "Sức bền tâm lý cho trận dài".)'},
      {h:'Đọc thể thức: chạm dài hay chạm ngắn', p:'Trận chạm ngắn (chạm 3-5): mỗi ván nặng, ít thời gian sửa sai, khởi đầu tốt cực quan trọng, một cú liều hỏng có thể mất trận. Trận chạm dài (chạm 9-11+): kỹ năng và độ ổn định thắng thế, đừng hoảng vì bị dẫn sớm, kiên nhẫn để đẳng cấp lên tiếng. Chỉnh độ liều theo độ dài trận.'},
      {h:'Luật phá ván (winner/loser break)', p:'Ai được phá ván sau ảnh hưởng lớn tới chiến lược. Người thắng ván được phá (winner break) thì một loạt sạch có thể cuốn nhiều ván liền, nên càng phải cắt chuỗi thắng của đối thủ và giữ chuỗi thắng của mình. Người thua được phá hoặc phá luân phiên (loser/alternate break) thì trận cân hơn, yên tâm chơi chắc. Biết luật phá để định mức liều.'},
      {h:'Đừng để một ván đổi cả chiến lược', p:'Thắng một ván đẹp không có nghĩa là lao vào liều; thua một ván xui cũng chẳng phải lý do chuyển sang thủ cả trận. Giữ chiến lược chung theo tỉ số, đừng để cảm xúc của một ván lái cả trận. Chỉnh theo tỉ số là việc của cái đầu tỉnh, đừng để phản ứng nhất thời quyết. (Xem "Chấp nhận may rủi và cú xui".)'},
      {h:'Chốt kế hoạch trước mỗi ván', p:'Một thói quen nhỏ: đầu mỗi ván, tự nhắc một câu về thế trận, ví dụ đang dẫn thì chơi chắc, hill-hill thì tập trung cao nhất, bị dẫn thì tìm một cơ hội đột biến. Đặt ý định theo tỉ số cho từng ván giúp bạn không đánh trôi theo thói quen. Ghi vào Nhật ký những trận mình quản lý tỉ số kém để sửa.'},
    ]},
  {key:'tac_scouting', tag:'Chiến thuật', title:'Đọc và khai thác thói quen đối thủ (scouting)',
    intro:'Bên kia bàn còn có một con người với điểm yếu và thói quen riêng. Người chơi tinh ý quan sát đối thủ và bày thế trận đánh vào chỗ yếu của họ. Biết đẩy đối thủ vào đúng cú họ hay hỏng thì bạn không cần thắng bằng cú hay hơn. Chiến thuật này đánh vào người, bên cạnh đánh vào bi.',
    body:[
      {h:'Quan sát từ lúc chưa tới lượt mình', p:'Lúc ngồi ghế đừng lơ đãng, đó là giờ trinh sát. Xem đối thủ: cú nào họ đánh tự tin, cú nào họ ngập ngừng? Họ điều bi tốt hay hay bỏ vị trí? Phá mạnh hay phá kiểm soát? Đánh thủ có sắc không? Dữ liệu thu được ở vài ván đầu đáng giá bằng nhiều điểm về sau. (Xem "Ghế chờ cũng là một phần của trận" trong "Ngồi chờ tới lượt".)'},
      {h:'Tìm cú yếu của họ', p:'Gần như ai cũng có tử huyệt: cú trô cự ly dài, cú cắt mỏng, đôi bi, bi sát băng, cú lực, hay cú dưới áp lực. Nhận ra một hai cú họ hay hỏng, rồi bày thế buộc họ phải dùng đúng cú đó, nhất là ở ván quan trọng. Đọc đối thủ được dùng trực tiếp nhất ở chỗ này.'},
      {h:'Để lại thế đúng vào điểm yếu', p:'Khi đánh thủ hoặc buông một cú, đừng nghĩ khó chung chung, hãy nghĩ khó với chính họ. Họ kém cú đi băng thì giấu bi để họ phải a băng. Họ yếu lực nhẹ thì để lại cú cần chạm khẽ. Cú thủ nhắm vào tử huyệt cụ thể hiệu quả hơn nhiều cú thủ chung chung. (Xem "Đánh thủ".)'},
      {h:'Đọc trạng thái tâm lý qua dấu hiệu', p:'Thở gấp, siết cơ, đánh vội, liếc tỉ số, than thở là đang căng: chơi chắc, kiên nhẫn ép thêm. Buông vai, thở dài, đánh bất cần là đang nản: siết lối chơi, đừng cho cú xui để họ bám lại. Chỉnh lối chơi theo trạng thái đối thủ ngay trong trận. (Xem "Mặt lạnh".)'},
      {h:'Nhận diện kiểu người chơi', p:'Phân loại nhanh để biết cách trị: người tấn công liều (cho họ ít bàn mở, ép thủ, chờ họ tự hỏng cú khó); người thủ chắc (kiên nhẫn hơn họ, đừng nôn nóng phá thế); người nóng vội (chơi chậm, đều, để họ tự sốt ruột); người dễ mất bình tĩnh, hay tilt (giữ mặt lạnh, đừng cho cớ, chờ họ tự đổ sau một cú hỏng).'},
      {h:'Học đường ra bi của họ', p:'Người chơi nào cũng có gu điều bi riêng: hay đưa bi cái về vùng nào, thích đánh nhóm bi nào trước. Đoán được lối ra bi của họ thì bạn biết họ định làm gì và có khi chặn trước được (để lại thế phá kế hoạch của họ). Quan sát vài ván là thấy khuôn mẫu.'},
      {h:'Đừng để bị đọc ngược lại', p:'Đối thủ cũng đang quan sát bạn. Che tử huyệt của mình: đừng lộ cú mình ngại (giữ nhịp và nét mặt như nhau ở mọi cú), thỉnh thoảng đổi lối để khó đoán, và luyện chính cú yếu của mình ngoài trận để nó thôi là tử huyệt. Người khó đọc buộc đối thủ phải tự phán đoán trong lo lắng.'},
      {h:'Thông tin để quyết định, đừng để khinh địch', p:'Đọc đối thủ là để chọn thế và chiến thuật sắc hơn, đừng để rồi coi thường và lơ là. Người yếu vẫn có cú mạnh, người đang nản vẫn có thể bừng lại. Dùng thông tin một cách lạnh lùng, và vẫn làm đủ quy trình trước từng cú của mình. Quan sát đối thủ bổ trợ cho lối chơi chắc, không thay được nó.'},
    ]},
  {key:'tac_initiative', tag:'Chiến thuật', title:'Quyền chủ động: ai đang điều khiển ván (bài dẫn nhập)',
    intro:'Ở bất kỳ lúc nào trong một ván cũng có một người điều khiển và một người phản ứng. Người điều khiển quyết định ván đi theo hướng nào; người phản ứng chỉ được xử lý cái thế người kia để lại. Quyền chủ động ấy định đoạt trận đấu nhiều hơn cả số cú vào lỗ. Chủ đề này có bốn bài: nhận ra ai đang giữ quyền chủ động, giữ khi đã có, giành lại khi đã mất, và áp nhịp của mình lên trận.',
    body:[
      {h:'Quyền chủ động khác với đang được đánh', p:'Bạn đứng ở bàn mà bi cái bị giấu, cả bàn toàn cú khó thì bạn đang phản ứng, chẳng chủ động gì. Ngược lại, một cú thủ sắc khiến bạn ngồi ghế nhưng đối thủ buộc phải đánh theo kịch bản bạn dựng: quyền chủ động vẫn nằm ở bạn. Thước đo duy nhất là ai đang quyết định ván đi về đâu.'},
      {h:'Ba câu hỏi xác định ai đang giữ', p:'Nhìn thế bàn và tự trả lời: (i) Ai đang có nhiều lựa chọn hơn? (ii) Người kia có buộc phải đánh một cú cụ thể không? (iii) Nếu cả hai đều đánh đúng sức thì ván này nghiêng về ai? Ba câu đó cho câu trả lời nhanh hơn nhìn tỉ số.'},
      {h:'Quyền chủ động chuyển tay liên tục', p:'Quyền chủ động đổi chủ vài lần trong một ván: sau một cú thủ hay, sau một lỗi điều bi, sau một cú phá tốt. Nó thuộc về người vừa ra quyết định đúng gần nhất, chưa chắc là người mạnh hơn. Vì thế mất nó chưa phải bản án, có nó cũng chưa phải giấy bảo đảm. Lần chuyển tay đầu tiên của mọi ván nằm ở cú phá. (Xem "Phá bi: chính xác ở tốc độ cao, không phải sức mạnh".)'},
      {h:'Ba nguồn tạo ra quyền chủ động', p:'(i) Thế bàn: bi cái ở vùng đẹp, đường dọn thông. (ii) Thông tin: bạn biết điểm yếu của đối thủ, họ chưa đọc được bạn. (iii) Nhịp: trận đang chạy ở tốc độ hợp với bạn. Ba thứ này cộng dồn: giữ được cả ba thì đối thủ gần như chỉ còn chống đỡ.'},
      {h:'Người phản ứng luôn tốn nhiều năng lượng hơn', p:'Bên bị động phải tính nhiều hơn, căng hơn, và cú nào của họ cũng mang rủi ro sai. Ép đối thủ ở thế phản ứng suốt vài ván là cách vắt sức họ mà không cần cú nào xuất thần. (Xem "Sức bền tâm lý cho trận dài".)'},
      {h:'Phân biệt với đà và với làm đối thủ mất tay', p:'Đà là chuỗi tâm lý do kết quả gần đây tạo ra; làm đối thủ mất tay là chiến thuật nhắm vào con người bên kia. Quyền chủ động là trạng thái thế trận, đo được ngay trên bàn bất kể ai đang hưng phấn. Bạn có thể đang mất đà mà vẫn nắm chủ động, và ngược lại. (Xem "Đà và động lượng trận đấu" và "Làm đối thủ “mất tay”: kiểm soát nhịp và thế trận".)'},
      {h:'Lỗi hay gặp: đổi quyền chủ động lấy một điểm', p:'Đánh vào một bi dễ nhưng bi cái văng về vùng chết, ăn được điểm rồi đứng nhìn cả bàn bí: bạn vừa đổi quyền chủ động lấy một bi. Trước mỗi cú, ngoài chuyện có vào không, hỏi thêm: cú này để mình giữ hay mất quyền điều khiển ván? (Xem "Chơi cho bi-a tự dễ đi".)'},
      {h:'Tập nhận diện: gọi tên sau mỗi lượt', p:'Trong vài buổi tới, sau mỗi lượt đổi tay hãy nói thầm một chữ: chủ động hay bị động. Chỉ cần gọi tên đã đổi cách bạn chọn cú, vì bạn thôi đánh theo kiểu thấy bi là bắn. Ghi vào Nhật ký ván nào bạn tự trả bàn để tìm khuôn mẫu lặp lại.'},
    ]},
  {key:'tac_keepinit', tag:'Chiến thuật', title:'Giữ quyền chủ động: phần lớn là tự đánh mất, không phải bị giành',
    intro:'Tự thống kê ở bất kỳ buổi nào cũng ra cùng kết quả: bạn mất quyền điều khiển ván ít khi vì đối thủ đánh một cú thiên tài, thường là vì chính bạn để bi cái đi sai vùng, ăn xong một bi rồi hết đường, hoặc đánh một cú mạo hiểm không cần thiết. Giữ chủ động chủ yếu là thôi tự trả bàn.',
    body:[
      {h:'Đếm cho ra: bạn tự trả bàn mấy lần', p:'Buổi tới hãy đếm hai con số: số lần đối thủ giành bàn bằng một cú hay, và số lần bạn tự đưa bàn cho họ (trượt cú dễ, điều bi hỏng, chết cái, phạm lỗi). Gần như chắc chắn con số thứ hai lớn hơn nhiều. Biết vậy thì biết phải sửa ở đâu.'},
      {h:'Bi cái quan trọng hơn bi mục tiêu', p:'Ăn bi mà bi cái nằm sai vùng thì bạn vừa ghi một điểm vừa trả bàn. Người giữ chủ động được lâu nghĩ về chỗ bi cái sẽ tới trước khi nghĩ về lỗ. Ưu tiên đường ngắn, ít băng, lực vừa; mỗi băng thêm là một cơ hội mất kiểm soát. (Xem "Điều bi tối giản".)'},
      {h:'Xử bi vấn đề khi đang chủ động', p:'Cụm bi, bi sát băng, bi kê: phá chúng lúc bi cái còn thuận và bạn còn nhiều lựa chọn. Để dành tới cuối ván là tự hẹn sẵn lúc mất chủ động, đúng khi không còn đường lui. Hãy dùng quyền chủ động vào chỗ khó nhất khi còn dư. (Xem "Bi khó: bi sát băng, bi kê, bi dính".)'},
      {h:'Không cần liều khi đang điều khiển', p:'Đang nắm thế thì cú % thấp nào cũng đắt: được thêm một bi, mất cả quyền điều khiển. Đang chủ động thì mặc định chọn phương án chắc; chỉ liều khi đang ở thế phản ứng và cần đột biến. Mức rủi ro phải theo trạng thái thế trận, đừng theo cảm hứng. (Xem "Khi nào tấn công, khi nào bỏ".)'},
      {h:'Luôn có đường lui cho cú tiếp', p:'Trước khi bắn, biết trước mình sẽ làm gì nếu bi cái ra hơi lệch. Người có kế hoạch B điều bi sai vài phân thì chuyển sang phương án hai, vẫn giữ chủ động. Người không có thì một sai số nhỏ là mất luôn cả ván. (Xem "Kế hoạch B: khi điều bi lệch".)'},
      {h:'Giữ khoảng cách an toàn với lỗi phạm', p:'Chết cái, không chạm bi hợp lệ, đẩy cơ: mỗi lỗi là cho đối thủ đặt bi, tức biếu trọn quyền chủ động, mất nhiều hơn một lượt. Thế bàn có rủi ro phạm lỗi thì hạ tham vọng một bậc, đánh cú an toàn hơn, đừng cố ăn.'},
      {h:'Cú hai đường: giữ chủ động cả khi trượt', p:'Cú vừa có cơ hội ăn vừa để lại thế xấu cho đối thủ nếu hỏng là công cụ giữ chủ động tốt nhất. Chọn được cú như vậy thì quyền điều khiển của bạn không còn phụ thuộc hết vào chuyện bi có rơi lỗ hay không. Tìm cú hai đường trước khi tìm cú đẹp.'},
      {h:'Dứt điểm gọn khi cửa đang mở', p:'Quyền chủ động không giữ được mãi, cơ hội nào rồi cũng hết. Đang có bàn đẹp thì dọn dứt khoát, đừng đủng đỉnh chờ cú ngon hơn. Càng kéo dài một lượt bằng những cú không cần thiết, khả năng bạn tự vấp càng cao. (Xem "Dứt điểm: bản năng sát thủ khi đang dẫn".)'},
    ]},
  {key:'tac_regain', tag:'Chiến thuật', title:'Giành lại quyền chủ động khi đã mất',
    intro:'Mất chủ động là chuyện bình thường, trận nào cũng xảy ra vài lần. Trận hỏng vì phản xạ sai ngay sau đó: cố đánh như thể mình vẫn đang điều khiển. Giành lại là một quy trình có thứ tự, đâu cần cú xuất thần.',
    body:[
      {h:'Bước 0: thừa nhận mình đang bị động', p:'Lỗi đắt nhất là không chịu nhận. Bi cái bị giấu, bàn bí mà vẫn bắn một cú công cầu may vì không muốn chịu thua thế, thế là một lượt xấu thành mất luôn ván. Nhận ra mình đang phản ứng thì mới chọn đúng công cụ.'},
      {h:'Mục tiêu đổi từ ghi điểm sang mở khoá', p:'Ở thế bị động, cú đúng thường là cú gỡ nút: phá cụm, đưa bi cái về vùng có lựa chọn, hoặc trả lại thế khó; cú ăn bi đứng sau. Một lượt không ghi điểm nào nhưng lấy lại quyền điều khiển đáng giá hơn một bi ăn được rồi lại bí.'},
      {h:'Đánh thủ là đường ngắn nhất để đảo chiều', p:'Thiếu cú vừa dễ vào vừa để lại thế tốt thì đánh thủ. Một cú thủ hay chuyển bạn từ người phản ứng thành người ra đề; giờ đối thủ mới là bên phải xử lý. Đổi chiều kiểu này nhanh nhất mà không cần cú khó nào. (Xem "Đánh thủ".)'},
      {h:'Ép lỗi để được đặt bi', p:'Được đặt bi là quyền chủ động ở dạng đậm đặc nhất: bạn đặt bi cái ở đâu tuỳ ý và dựng lại cả ván. Một cú snooker tốt buộc đối thủ đánh trớ, và tỉ lệ họ phạm lỗi cao hơn nhiều so với việc bạn tự đánh vào một cú khó. Có khi ép snooker đáng giá hơn cố công. (Xem "Bắn băng và a băng".)'},
      {h:'Đừng đòi lấy lại tất cả trong một cú', p:'Bị dồn thì phản xạ là muốn gỡ trọn ngay lập tức, và chính cú liều đó làm mất nốt phần còn lại. Chia nhỏ: lượt này chỉ cần không biếu gì thêm, lượt sau mới tính chuyện đảo chiều. Giành lại chủ động thường mất hai tới ba lượt, hiếm khi chỉ một. (Xem "Tâm lý khi bị dẫn điểm".)'},
      {h:'Chờ đúng lúc đối thủ sai', p:'Người đang chủ động cũng phải giữ nó, và họ sẽ hụt ở đâu đó. Kiên nhẫn giữ thế, đừng cho họ cú dễ nào; lúc họ điều bi lệch là cơ hội của bạn. Người biết chờ thường lấy lại chủ động mà không tốn cú khó nào.'},
      {h:'Bẻ nhịp trước khi bẻ thế bàn', p:'Đang bị cuốn theo tốc độ của đối thủ thì chậm lại trước đã: làm đủ quy trình trước cú đánh, thở, đứng đọc bàn lâu hơn một nhịp. Rất nhiều pha mất chủ động bắt đầu từ việc bạn đánh nhanh hơn mức của mình. (Xem "Nhịp trận: áp guồng của mình, đừng đánh theo guồng người khác".)'},
      {h:'Lượt then chốt: ngay sau khi vừa gỡ được', p:'Lượt đầu tiên sau khi vừa lấy lại bàn là lúc thế trận mong manh nhất: dễ vui rồi bắn ẩu và trả lại ngay. Ván vừa đảo chiều thì chọn cú chắc nhất, dọn có thứ tự, giữ chắc quyền chủ động bằng một lượt sạch trước khi tính chuyện lớn hơn.'},
    ]},
  {key:'tac_tempo', tag:'Chiến thuật', title:'Nhịp trận: áp guồng của mình, đừng đánh theo guồng người khác',
    intro:'Mỗi người có một tốc độ chơi hợp nhất: nhanh hơn thì bỏ bước và ẩu, chậm hơn thì nghĩ nhiều và cứng tay. Đối thủ nào cũng mang guồng riêng vào trận, và bạn không tự giữ guồng thì sẽ bị kéo theo guồng của họ. Nhịp là phần ít ai để ý nhất của quyền chủ động, mà lại tác động lên từng cú.',
    body:[
      {h:'Nhịp bị kéo theo cả hai chiều', p:'Gặp người đánh nhanh, bạn sốt ruột đánh nhanh theo và bắt đầu cắt bớt quy trình. Gặp người đánh rất chậm, bạn nguội tay, mất tập trung, rồi ra bàn với cái đầu đã trôi đi đâu mất. Chiều nào cũng làm phong độ tụt, và chiều nào cũng xảy ra mà bạn không nhận ra.'},
      {h:'Biết con số của mình', p:'Đo một lần cho biết: một cú bình thường bạn mất bao nhiêu giây từ lúc bắt đầu đọc bàn tới lúc bắn, và nhấp cơ mấy lần trước khi ra cơ. Có con số rồi thì giữa trận bạn nhận ra ngay mình đang lệch guồng, khỏi chỉ thấy mơ hồ hôm nay đánh hơi lạ. (Xem "Quy trình vào cú".)'},
      {h:'Dấu hiệu đang bị kéo nhịp', p:'Cúi xuống mà chưa quyết xong lực; bỏ bước đứng nhìn bàn; nhấp cơ ít lần hơn thường lệ; hoặc ngược lại, đứng quá lâu tới mức nghĩ ra thêm ba phương án rồi phân vân. Thấy một trong các dấu hiệu này thì ngay lượt sau phải kéo về guồng cũ.'},
      {h:'Cách kéo về guồng của mình', p:'Không cần làm gì to tát: đứng dậy khỏi bàn, thở ra một hơi dài, làm lại đủ trình tự từ bước đầu, nhấp cơ đúng số lần quen thuộc. Quy trình trước cú đánh (routine) giữ nhịp cho bạn, để những lúc như thế này bạn có chỗ bám. (Xem "Lời tự nhủ và từ khoá neo".)'},
      {h:'Nhịp giữa các lượt cũng phải quản', p:'Phần lớn thời gian một trận là lúc bạn ngồi ghế. Ngồi nói chuyện, lướt điện thoại, hoặc dán mắt vào từng cú của đối thủ với cảm xúc dâng lên đều làm bạn ra bàn với nhịp sai. Thói quen cố định lúc ngồi chờ quan trọng ngang quy trình ở bàn. (Xem "Ngồi chờ tới lượt".)'},
      {h:'Áp nhịp là chiến thuật hợp lệ', p:'Chơi đều và chắc theo tốc độ của mình, dùng quyền nghỉ khi có, đứng dậy uống nước giữa ván: tất cả đều hợp lệ và đều buộc đối thủ phải chơi trong guồng của bạn. Câu giờ hay quấy rối thì khác hẳn, đó là chơi xấu và còn tự đốt tập trung của chính bạn. (Xem "Đối phó tiểu xảo tâm lý".)'},
      {h:'Đổi nhịp có chủ đích ở ván bản lề', p:'Ở ván quyết định, chủ động chậm lại một bậc: thêm một nhịp thở, đọc bàn kỹ hơn, xác nhận lại lực trước khi cúi. Bạn vẫn giữ guồng, chỉ là chọn guồng theo quyết định có trước, đừng để không khí trận quyết thay. (Xem "Quản lý trận theo tỉ số".)'},
      {h:'Nhịp ổn định nuôi độ ổn định', p:'Cùng một cú đánh ở hai nhịp khác nhau cho hai kết quả khác nhau. Vì thế giữ guồng đều là một trong những cách rẻ nhất để phong độ bớt lên xuống: không cần thêm kỹ năng nào, chỉ cần thôi để người khác quy định tốc độ của mình. (Xem mục Độ ổn định & phong độ đều.)'},
    ]},
  {key:'tec_intro', tag:'Kỹ thuật', title:'Điều bi chính xác: bản đồ toàn bộ các yếu tố (bài dẫn nhập)',
    intro:'Mục Tư duy và chiến thuật trả lời câu hỏi nên đưa bi cái đi đâu. Mục này trả lời câu khó hơn: vì sao bi cái không tới đúng chỗ mình định. Điều bi chính xác là một chuỗi khoảng 12 yếu tố nối tiếp nhau. Hỏng bất kỳ khâu nào thì bi cái cũng lệch, và phần lớn người chơi cả đời không biết khâu nào của mình đang hỏng. Bài này vẽ cả chuỗi; mỗi mục dưới đây có một bài riêng để đọc sâu.',
    body:[
      {h:'Chuỗi nhân quả từ ý định tới chỗ bi cái dừng', p:'Ý định (muốn bi cái về đâu) → chọn đường và lực → tư thế và đường ngắm → cầu tay giữ hướng → cú vung đưa đầu cơ đi thẳng → đầu cơ chạm đúng điểm định chạm → bi cái rời đi (có squirt) → bi cái cong trên đường đi (swerve) → bi cái chạm bi mục tiêu (có throw) → bi cái chạy theo tiếp tuyến hoặc góc tự nhiên → ma sát nỉ làm xoáy tắt dần → chạm băng (góc đổi theo lực và xoáy) → dừng. Tổng cộng mười hai khâu. Người giỏi không yếu ở khâu nào; người trung bình thường hỏng cố định ở 2-3 khâu mà không biết là khâu nào.'},
      {h:'Hai loại sai: sai hệ thống và sai ngẫu nhiên', p:'Sai hệ thống là lệch cùng một hướng, lặp đi lặp lại, ví dụ luôn thiếu bi cái về bên phải, luôn non lực. Loại này sửa được bằng hiệu chỉnh, và sửa xong là lên trình ngay. Sai ngẫu nhiên là lúc lệch trái lúc lệch phải, dấu hiệu cú vung chưa ổn định; loại này không bù trừ được, phải rèn lại nền. Việc đầu tiên của người muốn lên trình là phân biệt mình đang mắc loại nào, vì bù trừ cho một cú vung loạn là vô ích.'},
      {h:'Yếu tố bạn kiểm soát được và yếu tố bạn chỉ chịu đựng', p:'Kiểm soát được: tư thế, cầu tay, tay cầm, cú vung, điểm chạm đầu cơ, lực, độ chếch cơ, chất lượng đầu cơ và lơ. Chỉ chịu đựng được: nỉ hôm nay, độ ẩm, độ nảy băng, bi sạch hay bẩn, bi dính bất chợt. Hãy dồn 90% thời gian tập vào nhóm kiểm soát được; với nhóm còn lại, chỉ cần biết đủ để đọc bàn và bù trừ trong 5 phút khởi động.'},
      {h:'Sửa theo thứ tự ưu tiên, đừng sửa lung tung', p:'Sửa theo đúng thứ tự này, vì khâu sau vô nghĩa khi khâu trước còn hỏng: (i) cú vung thẳng và mượt · (ii) điểm chạm đầu cơ chính xác · (iii) cảm giác lực · (iv) hiểu squirt và swerve của cây cơ mình đang dùng · (v) hiểu throw · (vi) đọc bàn hôm nay. Rất nhiều người nhảy thẳng vào mục (iv), mua cơ chống lệch trong khi mục (i) còn chưa xong, thế là tiền mất mà bi cái vẫn đi lung tung.'},
      {h:'Ba thủ phạm làm lệch đường ngắm', p:'Ba hiện tượng vật lý làm bi đi khác hẳn đường hình học bạn ngắm, và người không biết chúng tồn tại thì không nhìn thấy cả ba: squirt (bi cái rời đi lệch hướng cơ), swerve (bi cái cong lại trên đường đi), throw (bi mục tiêu bị ma sát kéo khỏi đường nối tâm). Không bù trừ ba thứ này thì trình độ của bạn chạm trần, dù tập bao nhiêu giờ. Người chơi có trình khác người chơi phong trào rõ nhất ở chỗ này.'},
      {h:'Vì sao xoáy ngang đắt hơn bạn nghĩ', p:'Đánh tâm bi thì bạn chỉ phải lo đúng một biến: lực. Thêm áp phê là mở thêm ba biến cùng lúc (squirt, swerve, throw thay đổi), cộng thêm băng phản xạ khác đi. Lời khuyên “điều bi tối giản” ở mục Chiến thuật dựa trên đúng phép tính sai số này, nên đây không phải lời khuyên cho người lười. Xoáy ngang phải là lựa chọn có chủ đích, đừng để thành phản xạ.'},
      {h:'Nguyên tắc gốc: giảm số biến trước, tăng độ chuẩn sau', p:'Có hai đường lên trình. Đường một: tập cho chuẩn tới mức xử được cú nhiều biến. Đường hai: chọn phương án ít biến để cú nào cũng dễ. Người giỏi đi cả hai, nhưng đi đường hai trước vì đường này cho kết quả ngay, không phải chờ tay lên. Mỗi lần bỏ được một biến (bớt một băng, bớt áp phê, giảm lực), bạn tăng tỉ lệ thành công mà không cần giỏi hơn chút nào.'},
      {h:'Kiểm soát được nghĩa là lặp lại được', p:'Đánh trúng một cú trô ba băng đẹp không chứng minh gì cả. Thước đo duy nhất của điều bi là độ lặp lại: cùng cú đó, đánh 10 lần thì bao nhiêu lần bi cái vào vùng. Người chơi hay tự đánh giá mình bằng cú hay nhất từng đánh; huấn luyện viên đánh giá bằng cú tệ nhất trong 10 cú. Muốn lên đẳng cấp thế giới, hãy đo mình bằng thước thứ hai.'},
      {h:'Cách dùng mục này', p:'Đừng đọc một lượt rồi thôi. Hãy đọc bài “Bi cái không tới đúng chỗ: truy lỗi ở đâu” để tìm ra 2-3 khâu đang yếu của riêng bạn, rồi chỉ đọc sâu đúng những bài đó và tập theo bài “Tự hiệu chỉnh: đo sai số của chính bạn”. Đọc hết 21 bài mà không đo gì thì kiến thức chỉ nằm trong đầu, chưa vào tới tay. Dùng tab Ôn luyện để giữ kiến thức, tab Nhật ký để ghi số đo.'},
    ]},
  {key:'tec_stroke', tag:'Kỹ thuật', title:'Cú vung thẳng: thứ quyết định mọi thứ phía sau',
    intro:'Nếu chỉ được sửa một thứ để điều bi chính xác hơn, hãy sửa cú vung thẳng. Lý do đơn giản tới mức phũ phàng: mọi kiến thức về squirt, throw, góc tự nhiên đều giả định đầu cơ đi thẳng và chạm đúng chỗ bạn định chạm. Cú vung lệch làm toàn bộ phần còn lại vô nghĩa, vì bạn đang bù trừ cho một sai số đổi khác ở mỗi cú.',
    body:[
      {h:'Vì sao cú vung lệch phá hỏng tất cả', p:'Đầu cơ đi chệch đường ngắm dù chỉ một hai milimet là điểm chạm trên bi cái đổi, kéo theo lượng xoáy đổi, hướng bi cái đổi, cả throw lên bi mục tiêu cũng đổi. Tệ hơn, lệch lúc trái lúc phải nên bạn không học được gì từ kết quả: cùng một cách ngắm mà lúc vào lúc trượt, thế là bạn liên tục sửa cách ngắm trong khi lỗi nằm ở cú vung. Rất nhiều người chơi mắc kẹt nhiều năm ở đúng vòng luẩn quẩn này.'},
      {h:'Cú vung thẳng là thẳng theo nghĩa nào', p:'Cơ trông thẳng chưa đủ. Thẳng nghĩa là đầu cơ di chuyển trên một đường thẳng duy nhất, cùng phương với đường ngắm, suốt hành trình từ lúc lùi cơ tới lúc đưa cơ hết. Ba lỗi phá đường thẳng này: cổ tay xoay khi vung, khuỷu tay dạt ra hoặc ép vào thân, và vai cử động trong khi lẽ ra chỉ cẳng tay đung đưa. Cẳng tay phải đung đưa như quả lắc quanh khuỷu, phần còn lại của cơ thể đứng yên.'},
      {h:'Khuỷu tay là bản lề, vai không tham gia', p:'Trong cú vung chuẩn, chỉ khớp khuỷu mở và đóng; cánh tay trên và vai giữ nguyên vị trí cho tới khi đầu cơ đã chạm bi. Vai tham gia là dấu hiệu bạn đang cố tạo lực bằng thân người, nên đầu cơ đi theo cung tròn, lệch khỏi đường thẳng, và điểm chạm bị đẩy lệch xuống hoặc lệch lên. Muốn lực lớn hơn thì tăng biên độ lùi cơ, đừng huy động vai.'},
      {h:'Điểm chạm bi phải nằm ở đáy quả lắc', p:'Cẳng tay đung đưa quanh khuỷu nên đầu cơ thực chất đi theo một cung rất nhẹ, phẳng nhất ở đáy cung. Muốn đầu cơ đi thẳng đúng lúc chạm bi, hãy chỉnh sao cho khi cơ vừa chạm bi cái thì cẳng tay đang thẳng đứng, tức điểm chạm rơi vào đáy cung. Đặt tay cầm quá xa hoặc quá gần thân thì điểm chạm rơi vào đoạn cong, đầu cơ đang đi lên hoặc đi xuống lúc chạm bi. Lỗi này âm thầm mà rất phổ biến.'},
      {h:'Lùi cơ chậm, đổi chiều mượt', p:'Phần lớn cú vung hỏng ngay ở nhịp lùi: lùi nhanh và giật thì cơ thể phải phanh gấp, và cú phanh gấp đó luôn kèm một cử động ngang nhỏ. Hãy lùi cơ chậm hơn nhịp đẩy tới, dừng một khoảnh khắc gần như không thấy ở điểm cuối, rồi mới tăng tốc. Nhịp lùi chậm, dừng, tăng tốc mượt có ở gần như mọi cơ thủ đỉnh, bất kể môn bi-a nào. (Xem "Cú vung kiểu snooker: kéo chậm, nắm lỏng, giữ yên sau cú".)'},
      {h:'Tăng tốc xuyên qua bi, đừng đạt đỉnh trước bi', p:'Lúc chạm bi, cú vung phải còn đang tăng tốc hoặc ít nhất giữ tốc độ. Người giảm tốc trước khi chạm bi (một dạng sợ cú) làm lực yếu đi bất thường và đầu cơ dễ dạt. Cảm giác đúng là bạn nhắm tới một điểm phía sau bi cái, đừng nhắm vào bề mặt bi cái. Cũng vì thế mà đưa cơ tốt và điều bi tốt luôn đi cùng nhau.'},
      {h:'Bài kiểm tra đường thẳng số 1: cú thẳng dài đứng bi', p:'Đặt bi cái và bi mục tiêu thẳng hàng với một lỗ, cách nhau khoảng một mét. Đánh tâm bi lực vừa, đủ để bi mục tiêu vào lỗ. Cú vung thẳng thì bi cái phải dừng gần như đứng yên tại chỗ, không xê dịch sang trái hay phải. Bi cái nhảy sang một bên nghĩa là bạn chạm lệch tâm, và lệch về bên nào thì cú vung của bạn đang trôi về bên đó. Bài đo này tốt nhất, làm được ngay, không cần dụng cụ.'},
      {h:'Bài kiểm tra đường thẳng số 2: đánh dọc theo mép băng', p:'Đặt bi cái sát băng dọc, đánh dọc theo băng hết chiều dài bàn, không có bi mục tiêu, để bi cái đi và về. Cú vung thẳng thì bi cái chạy men băng và về gần chỗ cũ mà không chạm băng dọc lần nào, hoặc chạm rất nhẹ. Bi cái dạt vào băng hay dạt ra ngoài đều cho thấy đầu cơ đi chéo. Bài này khắt khe vì băng dọc là một đường thẳng chuẩn để đối chiếu, bạn không tự lừa mình được.'},
      {h:'Quay phim từ phía sau: không cách nào thay thế được', p:'Cảm giác chủ quan về cú vung của bạn gần như luôn sai; ai cũng nghĩ mình vung thẳng. Đặt điện thoại ngay sau đường ngắm, ngang tầm cơ, quay 10 cú rồi xem chậm. Trong bi-a, đây là công cụ rẻ nhất và phũ phàng nhất: trong 30 giây, bạn thấy thứ mà mình có thể tự lừa suốt nhiều năm. Người chơi nghiêm túc quay lại cú vung của mình định kỳ, đâu chỉ một lần.'},
      {h:'Ổn định trước, mạnh sau', p:'Đừng tập cú vung ở lực mạnh. Rèn đường thẳng ở lực nhẹ và vừa cho tới khi bi cái đứng yên đều đặn trong bài kiểm tra số 1, rồi mới tăng lực từng nấc và kiểm lại. Tăng lực khi chưa có đường thẳng là tập cho thành thục cái sai, mà cái sai đã thành thục thì gỡ tốn gấp nhiều lần thời gian so với học mới từ đầu.'},
    ]},
  {key:'tec_stance', tag:'Kỹ thuật', title:'Tư thế và đường thẳng cơ thể: nền móng không ai nhìn thấy',
    intro:'Cú vung thẳng không mọc ra được từ một tư thế lệch. Thân người lệch khỏi đường ngắm thì muốn đưa đầu cơ đi thẳng, bạn buộc phải bù bằng cơ bắp ở từng cú. Bù bằng cơ bắp thì không bao giờ lặp lại được. Tư thế đúng là tư thế mà cú vung tự đi thẳng, bạn không cần cố.',
    body:[
      {h:'Nguyên tắc gốc: cơ thể phải để cú vung thẳng xảy ra tự nhiên', p:'Chỉ có một tiêu chí để đánh giá tư thế: ở tư thế đó, khi bạn thả lỏng và để cẳng tay đung đưa, đầu cơ có tự đi theo đường ngắm không? Có thì tư thế đúng, dù trông khác người. Phải gồng giữ cho cơ đi thẳng thì tư thế sai, dù trông rất giống trong sách. Cũng vì vậy mà không có một tư thế chuẩn chung cho mọi người: chiều cao, độ dài tay, độ mềm hông của mỗi người đều khác.'},
      {h:'Ba điểm phải nằm trên một mặt phẳng', p:'Mắt dẫn, cây cơ và đường ngắm phải cùng nằm trong một mặt phẳng thẳng đứng. Đầu lệch sang bên so với cây cơ thì bạn nhìn đường ngắm ở một góc chéo, và não tự chỉnh lại hình ảnh đó, nên bạn ngắm sai đều đặn mà không hề biết. Rất nhiều lỗi tưởng là lỗi ngắm thật ra là lỗi đặt đầu.'},
      {h:'Tìm mắt dẫn của bạn', p:'Mở cả hai mắt, giơ ngón tay che một vật ở xa, rồi nhắm lần lượt từng mắt. Mắt nào vẫn thấy ngón tay đứng yên trên vật đó là mắt dẫn. Cây cơ nên đi qua vùng dưới mắt dẫn; đừng mặc định đặt cơ giữa hai mắt hay dưới cằm. Đặt sai vị trí đầu là một sai số hệ thống, làm bạn luôn lệch về cùng một phía, và cũng thuộc loại dễ sửa nhất mà kết quả thấy rõ nhất.'},
      {h:'Chân trụ và điểm tựa ba chân', p:'Ở tư thế cúi, cơ thể phải tựa vững trên ba điểm: hai chân và cầu tay. Bị đẩy nhẹ mà mất thăng bằng là tư thế chưa đủ vững, và bạn sẽ dùng cơ bắp để giữ mình, cẳng tay hết vung tự do được. Kiểm tra nhanh: vào tư thế rồi nhấc nhẹ tay cầm ra khỏi cơ; vẫn đứng yên thoải mái là tư thế ổn.'},
      {h:'Độ cúi: thấp chưa chắc đã tốt hơn', p:'Cúi thấp thì nhìn dọc thân cơ rõ hơn, nhưng đòi hỏi hông và lưng mềm; cúi thấp quá sức chịu thì cơ căng, run và mỏi nhanh trong trận dài. Hãy chọn độ cúi thấp nhất mà bạn còn giữ được thoải mái trong hai tiếng, đừng lấy độ cúi thấp nhất bạn làm được trong một cú. Nhiều người bắt chước hình ảnh nhà nghề rồi tự làm hỏng thể trạng của mình ở đúng chỗ này.'},
      {h:'Chân sau duỗi, chân trước hơi chùng', p:'Khuôn phổ biến và ổn định: chân cùng bên tay cầm cơ duỗi thẳng làm trụ, bàn chân xoay ra ngoài; chân còn lại bước tới trước, hơi chùng gối để hạ thân. Trọng tâm dồn nhiều hơn về chân trụ. Cách đứng này khoá phần hông lại nên thân trên khó xoay khi vung, đúng điều bạn cần.'},
      {h:'Vào tư thế từ đường ngắm, đừng ngắm sau khi đã cúi', p:'Trình tự đúng: đứng thẳng phía sau bi, xác định đường ngắm khi tầm nhìn còn rộng, đặt chân theo đường đó, rồi mới hạ thân xuống dọc theo đường ngắm. Trình tự sai mà rất phổ biến là cúi xuống trước rồi mới xoay người tìm đường ngắm; lúc đó bạn buộc phải vặn thân, và thân đã vặn thì cú vung không thể thẳng. Đứng dậy làm lại từ đầu rẻ hơn nhiều so với cố cứu một tư thế đã vào sai.'},
      {h:'Đầu phải đứng yên tuyệt đối cho tới khi bi đã đi', p:'Ngóc đầu lên sớm để xem kết quả là lỗi phổ biến nhất trong mọi môn thể thao có ngắm. Đầu nhấc lên kéo theo vai, vai kéo theo cánh tay, và đầu cơ dạt đúng vào khoảnh khắc chạm bi. Quy tắc: giữ nguyên đầu và tư thế cho tới khi bi cái đã đi được ít nhất một đoạn, đủ lâu để nghe tiếng bi chạm nhau rồi mới ngước lên. Thói quen này còn có lợi về tâm lý vì nó giữ bạn khỏi cầu nguyện giữa cú.'},
      {h:'Tư thế phải lặp lại được, kể cả khi mệt', p:'Tư thế đúng là tư thế bạn vào được y hệt ở ván thứ nhất và ván thứ ba mươi. Hãy chọn vài mốc đơn giản để tự dựng lại: vị trí bàn chân trước so với đường ngắm, khoảng cách cằm tới cơ, độ dài cầu tay. Khi thấy tay đang trôi, ba mốc đó là danh sách để bạn soát lại. Xem thêm bài "Vào trận chậm" và "Giữ sức khi đánh giải cả ngày" ở các mục khác.'},
    ]},
  {key:'tec_bridge', tag:'Kỹ thuật', title:'Cầu tay: điểm tựa quyết định độ chính xác từng milimet',
    intro:'Trong khoảnh khắc chạm bi, chỉ có cầu tay giữ đầu cơ đúng độ cao và đúng đường. Cầu tay lỏng lẻo biến mọi kiến thức về điểm chạm thành lý thuyết suông: bạn định chạm thấp 4mm, cây cơ tự nhún lên 2mm, và bi cái làm một chuyện khác hẳn. Cầu tay là bộ phận rẻ nhất để cải thiện mà lại bị xem nhẹ nhiều nhất.',
    body:[
      {h:'Việc của cầu tay: khoá độ cao và khoá hướng', p:'Cầu tay có đúng hai nhiệm vụ. Một, giữ đầu cơ ở đúng độ cao bạn chọn; độ cao này quyết định bạn đánh cao, tâm hay thấp, tức quyết định đánh theo hay đánh trô. Hai, giữ đầu cơ đi đúng một đường; đường này quyết định bạn có dính áp phê ngoài ý muốn hay không. Cầu tay không tạo lực, không tạo xoáy; việc duy nhất của nó là đứng yên trong lúc cú vung diễn ra.'},
      {h:'Cầu tay phải chết cứng cho tới khi bi đã đi', p:'Lỗi nặng nhất là nhấc hoặc nhún cầu tay ngay khi vung tới, thường do phản xạ né hoặc do nôn nóng nhìn kết quả. Cầu tay nhích lên vài milimet đúng lúc chạm bi biến cú trô thành cú đứng bi, biến cú đứng bi thành cú theo. Nếu bạn hay bị trô mà bi không về, hãy nghi cầu tay trước khi nghi kỹ thuật trô. Sau khi bi cái đã chạy, ngón tay phải còn ở nguyên chỗ cũ.'},
      {h:'Độ dài cầu tay: dài cho lực, ngắn cho chuẩn', p:'Khoảng cách từ cầu tay tới bi cái quyết định biên độ vung và mức dung sai. Cầu ngắn (khoảng 15-20cm) cho kiểm soát cao, ít lệch, hợp cú nhẹ và cú quan trọng. Cầu dài cho biên độ lớn và lực mạnh nhưng khuếch đại mọi sai lệch của cú vung. Cách làm thực dụng: dùng cầu ngắn làm mặc định, chỉ kéo dài khi thật sự cần lực. Nhiều người đánh cầu quá dài suốt ngày rồi tự hỏi vì sao mình thiếu ổn định.'},
      {h:'Độ dài cầu tay còn liên quan tới bù squirt', p:'Độ dài cầu tay còn một lý do kỹ thuật sâu hơn: mỗi cây cơ có một “chiều dài chốt xoay tự nhiên”, và khi cầu tay của bạn dài đúng bằng chiều dài đó thì kỹ thuật xoay tay sau để tạo áp phê sẽ tự bù được độ lệch bi cái. Kỹ thuật BHE dựa trên nền này. Ai định dùng áp phê nghiêm túc thì phải biết con số này của cây cơ mình. (Xem "Bù trừ độ lệch".)'},
      {h:'Cầu tay đóng và cầu tay mở', p:'Cầu mở (cơ nằm trong rãnh giữa ngón cái và ngón trỏ) cho tầm nhìn tốt hơn, dễ vào, hợp phần lớn cú và hợp người mới. Cầu đóng (ngón trỏ vòng qua thân cơ) khoá cơ theo mọi hướng, an toàn hơn ở cú mạnh và cú phá, nhưng che tầm nhìn một chút. Không loại nào hơn hẳn; bạn bắt buộc phải thạo cả hai, vì có những thế bàn chỉ dùng được một loại.'},
      {h:'Ba ngón sau phải bám mặt bàn', p:'Cầu tay vững nhờ diện tiếp xúc, gồng không giúp được. Xoè các ngón ra, ấn nhẹ đầu ngón xuống mặt nỉ để tạo chân đế rộng, cổ tay hơi hạ. Cầu tay chỉ chạm bàn bằng vài đầu ngón chụm lại là cầu tay chông chênh, và sẽ trôi đúng vào lúc bạn cần nó nhất: ở cú mạnh.'},
      {h:'Cầu tay cho các thế khó là kỹ năng riêng phải tập', p:'Bi cái sát băng, bi cái nằm sau bi khác, phải với xa: mỗi tình huống có một dạng cầu tay riêng, như cầu trên băng, cầu ngón dựng cao, cầu có gác cơ. Người chơi phong trào thường chỉ thạo một dạng cầu, gặp thế khó là đánh bằng hy vọng. Các thế đó xuất hiện liên tục, nên dành hẳn buổi tập cho các dạng cầu tay khó là một trong những khoản đầu tư có lãi nhất.'},
      {h:'Cơ phải trượt tự do, không được ma sát', p:'Cây cơ bị kẹt hoặc rít khi trượt qua cầu tay thì lực không đều và hướng bị nhiễu. Tay ẩm mồ hôi là nguyên nhân thường gặp nhất: lau tay, dùng găng hoặc bột trượt khi cần. Rất nhiều cú tự dưng đi sai trong trận dài chỉ do tay ướt dần lên. Lỗi này xảy ra hằng ngày mà gần như không ai nghĩ tới.'},
      {h:'Kiểm tra cầu tay bằng cú trô cực thấp', p:'Bài đo: đặt bi cái cách bi mục tiêu khoảng nửa mét, đánh thật thấp để trô bi về. Cầu tay không vững hoặc bị nhún thì cú trô yếu hơn nhiều so với ý định, hoặc bi cái đứng lại. Cầu tay vững hơn thường cho kết quả ngay ở bài này, và đó là bằng chứng trực tiếp khoảng cách từ ý định tới kết quả của bạn vừa ngắn lại.'},
    ]},
  {key:'tec_grip', tag:'Kỹ thuật', title:'Tay cầm cơ: nắm càng chặt, bi cái càng lệch',
    intro:'Lực truyền vào cây cơ qua tay cầm, nhưng nghịch lý là tay cầm làm việc đó tốt nhất khi can thiệp ít nhất. Gần như mọi lỗi nghiêm trọng ở tay cầm đều chung một nguyên nhân: nắm quá chặt. Nắm chặt thì mọi rung động và mọi động tác thừa của bàn tay truyền thẳng vào đầu cơ, đúng lúc bạn cần đầu cơ bám sát đường ngắm nhất.',
    body:[
      {h:'Nắm lỏng như cầm con chim', p:'Chuẩn kinh điển: đủ chặt để cây cơ không rơi, đủ lỏng để không ép cơ. Lực nắm nên ở mức thấp, và quan trọng hơn là giữ nguyên suốt cú. Nhiều người nắm lỏng lúc chuẩn bị rồi siết chặt đúng khoảnh khắc vung tới. Kiểu này tệ nhất, vì cú siết vừa làm lệch hướng vừa làm lực nhảy vọt ngoài kiểm soát.'},
      {h:'Nắm chặt giết cú trô', p:'Cú trô cần đầu cơ chạm bi rồi để cây cơ tự do đi tiếp. Nắm chặt làm cây cơ bị hãm ngay tại điểm chạm, xoáy ngược truyền vào bi ít hẳn đi. Người than mình trô không về phần lớn thừa lực nắm, ít khi thiếu sức. Thử lại chính cú trô đó với bàn tay gần như buông, khác biệt thường lộ ra ngay trong vài cú.'},
      {h:'Chỉ vài ngón làm việc, phần còn lại đi theo', p:'Khuôn ổn định: ngón cái và ngón trỏ (hoặc ngón giữa) đỡ nhẹ trọng lượng cơ, các ngón còn lại chạm hờ. Không siết cả nắm tay. Cổ tay thả tự nhiên, không bẻ vào cũng không bẻ ra. Cổ tay cứng ép cẳng tay phải đi vòng để bù, tạo ra một kiểu lệch ngang rất khó nhìn thấy.'},
      {h:'Vị trí đặt tay quyết định điểm chạm nằm ở đâu trong cung vung', p:'Đặt tay cầm quá xa về phía đuôi cơ hay quá gần cầu tay đều dời đáy cung vung ra khỏi vị trí bi cái, nên đầu cơ đang đi lên hoặc đi xuống lúc chạm bi. Mốc thực dụng: khi đầu cơ chạm bi cái, cẳng tay của bạn nên thẳng đứng. Điều chỉnh vị trí tay cầm tới khi đạt mốc này rồi giữ nó như một phần tư thế cố định.'},
      {h:'Lực đến từ biên độ, không từ siết tay', p:'Muốn mạnh hơn thì lùi cơ dài hơn và tăng tốc mượt hơn, đừng bóp mạnh hơn. Nhà nghề trông nhàn hạ mà bi cái vẫn chạy rất xa cũng vì họ tăng biên độ, không tăng độ gồng. Cùng một tốc độ đầu cơ, cú vung lỏng cho hướng chuẩn hơn nhiều so với cú vung gồng.'},
      {h:'Buông tay vừa là kỹ thuật, vừa là chuyện tâm lý', p:'Căng thẳng tâm lý lộ ra ở lực nắm cơ nhanh nhất và thật nhất. Ở cú quyết định, tay siết lại mà bạn không hay biết, và cú đánh đổi tính chất. Vì vậy hãy đưa một bước kiểm tra lực nắm cơ vào quy trình trước cú đánh: chạm ngón, thả lỏng, rồi mới vung. (Xem thêm "Buông tay và tin cú đánh" và "Hơi thở và điều tiết hưng phấn" ở mục Tâm lý.)'},
      {h:'Cách tự đo lực nắm', p:'Bài đo đơn giản: đánh 10 cú với lực nắm bạn cho là bình thường, rồi 10 cú với lực nhẹ nhất còn giữ nổi cơ, so quãng đường bi cái trô về và độ tản của điểm dừng. Phần lớn người chơi phát hiện mình đang nắm chặt hơn mức cần khá nhiều. Ghi kết quả vào Nhật ký để vài ngày sau khỏi quên mất phát hiện này.'},
      {h:'Đừng đổi tay cầm giữa trận', p:'Lực nắm và vị trí tay phải là hằng số của bạn, đừng chỉnh theo từng cú. Đổi cách cầm giữa trận là đổi luôn cảm giác lực, và bạn mất toàn bộ phần hiệu chỉnh đã tích lũy trong buổi. Phát hiện tay cầm sai thì sửa ở buổi tập, đừng sửa giữa trận đấu.'},
    ]},
  {key:'tec_followthrough', tag:'Kỹ thuật', title:'Đưa cơ và giữ yên: phần cú đánh xảy ra sau khi đã quá muộn',
    intro:'Đầu cơ chạm bi cái trong khoảng một phần nghìn giây; sau khoảnh khắc đó, bạn làm gì cũng không ảnh hưởng tới bi nữa. Vậy vì sao đưa cơ lại quan trọng? Vì cách bạn kết thúc cú đánh quyết định cách bạn thực hiện đoạn trước đó. Không có ý định đưa cơ hết thì cơ thể tự giảm tốc sớm, và cú đánh hỏng từ trước khi chạm bi.',
    body:[
      {h:'Đưa cơ không tác động lên bi, nhưng cho thấy cú vung đúng', p:'Bi đã rời đi từ lâu khi cơ còn đang đi tới. Giá trị của đưa cơ nằm ở chỗ khác: động tác này chỉ xảy ra tự nhiên khi bạn tăng tốc xuyên qua bi, không phanh lại. Đưa cơ hết là bằng chứng nhìn thấy được của một cú vung không bị sợ. Ai không đưa cơ hết được thì gần như chắc chắn đang giảm tốc trước điểm chạm.'},
      {h:'Đầu cơ phải kết thúc ở đâu', p:'Mốc thực dụng: sau cú vung bình thường, đầu cơ dừng ở khoảng 10-15cm phía trước vị trí cũ của bi cái, và vẫn nằm trên đường ngắm. Cú nhẹ thì đưa cơ ngắn hơn, cú mạnh thì dài hơn, nhưng hướng luôn phải giữ nguyên. Đầu cơ kết thúc lệch sang bên là dấu hiệu cú vung đi chéo; hãy lấy chính điểm dừng của đầu cơ làm thước đo sau mỗi cú.'},
      {h:'Giữ yên sau cú đánh là một kỹ năng riêng', p:'Vung hết rồi, hãy ở nguyên tư thế thêm một nhịp, mắt vẫn ở chỗ bi mục tiêu vừa nằm. Việc này vừa bỏ được động tác ngóc đầu sớm, vừa cho bạn thông tin: không giữ nổi tư thế sau cú đánh nghĩa là tư thế đó vốn mất cân bằng ngay từ đầu. Nhiều huấn luyện viên coi khả năng đứng im sau cú đánh là dấu hiệu nhận ra người chơi có nền tảng.'},
      {h:'Đưa cơ ngắn ở cú nhẹ vẫn phải mượt', p:'Cú nhẹ không có nghĩa là cú cụt. Rất nhiều người đánh cú nhẹ bằng cách chọc một phát rồi dừng; cú chọc đó cho tốc độ đầu cơ thất thường và làm cảm giác lực rất khó rèn. Biên độ ngắn, nhưng chuyển động vẫn liên tục và đầu cơ vẫn đi qua bi một đoạn nhỏ. Những người điều bi nhẹ nhàng mà chính xác đều làm như vậy.'},
      {h:'Không đưa cơ thì không có cú trô thật sự', p:'Cú trô cần đầu cơ ở lại tiếp xúc với bi cái đủ lâu để truyền xoáy ngược. Chọc rồi rụt tay lại thì truyền được rất ít xoáy, và người chơi kết luận nhầm là mình cần đánh mạnh hơn hoặc thấp hơn; cả hai đều làm tình hình xấu đi và dễ trượt cơ. Vấn đề thật là thiếu đưa cơ.'},
      {h:'Đích tưởng tượng phía sau bi cái', p:'Mẹo giúp cơ thể tự đưa cơ hết: đừng nhắm vào bề mặt bi cái, hãy nhắm tới một điểm sau bi cái vài centimet, như thể bạn muốn đưa đầu cơ tới đó. Ý định này tự sinh ra cú tăng tốc xuyên qua bi và đưa cơ đúng hướng, bạn khỏi phải nghĩ tới cơ học của cánh tay giữa cú.'},
      {h:'Kiểm tra bằng cách để đầu cơ dừng trên đường ngắm', p:'Bài đo: đánh 10 cú, sau mỗi cú giữ nguyên và xem đầu cơ đang nằm ở đâu so với đường ngắm ban đầu. Đếm số lần lệch và lệch về phía nào. Lệch đều đặn về một phía là bạn có một sai số hệ thống rất đáng sửa, vì sai số đó đang âm thầm thêm áp phê ngoài ý muốn vào mọi cú của bạn.'},
    ]},
  {key:'tec_timing', tag:'Kỹ thuật', title:'Nhịp và thời điểm: vì sao cùng một lực lại ra hai kết quả',
    intro:'Hai người cùng đưa đầu cơ tới bi ở cùng tốc độ vẫn có thể ra hai kết quả rất khác, vì bi cái phản ứng với cả cách tạo ra tốc độ đó. Người chơi cảm nhận nhịp rõ nhất mà lại khó nói thành lời nhất, và khi căng thẳng thì nhịp mất đầu tiên.',
    body:[
      {h:'Nhịp là gì trong một cú đánh', p:'Nhịp là quan hệ thời gian giữa các đoạn của cú: các nhịp vung thử, nhịp lùi cơ cuối, khoảng dừng ở điểm cuối, và pha tăng tốc tới bi. Ở cú đánh tốt, tỉ lệ thời gian giữa các đoạn này giữ ổn định từ cú này sang cú khác, bất kể lực mạnh hay nhẹ. Người chơi trình cao áp cùng một nhịp cho mọi cú, nghe thôi cũng nhận ra họ.'},
      {h:'Khoảng dừng ở cuối nhịp lùi', p:'Một khoảng dừng rất ngắn ở điểm lùi xa nhất làm được hai việc: cắt mọi rung động còn sót từ nhịp lùi, và cho mắt một khoảnh khắc cuối để xác nhận đường ngắm. Cú vung thiếu khoảng dừng này thường mang theo động lượng thừa từ nhịp lùi và dễ đi chéo. Chi tiết nhỏ, nhưng sửa xong thì độ tản của cú giảm rõ.'},
      {h:'Tăng tốc dần, không giật', p:'Từ điểm dừng, cơ phải tăng tốc mượt tới bi. Cú giật đạt tốc độ đỉnh ngay tức thì rồi giảm dần, nên tốc độ tại điểm chạm rất khó lặp lại. Cú tăng tốc dần đạt đỉnh ở gần bi và cho lực đều hơn nhiều. Cảm giác lực của bạn thất thường trong khi cú vung trông thẳng thì hãy nghi pha tăng tốc trước tiên.'},
      {h:'Số nhịp vung thử phải cố định', p:'Vung thử để chỉnh cảm giác lực và xác nhận đường, đừng dùng để tự trấn an. Chọn một con số cố định (hai hoặc ba nhịp là phổ biến) và giữ nguyên ở mọi cú, kể cả cú quan trọng nhất. Số nhịp vung thử tăng lên ở cú căng là dấu hiệu chắc chắn của do dự, mà do dự đã vào cú thì cú đó hầu như luôn hỏng. (Xem "Buông tay và tin cú đánh".)'},
      {h:'Nhịp vung thử phải giống nhịp thật', p:'Sai lầm phổ biến: vung thử chậm rãi rồi cú thật lại nhanh gấp đôi. Như vậy các nhịp thử không cho biết gì về lực, thậm chí đánh lừa cảm giác. Hãy vung thử ở đúng tốc độ bạn định đánh, để cơ thể được tập trước chính cú sắp ra cơ.'},
      {h:'Nhịp là thứ đầu tiên mất khi căng', p:'Dưới áp lực, cú đánh thường nhanh lên và cụt lại: ít vung thử hơn, lùi cơ ngắn hơn, tăng tốc giật. Vì thế nhịp còn dùng được để tự kiểm tra trạng thái: thấy mình đánh nhanh hơn thường lệ là biết mình đang căng, trước cả khi kịp cảm thấy căng. Đứng dậy, thở, vào lại quy trình. (Xem "Áp lực và khoảnh khắc căng" và "Hơi thở và điều tiết hưng phấn".)'},
      {h:'Dùng máy nhịp để cấy nhịp vào người', p:'Nhịp rèn được bằng cách lặp lại theo một mốc bên ngoài. Bật máy nhịp ở tab Tâm và Thân và đánh sao cho từng đoạn của cú rơi đúng phách, trong nhiều buổi liên tiếp. Sau vài tuần, nhịp thành mặc định của cơ thể và tự trở lại ngay cả lúc bạn đang căng. (Xem bài tập "Nhịp đưa cơ" ở tab Rèn luyện.)'},
      {h:'Nhịp giữa các cú cũng phải đều', p:'Ngoài nhịp bên trong một cú, còn có tốc độ chung của lượt đánh: đi tới bàn, đọc thế, vào cú, đánh, rời bàn. Người ổn định giữ tốc độ này gần như không đổi cả trận, kể cả lúc đang thắng đậm hay đang bị dồn. Nhanh lên khi hưng phấn hay chậm lại khi sợ đều là dấu hiệu tay sắp trôi. (Xem "Đà và động lượng trận đấu".)'},
    ]},
  {key:'tec_tipcontact', tag:'Kỹ thuật', title:'Điểm chạm đầu cơ: một milimet ở đây bằng cả gang tay ở kia',
    intro:'Mọi thông tin bạn gửi cho bi cái đi qua đúng một cửa: vị trí đầu cơ chạm lên mặt bi, tính bằng milimet. Hướng, xoáy dọc, xoáy ngang, độ lệch đều được quyết định tại điểm đó trong khoảng một phần nghìn giây. Người chơi thường nghĩ mình điều khiển bi cái bằng ý chí; thực tế bạn chỉ điều khiển được một toạ độ hai chiều trên một mặt cầu nhỏ.',
    body:[
      {h:'Bản đồ mặt bi cái', p:'Hình dung mặt bi cái hướng về phía bạn như một mặt đồng hồ có tâm. Chạm trên tâm cho xoáy tới (theo, cu lê). Chạm dưới tâm cho xoáy ngược (trô). Chạm trái hoặc phải tâm cho xoáy ngang (áp phê). Chạm chéo cho tổ hợp cả hai. Mọi cú bi-a từng được đánh trong lịch sử đều chỉ là một điểm trên bản đồ này cộng với một con số lực.'},
      {h:'Vì sao sai một milimet lại nghiêm trọng', p:'Bi tiêu chuẩn có bán kính khoảng 28,6mm, và vùng đánh an toàn chỉ tới khoảng nửa bán kính, tức khoảng 14mm tính từ tâm. Như vậy cả thang xoáy từ không tới tối đa nằm gọn trong 14mm. Lệch 1mm là lệch khoảng 7% toàn thang, đủ để đổi rõ đường bi cái ở cú dài. Bi-a vì thế là môn của độ chính xác, sức lực đứng sau.'},
      {h:'Đánh tâm bi khó hơn người ta tưởng', p:'Tâm bi nghe như mặc định, thực ra là một điểm phải nhắm có ý thức. Rất nhiều người nghĩ mình đánh tâm trong khi thực tế luôn chạm lệch nhẹ một bên. Sai số hệ thống này làm mọi cú của họ dính chút áp phê ngoài ý muốn, bi cái phản xạ băng khác dự đoán và cú thẳng dài hay trượt. Xác định được tâm bi thật của mình là một bước lên trình lớn.'},
      {h:'Cách tự kiểm tra xem mình có đánh trúng tâm không', p:'Bài đo tốt nhất là cú thẳng đứng bi. Đặt bi cái thẳng hàng với bi mục tiêu và một lỗ, đánh tâm, lực vừa. Trúng tâm thì bi cái dừng gần như tại chỗ. Bi cái nhích sang trái là bạn đang chạm lệch phải, và ngược lại. Đánh 10 cú và ghi hướng nhích: 7-8 lần cùng một phía là bạn vừa tìm ra một lỗi hệ thống đang âm thầm phá mọi cú của mình.'},
      {h:'Dùng bi sọc làm thước đo miễn phí', p:'Sọc trên bi sọc tiêu chuẩn rộng đúng một nửa đường kính bi, nên hai mép sọc rơi gần đúng vào giới hạn trượt cơ ở hai bên. Đặt bi sọc nằm ngang làm bi cái để tập: bạn thấy ngay mình đang chạm trong hay ngoài vùng an toàn, và ước được lượng xoáy theo phần của sọc. Dụng cụ đo này chính xác nhất mà không tốn đồng nào.'},
      {h:'Cách nói “một đầu cơ” dễ đánh lừa', p:'Người chơi hay nói “một đầu cơ áp phê”, “hai đầu cơ trô”. Cách nói này tiện nhưng lỏng lẻo, vì đường kính đầu cơ mỗi cây một khác, và đầu cơ chạm bi theo cả một diện nhỏ. Muốn chính xác thì hãy nghĩ theo phần của khoảng cách tới giới hạn trượt cơ: một nửa đường tới giới hạn, sát giới hạn. Cách nghĩ này giữ nguyên khi bạn đổi cây cơ.'},
      {h:'Đầu cơ chạm bi theo diện, không theo điểm', p:'Điểm chạm thật là một vết tiếp xúc nhỏ, và mặt bi cong nên càng ra xa tâm thì vết tiếp xúc càng lệch, càng dễ trượt. Vì lẽ vật lý này, xoáy cực đại không bao giờ đạt được một cách an toàn, và đánh sát giới hạn luôn là canh bạc. Người giỏi hầu như không bao giờ đánh sát mép.'},
      {h:'Nhìn đâu ở nhịp cuối', p:'Quy ước phổ biến và hiệu quả: trong các nhịp vung thử, mắt kiểm tra điểm chạm trên bi cái để xác nhận độ cao và độ lệch; ở nhịp cuối, mắt chuyển sang bi mục tiêu hoặc điểm ngắm và giữ nguyên ở đó cho tới khi bi đã đi. Đảo ngược thứ tự này, tức nhìn bi cái ở nhịp cuối, là một trong những nguyên nhân trượt phổ biến nhất mà người chơi không tự nhận ra.'},
      {h:'Ánh sáng và bụi lơ trên bi cái', p:'Điểm chạm chỉ chính xác khi bạn nhìn rõ được nó. Bi cái bẩn, đèn hắt bóng cây cơ lên mặt bi, hay bàn thiếu sáng đều làm bạn ước sai độ cao vài milimet. Trước trận, lau bi cái nếu được phép và để ý hướng đèn. Người chơi nghiêm túc kiểm tra những chi tiết nhỏ này, người chơi phong trào thì không bao giờ nghĩ tới.'},
    ]},
  {key:'tec_miscue', tag:'Kỹ thuật', title:'Giới hạn trượt cơ: vùng an toàn trên mặt bi cái',
    intro:'Trên mặt bi cái có một biên giới vật lý: ra ngoài biên giới đó thì đầu cơ hết bám và trượt đi, cho ra cú hỏng, tiếng kêu đặc trưng và bi cái đi lung tung. Biết chính xác biên giới nằm ở đâu là biết mình được dùng bao nhiêu xoáy, và biết lúc nào mình đang liều mà cứ tưởng là đang dùng kỹ thuật.',
    body:[
      {h:'Biên giới nằm ở đâu', p:'Giới hạn trượt cơ nằm vào khoảng nửa bán kính tính từ tâm bi cái, tức khoảng 14mm trên bi tiêu chuẩn đường kính 57mm. Vượt mốc đó, ma sát giữa đầu cơ và mặt bi không đủ giữ tiếp xúc, đầu cơ trượt khỏi bề mặt và cú đánh hỏng. Mốc này là hằng số vật lý, kỹ năng không dời được: không ai vượt qua nó, kể cả nhà vô địch thế giới.'},
      {h:'Hình dung vùng an toàn', p:'Vẽ trong đầu một vòng tròn bán kính bằng nửa bán kính bi, đồng tâm với mặt bi cái. Mọi cú hợp lệ nằm trong vòng tròn đó. Mép vòng tròn là xoáy tối đa trên lý thuyết, nhưng vùng sát mép rất kém tin cậy. Người chơi giỏi thường chỉ làm việc trong khoảng 70-80% bán kính vòng tròn đó, tức họ hiếm khi dùng tới xoáy tối đa.'},
      {h:'Xoáy tối đa gần như vô dụng trong thi đấu', p:'Đánh sát giới hạn cho thêm rất ít xoáy so với đánh ở 80%, nhưng làm xác suất trượt cơ tăng vọt và độ lệch bi cái tăng mạnh. Trên bàn bi-a, ít phép đánh đổi nào tệ hơn. Quy tắc thực dụng: cú đánh cần xoáy sát giới hạn mới thành công thì gần như chắc chắn bạn đang chọn sai phương án, hãy tìm đường khác.'},
      {h:'Ba nguyên nhân gây trượt cơ', p:'Thứ nhất, chạm ra ngoài giới hạn. Thứ hai, đầu cơ thiếu lơ nên hệ số ma sát tụt xuống và giới hạn co lại. Thứ ba, đầu cơ mòn nhẵn hoặc chai cứng, không còn giữ lơ. Như vậy hai trong ba nguyên nhân của một cú hỏng nặng nằm ở việc bảo dưỡng dụng cụ, kỹ thuật của bạn không có lỗi.'},
      {h:'Lơ cho đúng cách', p:'Lơ phải phủ đều cả mặt cong của đầu cơ, nhất là vùng rìa, vì rìa mới là chỗ tiếp xúc khi bạn đánh lệch tâm. Xoay hộp lơ nhẹ nhàng quanh đầu cơ, đừng khoan thẳng xuống: khoan thẳng chỉ phủ đỉnh và làm mòn lõm chính giữa. Lơ trước mọi cú có dùng xoáy, đừng đợi lúc nhớ ra.'},
      {h:'Độ cong đầu cơ quyết định vùng làm việc', p:'Đầu cơ mòn phẳng thì rìa không còn chạm tới vùng lệch tâm, vùng an toàn thực tế của bạn hẹp lại mà bạn không hay biết, chỉ thấy “dạo này hay trượt cơ”. Giữ đầu cơ có độ cong tương đương một đồng xu nhỏ và tạo nhám định kỳ để lơ bám. Năm phút bảo dưỡng này cho cải thiện thấy được ngay.'},
      {h:'Trượt cơ ở cú quan trọng thường không do kỹ thuật', p:'Trượt cơ hay xảy ra đúng lúc căng vì khi đó người chơi vô thức đánh thấp hơn hoặc lệch hơn cho chắc ăn, đồng thời quên lơ. Trượt cơ ở cú quyết định thì hãy soát lại quy trình trước cú, đừng vội kết luận mình yếu tâm lý; thường có một bước cụ thể bị bỏ qua. (Xem "Áp lực và khoảnh khắc căng".)'},
      {h:'Nghe tiếng chạm bi để tự chẩn đoán', p:'Cú chạm sạch cho tiếng gọn và chắc. Cú sát giới hạn cho tiếng đục hơn, đôi khi kèm tiếng trượt nhẹ, ngay cả khi bi vẫn đi tạm được. Tập nghe tiếng chạm cho bạn thêm một nguồn phản hồi: bạn biết mình vừa đánh ở rìa vùng an toàn, trước cả khi thấy hậu quả trên đường bi.'},
    ]},
  {key:'tec_slideroll', tag:'Kỹ thuật', title:'Trượt và lăn: vì sao bi cái đổi tính giữa đường',
    intro:'Từ lúc rời đầu cơ tới lúc chạm bi mục tiêu, bi cái không giữ nguyên trạng thái. Bi bắt đầu với một kiểu xoáy nào đó, rồi ma sát mặt nỉ liên tục biến đổi kiểu xoáy ấy. Hệ quả rất thực tế: cùng một cú đánh, bi mục tiêu ở gần hay ở xa thì bi cái chạy khác hẳn nhau. Không hiểu điều này thì điều bi của bạn chỉ đúng ở một khoảng cách và sai ở mọi khoảng cách khác.',
    body:[
      {h:'Ba trạng thái của bi cái trên đường đi', p:'Trượt: bi trôi mà chưa lăn khớp vận tốc, mặt bi cà trên nỉ. Lăn tự nhiên: bi lăn khớp với vận tốc tiến, hết cà. Xoáy ngược còn sống: bi vừa tiến vừa xoáy lùi. Bi cái đi đâu sau va chạm là do trạng thái của nó lúc chạm bi mục tiêu quyết định, trạng thái lúc rời đầu cơ không quyết định.'},
      {h:'Ma sát nỉ luôn kéo mọi thứ về lăn tự nhiên', p:'Dù bạn đánh cao hay thấp, nỉ luôn làm cùng một việc: đưa bi cái về trạng thái lăn tự nhiên. Cú đánh tâm chuyển từ trượt sang lăn sau một quãng ngắn. Cú trô mất dần xoáy ngược, đứng lại, rồi cuối cùng cũng lăn tới. Bi cái đi càng xa càng gần trạng thái lăn tự nhiên; mọi cách điều bi ở khoảng cách xa đều dựa trên quy luật này.'},
      {h:'Vì sao cú trô không về ở khoảng cách xa', p:'Xoáy ngược tiêu hao theo quãng đường. Bi mục tiêu ở xa thì xoáy ngược có thể đã tắt hết trước va chạm, và bi cái đứng lại hoặc thậm chí đi tới, dù bạn đã đánh rất thấp. Đó là quy luật vật lý, kỹ thuật của bạn không có lỗi. Muốn bi về thì đánh thấp hơn và dứt khoát hơn, hoặc chấp nhận đổi phương án.'},
      {h:'Vì sao cú đứng bi chỉ đứng ở đúng một khoảng cách', p:'Cú đứng bi cần bi cái đang trượt và không xoáy lúc va chạm. Nhưng bi cái đánh tâm sẽ chuyển sang lăn sau một quãng, nên cùng một cú đánh tâm cho đứng bi ở gần và cho theo bi ở xa. Muốn đứng bi ở xa, bạn phải đánh thấp hơn tâm một chút để xoáy ngược vừa kịp tắt đúng lúc chạm. Nắm được điều này là nắm được một trong những chìa khoá thật sự của điều bi.'},
      {h:'Quy tắc thực dụng theo khoảng cách', p:'Cùng một mục tiêu điều bi, càng xa càng phải đánh thấp hơn để bù phần xoáy bị tiêu hao. Ngược lại, ở cự ly rất gần, bi cái chưa kịp đổi trạng thái nên cú đánh cho kết quả gần đúng như lý thuyết. Hãy tập cùng một cú ở ba cự ly khác nhau và ghi lại điểm chạm cần cho mỗi cự ly; bảng số của riêng bạn quý hơn mọi lời khuyên chung chung.'},
      {h:'Xoáy ngang tồn tại lâu hơn xoáy dọc', p:'Xoáy ngang quay quanh trục đứng nên ma sát nỉ tác động theo cách khác và triệt tiêu chậm hơn xoáy dọc. Hệ quả thực tế: áp phê thường vẫn còn sống khi bi cái tới băng, kể cả ở đường dài, và sẽ bẻ góc phản xạ. Cũng vì thế mà áp phê rất mạnh ở đường nhiều băng, đồng thời rất khó kiểm soát ở đó.'},
      {h:'Nỉ nhanh hay chậm đổi hết các mốc trên', p:'Nỉ mới, nhanh, khô thì ma sát ít, xoáy sống lâu hơn và mọi quãng đường chuyển trạng thái đều dài ra. Nỉ cũ, ẩm, nhiều bụi thì ngược lại: xoáy tắt sớm, cú trô chết nhanh. Như vậy bảng số bạn tự đo ở bàn quen không mang nguyên sang bàn lạ được, phải hiệu chỉnh lại bằng vài cú đầu buổi. (Xem "Nỉ, độ ẩm và tốc độ bàn: bàn hôm nay khác bàn hôm qua".)'},
      {h:'Bài tập để cảm được điều này', p:'Đặt bi mục tiêu ở ba cự ly: nửa mét, một mét, hai mét, lần nào cũng là cú thẳng. Với mỗi cự ly, tìm điểm chạm khiến bi cái đứng yên sau va chạm. Bạn sẽ thấy điểm đó tụt thấp dần khi cự ly tăng. Ghi ba điểm chạm ấy vào Nhật ký: bảng hiệu chỉnh cá nhân này có giá trị hơn nhiều so với đọc lý thuyết mười lần.'},
    ]},
  {key:'tec_squirt', tag:'Kỹ thuật', title:'Squirt: bi cái không đi theo hướng cây cơ',
    intro:'Phần lớn người chơi phong trào không biết sự thật khó chịu này: khi bạn đánh lệch tâm để tạo áp phê, bi cái rời đi lệch khỏi hướng cây cơ đang chỉ, về phía ngược với bên bạn đánh. Hiện tượng này gọi là độ lệch bi cái (squirt), có ở mọi cây cơ, mọi người chơi, mọi cú có xoáy ngang. Không biết hiện tượng này thì bạn sẽ đổ lỗi cho cách ngắm của mình suốt nhiều năm.',
    body:[
      {h:'Hiện tượng: đánh trái thì bi cái đi lệch phải', p:'Đánh vào bên trái tâm bi cái, bi cái nhận xoáy trái nhưng đường đi ban đầu lại lệch sang phải so với hướng cây cơ. Đánh phải thì lệch trái. Nguyên nhân: cú chạm lệch tâm đẩy bi cái theo phương không đi qua tâm khối, nên bi vừa quay vừa bị đẩy ngang. Hiện tượng này là vật lý thuần tuý, cú vung không có lỗi; người đánh chuẩn nhất thế giới cũng chịu y như vậy.'},
      {h:'Squirt phụ thuộc vào cái gì', p:'Hai yếu tố chính. Một, mức lệch tâm: đánh càng xa tâm thì squirt càng lớn, gần như tỉ lệ thuận. Hai, khối lượng phần đầu cây cơ: ngọn cơ càng nhẹ ở phần đầu thì squirt càng nhỏ, và các ngọn cơ quảng cáo là chống lệch dựa đúng vào nguyên lý này. Đáng chú ý, squirt gần như không phụ thuộc vào tốc độ cú đánh, khác hẳn swerve.'},
      {h:'Vì sao điều này quan trọng đến vậy', p:'Squirt là một sai số hệ thống: luôn xảy ra, luôn cùng hướng, và tỉ lệ với lượng xoáy bạn dùng. Sai số hệ thống thì bù trừ được, tức là hiểu rồi thì bạn xử lý được gần như hoàn toàn. Còn nếu không biết có squirt, bạn sẽ liên tục chỉnh cách ngắm một cách ngẫu nhiên và không bao giờ ổn định được. Người chơi có trình khác người chơi phong trào rõ nhất ở chỗ này.'},
      {h:'Mỗi cây cơ có một lượng squirt riêng', p:'Squirt là đặc tính của cây cơ, người chơi không quyết định được. Đổi cơ là đổi toàn bộ lượng bù trừ mà tay bạn đã học thuộc, vì vậy người chơi thường đánh tệ hẳn trong vài buổi sau khi đổi cơ, kể cả khi đổi sang cơ đắt tiền hơn. Bài học thực dụng: chọn một cây cơ rồi gắn bó với nó, đừng đổi tới đổi lui.'},
      {h:'Ngọn cơ chống lệch: được gì, mất gì', p:'Ngọn cơ đầu nhẹ cho squirt nhỏ hơn, nên lượng phải bù ít hơn và ước lượng sai cũng lệch ít hơn. Nhưng squirt nhỏ hơn chưa phải là bằng không, và ngọn nhẹ làm chiều dài chốt xoay tự nhiên dài ra, đôi khi dài hơn cầu tay thoải mái của bạn, nên kỹ thuật xoay tay sau khó áp dụng hơn. Được cái này thì mất cái kia; việc cần nhất vẫn là hiểu rõ cây cơ của mình.'},
      {h:'Cách tự đo squirt của cây cơ mình', p:'Bài đo kinh điển: đặt bi cái sát băng dọc, đánh dọc theo băng về phía băng đối diện với áp phê tối đa một bên, cơ giữ càng ngang càng tốt, lực mạnh vừa và cự ly ngắn để hạn chế swerve. Xem bi cái đi lệch ra khỏi băng hay ép vào băng bao nhiêu. Lặp lại ở các mức xoáy khác nhau. Nhiều người chơi lần đầu tận mắt thấy squirt qua bài này, và độ lệch thường lớn hơn họ tưởng.'},
      {h:'Squirt lớn nhất ở cú ngắn và nhanh', p:'Squirt xảy ra ngay lúc chạm, còn swerve cần thời gian và quãng đường để cong lại, nên ở cú ngắn và nhanh bạn thấy squirt gần như thuần tuý, không được swerve bù lại. Cũng vì thế mà cú áp phê ngắn, mạnh hay trượt một cách khó hiểu. Với loại cú này, hoặc bỏ áp phê, hoặc bù trừ có ý thức.'},
      {h:'Ba cách sống chung với squirt', p:'Một, tránh: đánh tâm bi khi không thật sự cần xoáy, cách tốt nhất và rẻ nhất. Hai, bù bằng cảm giác: dùng cùng một cây cơ đủ lâu để tay tự học lượng bù, cách của phần lớn người chơi giỏi. Ba, bù có hệ thống: dùng kỹ thuật xoay tay sau hoặc ngắm song song có tính toán. (Xem "Bù trừ độ lệch".)'},
      {h:'Điều cần nhớ', p:'Bi cái đi hướng nào quan trọng hơn cây cơ chỉ hướng nào. Với cú đánh tâm, hai hướng đó trùng nhau nên bạn không phải nghĩ. Với cú có áp phê, hai hướng tách ra, và khoảng cách giữa chúng là thứ bạn phải quản lý. Mọi người chơi trình cao đều đang quản lý khoảng cách này, dù nhiều người không gọi được tên hiện tượng.'},
    ]},
  {key:'tec_swerve', tag:'Kỹ thuật', title:'Swerve: bi cái đi đường cong',
    intro:'Squirt đẩy bi cái lệch ngay lúc rời đi; swerve là hiện tượng bi cái cong trở lại trên đường đi. Nguyên nhân: cây cơ không bao giờ nằm ngang hoàn toàn, đuôi cơ luôn cao hơn đầu cơ để khỏi vướng băng, nên mọi cú có áp phê đều là một cú masse rất nhẹ. Ở cú ngắn và nhanh, đường cong này chưa kịp hiện ra. Ở cú dài và chậm, đường cong có thể lớn tới mức đổi hẳn kết quả.',
    body:[
      {h:'Cơ chế: mọi cú đều hơi chếch', p:'Muốn đầu cơ chạm được bi cái mà tay không đè lên băng thì đuôi cơ luôn phải cao hơn đầu cơ ít nhất vài độ. Khi có xoáy ngang, độ chếch đó làm bi cái vừa trượt vừa xoáy trên nỉ, và ma sát nỉ bẻ đường đi cong về phía bên có áp phê. Đánh trái thì đường cong về trái, tức ngược với hướng lệch của squirt: hai hiện tượng chống nhau.'},
      {h:'Swerve phụ thuộc vào cái gì', p:'Có bốn yếu tố, và đây là chỗ khác squirt nhiều nhất: (i) tốc độ, càng chậm càng cong nhiều vì bi có thêm thời gian trượt; (ii) quãng đường, càng dài càng cong nhiều; (iii) độ chếch của cơ, càng chếch càng cong; (iv) lượng xoáy và điều kiện nỉ. Nhớ kỹ điểm (i): squirt không đổi theo tốc độ, còn swerve thì đổi rất mạnh.'},
      {h:'Vì sao cùng một cú lại ra hai kết quả', p:'Trải nghiệm khó hiểu quen thuộc: bạn đánh một cú áp phê mạnh thì vào, đánh đúng cú đó nhẹ hơn thì trượt hẳn sang một bên. Bạn ngắm y như cũ; ở cú nhẹ, swerve có thời gian bẻ cong bi cái. Người không biết hiện tượng này sẽ kết luận nhầm là mình thiếu ổn định, trong khi thực ra họ đang rất đều tay theo một quy luật mà họ chưa biết.'},
      {h:'Hạ cơ xuống là cách giảm swerve trực tiếp nhất', p:'Swerve sinh ra từ độ chếch, nên giữ cơ càng ngang càng tốt là cách chặn nó ngay từ nguyên nhân. Trước cú có áp phê, hãy để ý xem mình có đang kê tay quá cao không, có hạ cầu tay xuống được không. Rất nhiều người cầm cơ chếch hơn mức cần do thói quen, thế bàn không bắt buộc, và họ trả giá bằng những cú cong không giải thích được.'},
      {h:'Cú chậm đường dài là vùng nguy hiểm nhất', p:'Tổ hợp tệ nhất cho độ chính xác là áp phê nhiều, lực nhẹ, quãng đường dài, cơ chếch. Người chơi lại hay chọn đúng loại cú này khi muốn nhẹ nhàng đưa bi cái về chỗ ở cuối ván. Buộc phải đánh loại cú này thì hãy giảm áp phê xuống mức tối thiểu và chấp nhận một đường ra bi kém đẹp hơn nhưng đoán trước được.'},
      {h:'Cách tự thấy swerve bằng mắt', p:'Bài đo: đặt bi cái ở một đầu bàn, không có bi mục tiêu, đánh áp phê tối đa một bên với lực rất nhẹ, hướng dọc bàn, cơ chếch bình thường. Quan sát đường đi, bạn sẽ thấy bi cong rõ. Lặp lại đúng cú đó với lực mạnh thì đường đi thẳng hơn hẳn. Chênh lệch giữa hai lần chính là swerve, và độ lớn của nó thường làm người chơi kinh ngạc.'},
      {h:'Swerve còn là công cụ', p:'Hiểu rồi thì bạn dùng được swerve có chủ đích: cố ý chếch cơ và đánh nhẹ để bi cái đi vòng qua một bi chắn. Đó là cú masse thu nhỏ, giải được những thế mà đường thẳng không giải được. Nhưng kỹ thuật này thuộc cấp cao, độ tin cậy thấp, nên chỉ dùng khi không còn phương án nào rẻ hơn. (Xem "Bi khó: bi sát băng, bi kê, bi dính" ở mục Chiến thuật.)'},
      {h:'Quy tắc ghi nhớ', p:'Squirt đẩy bi cái về phía ngược với áp phê, xảy ra ngay, không đổi theo tốc độ. Swerve kéo bi cái cong về cùng phía với áp phê, cần thời gian, mạnh lên khi đánh chậm và đi xa. Hai lực ngược chiều nhau, và tổng của chúng mới là thứ bạn thật sự thấy trên bàn. (Xem bài tiếp theo.)'},
    ]},
  {key:'tec_squerve', tag:'Kỹ thuật', title:'Cộng gộp squirt và swerve: vì sao có cú lại tự khớp',
    intro:'Squirt và swerve đẩy bi cái theo hai chiều ngược nhau, nên trên bàn bạn luôn thấy tổng của cả hai, không bao giờ thấy riêng một thứ. Hiểu phép cộng này là giải thích được gần hết những chuyện khó hiểu khi dùng áp phê: vì sao có lúc cú áp phê vào ngon lành như không cần bù gì, có lúc lại lệch hẳn ra ngoài.',
    body:[
      {h:'Hai lực ngược chiều gặp nhau', p:'Ngay lúc rời đầu cơ, squirt đẩy bi cái lệch về phía ngược với áp phê. Trên đường đi, swerve kéo bi cong trở lại về phía bên có áp phê. Lúc chạm bi mục tiêu, kết quả cuối cùng là hiệu số của hai thứ đó. Vì thế câu cần hỏi là tại điểm va chạm, tổng còn lại bao nhiêu; hỏi riêng squirt bao nhiêu thì chưa đủ.'},
      {h:'Ba vùng kết quả', p:'Cú ngắn và nhanh: swerve chưa kịp làm gì, kết quả gần như thuần squirt, bi cái lệch ngược phía áp phê; không bù thì đây là vùng dễ trượt nhất. Cú dài và chậm: swerve đủ thời gian và có thể bù quá tay, bi cái lệch về phía áp phê. Ở giữa có một vùng mà hai thứ triệt tiêu gần hết, bi cái đi gần đúng hướng cây cơ.'},
      {h:'Vùng triệt tiêu giải thích nhiều điều', p:'Vì có vùng cân bằng đó mà một số người chơi tin squirt không tồn tại: tình cờ phần lớn cú của họ có tốc độ và cự ly rơi vào vùng này, nên họ chưa bao giờ thấy hậu quả rõ ràng. Rồi một hôm họ đánh một cú ngắn mạnh có áp phê và trượt không hiểu vì sao. Biết vùng cân bằng của cây cơ mình nằm ở đâu là một lợi thế lớn.'},
      {h:'Vì sao tốc độ trở thành biến số nguy hiểm', p:'Squirt không đổi theo tốc độ còn swerve thì đổi mạnh, nên tốc độ trực tiếp làm thay đổi tổng độ lệch. Ở cú có áp phê, sai lực làm bi cái đi quá hay non, và làm luôn cả bi cái đi sai hướng. Vì lẽ đó, dùng áp phê đòi hỏi cảm giác lực tốt hơn hẳn so với đánh tâm bi.'},
      {h:'Hệ quả thực chiến số một: giảm số biến', p:'Mỗi cú áp phê buộc bạn phải ước đúng cả tốc độ lẫn cự ly mới đoán được tổng độ lệch. Đánh tâm bi xoá sạch bài toán này. Nguyên tắc điều bi tối giản ở mục Chiến thuật dựa trên đúng căn cứ vật lý ấy: cách giảm số biến trong một phép tính vốn đã khó, đâu phải lời khuyên cho người lười.'},
      {h:'Hệ quả thực chiến số hai: cố định tốc độ', p:'Phải dùng áp phê thường xuyên thì hãy cố dùng ở một dải tốc độ quen thuộc, đừng mỗi lần một kiểu. Tay bạn học lượng bù cho một tốc độ nhanh hơn nhiều so với học cho cả một dải. Người chơi giỏi thường có một tốc độ “ruột” cho các cú xoáy và tránh chệch khỏi tốc độ đó khi không cần.'},
      {h:'Cách lập bảng cá nhân', p:'Chọn ba mức xoáy (nhẹ, vừa, gần tối đa), ba mức lực, và hai cự ly. Với mỗi tổ hợp, đánh vào một mục tiêu cố định và ghi lại lệch bao nhiêu, về phía nào. Bảng này chỉ mất một buổi để làm và dùng được nhiều năm, miễn là bạn không đổi cơ. Rất ít người chơi từng làm việc này, nên đây là cơ hội của bạn.'},
      {h:'Khi nào nên bỏ hẳn áp phê', p:'Có ba trường hợp nên bỏ: cú đã khó sẵn về hình học; đang căng và cảm giác lực không đáng tin; cùng mục tiêu điều bi đó đạt được bằng lực và điểm chạm dọc. Bỏ áp phê ở ba tình huống này thường nâng tỉ lệ thành công ngay mà không cần tập thêm giờ nào.'},
    ]},
  {key:'tec_throw', tag:'Kỹ thuật', title:'Throw: bi mục tiêu bị ma sát kéo lệch khỏi đường hình học',
    intro:'Squirt và swerve làm bi cái đi sai; throw làm bi mục tiêu đi sai. Khi hai bi chạm nhau, bề mặt hai bi cà vào nhau, và ma sát đó kéo bi mục tiêu lệch khỏi đường nối tâm mà hình học dự đoán. Vì vậy bạn ngắm đúng lý thuyết mà bi vẫn trượt, nhất là ở cú chậm. Trong bi-a, ít hiện tượng nào bị hiểu sai nhiều như throw.',
    body:[
      {h:'Đường hình học chỉ đúng khi không có ma sát', p:'Lý thuyết va chạm nói bi mục tiêu đi theo đường nối tâm hai bi lúc chạm. Điều đó chỉ đúng nếu hai mặt bi hoàn toàn trơn. Thực tế mặt bi có ma sát, và nếu tại điểm chạm hai mặt bi đang trượt lên nhau thì ma sát kéo bi mục tiêu đi lệch. Hình học cho bạn điểm xuất phát; ma sát quyết định phần còn lại.'},
      {h:'Throw do góc cắt: cú cắt luôn bị non', p:'Ngay cả khi bạn đánh tâm bi, không xoáy ngang, cú cắt vẫn sinh ra throw. Lý do: ở cú cắt, mặt bi cái trượt ngang qua mặt bi mục tiêu, ma sát kéo bi mục tiêu theo chiều trượt đó, tức kéo về phía bi cái đang đi, nên cú cắt bị non hơn hình học. Hệ quả thực hành rất quan trọng: ở cú cắt, bạn phải ngắm mỏng hơn lý thuyết một chút.'},
      {h:'Throw lớn nhất ở góc cắt vừa và lực nhẹ', p:'Throw do góc cắt không đều ở mọi góc: gần như bằng không ở cú thẳng và ở cú cực mỏng, lớn nhất ở dải góc cắt trung bình. Throw còn phụ thuộc mạnh vào lực: đánh càng chậm, throw càng lớn; đánh mạnh thì hai mặt bi trượt qua nhau nhanh, ma sát ít thời gian tác dụng. Vì thế cú cắt vừa, đánh nhẹ, cự ly xa là loại cú hay trượt oan nhất.'},
      {h:'Throw do xoáy ngang', p:'Áp phê cũng gây throw theo cùng cơ chế: xoáy làm mặt bi cái cà ngang lên bi mục tiêu và kéo bi mục tiêu lệch. Đánh áp phê một bên thì bi mục tiêu bị kéo về phía ngược với chiều mặt bi cái đang cà. Người chơi cần nhớ: áp phê đổi đường của bi cái, đồng thời đổi cả đường của bi mục tiêu, tức hai sai số cộng vào nhau trên cùng một cú.'},
      {h:'Áp phê ngoài có thể triệt tiêu throw', p:'Có một điểm ngọt rất hữu ích: dùng đúng một lượng áp phê ngoài (áp phê cùng phía với hướng cắt) thì xoáy làm hai mặt bi lăn khớp lên nhau, hết trượt, và throw gần như biến mất. Người chơi giỏi dùng mẹo này ở cú cắt quan trọng. Ngược lại, áp phê trong làm throw tăng lên, nên áp phê trong nổi tiếng là khó dùng.'},
      {h:'Bi bẩn làm throw lớn hơn nhiều', p:'Throw sinh ra từ ma sát, nên mọi thứ làm tăng ma sát đều làm tăng throw: bi bẩn, bụi lơ, dấu tay, độ ẩm. Cùng một cú, bàn bi sạch và bàn bi bẩn cho hai kết quả khác nhau thấy rõ. Được phép lau bi trước trận thì hãy lau: năm giây đổi lấy cả một buổi bi đi đoán trước được.'},
      {h:'Vì sao rất nhiều người ngắm sai mà không biết', p:'Throw là sai số hệ thống nên sau đủ số giờ, tay bạn tự học cách bù: bạn ngắm mỏng hơn một chút mà không ý thức. Vấn đề nảy sinh khi điều kiện đổi: bi sạch hơn, bàn nhanh hơn, hay bạn chuyển sang đánh mạnh hơn. Lúc đó lượng bù đã học hết đúng, và bạn tưởng mình mất phong độ trong khi chỉ có điều kiện đã đổi.'},
      {h:'Cách tự thấy throw', p:'Bài đo kinh điển: đặt bi cái và bi mục tiêu chạm nhau, xếp thẳng hàng chỉ về một điểm cụ thể trên băng đối diện. Đánh nhẹ với áp phê một bên. Hai bi đã dính nhau nên không thể ngắm sai, vậy mà bi mục tiêu vẫn đi lệch khỏi điểm đã ngắm. Toàn bộ độ lệch đó là throw thuần tuý. Bài này thường làm người chơi sửng sốt vì độ lệch lớn hơn hẳn tưởng tượng.'},
      {h:'Ba việc cần làm với throw', p:'Một, ở cú cắt chậm, chủ động ngắm mỏng hơn một chút. Hai, ở cú cắt quan trọng, cân nhắc đánh mạnh hơn một nấc để giảm throw, nếu điều bi cho phép. Ba, học dùng một lượng nhỏ áp phê ngoài ở cú cắt khó. Ba việc này không cần thêm giờ tập nào mà nâng tỉ lệ vào bi ngay.'},
    ]},
  {key:'tec_cling', tag:'Kỹ thuật', title:'Bi dính (skid, kick): cú trượt không do lỗi của bạn',
    intro:'Thỉnh thoảng bạn đánh một cú hoàn hảo mà bi vẫn đi sai hẳn, kèm một tiếng chạm nghe khác lạ. Nhiều khả năng đó là bi dính: một lớp lơ hoặc bụi bẩn nằm đúng chỗ hai bi chạm nhau, làm ma sát tăng vọt và throw lớn bất thường. Hiện tượng này có thật, đã được đo đạc, và xảy ra với cả nhà vô địch thế giới. Biết về bi dính không giúp bạn tránh được nó, nhưng giúp bạn khỏi tự đổ lỗi sai chỗ.',
    body:[
      {h:'Cơ chế', p:'Ma sát giữa hai bi thường khá ổn định. Nhưng nếu có một hạt lơ hoặc vết bẩn nằm đúng điểm tiếp xúc, hệ số ma sát tại đó tăng đột ngột, throw tăng theo, và bi mục tiêu bị kéo lệch nhiều hơn hẳn bình thường. Lơ và bụi phân bố ngẫu nhiên trên mặt bi nên không ai đoán trước được hiện tượng này.'},
      {h:'Dấu hiệu nhận biết', p:'Ba dấu hiệu thường đi cùng nhau: tiếng chạm bi đục và nặng hơn thường lệ, bi mục tiêu lệch rõ về một phía, và bi cái thường bị hãm lại nhiều hơn dự tính. Nghe tiếng lạ trước khi kịp thấy bi đi sai thì nhiều khả năng bạn bị bi dính, cách ngắm không có lỗi.'},
      {h:'Khi nào dễ xảy ra nhất', p:'Bi dính hay gặp ở cú chậm và cú gần thẳng hoặc cắt mỏng nhẹ, vì lúc đó thời gian tiếp xúc dài và ma sát tác dụng nhiều nhất. Bi dính cũng phổ biến hơn hẳn trên bàn có bi bẩn, ở quán bi-a ẩm, hoặc nơi lơ rơi vãi nhiều. Đánh mạnh hơn giảm khả năng bị dính, nhưng dĩ nhiên không phải lúc nào cũng chọn được.'},
      {h:'Việc duy nhất bạn kiểm soát được: giữ bi sạch', p:'Bi dính đã xảy ra thì không kỹ thuật nào chống được. Cách phòng duy nhất là giảm xác suất: lau bi khi được phép, dùng lơ tốt và lơ vừa đủ, đừng lơ dày, giữ tay khô. Ở giải đấu nghiêm túc, bi được lau thường xuyên cũng vì lý do này.'},
      {h:'Phản ứng đúng khi bị dính', p:'Ghi nhận, gọi tên sự cố trong đầu, rồi bỏ qua. Sai lầm tai hại là sửa cách ngắm sau một cú bị dính: bạn vừa phá một cách ngắm vốn đúng để chạy theo một sự cố ngẫu nhiên. Bi dính thuộc nhóm may rủi, hãy xử lý như xử lý may rủi. (Xem "Chấp nhận may rủi và cú xui" ở mục Tâm lý.)'},
      {h:'Đừng lạm dụng nó làm cớ', p:'Bi dính có thật nhưng hiếm. Thấy mình bị dính vài lần mỗi buổi thì gần như chắc chắn phần lớn trong số đó là lỗi ngắm hoặc throw thông thường mà bạn chưa bù đủ. Phân biệt bằng tiếng chạm và độ lệch bất thường; thiếu hai dấu hiệu đó thì đừng gọi là bi dính.'},
      {h:'Vì sao vẫn nên biết về nó', p:'Giá trị của kiến thức này chủ yếu nằm ở tâm lý: bạn có lời giải thích đúng cho một sự kiện khó hiểu, và khỏi tự làm sứt lòng tin vào cú đánh của mình. Người không biết có bi dính sẽ mất niềm tin sau vài cú kiểu này, mà mất niềm tin thì hỏng cả buổi. (Xem "Buông tay và tin cú đánh".)'},
    ]},
  {key:'tec_aimcomp', tag:'Kỹ thuật', title:'Bù trừ độ lệch: xoay tay sau, xoay tay trước và chốt xoay',
    intro:'Biết có squirt và swerve là bước một; bước hai là làm gì với chúng. Có ba cách bù trừ, mỗi cách có nguyên lý riêng và chỗ dùng riêng. Phần này nặng kỹ thuật nhất trong mục, nhưng cũng cho lợi thế lớn nhất, vì rất ít người chơi phong trào từng học có hệ thống.',
    body:[
      {h:'Chốt xoay tự nhiên của cây cơ là gì', p:'Mỗi cây cơ có một khoảng cách đặc trưng, gọi là chiều dài chốt xoay tự nhiên: đặt cầu tay đúng ở khoảng cách đó và xoay cây cơ quanh cầu tay để tạo áp phê thì độ lệch hướng cơ do cú xoay vừa vặn triệt tiêu squirt. Cây cơ tự bù cho chính nó. Cơ có squirt lớn cho chốt xoay ngắn; ngọn cơ chống lệch cho chốt xoay dài, thường vào khoảng trên dưới 30cm tuỳ cây.'},
      {h:'Xoay tay sau (BHE): cách thường dùng nhất', p:'Ngắm như thể sẽ đánh tâm bi, giữ nguyên cầu tay, rồi chỉ dịch tay cầm phía sau sang bên để đầu cơ trượt tới điểm chạm lệch tâm mong muốn. Cây cơ xoay quanh cầu tay nên hướng cơ tự đổi một lượng đúng bằng lượng cần bù. Muốn chuẩn thì cầu tay phải dài gần bằng chiều dài chốt xoay của cây cơ. Vì vậy độ dài cầu tay không thể đặt tuỳ tiện.'},
      {h:'Xoay tay trước (FHE): dùng khi nào', p:'Ngược lại: giữ nguyên tay sau, dịch cầu tay sang bên để tạo lệch tâm. Cách này không bù squirt, thậm chí làm hướng cơ lệch thêm về phía bên có áp phê. Nghe như vô dụng, nhưng lại có ích đúng ở tình huống swerve sẽ bù quá tay, tức cú chậm, đường dài, cơ chếch. Ở đó FHE trả lại phần bù cần thiết.'},
      {h:'Kết hợp cả hai', p:'Thực tế phổ biến nhất: cầu tay của bạn ngắn hơn chốt xoay của cây cơ, nên chỉ dùng BHE thì bù chưa đủ. Khi đó, dùng phần lớn BHE cộng một chút FHE, hoặc chấp nhận chỉnh đường ngắm bằng cảm giác. Người chơi trình cao gần như luôn dùng một tổ hợp, hiếm ai dùng riêng một cách.'},
      {h:'Ngắm song song: đơn giản nhưng phải học lượng bù', p:'Cách thứ ba: giữ cây cơ song song với đường ngắm gốc rồi dịch cả cây sang bên. Cách này không tự bù gì cả, nên bạn phải tự cộng thêm một lượng ngắm lệch theo kinh nghiệm. Phần lớn người chơi lâu năm chưa học lý thuyết đang làm đúng như vậy: bù bằng cảm giác đã tích luỹ. Cách này hiệu quả, nhưng chỉ đúng với một cây cơ và mất nhiều năm mới hình thành.'},
      {h:'Cách đo chốt xoay của cây cơ bạn', p:'Đặt bi cái cách băng đối diện một quãng vừa phải, ngắm một mục tiêu cụ thể trên băng. Đánh với áp phê tạo bằng kỹ thuật xoay tay sau, thử vài độ dài cầu tay khác nhau: ngắn, vừa, dài. Độ dài cầu tay nào đưa bi cái tới đúng mục tiêu ban đầu thì đó là chốt xoay của cây cơ. Đánh nhanh và cự ly ngắn để bớt ảnh hưởng của swerve.'},
      {h:'Đừng học bù trừ trước khi cú vung ổn định', p:'Cảnh báo quan trọng: mọi kỹ thuật bù trừ đều giả định đầu cơ đi thẳng và chạm đúng điểm định chạm. Cú vung còn lệch ngẫu nhiên thì bù trừ chỉ chồng thêm một biến nữa lên mớ hỗn độn. Hãy làm xong phần cú vung trước. Cũng vì thế mà bài “Cú vung thẳng” đứng đầu mục này, trước bài bù trừ.'},
      {h:'Kết luận thực dụng', p:'Với đa số người chơi, thứ tự đúng là: (i) đánh tâm bi bất cứ khi nào có thể, xoá sạch bài toán; (ii) khi cần áp phê, dùng một cây cơ duy nhất đủ lâu để tay học lượng bù; (iii) đo chốt xoay của cây cơ đó và chỉnh độ dài cầu tay cho gần với chốt xoay, để BHE làm việc thay bạn. Ba bước này đưa bạn đi xa hơn hẳn phần lớn người chơi phong trào.'},
    ]},
  {key:'tec_cloth', tag:'Kỹ thuật', title:'Nỉ, độ ẩm và tốc độ bàn: bàn hôm nay khác bàn hôm qua',
    intro:'Cùng một cú đánh cho hai kết quả khác nhau trên hai cái bàn, và người chơi thường đổ cho phong độ. Thực ra mặt nỉ là một biến số vật lý lớn ngang kỹ thuật của bạn: nỉ quyết định bi lăn bao xa, xoáy sống bao lâu, cú trô còn về được không. Người chơi trình cao dành năm phút đầu buổi để đo cái bàn trước mặt; người chơi phong trào nhảy thẳng vào ván một rồi thắc mắc.',
    body:[
      {h:'Nỉ nhanh và nỉ chậm khác nhau ở đâu', p:'Nỉ mới, mịn, căng và khô cho ma sát thấp: cùng lực thì bi lăn xa hơn, xoáy sống lâu hơn, cú trô ăn hơn, và bi cái trôi nhiều hơn dự tính. Nỉ cũ, xù, ẩm, bám bụi lơ thì ngược lại: cùng lực đó bi đi ngắn hơn, xoáy tắt sớm, cú trô chết giữa đường. Chênh lệch giữa hai loại bàn có thể lớn tới mức phải đổi hẳn một nấc lực.'},
      {h:'Độ ẩm là biến số bị xem nhẹ nhất', p:'Sợi nỉ hút ẩm từ không khí. Quán ẩm hoặc trời mưa làm nỉ nặng hẳn: bi đi ngắn, throw tăng, băng cũng bớt nảy. Độ ẩm còn đổi ngay trong buổi, nên cùng một bàn, buổi sáng và buổi tối có thể khác nhau rõ. Chơi vài tiếng mà tự dưng non lực hàng loạt thì hãy nghĩ tới độ ẩm trước khi nghĩ tới tay mình.'},
      {h:'Hướng sợi nỉ', p:'Nỉ có hướng dệt, nên bi lăn xuôi chiều sợi đi hơi khác so với ngược chiều, rõ nhất ở cú rất nhẹ và ở đoạn cuối khi bi sắp dừng. Trên bàn chất lượng cao, bảo dưỡng tốt, ảnh hưởng này nhỏ. Trên bàn quán cũ, ảnh hưởng đủ lớn để làm hỏng những cú điều bi tinh tế. Biết thì tính vào, đừng lấy làm cớ.'},
      {h:'Quy trình đo bàn trong năm phút', p:'Trước trận, làm ba phép đo: (i) đẩy bi cái từ băng này sang băng kia, xem cần lực nào để bi về đúng chỗ cũ, để đo tốc độ bàn; (ii) một cú trô cự ly vừa, xem bi cái lùi được bao xa, để đo ma sát và độ bám; (iii) một cú vào băng chéo không xoáy, xem góc ra, để đo độ nảy băng. Ba phép đo này định lại cả thang lực của bạn cho buổi hôm đó.'},
      {h:'Bàn nhanh buộc đổi cả chiến thuật lẫn lực', p:'Trên bàn nhanh, bi cái trôi nhiều nên đường ra bi dài hơn dự tính và nguy cơ chết cái tăng; hãy chọn đường ngắn hơn và lực nhẹ hơn hẳn. Trên bàn chậm, bạn phải đánh mạnh hơn mới tới nơi, mà đánh mạnh thì kiểm soát kém đi; hãy ưu tiên phương án ít băng và chấp nhận vùng ra bi rộng hơn. Bàn đổi thì phương án tối ưu cũng đổi.'},
      {h:'Bi cũng là một phần của phương trình', p:'Bi bẩn, bi trầy, bi không cùng bộ đều làm ma sát và throw thay đổi. Bàn quán thường có bi phủ một lớp lơ mỏng làm throw lớn hơn hẳn bàn thi đấu. Tập ở nhà với bi sạch rồi ra quán đánh thì hãy chuẩn bị tinh thần là cú cắt sẽ đi non hơn bạn quen.'},
      {h:'Đừng mang hiệu chỉnh từ bàn này sang bàn khác', p:'Sai lầm phổ biến của người tập chăm: xây một cảm giác lực rất tinh trên bàn quen, ra bàn lạ vẫn giữ nguyên cảm giác đó trong hai ván đầu, thua liền hai ván rồi mới bắt đầu chỉnh. Quy tắc: mỗi lần đổi bàn là một lần đo lại, không có ngoại lệ. (Xem "Vào trận chậm, nóng máy muộn" ở mục Tâm lý.)'},
      {h:'Ghi lại đặc tính từng bàn hay chơi', p:'Hay chơi ở vài chỗ cố định thì hãy ghi vào Nhật ký đặc tính từng bàn: nhanh hay chậm, băng nảy nhiều hay ít, bi sạch hay bẩn. Lần sau tới, bạn nạp lại hiệu chỉnh trong một phút, khỏi phải dò lại từ đầu. Rất ít người chuẩn bị kiểu này, và nó cho lợi thế thật ngay từ ván đầu tiên.'},
    ]},
  {key:'tec_rail', tag:'Kỹ thuật', title:'Băng: góc ra không bằng góc vào',
    intro:'Ai cũng được dạy là bi nảy khỏi băng với góc ra bằng góc tới, như ánh sáng phản xạ trên gương. Điều đó chỉ gần đúng trong một trường hợp hẹp: bi trượt, tốc độ vừa, không xoáy. Trong thi đấu thật, gần như không cú nào rơi vào trường hợp đó. Ở băng, mọi thứ bạn làm với bi cái (lực, xoáy dọc, xoáy ngang) hiện ra thành sai số, và tay nghề cũng lộ rõ nhất ở đây.',
    body:[
      {h:'Băng đàn hồi, khác mặt gương', p:'Băng làm bằng cao su đàn hồi: bi nén vào, băng biến dạng, rồi đẩy bi ra. Trong khoảnh khắc tiếp xúc đó, mọi loại xoáy trên bi đều tác động qua lại với mặt băng và làm đổi hướng ra. Vì thế quy tắc góc tới bằng góc ra chỉ nên dùng làm điểm khởi đầu để ước lượng, đừng tin như một công thức.'},
      {h:'Lực đổi góc ra', p:'Quy tắc thực dụng đã được xác nhận rộng rãi: đánh nhẹ thì bi ra góc rộng hơn, đánh mạnh thì góc hẹp lại. Lý do là ở cú mạnh, bi nén sâu vào băng và bị đẩy ra theo hướng vuông góc hơn. Hệ quả: cùng một đường ngắm vào băng, sai lực là sai điểm ra. Vì vậy các cú nhiều băng cần cảm giác lực tốt hơn hẳn.'},
      {h:'Xoáy dọc đổi góc ra', p:'Bi cái đang lăn tới (xoáy theo) sẽ chồm ra khỏi băng và đi dài hơn dự tính. Bi cái mang xoáy ngược bị băng hãm lại và ra ngắn hơn, thậm chí giật lùi ở cú chạm gần vuông góc. Như vậy điểm chạm dọc trên bi cái, thứ bạn chọn để điều bi trước băng, vẫn còn tác dụng sau băng.'},
      {h:'Xoáy ngang đổi góc ra mạnh nhất', p:'Áp phê tác động lên góc ra rõ nhất. Áp phê thuận chiều với hướng bi lăn dọc băng làm góc ra rộng ra và bi chạy nhanh hơn sau băng. Áp phê ngược chiều làm góc ra hẹp lại và hãm bi. Áp phê vừa là công cụ mạnh nhất để bẻ đường bi cái, vừa là nguồn sai số lớn nhất; và xoáy ngang sống rất dai nên vẫn còn tác dụng ở băng thứ hai, thứ ba.'},
      {h:'Vì sao đường nhiều băng khó gấp bội', p:'Mỗi lần chạm băng là một lần nhân sai số: sai lực, sai xoáy, sai góc vào đều bị khuếch đại. Sai một độ ở băng thứ nhất thành sai vài độ ở băng thứ ba. Nguyên tắc “một băng hơn hai băng” ở mục Chiến thuật dựa trên đúng phép nhân sai số này, sở thích không liên quan.'},
      {h:'Băng cũng khác nhau giữa các bàn', p:'Độ cứng cao su, độ căng vải bọc băng, nhiệt độ phòng và tuổi của bàn đều làm băng nảy khác nhau. Bàn cũ thường có băng chết, bi ra ngắn và mất lực nhiều. Đo độ nảy băng là một trong ba phép đo bắt buộc đầu buổi. Đừng bao giờ mang cách tính băng ở bàn này sang bàn khác khi chưa kiểm lại.'},
      {h:'Hệ tính theo chấm chỉ là khung tham chiếu', p:'Các hệ tính đường băng theo chấm trên băng rất có ích để có một con số khởi đầu, nhưng được xây trên một điều kiện chuẩn: một tốc độ nhất định, một loại xoáy nhất định, một cái bàn nhất định. Hãy dùng hệ tính làm khung rồi hiệu chỉnh bằng quan sát của chính bạn ở bàn đó. Ai áp hệ tính một cách mù quáng sẽ thấy sai rồi kết luận nhầm là hệ tính vô dụng.'},
      {h:'Bài tập nền cho băng', p:'Bài đơn giản mà rất có giá trị: chọn một điểm vào băng cố định, đánh vào đó với ba mức lực và ghi lại ba điểm ra khác nhau. Rồi lặp lại với áp phê thuận, không áp phê, áp phê ngược. Chín kết quả đó là bản đồ băng cá nhân của bạn ở bàn đó. Sau vài buổi, bạn sẽ nhìn đường băng theo cách hoàn toàn khác. (Xem bài tập "Cú băng" và "Hệ chấm băng" ở tab Rèn luyện.)'},
    ]},
  {key:'tec_equipment', tag:'Kỹ thuật', title:'Cơ, đầu cơ và lơ: phần bạn kiểm soát được trước khi vào bàn',
    intro:'Dụng cụ không làm bạn giỏi lên, nhưng dụng cụ tệ chắc chắn kéo bạn lại. Dùng nhất quán còn quan trọng hơn chất lượng: một cây cơ tầm trung dùng suốt hai năm cho kết quả tốt hơn nhiều so với đổi ba cây cao cấp trong cùng thời gian, vì tay bạn học lượng bù trừ theo cây cơ, giá tiền không liên quan.',
    body:[
      {h:'Nhất quán quan trọng hơn chất lượng', p:'Mỗi cây cơ có lượng squirt riêng, chiều dài chốt xoay riêng, độ cứng và cảm giác riêng. Tay bạn học tất cả những thứ đó một cách vô thức qua hàng nghìn cú. Đổi cơ là xoá phần lớn những gì tay đã học. Nghiêm túc muốn lên trình thì hãy chọn một cây cơ vừa tay rồi gắn bó với nó; sự gắn bó ấy đáng giá hơn bất kỳ lần nâng cấp nào.'},
      {h:'Đầu cơ là bộ phận duy nhất chạm bi', p:'Toàn bộ ý định của bạn truyền qua vài milimet vuông đầu cơ. Đầu cơ mòn phẳng, chai bóng hoặc nứt thì không giữ được lơ, ma sát tụt, vùng an toàn trên bi cái co lại, và bạn trượt cơ nhiều hơn mà không hiểu vì sao. Kiểm tra đầu cơ hằng tuần mất năm phút mà cải thiện thấy được ngay.'},
      {h:'Giữ độ cong và độ nhám', p:'Giữ đầu cơ có độ cong tương đương mặt cong của một đồng xu nhỏ, để rìa đầu cơ còn chạm được vùng lệch tâm. Tạo nhám nhẹ định kỳ để lơ bám, nhưng đừng mài quá tay làm mất dáng. Đầu cơ quá mềm mòn nhanh và phải chỉnh liên tục; quá cứng thì khó giữ lơ. Chọn một độ cứng rồi giữ nguyên, vì đổi độ cứng đầu cơ cũng là đổi cảm giác lực.'},
      {h:'Lơ: cách bôi quan trọng hơn số lần bôi', p:'Xoay hộp lơ quanh đầu cơ để phủ đều cả mặt cong và rìa, đừng khoan thẳng xuống giữa. Rìa mới là chỗ tiếp xúc khi đánh lệch tâm, đúng lúc bạn cần ma sát nhất. Lơ trước mọi cú có xoáy. Lơ dày quá thì bột rơi lên bi và làm tăng bi dính, nên chỉ lơ vừa đủ.'},
      {h:'Ngọn cơ chống lệch: mua khi nào thì hợp lý', p:'Ngọn cơ đầu nhẹ giảm squirt thật, nhưng chỉ đáng tiền khi cú vung của bạn đã ổn định và bạn đã dùng áp phê có ý thức. Mua khi cú vung còn lệch ngẫu nhiên là mua một cải thiện mà bạn không đo được. Thứ tự hợp lý: sửa cú vung trước, dùng một cây cơ đủ lâu, rồi mới cân nhắc nâng cấp.'},
      {h:'Trọng lượng và độ dài cơ', p:'Cơ nặng cho cảm giác chắc và dễ đánh mạnh với biên độ nhỏ; cơ nhẹ cho cảm giác nhạy và dễ đánh tinh tế. Không có chuẩn chung cho mọi người; chỉ cần cây cơ để cẳng tay bạn đung đưa tự nhiên. Chiều dài phải hợp với chiều cao và sải tay; cơ quá ngắn ép bạn vào tư thế gò bó.'},
      {h:'Bảo quản', p:'Cơ cong thì coi như bỏ, xét về độ chính xác. Đừng dựng cơ tựa tường, đừng để trong xe nóng hoặc nơi ẩm, hãy dùng bao đựng. Lau thân cơ sau mỗi buổi để tay trượt mượt. Kiểm tra khớp nối đã chặt chưa trước khi chơi, vì khớp lỏng làm mất lực và mất cảm giác theo kiểu rất khó tìm ra nguyên nhân.'},
      {h:'Găng tay và bột trượt', p:'Tay ra mồ hôi thì cây cơ rít qua cầu tay và lực thất thường trong trận dài. Găng tay hoặc bột trượt giải quyết việc này rẻ và dứt điểm. Trong các cách cải thiện, ít cách nào lợi nhiều mà tốn ít như vậy, nhưng người chơi phong trào hay bỏ qua vì ngại trông cầu kỳ.'},
    ]},
  {key:'tec_aiming', tag:'Kỹ thuật', title:'Ngắm: bốn hệ thống và cách chọn một hệ để theo',
    intro:'Ngắm nối giữa chuyện muốn bi đi đâu và chuyện đặt cây cơ thế nào. Có nhiều hệ ngắm, và người chơi thường nhảy từ hệ này sang hệ khác mỗi khi trượt vài cú; làm vậy thì chắc chắn không bao giờ ngắm giỏi. Chọn được hệ đúng nhất chưa quan trọng bằng chọn một hệ rồi ở lại đủ lâu để tay tích luỹ lượng bù trừ cho throw và squirt.',
    body:[
      {h:'Bi ma: nền tảng của mọi hệ', p:'Hình dung một quả bi tưởng tượng đặt sát bi mục tiêu, nằm trên đường thẳng nối bi mục tiêu tới lỗ, ở phía đối diện lỗ. Đưa bi cái tới đúng chỗ quả bi tưởng tượng đó là bi mục tiêu vào lỗ. Cách nghĩ này trực quan nhất và là gốc của mọi hệ khác. Nhược điểm: rất khó hình dung chính xác một vật vô hình lơ lửng trên bàn, nhất là ở cự ly xa.'},
      {h:'Điểm chạm: chính xác về lý thuyết, khó về thực hành', p:'Xác định đúng điểm trên bi mục tiêu mà bi cái sẽ chạm vào, rồi đưa điểm tương ứng trên bi cái tới đó. Cách này rất chính xác về hình học nhưng có một cái bẫy: bạn nhìn điểm chạm ở góc chéo, không nhìn thẳng được, nên hay ước sai, nhất là ở cú cắt mỏng. Nhiều người dùng hệ này mà không biết mình đang sai hệ thống.'},
      {h:'Phần bi: hệ thực dụng nhất cho người đang tiến bộ', p:'Đừng tính góc, hãy nghĩ theo độ dày của cú: chạm đầy bi, ba phần tư, nửa bi, một phần tư, cực mỏng. Chỉ vài mức đó phủ gần hết tình huống, và mỗi mức đi kèm với một đường bi cái quen thuộc; riêng cú nửa bi cho góc tự nhiên rộng nhất và dễ lặp lại nhất. Hệ này mạnh vì gộp cả ngắm lẫn điều bi vào một khái niệm.'},
      {h:'Cảm giác qua lặp lại: đích đến của mọi hệ', p:'Người chơi trình cao cuối cùng đều ngắm bằng nhận dạng: nhìn thế bi là biết đặt cơ ở đâu, không tính toán gì. Khả năng đó là kết quả của hàng nghìn lần lặp với cùng một hệ, đâu phải năng khiếu. Mọi hệ ngắm chỉ là giàn giáo giúp bạn tới đó nhanh hơn; đổi hệ liên tục là tháo giàn giáo trước khi nhà xây xong.'},
      {h:'Không hệ nào tự bù throw và squirt', p:'Bài này muốn bạn nhớ nhất điều này: mọi hệ ngắm đều thuần hình học, trong khi bi thật bị throw và squirt kéo lệch. Như vậy hệ ngắm luôn cho bạn một đáp án hơi sai, và phần bù phải do kinh nghiệm bổ sung. Hiểu được điều này thì bạn thôi đổ lỗi cho hệ ngắm và bắt đầu tích luỹ lượng bù đúng cách.'},
      {h:'Ngắm khi đứng, xác nhận khi cúi', p:'Đường ngắm phải được chọn khi bạn còn đứng, lúc mắt bao quát được cả thế bi. Đã cúi xuống thì tầm nhìn bị nén, bạn gần như không đánh giá lại đường ngắm một cách khách quan được nữa; lúc đó chỉ nên xác nhận, đừng quyết định lại. Ai chọn lại đường ngắm sau khi đã cúi sẽ liên tục chỉnh vặt và mất niềm tin vào cú đánh.'},
      {h:'Ngắm sai hệ thống thì sửa được, ngắm loạn thì không', p:'Luôn trượt về cùng một phía là tin tốt: chỉ cần thêm một lượng bù cố định, và bạn sửa được trong một buổi. Trượt lung tung hai bên thì vấn đề nằm ở cú vung hoặc ở tư thế đặt đầu, ngắm không có lỗi. Phân biệt được hai trường hợp này trước khi sửa là tiết kiệm được hàng tháng trời.'},
      {h:'Bài đo cách ngắm của bạn', p:'Dựng cùng một cú cắt vừa, đánh 20 lần, ghi lại mỗi lần trượt về phía nào. Từ 15 lần trở lên cùng một phía là bạn có sai số hệ thống: hãy chủ động ngắm lệch đi một chút rồi đo lại. Phân bố đều hai bên thì quay về bài “Cú vung thẳng”. Trong các phép chẩn đoán người tự học tự làm được, đây là phép quan trọng nhất.'},
    ]},
  {key:'tec_preshot', tag:'Kỹ thuật', title:'Quy trình vào cú: biến kỹ thuật thành thứ lặp lại được',
    intro:'Mọi kiến thức trong mục này chỉ có giá trị khi bạn áp dụng được giống nhau ở cú thứ nhất và cú thứ hai trăm. Quy trình vào cú đảm bảo điều đó: một chuỗi bước cố định biến các quyết định phức tạp thành thói quen. Thiếu quy trình thì mỗi cú bạn đánh một kiểu hơi khác, và không học được gì từ kết quả vì không có gì để so.',
    body:[
      {h:'Quy trình còn là chuyện kỹ thuật', p:'Người ta hay xếp quy trình vào cú vào nhóm tâm lý, nhưng lý do kỹ thuật còn mạnh hơn: tư thế, độ dài cầu tay, số nhịp vung thử và tốc độ vung đổi từ cú này sang cú khác thì mọi lượng bù trừ bạn đã học đều hết áp dụng được. Có quy trình cố định thì kinh nghiệm mới tích luỹ được.'},
      {h:'Tách rõ hai giai đoạn: quyết định và thực hiện', p:'Đứng: quyết định tất cả, gồm lỗ nào, độ dày nào, điểm chạm nào, lực nào, bi cái đi đâu. Cúi: chỉ thực hiện, không quyết định lại. Ranh giới này phải rạch ròi. Ai mang việc quyết định xuống tư thế cúi sẽ do dự giữa cú, và do dự làm vỡ nhịp. Đã cúi mà thấy nghi ngờ thì hãy đứng dậy và bắt đầu lại, lần nào cũng rẻ hơn cố đánh. (Xem "Quy trình trước cú: quyết lúc đứng, cúi xuống chỉ để đánh".)'},
      {h:'Khung sáu bước', p:'Một khung dùng được ngay: (i) đọc bàn và chọn phương án khi đang đứng · (ii) chọn điểm chạm trên bi cái và mức lực, nói thành lời trong đầu · (iii) đặt chân theo đường ngắm · (iv) hạ thân dọc theo đường ngắm, đặt cầu tay · (v) hai hoặc ba nhịp vung thử đúng tốc độ định đánh, mắt kiểm điểm chạm · (vi) nhịp cuối mắt chuyển sang mục tiêu, dừng nhẹ, vung xuyên qua, giữ yên. Giữ đúng sáu bước này ở mọi cú.'},
      {h:'Nói thành lời điểm chạm và lực', p:'Một thói quen nhỏ mà tác dụng lớn: trước khi cúi, tự nhủ ngắn gọn kiểu “thấp một chút, lực ba, bi cái về vùng giữa”. Nói ra buộc bạn phải quyết, hết đánh theo cảm hứng, và để lại một bản ghi để sau cú bạn đối chiếu ý định với kết quả. Không có ý định rõ ràng thì không có gì để học.'},
      {h:'Đối chiếu ngay sau cú', p:'Sau mỗi cú, dành một giây so kết quả với ý định: bi cái dừng đúng vùng chưa, lệch về phía nào, quá hay non. Một giây đó biến buổi tập thành dữ liệu. Thiếu bước này thì bạn chỉ đang lặp lại, mà lặp lại không đối chiếu thì củng cố cả cái đúng lẫn cái sai như nhau.'},
      {h:'Quy trình phải trụ được dưới áp lực', p:'Giá trị thật của quy trình lộ ra ở cú quyết định, khi tim đập nhanh và tay muốn đánh vội. Đã lặp hàng nghìn lần thì cơ thể tự làm theo quy trình, không cần tới ý chí. Vì vậy người có quy trình vững ít sụp ở cú căng: họ chỉ cần làm đúng thứ đã quen, khỏi phải bình tĩnh hơn người khác. (Xem "Áp lực và khoảnh khắc căng" và "Dứt điểm".)'},
      {h:'Đứng dậy làm lại là một bước hợp lệ', p:'Đặt sẵn ba điều kiện bắt buộc đứng dậy: thấy nghi ngờ về đường ngắm, thấy tư thế không thoải mái, hoặc bị phân tâm giữa chừng. Coi đứng dậy là một bước hợp lệ trong quy trình, đừng coi là sự cố hay sự yếu đuối. Một lần đứng dậy tốn mười giây; một cú đánh trong nghi ngờ thường tốn cả ván.'},
      {h:'Rút gọn dần khi đã thuộc', p:'Ban đầu quy trình sẽ thấy rườm rà và chậm, chuyện đó bình thường và cần thiết. Sau vài tuần, các bước gộp lại thành một dòng liền mạch và bạn không còn phải nghĩ tới chúng. Đích cuối là quy trình biến khỏi ý thức mà vẫn được làm đủ; lúc đó toàn bộ sự chú ý của bạn dành được cho việc đọc bàn.'},
    ]},
  {key:'tec_calibrate', tag:'Kỹ thuật', title:'Tự hiệu chỉnh: đo sai số của chính bạn',
    intro:'Mọi con số trong mục này là số trung bình của môn bi-a nói chung. Số của riêng bạn thì khác: cây cơ của bạn có lượng squirt riêng, cú vung của bạn có độ trôi riêng, bàn bạn hay chơi có tốc độ riêng. Người lên trình nhanh nhất là người biến lý thuyết thành một bảng số của riêng mình, đọc nhiều chưa đủ. Bài này chỉ cách làm việc đó trong vài buổi.',
    body:[
      {h:'Nguyên tắc: mỗi lần chỉ đo một biến', p:'Phép đo chỉ có giá trị khi mọi thứ ngoài biến đang đo được giữ nguyên. Muốn đo squirt thì cố định lực, cự ly và cách vung, chỉ đổi lượng áp phê. Muốn đo lực thì bỏ hết xoáy. Đổi hai thứ cùng lúc thì kết quả chẳng nói lên điều gì, và phần lớn thời gian tập của người chơi phong trào không ra tiến bộ cũng vì lẽ đó.'},
      {h:'Phép đo 1: độ trôi của cú vung', p:'Cú thẳng đứng bi, cự ly một mét, đánh tâm, mười lần. Ghi bi cái nhích sang trái hay phải sau va chạm. Kết quả cho biết cú vung của bạn lệch về phía nào và bao nhiêu. Phải làm phép đo này đầu tiên, vì sai số này còn lớn thì mọi phép đo sau đều bị nhiễu.'},
      {h:'Phép đo 2: thang lực cá nhân', p:'Đẩy bi cái từ băng đầu này, tìm lực khiến bi dừng đúng ở băng đối diện, gọi là mức ba. Rồi tìm lực đi được một nửa quãng đó, gọi là mức hai; lực đi hết một vòng về chỗ cũ, gọi là mức bốn. Bạn vừa dựng được một thang lực gọi được tên, và từ đó mọi quyết định về lực đều nói được thành lời, hết đánh theo cảm hứng.'},
      {h:'Phép đo 3: điểm đứng bi theo cự ly', p:'Cú thẳng ở ba cự ly: nửa mét, một mét, hai mét. Với mỗi cự ly, tìm điểm chạm khiến bi cái đứng yên hoàn toàn sau va chạm. Ba điểm đó tụt thấp dần theo cự ly. Bảng ba số này thuộc loại công cụ điều bi thực dụng nhất, vì cú đứng bi là mốc gốc để tính cú theo và cú trô. (Xem "Trượt và lăn".)'},
      {h:'Phép đo 4: squirt của cây cơ', p:'Bi cái sát băng dọc, đánh dọc băng, cự ly ngắn, lực mạnh vừa, cơ giữ ngang nhất có thể, áp phê tối đa một bên. Đo bi cái dạt ra hay ép vào băng bao nhiêu. Lặp lại với nửa lượng áp phê. Hai con số này là đặc tính cây cơ của bạn, giữ nguyên cho tới khi bạn đổi cơ.'},
      {h:'Phép đo 5: chốt xoay của cây cơ', p:'Vẫn cú như trên, nhưng tạo áp phê bằng cách giữ nguyên cầu tay và chỉ dịch tay sau. Thử ba độ dài cầu tay khác nhau. Độ dài nào cho bi cái đi thẳng nhất tới mục tiêu ban đầu thì đó là chốt xoay. Chỉnh cầu tay quen dùng về gần con số đó là cây cơ tự bù squirt hộ bạn. (Xem "Bù trừ độ lệch".)'},
      {h:'Phép đo 6: bản đồ băng', p:'Chọn một điểm vào băng cố định, đánh vào đó ở ba mức lực, ghi ba điểm ra. Lặp lại với áp phê thuận và áp phê ngược. Chín điểm ra đó là bản đồ băng của bạn ở bàn đó. Sang bàn mới, làm lại rất nhanh: chỉ cần ba cú, khỏi đánh đủ chín.'},
      {h:'Ghi vào Nhật ký, đừng nhớ trong đầu', p:'Ghi mọi số đo vào Nhật ký trong app, kèm ngày và tên bàn. Trí nhớ về cảm giác phai rất nhanh và bị kết quả trận gần nhất bóp méo. Bảng số viết ra còn cho bạn thứ quý hơn: đo lại sau ba tháng và thấy mình đã tiến bộ ở đâu, điều mà cảm giác chủ quan không bao giờ nói thật.'},
      {h:'Đo lại định kỳ', p:'Đo lại toàn bộ khi có bất kỳ thay đổi nào: đổi cơ, thay đầu cơ, đổi bàn hay chơi, hoặc sau một đợt nghỉ dài. Ngoài ra cứ ba tháng đo lại một lần dù không có gì đổi, vì kỹ thuật của bạn cũng trôi dần mà bạn không nhận ra. Người tập có hệ thống khác người chỉ chơi nhiều ở đúng kỷ luật này.'},
    ]},
  {key:'tec_diagnose', tag:'Kỹ thuật', title:'Bi cái không tới đúng chỗ: truy lỗi ở đâu',
    intro:'Trong mục này, bài này được dùng nhiều nhất. Điều bi hỏng thì phản xạ thường gặp là đánh mạnh hơn, đánh thấp hơn hoặc đổi cách ngắm, tức là sửa mò. Sửa mò thì lúc được lúc không, và bạn không học được gì. Bài này cho một cây truy lỗi: bắt đầu từ triệu chứng, đi ngược về nguyên nhân, sửa đúng chỗ.',
    body:[
      {h:'Bước 0: phân loại hệ thống hay ngẫu nhiên', p:'Trước mọi chẩn đoán, đánh cùng một cú mười lần và xem sai số phân bố thế nào. Luôn lệch về cùng một phía là lỗi hệ thống: nguyên nhân nằm ở ngắm, ở vị trí đặt đầu hoặc ở lượng bù chưa đúng, sửa được nhanh. Lệch loạn hai bên là lỗi ngẫu nhiên: nguyên nhân nằm ở cú vung, cầu tay hoặc tay cầm, phải rèn lại nền, không bù trừ được. Nhầm hai loại này là nguồn gốc của nhiều năm luyện tập lãng phí.'},
      {h:'Triệu chứng: bi vào nhưng bi cái luôn đi quá', p:'Nguyên nhân thường gặp theo thứ tự: lực quá tay do chưa đo bàn hôm nay; đánh cao hơn ý định do cầu tay bị nhún; hoặc bàn nhanh hơn bàn quen. Kiểm bằng phép đo thang lực đầu buổi. Chỉ đi quá ở cú xa còn cú gần thì không là gần như chắc chắn bạn chưa hiệu chỉnh theo tốc độ bàn.'},
      {h:'Triệu chứng: trô không ăn', p:'Theo thứ tự khả năng: nắm cơ quá chặt làm cơ bị hãm tại điểm chạm; thiếu đưa cơ nên xoáy truyền ít; cầu tay nhấc lên đúng lúc chạm; đánh chưa đủ thấp; hoặc cự ly quá xa nên xoáy ngược đã tắt trước va chạm. Bốn nguyên nhân đầu đều thuộc kỹ thuật và sửa được ngay trong một buổi; nguyên nhân cuối là quy luật, phải chấp nhận và đổi phương án.'},
      {h:'Triệu chứng: cú thẳng dài hay trượt', p:'Cú thẳng dài thử thách đường thẳng của cú vung khắt khe nhất, vì không cho phép sai số góc nào. Trượt cùng một phía thì nghi vị trí đặt đầu so với cây cơ trước tiên, rồi tới độ trôi của cú vung. Trượt hai bên là cú vung chưa ổn định. Đừng đổ cho ngắm: cú thẳng thì không có gì để ngắm sai.'},
      {h:'Triệu chứng: cú có áp phê lúc vào lúc trượt', p:'Gần như lần nào cũng do squirt và swerve chưa được quản lý. Kiểm tra nhanh: đánh cùng cú đó ở hai mức lực rất khác nhau. Hướng bi cái đổi theo lực là bạn đã xác nhận có swerve tham gia. Trước mắt thì bỏ áp phê; lâu dài thì đo cây cơ và chỉnh cầu tay về gần chốt xoay.'},
      {h:'Triệu chứng: cú cắt luôn đi non', p:'Bi mục tiêu thường xuyên đi non hơn tính toán ở cú cắt chậm thì nhiều khả năng thủ phạm là throw do góc cắt mà bạn chưa bù. Thử ngắm mỏng hơn một chút, hoặc đánh mạnh hơn một nấc, hoặc thêm chút áp phê ngoài. Chỉ gặp trên bàn quán, bàn sạch thì không, thì càng chắc là throw do bi bẩn.'},
      {h:'Triệu chứng: đường băng luôn sai điểm ra', p:'Kiểm theo thứ tự: đã đo độ nảy băng của bàn này chưa; lực có ổn định không; có đang dính áp phê ngoài ý muốn không. Nguyên nhân thứ ba phổ biến và ngấm ngầm nhất: cú vung trôi nhẹ sang một bên thì mọi cú đều mang chút áp phê, và lỗi này chỉ lộ ra ở băng, cú ăn bi thường không thấy.'},
      {h:'Triệu chứng: đầu buổi tốt, cuối buổi loạn', p:'Lỗi này do thể trạng, kỹ thuật không có lỗi: mỏi làm tư thế cao dần, cầu tay lỏng dần, nhịp nhanh dần. Kiểm bằng cách quay phim cú vung ở đầu và cuối buổi rồi so. Cách chữa là nghỉ ngắn giữa hiệp, uống nước, và tập với cường độ hợp lý. (Xem "Chơi bi-a khi mệt" và "Giữ sức khi đánh giải cả ngày".)'},
      {h:'Quy tắc vàng của truy lỗi', p:'Mỗi lần chỉ đổi một thứ rồi đo lại. Đổi ba thứ cùng lúc mà thấy khá hơn thì bạn không biết thứ nào đã giúp, tới khi hỏng lại cũng không biết quay về đâu. Ở đây chậm mà chắc lại nhanh hơn thật: một tuần sửa đúng một khâu đáng giá hơn ba tháng sửa mò.'},
    ]},
  {key:'tec_practice', tag:'Kỹ thuật', title:'Cách tập điều bi cho thật sự lên trình',
    intro:'Giờ tập không tự chuyển thành trình độ. Rất nhiều người chơi vài trăm giờ một năm mà vẫn đứng yên, trong khi người khác tiến rõ với ít giờ hơn. Khác biệt nằm ở cách tổ chức buổi tập: có mục tiêu đo được, có phản hồi ngay, có độ khó vừa tầm, và có ghi chép. Bài này chỉ cách biến thời gian trên bàn thành tiến bộ.',
    body:[
      {h:'Đánh vu vơ chưa phải là tập', p:'Rải bi ra rồi đánh cho vui chỉ củng cố những gì bạn đã làm được và né những gì bạn chưa làm được, vì bản năng luôn chọn cú quen. Kết quả là bạn giỏi thêm ở chỗ vốn đã giỏi và vẫn dở ở đúng chỗ đang dở. Tập thật sự phải nhắm vào khâu yếu, mà khâu yếu thì đương nhiên là chỗ khó chịu.'},
      {h:'Mỗi buổi tập một mục tiêu duy nhất', p:'Chọn đúng một thứ cho cả buổi: hôm nay là đường thẳng cú vung, hôm sau là thang lực, hôm sau nữa là điểm đứng bi theo cự ly. Có một mục tiêu thì bạn đo được tiến bộ mà không bị nhiễu. Buổi tập ôm ba bốn thứ thường không tiến được thứ nào.'},
      {h:'Phải có điểm số, cảm giác chưa đủ', p:'Bài tập nào cũng phải quy ra một con số: mấy trên mười. Điểm số biến cảm giác mơ hồ thành dữ liệu, cho bạn thấy tiến bộ theo tuần và tháng, và quan trọng nhất là không cho bạn tự lừa mình. Tab Rèn luyện trong app đã có sẵn thang điểm và mục tiêu cho từng bài; hãy dùng, đừng tự chấm theo ấn tượng.'},
      {h:'Giữ độ khó ở vùng vừa tầm', p:'Bài quá dễ thì cơ thể không phải thích nghi, bài quá khó thì chỉ toàn thất bại và nản. Hiệu quả nhất là vùng bạn thành công khoảng sáu tới tám lần trên mười. Đạt gần tuyệt đối thì tăng độ khó ngay: kéo dài cự ly, thu hẹp vùng chấp nhận, thêm điều kiện. Dưới bốn thì hạ xuống một nấc, đừng cố.'},
      {h:'Tập xen kẽ hiệu quả hơn tập lặp một khối', p:'Đánh một trăm lần cùng một cú cho cảm giác tiến bộ nhanh trong buổi nhưng nhớ kém. Xoay vòng giữa vài dạng cú khác nhau thì trong buổi thấy khó hơn, nhưng giữ được lâu hơn và mang vào thi đấu tốt hơn, vì thi đấu không bao giờ cho bạn cùng một cú hai lần liên tiếp. Chấp nhận khó chịu để đổi lấy kết quả thật.'},
      {h:'Tập dưới áp lực tự tạo', p:'Kỹ thuật chỉ có giá trị khi trụ được ở cú quan trọng. Hãy tự tạo áp lực: đặt điều kiện phải đạt bao nhiêu mới được về, chơi ghost game (tự đấu với bàn), hoặc cá cược nhỏ với chính mình về số lần lặp. Kỹ năng học lúc thoải mái không tự chuyển sang lúc căng; phải học trong điều kiện gần giống lúc dùng.'},
      {h:'Chia thời gian theo tỉ lệ có chủ đích', p:'Một cách chia hợp lý cho người muốn lên trình nghiêm túc: khoảng một phần ba cho nền tảng cú vung và điểm chạm, một phần ba cho điều bi và lực, một phần ba cho chơi thật hoặc ghost game. Người chơi phong trào thường dồn gần hết vào phần thứ ba, nên họ vui mà không tiến.'},
      {h:'Ghi chép là phần bắt buộc', p:'Sau mỗi buổi ghi ba dòng: hôm nay tập gì, điểm bao nhiêu, phát hiện gì. Ba dòng đó nối các buổi tập rời rạc thành một quá trình. Thiếu ghi chép, bạn sẽ phát hiện lại cùng một điều bốn lần trong một năm và quên nó bốn lần. Dùng tab Nhật ký cho việc này.'},
      {h:'Kiên nhẫn với đường cong tiến bộ', p:'Sửa một khâu nền tảng thường làm bạn đánh tệ đi trong một tới hai tuần, vì cơ thể đang thay thói quen cũ. Hiện tượng này bình thường, và cho thấy việc sửa đang có tác dụng thật. Người bỏ cuộc ở giai đoạn này quay về thói quen cũ và mắc kẹt mãi ở đó. Biết trước điều này thì bạn mới vượt qua được. (Xem "Thoát khỏi giai đoạn sa sút" ở mục Tâm lý.) (Xem "Học bi-a và chọn thầy: tìm người dạy giỏi, đừng chỉ tìm người đánh giỏi".)'},
    ]},
  {key:'psy_intro', tag:'Tâm lý', title:'Đầu vững thì tay mới vững (bài dẫn nhập)',
    intro:'Kỹ thuật quyết định trần trình độ của bạn, còn tâm lý quyết định ngày thi đấu bạn mang được bao nhiêu phần của mức trần đó lên bàn. Hiếm ai thua vì không biết đánh cú đó; người ta thua vì lúc căng thì đánh khác lúc tập. Mục này chia 07 nhóm, đi từ nền tảng tới đường dài; mỗi mục dưới đây giới thiệu một nhóm, mở từng bài trong nhóm để đọc sâu. Hồ sơ tâm lý cơ thủ đỉnh cao nằm ở mục riêng bên cạnh, dựng từ phụ đề hàng chục video phỏng vấn: hai người cùng lên đỉnh thế giới bằng hai hệ thống gần như đối xứng nhau, nên đọc để đối chiếu với chính mình, đừng đọc để bắt chước. (Xem "Filler: tự tin dựng có chủ đích", "Gorst: quy trình bịt nỗi sợ trượt" và "Filler vs Gorst: hai lối tâm lý đối lập".)',
    body:[
      {h:'Vấn đề gốc: khoảng cách giữa lúc tập và lúc đấu', p:'Tự đo một lần cho cụ thể: cùng một cú, tập một mình vào 9/10, ra trận có tiền hoặc có người đứng xem thì còn 6/10. Tay bạn vẫn là tay đó, bàn vẫn là bàn đó, nên ba cú chênh lệch ấy không nằm ở kỹ thuật. Cả mục Tâm lý dựng lên để thu hẹp đúng khoảng cách này. Vì vậy, đọc mục này để tìm ra nhóm nào bên dưới đang làm riêng bạn mất điểm nhiều nhất, đừng đi tìm mẹo lấy lại bình tĩnh.'},
      {h:'Nền tảng và quy trình: thứ phải có trước tiên', p:'Chín bài về tập trung, hơi thở, lời tự nhủ, hình dung, chơi hết công lực, và bài khó nhất là buông tay để tin cú đánh. Nên đọc nhóm này đầu tiên, vì mọi kỹ năng tâm lý khác đều dựng trên nó: không giữ nổi sự chú ý ở cú đang đánh thì không bài nào phía dưới dùng được. (Xem "Tự tin và giữ bình tĩnh" và "Vào vùng dòng chảy".)'},
      {h:'Trước trận và khởi động: trận đấu bắt đầu trước cú đầu tiên', p:'Hai bài về chuẩn bị đầu óc trước giờ đánh và về kiểu người vào trận chậm, nóng máy muộn. Rất nhiều trận thua ngay trong ba ván đầu, lúc bạn còn dò bàn còn đối thủ đã đánh trôi tay. Chuẩn bị trước là cách rẻ nhất để khỏi phải gỡ về sau, vì gỡ luôn tốn sức hơn giữ.'},
      {h:'Áp lực và khoảnh khắc quyết định: bảy bài cho bảy kiểu căng', p:'Áp lực có nhiều kiểu: căng vì tự đòi mình phải thắng, vì tiền, vì có người xem, vì sắp dứt điểm, vì ngồi ngoài quá lâu rồi vào bàn với tay nguội, và nặng nhất là chết tay ở một cú cụ thể. Mỗi kiểu có cách xử riêng, chữa nhầm bài thì không ăn thua. (Xem "Toàn cú khó, nguội cơ" và "Sợ cú cụ thể và chết tay".)'},
      {h:'Cảm xúc, lỗi và phục hồi: bốn bài về chuyện sau khi hỏng', p:'Cú hỏng nào cũng bắt bạn trả hai thứ: mất lượt, và mất bình tĩnh trong vài cú tiếp theo. Thứ hai mới làm bạn thua trận. Nhóm này chỉ cách cắt cơn ngay tại chỗ, cách phân biệt đánh dở với gặp xui, và cách đứng dậy sau một trận thua đau mà không mang nó sang trận sau.'},
      {h:'Đối thủ và thế trận: năm bài về người ngồi bên kia', p:'Đọc cảm xúc đối thủ và giấu cảm xúc của mình, xử lý tiểu xảo, giữ đầu lạnh trên ghế chờ, và tâm lý riêng khi đánh kèo trên hoặc kèo dưới. Cả nhóm chung một nguyên tắc: đối thủ chỉ tác động được tới bạn qua sự chú ý của bạn, giữ được sự chú ý thì mọi tiểu xảo mất tác dụng. (Xem "Đánh kèo trên và kèo dưới".)'},
      {h:'Độ ổn định và phong độ đều: nhóm dày nhất, mười bài', p:'Nhóm này dành cho người đã đánh được nhưng ngày lên ngày xuống. Trọng tâm là nâng sàn, tức mức bạn vẫn đánh được vào ngày tệ, hơn là nâng đỉnh: đo dao động của chính mình, đối xử với mọi cú như nhau, giữ mức khi đổi bàn đổi quán, và thôi chỉnh kỹ thuật liên tục. (Xem "Độ ổn định", "Ổn định của QUYẾT ĐỊNH" và "Đầu vào đều thì đầu ra mới đều".)'},
      {h:'Đường dài và rèn luyện: năm bài cho quãng nhiều tháng', p:'Sức bền tâm lý trong trận dài, kỷ luật tập lúc hết hứng, cách đặt mục tiêu không tự làm khổ mình, dấu hiệu kiệt sức, và cách thoát khỏi giai đoạn sa sút kéo dài. Nhóm này ít gấp nhất nên hay bị bỏ qua, trong khi chính nó quyết định ba năm nữa bạn còn chơi bi-a hay không. (Xem "Chọn một thể loại mà chín" và "Trở lại sau kỳ nghỉ dài".)'},
      {h:'Cách dùng mục này', p:'Đừng đọc lần lượt hơn bốn chục bài. Mở tab Nhật ký, xem lại ba trận gần nhất, ghi ra lý do mất điểm nhiều nhất, rồi chỉ đọc đúng nhóm tương ứng. Mỗi lần chỉ mang một thứ vào bàn, giữ vài buổi cho thành phản xạ rồi mới lấy thêm thứ khác. Dùng tab Ôn luyện để nhắc lại, vì kiến thức tâm lý đọc xong quên rất nhanh, mà bạn lại cần nó đúng lúc đang căng nhất.'},
    ]},
  {key:'psy_coldchance', tag:'Tâm lý', title:'Toàn cú khó, nguội cơ, rồi run lúc có cơ hội',
    intro:'Cảnh rất quen: cả trận vào bàn toàn phải đá băng, nhảy bi, gỡ bi khó, không có cú nào trơn tru để ấm tay, nên cơ nguội và mất nhịp. Rồi khi một cơ hội ngon hiếm hoi tới, đầu bạn thổi nó thành cú sống còn; tay đang lạnh gặp áp lực cao thì run, và bạn hỏng đúng cú đáng lẽ dễ. Vòng lặp này có thật và gỡ được: giữ ấm tay lúc gặp cú khó, hạ sức nặng của cú lúc gặp cú dễ.',
    body:[
      {h:'Hiểu vòng lặp để cắt nó', p:'Gặp cú khó, cơ nguội, mất nhịp, cơ hội tới thì hồi hộp, hỏng cú dễ, rồi càng ít cơ hội. Cú dễ hoá khó vì bạn chờ nó quá lâu nên gán cho nó sức nặng quá lớn, cộng thêm tay đang nguội: đúng công thức của run tay (choke). Gọi được tên vòng lặp là bước đầu để phá nó.'},
      {h:'Cú khó nào cũng đánh nghiêm túc', p:'Đừng đánh cú đá băng hay nhảy bi theo kiểu buông xuôi, nghĩ kiểu gì cũng trượt. Chính những cú này là lúc bạn giữ tập trung và giữ tay hoạt động. Làm đủ quy trình trước cú đánh (pre-shot routine) ở cả cú khó; nghiêm túc từng cú thì cơ không nguội và đầu không rời trận. (Xem "Chơi 100% công lực".)'},
      {h:'Giữ quy trình giống hệt ở mọi cú', p:'Đá băng, nhảy bi hay cú dễ đều dùng một chuỗi động tác trước cú. Lặp chuỗi này đều đặn thì nhịp tay và đầu được giữ, tay không nguội, và không cú nào thành sự kiện đặc biệt. Cú dễ đi đúng quy trình như cú khó thì thôi làm bạn run. (Xem "Tập trung và ở hiện tại".)'},
      {h:'Coi cú khó là bài tập ngay trong trận', p:'Đang nghĩ “lại toàn bi khó, chán và nản” thì đổi sang “mỗi cú khó là một lần luyện đá băng, nhảy bi, gỡ khó ngay trong trận”. Cách nghĩ này giữ được cả động lực lẫn tập trung, và bạn giỏi lên thật ở đúng những cú đó. Nản làm tay nguội nhanh nhất, nên đổi cách nghĩ để khỏi nản. (Xem "Sợ cú cụ thể và chết tay").'},
      {h:'Đặt mục tiêu vừa tầm cho cú khó', p:'Cú đá băng hay cú khó ít khi vào, nên đừng chấm mình bằng vào hay trượt. Đặt mục tiêu vừa tầm: chạm đúng bi (không phạm lỗi), để lại thế an toàn, hoặc đưa bi cái về chỗ dễ đánh. Vào lỗ thì coi như được thêm. Mục tiêu vừa tầm làm bạn bớt căng và bớt đánh ẩu. (Xem "Cú hai đường" trong "Khi nào tấn công, khi nào bỏ" và "Đánh thủ".)'},
      {h:'Khi cơ hội tới, hạ sức nặng của cú xuống', p:'Đầu sẽ hét lên “cú quyết định, không được hỏng”, và chính câu đó làm tay cứng. Tự nhủ ngược lại: “chỉ là một cú như hàng trăm cú tôi từng đánh vào”. Dồn chú ý vào thứ cụ thể bạn điều khiển được, như điểm chạm và đưa cơ thẳng, đừng nghĩ tới hậu quả. (Xem "Áp lực ở cú hoặc ván quyết định" trong "Áp lực và khoảnh khắc căng".)'},
      {h:'Đừng vồ lấy cơ hội, chậm lại một nhịp', p:'Chờ lâu nên khi có cú dễ, bạn muốn kết thúc cho nhanh, rồi vội, rồi hỏng. Đúng lúc này càng phải chậm lại và làm đủ quy trình. Cơ hội càng hiếm càng đáng được đánh cẩn thận. Nhắc mình: “có thời gian, làm đúng quy trình”. (Xem "Buông tay và tin cú đánh".)'},
      {h:'Một hơi thở và một câu neo trước cú cơ hội', p:'Ngay trước cú ngon: đứng thẳng, thở ra một hơi thật dài để hạ adrenalin và nhịp tim, buông vai, nói một từ khoá (“mượt” hoặc “chạm”), rồi mới cúi xuống. Chuỗi này giúp tay đang nguội và run ấm lại, tĩnh lại, đủ để đánh chuẩn. Nút ⟳ Reset (thở) trong app chạy đúng chuỗi này. (Xem "Hơi thở và điều tiết hưng phấn".)'},
      {h:'Giữ tay ấm giữa các lượt', p:'Cơ nguội một phần vì ngồi ghế lâu. Giữa lượt, khẽ nhấp cơ trong không khí, nắm chặt rồi thả bàn tay, thở đều vài hơi để giữ nhịp; đầu lượt mới, đánh thử trong đầu một cú chắc vài giây cho nóng lại. Đừng để người nguội hẳn lúc chờ. (Xem "Vào trận chậm, nóng máy muộn" và "Sức bền tâm lý cho trận dài".)'},
      {h:'Tập đúng tình huống này', p:'Ở nhà, tự dựng bài mô phỏng: đánh xen vài cú khó (đá băng, nhảy bi, bi sát băng) rồi bất ngờ đặt một cú dễ, tập đánh chuẩn cú dễ ngay sau chuỗi khó để tái tạo cảm giác cơ hội tới lúc tay đã nguội. Lặp nhiều lần thì ra trận thật, cú cơ hội không còn làm bạn run. Ghi tiến bộ vào Nhật ký. (Xem "Giải mẫn cảm bằng tập lặp" trong "Sợ cú cụ thể và chết tay").'},
    ]},
  {key:'serious', tag:'Tâm lý', title:'Chơi 100% công lực: không cú nào hời hợt',
    intro:'Muốn luôn chơi với 100% công lực và sự nghiêm túc, cần hiểu đúng một điểm: cú nào cũng làm đủ 100% quy trình, còn đầu óc không cần căng 100% ở mọi cú. Cố gồng từ đầu tới cuối thì sẽ mệt, đuối, rồi tới bi quyết định lại sựng. Cơ thủ bản lĩnh không căng suốt trận; họ lạnh, đều tay và có kỷ luật.',
    body:[
      {h:'Hiểu lại thế nào là 100% công lực', p:'100% công lực không có nghĩa là đánh thật chậm, nghĩ thật nhiều, siết người, cố chứng minh mình hay, hay đòi cú nào cũng hoàn hảo.\n100% công lực nghĩa là: cú nào cũng có quyết định rõ, cú nào cũng vào tư thế nghiêm túc, cú nào cũng ra ngọn dứt khoát, cú nào đánh xong cũng chấp nhận kết quả. Kiểu nghiêm túc này giữ được lâu.'},
      {h:'Chỉ kiểm soát 5 thứ', p:'Trước mỗi cú, bạn chỉ kiểm soát được đúng 5 thứ:\n1) Chọn lỗ. 2) Chọn vùng đưa bi cái tới. 3) Chọn lực. 4) Chọn tâm bi, trô, cu lê hay áp phê. 5) Vào tư thế và đánh đúng nhịp.\nNgoài 5 thứ đó thì bỏ hết: đối thủ đánh hay, đang dẫn hay bị dẫn, có người xem, cú trước trượt, sợ thua.\nCâu neo: “Tôi không cần kiểm soát trận đấu. Tôi chỉ cần kiểm soát cú đánh này.”'},
      {h:'Cú nào cũng phải đi đủ các bước', p:'Không đánh cú nào hời hợt, kể cả bi dễ: đứng sau bi cái, nhìn đường bi, chọn vùng cho bi cái, vào tư thế, nhấp cơ 2-3 lần, dừng nhẹ, ra ngọn. Không cần lâu, nhưng phải đủ.\nTừ nay chia cú ra 2 loại: cú có quy trình là cú nghiêm túc; cú không có quy trình là lỗi kỷ luật, kể cả khi bi vào. Nhiều người tưởng vào là tốt, nhưng vào lỗ bằng sự cẩu thả là đang nuôi thói quen xấu.'},
      {h:'Đừng chờ sắp thua mới nghiêm túc', p:'Kiểu quen thuộc: đánh hời hợt tới lúc sắp thua mới tập trung, vì đầu chỉ coi nguy hiểm là lúc cần dồn sức. Phải đổi lại: cú dễ cũng là cú rèn bản lĩnh và rèn sự chuyên nghiệp. Chỉ nghiêm túc khi bị dồn vào chân tường thì bạn sẽ mãi cần áp lực mới chơi hay. Cơ thủ lì tự đặt chuẩn cho mình, không chờ hoàn cảnh ép.'},
      {h:'Thang năng lượng 3 mức', p:'Để nghiêm túc 100% mà không kiệt sức, đừng dồn 100% đầu óc cho mọi cú:\n• Mức 1, bi dễ: làm đúng quy trình, đánh gọn, không phân tích sâu.\n• Mức 2, bi chuyển hình: tính kỹ hơn vì nó quyết định bi tiếp theo.\n• Mức 3, bi then chốt: bi khó, bi 8/9/10, phá cụm, chạy đạn, ván hill-hill (hai bên cùng chỉ còn thiếu một ván); lúc này mới dùng tập trung cao độ.\nVẫn nghiêm túc từng cú, nhưng không đốt hết sức từ đầu trận. (Xem thêm "Sức bền tâm lý cho trận dài".)'},
      {h:'Tự đặt luật phạt sự hời hợt', p:'Muốn nghiêm túc thật thì phải có luật. Khi tập hoặc đánh kèo nhẹ:\n• Luật 1: đánh bi dễ mà không đứng sau bi cái quan sát đủ thì tự trừ 1 điểm kỷ luật.\n• Luật 2: vào tư thế rồi còn đổi ý, chỉnh vặt quá nhiều thì đứng dậy làm lại.\n• Luật 3: trượt xong mà phản ứng, than, tiếc, giải thích thì mất 1 điểm tinh thần.\nMỗi buổi, ngoài chuyện thắng thua, mục tiêu là giữ được điểm kỷ luật tinh thần.'},
      {h:'20 giây trước trận', p:'Trước khi đánh, đọc trong đầu: “Hôm nay tôi không đánh cho vui kiểu hời hợt. Tôi đánh để rèn cái đầu. Tôi không quan tâm tỉ số, không quan tâm đối thủ, không tiếc cú đã qua. Tôi chỉ làm đúng cú đánh hiện tại. Bi dễ cũng nghiêm túc, bi khó cũng bình tĩnh. Trước khi vào tư thế thì chọn kỹ, đã vào tư thế thì tin và đánh.” Dùng bi-a để rèn tập trung, kỷ luật và bản lĩnh, đừng chỉ dùng nó để chứng minh mình lên hạng.'},
      {h:'Sau mỗi ván chỉ hỏi 3 câu', p:'Đừng phân tích lan man. Hỏi đúng 3 câu:\n1) Có cú nào tôi đánh hời hợt không?\n2) Có cú nào tôi vào tư thế rồi vẫn phân vân không?\n3) Có cú nào tôi phản ứng cảm xúc không?\nCó thì sửa ngay ván sau. Không tự trách, chỉ ghi nhận một cách lạnh lùng: “Lỗi kỷ luật. Sửa cú tiếp theo.”'},
      {h:'Bài 7 ngày tập thói quen nghiêm túc', p:'Trong 7 ngày, mỗi buổi tập hay chơi chỉ chấm một chỉ số: tỉ lệ cú đánh có đủ quy trình.\n• Ngày 1-2: đạt 70%.\n• Ngày 3-4: đạt 80%.\n• Ngày 5-6: đạt 90%.\n• Ngày 7: giữ 90% kể cả khi mệt, đang dẫn, đang thua, hoặc có người xem.\nGiữ được 90% đều rồi thì bạn không cần gồng nữa, nghiêm túc đã thành thói quen mặc định. (Chấm bằng bài tập "Điểm kỷ luật" trong Rèn luyện.)'},
      {h:'Câu khoá', p:'“100% công lực không phải là gồng 100% sức. 100% công lực là không có cú nào bị đánh bằng sự hời hợt.”\nVào bàn với thái độ: ít nói, ít phản ứng, quyết rõ, vào tư thế chắc, ra ngọn dứt khoát, đánh xong thì buông.\nĐó là kiểu cơ thủ lạnh, lì và đáng sợ.'},
    ]},
  {key:'phy_intro', tag:'Thể trạng', title:'Cơ thể quyết định bao nhiêu phần trăm khả năng thật được dùng (bài dẫn nhập)',
    intro:'Bi-a nhìn bề ngoài là môn tĩnh, nhưng cơ thể phải cấp đều ba thứ suốt nhiều giờ: thị giác chiều sâu ổn định, một cánh tay lặp lại được cùng một quỹ đạo hàng trăm lần, và đủ năng lượng cho não giữ chú ý. Cả ba đều tụt trước khi bạn kịp thấy mệt. Mục này gom những thứ nằm ngoài kỹ thuật nhưng quyết định hôm nay bạn dùng được bao nhiêu phần trăm trình thật của mình.',
    body:[
      {h:'Vì sao môn tĩnh vẫn cần thể lực', p:'Một trận bốn tiếng gồm vài trăm lần cúi xuống rồi đứng lên, lần nào lưng dưới, hông và chân cũng phải giữ nguyên tư thế trong khi tay chuyển động độc lập. Thiếu sức bền thì tư thế xấu dần từ ván thứ ba trở đi, và tư thế xấu gây sai lệch mà lúc đang chơi không ai nhìn thấy. (Xem "Tư thế và đường thẳng cơ thể: nền móng không ai nhìn thấy".)'},
      {h:'Thứ tự ưu tiên nếu chỉ sửa được một thứ', p:'Xếp theo mức tác dụng trên mỗi phần công bỏ ra: giấc ngủ đứng đầu, rồi tới nước và bữa ăn, rồi mới tới thể lực nền và khởi động. Ngủ đứng đầu vì nó chạm cùng lúc cả ba thứ là thị giác, độ chính xác của động tác và khả năng kiềm chế cảm xúc, còn mỗi yếu tố kia chỉ chạm được một phần. (Xem "Giấc ngủ: biến số ảnh hưởng phong độ mạnh nhất".)'},
      {h:'Cơ thể tụt trước khi cảm giác kịp báo', p:'Cảm giác mệt chỉ xuất hiện sau khi hiệu suất đã đi xuống một quãng, nên lúc bạn thấy mệt thì đã trượt vài cú vì mệt rồi. Cách duy nhất để đi trước cảm giác là làm theo lịch, đừng đợi cảm nhận: uống nước, ăn nhẹ, nghỉ đều theo mốc thời gian.'},
      {h:'Phân biệt buổi dở vì đầu với buổi dở vì thân', p:'Buổi dở vì tâm lý thường lệch theo tình huống: hỏng ở cú quan trọng, hỏng khi bị dẫn, hỏng khi có người xem. Buổi dở vì thể trạng thì lệch đều: cú nào cũng kém hơn một chút, kể cả cú không có sức ép gì. Nhận đúng nhóm nguyên nhân mới sửa đúng chỗ. (Xem "Đo độ ổn định của chính mình".)'},
      {h:'Ba dấu hiệu cho biết lỗi nằm ở cơ thể', p:'(i) Cú dễ trượt nhiều hơn cú khó một cách bất thường. (ii) Lực tay lúc quá lúc non trong cùng một ván. (iii) Phải nhìn lâu hơn thường lệ mới thấy rõ điểm chạm. Có hai trong ba dấu hiệu thì hôm đó đừng đi sửa kỹ thuật, hãy hạ mức chơi xuống một bậc. (Xem "Nâng sàn phong độ".)'},
      {h:'Chỗ nối với phần tâm lý', p:'Thể trạng kém làm tay kém, và còn hạ ngưỡng chịu bực xuống; ngưỡng chịu bực thấp mới là thứ phá cả buổi. Rất nhiều chuỗi lỗi liên tiếp bắt đầu từ một cơ thể thiếu ngủ, ít khi từ một cái đầu yếu. (Xem "Đầu vào đều thì đầu ra mới đều".)'},
      {h:'Cách dùng mục này', p:'Đọc bốn nhóm theo thứ tự: sức bền và năng lượng cho ngày chơi, các phần cơ thể hay hỏng vì nghề, ăn uống, rồi thể lực nền. Mỗi nhóm chọn đúng một thứ để sửa trong hai tuần, đo lại rồi mới sửa thứ tiếp theo. Sửa nhiều thứ cùng lúc thì không biết thứ nào có tác dụng.'},
    ]},
  {key:'tired', tag:'Thể trạng', title:'Chơi bi-a khi mệt',
    intro:'Khi mệt, kỹ thuật và quyết định tụt cùng lúc, và thứ tụt đầu tiên lại khó nhận ra nhất: khả năng kiên nhẫn chờ đúng thời điểm. Buổi mệt thì mục tiêu là chơi đủ tốt và ít lỗi nhất có thể, để buổi đó vẫn dùng được, khỏi thành buổi vứt đi.',
    body:[
      {h:'Nhận ra mình đã mệt trước khi phải trả giá', p:'Dấu hiệu theo thứ tự xuất hiện: mắt khó dán vào điểm chạm và phải nhìn lại lần hai, lực tay thất thường giữa các cú giống nhau, bắt đầu bỏ bớt bước trong quy trình, rồi mới tới cáu và đánh vội. Nhận ra ở hai dấu hiệu đầu thì còn kịp đổi cách chơi; nhận ra ở dấu hiệu cuối thì đã mất vài ván.'},
      {h:'Hạ độ khó, đừng cố giữ phong độ', p:'Chọn cú chắc nhất, bớt ra bi cầu kỳ và chấp nhận vị trí tạm được cho cú sau. Phân vân giữa tấn công và phòng thủ thì chọn phòng thủ, vì lúc mệt khả năng thành công của cú khó tụt nhiều hơn của cú an toàn. (Xem "Khi nào tấn công, khi nào bỏ".)'},
      {h:'Giữ quy trình tối thiểu, đừng bỏ hẳn', p:'Mệt là lúc quy trình bị cắt bớt đầu tiên, và cũng là lúc cần nó nhất vì cơ thể không còn tự động làm đúng. Rút xuống bản ngắn nhưng cố định: thở ra một hơi dài, nhìn rõ điểm chạm, nhấp cơ thử hai lần, bắn. Chậm một nhịp vẫn hơn bắn lúc chưa sẵn sàng. (Xem "Quy trình vào cú".)'},
      {h:'Chủ động giảm lực xuống một bậc', p:'Người mệt hay đánh mạnh hơn bình thường để bù cảm giác, và đó chính là lúc tay giật nhiều nhất. Đặt luật cho cả buổi: cú nào cũng nhẹ hơn thường ngày một bậc, ưu tiên cú dừng và cú theo ngắn, tránh mọi cú cần bi cái chạy dài qua nhiều băng. (Xem "Cảm giác lực và kiểm soát tốc độ".)'},
      {h:'Tư thế tốn ít sức nhất', p:'Đứng vững trên hai chân, tì cầu tay chắc xuống mặt bàn và tuyệt đối không gồng vai, vì vai gồng ngốn sức nhanh nhất mà chẳng giúp gì cho cú đánh. Giữa các cú thì đứng thẳng và thả lỏng tay, đừng cúi lom khom chờ tới lượt.'},
      {h:'Tiếp năng lượng đúng lúc, đừng đợi kiệt', p:'Uống nước từng ngụm đều đặn và ăn nhẹ trước khi thấy đói, vì lúc đã thấy đói thì đường huyết đã xuống được một lúc rồi. Giữa hiệp, duỗi cổ tay, vai và cổ chừng hai mươi tới ba mươi giây, nhắm mắt vài chục giây cho mắt nghỉ. (Xem "Dinh dưỡng cho cơ thủ".)'},
      {h:'Chỉnh lại kỳ vọng ngay từ đầu buổi', p:'Vào bàn với kỳ vọng của ngày khoẻ rồi vỡ mộng giữa chừng là cách hỏng cả buổi. Nói trước với chính mình rằng hôm nay chỉ cần giữ mức tối thiểu, mục tiêu là ít lỗi, đừng mong chuỗi dài; khi đó mỗi cú hỏng không còn kéo theo cảm xúc. (Xem "Nâng sàn phong độ".)'},
      {h:'Khi nào nên dừng hẳn', p:'Mắt hoa, tay không còn kiểm soát được lực, hoặc trượt liên tục những cú vốn không bao giờ trượt thì nên dừng. Tập khi đã quá mệt chẳng giúp lên trình, còn ghim động tác sai vào trí nhớ cơ, mà gỡ một thói quen sai tốn thời gian hơn nhiều so với nghỉ một buổi.'},
      {h:'Mệt kéo dài nhiều tuần là chuyện khác', p:'Mệt một buổi thì xử theo bài này, còn mệt dai dẳng kèm mất hứng tập là dấu hiệu kiệt sức, khác với hậu quả của một đêm ngủ kém. Hai chuyện đó cần hai cách xử lý khác hẳn nhau. (Xem "Tránh kiệt sức và giữ lửa lâu dài".)'},
    ]},
  {key:'allday', tag:'Thể trạng', title:'Giữ sức khi đánh giải cả ngày',
    intro:'Giải kéo dài nhiều trận từ sáng tới tối, và người đứng vững tới trận cuối thường là người tiêu năng lượng đều nhất, chưa chắc là người mạnh nhất lúc chín giờ sáng. Hãy quản lý một ngày giải như một cuộc chạy đường dài: chia sức theo chặng, ăn uống theo lịch, và giữ lại một phần sức cho chặng quyết định.',
    body:[
      {h:'Ngày giải bắt đầu từ tối hôm trước', p:'Ngủ đủ và đi ngủ đúng khung giờ quen quan trọng hơn ngủ thêm một tiếng ở khung giờ lạ. Soạn sẵn từ tối nước uống, đồ ăn nhẹ, khăn, phấn và áo khoác mỏng, để sáng hôm sau khỏi phải quyết định gì; quyết định vụn vặt nào buổi sáng cũng lấy đi một ít sức tập trung của buổi trưa.'},
      {h:'Ăn nhẹ theo lịch, đừng đợi đói', p:'Bữa sáng nên là tinh bột chậm cộng chút đạm để no lâu và giữ đường huyết ổn định. Trong ngày, ăn nhẹ mỗi hai tới ba tiếng bằng khẩu phần nhỏ, và ăn trước khi thấy đói. Tránh bữa trưa quá no giữa giải, vì cơ thể dồn máu cho tiêu hoá đúng lúc bạn cần máu cho mắt và não. (Xem "Ăn uống khi đi giải xa nhà".)'},
      {h:'Uống nước đều cả ngày', p:'Chỉ cần mất một tới hai phần trăm lượng nước là khả năng tập trung và độ nhạy của mắt đã giảm thấy rõ, trong khi cảm giác khát tới muộn hơn nhiều. Đặt mốc uống theo trận, đừng chờ khát: mỗi lần đổi trận là uống, mỗi lần nghỉ giữa hiệp uống một ngụm. (Xem "Nước và điện giải".)'},
      {h:'Cà phê là quân bài để dành, đừng uống như nước', p:'Một liều đúng lúc giúp giữ tỉnh táo qua quãng uể oải đầu giờ chiều, còn uống rải rác cả ngày thì chỉ đổi sự tỉnh táo lấy tay run và một cú tụt sâu hơn sau đó. Chọn trước một hoặc hai thời điểm dùng trong ngày rồi giữ đúng kế hoạch. (Xem "Caffeine: liều, thời điểm và cái giá phải trả".)'},
      {h:'Nghỉ chủ động giữa các trận', p:'Ngồi lì bấm điện thoại là kiểu nghỉ tệ nhất vì mắt vẫn làm việc ở cự ly gần trong khi người cứng lại. Kiểu nghỉ có tác dụng là đi lại nhẹ vài phút, duỗi vai, lưng, cổ tay, nhìn ra xa cho mắt đổi tiêu cự, rồi mới ngồi tựa thả lỏng. (Xem "Mắt và thị giác của cơ thủ".)'},
      {h:'Khởi động lại trước mỗi trận, kể cả giữa ngày', p:'Nghỉ một tiếng là đủ để cơ nguội và cảm giác lực lệch đi. Trước mỗi trận mới nên làm nóng cổ tay và vai chừng một phút rồi đánh vài cú chắc để chỉnh lại lực, đừng bước vào ván đầu với tay lạnh rồi mất hai ván mới tìm lại cảm giác. (Xem "Khởi động cơ thể trước khi vào bàn".) (Xem "Đi giải: chuẩn bị cho một ngày đứng bàn mười mấy tiếng".)'},
      {h:'Giữ ấm và giữ tư thế suốt ngày dài', p:'Phòng điều hoà lạnh làm cổ tay cứng và cú vung kém mượt, nên áo khoác mỏng cũng là đồ thi đấu. Lúc chờ, ngồi tựa lưng thẳng, đừng ngồi gập người, vì lưng dưới mỏi từ giữa ngày sẽ đổi tư thế cúi bàn của bạn mà bạn không nhận ra.'},
      {h:'Mỗi trận là một trận mới', p:'Thắng thì đừng mang sự tự mãn sang trận sau, thua thì đừng mang cơn bực. Đặt một thói quen ngắn giữa hai trận để khép trận cũ, ví dụ vài hơi thở ra dài rồi ghi đúng một dòng vào sổ, sau đó thôi nghĩ về nó. (Xem "Sức bền tâm lý cho trận dài".)'},
      {h:'Chế độ tiết kiệm cho cuối ngày', p:'Tới trận thứ tư hay thứ năm thì gần như chắc chắn bạn không còn ở mức sáng nay, và cố đánh như buổi sáng là cách thua nhanh nhất. Chuyển sang lối chơi tiết kiệm: đơn giản hoá, giảm lực một bậc, giữ quy trình tối thiểu. Tránh rượu bia trong suốt giải vì tác động rơi vào ngày thi đấu kế tiếp. (Xem "Chơi bi-a khi mệt".)'},
      {h:'Ghi lại đường cong của ngày', p:'Sau giải, ghi lại bạn tụt ở trận thứ mấy và vì sao. Qua vài giải, khuôn mẫu hiện ra rất rõ và thường chỉ gói trong một hai nguyên nhân lặp lại, ví dụ bỏ bữa trưa hoặc uống cà phê quá muộn. Sửa đúng một hai chỗ đó có tác dụng hơn mọi lời khuyên chung. (Xem "Hồi phục sau buổi chơi dài và sau giải".)'},
    ]},
  {key:'phy_sleep', tag:'Thể trạng', title:'Giấc ngủ: biến số ảnh hưởng phong độ mạnh nhất',
    intro:'Trong mọi thứ nằm ngoài kỹ thuật, giấc ngủ đổi kết quả nhiều nhất trên mỗi phần công bỏ ra, và cũng dễ bị bỏ qua nhất vì hậu quả của nó không bao giờ lộ tên. Người thiếu ngủ không thấy mình đánh kém, chỉ thấy bi dễ tự nhiên trượt và trận hôm nay sao mà nhiều xui.',
    body:[
      {h:'Thiếu ngủ đánh vào đúng ba thứ bi-a cần', p:'Thứ nhất là thị giác chiều sâu và khả năng giữ mắt yên trên một điểm nhỏ. Thứ hai là độ chính xác của động tác lặp lại, tức chính cú vung. Thứ ba là khả năng kiềm chế phản ứng sau lỗi. Môn khác có thể chỉ mất một trong ba, bi-a mất cả ba cùng lúc.'},
      {h:'Bạn không tự đánh giá được mức tụt của mình', p:'Cảm giác tỉnh táo hồi phục nhanh hơn hiệu suất thật, nghĩa là sau một cốc cà phê bạn thấy mình tỉnh trong khi tay vẫn ở mức của người thiếu ngủ. Vì vậy hãy chọn cách chơi theo số giờ đã ngủ, đừng theo cảm giác lúc bước vào quán.'},
      {h:'Giờ đi ngủ ổn định đáng giá hơn tổng số giờ', p:'Bảy tiếng đều đặn cùng một khung giờ cho phong độ ổn định hơn tám tiếng mà mỗi hôm một giờ. Cơ thể chuẩn bị cho trạng thái tỉnh táo theo nhịp đã quen, và nhịp đó chỉ hình thành khi khung giờ lặp lại. (Xem "Đầu vào đều thì đầu ra mới đều".)'},
      {h:'Đêm trước giải thường ngủ kém, chuyện đó bình thường', p:'Lo lắng trước giải làm giấc ngủ nông đi ở hầu hết mọi người, kể cả cơ thủ nhà nghề. Ba tới bốn đêm trước đó mới quyết định, đêm cuối ít quan trọng hơn; vậy hãy giữ kỷ luật ngủ từ đầu tuần, đừng ép mình ngủ sớm đúng đêm áp chót rồi nằm trằn trọc vì áp lực phải ngủ.'},
      {h:'Ngủ trưa ngắn có tác dụng, ngủ trưa dài thì không', p:'Một giấc chừng hai mươi phút giúp tỉnh lại mà không nặng đầu sau khi dậy. Ngủ quá bốn mươi phút thì thường mất nửa tiếng mới hết ì, và nửa tiếng đó có thể rơi đúng vào trận buổi chiều. Định ngủ trưa trong ngày giải thì tính ngược từ giờ vào trận.'},
      {h:'Ánh sáng và màn hình buổi tối', p:'Ánh sáng mạnh buổi tối đẩy lùi lúc cơ thể sẵn sàng ngủ, mà quán bi-a ban đêm thì sáng và kích thích. Sau buổi chơi khuya, giảm ánh sáng và tránh màn hình chừng nửa tiếng trước khi nằm; nếu không, bạn về nhà lúc mười một giờ nhưng cơ thể vẫn ở chế độ thi đấu tới một giờ sáng.'},
      {h:'Chơi khuya thường xuyên thì đổi cả lịch, đừng đổi từng hôm', p:'Người hay đánh đêm không nhất thiết phải ngủ sớm, chỉ cần một lịch cố định muộn hơn. Cái hại nằm ở chỗ nay ngủ muộn mai ngủ sớm, vì cơ thể phải liên tục chỉnh lại và không bao giờ ổn định; ngủ muộn đều đặn thì không sao. (Xem "Bàn lạ, quán lạ".)'},
      {h:'Ngày ngủ thiếu thì định cách chơi trước khi cầm cơ', p:'Biết mình chỉ ngủ năm tiếng thì chọn cách chơi từ trước: hạ lực một bậc, bỏ cú mạo hiểm, đánh thủ nhiều hơn, và lấy ít lỗi làm mục tiêu, đừng mong chuỗi dài. Buổi thiếu ngủ được quản lý đúng vẫn dùng được; cũng buổi đó mà đánh như ngày thường thì mất cả buổi lẫn sự tự tin. (Xem "Chơi bi-a khi mệt".)'},
      {h:'Đo bằng số, đừng đo bằng trí nhớ', p:'Ghi hai con số trước mỗi buổi là đủ: đêm qua ngủ mấy tiếng và giờ đi ngủ. Sau chừng hai mươi buổi, đặt cạnh điểm phong độ tự chấm, quan hệ giữa hai cột sẽ hiện ra rõ hơn mọi lời khuyên chung, vì đó là số liệu của riêng cơ thể bạn. (Xem "Đo độ ổn định của chính mình".)'},
    ]},
  {key:'phy_warmup', tag:'Thể trạng', title:'Khởi động cơ thể trước khi vào bàn',
    intro:'Phần lớn người chơi bước thẳng từ xe máy vào bàn, đánh cú đầu tiên trong vòng hai phút, rồi mất nửa tiếng đầu để tìm lại cảm giác. Nửa tiếng đó là hậu quả của việc bỏ qua năm phút khởi động, đâu phải cái giá bắt buộc.',
    body:[
      {h:'Khởi động giải quyết vấn đề gì', p:'Khởi động làm ba việc riêng: giúp khớp vai và cổ tay mượt hơn, đánh thức cảm giác lực, và chuyển đầu óc từ chuyện đời thường sang thi đấu. Bỏ phần nào thì thiếu đúng phần đó, và thiếu phần thứ ba là lý do nhiều người đánh ván đầu như đang nghĩ chuyện khác.'},
      {h:'Ba phút cho cơ thể', p:'Xoay vai và cổ tay theo cả hai chiều, lắc lỏng bàn tay, xoay nhẹ thân trên sang hai bên, gập duỗi cổ tay có giữ vài giây. Mục tiêu là làm ấm, chưa cần kéo giãn sâu, vì kéo giãn mạnh ngay trước khi chơi làm giảm cảm giác kiểm soát lực. Phần giãn sâu để sau buổi. (Xem "Giãn cơ và phòng chấn thương do lặp động tác".)'},
      {h:'Năm phút cho cây cơ, theo thứ tự cố định', p:'Bắt đầu bằng cú vung không bi để tìm lại đường thẳng, rồi đánh bi cái chạy dọc bàn về đúng chỗ cũ để chỉnh lực, rồi vài cú thẳng cự ly ngắn, sau cùng mới tới cú có góc. Thứ tự này đi từ dễ tới khó nên bước nào cũng thành công, và chuỗi thành công nhỏ ấy dựng lại sự tự tin cho ván đầu. (Xem "Cú vung thẳng".)'},
      {h:'Chỉnh theo bàn hôm nay, đừng theo trí nhớ hôm qua', p:'Nỉ mới, nỉ ẩm hay băng lạnh đều đổi tốc độ bàn, nên cảm giác lực mang từ buổi trước sang sẽ sai theo một hướng cố định. Dành riêng một phút đánh bi cái đi hai băng về chỗ cũ chỉ để đọc tốc độ bàn hôm nay, trước khi đánh cú thật nào. (Xem "Nỉ, độ ẩm và tốc độ bàn: bàn hôm nay khác bàn hôm qua".)'},
      {h:'Khởi động mắt cũng cần thời gian', p:'Từ ánh sáng ngoài trời vào ánh đèn bàn, mắt cần vài phút mới quen, và trong mấy phút đó mắt chưa nhạy với điểm chạm như bình thường. Vào sớm vài phút, nhìn thử vài đường ngắm ở cả cự ly gần lẫn xa trước khi tính điểm.'},
      {h:'Khởi động lại sau mỗi lần nghỉ dài', p:'Nghỉ trên ba mươi phút là đủ để cơ nguội và cảm giác lực trôi. Trong giải, mỗi lần chờ trận là một lần phải làm lại bản rút gọn chừng một phút: xoay cổ tay và đánh vài cú chắc. (Xem "Giữ sức khi đánh giải cả ngày".)'},
      {h:'Bản rút gọn khi không có bàn trống', p:'Ở giải đông thường không có bàn để khởi động. Bản tối thiểu làm được ngay ở ghế chờ gồm xoay vai và cổ tay, vung tay không vài lần để nhắc lại quỹ đạo, và một lượt thở chậm để hạ nhịp tim. Bản này không thay được bàn thật nhưng đủ để cú đầu tiên khỏi bị lạnh tay. (Xem "Hơi thở và điều tiết hưng phấn".)'},
      {h:'Đừng biến khởi động thành buổi tập kỹ thuật', p:'Khởi động là để lấy lại trạng thái, đừng dùng để tìm lỗi rồi sửa. Thấy có gì lệch lúc khởi động thì ghi lại để tập sau buổi, tuyệt đối đừng chỉnh động tác ngay trước trận; chỉnh kỹ thuật sát giờ thi đấu là cách chắc nhất để vào trận với một cú vung lạ. (Xem "Ngưỡng ĐỦ TỐT".)'},
    ]},
  {key:'phy_recovery', tag:'Thể trạng', title:'Hồi phục sau buổi chơi dài và sau giải',
    intro:'Phần lớn người chơi kết thúc buổi bằng việc cất cơ rồi đi về, và sáng hôm sau ngạc nhiên vì vai mỏi, lưng cứng, không có hứng cầm cơ. Hồi phục đâu phải chuyện riêng của vận động viên chuyên nghiệp; mười lăm phút sau buổi quyết định buổi tập kế tiếp bắt đầu ở mức nào.',
    body:[
      {h:'Vì sao cần hồi phục cho một môn không đổ mồ hôi', p:'Bi-a mỏi vì lặp lại và vì giữ nguyên một tư thế lệch trong nhiều giờ, cường độ ít liên quan. Cổ, vai bên tay cầm cơ, lưng dưới và cổ tay là bốn chỗ chịu tải tĩnh liên tục, và tải tĩnh kéo dài gây cứng cơ nhiều hơn cả tải nặng mà ngắn.'},
      {h:'Mười phút ngay sau khi chơi xong', p:'Giãn nhẹ những nhóm cơ vừa làm việc: cổ, vai, ngực, lưng dưới, cổ tay và cẳng tay, mỗi động tác giữ hai mươi tới ba mươi giây và không nín thở. Chỉ lúc này giãn sâu mới có lợi, trước khi chơi thì không. (Xem "Giãn cơ và phòng chấn thương do lặp động tác".)'},
      {h:'Bù nước và ăn lại trong vòng một tiếng', p:'Nhiều giờ trong phòng lạnh làm mất nước nhiều hơn bạn tưởng, và bỏ bữa sau buổi khuya kéo theo giấc ngủ kém, rồi hôm sau lại đổ cho tâm lý. Uống nước và ăn một bữa nhẹ có đạm trước khi ngủ là hai việc rẻ nhất trong cả danh sách này. (Xem "Nước và điện giải".)'},
      {h:'Ghi sổ trước khi quên, nhưng chỉ ba dòng', p:'Ghi ngay sau buổi vì trí nhớ về nguyên nhân phai rất nhanh, nhưng chỉ ghi ba lỗi lặp lại nhiều nhất, đừng ghi tất cả. Sổ ghi mọi thứ thì không ai đọc lại, còn ba dòng mỗi buổi qua bốn tuần sẽ chỉ ra rất rõ chỗ đáng tập. (Xem "Đo độ ổn định của chính mình".)'},
      {h:'Một ngày nghỉ sau giải không phải là lười', p:'Sau một ngày giải, cả hệ thần kinh lẫn khả năng tập trung đều cần thời gian về mức bình thường, và tập nặng ngay hôm sau thường chỉ chồng thêm mệt mỏi, trình không lên. Nghỉ hẳn một ngày hoặc chỉ đánh nhẹ không tính điểm sẽ cho kết quả tốt hơn ở tuần kế tiếp.'},
      {h:'Xem lại giải khi đã nguội, đừng xem lúc còn cay', p:'Đánh giá ngay sau trận thua thường sai vì cảm xúc kéo trí nhớ về những cú gây đau nhất. Để một ngày rồi mới xem lại thì bạn đọc được cả những cú quyết định mà không gây cảm xúc, và trận đấu thường lật thật sự ở chính những cú đó. (Xem "Vượt qua thất bại và lì đòn".)'},
      {h:'Dấu hiệu cần nghỉ dài hơn một ngày', p:'Mỏi vai hoặc cổ tay còn dai dẳng sau hai ngày, ngủ đủ mà vẫn uể oải, hoặc mất hẳn hứng cầm cơ hơn một tuần đều là dấu hiệu quá tải tích luỹ, ý chí không có lỗi gì. Ép tập tiếp lúc đó là cách nhanh nhất để rơi vào một giai đoạn sa sút dài. (Xem "Tránh kiệt sức và giữ lửa lâu dài".)'},
      {h:'Đau thì dừng và đi khám, đừng tự chẩn đoán', p:'Mỏi cơ là chuyện bình thường và hết sau một hai ngày; đau nhói ở khớp vai, khuỷu tay hay cổ tay, hoặc tê lan xuống ngón tay thì khác. Những dấu hiệu đó cần bác sĩ, thêm bài tập không giúp gì, và càng để lâu càng phải nghỉ lâu về sau. (Xem "Đau lưng, cổ và vai gáy".)'},
    ]},
  {key:'phy_eyes', tag:'Thể trạng', title:'Mắt và thị giác của cơ thủ',
    intro:'Bi-a là môn thị giác trước khi là môn vận động: mọi thứ bắt đầu từ việc mắt xác định được một điểm chạm rộng chừng vài milimet ở cách xa cả mét. Vậy mà mắt lại là bộ phận người chơi gần như không bao giờ chăm sóc, cũng không bao giờ nghĩ tới khi giải thích một buổi đánh dở.',
    body:[
      {h:'Mắt mỏi biểu hiện giống hệt lỗi kỹ thuật', p:'Mắt mỏi thì điểm chạm mờ đi rất ít nhưng đủ để đường ngắm lệch, và người chơi thấy mình ngắm đúng mà bi vẫn không vào. Vì vậy rất nhiều buổi mỏi mắt bị đổ thành lỗi cú vung, rồi người chơi đi sửa cú vung và làm hỏng thêm thứ vốn không sai. (Xem "Bi cái không tới đúng chỗ".)'},
      {h:'Ba dấu hiệu lỗi nằm ở mắt', p:'Phải nhìn lại lần hai mới thấy rõ điểm chạm, thấy nặng hoặc khô quanh hốc mắt, và khó chuyển nhanh từ nhìn xa sang nhìn gần. Có hai trong ba dấu hiệu thì việc cần làm là cho mắt nghỉ, khoan chỉnh động tác.'},
      {h:'Nghỉ mắt đúng cách giữa các trận', p:'Nhìn ra xa hơn năm mét chừng hai mươi giây giúp thả lỏng phần cơ mắt bị giữ căng suốt lúc nhìn gần. Nhắm mắt vài chục giây và chủ động nháy mắt cũng có tác dụng; lướt điện thoại thì ngược lại, vì giữ mắt ở cự ly gần và làm bạn nháy mắt ít đi. (Xem "Giữ sức khi đánh giải cả ngày".)'},
      {h:'Ánh sáng của bàn và của phòng', p:'Bàn sáng trong phòng tối buộc mắt thích nghi lại mỗi lần bạn đứng lên rồi cúi xuống, và việc thích nghi liên tục ấy làm mắt mỏi. Ở bàn tập của mình, để đèn phòng đủ sáng cho chênh lệch với đèn bàn không quá lớn; ở quán lạ, dành thêm vài phút cho mắt quen trước khi tính điểm. (Xem "Bàn lạ, quán lạ".)'},
      {h:'Khô mắt trong phòng điều hoà', p:'Điều hoà làm không khí khô và giảm lớp nước trên bề mặt mắt, nên cuối ngày dài mắt hay cay và mờ nhẹ. Uống nước đủ, nháy mắt có ý thức khi ngắm lâu, và nếu hay khô mắt thì mang theo nước nhỏ mắt loại nước muối sinh lý.'},
      {h:'Mắt trội và vị trí đầu', p:'Mỗi người có một mắt trội, và chỗ đặt đầu trên cây cơ phải khớp với mắt đó; lệch thì cùng một cú vung đúng vẫn cho đường ngắm sai theo một hướng cố định. Cách thử: ngắm một đường thẳng dễ, dịch đầu từng chút tới khi thấy đường ngắm rõ nhất, rồi giữ cố định vị trí ấy. (Xem "Ngắm: bốn hệ thống và cách chọn một hệ để theo".)'},
      {h:'Đi khám mắt nếu chưa từng khám', p:'Một độ loạn thị nhỏ hoặc lệch độ giữa hai mắt gần như không ảnh hưởng đời sống thường ngày nhưng đủ làm lệch cảm nhận cự ly và điểm chạm. Một lần đi khám có thể giải thích được nhiều năm chơi bị chững, hiếm có việc gì làm được như vậy, nên đáng đi dù chưa thấy vấn đề gì.'},
      {h:'Kính khi chơi bi-a', p:'Kính thường có khung và vùng nhìn không làm cho việc cúi thấp rồi nhìn chéo lên, nên người đeo kính hay nhìn qua mép kính mà không biết. Ai đeo kính nên tự kiểm ở tư thế cúi bàn thật xem tâm mắt còn nằm trong vùng nhìn của kính không, và cân nhắc kính chuyên dùng nếu chơi nhiều.'},
      {h:'Giữ mắt yên trước khi bắn', p:'Nhìn rõ thôi chưa đủ, còn phải nhìn ổn định: mắt phải dừng trên một điểm trong khoảnh khắc ngay trước khi ra cơ. Người đảo mắt qua lại giữa bi cái và bi mục tiêu tới đúng lúc bắn thường trượt, vì thứ cuối cùng não nhận được chưa phải là điểm cần bắn tới. (Xem "Quy trình vào cú".)'},
    ]},
  {key:'phy_tremor', tag:'Thể trạng', title:'Run tay: nguyên nhân sinh lý và cách xử lý',
    intro:'Run tay hay bị coi mặc định là chuyện tâm lý, nhưng phần lớn trường hợp có nguyên nhân thuần sinh lý: caffeine, đường huyết thấp, thiếu ngủ, lạnh hoặc mỏi cơ. Nhận đúng nguyên nhân rất quan trọng, vì hai nhóm này chữa khác hẳn nhau, và chữa nhầm thì càng cố càng nặng.',
    body:[
      {h:'Phân biệt run sinh lý với run vì áp lực', p:'Run sinh lý xuất hiện cả ở cú không quan trọng, có từ đầu buổi, và thường kèm cảm giác lâng lâng hoặc tim đập nhanh. Run vì áp lực chỉ xuất hiện ở cú có sức ép và hết ngay khi tình huống hết căng. Chỉ cần trả lời một câu: cú vừa rồi có quan trọng không. (Xem "Áp lực và khoảnh khắc căng".)'},
      {h:'Caffeine là nghi phạm đầu tiên', p:'Caffeine là nguyên nhân hay gặp nhất và cũng dễ kiểm nhất: thử một buổi không cà phê và một buổi có, so cùng một bài tập. Ngưỡng gây run khác nhau rất nhiều giữa người với người, nên con số hợp lý phải tự đo, đừng lấy của người khác. (Xem "Caffeine: liều, thời điểm và cái giá phải trả".)'},
      {h:'Đường huyết thấp gây run kèm cáu', p:'Bỏ bữa hoặc để bụng rỗng nhiều giờ làm tay run nhẹ, đồng thời làm ngưỡng chịu bực tụt xuống, nên gộp lại trông rất giống mất bình tĩnh. Nhận ra bằng cảm giác trống rỗng và hết kiên nhẫn đi kèm, và cơn run hết trong vòng mười lăm phút sau khi ăn nhẹ. (Xem "Dinh dưỡng cho cơ thủ".)'},
      {h:'Lạnh làm cứng và làm run', p:'Phòng điều hoà mạnh làm cổ tay và ngón tay kém mượt, và cơ thể đáp lại bằng những rung nhỏ để sinh nhiệt. Áo khoác mỏng, xoa hai tay và làm nóng cổ tay trước khi vào bàn xử được phần lớn trường hợp này. (Xem "Khởi động cơ thể trước khi vào bàn".)'},
      {h:'Mỏi cơ cuối ngày dài', p:'Sau nhiều giờ, cơ giữ tư thế bắt đầu rung ở tần số thấp, thấy rõ nhất khi giữ cầu tay lâu trước cú khó. Cách xử là giảm thời gian giữ tư thế trước khi bắn và bỏ những cú cần lực lớn, đừng cố giữ lâu hơn để ngắm cho chắc. (Xem "Chơi bi-a khi mệt".)'},
      {h:'Nắm cơ chặt làm run nặng thêm', p:'Thấy tay run thì phản xạ tự nhiên là nắm chặt hơn cho yên, nhưng nắm chặt lại truyền rung từ cẳng tay xuống đầu cơ nhiều hơn. Nắm lỏng, để cây cơ nằm trên các ngón, đừng kẹp, mới thật sự giảm biên độ run. (Xem "Tay cầm cơ".)'},
      {h:'Xử lý ngay tại bàn theo thứ tự', p:'Đứng lên khỏi tư thế, thở ra dài hai lần, thả lỏng bàn tay và lắc nhẹ, uống một ngụm nước, rồi vào tư thế lại từ đầu; đừng cố bắn từ tư thế đang run. Vẫn run thì đổi sang cú đơn giản hơn hoặc cú phòng thủ, đừng chọn đúng cú khó nhất để chứng minh mình không run.'},
      {h:'Cách phòng dài hạn', p:'Cổ tay và cẳng tay khoẻ hơn thì cuối buổi run ít hơn, và một quy trình vào cú cố định rút ngắn khoảng thời gian tay phải giữ yên. Hai việc đó xử phần sinh lý; phần run còn lại mà chỉ xuất hiện ở cú quan trọng mới là việc của tâm lý. (Xem "Sợ cú cụ thể và chết tay".)'},
      {h:'Khi nào nên đi khám', p:'Run cả trong sinh hoạt thường ngày, run một bên rõ hơn bên kia, hoặc run tăng dần theo tháng thì đã vượt khỏi chuyện tập luyện. Lúc đó cần gặp bác sĩ, và đi sớm thì cách xử lý luôn nhẹ hơn.'},
    ]},
  {key:'phy_backpain', tag:'Thể trạng', title:'Đau lưng, cổ và vai gáy: bệnh nghề nghiệp của cơ thủ',
    intro:'Tư thế cúi bàn của bi-a bắt cột sống giữ trạng thái gập và xoay nhẹ trong nhiều giờ, mỗi ván lặp lại hàng chục lần. Người chơi lâu năm phải giảm giờ tập thường vì nguyên nhân này, và gần như mọi trường hợp đều phòng được nếu xử từ sớm.',
    body:[
      {h:'Ba chỗ chịu tải nhiều nhất', p:'Lưng dưới chịu phần gập người, cổ chịu phần ngửa mặt lên để nhìn theo đường ngắm, còn vai bên tay cầm cơ chịu động tác lặp lại. Ba chỗ này đau theo ba cơ chế khác nhau nên cần ba cách phòng khác nhau; không bài tập nào xử hết cả ba.'},
      {h:'Tư thế đúng tốn ít sức hơn tư thế thấp', p:'Cúi càng thấp thì đường ngắm càng rõ nhưng tải lên lưng dưới và cổ càng lớn, mà nhiều người chọn độ thấp theo cách người khác đứng, ít ai dựa vào cơ thể mình. Độ cúi đúng là độ thấp nhất bạn giữ được nhiều giờ mà không phải đổi tư thế; độ thấp nhất bạn với tới được thì chưa phải. (Xem "Tư thế và đường thẳng cơ thể: nền móng không ai nhìn thấy".)'},
      {h:'Chia tải bằng chân, đừng dồn hết vào lưng', p:'Chân trước hơi gập và trọng lượng chia trên cả hai chân thì phần lớn tải rơi vào hông và chân, cột sống đỡ phải gánh. Đứng thẳng hai chân rồi gập hẳn thân trên là dồn hết tải lên lưng dưới, kiểu đứng gây đau nhanh nhất.'},
      {h:'Cổ là chỗ dễ bỏ qua nhất', p:'Ngửa cổ để mắt vào đúng đường ngắm kéo căng phần sau cổ; giữ nhiều giờ thì mỏi vai gáy và đau đầu vùng chẩm. Muốn giảm thì hạ độ cúi thân xuống một chút để cổ khỏi phải ngửa nhiều, và giữa các cú thì đứng thẳng, đưa cổ về tư thế tự nhiên.'},
      {h:'Đứng lên giữa các cú là bài tập chống đau', p:'Mỗi lần đứng thẳng dậy giữa hai cú là một lần cột sống được nghỉ, mà gần như không tốn thời gian. Người ngồi hoặc cúi chờ liên tục lúc đối thủ đánh mất luôn cơ hội hồi phục nhỏ này, và tới cuối ngày khác biệt cộng dồn lại rất rõ.'},
      {h:'Cơ nào khoẻ thì lưng đỡ chịu', p:'Cơ lõi và cơ lưng dưới khoẻ giúp giữ tư thế mà khỏi dựa vào dây chằng, còn cơ lưng trên và cơ xoay vai khoẻ giúp vai không bị kéo lệch theo động tác lặp lại. Vì vậy thể lực nền của cơ thủ tập trung vào lõi và lưng trên, cánh tay đứng sau. (Xem "Bài tập thể lực cho cơ thủ".)'},
      {h:'Giãn sau buổi chơi, đừng giãn trước', p:'Giãn ngực, hông và cơ gập hông sau buổi chơi giúp chống lại tình trạng cơ co ngắn do giữ tư thế gập lâu. Giãn trước khi chơi thì giảm cảm giác kiểm soát lực, nên làm sau buổi mới đúng chỗ. (Xem "Giãn cơ và phòng chấn thương do lặp động tác".)'},
      {h:'Phân biệt mỏi với dấu hiệu cần khám', p:'Mỏi cơ đều hai bên, hết sau một hai ngày và đỡ khi vận động nhẹ là bình thường. Đau nhói khi cúi, đau lan xuống chân, tê hoặc yếu ở tay chân thì phải đi khám, đừng tự tập thêm để chữa. (Xem "Hồi phục sau buổi chơi dài và sau giải".)'},
      {h:'Ghế và bàn ở nơi bạn tập', p:'Nhiều người chơi ngồi chờ trên ghế thấp không tựa lưng trong nhiều giờ, và phần lớn cái mỏi cuối ngày đến từ chỗ ngồi, ít khi từ chỗ đánh. Chọn ghế có tựa và ngồi thẳng khi chờ là thay đổi rẻ nhất trong bài này.'},
    ]},
  {key:'phy_substances', tag:'Thể trạng', title:'Rượu bia, thuốc lá và các chất trong môi trường bi-a',
    intro:'Bi-a gắn với quán, và ở quán thì lúc nào cũng có rượu bia, thuốc lá. Bài này không bàn chuyện đạo đức, chỉ nói về ảnh hưởng lên thứ bạn đang cố xây: độ ổn định của cú đánh và độ tỉnh của cái đầu.',
    body:[
      {h:'Rượu bia làm mất thứ khó xây nhất', p:'Cảm giác lâng lâng ban đầu có thể làm bớt lo, và người chơi tưởng mình đánh thoải mái hơn, nhưng thứ bị lấy đi là độ chính xác của động tác và khả năng đánh giá cự ly. Đổi một chút bớt căng lấy một phần khả năng điều bi là đổi lỗ, vì cái căng đó xử được bằng hơi thở và quy trình mà chẳng mất gì. (Xem "Hơi thở và điều tiết hưng phấn".)'},
      {h:'Cái giá phần lớn rơi vào ngày hôm sau', p:'Ngay cả lượng nhỏ cũng làm giấc ngủ nông đi và cơ thể mất nước, nên buổi bị ảnh hưởng nặng nhất thường là buổi chơi hôm sau. Vì vậy rất nhiều người thấy hôm uống vẫn đánh được, hôm sau tụt mà không nối được hai chuyện với nhau. (Xem "Giấc ngủ: biến số ảnh hưởng phong độ mạnh nhất".)'},
      {h:'Trong giải thì coi như không uống', p:'Một ngày giải đã lấy đi nhiều nước và nhiều sức tập trung, thêm rượu bia buổi tối là chắc chắn sáng hôm sau dưới mức. Quy tắc đơn giản và dễ giữ nhất là suốt thời gian giải không uống, khỏi mỗi tối lại tự mặc cả một lượng vừa phải. (Xem "Giữ sức khi đánh giải cả ngày".)'},
      {h:'Thuốc lá và khoảng nghỉ giữa ván', p:'Ngoài tác động lên sức bền, việc ra ngoài hút thuốc giữa các ván còn cắt vụn sự tập trung và làm nguội tay, nên mất nhiều hơn phần bình tĩnh nó mang lại. Ai đang hút để lấy bình tĩnh thì nên thay bằng một thói quen khác giữ được nhịp, ví dụ vài hơi thở ra dài ngay tại ghế. (Xem "Ngồi chờ tới lượt".)'},
      {h:'Khói thuốc trong phòng làm mỏi mắt', p:'Không khí nhiều khói làm mắt khô và cay, mà bi-a phụ thuộc vào mắt nhiều nhất. Chọn chỗ tập thoáng khí là chuyện hiệu suất, bên cạnh chuyện sức khoẻ lâu dài. (Xem "Mắt và thị giác của cơ thủ".)'},
      {h:'Đánh có cược và bia thường đi kèm với nhau', p:'Chỗ có cược thường cũng có rượu, và hai thứ cộng lại làm khả năng đánh giá rủi ro tụt đúng lúc rủi ro cao nhất. Chơi có cược thì tách hai thứ ra, giữ đầu tỉnh cho phần quyết định. (Xem "Áp lực khi đánh có cược".)'},
      {h:'Nước tăng lực không phải nước uống', p:'Nước tăng lực gộp một liều caffeine cao với một lượng đường nhanh, cho một quãng tỉnh táo ngắn rồi một cú tụt sâu kèm tay run. Với một trận dài vài tiếng, lịch uống nước và ăn nhẹ đều đặn cho kết quả ổn định hơn nhiều. (Xem "Caffeine: liều, thời điểm và cái giá phải trả".)'},
      {h:'Thuốc đang dùng cũng là một biến số', p:'Một số thuốc thông thường gây buồn ngủ hoặc làm tay hơi run, và người chơi ít khi nối chúng với buổi đánh dở. Đang dùng thuốc dài ngày thì hỏi bác sĩ về ảnh hưởng lên độ tỉnh táo và độ ổn định của tay, và tuyệt đối đừng tự dùng thứ gì để giảm run.'},
    ]},
  {key:'nutrition', tag:'Dinh dưỡng', title:'Dinh dưỡng cho cơ thủ (bài dẫn nhập)',
    intro:'Bi-a không đốt nhiều năng lượng nhưng đòi một thứ khó hơn: đường huyết ổn định trong nhiều giờ, vì đường huyết lên xuống thì khả năng tập trung cũng lên xuống theo. Ăn uống cho bi-a vì thế nhắm tới nạp đều, nạp nhiều thì không cần.',
    body:[
      {h:'Nguyên tắc gốc: giữ đường huyết ổn định', p:'Một bữa lớn cho cảm giác no rồi kéo theo trạng thái ì, còn một thanh kẹo cho một khoảng tỉnh ngắn rồi tụt dốc kèm tay run. Cả hai đều làm đường huyết lên xuống, và đường huyết lên xuống luôn lộ ra thành mất kiên nhẫn trước khi lộ ra thành mất chính xác.'},
      {h:'Bữa trước khi chơi', p:'Ăn trước chừng một tới hai tiếng, gồm tinh bột hấp thu chậm cộng một phần đạm, ví dụ yến mạch, bánh mì nguyên cám, trứng hoặc thịt nạc. Tránh bữa nhiều dầu mỡ vì nó làm chậm tiêu hoá và gây cảm giác nặng đúng giờ đầu chơi.'},
      {h:'Ăn nhẹ trong khi chơi', p:'Mỗi hai tới ba tiếng một khẩu phần nhỏ như chuối, hạt, trái cây khô hay bánh yến mạch là đủ giữ đường huyết ổn định. Cần ăn theo mốc thời gian, đừng đợi tới lúc đói, vì cảm giác đói chỉ xuất hiện khi đường huyết đã xuống một quãng. (Xem "Chơi bi-a khi mệt".)'},
      {h:'Đường nhanh chỉ dùng như thuốc cấp cứu', p:'Khi đã tụt thật, một ít đường nhanh giúp tỉnh lại trong vài phút, nhưng dùng nó làm nguồn năng lượng chính thì cả ngày cứ lên rồi tụt liên tục. Chỉ dùng lúc cần, và luôn kèm một thứ hấp thu chậm để đường huyết không rơi lại.'},
      {h:'Nước đứng trước mọi chuyện ăn', p:'Mất nước nhẹ đã đủ làm giảm tập trung và tăng mỏi mắt, và chuyện này xảy ra sớm hơn nhiều so với lúc bạn thấy khát. Uống rải đều cả buổi, đừng uống nhiều một lúc. (Xem "Nước và điện giải".)'},
      {h:'Caffeine là công cụ, đừng coi là nền', p:'Một liều đúng lúc giúp giữ tỉnh táo qua quãng uể oải, nhưng vượt ngưỡng của riêng bạn thì đổi lại tay run và một cú tụt sâu hơn. Ngưỡng đó khác nhau rất nhiều giữa người với người nên phải tự đo. (Xem "Caffeine: liều, thời điểm và cái giá phải trả".)'},
      {h:'Ba thứ nên tránh trong ngày thi đấu', p:'Rượu bia vì giảm phản xạ và làm mất nước, bữa quá no vì gây ì, và bỏ bữa vì gây run kèm cáu. Trong ba thứ đó, bỏ bữa hay xảy ra nhất ở giải, vì lịch trận dồn và người chơi tưởng mình không đói. (Xem "Rượu bia, thuốc lá và các chất trong môi trường bi-a".)'},
      {h:'Túi mang đi cố định', p:'Một chai nước, một hai quả chuối, một gói hạt, ít bánh yến mạch và một ít socola đen là đủ cho cả ngày giải. Lần nào cũng chuẩn bị đúng một túi như vậy thì lúc thi đấu bạn khỏi phải quyết định gì, cũng khỏi phụ thuộc vào quán có bán gì. (Xem "Ăn uống khi đi giải xa nhà".)'},
      {h:'Tự đo, đừng tin bài viết chung', p:'Mỗi cơ thể phản ứng khác nhau với cùng một bữa ăn, nên cách duy nhất để tìm công thức của mình là ghi lại đã ăn gì, cách giờ vào bàn bao lâu, rồi chấm phong độ buổi đó. Sau chừng hai mươi buổi bạn có một công thức riêng đáng tin hơn mọi hướng dẫn chung. (Xem "Đo độ ổn định của chính mình".)'},
    ]},
  {key:'phy_caffeine', tag:'Dinh dưỡng', title:'Caffeine: liều, thời điểm và cái giá phải trả',
    intro:'Trong danh sách này, caffeine là chất duy nhất vừa giúp vừa hại cùng lúc, và ranh giới giữa hai bên rất hẹp: đúng liều thì tỉnh hơn và giữ chú ý tốt hơn, quá liều thì tay run và đánh giá rủi ro kém đi. Caffeine đáng có một bài riêng vì người chơi bi-a dùng nó nhiều nhất mà tính toán ít nhất.',
    body:[
      {h:'Caffeine giúp được gì', p:'Caffeine làm bớt buồn ngủ và giúp giữ chú ý lâu hơn qua những quãng trận kéo dài, nhất là quãng uể oải đầu giờ chiều và các trận đêm. Lợi ích này là thật, không riêng gì cảm giác, nhưng nó không thêm cho bạn kỹ năng nào.'},
      {h:'Caffeine lấy đi gì', p:'Quá ngưỡng thì run tay, tim đập nhanh và hưng phấn tới mức đánh nhanh hơn bình thường. Đánh nhanh hơn là thay đổi nguy hiểm vì nó rút ngắn quy trình vào cú mà bạn không hay biết. (Xem "Run tay: nguyên nhân sinh lý và cách xử lý".)'},
      {h:'Tự đo ngưỡng của mình, đừng lấy số của người khác', p:'Độ nhạy với caffeine khác nhau rất nhiều giữa người với người, nên con số hợp lý chỉ tìm được bằng cách thử. Cách gọn nhất: chấm cùng một bài tập cố định ở ba mức uống khác nhau trong ba buổi tương đương rồi so điểm, đừng kết luận theo cảm giác tỉnh táo. (Xem "Đo độ ổn định của chính mình".)'},
      {h:'Thời điểm quan trọng hơn liều', p:'Cùng một lượng, uống trước trận ba mươi tới sáu mươi phút thì tác dụng rơi đúng lúc cần, còn uống rải rác thì cả ngày cứ lên rồi tụt. Chọn trước một hoặc hai mốc trong ngày rồi giữ đúng kế hoạch, và tính mốc theo giờ vào trận, đừng theo lúc thấy buồn ngủ.'},
      {h:'Đừng uống muộn nếu còn trận hôm sau', p:'Caffeine ở lại trong cơ thể nhiều giờ, nên một ly buổi chiều muộn vẫn đủ làm giấc ngủ nông đi, và cái giá của giấc ngủ nông ấy rơi vào buổi thi đấu hôm sau. Ở giải nhiều ngày, đây là một trong những lỗi âm thầm nhất. (Xem "Giấc ngủ: biến số ảnh hưởng phong độ mạnh nhất".)'},
      {h:'Bụng rỗng cộng caffeine là công thức gây run', p:'Uống cà phê khi chưa ăn gì thường làm tay run nhiều nhất, vì caffeine cộng thêm vào đường huyết đang thấp. Định uống thì ăn nhẹ trước, và nhớ rằng run lúc đó có hai nguyên nhân cùng lúc. (Xem "Dinh dưỡng cho cơ thủ".)'},
      {h:'Nước tăng lực và trà là cùng một chất, khác liều', p:'Nước tăng lực gộp caffeine liều cao với đường nhanh nên gây cả hai kiểu lên xuống cùng lúc. Trà cho liều thấp và lên chậm hơn, thường hợp hơn với trận dài. Chọn theo độ dài trận, đừng chọn theo thói quen.'},
      {h:'Nếu đang dùng quá nhiều thì giảm dần', p:'Cắt đột ngột gây đau đầu và uể oải trong vài ngày, và mấy ngày đó mà trùng giải thì còn tệ hơn đang uống nhiều. Giảm từng bước trong hai tới ba tuần, và chọn lúc không có giải để làm.'},
      {h:'Caffeine không sửa được thiếu ngủ', p:'Caffeine làm bạn thấy tỉnh hơn nhưng độ chính xác của tay vẫn chưa về mức bình thường, nên nó chỉ xoá dấu hiệu cảnh báo, vấn đề vẫn còn đó. Buổi thiếu ngủ vẫn phải chơi theo cách giữ mức tối thiểu dù đã uống cà phê. (Xem "Nâng sàn phong độ".)'},
    ]},
  {key:'phy_hydration', tag:'Dinh dưỡng', title:'Nước và điện giải',
    intro:'Trong cả mục này, nước là thứ rẻ nhất, dễ nhất và bị bỏ qua nhiều nhất. Mức mất nước đủ làm giảm tập trung và tăng mỏi mắt đến sớm hơn nhiều so với cảm giác khát, nghĩa là lúc thấy khát thì bạn đã chơi một quãng dưới mức của mình.',
    body:[
      {h:'Vì sao khát là tín hiệu tới muộn', p:'Cảm giác khát chỉ rõ khi cơ thể đã thiếu một lượng đáng kể, trong khi khả năng giữ chú ý và độ nhạy của mắt đã giảm từ trước. Vì vậy nước phải uống theo lịch, đừng chờ khát.'},
      {h:'Quán bi-a làm mất nước nhiều hơn bạn tưởng', p:'Không khí điều hoà khô, nhiều giờ trong phòng kín và gần như không đổ mồ hôi khiến người chơi chẳng có tín hiệu nào báo mình đang mất nước. Vì vậy các buổi chơi dài trong phòng lạnh hay kết thúc bằng khô mắt và đau đầu nhẹ. (Xem "Mắt và thị giác của cơ thủ".)'},
      {h:'Lịch uống gắn vào mốc của trận', p:'Cách dễ giữ nhất là gắn việc uống vào những mốc có sẵn: một ngụm mỗi lần đổi ván, uống một lần mỗi khi đổi trận, một lần khi nghỉ giữa hiệp. Gắn vào mốc thì khỏi phải nhớ, cũng khỏi phải quyết định gì lúc đang tập trung. (Xem "Giữ sức khi đánh giải cả ngày".)'},
      {h:'Uống rải, đừng uống dồn', p:'Uống nhiều một lúc thì phần lớn ra ngoài, lại làm bạn phải rời bàn giữa ván. Từng ngụm nhỏ đều đặn giữ đủ nước tốt hơn và không cắt vụn sự tập trung.'},
      {h:'Khi nào cần điện giải, khi nào không', p:'Trong phòng lạnh và không ra mồ hôi thì nước lọc là đủ. Điện giải chỉ đáng thêm khi trời nóng, phòng không điều hoà, hoặc ngày giải kéo dài và bạn ra mồ hôi thấy rõ. Dùng điện giải cho một buổi mát mẻ chỉ nạp thêm đường vào người.'},
      {h:'Nước ngọt có ga và nước ngọt đóng chai', p:'Hai loại này cho một lượng đường nhanh kèm cảm giác đầy hơi, đúng hai thứ bạn không muốn trong một trận dài. Buộc phải dùng thì coi đó là món đường nhanh, đừng tính vào nước uống. (Xem "Dinh dưỡng cho cơ thủ".)'},
      {h:'Cà phê và trà tính riêng', p:'Cà phê và trà vẫn cấp nước nhưng kèm caffeine, nên đừng dùng chúng để đủ lượng nước trong ngày. Giữ hai việc riêng trong đầu: nước để đủ nước, cà phê để giữ tỉnh táo theo kế hoạch. (Xem "Caffeine: liều, thời điểm và cái giá phải trả".)'},
      {h:'Cách tự kiểm rất đơn giản', p:'Nước tiểu màu nhạt là đủ nước, màu đậm là thiếu, và đó là phép đo miễn phí duy nhất bạn có trong ngày giải. Thêm hai dấu hiệu phụ: khô miệng và đau đầu nhẹ cuối buổi.'},
      {h:'Sau buổi chơi vẫn phải bù', p:'Buổi khuya xong là đi ngủ ngay thường để cơ thể thiếu nước qua đêm, kéo theo giấc ngủ kém và một buổi sáng uể oải bị đổ oan cho chuyện khác. Uống nước trước khi ngủ là một trong những việc rẻ nhất mà có tác dụng thật. (Xem "Hồi phục sau buổi chơi dài và sau giải".)'},
    ]},
  {key:'phy_awayfood', tag:'Dinh dưỡng', title:'Ăn uống khi đi giải xa nhà',
    intro:'Ở nhà thì ăn uống nằm trong tầm kiểm soát, còn đi giải xa thì bạn ăn ở chỗ gần nhất còn mở cửa. Kế hoạch dinh dưỡng của phần lớn người chơi đổ vỡ ở chính chỗ này, và đổ đúng vào những giải quan trọng nhất.',
    body:[
      {h:'Nguyên tắc gốc: món quen trước, món tốt sau', p:'Ở giải, món quen dạ dày đáng giá hơn món bổ mà lạ, vì rủi ro lớn nhất là một cái bụng khó chịu lúc thi đấu, thiếu chất chỉ đứng sau. Lúc này đừng thử món mới hay chế độ ăn mới.'},
      {h:'Mang theo phần nền của mình', p:'Hạt, bánh yến mạch, trái cây khô và chuối đều gọn, không cần bảo quản, đủ cho phần ăn nhẹ giữa các trận mà không phụ thuộc vào chỗ nào đang mở cửa. Lần nào đi cũng mang đúng một túi như vậy thì khỏi phải nghĩ thêm. (Xem "Dinh dưỡng cho cơ thủ".)'},
      {h:'Bữa chính đặt theo giờ trận, đừng theo giờ quán', p:'Xem lịch trận từ tối hôm trước rồi định trước giờ ăn, đừng để lịch trận đẩy bạn vào cảnh ăn ngay trước khi vào bàn hoặc bỏ hẳn một bữa. Trận rơi vào giờ ăn thì chia bữa đó thành hai lần ăn nhẹ. (Xem "Giữ sức khi đánh giải cả ngày".)'},
      {h:'Ăn hàng thì chọn theo mức dầu mỡ và độ lạ', p:'Món nhiều dầu mỡ làm chậm tiêu hoá và gây nặng người trong giờ đầu, còn món lạ thêm rủi ro đau bụng. Cơm với thịt nạc và rau luộc thì nhàm nhưng đáng tin, và ở giải thì đáng tin là tiêu chuẩn duy nhất đáng dùng.'},
      {h:'Nước uống ở nơi lạ', p:'Mang theo chai nước riêng và tự nhớ lịch uống, vì ở giải không ai nhắc, cũng khó rời bàn đi tìm nước. Ở nơi nóng hơn nhà thì tính thêm phần mất nước và thêm điện giải cho ngày dài. (Xem "Nước và điện giải".)'},
      {h:'Múi giờ và giờ ăn lệch', p:'Đi xa làm lệch cả giờ ăn lẫn giờ ngủ, và cơ thể mất vài ngày mới quen. Tới trước được một ngày thì ăn ngủ theo giờ địa phương ngay từ hôm đầu, đừng giữ giờ cũ rồi cố sửa đúng ngày thi đấu. (Xem "Giấc ngủ: biến số ảnh hưởng phong độ mạnh nhất".)'},
      {h:'Bữa sáng ở khách sạn là bữa dễ hỏng nhất', p:'Bữa tự chọn (buffet) dễ làm bạn ăn quá nhiều và quá nhiều loại, kéo theo trạng thái ì suốt buổi sáng thi đấu. Định trước một khẩu phần giống ngày thường rồi lấy đúng như vậy, và giữ y nguyên mọi ngày trong giải để bớt một biến số.'},
      {h:'Không rượu bia trong suốt giải', p:'Giao lưu buổi tối là chuyện bình thường ở giải, nhưng cái giá rơi vào sáng hôm sau, và ở giải nhiều ngày thì cộng dồn lại. Quy tắc cứng dễ giữ hơn quy tắc vừa phải. (Xem "Rượu bia, thuốc lá và các chất trong môi trường bi-a".)'},
    ]},
  {key:'behind', tag:'Tâm lý', title:'Tâm lý khi bị dẫn điểm',
    intro:'Bị dẫn chưa có nghĩa là đã thua. Nhiều trận lật ngược được nhờ người bị dẫn giữ được cái đầu.',
    body:[
      {h:'Chấp nhận và bình tĩnh', p:'Thừa nhận mình đang bị dẫn, nhưng bi-a tính từng cú, từng ván, và đối thủ vẫn phải thắng nốt phần còn lại. Hoảng lên là tự thua trước.'},
      {h:'Thu nhỏ mục tiêu', p:'Đừng nghĩ tới chuyện phải gỡ mấy ván. Chỉ tập trung thắng cú này, rồi ván này. Mục tiêu nhỏ lại thì áp lực nhẹ đi.'},
      {h:'Đừng liều sớm', p:'Bị dẫn hay sinh ra đánh liều cú khó, rồi càng lún sâu. Vẫn chọn cú chắc và đánh thủ (safety), ép đối thủ mắc lỗi, đừng tự mạo hiểm.'},
      {h:'Giữ nhịp của mình', p:'Đừng đánh nhanh theo đà hưng phấn của đối thủ. Chậm lại, làm đủ quy trình trước cú đánh. Người đang dẫn dễ nôn nóng muốn kết thúc trận rồi tự mắc lỗi.'},
      {h:'Đọc đối thủ', p:'Người dẫn điểm thường chuyển sang đánh thủ, hoặc căng cứng khi sắp thắng. Kiên nhẫn chờ lúc họ do dự.'},
      {h:'Ngôn ngữ cơ thể', p:'Đứng thẳng, thở đều, giữ vẻ bình thản: vừa trấn an mình, vừa không cho đối thủ thấy bạn nao núng.'},
      {h:'Một ván đổi đà', p:'Gỡ được một ván sạch có thể đổi tâm lý cả trận. Dồn tập trung cho ván bẻ lái đó.'},
      {h:'Nếu vẫn thua', p:'Rút bài học và ghi vào Nhật ký để trận sau đánh tốt hơn. Bị dẫn mà vẫn chiến đấu tử tế là đã thắng về bản lĩnh.'},
    ]},
  {key:'psy_pressure', tag:'Tâm lý', title:'Áp lực và khoảnh khắc căng',
    intro:'Áp lực sinh ra từ cách bạn đánh giá tình huống. Cùng một cú ăn cả, người nghĩ đây là cơ hội thì tay mượt, người nghĩ trượt là xong thì tay cứng. Cơ thể phản ứng theo suy nghĩ: thấy nguy hiểm là tim đập nhanh, cơ căng, mắt chỉ còn thấy một khoảng hẹp. Người giỏi vẫn có áp lực; họ điều tiết được nó và kéo chú ý ra khỏi hậu quả.',
    body:[
      {h:'Nền tảng: điều tiết căng thẳng bằng hơi thở', p:'Hưng phấn có một mức vừa đủ: thấp quá thì uể oải, cao quá thì cứng tay và vội. Khi thấy mình vượt ngưỡng (tim đập nhanh, nín thở, tay siết), kéo về bằng hơi thở:\n• Thở ra dài gấp đôi hít vào, ví dụ hít 4, thở ra 6-8. Thở ra dài làm hệ thần kinh dịu xuống, hạ nhịp tim chỉ sau 2-3 hơi.\n• Làm việc này trước khi cúi xuống, đừng đợi lúc đã vào tư thế.\n• Kèm thả lỏng: hạ vai, thả hàm, xoè tay cầm cơ ra rồi nắm lại cho mềm. Căng thẳng lộ ra sớm nhất và phá cú đánh nhanh nhất ở bàn tay sau. (Xem "Tay cầm cơ: nắm càng chặt, bi cái càng lệch".)'},
      {h:'Áp lực ở cú hoặc ván quyết định', p:'Vì sao: đầu gán cho cú này sức nặng lớn hơn nên cơ thể tiết adrenalin, làm tay và mắt (các cử động nhỏ, cần chính xác) kém đi đúng lúc cần nhất.\nCách chữa: hạ sức nặng của cú xuống, tự nhủ “vẫn là một cú như bao cú tôi từng đánh”. Dồn hết chú ý vào thứ cụ thể bạn điều khiển được, là điểm chạm trên bi mục tiêu, đừng nghĩ tới kết quả. Làm đúng y hệt quy trình trước cú đánh mọi khi; chính sự quen thuộc của quy trình làm hệ thần kinh yên lại.'},
      {h:'Sợ thắng (bóp cơ khi sắp về đích)', p:'Vì sao: gần thắng, bạn chuyển từ tấn công để thắng sang phòng thủ để khỏi thua. Đầu óc phòng thủ làm bạn đánh rón rén, ngập ngừng, đổi cả lối chơi đang hiệu quả.\nCách chữa: giữ nguyên lối chơi và tốc độ đã đưa bạn tới đây, đừng đánh kiểu giữ của. Thu nhỏ mục tiêu về thắng cú này, thôi nghĩ tới thắng cả trận. Đánh dứt khoát, vì cú do dự gần như luôn trượt. Muốn thắng thì phải dám kết thúc.'},
      {h:'Bị đối thủ áp đảo tâm lý', p:'Vì sao: bạn tự dựng hình ảnh đối thủ bất khả chiến bại rồi tin vào nó, nên thi đấu thu mình.\nCách chữa: tách khỏi con người đối thủ. Bàn bi không biết bạn đang đánh với ai, trên bàn chỉ có bạn, viên bi và đường cơ. Người giỏi cũng mắc lỗi và cũng căng. Đừng cố thắng họ, cứ chơi đúng lối của mình từng cú; thấy bạn không nao núng thì áp lực sẽ dồn về phía họ.'},
      {h:'Cầu toàn và kỳ vọng quá cao', p:'Vì sao: đòi cú nào cũng phải hoàn hảo thì mỗi cú thành một bài kiểm tra dễ trượt, mỗi cú chưa hoàn hảo thành một lần thất bại, ức chế dồn lại.\nCách chữa: chấm mình bằng quy trình, đừng chấm bằng kết quả: “tôi có làm đủ quy trình, ngắm rõ, đưa cơ thẳng không?”. Chấp nhận có sai số: nhà vô địch cũng có ngày chỉ đánh được 70% phong độ. Mục tiêu là đủ tốt, ít lỗi. Kỳ vọng về kết quả cả trận, cả giải được bàn riêng ở bài khác. (Xem "Hạ kỳ vọng: đặt hòn đá xuống trước khi vào bàn".)'},
      {h:'Muốn trình diễn trước người xem', p:'Vì sao: có người xem, cái tôi muốn được công nhận nên bạn chọn cú khó, cú đẹp để gây ấn tượng, bỏ qua cú đúng.\nCách chữa: chơi cho ván đấu, đừng chơi cho khán giả. Người hiểu bi-a nể cú đơn giản mà thắng, không nể cú liều mà may. Trước mỗi cú, tự hỏi “cú này giúp tôi thắng ván, hay giúp tôi trông ngầu?”, rồi luôn chọn cú giúp thắng ván.'},
    ]},
  {key:'psy_expect', tag:'Tâm lý', title:'Hạ kỳ vọng: đặt hòn đá xuống trước khi vào bàn',
    intro:'Trước trận bạn tự dặn: ván này phải thắng, người này không được thua, giải này ít nhất phải qua vòng bảng. Vào bàn, tay cứng hơn lúc tập, nhịp chệch, và thường hỏng đúng lúc đang dẫn. Trong 47 hồ sơ cơ thủ của app, đây là nét lặp lại nhiều nhất: hơn chục cơ thủ đỉnh cao, từ Đài Loan, Nhật, Áo, Tây Ban Nha tới Việt Nam, kể gần như cùng một chuyện, rằng họ đánh hay nhất khi đã tự hạ kỳ vọng xuống. Hạ kỳ vọng vẫn giữ nguyên ý muốn thắng. Việc cần làm là tách hai thứ hay bị gộp làm một: muốn thắng thì giữ, còn đòi mình phải thắng ngay hôm nay thì bỏ xuống.',
    body:[
      {h:'Kỳ vọng là gì, và vì sao nó nặng', p:'Niels Feijen định nghĩa gọn: kỳ vọng là những luật bất thành văn người chơi tự đặt lên mình, kiểu phải thắng trận này, buộc phải vào tứ kết, không được thua người này; mọi thứ thành đỗ hay trượt, sống hay chết, trong khi thi đấu không có gì được bảo đảm (Mental Mondays, 11/2025). Ông coi đó là nguồn áp lực chính, do người chơi tự sản xuất ra. Chang Jung-Lin, vô địch thế giới 2012, dùng một hình ảnh dễ nhớ hơn: ôm kỳ vọng quá lớn cũng như vừa đi vừa ôm một hòn đá (12/2023). Hình ảnh ấy không bảo kỳ vọng là sai, chỉ bảo nó nặng: mang thêm sức nặng thì bước nào cũng chậm đi.'},
      {h:'Triệu chứng: nhịp hỏng trước, kỹ thuật hỏng sau', p:'Tháng 12/2023, Chang Jung-Lin dẫn 4-0 trước một cơ thủ vô danh rồi để thua liền ba ván. Anh không đổ cho kỹ thuật mà kể: không buông lỏng ra được, cái ý nghĩ vừa muốn thắng vừa sợ thua cứ trồi lên hoài, cả nhịp đánh không đúng. Thứ vỡ trước là nhịp, đường cơ vỡ sau. Robbie Capito, năm 17 tuổi, vào vòng 32 giải vô địch thế giới 2018 gặp số một thế giới Eklent Kaçi. Anh kể thứ khoá tay mình lúc đó là kỷ lục của Hồng Kông anh sắp phá, đối thủ thì không: trong đầu quá nhiều thứ nên không đánh được đúng bài của mình. Bị dẫn 1-7, anh coi như đã thua, và chính lúc ấy cú vung cơ anh gọi là “kệ đi” xuất hiện, tức cho phép mình được là mình. Anh ngược dòng thắng trận đó. Kỳ vọng chết thì tay mới được thả ra.'},
      {h:'Kỳ vọng hay quay lại đúng lúc đang thắng', p:'Chung kết Florida Open 2025, Aloysius Yapp bị dẫn 1-5, lật lên dẫn 9-5. Rồi ý nghĩ “có khi mình thắng giải này thật” quay lại trong đầu, anh bắt đầu mắc lỗi và bị gỡ 9-9; cuối cùng anh vẫn thắng 13-10. Thứ anh chủ động chặn là viễn cảnh thắng, nỗi sợ thua thì không. Feijen gọi tên một dạng khó nhận ra hơn: bạn tin trình mình chỉ tới mức nào đó, nên khi bỗng đánh hay hơn mức ấy thì thấy khó chịu, bắt đầu nghĩ quá nhiều, chỉ chăm chăm đừng phạm lỗi, và mất tập trung chính vì đang dẫn (12/2025). Max Lechner tập quá sướng trong nửa tiếng trước chung kết US Open 2022, vào trận thì muốn bi cái lúc nào cũng phải vào vị trí hoàn hảo, đánh chấm vị trí cả ở chỗ không cần; bài học anh rút ra là ít lại là nhiều. (Xem "Dứt điểm: bản năng sát thủ khi đang dẫn".)'},
      {h:'Cách 1: đặt một mốc vừa tầm, chạm rồi thì chơi phần còn lại', p:'Albin Ouschan kể về chức vô địch thế giới 9 bi 2016: giải bắt đầu anh thấy không ổn lắm nhưng không hồi hộp, vì mục tiêu của anh chỉ là bán kết hay tứ kết, chạm mốc rồi thì hết hồi hộp; anh coi đó là một điểm rất mạnh trong lối chơi của mình. Anh lặp lại đúng khuôn ấy ở giải thế giới 2022 (mục tiêu đầu tiên là Top 16) và giải 8 bi 2023 (vòng 32). Fu Jianbo cùng Lý Hách Văn đặt mục tiêu vào tới tứ kết ở World Cup of Pool 2007, rồi trong trạng thái nhẹ nhõm đó đi một mạch tới chức vô địch. Dương Quốc Hoàng dự giải thế giới 2023 mà không đặt mục tiêu thứ hạng vì phong độ đang không tốt, và loại đương kim vô địch Shane Van Boening 11-10. Áp vào bàn quán: trận kèo với người trình cao hơn, đặt mốc là giữ được tỉ số sát tới giữa trận; giải phong trào, đặt mốc là qua vòng bảng. Chạm mốc rồi, phần còn lại là phần thưởng.'},
      {h:'Mốc thấp phải rút từ dữ kiện, đừng là câu tự dỗ', p:'Dang Jinhu vô địch giải Lugo 2023 sau hơn ba năm không đấu quốc tế. Theo báo tường thuật, trước khi đi anh không kỳ vọng gì nhiều, vì biết rõ ba năm vắng mặt và khoảng cách trình độ với cơ thủ nước ngoài là có thật. Anh không tự nhủ “đừng nghĩ tới kết quả”; anh đọc đúng tình hình và để kỳ vọng tự rơi xuống theo. Câu tự dỗ “thôi kệ, không quan trọng” dễ bị đầu mình bác ngay; một mốc rút từ dữ kiện thật (phong độ tuần này, số buổi tập, trình người bên kia) thì đầu tin được. Cách dùng: trước trận ghi vội ba dữ kiện đó ra, rồi mới đặt mốc.'},
      {h:'Cách 2: đổi chỗ đặt mục tiêu sang thứ mình điều khiển được', p:'Francisco Sánchez Ruiz tự kể mình đã đảo thứ tự nhân quả (04/2026). Trước kia là phải thắng danh hiệu nên phải chơi hay; anh bị thôi thúc dữ dội chuyện thắng cho bằng được và thấy điều đó không giúp gì, vì thua thì rất nặng. Giờ là muốn thành tay cơ khá hơn, vì khá hơn thì danh hiệu sẽ tới. Hai câu nghe gần giống nhau nhưng đặt mục tiêu vào hai chỗ khác nhau: một chỗ anh không điều khiển được, một chỗ anh điều khiển được. Cũng anh kể, bốn năm trước áp lực chung kết làm anh không đánh được lối của mình; giờ anh thích đúng những lúc áp lực nặng nhất. (Xem "Đặt mục tiêu đúng cách".)'},
      {h:'Cách 3: nhìn rộng ra để trận này nhẹ đi', p:'Skyler Woodward lớn lên với các giải bàn nhỏ ở Mỹ, cuối tuần nào cũng có. Anh tự bảo mình: áp lực là cái gì, thua thì đi giải kế tiếp, thắng thì tuần sau vẫn gặp lại nhau, chẳng thay đổi được gì. Pijus Labutis cố ý không đặt Mosconi Cup làm mục tiêu duy nhất, vì theo anh, cả năm sống chỉ để đuổi theo nó thì nó sẽ huỷ hoại mình. Carlo Biado, trước chung kết thế giới 2025, chốt sẵn với vợ: chỉ cần vào chung kết, thắng hay thua đều đem tiền thưởng chia cho một trại trẻ mồ côi. Người lập hồ sơ đọc ra rằng việc có ý nghĩa nhất đã xong trước khi trận bắt đầu, nên trận chung kết mất bớt sức phán xét. Bạn đánh ở quán mỗi tuần thì đã có sẵn lá chắn của Woodward: tối nay thua, thứ Bảy vẫn đánh tiếp.'},
      {h:'Cách 4: đừng xếp mình trên ai, cũng đừng xếp mình dưới ai', p:'Naoyuki Oi, cơ thủ Nhật từng vào chung kết thế giới, nói anh đánh với hầu hết mọi người trong tâm thế người này mạnh hơn mình; tới 2023, sau khi vô địch Tokai Grand Prix, anh tả trạng thái mang ra bàn là không nghĩ mình thắng được, cũng không nghĩ mình sẽ thua. Feijen chỉ thẳng vào con số xếp hạng: thấy người ta Fargo cao hơn nhiều thì nghĩ mình chẳng có cửa, thấy thấp hơn nhiều thì nghĩ phải thắng dễ mới đúng; cả hai cách đều tạo ra kỳ vọng khổng lồ. Câu chốt của ông: người thắng là người chơi hay nhất hôm đó, chưa chắc là người giỏi nhất (11/2025). Ở quán, con số Fargo chính là mức chấp và tiếng tăm của người kia. (Xem "Đánh kèo trên và kèo dưới (tâm lý chấp)".)'},
      {h:'Vì sao ngày có chuyện khác trong đầu lại đánh hay', p:'Năm 2022, Wiktor Zieliński vô địch hai giải trong lúc đầu óc để ở nơi khác. Tháng 2, bạn gái anh đang tìm đường rời Ukraine khi chiến sự nổ ra; anh thua ngay trận đầu rồi thắng một mạch tới ngôi vô địch, hạ Joshua Filler 9-7 ở chung kết, và nói rốt cuộc chẳng có áp lực nào vì đầu anh để ở Ukraine. Tháng 3, ví anh bị lấy sạch trong một vụ đột nhập khách sạn ba ngày trước khi anh vô địch Las Vegas Open; anh nói vẫn tập trung, vẫn muốn thắng, nhưng không có cái áp lực lớn đè lên. Người lập hồ sơ đọc ra rằng biến cố ngoài bàn đã tạm tắt phần đầu óc chuyên đo trọng lượng trận đấu. Bài học cho bạn là chủ động làm cái việc ấy bằng ba cách ở trên, đừng ngồi chờ có chuyện buồn. Ngày ốm, ngày mệt mà đánh hay cũng thường cùng lý do: hôm đó bạn không đòi gì ở mình.'},
      {h:'Hạ kỳ vọng không phải hạ nỗ lực: cái giá có thật', p:'Woodward tự chỉ ra tác dụng phụ của chính lá chắn mình dùng: nghĩ “thua cũng chẳng sao” có thể không phải hay nhất ở giải lớn, vì ở đó mình muốn thắng và đáng lẽ nên tự đẩy mạnh hơn một chút. Biado chốt xong chuyện trại trẻ mà vẫn nói vào chung kết anh tập trung cực độ, rất muốn giành bằng được chức vô địch. Chang Jung-Lin nói gọn: cứ dốc hết sức mà đánh là đúng. Ba người cho thấy cùng một ranh giới. Kỳ vọng là đòi kết quả hôm nay, bỏ xuống được. Tham vọng là hướng đi nhiều năm, giữ lại. Nỗ lực là cú đang đánh, không bao giờ hạ. Chiều ngược lại cũng có bẫy: Marco Teutscher kể tiêu chuẩn của anh đã cao tới mức trượt một bi trong cả trận cũng đủ xoá cảm giác chơi hay, tức chuẩn mực leo thành gánh nặng mới. (Xem "Chơi 100% công lực: không cú nào hời hợt".)'},
      {h:'Bẫy riêng của người tập chăm: đòi hồi vốn', p:'Feijen đặt tên “hội chứng đòi hồi vốn”: bạn đầu tư thật sự vào trình mình, đi học bài bản, tập cật lực, rồi trông đợi toàn bộ công sức ấy phải sinh lời ngay ở giải kế tiếp (11/2025). Kiểu kỳ vọng này khó nhận ra nhất, vì nó đội lốt sự chăm chỉ. Trình tăng từ tập luyện đi theo đường gập ghềnh và thường tới muộn; buổi đánh ngay sau một tuần tập nặng không phải buổi chấm điểm tuần tập ấy. Muốn biết mình có tiến không thì đo bằng bài cố định qua nhiều buổi. (Xem "Đo độ ổn định của chính mình".)'},
      {h:'Ba bước mang vào trận', p:'1) Trước trận, gọi tên kỳ vọng đang mang theo bằng đúng câu trong đầu: “phải thắng người này”, “hôm nay không được thua”. Gọi tên được là đã nhẹ đi một nửa.\n2) Đổi nó thành một mốc vừa tầm rút từ dữ kiện (Cách 1) cộng một việc trong tầm tay ở từng cú: đủ quy trình trước cú đánh, ngắm rõ, đưa cơ thẳng (Cách 2).\n3) Giữa trận, nhất là lúc đang dẫn, hễ bắt gặp ý nghĩ “sắp thắng rồi” thì làm như Yapp: quay về đúng cú trước mặt. Mượn câu của Chang Jung-Lin làm câu neo: bóng tới thì đánh, phải làm sao thì làm vậy. Ghi câu đó bằng nút ＋ Tạo câu nhắc nhở ở Thi đấu → 🔔 Nhắc nhở để mở ra lúc ngồi ghế. (Xem "Áp lực và khoảnh khắc căng".)'},
      {h:'Đọc tiếp: sáu hồ sơ cơ thủ xoay quanh kỳ vọng', p:'Mỗi hồ sơ dưới đây là lời kể đầy đủ, kèm nguồn, của một người đã dùng chính cách hạ kỳ vọng nêu trong bài. Muốn hiểu vì sao kỳ vọng nặng như hòn đá, đọc Chang Jung-Lin. (Xem "Chang Jung-Lin: hạ kỳ vọng xuống bằng không rồi để tay nghề tự chạy, hồ sơ từ 13 bài phỏng vấn".) Muốn xem mốc vừa tầm vận hành qua nhiều giải, đọc Ouschan. (Xem "Albin Ouschan: bộ công cụ dùng lúc ngồi chờ, hồ sơ từ 15 video/bài phỏng vấn".) Fu Jianbo cho thấy cả hai mặt, vô địch khi đặt mốc thấp và gãy khi ôm kỳ vọng. (Xem "Fu Jianbo: hạ kỳ vọng thì vô địch, ôm kỳ vọng thì gãy, hồ sơ từ 4 bài phỏng vấn".) Cơ thủ Việt Nam có cùng khuôn. (Xem "Dương Quốc Hoàng: hạ kỳ vọng xuống trước rồi mới vào bàn, hồ sơ từ 13 bài phỏng vấn".) Cú vung cơ “kệ đi” được kể đủ diễn biến từng ván. (Xem "Robbie Capito: buông kỳ vọng thì tay mới được thả, hồ sơ từ 14 video/bài phỏng vấn".) Còn lá chắn giải bàn nhỏ và cái giá của nó. (Xem "Skyler Woodward: hạ trọng lượng trận đấu, không cố tăng sức chịu đựng, hồ sơ từ 11 video/bài phỏng vấn".)'},
    ]},
  {key:'psy_focus', tag:'Tâm lý', title:'Tập trung và ở hiện tại',
    intro:'Mỗi lúc, đầu óc chỉ làm thật sự được một việc. Cú nào trượt vì mất tập trung thì thực ra là chú ý đã bị kéo sang chỗ khác: tỉ số, khán giả, cú vừa hỏng, hay cả trăm ý nghĩ vụn. Tập trung là biết đặt chú ý đúng chỗ (đường cơ, điểm chạm) và nhẹ nhàng kéo nó về mỗi khi lạc, gồng mình cố nghĩ thì không giúp gì.',
    body:[
      {h:'Nền tảng: quy trình trước cú đánh (pre-shot routine)', p:'Một quy trình cố định giữ cho đầu óc không trôi. Lặp y hệt ở mọi cú, ví dụ 4 bước:\n1) Đứng sau bàn, chọn cú và đường ra bi.\n2) Xác định điểm chạm lúc còn đứng.\n3) Cúi xuống theo đúng đường ngắm, nhấp cơ thử 2-3 lần.\n4) Nhịp cuối: mắt nhìn chằm chằm vào bi mục tiêu (không nhìn theo bi cái), giữ ánh mắt yên khoảng ~1 giây rồi ra cơ; người bắn giỏi gọi đây là kỹ thuật ánh mắt tĩnh (quiet eye).\nQuy trình giống nhau ở mọi cú giúp đầu khỏi phải quyết định lại, để dành chú ý cho việc quan trọng. Bài này là bài nền của cả mục Tâm lý; muốn biết các nhóm còn lại giải quyết chuyện gì thì đọc bài dẫn nhập trước. (Xem "Đầu vững thì tay mới vững".)'},
      {h:'Mất tập trung', p:'Vì sao: sức chú ý có hạn và tự trôi; càng mệt, càng căng thì càng dễ trôi.\nCách chữa: đừng cố không nghĩ gì, vì không làm được. Giao cho đầu một việc cụ thể ở mỗi bước: nói thầm “điểm chạm”, “đưa cơ thẳng”, “giữ yên”. Khi nhận ra đã lạc, đừng tự trách, chỉ nhẹ nhàng kéo về bước đang làm. Thở một hơi trước mỗi cú để gom chú ý lại từ đầu.'},
      {h:'Suy nghĩ quá nhiều (paralysis by analysis)', p:'Vì sao: cúi xuống rồi vẫn phân tích (đủ lực chưa, xoáy bao nhiêu...) là bạn chuyển từ làm theo phản xạ sang nghĩ từng bước bằng tay, nên động tác quen bỗng gượng.\nCách chữa: tách rõ hai giai đoạn. Suy nghĩ lúc còn đứng (quyết cú, lực, xoáy). Thực hiện lúc đã cúi (thôi phân tích, tin vào những buổi đã tập, ra cơ). Đã vào tư thế mà còn phân vân thì đứng dậy tính lại, đừng vừa nghĩ vừa đánh.'},
      {h:'Ám ảnh tỉ số và kết quả', p:'Vì sao: nghĩ chuyện thắng thua là nghĩ về tương lai và về thứ ngoài tầm tay, sinh lo âu mà chẳng giúp gì cho cú đang đánh.\nCách chữa: đặt hẳn mục tiêu vào quy trình bạn điều khiển được: làm đủ quy trình, ngắm rõ, đưa cơ thẳng, ra bi có kế hoạch. Càng buông kết quả, kết quả càng tốt. Bắt gặp mình đang tính điểm thì gọi tên nó, “đang nghĩ tỉ số”, rồi quay về cú trước mặt.'},
      {h:'Dễ bị ngoại cảnh làm phân tâm', p:'Vì sao: đầu luôn quét xung quanh tìm thứ mới lạ (tiếng động, chuyển động, điện thoại); đó là bản năng, bạn không hề yếu.\nCách chữa: đừng chống tiếng ồn, vì càng chống càng để ý. Chấp nhận nó có đó rồi dồn chú ý vào đường cơ; quy trình giúp chú ý chỉ chạy một đường. Giữa trận tránh lướt điện thoại, vì vừa mỏi mắt vừa kéo đầu ra khỏi trận; nhìn ra xa cho mắt nghỉ là đủ.'},
      {h:'Chủ quan khi đang dẫn', p:'Vì sao: dẫn điểm cho cảm giác an toàn giả, đầu bớt cảnh giác và bạn bắt đầu đánh cẩu thả những cú tưởng chắc ăn.\nCách chữa: đánh mỗi cú như lúc đang hoà. Vẫn làm đủ quy trình cho cả cú dễ, vì cú dễ bị coi thường là cú dễ trượt nhất. Tự nhắc “trận chưa xong tới bi cuối”. Đang dẫn mới là có lợi thế, chưa phải đã thắng.'},
    ]},
  {key:'psy_crowd', tag:'Tâm lý', title:'Tập trung khi có người xem',
    intro:'Bị nhiều người nhìn, bạn dễ tưởng ai cũng đang soi từng cú của mình, nên căng, tay cứng, chú ý trôi từ bàn ra phía khán giả. Thực tế người xem để ý bạn ít hơn bạn tưởng rất nhiều (hiệu ứng ánh đèn sân khấu), và kể cả họ có nhìn thì ánh mắt đó cũng không đổi được đường cơ. Việc cần rèn là nhận ra lúc chú ý trôi và kéo nó về thật nhanh.',
    body:[
      {h:'Vì sao có người xem là mất tập trung', p:'Đầu coi chuyện bị quan sát như một mối đe doạ nhẹ: tim đập nhanh hơn, cơ căng, và chú ý tự quét ra ngoài tìm những khuôn mặt đang nhìn. Cộng thêm hiệu ứng ánh đèn sân khấu: bạn phóng đại mức người khác để ý và phán xét mình. Kết quả là đầu bận lo họ nghĩ gì, quên lo đường cơ.'},
      {h:'Nhận ra mình đã tuột tập trung', p:'Bước đầu tiên là bắt được lúc chú ý trôi. Dấu hiệu:\n• Cúi xuống bàn mà đầu vẫn nghĩ chuyện khác (tỉ số, khán giả, cú vừa hỏng).\n• Mắt liếc về phía người xem, để ý ai đang nhìn mình.\n• Đánh vội cho xong, bỏ bước ngắm.\n• Lo mình trông thế nào, quên lo cú này đi đâu.\nChỉ cần gọi tên nó trong đầu, “mình đang mất tập trung”, là đã kéo lại được một nửa.'},
      {h:'Lấy lại tập trung trong 10 giây', p:'Đừng cố ép mình phải tập trung; giao cho mắt và đầu một việc cụ thể:\n1) Lùi khỏi bàn, đứng thẳng (đổi tư thế để đổi trạng thái).\n2) Thở hắt ra một hơi thật dài, buông vai.\n3) Neo mắt vào đúng một điểm (một chấm trên bi mục tiêu hoặc điểm chạm), nhìn tới khi mọi thứ xung quanh mờ đi.\n4) Nói một từ khoá (“điểm chạm”), rồi mới cúi xuống.\nTrong app: nút ⟳ Reset (thở) và Thi đấu → 🎯 Neo mắt chạy đúng chuỗi này cho bạn.'},
      {h:'Thu hẹp vùng chú ý', p:'Bạn không đuổi được đám đông ra khỏi quán, nhưng đẩy được họ ra rìa tầm nhìn. Dồn hết chú ý vào thứ nhỏ và trong tầm tay: đường cơ, điểm chạm, nhịp đưa cơ. Kỹ thuật ánh mắt tĩnh (quiet eye): trước khi ra cơ, giữ mắt yên trên bi mục tiêu khoảng 1 giây rồi mới đưa cơ. Mắt yên thì đầu yên.'},
      {h:'Người xem không soi bạn kỹ như bạn tưởng', p:'Phần lớn người xem đang lo ván của họ, xem điện thoại, hoặc chờ tới lượt; hiếm ai chấm điểm từng cú của bạn như bạn sợ. Kể cả họ có nhìn, ánh mắt của họ không chạm vào viên bi, không đổi được góc cơ. Đường cơ chỉ nghe theo tay bạn. Bỏ bớt gánh nặng phải trông cho giỏi thì tay tự mềm ra.'},
      {h:'Chơi cho ván đấu, đừng chơi cho khán giả', p:'Bị nhìn dễ sinh ý muốn đánh cú đẹp, cú khó để gây ấn tượng, và đó là cái bẫy. Người hiểu bi-a nể cú đơn giản mà thắng ván, không nể cú liều mà may. Trước mỗi cú, hỏi: “cú này giúp tôi thắng, hay chỉ để tôi trông ngầu?”, rồi luôn chọn cú giúp thắng. (Xem thêm bài "Áp lực và khoảnh khắc căng".)'},
      {h:'Coi ánh mắt người xem là lý do để nghiêm túc', p:'Nhìn theo cách khác: có người xem nghĩa là trận này đáng xem, một đặc quyền chứ đâu phải mối đe doạ. Đối thủ cũng đang bị nhìn y như bạn, và cũng đang căng. Lấy sự chú ý đó làm lý do để đánh nghiêm túc và tập trung hơn, đừng để nó làm bạn kiệt sức.'},
      {h:'Tập cho quen bị nhìn', p:'Tập trung khi bị quan sát là kỹ năng rèn được, không phụ thuộc tính cách. Cách quen dần: rủ người đứng xem lúc tập; tự quay video mình đánh (cảm giác bị ghi hình gần giống bị nhìn); thường xuyên đánh giải nhỏ hoặc đánh độ nhẹ cho hệ thần kinh chai với áp lực. Tiếp xúc có kiểm soát càng nhiều, đám đông càng lùi ra làm phông nền.'},
      {h:'Giữ tập trung suốt cả trận', p:'Tập trung giống cơ bắp, sẽ mỏi và trôi; việc của bạn là kéo nó về, lặp đi lặp lại. Giữ nó bằng quy trình trước cú đánh (pre-shot routine) giống hệt ở mọi cú. Giữa các cú, nhìn ra xa cho mắt nghỉ và tránh lướt điện thoại (vừa mỏi mắt vừa kéo đầu ra khỏi trận). Sau mỗi lỗi, làm lại chuỗi lấy lại tập trung rồi coi cú kế là cú mới. Đừng đòi tập trung 100% cả trận; chỉ cần tập trung đúng lúc cúi xuống và ra cơ.'},
    ]},
  {key:'psy_chair', tag:'Tâm lý', title:'Ngồi chờ tới lượt: vì sao nói chuyện là mất tập trung',
    intro:'Bạn đang tĩnh và tập trung, rồi ngồi xuống ghế chờ tới lượt, chỉ nói vài câu với ai đó là tập trung bay sạch. Chuyện này chẳng liên quan tới bản lĩnh: tập trung khi đánh và trò chuyện dùng chung một kênh trong đầu, nhưng ở hai chế độ ngược nhau. Nói chuyện bật phần đầu óc lo ngôn ngữ và giao tiếp lên, phá trạng thái tĩnh bạn vừa gây dựng, và để lại dư âm bám theo khi quay lại bàn.',
    body:[
      {h:'Vì sao chỉ một câu nói cũng phá tập trung', p:'Khi đánh, chú ý của bạn hẹp, hướng vào trong và không có lời: chỉ có cảm giác cú đánh, điểm chạm, nhịp tay. Trò chuyện thì ngược hẳn: rộng, hướng ra ngoài, bằng lời và mang tính giao tiếp (nghe, hiểu, nghĩ câu đáp, đọc nét mặt). Đầu gần như không chạy được hai chế độ này cùng lúc. Tệ hơn, bật chế độ nói lên thì dễ, còn tắt nó đi để về lại trạng thái tĩnh thì chậm.'},
      {h:'Dư âm bám theo về bàn', p:'Khi chuyển từ việc này sang việc khác, một phần đầu óc còn kẹt lại ở việc cũ. Vừa buôn xong một câu chuyện, bạn về bàn nhưng đầu vẫn đang phát lại câu vừa nói, chuyện vừa nghe. Dư âm đó tranh chỗ với cú đánh, nên dù đã cúi xuống, bạn vẫn thấy mình chưa vào trận thật.'},
      {h:'Bộ nhớ làm việc bị chiếm chỗ', p:'Đầu chỉ giữ được vài thứ cùng lúc. Trước khi ngồi xuống, phần bộ nhớ đó đang chứa kế hoạch trận, nhịp và cảm giác tay. Một cuộc nói chuyện nhồi vào đó toàn chuyện giao tiếp (câu chữ, phải đáp gì, thái độ người kia), đẩy hết kế hoạch và cảm giác ra ngoài. Tới lượt, bạn phải dựng lại từ số 0.'},
      {h:'Trạng thái bị xê dịch', p:'Nói chuyện, nhất là cười đùa hay nghe một câu hơi khó chịu, làm đổi nhịp tim và cảm xúc, kéo bạn ra khỏi trạng thái tĩnh vừa giữ được. Cảm xúc dao động càng mạnh (cười to, bực nhẹ) thì càng lâu mới lắng lại. Nó cũng kéo thói quen để ý người khác quay lại (xem bài "Tập trung khi có người xem").'},
      {h:'Ghế chờ cũng là một phần của trận', p:'Sai lầm gốc là coi lúc ngồi là giờ giải lao. Người chơi giỏi ngồi trên ghế vẫn ở trong trận: mắt theo bàn, tính sẵn đường đi của mình, giữ nhịp thở và trạng thái. Họ chưa từng rời trận nên khỏi phải cố nhảy vào lại. Nói chuyện phiếm chính là bước rời trận đó. Phải ngồi lâu vì đối thủ thủ bi liền mấy lượt thì trên ghế còn thêm việc để làm. (Xem "Bị giữ trên ghế lâu: không để mình “mất tay” khi vào bàn lại".) (Xem "Ghế chờ là chỗ làm việc" trong "Áp lực và ghế chờ: hồi hộp không hết, chỉ quen dần".)'},
      {h:'Giữ tập trung khi ngồi chờ', p:'• Quyết từ trước: trong trận không sa vào chuyện phiếm. Đáp lịch sự, ngắn, hoặc nói thẳng mà vui vẻ: “cho tao tập trung tí nhé”.\n• Mắt nhìn bàn hoặc nhìn xuống, đừng quét khán giả; theo dõi bi để đọc thế bàn.\n• Giữ một điểm tựa tĩnh: cơ trong tay, một hơi thở đều, một từ khoá.\n• Ở yên trong khoảng riêng của mình; cơ thủ chuyên nghiệp vẫn làm vậy, chẳng ai coi là bất lịch sự.'},
      {h:'Lỡ nói chuyện rồi: các bước vào lại', p:'Đã trót buôn thì đừng bước thẳng vào bàn khi người còn nguội. Khi tới lượt:\n1) Đứng dậy sớm vài giây, tách khỏi cuộc nói chuyện.\n2) Thở ra một hai hơi thật dài (nút ⟳ Reset).\n3) Neo mắt vào một điểm cho tới khi xung quanh mờ đi (Thi đấu → 🎯 Neo mắt).\n4) Làm đủ quy trình trước cú đánh (pre-shot routine), thật chậm ở cú đầu, để khởi động lại cảm giác.\nCoi cú đầu sau khi ngồi là cú làm nóng lại, đừng đòi vào ngay.'},
      {h:'Tập trung tự nhiên bền hơn tập trung gồng', p:'Phải gồng mới tĩnh được thì trạng thái đó mong manh, một câu nói là vỡ. Cấm tiệt nói chuyện thì không làm được và cũng không cần; đích đến là có một quy trình vào lại trạng thái nhanh và đáng tin, để dù bị ngắt bạn vẫn quay lại chỉ sau vài hơi thở. Khi vào lại đã thành phản xạ, chuyện phiếm hết phá được sự tập trung của bạn.'},
    ]},
  {key:'psy_chairlong', tag:'Tâm lý', title:'Bị giữ trên ghế lâu: không để mình “mất tay” khi vào bàn lại',
    intro:'Bạn đang vào tay, đối thủ bỗng chuyển sang thủ bi: vài lượt liền bạn chỉ ra bàn để gỡ snooker hay đá băng, xong lại về ghế ngồi nhìn họ đánh. Tới lúc được vào bàn lại, tay đã nguội, đầu đã kịp nghĩ ngợi đủ thứ. Bài này nhìn chiến thuật làm đối thủ mất tay từ phía người bị nhắm tới. Ngồi lâu là nguội, nhà vô địch thế giới cũng vậy; thứ rèn được là để mình nguội ít nhất và nóng lại nhanh nhất.',
    body:[
      {h:'Vì sao ngồi ghế lâu làm mất tay', p:'Ba thứ nguội cùng lúc: tay cơ (mất cảm giác lực), guồng đánh (tốc độ chơi đang quen bị cắt ngang) và cái đầu (rảnh nên bắt đầu nghĩ ngợi). Niels Feijen tả cảnh này năm 2025: ngồi trên ghế, người chơi dễ quay sang tội nghiệp bản thân, chăm chăm vào mấy cú xui; ông gọi đó là ngã ba đường, cứ để giọng tự thương hại dẫn đi là tuột rất nhanh. Thấy khó chịu là bình thường: Eklent Kaçi, sau trận chung kết UK Open 2023 thắng Joshua Filler 13-4, nhận xét về chính Filler rằng ngồi ghế quá lâu thì người ta không thấy thoải mái.'},
      {h:'Gọi tên chiến thuật đối thủ đang dùng', p:'Đối thủ đổi sang thủ bi đúng lúc bạn đang vào tay thường là có tính toán: giữ bạn trên ghế, không để lại cú dễ nào cho bạn làm nóng tay, chờ bạn ra bàn lúc tay nguội nhất. Nhận ra chiến thuật, cơn bực có nơi để đặt: đối thủ vừa đi một nước trên bàn, bạn đáp lại cũng bằng nước đi trên bàn. Feijen (2020) xếp riêng một kiểu mất bình tĩnh (tilt) do đối thủ, ví dụ bực vì thái độ của người bên kia, khiến chính mình phân tâm và đánh dở. Gọi tên được cơn bực là đã xử lý được một nửa. (Xem "Làm đối thủ “mất tay”: kiểm soát nhịp và thế trận".)'},
      {h:'Ghế là nơi làm việc: thở có đếm', p:'Albin Ouschan nói phần lớn anh dùng kỹ thuật thở khi đang ngồi ghế: hít vào 5 giây, thở ra 5 giây, nín 7 giây, làm ba bốn lượt khi gặp tình huống khó (podcast Doggin\' It, 11/2025). Fedor Gorst hít vào đếm 4, nín 4-5, thở ra 7-8 giây, làm liên tục suốt lúc ngồi chờ (2025). Con số mỗi người một khác; điểm chung là có đếm và thở ra chậm, để đầu có việc làm, khỏi quay về cú vừa hỏng. Trong app: Thi đấu → 🫁 Nhịp thở, chọn kiểu Thư giãn 4-7-8, kiểu vốn được ghi chú là hợp lúc ngồi chờ đối thủ.'},
      {h:'Ba từ soạn sẵn cho lúc thấy tủi thân', p:'Feijen khuyên: vài hơi thở sâu, xong nhìn hoặc nhắc lại một cụm không quá ba từ đã chuẩn bị từ trước, ví dụ “tập trung, tin tưởng, tấn công” (2025). Ouschan dùng một câu ngắn: chung kết thế giới 2021, trượt một bi 6 dễ để Omar Al Shaheen vượt lên, anh ngồi ghế nhìn xuống sàn ba tới năm phút, sau đó tự nhủ ván vừa rồi là ván cuối của đối thủ. Theo lời anh kể lại, từ đó đối thủ không thắng thêm ván nào. Ghi ba từ của bạn bằng nút ＋ Tạo câu nhắc nhở ở Thi đấu → 🔔 Nhắc nhở, để lúc ngồi ghế mở ra nhìn.'},
      {h:'Ở lại trong trận, hoặc tách hẳn ra ngoài', p:'Hai lối ngược nhau, lối nào cũng có nhà vô địch dùng.\n• Ở lại trong trận: mắt theo bàn và đọc bàn. Feijen (2026) khuyên mỗi lần hỏng hãy hỏi mặt bàn vừa cho mình thông tin gì: đánh mỏng hay dày, xoáy nhiều hay ít, mạnh hay nhẹ, bi phản ứng ra sao. Lúc ngồi ghế, hỏi các câu tương tự với cú của đối thủ: nỉ đang nhanh hay chậm, băng nảy thế nào, tới lượt mình sẽ đánh cú gì. Bình luận lại trận bị Dennis Orcollo dẫn 5-3 ở World Pool Masters, Feijen (2020) kể trên ghế ông tập trung vào hơi thở và kế hoạch trận.\n• Tách hẳn ra ngoài: ở chung kết World Pool Masters 2021, mỗi lần ngồi ghế chờ trọng tài xếp bi, Alex Kazakis cố ý nghĩ chuyện không dính gì tới bi-a như bạn bè, gia đình, chuyện buồn cười; ra bàn anh chỉ nghĩ ván bi. Anh thắng 9-0.\nLối hỏng là đứng giữa: mắt dán vào loạt bi của đối thủ trong khi đầu phát lại cú mình vừa trượt.'},
      {h:'Đối thủ kéo dài quá mức: dùng luật, đừng dùng cơn bực', p:'UK Open 2023, Kaçi đang dẫn 4-0 thì bị kéo vào một trận lê thê: đối thủ đánh cú nào cũng rất lâu, anh ngồi ghế chừng một tiếng. Anh đề nghị áp đồng hồ bấm giờ và kể rằng mọi thứ thay đổi; anh cũng nói không trách đối thủ, nhưng cú nào cũng phải đánh. Giải nào có quy định chống đánh chậm hay bấm giờ, bạn có thể đề nghị trọng tài xem xét. Giải không có quy định đó, cơn bực chỉ đốt sự tập trung của chính bạn, nên hãy quay về hơi thở và ba từ của mình.'},
      {h:'Đứng dậy trước khi tới lượt', p:'Đừng đợi đối thủ trượt mới bật dậy khi người còn nguội. Thấy họ sắp hết đường hoặc đang chuẩn bị thủ bi:\n1) Đứng dậy sớm vài giây, cầm cơ, đổi tư thế.\n2) Một hai hơi thở ra thật dài.\n3) Neo mắt vào một điểm cho tới khi xung quanh mờ đi (Thi đấu → 🎯 Neo mắt).\n4) Đứng trên đường cú đánh mà hình dung hết: lực, xoáy, bi cái dừng ở đâu. Gorst (2023) hình dung xong mới cúi xuống, đưa thử vài cú, dừng lại ở cuối cú lùi cơ, sau đó mới đánh.\nNghi thức vào lại sau khi ngồi ghế được tả kỹ ở bài về ghế chờ. (Xem "Ngồi chờ tới lượt: vì sao nói chuyện là mất tập trung".)'},
      {h:'Cú đầu tiên: chọn cú chắc, đừng đòi nóng ngay', p:'Người giữ bạn trên ghế thường để lại cú khó: đá băng, gỡ snooker, bi cái dính băng. Mục tiêu của cú đầu là chạm hợp lệ và trả lại cho họ một thế khó; cố đánh một cú đẹp để “lấy lại tay” là tự dâng ván. Cũng đừng chờ hết run ngay trong một cú: theo bài Feijen tự viết năm 2012, sau một cú suýt trượt giữa loạt 416 bi liên tiếp ở thể thức 14-1, ông mất thêm chừng 30 bi mới thư giãn lại được. Coi vài cú đầu là cú làm nóng lại, và chấm mình bằng việc làm đủ quy trình trước cú đánh (pre-shot routine), đừng chấm bằng bi vào hay trượt. (Xem bài tập "Thoát snooker" ở tab Rèn luyện.)'},
      {h:'Giữ tốc độ quen của mình, đừng vội bù', p:'Ngồi lâu dễ sinh cảm giác phải bù lại thời gian đã mất, nên tay bắn nhanh hơn thường lệ. Chang Jung-Lin bị Joshua Filler dẫn 0-4 ở chung kết giải 10 bi Bigfoot tại Derby City Classic 01/2019, và thắng ngược 11-9; anh nói gọn sau trận rằng mình biết phải kiên nhẫn, không được vội. Một nhà báo theo dõi anh năm 2023 ghi lại rằng dù đang dẫn xa hay gặp cú dễ, động tác ngắm và đưa cơ của anh trước sau vẫn y như một. Cú đầu sau khi ngồi lâu cũng đi đủ các bước như mọi cú khác.'},
      {h:'Đánh với mặt bàn, bỏ người kia ra khỏi đầu', p:'David Alcaide nói đối thủ là ai không quan trọng, với anh đây là mặt bàn đấu với mình; mỗi lần hỏng, anh thả lỏng trên ghế và tự nhắc đừng đánh mất tự tin, cứ đánh hết sức (podcast Doggin\' It, 06/2023). Bỏ người kia ra khỏi phép tính, cơn bực mất nơi bám. Ra bàn với gương mặt bình thản: không thở dài, không liếc đối thủ trách móc, vì người giữ bạn trên ghế đang chờ đọc xem bạn đã bực chưa. (Xem "Mặt lạnh".)'},
      {h:'Tập trước cho quen cảnh bị giữ trên ghế', p:'Max Lechner cố tình đặt luật cho bài tập để chính mình bực, ví dụ hỏng là quay lại làm từ đầu, vì theo anh, học xử lý cơn bực trong phòng tập thì ở giải, lúc trượt bi hay hỏng vị trí vẫn giữ được bình tĩnh (2022, 2024). Áp vào cảnh ngồi ghế: rủ bạn tập những ván chỉ được thủ bi qua lại; hoặc sau mỗi lần trượt, tự ngồi ghế ba phút làm đủ hơi thở và ba từ, sau đó đánh cú đầu với đủ quy trình. Bài này cùng nguồn gốc với chuyện khởi đầu chậm đầu trận, xem thêm "Vào trận chậm, nóng máy muộn (slow starter)".'},
    ]},
  {key:'psy_after', tag:'Tâm lý', title:'Sau lỗi và kiểm soát cảm xúc',
    intro:'Chẳng ai chơi cả trận mà không lỗi. Người bản lĩnh khác người thường ở thời gian trở lại bình thường sau lỗi, số lỗi thì có khi ngang nhau. Một cú hỏng chỉ mất một điểm; nhưng nó kéo theo cáu giận và ba cú ẩu tiếp theo thì bạn mất cả ván. Kỹ năng cốt lõi ở đây là lấy lại trạng thái (reset): cắt cảm xúc khỏi cú vừa rồi.',
    body:[
      {h:'Nền tảng: các bước lấy lại trạng thái sau lỗi', p:'Định sẵn một chuỗi việc ngắn làm ngay sau mỗi cú hỏng, trước khi đầu kịp sa vào nó:\n1) Thở ra một hơi thật dài cho bớt căng.\n2) Đứng thẳng, thả vai: đổi tư thế để đổi trạng thái.\n3) Nói một câu ngắn: “Xong rồi, cú tiếp theo.” (không phân tích lúc đang nóng).\n4) Nếu cần, đi vài bước ra khỏi bàn rồi quay lại như bắt đầu lượt mới.\nLàm y hệt mỗi lần để thành phản xạ. Phân tích lỗi để dành lúc bình tĩnh, hoặc ghi vào Nhật ký sau trận.'},
      {h:'Mất bình tĩnh sau lỗi (tilt)', p:'Vì sao: lỗi gây phản ứng cảm xúc (bực, xấu hổ); bị cuốn theo thì lý trí bị lấn át và bạn đánh ẩu để gỡ gấp.\nCách chữa: nhận ra sớm (“mình đang mất bình tĩnh”), vì gọi được tên nó là nó đã yếu đi một nửa. Làm các bước lấy lại trạng thái ở trên. Hạ mục tiêu về một cú kế thật đơn giản để lấy lại nhịp. Tuyệt đối không ra quyết định lớn (đánh liều) khi đang nóng.'},
      {h:'Nóng vội', p:'Vì sao: căng hoặc bực làm cơ thể tăng tốc; bạn cúi xuống và ra cơ khi người chỉ muốn cho xong, chưa thật sự sẵn sàng.\nCách chữa: chèn một khoảng dừng cố định trước cú, gồm một hơi thở và câu “chắc chưa?”. Chỉ ra cơ khi mọi thứ đã yên (mắt đúng chỗ, tay đặt xong, ngắm rõ). Đặt luật cho mình: phân vân là đứng dậy, không đánh.'},
      {h:'Thiếu kiên nhẫn', p:'Vì sao: muốn ghi điểm hoặc kết thúc nhanh làm bạn ép cú không đủ chắc và bỏ qua lựa chọn an toàn.\nCách chữa: chấp nhận rằng có cú không cần ăn. Không có cú chắc thì đánh thủ (safety) là nước đi mạnh, đâu phải nước yếu. Kiên nhẫn là vũ khí: người vội tự biếu cơ hội cho người biết chờ. Hỏi “cú chắc nhất lúc này là gì?”, đừng hỏi “cú nào ghi nhiều điểm nhất?”.'},
      {h:'Vội gỡ khi bị dẫn', p:'Vì sao: bị dẫn tạo cảm giác cấp bách, bạn muốn gỡ hết ngay bằng cú liều, và thường lún sâu hơn.\nCách chữa: chia nhỏ khoảng cách, chỉ tập trung gỡ một ván, rồi một ván nữa. Giữ cú chắc và đánh thủ, ép đối thủ mắc lỗi, đừng tự mạo hiểm. Nhiều trận lật ngược được nhờ người bị dẫn giữ cái đầu lạnh trong khi người dẫn bắt đầu nôn nóng.'},
      {h:'Mất động lực khi thua đậm', p:'Vì sao: khi kết quả gần như đã định, đầu thấy cố cũng vô ích và thu sức lại để tự bảo vệ.\nCách chữa: đổi mục tiêu sang thứ bạn điều khiển được: gỡ một ván sạch, tập một kỹ năng (ví dụ điều bi), giữ thái độ chuyên nghiệp tới bi cuối. Ván nào cũng cho bạn thêm dữ liệu và thêm một lần rèn bản lĩnh; cách bạn thua hôm nay định hình cách bạn thắng mai sau.'},
    ]},
  {key:'psy_confidence', tag:'Tâm lý', title:'Tự tin và giữ bình tĩnh',
    intro:'Tự tin trong bi-a là tin rằng mình sẽ làm đúng quy trình dù kết quả thế nào, đâu cần cảm giác chắc chắn bi sẽ vào. Tự nhủ suông không tạo ra tự tin; nó được xây từ ba nguồn: sự chuẩn bị (đã tập), một quy trình đáng tin (routine), và cách bạn nói chuyện với chính mình. Run và thiếu tự tin là bình thường; việc cần làm là không để chúng điều khiển tay bạn.',
    body:[
      {h:'Run tay khi căng', p:'Vì sao: lúc căng, adrenalin làm các cơ nhỏ (bàn tay, cẳng tay) run nhẹ và siết chặt tay cầm cơ, trong khi đúng những cơ này cần mềm để đưa cơ mượt.\nCách chữa, theo từng lớp:\n• Hơi thở: thở ra dài 1-2 hơi trước khi cúi để hạ adrenalin.\n• Cơ bắp: hạ vai, thả hàm; cầm cơ lỏng như cầm con chim, chỉ siết nhẹ đúng lúc chạm bi.\n• Nhịp: đưa cơ theo một nhịp đều (đếm thầm hoặc mở tab Nhịp), chuyển động đều đặn che được cái run.\n• Thời gian: ngắm xong thì ra cơ, đừng nấn ná ở tư thế cúi cho tay run thêm.'},
      {h:'Mất tự tin sau chuỗi trượt', p:'Vì sao: vài cú hỏng liên tiếp tạo ra bằng chứng giả rằng hôm nay tay mình hỏng, và niềm tin đó tự thành sự thật.\nCách chữa: cắt chuỗi bằng một cú chắc và dễ, chủ động chọn cú đơn giản để ghi một chiến thắng nhỏ, lấy lại cảm giác và nhịp. Quay về những cú nền tảng: cú dừng, cú thẳng ngắn. Nhắc mình bằng sự thật: “mình đã đánh cú này vào hàng trăm lần”; một chuỗi xui không xoá được kỹ năng đã có.'},
      {h:'Tự nói tiêu cực', p:'Vì sao: lời tự nhủ (“kiểu gì cũng trượt”, “đừng có hỏng”) dẫn hướng cho chú ý và cơ thể. Đầu lại khó xử lý câu phủ định: “đừng đánh xuống lỗ” làm đầu bám vào chữ “xuống lỗ”.\nCách chữa: đổi cả nội dung lẫn dạng câu.\n• Từ phán xét sang hướng dẫn: “đừng run” đổi thành “đưa cơ thẳng, giữ yên”.\n• Từ phủ định sang việc cần làm: “đừng chết cái” đổi thành “đánh tâm, dừng bi cái”.\n• Ngắn, ở hiện tại: một hai từ khoá cho mỗi cú (ví dụ “chạm, thẳng”) đủ dẫn dắt mà không lan man.\nGiọng nói bên trong là huấn luyện viên của bạn, nên để nó bình tĩnh và có ích.'},
    ]},
  {key:'psy_flow', tag:'Tâm lý', title:'Vào vùng dòng chảy (the zone)',
    intro:'Trạng thái dòng chảy (flow, the zone) là lúc bạn đánh mà như không cần nghĩ: tay tự làm, thời gian như chậm lại, bi vào nhẹ nhàng. Bạn không thể dùng ý chí ép mình vào trạng thái này; càng cố thì cái đầu phân tích càng bật lên và đẩy nó ra xa. Nhưng bạn tạo được điều kiện để nó dễ tới, và học được cách không phá nó khi đã ở trong.',
    body:[
      {h:'Dòng chảy là gì, cảm giác thế nào', p:'Dấu hiệu: động tác trơn tru không gợn, đầu im lặng (không lảm nhảm phân tích), chú ý dồn hết vào bàn, mất cảm giác thời gian, tự tin nhẹ nhõm mà không gồng. Bạn không cố, mọi thứ tự diễn ra. Lúc đó kỹ năng đã tập được bung ra tự nhiên vì phần đầu óc tỉnh táo thôi chen vào.'},
      {h:'Vì sao không thể ép mình vào dòng chảy', p:'Dòng chảy là lúc phần vô thức làm việc. Khi bạn tự nhủ “phải vào trạng thái ngay”, bạn bật phần ý thức lên (phân tích, kỳ vọng, theo dõi), mà chính phần này khoá dòng chảy lại. Giống giấc ngủ: càng cố ngủ càng tỉnh. Việc của bạn là dọn đường rồi để nó tự tới.'},
      {h:'Dọn điều kiện để dòng chảy dễ đến', p:'• Lo phần chuẩn bị: khởi động kỹ, thuộc quy trình trước cú đánh (routine) tới mức không phải nghĩ.\n• Đặt mục tiêu vào quá trình (quy trình, điểm chạm), bỏ mục tiêu kết quả; bỏ được kỳ vọng là bỏ được rào cản lớn nhất.\n• Chọn độ khó vừa: quá dễ thì chán, quá khó thì lo; dòng chảy hay tới khi việc thách thức vừa đủ.\n• Một quy trình lặp đều tạo ra nhịp, làm cái đầu phân tích dịu xuống.'},
      {h:'Đừng phá dòng chảy khi đang ở trong', p:'Sai lầm kinh điển: đang đánh ngon bỗng nghĩ “ồ, mình đang vào trạng thái!” hay “thắng 5 ván liền rồi”, thế là ý thức bật lại và dòng chảy tắt. Thấy mình đang trôi chảy thì đừng phân tích nó, đừng đếm thành tích. Cứ làm y hệt: quy trình, điểm chạm, cú tiếp theo. Coi như không có gì đặc biệt.'},
      {h:'Đường trở lại khi tuột khỏi dòng chảy', p:'Tuột ra là bình thường (một cú hỏng, một tiếng động, một ý nghĩ chen vào). Đừng tiếc vì mất cảm giác, càng níu càng xa. Quay về nền tảng: một hơi thở, một điểm neo cho mắt, làm đủ quy trình cho một cú thật đơn giản. Dòng chảy không bật tắt theo ý muốn, nhưng làm đúng quy trình thì nó dễ quay lại.'},
      {h:'Tập để dòng chảy đến thường hơn', p:'Dòng chảy không đến ngẫu nhiên. Nó tới thường hơn với người (1) có kỹ năng đã thành phản xạ nhờ tập nhiều, (2) có quy trình ổn định, (3) quen buông kết quả. Càng tập tới mức không phải nghĩ mới làm được, nền cho dòng chảy càng dày. Bạn không ép được nó, nhưng tập luyện làm nó ghé thăm nhiều hơn.'},
    ]},
  {key:'psy_momentum', tag:'Tâm lý', title:'Đà và động lượng trận đấu',
    intro:'Bi-a hiếm khi đều đều; trận đấu đi theo từng đợt. Có lúc mọi thứ trơn tru (bạn đang lên đà), có lúc đối thủ ghi liên tục (họ đang có đà), và có những khoảnh khắc đà đổi chủ. Người bản lĩnh biết tận dụng đà của mình, chủ động chặn đà đối thủ, và không hoảng khi đà tạm nghiêng về phía kia.',
    body:[
      {h:'Đà có thật, nhưng phần lớn nằm trong đầu', p:'Bàn bi không nhớ ván trước, về vật lý mỗi cú là độc lập. Đà có thật ở chỗ nó tác động lên cái đầu: đang thắng thì tự tin, tay mềm, dám đánh; thua liền mấy ván thì căng, rén, tự nghi ngờ mình. Đà chủ yếu là một chuỗi tâm lý tự nuôi nhau. Hiểu vậy thì bạn không thần thánh hoá nó, và biết mình tác động được vào nó.'},
      {h:'Đang lên đà: đừng nghĩ về nó', p:'Đang đánh ngon thì cứ đánh, giữ nguyên nhịp và lối chơi đã đưa bạn tới đây. Ba cái bẫy: (1) bắt đầu đếm thắng mấy ván rồi, (2) chuyển sang đánh kiểu giữ của, (3) tự mãn rồi lơ là cú dễ. Cả ba đều bật ý thức lên và làm nguội đà. Đánh mỗi cú như lúc đang hoà.'},
      {h:'Đối thủ đang có đà: chủ động cắt', p:'Đừng ngồi yên xem họ ghi. Cách chặn: (1) dùng quyền nghỉ, đi lại, uống nước để bẻ nhịp của họ (hợp lệ, chẳng phải tiểu xảo). (2) Tới lượt thì chậm lại, làm đủ quy trình trước cú đánh (routine), đừng cuốn theo tốc độ hưng phấn của họ. (3) Chọn một cú chắc để ghi điểm cắt mạch, lấy lại cảm giác. Một ván sạch của bạn có thể tắt đà của họ.'},
      {h:'Khoảnh khắc đà đổi chủ', p:'Đà thường xoay ở một cú bản lề: đối thủ vừa trượt cú dễ, hoặc bạn vừa gỡ được một ván khó. Nhận ra khoảnh khắc đó và dồn tập trung vào nó, vì lúc này một cú tốt kéo theo cả chuỗi. Ngược lại, đừng để một cú xui thành cái cớ cho đà tuột: coi nó là một cú lẻ, đừng coi là điềm báo.'},
      {h:'Không hoảng khi đà nghiêng về đối thủ', p:'Đà lên xuống như sóng, chưa phải bản án. Bị dồn một mạch chưa có nghĩa là trận đã hết, chỉ có nghĩa là tới lúc bạn kiên nhẫn chờ sóng đổi. Giữ cú chắc, giữ lối đánh thủ (safety), giữ đầu lạnh; người đang hưng phấn dễ nôn nóng và tự mở ra cơ hội cho đà quay lại. Đà là chuyện cảm xúc, còn thứ đo được ngay trên bàn là quyền điều khiển ván. (Xem thêm "Tâm lý khi bị dẫn điểm", "Quyền chủ động: ai đang điều khiển ván" và "Giành lại quyền chủ động khi đã mất".)'},
    ]},
  {key:'psy_stamina', tag:'Tâm lý', title:'Sức bền tâm lý cho trận dài',
    intro:'Sức tập trung có hạn và hao dần như pin. Trong trận dài hay giải cả ngày, người thua ở ván cuối thường đã cạn tập trung từ trước, dù tay vẫn đủ tốt. Kỹ năng cần rèn là phân bổ sự tập trung cho khôn, và biết cách nạp lại.',
    body:[
      {h:'Tập trung hao dần, không bật tắt được tuỳ ý', p:'Mỗi lần gồng ý chí để tập trung, để kìm cảm xúc, để tính toán, bạn tiêu một phần pin. Cố tập trung 100% suốt cả ngày là cách chắc chắn để cạn giữa chừng. Người bền là người tập trung khôn: đúng lúc và đúng chỗ.'},
      {h:'Chủ động lúc nào tập trung cao, lúc nào nghỉ', p:'Đừng giữ đầu óc căng liên tục. Chỉ tập trung cao trong khoảng làm việc: từ lúc bắt đầu đọc bàn tới khi đánh xong. Giữa các cú và giữa các lượt, chủ động thả bớt: nhìn xa, thả lỏng, thở. Biết nghỉ 20-30 giây giữa các cú thì tới ván thứ 10 bạn vẫn còn sức tập trung.'},
      {h:'Dấu hiệu tập trung đang cạn', p:'Bắt đầu bỏ bước trong quy trình trước cú đánh (routine), đọc bàn hời hợt, quyết định nhanh và ẩu, trượt những cú vốn dễ, dễ cáu hoặc thẫn thờ. Nhận ra sớm để nạp lại, đừng đợi phong độ tụt hẳn mới biết. (Dấu hiệu này trùng với mệt cơ thể, xem "Chơi bi-a khi mệt".)'},
      {h:'Nạp lại nhanh giữa trận', p:'• Giữa các ván: thở ra dài vài hơi, nhìn ra xa cho mắt và đầu nghỉ.\n• Tránh lướt điện thoại: mỏi mắt mà đầu không được nghỉ thật.\n• Một câu tự nhủ gọn để kéo mình về hiện tại trước ván mới.\n• Uống nước, ăn nhẹ, vì đường huyết tụt thì tập trung tụt (xem "Dinh dưỡng").'},
      {h:'Dồn sức cho đúng chỗ khi đã ngấm mệt', p:'Cuối trận, cuối ngày, sức tập trung còn ít thì dồn cho các cú và ván quyết định, đơn giản hoá phần còn lại. Chọn cú chắc, bớt tính toán cầu kỳ, giữ quy trình ở mức tối thiểu. Biết tiết kiệm pin như vậy thì thắng được người đốt sức đều đều từ đầu tới cuối.'},
      {h:'Rèn sức bền tập trung', p:'Sức bền tâm lý tập được như cơ bắp: tập những buổi dài có chủ đích (đánh 1-2 tiếng vẫn giữ đủ quy trình ở mỗi cú), tập thở hoặc thiền ngoài bàn cho quen kéo chú ý về, ngủ đủ và giữ thể lực (thân mệt thì đầu mệt theo). Càng quen giữ tập trung lâu, sức tập trung của bạn càng dồi dào. (Xem "Bài tập thể lực cho cơ thủ".)'},
    ]},
  {key:'psy_shark', tag:'Tâm lý', title:'Đối phó tiểu xảo tâm lý (sharking)',
    intro:'Có đối thủ không chơi đẹp. Họ dùng tiểu xảo tâm lý (sharking): cố tình làm bạn phân tâm, khó chịu, mất bình tĩnh để bạn tự hỏng. Biết trước các chiêu và có sẵn cách phản ứng là bạn đã miễn nhiễm được phần lớn, vì tiểu xảo chỉ ăn thua khi nó làm bạn đổi trạng thái.',
    body:[
      {h:'Nhận diện các chiêu quen thuộc', p:'• Câu giờ, chần chừ, phá nhịp khi bạn đang lên đà.\n• Bình luận đá xoáy, khen đểu, nhắc “cú này khó đấy” để bạn căng lên.\n• Cử động hoặc gây tiếng động đúng lúc bạn cúi xuống, đứng trong tầm mắt bạn.\n• Cố bắt chuyện để kéo bạn ra khỏi trạng thái (xem "Ngồi chờ tới lượt").\nGọi tên được chiêu là đã gỡ được một nửa tác dụng của nó.'},
      {h:'Nguyên tắc gốc: đừng cho họ thứ họ muốn', p:'Người dùng tiểu xảo muốn bạn phản ứng: cáu, vội, mất tập trung. Bạn không đổi trạng thái thì chiêu đó vô dụng. Phản ứng tốt nhất thường là không phản ứng: giữ vẻ bình thản, tiếp tục quy trình trước cú đánh (routine) như không có gì. Họ sẽ hiểu là vô ích.'},
      {h:'Giữ khoảng riêng của mình', p:'Trước và trong cú, thu mình vào quy trình, coi đó là khoảng không ai chen vào được. Mắt đặt trên bàn và điểm chạm, không nhìn vào mắt ai lúc đang vào cú, một hơi thở để giữ mình lại. Quy trình càng chắc, ngoại cảnh (kể cả thứ cố ý) càng lùi ra sau. Bị phá đúng lúc ra cơ thì đứng dậy, làm lại từ đầu, đừng cố đánh cho xong.'},
      {h:'Xử lý bình tĩnh và đúng luật', p:'Bị làm phiền thật sự (đứng chắn, cố ý gây tiếng động) thì xử điềm đạm: lùi lại, chờ, hoặc lịch sự nhờ trọng tài hay chủ quán, đúng luật, không sa vào cãi vã (sa vào là bạn đã thua về tâm lý). Đừng đáp trả bằng tiểu xảo: làm vậy là bạn chơi theo luật của họ và tự đốt sự tập trung của mình.'},
      {h:'Coi sự khó chịu là lý do để đánh tốt hơn', p:'Người dùng tiểu xảo thường vì họ thấy bạn đáng gờm, nên coi đó là một lời khen ngầm. Chuyển cơn khó chịu thành quyết tâm tập trung hơn, đánh sạch hơn. Cách đáp lại hay nhất là chơi hay và thắng mà vẫn nhã nhặn.'},
    ]},
  {key:'psy_variance', tag:'Tâm lý', title:'Chấp nhận may rủi và cú xui',
    intro:'Bi-a có phần may rủi: bi kê nhau, lăn trớ, đối thủ đánh trượt mà bi lại nằm đẹp, cú của bạn hoàn hảo mà bi lại dội ra. Ức chế vì xui là cách nhanh nhất để thua thêm, vì bạn không đổi được cú đã qua, chỉ đổi được cú sắp tới. Bản lĩnh là tách rõ phần mình điều khiển được khỏi phần không điều khiển được.',
    body:[
      {h:'Phân biệt cú tệ và cú xui', p:'Cú tệ là bạn ngắm hoặc đánh sai, rút ra được bài học. Cú xui là bạn làm đúng nhưng kết quả xấu vì thứ ngoài tầm tay (bi kê, mặt bàn, lăn trớ). Hai loại cần hai thái độ: cú tệ thì sửa, cú xui thì buông. Nhầm xui thành tệ thì mất tự tin oan; nhầm tệ thành xui thì không chịu sửa. Đọc đúng bản chất trước. Có một loại cú trượt trông y hệt lỗi của bạn nhưng thật ra do bụi bám giữa hai viên bi. (Xem "Bi dính" ở mục Kỹ thuật.)'},
      {h:'Vì sao ức chế vì xui làm thiệt hại nhân đôi', p:'Cú xui lấy của bạn 1 điểm. Bạn cáu rồi mất bình tĩnh hỏng thêm 3 cú sau thì bạn mất 4. Bàn bi không nợ bạn sự công bằng và không đền gì khi bạn giận. Cảm xúc tiêu cực chỉ làm bạn mệt thêm và cứng tay, viên bi đã nằm thì vẫn nằm đó.'},
      {h:'Chấp nhận là một quyết định, không phải một cảm giác', p:'Bị xui thì không cần thấy vui, chỉ cần quyết định không mang nó theo. Nói một câu ngắn: “xui thật, xong rồi, cú tiếp theo.” Thở ra một hơi, buông. Kỹ năng này lặp lại được, ai cũng tập được. (Làm các bước lấy lại trạng thái, xem "Sau lỗi và kiểm soát cảm xúc".)'},
      {h:'May rủi cân bằng về lâu dài, kỹ năng thì không', p:'Qua nhiều ván, xui và hên gần như bù nhau, chẳng ai bị bàn bi ghét riêng. Thứ tạo khác biệt lâu dài là kỹ năng và quyết định, vài cú lăn trớ không đổi được điều đó. Dồn sức vào phần bạn điều khiển được (ngắm, lực, chọn cú, thái độ), phần ngẫu nhiên cứ để nó tự cân bằng.'},
      {h:'Khi đối thủ gặp may', p:'Đối thủ đánh trượt mà bi nằm đẹp, hay ăn may một cú: bực là tự nhiên, nhưng vô ích. Họ không điều khiển được cái may đó, bạn cũng thế. Việc của bạn vẫn vậy: xử lý thế bàn trước mặt cho tốt nhất. Giữ mặt lạnh thì họ còn không đọc được bạn. Tập trung vào bàn, đừng nghĩ tới chuyện bất công.'},
    ]},
  {key:'psy_visual', tag:'Tâm lý', title:'Hình dung và diễn tập trong đầu',
    intro:'Trước khi cơ chạm bi, người chơi giỏi đã thấy cú đánh trong đầu: đường bi mục tiêu vào lỗ, đường bi cái chạy tới vị trí kế. Hình dung (visualization, mental imagery) chẳng có gì mê tín; nó cho cơ thể biết phải làm gì, và giúp bạn ngắm, điều bi, giữ bình tĩnh.',
    body:[
      {h:'Vì sao hình dung có tác dụng', p:'Khi bạn tưởng tượng một động tác và khi bạn làm thật động tác đó, đầu hoạt động gần giống nhau. Xem trước cú đánh trong đầu cho cơ thể một tấm bản đồ để làm theo, giúp bạn quyết đoán hơn, giúp mắt và tay phối hợp. Chỗ trống trong đầu cũng được lấp bằng hình ảnh cú đánh, lo lắng hết chỗ chen vào.'},
      {h:'Hình dung lúc còn đứng sau bàn', p:'Trước khi cúi xuống, đứng sau đường cơ và chiếu lại cú đánh trong đầu: thấy điểm chạm trên bi mục tiêu, thấy bi lăn vào lỗ, và quan trọng nhất là thấy đường bi cái chạy sau va chạm tới vị trí cho cú kế. Chốt xong toàn bộ hình ảnh này rồi mới vào tư thế; cúi xuống chỉ để thực hiện, không để nghĩ lại.'},
      {h:'Dùng hình dung để điều bi', p:'Điều bi tốt bắt đầu từ trong đầu: hình dung bi cái sau khi chạm bi mục tiêu sẽ đi hướng nào (theo, trô hay xoáy), chạm băng ở đâu, dừng ở đâu. Thấy trước cả đường đi thì bạn chọn được điểm chạm đầu cơ và lực phù hợp, khỏi đánh xong mới ngạc nhiên vì bi cái chạy đi đâu. (Dùng kèm mục Điều bi trong Thi đấu.)'},
      {h:'Hình dung cú vào, đừng hình dung cú hỏng', p:'Đầu bám vào hình ảnh cuối cùng bạn đưa cho nó. Bạn hình dung “đừng đánh xuống lỗ” thì đầu đầy hình ảnh bi cái xuống lỗ. Luôn hình dung kết quả muốn có: bi vào lỗ gọn, bi cái dừng đúng chỗ. Hình ảnh tích cực, cụ thể, rõ nét sẽ dẫn đường cho tay.'},
      {h:'Tập hình dung ngoài bàn', p:'Không có bàn vẫn tập được: nhắm mắt, dựng lại một thế bi, đánh nó trong đầu với đủ chi tiết (góc, lực, đường bi cái). Xem video cơ thủ giỏi rồi hình dung mình làm theo. Trước giải, diễn tập trong đầu cảnh mình bình tĩnh xử lý tình huống khó. Đầu quen thì tay theo.'},
      {h:'Ngắn gọn, đừng biến thành phân tích', p:'Hình dung là thấy (hình ảnh, cảm giác), đừng nhầm với nghĩ (lời, tính toán). Giữ cho nó nhanh và trực quan, một hai giây là đủ. Lúc đã cúi xuống mà hình dung biến thành lảm nhảm phân tích thì phản tác dụng (xem "Buông tay và tin cú đánh").'},
    ]},
  {key:'psy_trust', tag:'Tâm lý', title:'Buông tay và tin cú đánh (inner game)',
    intro:'Ai cũng từng gặp cảnh này: tập thì đánh ngon, vào trận quan trọng lại gượng. Nguyên nhân thường nằm ở phần đầu óc tỉnh táo chen vào điều khiển một động tác vốn đã thành phản xạ, kỹ năng thì vẫn đủ. Trò chơi bên trong (inner game) là học cách buông: để phần cơ thể đã tập nhuần nhuyễn làm việc, và làm im cái đầu hay xen vào.',
    body:[
      {h:'Hai phần trong bạn khi đánh', p:'Trong bạn có hai phần: phần biết làm (cơ thể, đã tập tới mức thành phản xạ) và phần hay nói (cái đầu phân tích, phán xét, lo lắng). Bạn đánh hay khi phần biết làm được tự do thực hiện. Bạn đánh dở thường là khi phần hay nói giành lấy tay lái: “cẩn thận”, “đừng hỏng”, “siết chặt hơn”… làm động tác quen bỗng gượng.'},
      {h:'Tách lúc nghĩ và lúc làm', p:'Suy nghĩ có chỗ của nó, là lúc còn đứng: chọn cú, lực, đường bi cái, điểm chạm. Đã cúi xuống vào tư thế thì thôi phân tích: ngắm rồi ra cơ, tin vào những buổi đã tập. Đã cúi mà còn phân vân thì đứng dậy quyết lại, tuyệt đối không vừa nghĩ vừa đánh.'},
      {h:'Đừng lái cú đánh', p:'Cố điều khiển từng milimet lúc đưa cơ (ghì tay, ép đường cơ) làm cứng cơ và phá nhịp tự nhiên. Ngắm cho kỹ rồi giao việc cho cú đánh, giống ném phi tiêu: bạn ngắm, rồi buông, không điều khiển mũi tiêu giữa không trung. Tin vào đường ngắm đã chọn; muốn tin được thì phải có một hệ ngắm cố định để theo, cùng thói quen giữ yên người sau khi ra ngọn. (Xem "Ngắm: bốn hệ thống và cách chọn một hệ để theo" và "Đưa cơ và giữ yên: phần cú đánh xảy ra sau khi đã quá muộn".)'},
      {h:'Giao cho cái đầu một việc đơn giản', p:'Bảo cái đầu im đi thì không được, càng bảo càng ồn. Giao cho nó một việc nhỏ, cụ thể, không phán xét để nó bận: một từ khoá (“chạm”), đếm nhịp đưa cơ, hoặc chỉ nhìn chằm chằm vào điểm chạm. Có việc vô hại để làm thì nó thôi xen vào việc của cơ thể.'},
      {h:'Niềm tin đến từ chuẩn bị', p:'Buông tay để tin cú đánh chỉ dễ khi có cái để tin, là hàng trăm lần lặp lúc tập. Càng tập tới mức thành phản xạ, càng dễ buông trong trận. Tự nhủ suông không tạo ra niềm tin; niềm tin được xây trong phòng tập. Vào trận, nhắc mình bằng sự thật: “mình đã đánh cú này vô số lần rồi”, rồi để cơ thể làm phần của nó.'},
    ]},
  {key:'psy_prematch', tag:'Tâm lý', title:'Chuẩn bị tâm lý trước trận',
    intro:'Trận đấu tâm lý bắt đầu trước khi bạn đánh cú đầu tiên. Vào trận lúc đang vội, đầu còn ngổn ngang, người chưa nóng là tự cho mình mấy ván đầu đánh như khởi động, đầy lỗi. Một chuỗi việc cố định trước trận giúp bạn bước vào bàn với đầu tĩnh, người sẵn sàng và ý định rõ ràng.',
    body:[
      {h:'Tới sớm, không vội', p:'Đến sớm để khỏi cuống. Vội vã (kẹt xe, tới sát giờ, lắp cơ vội) đẩy nhịp tim lên cao và bạn mang sự hấp tấp đó vào cú đầu. Cho mình thời gian ổn định chỗ ngồi, làm quen ánh sáng, mặt bàn, không khí quán. Phần chuẩn bị rẻ nhất mà hay bị bỏ là kiểm cây cơ, đầu cơ và lơ từ tối hôm trước. (Xem "Cơ, đầu cơ và lơ: phần bạn kiểm soát được trước khi vào bàn".)'},
      {h:'Khởi động cơ thể trước khi vào trận', p:'Cơ bắp nguội thì cú đầu run và sai cảm giác. Làm nóng cổ tay và vai, đánh vài cú thẳng và vài cú lực để lấy cảm giác tay và tốc độ bàn hôm nay. Đừng để trận đấu thành lúc khởi động (xem tab Tâm và Thân, phần khởi động).'},
      {h:'Khởi động cái đầu: bớt nhiễu, đặt ý định', p:'Vài phút trước giờ: gác chuyện ngoài (công việc, điện thoại), thở dài vài hơi cho bớt căng, và đặt ý định cho trận. Ý định nên là kiểu “làm đủ quy trình trước cú đánh (routine) ở mỗi cú”, “kiên nhẫn, chọn cú chắc”, “bình tĩnh sau lỗi”, đừng đặt “phải thắng”. Ý định về cách đánh cho bạn thứ để bám vào lúc căng.'},
      {h:'Diễn tập trong đầu', p:'Hình dung trước cảnh mình chơi bình tĩnh, xử lý tình huống khó gọn gàng, lấy lại trạng thái nhanh sau một cú hỏng. Xem trước phiên bản tốt của mình trong đầu thì cơ thể có sẵn kịch bản, và bớt lo về những thứ chưa biết. (Xem "Hình dung và diễn tập trong đầu".)'},
      {h:'Một chuỗi việc cố định', p:'Làm y hệt mỗi lần trước trận (cùng thứ tự khởi động, cùng vài hơi thở, cùng câu tự nhủ) tạo cảm giác quen thuộc, và cảm giác quen làm hệ thần kinh yên lại khi bối cảnh lạ. Chuỗi việc này là thứ bạn mang theo tới bất kỳ quán nào.'},
      {h:'Chấp nhận hồi hộp trước trận', p:'Tim đập nhanh, bụng nôn nao trước giờ đấu là bình thường, nhà vô địch cũng vậy. Đừng hiểu nó thành “mình đang sợ, hỏng rồi”. Coi nó là dấu hiệu cơ thể đang sẵn sàng, là năng lượng để tập trung. (Xem "Áp lực và khoảnh khắc căng".)'},
    ]},
  {key:'psy_resilience', tag:'Tâm lý', title:'Vượt qua thất bại và lì đòn',
    intro:'Chơi lâu thì ai cũng thua: thua trận, thua giải, thua cả những trận tưởng đã nắm chắc. Người tiến bộ khác người chững lại ở cách xử lý trận thua, số trận thua thì có khi ngang nhau: họ biến mỗi thất bại thành dữ liệu và động lực, để nó khỏi thành vết thương và nỗi sợ.',
    body:[
      {h:'Cho phép mình thất vọng, nhưng có thời hạn', p:'Thua mà buồn, mà tức là bình thường và lành mạnh, vì nó cho thấy bạn quan tâm. Đừng chối bỏ cảm xúc, nhưng đặt cho nó một giới hạn: buồn hết tối nay, hết quãng đường về, rồi chuyển sang mổ xẻ cho tỉnh táo. Cảm xúc được thừa nhận sẽ nguôi; bị đè nén thì âm ỉ thành nỗi sợ.'},
      {h:'Tách bản thân khỏi kết quả', p:'“Mình thua trận này” khác hẳn “mình là kẻ thua cuộc”. Một trận là mẫu nhỏ, chịu tác động của may rủi, phong độ hôm đó, đối thủ. Đừng để một kết quả định nghĩa giá trị hay tài năng của bạn. Người bản lĩnh thua trận mà vẫn giữ niềm tin vào chính mình.'},
      {h:'Mổ xẻ để học, đừng để dằn vặt', p:'Khi đã bình tĩnh, xem lại cho tỉnh táo: cú nào, ván nào là bước ngoặt? Mình sai quyết định hay sai thực hiện? Lỗi nào lặp lại? Ghi vào Nhật ký 1-2 điều cụ thể cần sửa. Mổ xẻ để rút bài học khác hẳn tua đi tua lại để tự trách: cái trước giúp bạn học, cái sau chỉ làm bạn mòn đi.'},
      {h:'Trận thua là bài học đắt nhất', p:'Thất bại chỉ ra đúng lỗ hổng mà lúc thắng bạn không thấy: một loại cú yếu, một kiểu tâm lý dễ vỡ, một quyết định sai lặp lại. Đối thủ mạnh và trận thua là ông thầy nghiêm khắc nhất. Đổi câu hỏi từ “sao mình tệ thế” sang “trận này dạy mình điều gì”.'},
      {h:'Đừng mang trận cũ vào trận mới', p:'Sợ lặp lại thất bại làm bạn đánh rén ở trận sau, và thế là nỗi sợ thành sự thật. Đã rút bài học và ghi lại thì khép nó lại. Vào trận mới như trang giấy trắng: đối thủ khác, thế bàn khác, và bạn đã học thêm một điều. Lì đòn là thua rồi vẫn quay lại bàn với đủ tự tin.'},
      {h:'Nhìn đường dài', p:'Cơ thủ giỏi nào cũng có cả một bãi trận thua phía sau. Sự nghiệp là đường dài; một trận, một giải chỉ là một điểm trên đó. Điều cần là phong độ đi lên qua nhiều tháng, thắng mọi trận thì không cần. Kiên trì qua các thất bại là thứ tách người trụ lại khỏi người bỏ cuộc.'},
    ]},
  {key:'psy_yips', tag:'Tâm lý', title:'Sợ cú cụ thể và chết tay (yips)',
    intro:'Nhiều người chơi tốt mọi thứ nhưng chết tay ở một loại cú: cú quyết định, cú cắt mỏng, đôi bi, hay cú ngắn tưởng dễ. Tay bỗng cứng, do dự, đánh sai một cách vô lý. Người ta gọi đó là yips, một cái khoá tâm lý, kỹ năng của bạn vẫn còn. Đã là khoá tâm lý thì gỡ được.',
    body:[
      {h:'Chết tay là khoá tâm lý, không phải mất nghề', p:'Bạn vẫn đánh được cú đó lúc tập hay lúc không quan trọng, nghĩa là kỹ năng còn nguyên. Cú đó hỏng khi bị gán một sức nặng đặc biệt (sợ hỏng, ám ảnh lần trượt trước): phần đầu óc tỉnh táo nhảy vào điều khiển một động tác vốn đã thành phản xạ và làm nó gượng. Hiểu đúng bản chất là bước gỡ đầu tiên.'},
      {h:'Vòng lặp nuôi nỗi sợ', p:'Trượt một cú, nhớ mãi, lần sau tới cú đó thì căng, càng căng càng dễ trượt, và lần trượt mới lại thành bằng chứng củng cố nỗi sợ. Kẻ thù là vòng lặp tự nuôi này, cú đánh thì vô can. Cắt vòng lặp ở khâu hiểu sự việc: một lần trượt là một cú lẻ, đừng biến nó thành “mình luôn hỏng cú này”.'},
      {h:'Hạ sức nặng của cú đánh', p:'Đối xử với cú đáng sợ y như mọi cú khác: “chỉ là một cú như bao cú”. Đừng dồn kịch tính vào nó. Dồn chú ý vào thứ cụ thể bạn điều khiển được, như điểm chạm, đưa cơ thẳng, nhịp, đừng nghĩ tới chuyện “nếu trượt thì…”. Làm đúng y quy trình trước cú đánh (routine) như mọi khi.'},
      {h:'Buông tay, đừng lái', p:'Yips nặng lên khi bạn cố điều khiển thật cẩn thận: ghì tay, đưa cơ chậm rề, canh từng li. Lúc đó chính phần ý thức đang giành tay lái. Làm ngược lại: ngắm kỹ rồi ra cơ dứt khoát, tin vào những buổi đã tập. Cú do dự gần như luôn hỏng. (Xem "Buông tay và tin cú đánh".)'},
      {h:'Giải mẫn cảm bằng tập lặp', p:'Tập riêng cú đó thật nhiều ở nơi không có áp lực, dễ trước rồi khó dần, để đầu ghi đè những lần trượt cũ bằng hàng loạt lần vào. Mỗi lần vào gọn là thêm một chút niềm tin. Có thể đổi nhẹ quy trình hoặc nhịp riêng cho cú đó để cảm giác mới hơn, thoát khỏi liên tưởng xấu.'},
      {h:'Khi đang trong trận', p:'Cú đáng sợ xuất hiện giữa trận thì: thở ra một hơi dài, nói một từ khoá, hình dung cú vào, rồi làm đủ quy trình và ra cơ dứt khoát. Có thể chưa hết sợ ngay, nhưng đừng để nỗi sợ điều khiển tay. Làm đúng nhiều lần thì cảm giác sẽ theo sau.'},
    ]},
  {key:'psy_discipline', tag:'Tâm lý', title:'Động lực và kỷ luật tập luyện',
    intro:'Tiến bộ trong bi-a đến từ hàng trăm giờ tập, mà phần lớn chẳng hào hứng chút nào. Ngày đẹp trời thì ai cũng có động lực; người giỏi lên là người vẫn tập vào ngày không có hứng. Bí quyết là dựng kỷ luật và thói quen để khỏi phụ thuộc vào cảm hứng, đi tìm thêm động lực thì không giải quyết được.',
    body:[
      {h:'Động lực bấp bênh, kỷ luật thì bền', p:'Động lực là cảm xúc, lên xuống theo tâm trạng, thời tiết, kết quả trận gần nhất. Chỉ tập khi có hứng thì bạn sẽ tập chập chờn. Kỷ luật là làm việc đã định dù cảm xúc thế nào. Người tiến bộ dựa vào hệ thống (lịch tập, thói quen), không dựa vào chuyện sáng nay có thấy thích hay không.'},
      {h:'Biến buổi tập thành thói quen', p:'Thói quen làm bớt sức ì: cùng khung giờ, cùng chỗ, cùng cách bắt đầu, để khỏi phải quyết định mỗi lần có tập hay không (mỗi lần phải quyết là một lần dễ bỏ). Gắn buổi tập vào một việc có sẵn trong ngày. Tập đã thành nếp như đánh răng thì không cần chờ có động lực.'},
      {h:'Tập có mục tiêu, đừng đánh cho vui', p:'Đánh lông bông vài tiếng khác xa tập có chủ đích. Mỗi buổi đặt 1-2 trọng tâm cụ thể (ví dụ cú trô cự ly trung bình, điều bi một băng, quy trình trước cú đánh kèm hơi thở ở mỗi cú). Đo được thì thấy được tiến bộ, và thấy tiến bộ lại nuôi động lực. (Dùng mục Bài tập và Nhật ký để chấm điểm và theo dõi.)'},
      {h:'Tập điểm yếu, đừng chỉ tập cái sướng', p:'Ai cũng thích lặp cú mình đã giỏi vì sướng tay. Nhưng tiến bộ nằm ở chỗ khó chịu: đúng những cú, những tình huống bạn hay hỏng. Dành phần lớn buổi tập cho điểm yếu; tập vậy nhàm và bực, nhưng đó là nơi trình độ của bạn thật sự lớn lên. (Xem "Cách tập điều bi cho thật sự lên trình".)'},
      {h:'Mục tiêu vào quá trình, kỳ vọng thực tế', p:'Đặt mục tiêu bạn điều khiển được: “tập 4 buổi tuần này”, “500 cú trô”, đừng đặt “phải lên hạng trong tháng”. Tiến bộ không đi theo đường thẳng: có tuần chững, có tuần như tụt. Đừng bỏ cuộc ở khúc chững, vì khúc chững luôn có. Tin vào tích luỹ: tường xây từng viên gạch, không mọc lên sau một đêm.'},
      {h:'Giữ lửa đường dài', p:'Kỷ luật giúp tập đều, nhưng muốn đi đường dài vẫn cần giữ tình yêu với môn này: thi thoảng chơi cho vui, đánh giải nhỏ để có mục tiêu, xem cơ thủ giỏi lấy cảm hứng, chơi cùng người hợp. Kỷ luật đưa bạn qua những ngày chán; niềm vui làm cả quãng đường đáng đi.'},
    ]},
  {key:'psy_stakes', tag:'Tâm lý', title:'Áp lực khi đánh có cược',
    intro:'Khi có tiền hoặc sĩ diện đặt lên bàn, cùng một cú bỗng nặng hơn hẳn: tay run, tính toán rối, dễ đánh liều hoặc rén quá mức. Áp lực được mất là có thật, nhưng nó tác động qua cách bạn nghĩ về nó. Giữ được cái đầu khi có cược là một kỹ năng riêng, tách khỏi kỹ năng đánh.',
    body:[
      {h:'Vì sao có cược làm tay đổi', p:'Khi kết quả gắn với mất mát cụ thể (tiền, sĩ diện), đầu gán cho mỗi cú sức nặng lớn hơn và cơ thể tiết adrenalin, đúng thứ làm các cử động nhỏ, cần chính xác (tay, mắt) kém đi. Bạn không yếu; ai cũng có phản ứng cơ thể này. Biết vậy để khỏi hoảng khi thấy tay mình khác lúc đánh vui.'},
      {h:'Tách tiền khỏi cú đánh', p:'Trên bàn chỉ có bi và đường cơ, con số tiền không nằm trên mặt nỉ. Nghĩ chuyện được mất là nghĩ về tương lai và về thứ ngoài tầm tay, sinh lo âu mà chẳng giúp gì cho cú đang đánh. Kéo chú ý về thứ cụ thể: điểm chạm, quy trình trước cú đánh (routine), nhịp. Chơi từng cú, đừng chơi con số tiền.'},
      {h:'Đặt mức cược trong ngưỡng bình tĩnh', p:'Trong cả chuyện cược, mức cược là thứ bạn điều khiển được nhiều nhất: chỉ chơi ở mức thua vẫn thấy bình thường. Cược quá sức chịu thì áp lực lớn tới mức không kỹ thuật nào trụ nổi, và bạn còn học phải một thói xấu là đánh trong sợ hãi. Giữ mức đủ nhỏ để đầu còn tỉnh là điều kiện tiên quyết.'},
      {h:'Đừng để cảm xúc leo thang', p:'Thua vài ván dễ sinh ý muốn gỡ gấp bằng cách tăng cược và đánh liều, con đường nhanh nhất để sa sút cả tâm lý lẫn túi tiền. Định trước giới hạn (thua tới đâu thì dừng) và giữ đúng nó từ lúc đầu còn lạnh, vì lúc đang nóng bạn không đủ tỉnh để quyết. Biết dừng là bản lĩnh, chẳng ai coi là yếu đuối.'},
      {h:'Dùng áp lực để tập trung hơn', p:'Có cược buộc bạn phải tập trung hơn, nên tận dụng cho có ích: coi đó là lý do để làm đủ quy trình, chọn cú chắc, kiên nhẫn hơn thường ngày. Hướng áp lực vào cách đánh thì nó thành sự nghiêm túc, không thành nỗi sợ. (Xem "Áp lực và khoảnh khắc căng".)'},
      {h:'Giữ tỉnh táo và chừng mực', p:'Áp lực tiền dễ kéo theo rượu bia, cay cú, chơi thâu đêm, và thứ nào cũng phá cả phong độ lẫn quyết định. Giữ đầu lạnh, chơi trong khả năng, coi trọng việc rèn kỹ năng và sự bình tĩnh hơn chuyện ăn thua một buổi. Biết dừng đúng lúc có giá trị hơn mọi cú xuất thần.'},
    ]},
  {key:'psy_slowstart', tag:'Tâm lý', title:'Vào trận chậm, nóng máy muộn (slow starter)',
    intro:'Có kiểu người 2-3 ván đầu luôn đánh dưới sức: tay lạnh, chưa có cảm giác lực, đầu còn ở ngoài trận, tới lúc nóng máy thì đã bị dẫn. Kỹ năng thường vẫn đủ; vấn đề là bạn chưa kịp chuyển trạng thái trước khi cú đầu tiên diễn ra. Tật này rèn được.',
    body:[
      {h:'Vì sao mình luôn khởi đầu chậm', p:'Ba thứ nguội cùng lúc: cơ bắp (chưa làm nóng, cú đầu run, chưa có cảm giác lực), hệ thần kinh (chưa chuyển sang trạng thái thi đấu), và cái đầu (còn vướng chuyện ngoài như công việc, đường đi tới, điện thoại). Bạn bước vào bàn nhưng chưa thật sự vào trận, nên vài ván đầu như đang khởi động.'},
      {h:'Cái giá của khởi đầu chậm', p:'Trong nhiều thể thức, ván đầu đáng giá y như ván cuối. Bị dẫn 0-2 vì chưa nóng là tự đào hố rồi phải leo lên. Ở trận ngắn (race to 4-5, ai thắng đủ 4-5 ván trước là thắng) gần như không có thời gian sửa: nóng máy tới ván 4 thì trận đã gần xong. Khởi đầu chậm thường quyết định cả trận.'},
      {h:'Khởi động cơ thể trước khi vào trận', p:'Đừng để trận đấu thành lúc làm nóng. Trước giờ: làm nóng cổ tay và vai, đánh vài cú thẳng và vài cú lực để lấy cảm giác tay và cảm nhận tốc độ nỉ, độ nảy băng hôm nay. Vào trận với tay đã ấm thì cú đầu không còn là cú dò đường. (Xem tab Tâm và Thân → khởi động; và "Chuẩn bị tâm lý trước trận".)'},
      {h:'Khởi động cái đầu: vào trận từ trước khi trận bắt đầu', p:'Vài phút trước giờ đấu: gác chuyện ngoài, thở dài vài hơi cho bớt nhiễu, diễn tập trong đầu cảnh mình chơi bình tĩnh, và đặt ý định về cách đánh cho trận. Bước tới bàn với cái đầu đã ở trong trận, không mang theo dòng suy nghĩ dở dang từ bên ngoài.'},
      {h:'Ép mình nghiêm túc từ cú đầu tiên', p:'Nhiều người vô thức đợi tới lúc quan trọng mới tập trung, nên đầu trận đánh lơ là. Làm ngược lại: coi ván đầu là ván quyết định, làm đủ quy trình trước cú đánh (pre-shot routine) ngay từ cú một. Chỉ nghiêm túc khi bị dồn thì bạn sẽ mãi khởi đầu chậm. (Xem "Chơi 100% công lực".)'},
      {h:'Đơn giản hoá vài ván đầu', p:'Khi tay còn lạnh, chưa có cảm giác lực, chọn cú chắc, lực vừa, bỏ cú hoa mỹ và cú khả năng vào thấp. Ghi điểm bằng cú đơn giản để gây dựng tự tin và đánh thức cảm giác tay; thử cú khó lúc chưa nóng mà trượt thì tụt tinh thần ngay từ đầu.'},
      {h:'Dùng ván còn nguội để dò xét', p:'Chưa nóng máy được ngay thì ít nhất dùng những ván đầu để thu thập thông tin: tốc độ bàn, băng nảy ra sao, đối thủ mạnh yếu cú nào, hay đánh kiểu gì. Vậy là dù tay chưa vào, cái đầu đã làm việc có ích và bạn không mất trắng giai đoạn đầu.'},
      {h:'Một tín hiệu để chuyển trạng thái', p:'Đặt một tín hiệu cố định báo cho cơ thể là giờ vào trận rồi: buộc lại phấn, thở ra một hơi thật dài, nói một câu neo (“bắt đầu, cú này như bao cú”). Lặp y hệt mỗi lần để đầu quen đường chuyển từ nguội sang thi đấu. Một chuỗi việc quen thuộc làm hệ thần kinh yên lại nhanh hơn ý chí.'},
      {h:'Tập riêng cú đầu tiên', p:'Trong buổi tập, thỉnh thoảng nghỉ lâu (đứng dậy, đi vài vòng) rồi bắt mình đánh chuẩn ngay cú đầu sau khi nghỉ, mô phỏng cảm giác vào trận khi người còn lạnh. Quen với chuyện lạnh mà vẫn đánh đúng quy trình thì tật khởi đầu chậm mờ dần, vì cơ thể học được cách vào việc mà không cần khởi động dài.'},
    ]},
  {key:'psy_closeout', tag:'Tâm lý', title:'Dứt điểm: bản năng sát thủ khi đang dẫn',
    intro:'Ngược với sợ thua: khi đang dẫn hoặc sắp thắng, rất nhiều người tự nhiên nhả ga, chuyển sang giữ, đánh rén, và cho đối thủ đường sống. Dứt điểm (closing out) là một kỹ năng riêng: kết thúc nhanh gọn khi cơ hội tới, đừng rề rà để trận vuột khỏi tay lúc đã cầm chắc.',
    body:[
      {h:'Vì sao càng gần thắng càng khó đánh', p:'Gần đích, đầu ngầm chuyển từ tấn công để thắng sang phòng thủ để khỏi thua. Nó bắt đầu tính hậu quả nếu để tuột, cơ thể tiết thêm chút adrenalin, và tay rén lại đúng lúc cần dứt khoát. Phản ứng này ai cũng có, chẳng phải do bạn kém bản lĩnh; biết nó để không bị nó dắt.'},
      {h:'Giữ nguyên lối chơi đã đưa bạn tới đây', p:'Bạn dẫn điểm nhờ sự dứt khoát và lối chơi tấn công. Bỏ nó đi để giữ của lúc sắp thắng là tự cởi vũ khí. Đánh ván hill (ván chỉ còn thiếu một là thắng) như đánh ván đầu, cùng tốc độ, cùng cách chọn cú. Chuyển sang đánh rón rén thường là lúc trận bắt đầu tuột.'},
      {h:'Thu mục tiêu về cú đang đánh', p:'Nghĩ “còn 2 ván nữa là vô địch” là nghĩ về tương lai, và tạo áp lực ngay lúc này. Kéo chú ý về cú trước mặt: chỉ cần thắng cú này, rồi ván này. Mục tiêu nhỏ lại thành thứ đang nằm trên bàn thì áp lực dứt điểm tan đi. (Xem "Tập trung và ở hiện tại".)'},
      {h:'Coi dứt điểm là cơ hội, đừng coi là nghĩa vụ', p:'“Mình phải không được hỏng” gây sợ; “mình được kết thúc trận bây giờ” tạo hưng phấn lành. Tâm thế đi săn khác hẳn tâm thế giữ mạng. Cùng một cú, cách bạn gọi tên nó quyết định tay bạn mềm hay cứng.'},
      {h:'Nhận ra khoảnh khắc kết thúc trận', p:'Khi đối thủ vừa hỏng để lại bàn ngon, hoặc bạn có loạt bi dọn được, dồn tập trung cao nhất vào đúng lúc đó, vì một loạt sạch lúc này đóng luôn trận. Đừng lơ là vì nghĩ coi như xong: trận chưa xong tới khi bi quyết định rơi. (Xem "Đà và động lượng trận đấu".)'},
      {h:'Cú do dự gần như luôn trượt', p:'Lúc dứt điểm, bắt buộc phải đánh dứt khoát. Ngắm cho kỹ khi còn đứng, cúi xuống rồi thì tin và ra cơ, không vừa nghĩ vừa đánh, không giảm lực nửa chừng vì sợ. Muốn thắng thì phải dám kết thúc. (Xem "Buông tay và tin cú đánh".)'},
      {h:'Đừng cho đối thủ đường sống', p:'Mỗi cú rén, mỗi cú thủ thừa lúc đáng lẽ dứt điểm là thêm một nhịp cho đối thủ hồi tinh thần và bám lại. Người bị dẫn sống nhờ chính những lúc bạn ngần ngừ. Có cú ăn chắc thì ăn; đưa họ về ghế càng nhanh, họ càng ít cơ hội lật.'},
      {h:'Bị gỡ thì lấy lại trạng thái, đừng sụp', p:'Sắp thắng mà bị gỡ 1-2 ván là bình thường, đừng để nó thành hoảng loạn (“lại tuột nữa rồi”). Làm các bước lấy lại trạng thái, quay về cú chắc, giữ đầu lạnh. Trận chưa mất tới bi cuối, và người giữ được bình tĩnh trong đoạn này thường vẫn về đích. (Xem "Sau lỗi và kiểm soát cảm xúc".)'},
      {h:'Tập đóng trận', p:'Lúc tập hoặc đánh kèo nhẹ, tự dựng tình huống áp lực: “đang ván hill, phải dọn nốt cụm này”. Tập kết thúc trận dưới sức ép để cảm giác về đích thành quen. Quen rồi thì ra trận thật, tay không còn rén, và dứt điểm thành phản xạ, hết là bài kiểm tra mỗi lần.'},
    ]},
  {key:'psy_handicap', tag:'Tâm lý', title:'Đánh kèo trên và kèo dưới (tâm lý chấp)',
    intro:'Bi-a Việt Nam đầy kèo chấp. Mỗi vai có bẫy tâm lý riêng: cửa trên gánh áp lực phải thắng, thua người yếu hơn là mất mặt; cửa dưới dễ tự ti, nghĩ kiểu gì cũng thua. Biết bẫy của vai mình đang đứng, và cách lật nó thành lợi thế, quan trọng ngang kỹ thuật.',
    body:[
      {h:'Hai vai, hai áp lực khác nhau', p:'Cửa trên sợ thua người bị coi là yếu hơn, nên đánh để khỏi mất mặt, quên mất chuyện đánh để thắng. Cửa dưới dễ buông xuôi, đánh cho có vì đằng nào chả thua. Cùng một bàn bi nhưng cái đầu hai người mang hai gánh nặng ngược nhau. Gọi tên gánh nặng của vai mình là bước gỡ đầu tiên.'},
      {h:'Cửa trên: bỏ gánh phải thắng', p:'Áp lực của cửa trên đến từ kỳ vọng (của mình, của người xem), đối thủ thì không gây ra nó. Đặt mục tiêu vào cách đánh: đánh đúng lối của mình, chọn cú chắc, kiên nhẫn. Bạn mạnh hơn thì cứ chơi bình thường, lợi thế tự hiện ra qua nhiều ván; cố chứng minh đẳng cấp bằng cú khó mới là tự phá.'},
      {h:'Cửa trên: đừng khinh địch', p:'Coi thường đối thủ yếu dẫn tới lơ là cú dễ, đánh ẩu, bỏ quy trình trước cú đánh (routine), và đó là lúc dễ trượt nhất. Tôn trọng mọi đối thủ, làm đủ quy trình cả ở cú dễ. Rất nhiều cửa trên thua vì tự mãn, tay thì vẫn hơn. (Xem "Chủ quan khi đang dẫn" trong bài "Tập trung và ở hiện tại".)'},
      {h:'Cửa trên: thua kèo chấp chẳng có gì nhục', p:'Về lâu dài, cửa trên thắng nhiều hơn nhưng không thắng 100%, vì chấp là để cân lại cơ hội. Một trận thua kèo chấp là bình thường về xác suất. Đừng để nó thành vết thương lòng khiến trận sau đánh trong sợ hãi rồi càng dễ thua tiếp. Tách kết quả một trận khỏi giá trị của mình.'},
      {h:'Cửa dưới: không có gì để mất là vũ khí', p:'Không ai kỳ vọng bạn thắng, nên bạn được chơi thả lỏng, dám đánh, dám tấn công. Nhiều cơ thủ phải cố mới có được trạng thái này, còn bạn có sẵn. Tận dụng sự tự do đó, đừng tự trói mình bằng mặc cảm mình yếu hơn nên chắc thua.'},
      {h:'Cửa dưới: điểm chấp là lợi thế thật, cứ dùng', p:'Điểm chấp là ưu thế có thật, chẳng ai bố thí cho bạn. Chơi kiên nhẫn, giữ cú chắc và đánh thủ (safety), ép cửa trên phải thắng sòng phẳng từng ván. Đừng nôn nóng đánh cho hay để chứng tỏ; cứ bám điểm chắc chắn là cách khai thác lợi thế chấp tốt nhất.'},
      {h:'Cửa dưới: đừng thần thánh hoá đối thủ', p:'Người mạnh cũng mắc lỗi, cũng căng, nhất là khi bị cửa dưới bám sát, vì lúc đó chính họ mới là người phải thắng. Đừng dựng hình ảnh bất khả chiến bại rồi tin vào nó. Tách khỏi con người đối thủ, chơi đúng lối của mình từng cú. (Xem "Bị đối thủ áp đảo tâm lý" trong "Áp lực và khoảnh khắc căng".)'},
      {h:'Đẩy áp lực về phía cửa trên', p:'Khi cửa dưới bám điểm, câu hỏi “sao mãi chưa hạ được người yếu hơn” đè lên cửa trên và họ tự căng. Bạn ở cửa dưới chỉ cần giữ mặt lạnh và bám sát, đối thủ sẽ nôn nóng và tự mở ra cơ hội cho bạn. Kiên nhẫn là đòn mạnh nhất của cửa dưới.'},
      {h:'Chọn kèo trong ngưỡng lành mạnh', p:'Dù ở vai nào, chấp quá chênh làm một bên chơi trong tuyệt vọng còn bên kia chủ quan, hỏng cả việc rèn luyện lẫn niềm vui. Kèo hay là kèo mà cả hai đều phải nghiêm túc từng cú. Giữ mức chấp và mức cược đủ để đầu còn tỉnh. (Xem "Áp lực khi đánh có cược".)'},
    ]},
  {key:'psy_pokerface', tag:'Tâm lý', title:'Mặt lạnh (poker face): giấu cảm xúc và đọc đối thủ',
    intro:'Bi-a là trò chơi tâm lý hai chiều. Cảm xúc lộ ra mặt vừa tiếp thêm tự tin cho đối thủ, vừa làm trạng thái xấu của bạn tệ thêm. Ngược lại, đọc được dấu hiệu căng hay nản của đối thủ cho bạn lợi thế khi chọn chiến thuật. Giữ mặt trung tính và quan sát tinh là một kỹ năng, và trước hết nó có lợi cho chính bạn.',
    body:[
      {h:'Vì sao mặt lạnh là lợi thế', p:'Lộ cảm xúc gây hai cái hại cùng lúc: (1) tiếp sức cho đối thủ, vì thấy bạn nao núng, tiếc nuối, cáu là họ được cổ vũ; (2) làm cảm xúc của chính bạn mạnh thêm, vì biểu lộ ra ngoài làm nó rõ hơn và khó nguôi hơn. Giữ mặt trung tính làm dịu cả hai.'},
      {h:'Trung tính, không phải vô hồn', p:'Không cần diễn kiểu lạnh như băng hay gồng mình che giấu, chỉ cần đừng phản ứng thái quá: không đấm tay ăn mừng khi vào cú đẹp, không lắc đầu than trời khi trượt. Giữ trạng thái đều đều thì đối thủ không đọc được bạn đang lên tinh thần hay đang sụp.'},
      {h:'Sau cú xấu: giấu đi, rồi buông', p:'Trượt cú dễ mà chửi thề, đập cơ, thở hắt bực bội là báo thẳng cho đối thủ biết bạn đang mất bình tĩnh. Nuốt phản ứng đó, làm các bước lấy lại trạng thái, giữ mặt như không có gì xảy ra. Đối thủ mất một manh mối, còn bạn nguôi nhanh hơn vì không diễn lại cơn bực. (Xem "Sau lỗi và kiểm soát cảm xúc".)'},
      {h:'Sau cú đẹp: đừng ăn mừng lộ liễu', p:'Hả hê quá sớm vừa xui (chưa thắng đã mừng) vừa cho đối thủ lý do để máu hơn mà lật lại. Một cái gật nhẹ rồi quay về quy trình trước cú đánh (routine) là đủ. Sát thủ thật đáng sợ vì bình thản, chẳng ai sợ người biểu diễn cảm xúc. (Xem "Dứt điểm: bản năng sát thủ khi đang dẫn".)'},
      {h:'Đọc đối thủ: dấu hiệu căng', p:'Quan sát: thở gấp hoặc nín thở trước cú, siết cơ, đánh vội cho xong, cứ chỉnh cơ hoặc chần chừ mãi, liếc tỉ số hay khán giả, lẩm bẩm than thở. Đó là dấu hiệu họ đang chịu áp lực, lúc bạn nên kiên nhẫn, chơi chắc và ép thêm để họ tự hỏng.'},
      {h:'Đọc đối thủ: dấu hiệu nản, tuột đà', p:'Buông vai, thở dài, đánh nhanh kiểu bất cần, bỏ quy trình, lẩm bẩm “thôi xong”. Thấy vậy thì siết chặt lối chơi chắc, đừng cho họ một cú may để bám lại. Một ván sạch lúc này thường dập tắt luôn hy vọng của họ. (Xem "Đà và động lượng trận đấu".)'},
      {h:'Đọc để chọn chiến thuật, đừng để khinh địch', p:'Biết đối thủ đang căng thì đánh thủ (safety) ép họ tự sai; biết họ yếu cú trô thì để lại thế buộc họ phải dùng đúng cú đó. Dùng thông tin để ra quyết định sắc hơn, nhưng đừng để nó sinh chủ quan. Đọc đối thủ là để chơi khôn hơn, chẳng phải để coi thường. Quan sát rời rạc trong một trận chỉ là mẩu tin; ghi lại có hệ thống mới thành hồ sơ dùng được lần sau. (Xem "Đọc và khai thác thói quen đối thủ".)'},
      {h:'Đừng để bị đọc ngược', p:'Đối thủ cũng đang đọc bạn. Che những thói quen lộ ý: giữ nhịp đánh không đổi dù đang thắng hay thua, đừng nhìn chằm chằm về chỗ bạn định đưa bi cái tới (lộ ý định đánh thủ), giữ ngôn ngữ cơ thể ổn định trong mọi tình huống. Bạn càng khó đoán, đối thủ càng phải tự đoán trong lo lắng. (Liên quan "Đối phó tiểu xảo tâm lý".)'},
      {h:'Ưu tiên: giữ mặt lạnh vì chính mình trước', p:'Giữ mặt lạnh trước hết là để chính bạn ổn định, lừa được đối thủ thì tính sau. Kể cả khi tập một mình hay không ai xem, phản ứng trung tính sau mỗi cú vẫn giúp bạn nguôi nhanh và giữ đầu lạnh. Đọc được đối thủ chỉ là phần được thêm; nền tảng vẫn là làm chủ cảm xúc của mình.'},
    ]},
  {key:'psy_breath', tag:'Tâm lý', title:'Hơi thở và điều tiết hưng phấn',
    intro:'Trong mọi thứ diễn ra trong người lúc thi đấu, hơi thở là thứ duy nhất bạn điều khiển trực tiếp được. Gần như bài tâm lý nào cũng mượn nó; bài này đi sâu hơn: tìm mức hưng phấn vừa đủ và dùng hơi thở kéo mình về mức đó, lúc đang quá căng cũng như lúc đang quá nguội.',
    body:[
      {h:'Mức hưng phấn vừa đủ', p:'Hưng phấn thấp quá thì uể oải, lơ đãng, đánh thiếu sắc. Cao quá thì tim đập nhanh, cơ cứng, mắt chỉ thấy một khoảng hẹp, tay ra cơ vội. Bạn đánh hay nhất ở khoảng giữa. Hơi thở kéo được bạn về đó từ cả hai phía: làm dịu lúc quá căng, làm tỉnh lúc quá nguội.'},
      {h:'Vì sao thở ra dài làm dịu người', p:'Hít vào làm tim đập nhanh lên (hệ thần kinh giao cảm), thở ra làm tim chậm lại (hệ phó giao cảm). Lúc quá căng, kéo dài hơi thở ra gấp đôi hơi hít vào, ví dụ hít 4 nhịp, thở ra 6-8 nhịp. Sau 2-3 hơi, nhịp tim đã dịu thấy rõ.'},
      {h:'Khi đang căng', p:'Dấu hiệu: nín thở lúc ngắm, tim đập nhanh, tay siết cơ, đánh vội. Cách chữa: đứng thẳng, thở ra thật dài 2-3 hơi, buông vai, thả lỏng hàm, xoè tay cầm cơ ra rồi nắm lại cho mềm, xong mới cúi xuống. Nút ⟳ Reset (thở) trong app chạy đúng chuỗi này.'},
      {h:'Khi đang nguội', p:'Dấu hiệu: lơ đãng, đánh cho có, thiếu hứng, hay gặp lúc dẫn xa, trận dài hoặc cuối ngày. Cách chữa: vài hơi thở nhanh và mạnh hơn, đi lại vài bước, nắm chặt rồi thả bàn tay, nói một câu neo để tỉnh lại. Hơi thở kéo được bạn lên cũng như kéo xuống.'},
      {h:'Thở trước khi cúi, không đợi lúc đã vào tư thế', p:'Chỉnh trạng thái là việc làm lúc còn đứng sau bàn. Đã vào tư thế mà còn phải trấn tĩnh thì muộn rồi: đứng dậy, thở, làm lại từ đầu. Vào tư thế chỉ để ngắm và ra cơ.'},
      {h:'Đưa hơi thở vào quy trình trước cú đánh', p:'Gắn một hơi thở ra cố định vào quy trình trước cú đánh (pre-shot routine), ví dụ: đứng sau bàn, thở ra một hơi dài, rồi mới cúi. Lặp lại ở mọi cú để động tác này thành phản xạ, không đợi tới lúc rối mới nhớ ra. (Xem "Tập trung và ở hiện tại".)'},
      {h:'Thở đều giữa các cú và giữa các ván', p:'Giữa các cú và giữa các ván, vài hơi thở đều giữ cho tập trung và nhịp tim ổn định suốt trận. Người nín thở cả trận thường dồn căng thẳng tới ván cuối rồi vỡ đúng lúc đó. (Xem "Sức bền tâm lý cho trận dài".)'},
      {h:'Tập thở ngoài giờ đánh', p:'Mỗi ngày dành vài phút thở 4-6 (hít 4, thở ra 6) hoặc thở hộp 4-4-4-4 (hít 4, giữ 4, thở ra 4, giữ 4). Cơ thể đã quen thì vào trận chỉ cần một hơi là về lại mức vừa đủ. (Dùng kèm tab Nhịp và tab Tâm và Thân.)'},
      {h:'Đừng biến hơi thở thành áp lực mới', p:'Thở để thả lỏng, không cần đúng kỹ thuật. Đếm nhịp làm bạn căng thêm thì bỏ đếm, chỉ cần một hơi thở ra dài và buông vai. Làm đơn giản mà đều tay có ích hơn làm cầu kỳ mà rối.'},
    ]},
  {key:'psy_selftalk', tag:'Tâm lý', title:'Lời tự nhủ và từ khoá neo (self-talk)',
    intro:'Giọng nói trong đầu bình luận từng cú của bạn suốt cả ngày, và nó có thể là huấn luyện viên hoặc kẻ phá hoại. Bạn không tắt được nó, nhưng chọn được nó nói gì và nói thế nào. Soạn một bộ câu neo của riêng mình là cách biến giọng nói đó thành người đứng về phía bạn.',
    body:[
      {h:'Giọng nói trong đầu dẫn đường cho tay', p:'Lời tự nhủ lái cả chú ý lẫn cơ thể. Nghĩ “kiểu gì cũng trượt” thì cơ thể ngầm chuẩn bị cho cú trượt. Lời tự nhủ có tác dụng lớn nhưng hay bị bỏ mặc; dùng nó có chủ ý thì nó làm việc cho bạn.'},
      {h:'Đầu khó xử lý câu phủ định', p:'“Đừng đánh xuống lỗ” làm đầu bám vào hình ảnh xuống lỗ. Luôn đổi sang việc cần làm: “đánh tâm, dừng bi cái”, “đưa cơ thẳng”. Nói với mình điều bạn muốn xảy ra, đừng nói điều bạn sợ. (Xem thêm "Hình dung cú vào, đừng hình dung cú hỏng" trong "Hình dung và diễn tập trong đầu".)'},
      {h:'Từ phán xét sang hướng dẫn', p:'“Sao ngu thế”, “lại hỏng rồi” là phán xét, chỉ làm bạn tệ thêm và cứng tay. Đổi sang lời chỉ việc: “chậm lại”, “ngắm rõ điểm chạm”, “một hơi thở”. Huấn luyện viên giỏi chỉ ra việc cần làm tiếp theo, không đứng mắng học trò giữa trận.'},
      {h:'Ngắn, ở hiện tại, cụ thể', p:'Lúc đánh không có chỗ cho diễn văn. Một hai từ khoá cho mỗi cú là đủ: “chạm”, “thẳng”, “giữ yên”, “mượt”. Từ khoá gọn dẫn dắt động tác mà không kéo đầu vào phân tích lan man; nói càng dài càng dễ vừa nghĩ vừa đánh.'},
      {h:'Soạn bộ câu neo của riêng bạn', p:'Mỗi người hợp một kiểu chữ. Tự soạn vài câu cho các tình huống hay gặp:\n• Trước cú quan trọng: “chỉ là một cú như bao cú.”\n• Khi tay run: “cầm lỏng, đưa mượt.”\n• Sau lỗi: “xong rồi, cú tiếp theo.”\n• Khi vội: “chậm lại, chắc chưa?”\n• Khi đang dẫn: “cú này như đang hoà.”\nDùng chữ của chính bạn; câu nào bật lên mà thấy dịu ngay thì giữ.'},
      {h:'Một từ khoá cho cú đánh (cue word)', p:'Chọn một từ gói cả cảm giác cú đánh tốt của bạn, như “mượt”, “xuyên”, “nhẹ”, và nói thầm đúng từ đó ở nhịp cuối trước khi ra cơ. Từ này gom chú ý vào một điểm và chặn cái đầu phân tích chen vào đúng lúc thực hiện. (Xem "Buông tay và tin cú đánh".)'},
      {h:'Tự nhủ bằng sự thật khi mất tự tin', p:'Đáp lại “hôm nay tay mình hỏng rồi” bằng bằng chứng thật: “mình đã đánh cú này vào hàng trăm lần.” Khẩu hiệu sáo rỗng (“mình là số một”) không giúp được; nhắc lại điều có thật mới cân lại được giọng nói tiêu cực. Sự thật đáng tin hơn lời động viên suông.'},
      {h:'Gọi tên trạng thái để nó dịu đi', p:'Khi nhận ra mình đang mất bình tĩnh, mất tập trung, hay đang tính tỉ số, chỉ cần nói thầm: “đang cáu”, “đang nghĩ tỉ số”. Gọi được tên cảm xúc là nó đã yếu đi một nửa, và bạn tự được kéo về hiện tại. Thứ gì gọi được tên thì bớt điều khiển được bạn.'},
      {h:'Tập tới mức tự bật ra', p:'Viết bộ câu neo ra (ghi vào Nhật ký), đọc lại trước buổi tập, dùng có chủ ý trong vài tuần. Dần dần đúng câu sẽ tự bật lên đúng lúc mà không cần cố nhớ, vì giọng nói bên trong đã được rèn lại. Như mọi kỹ năng, nó thành phản xạ nhờ lặp.'},
    ]},
  {key:'psy_slump', tag:'Tâm lý', title:'Thoát khỏi giai đoạn sa sút kéo dài (slump)',
    intro:'Khác với vài cú trượt trong một trận, sa sút (slump) là chuỗi ngày, tuần, thậm chí tháng phong độ tụt không rõ lý do: cú từng dễ bỗng hỏng, mất tự tin, càng cố càng tệ. Ai chơi lâu cũng gặp. Sa sút có quy luật và có đường ra; hoảng loạn chỉ kéo dài nó.',
    body:[
      {h:'Sa sút là bình thường, chưa phải hết thời', p:'Cơ thủ nào cũng có giai đoạn tụt, kể cả người đỉnh cao. Đó thường là một đoạn trên đường tiến bộ: cơ thể sắp xếp lại trước khi lên nấc mới nên tạm khựng. Chính việc hiểu nó thành “mình xong rồi” mới biến một lần khựng tạm thời thành sa sút dài.'},
      {h:'Chẩn đoán trước: thể chất, kỹ thuật hay tâm lý', p:'Trước khi sửa, tìm đúng bệnh. Có phải mệt, thiếu ngủ, căng thẳng trong cuộc sống đang kéo phong độ xuống? Hay một lỗi kỹ thuật nhỏ mới nhiễm (tư thế, nhịp, cách cầm cơ)? Hay chỉ là mất niềm tin, thuần tâm lý? Ba loại cần ba loại thuốc; sửa nhầm chỗ thì càng rối thêm.'},
      {h:'Vòng xoáy tự nuôi', p:'Trượt, lo, soi động tác quá mức, gồng, đánh gượng, trượt tiếp, và lần trượt mới lại thành bằng chứng củng cố nỗi lo. Bẫy lớn nhất của sa sút là bạn bắt đầu sửa cả những thứ vốn đang ổn, làm hỏng luôn phần đang chạy tốt. Nhận ra được vòng xoáy này thì đã gỡ được một nửa.'},
      {h:'Quay về những cú nền tảng', p:'Bỏ cú khó, bỏ tham vọng. Quay về những cú đơn giản nhất như cú thẳng ngắn, cú dừng, đánh vào để nghe lại cảm giác bi rơi lỗ. Xây lại niềm tin bằng hàng loạt chiến thắng nhỏ, như đổ lại móng trước khi xây tiếp. Đừng cố đánh khó để chứng minh mình chưa mất nghề.'},
      {h:'Giảm kỳ vọng, đổi thước đo', p:'Đang sa sút thì đừng chấm mình bằng thắng thua hay tỉ lệ vào bi. Đặt mục tiêu vào những việc bạn điều khiển được: “làm đủ quy trình trước cú đánh (routine) ở mỗi cú”, “cầm cơ lỏng”, “một hơi thở trước cú”. Bỏ được áp lực kết quả thì phần lớn những đợt sa sút có gốc tâm lý tự tan. (Xem "Đặt mục tiêu đúng cách".)'},
      {h:'Đừng đại tu toàn bộ', p:'Hoảng lên mà thay tư thế, thay cơ, thay cách cầm, đổi tất cả cùng lúc là cách chắc chắn kéo dài sa sút, vì bạn mất luôn cả cái nền vốn ổn. Nghi lỗi kỹ thuật thì đổi một thứ, cho nó thời gian, xem kết quả. Kiên nhẫn với một thay đổi tốt hơn đổi loạn xạ nhiều thứ một lúc.'},
      {h:'Bớt cường độ, đừng bỏ hẳn', p:'Nghỉ vài buổi cho đầu nhẹ thì tốt, nhưng nghỉ dài trong sợ hãi làm lần trở lại càng nặng nề. Duy trì tập nhẹ, ít áp lực, và tìm lại niềm vui đánh bi, đừng biến mỗi buổi thành một kỳ thi. Đổi thể thức, rủ bạn đánh vui, đổi quán cho mới mẻ cũng giúp phá vòng xoáy.'},
      {h:'Nhờ con mắt người ngoài', p:'Đang sa sút thì bạn vừa khó tự nhìn ra lỗi thật, vừa dễ tưởng tượng ra lỗi không hề có. Nhờ người giỏi hơn xem, hoặc tự quay video: thường vấn đề nhỏ hơn bạn sợ rất nhiều. Một góc nhìn khách quan cắt được vòng xoáy tự soi mà tự bạn không cắt nổi.'},
      {h:'Tin vào đường dài', p:'Đợt sa sút nào rồi cũng qua nếu bạn không bỏ cuộc giữa chừng. Phong độ đi lên theo bậc thang, trước mỗi nấc mới luôn có đoạn phẳng và đoạn tụt. Ghi lại quá trình (Nhật ký) để thấy mình từng qua những đợt trước và sẽ qua lần này. Kiên trì qua quãng khó là thứ tách người trụ lại khỏi người bỏ cuộc.'},
    ]},
  {key:'psy_goals', tag:'Tâm lý', title:'Đặt mục tiêu đúng cách',
    intro:'Mục tiêu mơ hồ (“chơi giỏi hơn”) không dẫn đường; mục tiêu sai loại (“phải lên hạng tháng này”) chỉ tạo áp lực. Đặt mục tiêu đúng thì khát vọng thành lộ trình cụ thể, và áp lực về kết quả thành động lực cho những việc bạn điều khiển được mỗi ngày.',
    body:[
      {h:'Ba tầng mục tiêu', p:'Phân biệt rõ:\n• Mục tiêu mơ ước (dài hạn, truyền cảm hứng: “lên hạng A”, “vô địch giải CLB”).\n• Mục tiêu thành tích (trung hạn, đo được: “tỉ lệ vào bi 80%”, “thắng 6/10 kèo”).\n• Mục tiêu quá trình (việc làm hằng ngày, điều khiển được 100%: “tập 4 buổi mỗi tuần”, “đủ quy trình trước cú đánh ở mỗi cú”).\nCả ba đều cần, nhưng lúc thi đấu thì chỉ giữ mục tiêu quá trình.'},
      {h:'Thi đấu thì nghĩ về cách đánh, đừng nghĩ về kết quả', p:'Kết quả (thắng thua, lên hạng) nằm ở tương lai và ngoài tầm tay trực tiếp; ôm nó lúc đánh chỉ sinh lo âu. Mục tiêu quá trình thì điều khiển được ngay bây giờ. Càng buông kết quả mà lo cho cách đánh, kết quả càng tới. (Xem "Ám ảnh tỉ số" trong "Tập trung và ở hiện tại".)'},
      {h:'Mục tiêu tốt thì cụ thể và đo được', p:'“Chơi tốt hơn” không dẫn đường. “500 cú trô tuần này”, “giữ đủ quy trình ở trên 90% số cú” thì đo được, biết đã đạt hay chưa. Đo được thì thấy được tiến bộ, và thấy tiến bộ lại nuôi động lực để đi tiếp.'},
      {h:'Thách thức vừa tầm', p:'Mục tiêu quá dễ thì chán, quá xa thì nản rồi bỏ. Đặt ở mức phải với tay mới tới. Chia mục tiêu lớn thành những mốc nhỏ hằng tuần để tuần nào cũng có một chiến thắng cụ thể; chuỗi thắng nhỏ giữ lửa cho cả quãng đường dài.'},
      {h:'Gắn mục tiêu với điểm yếu', p:'Mục tiêu nên kéo bạn vào chỗ khó chịu, tức những cú hay hỏng, những tình huống hay sụp tâm lý, đừng lặp lại cái đã giỏi cho sướng tay. Trình độ thật sự lớn lên ở chỗ đó. Dành phần lớn mục tiêu tập cho điểm yếu, dù tập vậy nhàm và bực. (Xem "Động lực và kỷ luật tập luyện".)'},
      {h:'Viết ra và theo dõi', p:'Mục tiêu để trong đầu thì dễ trôi. Ghi ra (dùng tab Nhật ký và mục Bài tập của app), chấm điểm định kỳ, điều chỉnh. Có theo dõi thì mục tiêu hết là một mong muốn mơ hồ, bạn thấy được mình đang đi tới đâu.'},
      {h:'Kỳ vọng thực tế: tiến bộ không đi theo đường thẳng', p:'Sẽ có tuần chững, có tuần như tụt lùi. Đừng đặt mục tiêu kiểu tháng nào cũng phải lên hạng rồi bỏ cuộc khi gặp đoạn chững, vì đoạn chững luôn có. Tin vào tích luỹ: tường xây từng viên gạch, không mọc lên sau một đêm. (Xem "Thoát khỏi giai đoạn sa sút kéo dài".)'},
      {h:'Xem lại và điều chỉnh định kỳ', p:'Mục tiêu đặt ra rồi vẫn sửa được. Vài tuần một lần, soi lại: đạt chưa, còn hợp không, cần nâng hay hạ? Đạt rồi thì đặt mốc mới; mãi không đạt thì có thể mốc quá xa hoặc sai trọng tâm. Mục tiêu dùng để định hướng, nên chỉnh nó theo đường đi thực tế của bạn.'},
      {h:'Mục tiêu để giúp bạn, đừng để nó hành bạn', p:'Mục tiêu chỉ tạo áp lực và giết niềm vui là mục tiêu đặt sai, thường vì nặng về kết quả. Mục tiêu tốt làm mỗi buổi tập rõ ràng hơn và mỗi tiến bộ nhỏ đáng mừng hơn. Giữ cân bằng giữa tham vọng và niềm vui chơi bi. (Xem "Tránh kiệt sức và giữ lửa lâu dài".)'},
    ]},
  {key:'psy_burnout', tag:'Tâm lý', title:'Tránh kiệt sức và giữ lửa lâu dài (burnout)',
    intro:'Đam mê quá mức, tập quá tải, hoặc biến mỗi buổi chơi thành áp lực thắng thua thì lâu ngày sẽ kiệt sức: mất hứng, chán bàn bi, đánh đâu hỏng đó, thậm chí muốn bỏ. Kiệt sức (burnout) là dấu hiệu bạn đã cạn sức, chẳng phải lười. Muốn đi đường dài với bi-a thì cần giữ được lửa, kỷ luật thôi chưa đủ.',
    body:[
      {h:'Nhận biết dấu hiệu kiệt sức', p:'Mất hứng với thứ từng yêu, thấy tập luyện là gánh nặng, cáu bẳn, phong độ tụt kéo dài dù vẫn tập, ngại cầm cơ, kết quả kém làm hỏng tâm trạng cả ngày. Nhận ra sớm để điều chỉnh, đừng đợi tới lúc chỉ muốn bỏ hẳn mới biết mình đã kiệt sức.'},
      {h:'Vì sao người đam mê dễ kiệt sức', p:'Càng yêu và càng nghiêm túc càng dễ kiệt sức, vì dồn quá nhiều, kỳ vọng quá cao, và gắn giá trị bản thân vào kết quả. Cường độ cao mà không có thời gian hồi phục thì cạn sức. Lửa lớn mà không biết giữ thì cháy hết nhanh hơn lửa vừa.'},
      {h:'Chủ động nghỉ cũng là một phần của tập luyện', p:'Đầu và cơ thể cần hồi phục mới tiến bộ được, y như cơ bắp cần ngày nghỉ. Nghỉ vài ngày, đôi khi một hai tuần, chẳng phải lười biếng; nó cho hệ thần kinh sắp xếp lại và làm bạn nhớ bàn bi. Trở lại sau một khoảng nghỉ đúng lúc thường thấy tươi và sắc hơn.'},
      {h:'Tách giá trị bản thân khỏi kết quả', p:'Trận thua nào cũng thành một vết thương vào lòng tự trọng thì áp lực dồn lại và sớm muộn sẽ kiệt sức. Bạn là người chơi bi, đâu phải cái tỉ số. Chơi vì bạn yêu nó và vì nó rèn bạn, đừng chơi để chứng minh giá trị con người mình. (Xem "Vượt qua thất bại và lì đòn".)'},
      {h:'Giữ lửa: xen vào những buổi chơi cho vui', p:'Đâu phải buổi nào cũng là tập nghiêm túc hay kèo căng. Thỉnh thoảng đánh vô tư, thử thể thức lạ, chơi với người hợp gu, đánh vài cú cho đẹp mắt. Niềm vui ban đầu của trò chơi là thứ giữ bạn ở lại; đừng để kỷ luật làm mất chính thứ đã kéo bạn đến với bi-a.'},
      {h:'Đa dạng để khỏi nhàm', p:'Lặp mãi một kiểu tập thì dễ chán và dễ kiệt sức. Đổi bài, đổi mục tiêu, đổi quán, đổi đối thủ, xem cơ thủ giỏi lấy cảm hứng, đặt một giải nhỏ làm mốc để mong chờ. Cái mới giữ cho đầu óc hứng thú, mà đầu óc hứng thú thì học nhanh hơn.'},
      {h:'Cân bằng với phần đời còn lại', p:'Bi-a lành mạnh khi chỉ là một phần cuộc sống, đừng để nó nuốt hết mọi thứ. Giữ ngủ đủ, các mối quan hệ, công việc, sức khoẻ ổn định; đời sống vững thì mới chơi bền và chơi vui. Đánh bi thâu đêm, bỏ bê mọi thứ khác là con đường ngắn nhất tới kiệt sức.'},
      {h:'Cần cả kỷ luật lẫn niềm vui', p:'Kỷ luật đưa bạn qua những ngày không có hứng; niềm vui làm cả quãng đường đáng đi. Người đi đường dài cần cả hai: đủ kỷ luật để không bỏ khi chán, đủ niềm vui để không kiệt sức khi ép mình. Thiếu một trong hai thì sớm muộn cũng dừng lại. (Xem "Động lực và kỷ luật tập luyện".)'},
      {h:'Đã kiệt sức thì giảm tải, đừng bỏ hẳn', p:'Đừng ra quyết định lớn (“bỏ bi-a”) lúc đang kiệt sức, vì đó là cơn mệt đang nói, chưa chắc là ý bạn. Giảm cường độ, chơi nhẹ không mục tiêu, hoặc nghỉ hẳn một thời gian rồi để nỗi nhớ tự quay lại. Hứng thú gần như luôn trở lại khi bạn cho mình một khoảng nghỉ đủ dài.'},
    ]},
  {key:'psy_consistency', tag:'Tâm lý', title:'Độ ổn định (consistency): nâng sàn trước khi nâng đỉnh (bài dẫn nhập)',
    intro:'Ai chơi vài năm cũng từng có buổi đánh như lên đồng, rồi tuần sau không vào nổi bi dễ. Lúc đó bạn thấy như mình vừa mất trình, nhưng trình không bốc hơi trong bảy ngày. Thứ dao động là phong độ, và biên độ dao động ấy phân biệt người chơi hay với người chơi giỏi. Bốn bài của chủ đề này bàn về việc thu hẹp nó lại.',
    body:[
      {h:'Trình thật của bạn là mức đánh ở ngày tệ nhất', p:'Buổi đỉnh cao cho bạn biết bạn có thể đánh tới đâu, còn buổi tệ nhất cho biết bạn thường đánh tới đâu. Trong một giải kéo dài cả ngày, gần như chắc chắn bạn sẽ phải chơi vài trận ở gần mức sàn. Người vô địch là người có sàn cao nhất, đỉnh thì chưa chắc cao nhất.'},
      {h:'Đỉnh cao là cái bẫy dễ chịu', p:'Nhớ về buổi đánh hay nhất làm bạn tin mình đã ở mức đó, rồi buổi bình thường nào cũng thành thất vọng. Tệ hơn, bạn đi tìm lại cảm giác hôm đó, quên làm lại quy trình hôm đó. Đuổi theo cảm giác là cách chắc chắn để phong độ dao động mạnh hơn nữa.'},
      {h:'Sáu nguồn gây dao động', p:'(i) Kỹ thuật chưa cố định: cùng một cú mà mỗi lần một kiểu. (ii) Quy trình bị rút bớt lúc dễ hoặc lúc căng. (iii) Cảm xúc sau lỗi. (iv) Thể trạng: ngủ, ăn, mệt. (v) Môi trường: bàn lạ, nỉ nhanh chậm, ánh sáng. (vi) Nhịp bị đối thủ kéo. Năm trong sáu thứ đó bạn điều khiển được.'},
      {h:'Ổn định là kỹ năng, không phải tính cách', p:'Không ai sinh ra đã đánh đều. Độ ổn định được xây bằng ba thứ tập được: một quy trình vào cú giống hệt nhau ở mọi cú, một kỹ thuật đã được đo và chỉnh lại, và một kế hoạch cho ngày không có cảm giác. Cả ba đều không phụ thuộc tài năng. (Xem "Quy trình vào cú" và "Tự hiệu chỉnh".)'},
      {h:'Đo bằng khoảng cách, đừng đo bằng đỉnh', p:'Chỉ số đáng theo dõi là khoảng cách giữa buổi tốt nhất và buổi tệ nhất trong mười buổi gần đây, điểm cao nhất thì không nói lên mấy. Khoảng đó hẹp lại nghĩa là bạn đang lên trình thật, kể cả khi đỉnh không đổi.'},
      {h:'Ổn định trước, tốc độ tiến bộ sau', p:'Kỹ thuật mới chỉ ngấm khi nền cũ đã đều; học thêm chiêu trên một nền đang dao động chỉ làm dao động rộng thêm. Thứ tự đúng là làm cho cái đang có lặp lại được, rồi mới thêm cái mới. Người tập lâu mà không lên hay mắc kẹt đúng ở chỗ này.'},
      {h:'Chín bài còn lại của chủ đề', p:'Ba bài về hành vi tại bàn: Nâng sàn phong độ · Mọi cú như nhau · Ổn định của quyết định. Một bài về cách đo: Đo độ ổn định của chính mình. Hai bài về điều kiện bên ngoài: Đầu vào đều thì đầu ra mới đều · Bàn lạ, quán lạ. Ba bài về quãng dài: Ngưỡng đủ tốt · Chọn một thể loại mà chín · Trở lại sau kỳ nghỉ dài. Đọc theo thứ tự đó.'},
    ]},
  {key:'psy_floor', tag:'Tâm lý', title:'Nâng sàn phong độ: ngày không có cảm giác vẫn phải đánh được',
    intro:'Sẽ có những ngày tay không có, mắt không nét, bi dễ cũng trượt. Ngày đó không tránh được, nhưng mức bạn đánh được trong ngày đó thì nâng lên được. Bài này bàn về việc chuẩn bị sẵn một lối chơi dự phòng, để mỗi lần gặp ngày xấu khỏi loay hoay tự phá thêm.',
    body:[
      {h:'Đừng đi tìm lại cảm giác giữa trận', p:'Thấy tay không có, phản xạ tự nhiên là thử đủ thứ để lấy lại cảm giác: đổi cách cầm, đổi thế đứng, đổi lực, đánh mạnh lên cho bõ. Mỗi thay đổi lại thêm một biến số, và buổi đang dở thành buổi hỏng hẳn. Ngày xấu là ngày cần ít thay đổi nhất.'},
      {h:'Có sẵn một chế độ dự phòng', p:'Quyết từ trước, lúc đầu óc còn tỉnh táo, rằng ngày không có cảm giác sẽ chơi thế nào: lực nhỏ hơn một bậc, đường bi cái ngắn nhất có thể, bỏ hết cú biểu diễn, đánh thủ (safety) nhiều hơn, chọn cú chắc, bỏ cú đẹp. Có sẵn chế độ này thì bạn chuyển sang được trong hai phút, khỏi mất ba ván mới chịu chấp nhận.'},
      {h:'Quy trình là thứ cuối cùng được phép bỏ', p:'Đúng lúc mọi thứ trục trặc thì quy trình trước cú đánh (routine) lại là thứ bị rút bớt đầu tiên, trong khi đó là lúc nó cần nhất. Ngày xấu thì làm quy trình vào cú chậm hơn và đủ hơn ngày thường. Khi cảm giác đã đi mất, quy trình là thứ duy nhất còn giữ bạn lại.'},
      {h:'Hạ mục tiêu, đừng hạ nỗ lực', p:'Ngày đánh ở mức sàn thì đừng đòi chơi hay. Đổi mục tiêu sang thứ đo được và vẫn nắm được: không phạm lỗi, không biếu bàn, làm đủ quy trình ở mọi cú. Giữ nguyên 100% công lực cho từng cú, chỉ hạ tham vọng của từng quyết định. (Xem "Chơi 100% công lực".)'},
      {h:'Tách “hôm nay tay không có” khỏi “mình kém”', p:'Hai câu đó nghe giống nhau nhưng dẫn tới hai buổi hoàn toàn khác. Câu đầu nói về một trạng thái nhất thời, xử lý được bằng chế độ dự phòng. Câu sau là phán xét về con người bạn, và nó sẽ làm hỏng nốt phần còn lại của buổi. (Xem "Vượt qua thất bại và lì đòn".)'},
      {h:'Kiểm mấy thứ vật lý trước khi kết luận', p:'Trước khi tin là mình mất phong độ, kiểm nhanh: ngủ đủ không, ăn cách đây bao lâu, có đang thiếu nước không, đầu cơ có đủ lơ không, nỉ bàn hôm nay nhanh hay chậm hơn bàn quen. Rất nhiều ngày tưởng là xấu vì tâm lý thực ra là ngày thiếu ngủ hoặc gặp bàn lạ. (Xem "Chơi bi-a khi mệt" và "Nỉ, độ ẩm và tốc độ bàn: bàn hôm nay khác bàn hôm qua".)'},
      {h:'Ngày xấu là ngày rèn được nhiều nhất', p:'Đang có cảm giác thì ai cũng chơi tốt được. Kỹ năng thật được xây đúng vào những buổi phải xoay xở với cái mình đang có. Mỗi lần bạn giữ được một buổi xấu không tuột dốc, cái sàn của bạn nhích lên một chút.'},
      {h:'Ghi lại để nhận ra khuôn mẫu', p:'Sau buổi dở, ghi ba dòng vào Nhật ký: hôm nay hỏng ở đâu, thể trạng thế nào, đã chuyển sang chế độ dự phòng chưa. Sau vài tháng bạn sẽ thấy ngày xấu của mình có khuôn mẫu rất rõ, và phần lớn có nguyên nhân đoán trước được. (Xem "Thoát khỏi giai đoạn sa sút kéo dài".)'},
    ]},
  {key:'psy_sameness', tag:'Tâm lý', title:'Mọi cú như nhau: dao động lớn nhất đến từ việc đối xử với mỗi cú một kiểu',
    intro:'Xem lại video của chính mình, bạn sẽ thấy ba con người khác nhau: một người đánh cú dễ, một người đánh cú khó, một người đánh cú quyết định. Ba người đó có tốc độ khác nhau, số nhịp đưa cơ khác nhau, thời gian đứng khác nhau. Sự khác nhau đó gây dao động nhiều nhất, và cũng sửa được nhanh nhất.',
    body:[
      {h:'Cú dễ bị rút bớt quy trình', p:'Thấy bi nằm ngay miệng lỗ, bạn cúi xuống luôn, nhấp cơ hai nhịp rồi ra cơ. Phần lớn những cú trượt đáng tiếc nhất trong đời chơi của bất kỳ ai đều thuộc loại này. Cú đó chẳng khó gì; nó là cú duy nhất bạn không làm đúng trình tự.'},
      {h:'Cú quan trọng bị thêm những thứ lạ', p:'Ở cú quyết định thì ngược lại: đứng lâu hơn, ngắm kỹ hơn, nhấp cơ thêm mấy nhịp, siết tay chặt hơn một chút. Thứ nào cũng là thay đổi so với những cú đã tập hàng nghìn lần. Bạn đang đánh một cú chưa từng tập, đúng vào lúc quan trọng nhất. (Xem "Áp lực và khoảnh khắc căng".)'},
      {h:'Cú nào cũng một quy trình, không phân loại', p:'Nguyên tắc gốc: từ lúc chốt xong phương án tới lúc ra cơ, mọi cú phải giống hệt nhau, cùng số bước, cùng số nhịp nhấp cơ, cùng khoảng thời gian, cùng độ chặt tay. Nhìn từ bên ngoài, cú dễ nhất và cú ăn cả trận phải trông như nhau. Ổn định nghĩa là vậy. (Xem "Quy trình vào cú".)'},
      {h:'Tách phần nghĩ khỏi phần làm', p:'Mọi tính toán, từ chọn lỗ, chọn lực, chọn điểm chạm tới chọn vùng cho bi cái, làm xong khi còn đứng. Cúi xuống là chỉ còn thực hiện. Người dao động mạnh thường vẫn đang nghĩ lúc đã ở tư thế ra cơ, nên mỗi cú đầu óc lại ở một trạng thái khác. (Xem "Buông tay và tin cú đánh".)'},
      {h:'Số nhịp nhấp cơ là chỉ báo dễ đo nhất', p:'Chọn một con số cố định, thường là hai tới bốn nhịp, rồi giữ đúng con số đó ở mọi cú. Chỉ riêng việc này đã cho thấy ngay lúc nào bạn đang vội và lúc nào bạn đang do dự, vì đó là hai lúc con số tự đổi mà bạn không hay.'},
      {h:'Thấy có gì lệch thì đứng dậy', p:'Cúi xuống rồi mà thấy phân vân, thấy đường ngắm không khớp, hay thấy tay siết, thì đứng dậy làm lại từ đầu. Đánh tiếp một cú đã lệch trình tự là chấp nhận một kết quả ngẫu nhiên. Đứng dậy mất năm giây mà giữ được độ ổn định của cả buổi.'},
      {h:'Tự kiểm bằng video', p:'Mỗi buổi tập quay hai phút, chọn ra một cú dễ, một cú khó và một cú có áp lực rồi so ba đoạn. Chỗ khác nhau hiện ra rất rõ và thường làm bạn ngạc nhiên. Video trung thực hơn mọi cảm nhận, vì cảm nhận trong lúc đánh gần như luôn sai.'},
      {h:'Đều đặn nghe nhàm nhưng đó mới là đẳng cấp', p:'Người xem thích cú xoáy đẹp; bảng tỉ số thì thưởng cho người làm đúng một việc giống nhau hàng trăm lần. Chấp nhận rằng lối chơi ổn định trông tẻ nhạt là một bước trưởng thành, và lối chơi đó cũng làm đối thủ nản nhất. (Xem "Chơi 100% công lực".)'},
    ]},
  {key:'psy_varmeasure', tag:'Tâm lý', title:'Đo độ ổn định của chính mình',
    intro:'Cảm giác về phong độ nói dối rất nhiều: một cú trượt cuối buổi đủ làm bạn nhớ cả buổi là dở, còn một cú đẹp đủ làm bạn quên năm cú hỏng. Muốn thu hẹp dao động thì phải đo được nó. Ba con số dưới đây tự đo được, không cần thiết bị gì, và chúng nói thật.',
    body:[
      {h:'Vì sao trí nhớ không dùng được', p:'Bạn nhớ cú gây cảm xúc mạnh nhất, không nhớ cú điển hình nhất. Vì thế đánh giá phong độ bằng trí nhớ luôn lệch, và lệch theo hướng làm bạn sửa nhầm chỗ. Một cuốn sổ ghi chép bình thường vẫn chính xác hơn cảm nhận của một người chơi giỏi.'},
      {h:'Con số 1: tỉ lệ hỏng ở cú dễ', p:'Đếm riêng những cú mà bạn tin chắc phải vào. Con số này phản ánh độ ổn định nhạy nhất, vì cú khó hỏng thì có nhiều lý do, còn cú dễ hỏng gần như luôn do quy trình bị rút bớt. Mục tiêu là kéo con số này xuống, tỉ lệ vào cú khó thì để sau.'},
      {h:'Con số 2: biên độ giữa các buổi', p:'Chọn một bài tập cố định và chấm nó ở mọi buổi. Ghi lại điểm cao nhất và thấp nhất trong mười buổi gần nhất; khoảng cách giữa hai số đó là độ dao động của bạn. Khoảng này thu hẹp lại là bằng chứng lên trình rõ hơn cả điểm trung bình tăng.'},
      {h:'Con số 3: số lượt tự trả bàn', p:'Đếm số lần bạn mất lượt vì lỗi của chính mình, những lần đối thủ đánh hay thì không tính. Con số này gộp cả kỹ thuật lẫn quyết định, và liên quan thẳng tới việc giữ quyền chủ động. (Xem "Giữ quyền chủ động".)'},
      {h:'Đo bằng một bài cố định, đừng đổi bài mỗi buổi', p:'Đổi bài tập liên tục thì không so được buổi này với buổi kia, và bạn mất luôn khả năng biết mình có tiến bộ hay không. Giữ ít nhất một bài làm thước đo suốt nhiều tháng, các bài khác muốn đổi thì đổi. Dùng phần Rèn luyện của app để lưu điểm cho khỏi phụ thuộc trí nhớ.'},
      {h:'Nhìn đường trung bình, đừng nhìn từng điểm', p:'Một buổi tệ chưa nói lên gì; ba buổi tệ liên tiếp mới là tín hiệu. Xem xu hướng của điểm trung bình vài buổi gần nhau, đừng phản ứng với từng buổi lẻ; phản ứng quá nhanh với những dao động ngẫu nhiên là cách người ta tự tạo ra giai đoạn sa sút. (Xem "Chấp nhận may rủi và cú xui".)'},
      {h:'Chỉ ghi ba lỗi lặp, đừng ghi tất cả', p:'Sổ ghi mọi thứ thì chẳng ai đọc lại. Mỗi buổi chỉ ghi ba lỗi lặp lại nhiều nhất; sau bốn tuần nhìn lại, một hai lỗi sẽ nổi lên chiếm đa số. Đó là chỗ đáng tập, và cũng là chỗ mỗi giờ tập đem lại nhiều độ ổn định nhất.'},
      {h:'Đặt mục tiêu theo độ ổn định, đừng theo đỉnh', p:'Đừng đặt mục tiêu kiểu đánh được chuỗi bao nhiêu bi; đặt mục tiêu kiểu giữ điểm bài chuẩn không tụt dưới một mức nào đó trong mười buổi liên tiếp. Mục tiêu dạng này buộc bạn xây sàn, và cái sàn mới là thứ đi theo bạn vào giải. (Xem "Đặt mục tiêu đúng cách".)'},
    ]},
  {key:'psy_offtable', tag:'Tâm lý', title:'Đầu vào đều thì đầu ra mới đều: nhịp sinh hoạt ngoài bàn',
    intro:'Phần lớn những buổi tự nhiên đánh dở bắt đầu từ tối hôm trước, trước cả khi bạn tới quán bi-a. Bạn tập quy trình vào cú giỏi tới đâu thì cơ thể mang tới bàn vẫn là cơ thể của hai mươi tư giờ vừa rồi. Bài này bàn về việc giữ cho đầu vào ít dao động, để đầu ra khỏi dao động theo.',
    body:[
      {h:'Phong độ hôm nay phần lớn được quyết từ hôm qua', p:'Khả năng nhìn xa gần, độ vững của tay và khả năng giữ chú ý đều tụt rất nhanh khi thiếu ngủ, mà bạn không cảm nhận được mức tụt đó, chỉ thấy bi dễ tự nhiên trượt. Vì thế rất nhiều buổi bị đổ oan cho tâm lý trong khi nguyên nhân đã nằm sẵn từ đêm trước. (Xem "Cơ thể quyết định bao nhiêu phần trăm khả năng thật được dùng".)'},
      {h:'Ba thứ ảnh hưởng nhiều nhất', p:'Theo thứ tự ảnh hưởng: (i) tổng giờ ngủ và giờ đi ngủ, (ii) khoảng cách từ bữa ăn tới lúc vào bàn, (iii) lượng caffeine và lúc uống. Ba thứ này bạn quyết được hoàn toàn, và chúng giải thích phần lớn khoảng dao động giữa buổi tốt nhất với buổi tệ nhất. (Xem "Dinh dưỡng cho cơ thủ".)'},
      {h:'Mục tiêu là giữ cố định, chưa cần tối ưu', p:'Không cần tìm chế độ ăn ngủ hoàn hảo. Cần một chế độ lặp lại được: cùng khung giờ ngủ, cùng loại bữa ăn trước buổi chơi, cùng khoảng cách thời gian. Một chế độ bình thường nhưng lần nào cũng giống nhau cho phong độ đều hơn hẳn một chế độ tốt mà mỗi hôm một kiểu.'},
      {h:'Giờ chơi cố định đáng giá hơn số giờ chơi', p:'Cơ thể quen được nhịp: chơi đều vào một khung giờ thì tới khung đó bạn tỉnh táo hơn, tay ấm nhanh hơn, vào trạng thái nhanh hơn. Tuần này chơi lúc mười giờ sáng, tuần sau lúc mười một giờ đêm là tự biến mình thành hai người chơi khác nhau.'},
      {h:'Bia rượu tính vào buổi hôm sau', p:'Uống ít thôi cũng làm giấc ngủ nông đi và làm cơ thể mất nước, nên phần lớn tác động rơi vào buổi chơi ngày kế tiếp, buổi đang uống thì chưa thấy mấy. Người chơi hay ngạc nhiên vì hôm uống vẫn đánh được, rồi hôm sau tụt mà không hiểu vì sao.'},
      {h:'Nhật ký hai dòng là đủ để thấy khuôn mẫu', p:'Trước mỗi buổi ghi đúng hai thứ: đêm qua ngủ mấy tiếng, ăn cách đây bao lâu. Sau buổi, chấm phong độ từ một tới năm. Sau chừng hai mươi buổi, quan hệ giữa hai cột hiện ra rõ hơn mọi lời khuyên chung chung, vì đó là số liệu của riêng cơ thể bạn.'},
      {h:'Ngày lệch nhịp thì xác định trước, đừng để giữa chừng mới biết', p:'Biết mình chỉ ngủ năm tiếng thì chọn chế độ chơi ngay từ trước khi cầm cơ: hôm nay là buổi giữ sàn, lực nhỏ hơn một bậc, bỏ cú mạo hiểm. Vào bàn với kỳ vọng đúng thì buổi đó vẫn dùng được; vào bàn với kỳ vọng như ngày thường rồi mới vỡ mộng thì hỏng cả buổi. (Xem "Nâng sàn phong độ".)'},
      {h:'Ngoại lệ nên là kế hoạch, đừng để thành tai nạn', p:'Không ai giữ nhịp được trọn vẹn, và cũng không cần. Điều nên tránh là để ngày lệch nhịp rơi đúng vào trước giải hoặc trước buổi tập quan trọng. Chọn trước những ngày cho phép mình lệch nhịp, rồi giữ đúng nhịp ở những ngày còn lại.'},
      {h:'Đừng đổ hết cho sinh hoạt', p:'Chiều ngược lại cũng có bẫy: sau vài lần nhận ra thiếu ngủ làm mình đánh dở, người ta bắt đầu lấy nó giải thích cho mọi buổi kém, và thôi tìm nguyên nhân kỹ thuật. Sinh hoạt là điều kiện nền, chưa phải toàn bộ câu trả lời. (Xem "Đo độ ổn định của chính mình".)'},
    ]},
  {key:'psy_awaytable', tag:'Tâm lý', title:'Bàn lạ, quán lạ: giữ mức khi mọi thứ quanh bạn đổi',
    intro:'Rất nhiều người đánh hay ở quán quen rồi tới quán khác là thành người khác hẳn. Lúc đó bạn dễ nghĩ bàn này có vấn đề, hoặc tệ hơn, nghĩ mình chưa bao giờ giỏi thật. Cả hai kết luận đều sai; bài này nói về cách đi qua vài chục phút đầu ở nơi lạ mà không tự phá buổi chơi.',
    body:[
      {h:'Bàn quen che đi bao nhiêu thứ bạn đang bù trừ', p:'Chơi lâu ở một bàn thì bạn đã tự chỉnh cho đúng bàn đó mà không hay biết: lực quen, độ nảy băng quen, kích thước lỗ quen. Tới bàn khác, những chỗ đã chỉnh ấy thành sai số. Trình không đổi; chỉ có bảng chỉnh trong đầu là đang lệch.'},
      {h:'Tính trước vài chục phút học phí', p:'Ở bàn lạ, khoảng mười lăm tới ba mươi phút đầu gần như chắc chắn dưới mức thường ngày. Biết trước thì đó là chi phí đã dự trù; không biết trước thì nó thành bằng chứng cho câu “hôm nay mình hỏng rồi”, và chính câu đó phá buổi chơi.'},
      {h:'Đo bàn, đừng phán xét bàn', p:'Những câu như bàn này ăn gian, lỗ này chặt quá, băng này chết đẩy bạn vào thế đối đầu với một vật vô tri suốt cả buổi. Chuyển sang đo: bàn này nhanh hay chậm hơn bàn quen bao nhiêu, băng nảy hơn hay lì hơn. Đo xong là dùng được; phán xét xong thì vẫn không biết đánh thế nào. (Xem "Nỉ, độ ẩm và tốc độ bàn: bàn hôm nay khác bàn hôm qua".)'},
      {h:'Đổi lực và đổi phương án, tuyệt đối không đổi kỹ thuật', p:'Ở bàn lạ dễ nảy ý chỉnh lại cách cầm cơ hay cách ngắm. Sửa vậy là nhầm chỗ: cái đang lệch là thang lực và lựa chọn đường bi, động tác thì vẫn đúng. Giữ nguyên kỹ thuật là cách duy nhất giữ buổi đó khỏi tụt không phanh. (Xem "Ngưỡng ĐỦ TỐT".)'},
      {h:'Thu hẹp số kiểu cú trong nửa buổi đầu', p:'Ở nơi lạ, chọn đường bi cái ngắn nhất, ít băng nhất, ít xoáy nhất có thể. Càng nhiều băng và càng nhiều xoáy thì sai số của bảng chỉnh cũ càng bị nhân lên. Chơi tối giản một lúc, rồi mở dần khi đã nắm được bàn. (Xem "Điều bi tối giản".)'},
      {h:'Cái lạ thường không nằm ở bàn', p:'Ánh sáng đổ bóng khác, bàn cao thấp lệch vài phân, sàn trơn hơn, tiếng ồn khác, chỗ đứng chật hơn: mấy thứ này tác động lên tư thế và nhịp nhiều hơn cả mặt nỉ, nhưng ít ai để ý vì chúng không thuộc về bi-a. Nhận ra được chúng là đã đỡ được một nửa.'},
      {h:'Mang theo những thứ không đổi theo nơi chốn', p:'Quy trình vào cú, số nhịp nhấp cơ, nhịp thở, câu tự nhủ, cây cơ và cục lơ của mình: môi trường không chạm tới được những thứ này. Ở nơi càng lạ càng phải bám chặt vào chúng, vì chỉ chúng còn giữ nguyên. (Xem "Chuẩn bị tâm lý trước trận".)'},
      {h:'Đánh sân khách còn thêm chuyện bị nhìn', p:'Ở quán lạ, người quen của đối thủ ngồi quanh và bạn là người ngoài. Cảm giác bị soi làm bạn rút ngắn quy trình và đánh nhanh lên, đúng lúc đang cần chậm để đo bàn. Tách rõ hai việc: cái lạ của bàn và cái lạ của người xem, xử lý riêng từng cái. (Xem "Tập trung khi có người xem".)'},
      {h:'Cách chữa tận gốc là chủ động tập ở nhiều bàn', p:'Chỉ tập một bàn thì bạn chỉ xây được đỉnh cao trên đúng bàn đó. Mỗi tháng chơi vài buổi ở bàn khác, cỡ lỗ khác, nỉ khác, thì mức tụt sẽ nhỏ dần và thời gian làm quen ngắn lại. Tập ở nhiều bàn là một trong những cách rẻ nhất để nâng sàn phong độ.'},
    ]},
  {key:'psy_decconsist', tag:'Tâm lý', title:'Ổn định của quyết định: cùng thế bàn thì phải ra cùng cú',
    intro:'Nói tới phong độ đều, gần như ai cũng nghĩ tới tay: hôm nay vào bi, hôm qua thì không. Còn một loại dao động thứ hai âm thầm hơn và tốn hơn nhiều: cùng một thế bàn, hôm nay bạn chọn tấn công, hôm sau bạn chọn thủ, dù thế bàn chẳng khác gì.',
    body:[
      {h:'Hai loại dao động, hầu hết chỉ chữa một', p:'Dao động khi thực hiện là cùng một quyết định mà ra hai kết quả. Dao động khi quyết định là cùng một thế bàn mà ra hai lựa chọn. Người chơi dồn gần hết thời gian chữa loại đầu, trong khi loại sau thường thiệt hại lớn hơn vì nó làm hỏng cả ván, đâu chỉ một cú.'},
      {h:'Phép thử tự làm được', p:'Chụp lại năm thế bàn khó xử trong buổi chơi, đừng ghi mình đã chọn gì. Một tuần sau mở ra, quyết lại từng thế rồi so với lần trước. Số thế bạn chọn khác đi cho biết quyết định của bạn trôi tới mức nào, và con số đó thường làm người ta bất ngờ.'},
      {h:'Bốn thứ hay kéo quyết định trôi', p:'(i) Tâm trạng: đang phấn khích thì thấy cú nào cũng khả thi. (ii) Tỉ số: đang dẫn thì rụt lại, đang thua thì liều. (iii) Đối thủ: gặp người mạnh thì tự nâng mức mạo hiểm. (iv) Cú vừa xong: vừa trượt một cú thì cú sau chọn khác hẳn. Cả bốn thứ đó đều nằm ngoài mặt bàn.'},
      {h:'Quyết theo luật đặt trước, đừng theo cảm giác lúc đó', p:'Quyết định ổn định khi vài lựa chọn hay gặp đã được viết thành luật từ trước, chốt một lần lúc đầu óc còn nguội. Vào trận thì tra luật, khỏi cân nhắc lại từ đầu: vừa nhanh hơn, vừa không bị tỉ số và cảm xúc kéo đi. (Xem "Chơi theo xác suất".)'},
      {h:'Vài luật cá nhân đáng viết ra', p:'Ví dụ: bi cuối cùng chắn đường thì luôn thủ trước; cú cần ba băng để tới vị trí thì đổi phương án; tỉ lệ vào dưới một nửa mà trượt là mất bàn thì không đánh; còn hai bi mà bi cái nằm khó thì ưu tiên đưa bi cái về vùng an toàn. Luật của bạn phải rút ra từ nhật ký của chính bạn, đừng chép của người khác.'},
      {h:'Tách quyết định đúng khỏi kết quả tốt', p:'Một quyết định đúng vẫn có thể cho kết quả xấu, và ngược lại. Sửa luật vì một lần thất bại đơn lẻ là cách chắc chắn nhất để luật không bao giờ ổn định. Chỉ đánh giá luật qua nhiều lần áp dụng, đừng đánh giá qua lần gần nhất. (Xem "Chấp nhận may rủi và cú xui".)'},
      {h:'Đổi luật giữa trận là dấu hiệu đang bị kéo', p:'Khi thấy mình phá luật của chính mình, nguyên nhân gần như luôn là tỉ số hoặc đối thủ, hiếm khi là bàn. Ghi nhận đó là một tín hiệu tâm lý và giữ nguyên luật tới hết trận. Phá luật giữa trận cũng là một trong những cách mất quyền chủ động phổ biến nhất. (Xem "Giữ quyền chủ động".)'},
      {h:'Rà luật sau buổi, đừng rà giữa buổi', p:'Chỗ để sửa luật là sau khi cất cơ, khi đã có sổ và đã hết cảm xúc. Ghi lại những thế bàn mình phân vân, quyết lại lúc đầu đã nguội, rồi cập nhật luật cho lần sau. Giữa buổi thì chỉ làm theo luật.'},
      {h:'Quyết định ổn định thì kỹ thuật ổn định theo', p:'Khi phương án đã chốt nhanh và không lăn tăn, bạn cúi xuống với một cái đầu trống, đúng trạng thái mà quy trình vào cú cần. Người còn phân vân tới lúc đã ở tư thế ra cơ thì mỗi cú lại đánh với một trạng thái khác. Hai loại ổn định này nuôi nhau. (Xem "Mọi cú như nhau".)'},
    ]},
  {key:'psy_layoff', tag:'Tâm lý', title:'Trở lại sau kỳ nghỉ dài: lấy lại mức cũ mà không phá thêm',
    intro:'Nghỉ vài tuần vì bận, vì ốm, vì đi công tác rồi quay lại bàn, bạn gần như luôn thấy mình đã mất hết. Phần lớn cảm giác mất mát đó không có thật, nhưng cách người ta phản ứng với nó thì gây thiệt hại thật, và thường kéo dài lâu hơn cả kỳ nghỉ.',
    body:[
      {h:'Cái gì mất và cái gì còn', p:'Động tác đã tập kỹ nằm trong trí nhớ vận động, rất bền và không bốc hơi sau vài tuần. Thứ rơi trước là những phần cần chỉnh liên tục: thang lực, độ nhạy khi ngắm, khả năng đọc bàn nhanh, và sức bền khi cúi lâu. Tin tốt là cả bốn thứ đó lấy lại nhanh hơn nhiều so với học lại động tác.'},
      {h:'Sai lầm số một là đo trình ngay buổi đầu', p:'Buổi đầu quay lại mà đem ra chấm điểm hay đem đi đánh độ thì con số nhận được là của một cơ thể chưa chỉnh lại, chưa phải trình của bạn. Tệ hơn, con số đó lại được dùng làm bằng chứng để kết luận mình đã tụt, rồi sinh ra hàng loạt thay đổi không cần thiết.'},
      {h:'Ba buổi đầu để chỉnh lại, đừng coi là buổi thi', p:'Đặt trước mục tiêu cho ba buổi đó: lấy lại thang lực, lấy lại cảm giác đường ngắm, làm quen lại với việc cúi lâu. Không chấm điểm, không so với mức cũ, không mời kèo. Ba buổi này quyết định phần lớn việc bạn mất hai tuần hay hai tháng để về mức cũ.'},
      {h:'Lấy lại theo đúng thứ tự', p:'Tư thế và đường thẳng của cơ thể trước, rồi tới lực, rồi tới ngắm, cuối cùng mới tới chạy hình cả ván. Nhảy thẳng vào đánh ván đầy đủ ngay buổi đầu thì mọi lỗi chồng lên nhau và bạn không biết cái nào đang hỏng. (Xem "Tự hiệu chỉnh".)'},
      {h:'Đừng lấy kỳ nghỉ làm dịp đổi kỹ thuật', p:'Ý nghĩ “dù sao cũng đang mất cảm giác, nhân tiện sửa luôn cách cầm cơ” nghe rất hợp lý, mà gần như luôn dẫn tới một giai đoạn sa sút dài. Bạn đang cộng thêm một biến số mới đúng lúc chưa chỉnh xong các biến cũ. Về đúng mức cũ trước, muốn đổi thì đổi sau đó. (Xem "Ngưỡng ĐỦ TỐT".)'},
      {h:'Nghỉ ngắn đôi khi có lợi', p:'Nghỉ vài ngày tới một tuần thường làm mất một số thói quen xấu mới nhiễm và giảm mệt mỏi dồn lại, nên nhiều người quay lại thấy nhẹ tay hơn. Đừng mặc định quãng nghỉ nào cũng là thiệt hại, nhất là khi bạn vừa qua một giai đoạn chơi dày.'},
      {h:'Biết trước sẽ nghỉ thì có việc để làm', p:'Không có bàn vẫn giữ được phần lớn nền tảng: diễn tập trong đầu, tập cú vung trước gương hoặc trên chai nước, giữ vai và cơ lõi (core) khoẻ, đọc lại sổ lỗi lặp. Vài phút mỗi ngày làm quãng chỉnh lại khi quay về ngắn đi rõ rệt. (Xem "Hình dung và diễn tập trong đầu".)'},
      {h:'Đo lại bằng đúng bài chuẩn cũ', p:'Sau ba buổi chỉnh lại, chạy lại đúng bài tập bạn vẫn dùng làm thước đo, cùng luật chấm cũ. Chỉ có cách này trả lời được câu mình có thật sự tụt không; cảm giác sau kỳ nghỉ thì luôn bi quan hơn thực tế. (Xem "Đo độ ổn định của chính mình".)'},
      {h:'Đừng ép bù giờ', p:'Chơi liền năm tiếng trong buổi quay lại là cách nhanh nhất để đau vai, đau lưng và nhiễm thói xấu do mỏi. Cơ thể chưa quen lại với việc cúi bàn. Tăng dần thời lượng qua vài buổi thì tổng thời gian về mức cũ lại ngắn hơn.'},
    ]},
  {key:'psy_tinker', tag:'Tâm lý', title:'Ngưỡng đủ tốt: thôi chỉnh kỹ thuật liên tục',
    intro:'Có kiểu người chơi tập rất chăm, đọc rất nhiều, xem rất kỹ, mà không tiến bộ suốt nhiều năm. Họ chẳng lười; chỉ là tháng nào họ cũng đang chơi bằng một kỹ thuật hơi khác. Bài này bàn về cái ngưỡng mà tới đó bạn phải ngừng sửa và bắt đầu tích luỹ số lần lặp.',
    body:[
      {h:'Chỉnh liên tục thì không bao giờ có nền', p:'Một động tác chỉ thành phản xạ sau rất nhiều lần lặp giống nhau. Cứ vài tuần lại đổi một chi tiết thì số lần lặp ấy về không, và bạn mãi ở giai đoạn phải nghĩ trong lúc đánh. Đó là lý do phổ biến nhất khiến người tập nhiều mà phong độ vẫn dao động rộng.'},
      {h:'Vì sao chỉnh lại dễ nghiện', p:'Thay đổi nào cũng làm bạn chú ý hơn vào động tác, và riêng sự chú ý đó đã cải thiện kết quả trong một hai buổi. Bạn tưởng thay đổi có tác dụng, trong khi thứ có tác dụng chỉ là sự tập trung. Vài buổi sau hiệu ứng tan, bạn kết luận thay đổi này chưa đủ, rồi đi tìm thay đổi tiếp theo.'},
      {h:'Phân biệt chỉnh lại với đại tu', p:'Chỉnh lại là đo lại một sai số đã biết rồi bù trừ, ví dụ đo lại độ lệch của cây cơ. Đại tu là thay một thành phần của động tác, ví dụ đổi cách cầm cơ hay đổi hệ ngắm. Việc đầu nên làm định kỳ; việc sau chỉ nên làm vài lần trong cả đời chơi. Trộn lẫn hai việc này là gốc của phần lớn rắc rối. (Xem "Tự hiệu chỉnh".)'},
      {h:'Đặt ngưỡng đủ tốt bằng con số', p:'Ngưỡng phải là một con số, đừng để là một cảm giác: cú vung thẳng đủ để bắn bi qua chai với một tỉ lệ nào đó, thang lực sai không quá một bậc, tỉ lệ hỏng ở cú dễ dưới một mức. Chạm ngưỡng thì khoá kỹ thuật lại, dồn hết thời gian sang chạy hình, chiến thuật và số lần lặp.'},
      {h:'Mỗi lần chỉ đổi một thứ, kèm một thời hạn', p:'Đã quyết đổi thật thì chỉ đổi đúng một thứ, và định trước thời hạn thử, thường là bốn tới sáu tuần, cùng phép đo dùng để phán quyết. Hết hạn thì hoặc giữ hẳn hoặc bỏ hẳn. Không có thời hạn thì thay đổi nào cũng lửng lơ mãi.'},
      {h:'Cấm đổi kỹ thuật trong giai đoạn có giải', p:'Kỹ thuật mới luôn có một quãng tệ đi trước khi tốt lên, vì cái cũ đã bị phá mà cái mới chưa thành phản xạ. Để quãng đó rơi vào trước giải là tự chọn thi đấu ở mức sàn thấp nhất của mình. Chọn mùa vắng giải để đổi, và nói rõ với bản thân là mấy tuần đó không dùng để đánh giá trình.'},
      {h:'Đổi khi có bằng chứng, đừng đổi theo cảm hứng', p:'Điều kiện tối thiểu để cân nhắc một thay đổi là một phép đo lặp lại nhiều buổi chỉ ra đúng một lỗi cụ thể. Xem một video hay, nghe một lời khuyên bên bàn, hoặc vừa có một buổi tệ đều chưa phải bằng chứng; đó chỉ là cơn ngứa tay. (Xem "Đo độ ổn định của chính mình".)'},
      {h:'Lời khuyên bên bàn gây dao động nhiều hơn bạn nghĩ', p:'Người đứng xem mỗi lần lại chỉ ra một thứ khác, và lời nào nghe cũng có lý. Nghe thì cứ nghe, nhưng ghi vào sổ để xem xét sau buổi, đừng áp dụng ngay giữa trận. Thay đổi kỹ thuật giữa một buổi chơi hầu như luôn làm buổi đó tệ hơn.'},
      {h:'Chiều ngược lại cũng có giá', p:'Giữ mãi một lỗi kỹ thuật có thật vì sợ đổi cũng là một kiểu mắc kẹt, và cái trần do nó tạo ra sẽ lộ ra sau vài năm. Ngưỡng đủ tốt là quy tắc về tần suất, chẳng cấm sửa vĩnh viễn: sửa ít lần, mỗi lần đủ sâu, có đo và có thời hạn.'},
    ]},
  {key:'psy_onegame', tag:'Tâm lý', title:'Chọn một thể loại mà chín: nhảy qua lại là nguồn dao động hay bị xem nhẹ',
    intro:'Hôm nay bi lỗ, mai ba băng, cuối tuần lại bàn lỗ to ở quán khác vì bạn bè rủ. Thể loại nào nghe cũng vẫn là bi-a, nhưng mỗi loại dạy tay những phản xạ khác nhau, và người nhảy qua lại liên tục thường thấy phong độ dao động rộng mà không tìm ra nguyên nhân trên bàn.',
    body:[
      {h:'Mỗi thể loại xây một bộ phản xạ riêng', p:'Thang lực, mức xoáy quen dùng, khoảng cách điều bi hay gặp, mức chấp nhận rủi ro: cơ thể học từng thứ theo thể loại bạn chơi nhiều nhất. Chuyển thể loại là đổi gần hết các thông số đó cùng lúc, trong khi động tác vẫn giữ nguyên.'},
      {h:'Chỗ xung khắc rõ nhất là lực', p:'Cùng một cảm giác tay mà quãng đường bi cái rất khác nhau giữa bàn lỗ và bàn không lỗ, giữa bi lớn và bi nhỏ, giữa nỉ nhanh và nỉ chậm. Thang lực tốn nhiều buổi nhất để dựng và cũng hỏng nhanh nhất khi bạn đổi qua lại. (Xem "Cảm giác lực và kiểm soát tốc độ".)'},
      {h:'Cỡ lỗ và cỡ bi đổi cả chuẩn ngắm', p:'Lỗ rộng bỏ qua cho sai số ngắm, lỗ chặt thì không. Chơi nhiều ở bàn dễ rồi ra bàn chặt, bạn mang theo một chuẩn chính xác đã bị nới lỏng mà không hay. Chiều ngược lại thì an toàn hơn, nên buộc phải chia thời gian thì để bàn chặt làm bàn chính.'},
      {h:'Kết cục là cả hai bộ đều dở dang', p:'Chia đều thời gian cho hai thể loại thường không cho bạn hai nửa trình độ; bạn nhận về hai bộ phản xạ đều chưa thành tự động. Đúng lúc căng thẳng, cơ thể lấy ra bộ nào là chuyện may rủi, và đó đúng là hình ảnh của người có phong độ thất thường.'},
      {h:'Chọn một thể loại chính và nói rõ vai trò của các loại khác', p:'Không cần từ bỏ gì, chỉ cần nói rõ: loại này tôi tập để lên trình, những loại kia là chơi vui. Điều quyết định là bạn đo tiến bộ và đặt mục tiêu trên loại nào, tỉ lệ thời gian thì không quan trọng bằng. Đo trên nhiều loại cùng lúc thì không loại nào cho tín hiệu rõ. (Xem "Đặt mục tiêu đúng cách".)'},
      {h:'Buộc phải chơi nhiều loại thì chia theo từng đợt', p:'Gom thành từng đợt vài tuần cho mỗi loại, đừng xen kẽ từng buổi. Trong một đợt, cơ thể còn kịp ổn định thang lực; xen kẽ liên tục thì buổi nào nó cũng phải chỉnh lại từ đầu. Đầu mỗi đợt, dành nguyên một buổi chỉ để đo lại lực. (Xem "Bàn lạ, quán lạ".)'},
      {h:'Đổi bàn hay đổi cỡ bi cũng là đổi thể loại ở mức nhỏ', p:'Nhiều người tưởng mình chung thuỷ với một thể loại mà vẫn dao động, vì tuần này chơi bàn cỡ này, tuần sau cỡ khác, bi cũ bi mới lẫn lộn. Với cơ thể, đó cũng là những thay đổi lớn phải chỉnh lại. Giữ ổn định điều kiện chơi là một phần của việc giữ ổn định phong độ.'},
      {h:'Dấu hiệu bạn đang bị chia', p:'Lực hay quá tay hoặc non ở vài buổi đầu sau mỗi lần đổi loại; điểm bài chuẩn nhảy mạnh không lý do; vừa quen tay thì lại phải làm quen lại. Ba dấu hiệu này chỉ thẳng vào lịch chơi của bạn, kỹ thuật thì chưa chắc có lỗi.'},
      {h:'Khi nào chuyển thể loại chính là hợp lý', p:'Chuyển hẳn vì thấy hợp hơn, vì giải đấu quanh mình chơi loại đó, hoặc vì hết hứng với loại cũ đều là lý do chính đáng. Điều cần tránh là chuyển đi chuyển lại. Chuyển thì chuyển dứt khoát, và chấp nhận vài tuần đầu là quãng chỉnh lại, đừng dùng nó để chấm điểm.'},
    ]},
  {key:'psy_pro_filler', tag:'Cơ thủ', title:'Filler: tự tin dựng có chủ đích, hồ sơ từ 19 video phỏng vấn',
    intro:'Rút từ phụ đề 19 video phỏng vấn Joshua Filler (2019-2026, tổng 442.000 ký tự). Filler không thuộc mẫu cơ thủ bình thản: anh lo lắng cao độ, nhưng đã tìm được cách biến chính sự lo lắng đó thành độ tập trung. Niềm tin vào bản thân của anh cũng được dựng có chủ đích, như một công cụ nghề nghiệp.',
    body:[
      {h:'Hai tầng tự tin song song', p:'"Trong đầu tôi, tôi biết mình là tay cơ giỏi nhất. Tôi nghĩ vậy vì nếu không thì chẳng có tự tin nào cả", nhưng ngay câu sau anh hạ giọng: mọi đối thủ hàng đầu đều có thể thắng anh, mỗi trận chỉ là 50/50. Tầng nói ra ngoài để nuôi trạng thái thi đấu, tầng đánh giá riêng để giữ tỉnh táo. Người ngoài chỉ nghe tầng thứ nhất rồi gọi đó là kiêu ngạo.'},
      {h:'Hồi hộp đo được bằng giấc ngủ', p:'Trước chung kết European Open 2025 (thắng 13-1), anh không ngủ được một giờ trong hai ngày cuối vì hồi hộp. Trước UK Open 2026 (cũng vô địch), anh chỉ ngủ 2-3 tiếng hai đêm liền. Hai chức vô địch lớn nhất 18 tháng gần đây đều đến sau những đêm gần trắng. Cơn run vẫn còn; anh bù lại bằng độ tập trung cao hơn để không hỏng những cú dễ.'},
      {h:'Làm trống đầu khi vào cơ', p:'"Ngay khi vào trận, đầu óc phải im lặng tuyệt đối. Hễ nghĩ tới điều gì sai, nó sẽ xảy ra sai. Nghĩ mình sắp trượt, đoán xem, sẽ trượt thật." Kỷ luật ý nghĩ này đi kèm với tốc độ ra quyết định rất nhanh, nên trận dài chạm 30 (race to 30) không làm anh tốn nhiều sức, vì anh không phải nghĩ nhiều.'},
      {h:'Phân loại lỗi rồi tập đúng chỗ hỏng, xoá sạch trận thua', p:'Sau mỗi trận thua, anh xem lại lỗi thuộc nhóm nào (cú phá, cú trượt hay pha đánh thủ) rồi luyện đúng chỗ đó. Cảm xúc thì anh xoá ngay: sau khi thua sốc Raymond Lenarz ở Derby City 2024 rồi vẫn vô địch nội dung đó, anh mô tả "cứ như tôi chưa từng thua trận nào. Tôi xoá sạch chuyện vừa xảy ra rồi đi tiếp." Việc phân tích lỗi chỉ bắt đầu khi cảm xúc đã được dọn sạch.'},
      {h:'Đám đông thù địch tiếp thêm sức, nhưng có ngưỡng', p:'"Tôi thích đánh trước khán giả chống mình. Khi họ hò hét ngay lúc bạn bước vào sân mà bạn vẫn làm được, cảm giác như không gì giết nổi mình." Vì vậy anh chọn Mỹ làm nơi thi đấu ưa thích. Ngưỡng chịu đựng vẫn có: khán giả cổ vũ đối thủ thì anh không để bụng, nhưng hò hét đúng lúc anh đang cúi xuống vào cơ thì anh thấy bị thiếu tôn trọng.'},
      {h:'Nguồn gốc khả năng chịu áp lực: tập bằng tiền túi lúc thiếu niên', p:'"Năm 15 tuổi, tôi cầm 50 đô cuối cùng trong túi và nói muốn chơi ăn 50 đô đó, hồi hộp y như đánh giải thật. Điều đó giúp tôi xử lý áp lực rất nhiều." Anh nói rõ đây không phải lời khuyên cho người trẻ. Anh cũng luôn chọn đối thủ mạnh hơn mình, không đi ăn tiền người yếu.'},
      {h:'Hai con người: trên bàn và ngoài đời', p:'"Tôi khá nhút nhát trong mọi chuyện. Ở bàn có thể trông khác, nhưng ngoài đời tôi khá rụt rè. Khi ở với người lạ tôi rất ít nói, rồi họ nghĩ tôi kiêu. Thật ra không phải, tôi không muốn nói chuyện thôi." Anh chưa từng cố tiết chế cách ăn mừng ồn ào của mình, gọi đó là "van xả áp lực" theo đúng bản năng.'},
      {h:'Ý nghĩ "mình thua rồi" vẫn tới, và nhịp chơi gỡ được nó', p:'Ở trận tranh vé vào vòng 16 Florida Open 2026, Filler bị Sanjin Pehlivanovic dẫn 4-2 rồi lật ngược. Anh nói sau trận: "Gặp Sanjin, tôi bị dẫn 4-2 và có một lúc tôi đã nghĩ mình xong rồi, nhưng rồi tôi tìm lại được nhịp của mình, và từ đó tôi chơi gần như hoàn hảo, không trượt mấy, và tận dụng được các cơ hội để thắng." Câu này đính chính hình ảnh "đầu óc im lặng tuyệt đối" mà chính anh mô tả trước đó: ý nghĩ tiêu cực vẫn tới, kể cả với người đang giữ phong độ cao nhất, nó chỉ không được phép ở lại. Anh thoát ra bằng cách tìm lại nhịp chơi, tức là đi qua hành động; anh không dùng ý chí để đè ý nghĩ xuống.'},
      {h:'Mục tiêu chuyển sang danh hiệu, kèm một cái đồng hồ tự đặt', p:'Trước tứ kết US Open 2026 (28/08/2026), Filler nói về mục tiêu khác hẳn năm 2024, khi anh từ chối đặt mục tiêu theo danh hiệu, chỉ đặt theo trạng thái: "Thắng danh hiệu này lần thứ hai sẽ rất đặc biệt. Nhìn những người như Shane và Earl thắng nó năm lần, mình cũng muốn làm được như vậy. Đã bảy năm kể từ lần cuối tôi vô địch, nên có cảm giác là đến lúc phải thắng lại rồi." Về áp lực vòng loại trực tiếp, anh nói gọn: "Bắt đầu đánh loại trực tiếp là phải giữ tập trung, vì một sai lầm là bị đuổi về nhà." Hai ngày sau, đang dẫn Francisco Sánchez Ruiz 9-7, một cú phá trắng mở đường cho đối thủ gỡ liền hai ván cuối và loại anh, đúng lúc anh vừa tự đặt lên vai mình cái đồng hồ bảy năm.'},
    ]},
  {key:'psy_pro_gorst', tag:'Cơ thủ', title:'Gorst: quy trình bịt nỗi sợ trượt, hồ sơ từ 22 video phỏng vấn',
    intro:'Rút từ phụ đề 22 video phỏng vấn Fedor Gorst (2021-2026, tổng 959.000 ký tự). Gorst thi đấu bằng quy trình: nhịp thở, cách dừng ở cuối cú lùi cơ, thực đơn, giờ ngủ đều được dựng lên để đè xuống một thứ anh gọi thẳng là nỗi sợ trượt bi.',
    body:[
      {h:'Con quỷ trong đầu, gọi thẳng tên', p:'"Con quỷ lớn nhất trong đầu tôi là sợ trượt bi. Khi đã cúi xuống, có lúc não bảo: mày sắp trượt đấy, mày đang làm gì vậy." Anh chống lại bằng cách nói đè lên một mệnh lệnh khẳng định: "Tôi phải giữ tích cực. Không, tôi sẽ ăn bi này. Tôi đang ăn bi này."'},
      {h:'Hai lần vấp có tên trận, có tỉ số', p:'Tứ kết European Open 2023 gặp Filler, dẫn 9-8 trong trận chạm 10 (race to 10): "Tôi trượt bi 9 chỉ vì tôi đã biết trước mình sắp trượt." Vòng 16 giải vô địch thế giới tại Saudi Arabia, dẫn 10-3: anh biết mình đang sai thế nhưng không dám đứng dậy làm lại vì đồng hồ 30 giây đang chạy, nên mất niềm tin vào cú đánh mà vẫn phải đánh.'},
      {h:'Chuỗi bốn bước trước khi cúi xuống', p:'Hình dung xong toàn bộ đường bi trước khi vào tư thế; thở 4 nhịp hít vào, giữ 4-5 nhịp, thở ra 7-8 nhịp; luôn có một nhịp dừng ở cuối cú lùi cơ cuối cùng; và một quy tắc nhìn tuỳ khoảng cách (nhìn bi cái ở cự ly gần, bi mục tiêu ở cự ly xa). Cả chuỗi phục vụ một việc: đã vào tư thế đánh thì không còn quyết định nào phải ra, nên khoảnh khắc con quỷ hay lên tiếng bị bịt lại.'},
      {h:'Nền tảng nhàm chán, đổi lấy năng lượng cuối giải', p:'Sau khi thua cả hai chung kết lớn nhất 2025 vì "thiếu năng lượng", anh siết lại: ăn đúng thực đơn, ngủ và dậy cùng giờ, tập gym lặp lại đúng bài, "toàn những thứ nghe rất nhàm nhưng buộc phải làm". Tập tạ bị giới hạn vì sợ mất cảm giác tay khi phải cầm cơ tuần sau.'},
      {h:'Thua thì giận, rút vào một mình, rồi mới mổ xẻ', p:'"Tôi ghét thua. Mỗi lần thua đừng ai lại gần, tôi muốn ở một mình. Tôi giận. Nhưng mỗi lần thua tôi lại thấy mình mạnh lên." Nhiều đối thủ xoá sạch trận thua; Gorst để cơn giận chạy hết rồi mới phân tích, chịu chu kỳ hồi phục dài hơn để đổi lấy động lực dài hạn.'},
      {h:'Động cơ gốc là tiền, nói thẳng', p:'"Động lực của tôi xưa nay thật ra là tiền. Tôi lớn lên trong một gia đình không mấy khá giả và động lực lớn nhất của tôi là chuyện tài chính." Động cơ đó cạn dần khi anh đã có đủ, dẫn tới một quãng hụt động lực mà anh thừa nhận công khai sau khi gom gần hết danh hiệu lớn: "khi đã đạt được giấc mơ rồi thì rất khó để tiếp tục đẩy bản thân."'},
      {h:'Nguồn gốc khả năng chịu áp lực, và một sự cẩn trọng đáng ghi', p:'Cha mất khi anh 13 tuổi, buộc anh thành trụ cột và bắt đầu đánh tiền ở quán bi-a Moskva. Anh từ chối biến bi kịch đó thành lời giải thích duy nhất cho sự lì đòn của mình, và bác luôn cách hiểu phổ biến rằng đánh tiền là trường rèn bản lĩnh: "bản lĩnh tinh thần là thứ phải làm việc với chuyên gia tâm lý và phân tích từng trận thua, không phải chuyện cá cược."'},
      {h:'Kinh nghiệm sân khấu lớn, theo Gorst, chỉ mua được bằng những trận thua', p:'US Open 2026, một cơ thủ nghiệp dư bốc trúng Gorst ngay vòng đầu trên bàn truyền hình rồi xin phỏng vấn anh sau trận (30/08/2026). Gorst không đưa mẹo nào: "Có những cách để chuẩn bị, nhưng đây là trải nghiệm mà người ta không có dịp trải qua, bởi đơn giản là các anh cần phải thua những trận như thế." Anh bác cả cách tập giả lập áp lực: "Kể cả khi anh ở một mình, bật điện thoại quay lại, mở tiếng khán giả lúc đang đánh, nó vẫn không giống hệt được, vì còn có sức nặng của giải đấu đặt trên bàn và có tất cả mọi người đang nhìn." Chính anh cũng thừa nhận hồi hộp ở trận đầu giải, và nỗi hồi hộp ấy bóp hẹp tầm nhìn chọn cú đánh: "tôi chỉ chăm chăm ăn cho được bi này hơn mọi thứ khác, đáng lẽ tôi phải nghĩ tới chuyện nhảy qua bi trước."'},
      {h:'Thắng khi đang ốm: hạ áp bằng cách hạ luôn kỳ vọng', p:'Cùng giải, Gorst thắng Van Boening 10-7 dù đang ốm. Trước trận anh nói: "Tôi thật ra đã nói là nếu tôi thua thì tôi sẽ cổ vũ cho Shane lấy chức vô địch thứ sáu", một cách tự hạ cược để bớt sức nặng. Thắng xong anh đổi giọng ngay: "Tôi đang đói lại muốn đi tới cùng lần nữa." Lời anh ở giải này mâu thuẫn với chính lời anh nói với Al Arabiya English năm 2025 về việc có tập giả lập áp lực. Hai lời cùng một người, khác thời điểm, nên không gộp được thành một quy tắc cố định.'},
    ]},
  {key:'psy_pro_fillervsgorst', tag:'Cơ thủ', title:'Filler vs Gorst: hai lối tâm lý đối lập cho cùng một bài toán',
    intro:'Cùng thế hệ, cùng chia nhau gần hết danh hiệu lớn của làng 9 bi thế giới, nhưng Filler và Gorst giải bài toán tâm lý đỉnh cao bằng hai hệ thống gần như đối xứng. Từng nét so sánh dưới đây rút từ hồ sơ phỏng vấn riêng của mỗi người ("Filler: tự tin dựng có chủ đích" và "Gorst: quy trình bịt nỗi sợ trượt").',
    body:[
      {h:'Chống nghĩ bậy: im lặng, so với nói đè lên', p:'Cả hai độc lập nêu cùng một quy luật: nghĩ mình sắp trượt thì sẽ trượt thật. Filler chữa bằng cách làm trống đầu hoàn toàn. Gorst chữa bằng cách tự ra lệnh khẳng định trong đầu.'},
      {h:'Xử lý thua: xoá sạch, so với mổ xẻ', p:'Filler xoá cảm xúc trước rồi mới phân tích nguội, nên một trận thua ít kéo sang trận sau. Gorst để cơn giận chạy hết, rút vào một mình rồi mới mổ xẻ; chu kỳ hồi phục dài hơn, đổi lại động lực giữ được lâu hơn.'},
      {h:'Đám đông thù địch: tiếp sức, so với thứ phải chịu', p:'Filler thích đám đông chống mình, gọi đó là cảm giác tuyệt nhất và chọn Mỹ làm sân nhà tinh thần. Gorst thẳng thắn nhận không thể đánh nổi trong không khí Mosconi Cup. Khán giả anh chuộng là khán giả biết lúc nào nên vỗ tay và không đứng về phe nào.'},
      {h:'Động cơ gốc: ghét thua là điểm chung, tiền và tình yêu môn chơi là điểm riêng', p:'Filler nói "không phải vì tiền, tôi chơi vì yêu bi-a"; động cơ thật là ghét thua và không chịu được cảnh thấy mặt người khác trên cúp. Gorst nói thẳng động lực xưa nay là tiền, vì lớn lên trong gia đình khó khăn, và động cơ đó cạn dần khi anh đã có đủ, đẩy anh vào một quãng hụt động lực phải tự thừa nhận công khai.'},
      {h:'Tự tin: tuyên bố ra ngoài, so với né tuyên bố', p:'Filler dựng tự tin có chủ đích và nói to ra, dù bên dưới vẫn giữ một tầng đánh giá tỉnh táo. Gorst né mọi câu hỏi kiểu "giỏi nhất thế giới", chỉ đáp "có thể tôi đã là rồi, ai biết được". Thứ anh nói ra ngoài là nỗi sợ trượt và các sai lầm cụ thể của chính mình.'},
      {h:'Điểm chung: ghét thua, tin vào cùng một quy luật', p:'Cả hai đều nói nguyên văn "tôi ghét thua", đều gọi Mosconi Cup là giải áp lực cao nhất trong nghề, và đều phân tích lại từng trận thua sau khi cảm xúc lắng. Hai người chỉ khác thứ tự và thời điểm làm việc đó.'},
      {h:'Rút ra cho người tập', p:'Giữa "làm trống đầu" và "nói đè lên", giữa "xoá sạch" và "mổ xẻ ngay", không có lối nào đúng duy nhất. Cả hai lối đều đưa chủ nhân của nó lên đỉnh thế giới. Việc cần làm là nhận ra mình hợp lối nào hơn rồi xây quy trình nhất quán quanh đúng lối đó, đừng trộn cả hai một cách tuỳ hứng theo tâm trạng từng ngày.'},
    ]},
  {key:'psy_pro_kopinyi', tag:'Cơ thủ', title:'Ko Pin-Yi: triết lý tạm dừng và phép thay chữ trong đầu, hồ sơ từ 8 bài phỏng vấn',
    intro:'Rút từ 8 bài phỏng vấn và bài đặc tả công khai về Ko Pin-Yi (柯秉逸, Đài Loan, hạng 3 thế giới FargoRate, vô địch thế giới 9 bi và 10 bi cùng năm 2015), trải từ 02/2016 tới 01/2026, phần lớn là báo chí tiếng Trung Đài Loan vì anh hiếm khi trả lời phỏng vấn dài bằng tiếng Anh. Filler dựng tự tin bằng tuyên bố, Gorst dựng bằng quy trình chống run, còn Ko dựng bằng việc chủ động làm chậm lại.',
    body:[
      {h:'Xin tạm dừng là một nước đi', p:'Bán kết World Pool Masters 2023 là lần thứ 6 anh dự giải, và 5 lần trước anh đều dừng ở đúng vòng này. Đang bị dẫn, anh xin tạm dừng (timeout), hít một hơi sâu rồi tự nhủ: "Đừng nghĩ \'không được thua\' nữa, phải tập trung vào đúng viên bi trước mặt." Anh gỡ lên thắng 11-9 rồi vô địch. Nguyên tắc anh nêu ngắn gọn: "Càng căng thì càng dễ hỏng." Vì vậy anh dùng lần tạm dừng vừa để cắt đà đối thủ, vừa để giành lại nhịp cho mình.'},
      {h:'Đừng đè lên ý nghĩ xấu, hãy thay chữ trong đầu', p:'Trong các cơ thủ đỉnh cao, Ko mô tả tự thoại rõ nhất: "Nếu cứ liên tục tự nhủ \'đừng hỏng\', \'đừng run\', thì trong đầu sẽ cứ hiện lên đúng mấy chữ tiêu cực đó, \'hỏng\', \'run\'." Anh xử lý bằng cách dọn trống đầu rồi nạp vào những chữ ngắn chỉ việc phải làm: "tập trung", "vào lỗ". Anh tự đánh giá: "Thứ năng lượng theo hướng dương ấy, tôi thấy rất có tác dụng." Filler chọn làm trống đầu, Gorst chọn ra lệnh đè lên; Ko làm cả hai bước theo thứ tự.'},
      {h:'Ranh giới: được tính trước nước xấu của bàn, không được tính trước cái hỏng của mình', p:'Cùng lúc cấm mình nghĩ tiêu cực, anh lại bắt mình nghĩ trước tình huống tệ: "Nhất định phải nghĩ trước hai tới ba nước… thậm chí tôi còn phải hình dung trước cả khả năng xấu nhất." Ý anh là nếu viên bi này đã hết hy vọng thì phải tính sẵn cách đẩy cho đối thủ một quả khó nuốt. Phán xét về bản thân thì bị cấm; phương án cho thế bi thì bắt buộc. Điểm đáng học nhất ở anh là tách được hai loại suy nghĩ này.'},
      {h:'Niềm tin lõi đặt vào luật chơi', p:'"Chỉ cần đối thủ chưa đưa được viên 9 cuối cùng vào lỗ, tôi vẫn thấy mình còn cơ hội." Năm 18 tuổi ở chung kết Thailand Open, chỉ còn cách thua đúng một ván trước cơ thủ số 1 thế giới, anh thắng liền 11 ván lật ngược. Niềm tin này bền hơn sự tự tin: anh không cần tự đánh giá mình mạnh hơn ai, chỉ dựa vào sự thật rằng trận chưa kết thúc. Sau khi vô địch World Pool Masters 2023, anh nói câu nổi tiếng nhất của mình: "Tôi biết người duy nhất có thể đánh bại tôi là chính tôi."'},
      {h:'Tập trung là năng lực tập được, và cách tập là tăng nhiễu', p:'Cha anh, một vận động viên bi-a cấp quốc gia, huấn luyện con từ lớp 6 bằng những bài kỳ quặc: kéo cửa cuốn quán bi-a xuống rồi mở nhạc to hết cỡ bắt tập, và đưa con tới đài tưởng niệm ngồi nhìn thi gan với lính tiêu binh đứng gác. "Hồi nhỏ tôi rất sợ cha. Ngoài chuyện dữ ra, ông còn nghĩ ra đủ thứ cách kỳ quặc để nâng khả năng tập trung của tôi." Cái giá anh nói thẳng: "Giờ nghĩ lại, hình như tôi chẳng có tuổi thơ gì cả." Người tập nghiệp dư thường làm ngược lại, tìm bàn vắng vào giờ vắng.'},
      {h:'Trước giải, cố ý không làm gì đặc biệt', p:'"Tôi không có bài chuẩn bị riêng nào cho giải đấu. Tôi cố sống bình thường hết mức và không nghĩ tới chuyện sắp xảy ra. Tôi không muốn quá nhiều cảm xúc trước một giải lớn, vì trong giải tôi cần là chính mình." Anh cũng nói thẳng là không có bài tập tâm lý nào: lúc rối thì đi chạy cho đầu óc thoát ra, cần nói chuyện thì tìm thầy huấn luyện cũ thời cấp ba. Anh hạ áp lực bằng cách không cho giải đấu một chỗ đặc biệt trong lịch sinh hoạt.'},
      {h:'Sức chịu áp lực rèn bằng thi đấu, và cả sự nghiệp thì không việc gì phải vội', p:'Đầu 2026, sau khi vô địch hai giải trong một tuần, anh nêu quan điểm: "Nếu nửa năm hay cả năm mới gặp một giải cường độ cao một lần thì ai cũng khó mà quen được với cảm giác căng đó." Anh cũng xếp thể lực ngang hàng với kỹ năng và tâm thế: "Kỹ thuật có giỏi tới đâu mà thiếu thể lực thì cũng không thể chơi ở mức tốt nhất." Ở tầng lớn hơn, ba năm dịch bệnh kẹt ở Đài Loan, mất gần sạch điểm xếp hạng, được anh coi như một lần tạm dừng của số phận: "Nếu đây là việc tôi sẽ làm cả đời, thì việc gì phải vội?"'},
    ]},
  {key:'psy_pro_kopingchung', tag:'Cơ thủ', title:'Ko Ping-Chung: đối thủ duy nhất là chính mình, và phép thu nhỏ tầm nhìn xuống một viên bi, hồ sơ từ 13 bài phỏng vấn',
    intro:'Rút từ 13 nguồn phỏng vấn công khai về Ko Ping-Chung (柯秉中, Đài Loan, hạng 4 thế giới FargoRate, vô địch thế giới 10 bi hai lần 2019 và 2025, vô địch US Open 2023), trải từ 07/2019 tới 11/2025, phần lớn là báo Đài Loan vì anh gần như không trả lời phỏng vấn dài bằng tiếng Anh. Anh quy mọi trận đấu về một đối thủ duy nhất là chính mình, và công cụ chính là thu hẹp phạm vi chú ý.',
    body:[
      {h:'Đối thủ khó nhất là chính mình, vì bi-a là môn phải tự nói chuyện với bản thân', p:'Anh nói câu này bằng tiếng Anh với tạp chí SPM Billiards năm 2022: "Tôi nghĩ đối thủ khó xử lý nhất trong môn này là chính bản thân mình, bởi bi-a là môn đòi hỏi phải tự nói chuyện với chính mình, và các cơ thủ thường bị đánh bại bởi chính cảm xúc của họ." Hai năm sau, ở Đài Bắc, anh nói lại bằng tiếng Trung nhưng gắn thẳng vào hành động: "Thật ra ai cũng mạnh cả, nhưng kẻ địch lớn nhất chính là bản thân mình. Chỉ cần mình phát huy được đúng trình độ của mình thì chẳng phải sợ đối thủ nào." Ghép hai câu lại thì mục tiêu đổi hẳn: thôi tính chuyện thắng người kia, chỉ lo kéo cho ra mức của mình.'},
      {h:'Hoảng giữa chung kết thế giới: gọi tên nó rồi thu tầm nhìn xuống một viên bi', p:'Chung kết World 10-Ball 2025 tại TP.HCM, gặp đương kim số 1 thế giới Alex Kazakis. Anh trượt một viên 10, đối thủ gỡ liền 3 ván. "Sau khi xảy ra chuyện đó tôi cũng hơi hoảng, cộng thêm việc đối thủ gỡ liền 3 ván, nhưng tôi tự nhủ với mình là nhất định phải bình tĩnh, chỉ cần tập trung đánh cho tốt từng viên bi một là được." Anh đi ba bước: gọi đúng trạng thái bằng chữ "hoảng", ra một mệnh lệnh ngắn, rồi kéo tầm nhìn từ cả trận đấu xuống đúng viên bi trước mặt. Anh thắng trận đó và đi hết giải không thua trận nào.'},
      {h:'Cái bẫy nằm ở lúc đang đánh thuận', p:'Cùng buổi phỏng vấn sau chức vô địch 2025, anh chỉ ra nguyên nhân gây căng theo hướng ngược trực giác: "Hôm nay lúc đầu đánh rất thuận, cho nên tới thời điểm then chốt lại đâm ra hơi quá muốn thắng rồi bắt đầu căng, may là cuối cùng vẫn chống đỡ được áp lực." Đánh thuận làm chiến thắng trở nên gần và có thật; sự gần đó sinh ra ham muốn, ham muốn sinh ra căng. Ai từng dẫn điểm rồi sụp nên đọc kỹ chỗ này: cú sụp ấy có cơ chế hẳn hoi.'},
      {h:'Sức chịu áp lực hao mòn được, và giờ tập một mình không bù lại được', p:'Năm 2022, sau ba năm gần như không thi đấu quốc tế vì dịch, anh dự liền ba giải rồi tự chấm: "Vì quá lâu không được đánh trong hoàn cảnh cường độ cao và có áp lực, nên tới lúc then chốt thì sức chịu áp lực hơi không đủ, đây là thứ sau này khi tập có thể rèn thêm." Hai điểm đáng học: anh xếp sức chịu áp lực vào loại năng lực có thể mất đi, và xếp nó thành một hạng mục luyện tập ngang hàng với kỹ thuật. Với người tập, đánh một mình nhiều giờ không rèn được thứ này.'},
      {h:'Áp lực nặng nhất đến từ đám đông ủng hộ mình', p:'Ở giải quốc tế lần đầu tổ chức tại Đài Loan năm 2023: "Là cơ thủ chủ nhà, ai cũng mong tôi thắng, tôi cũng cảm thấy một thứ áp lực khó gọi tên, nhất định phải giữ chức vô địch lại. May là hai trận cuối tôi đều rất tập trung, không nghĩ lung tung." Chỗ này anh ngược hẳn Joshua Filler: Filler lấy đám đông thù địch làm chất kích thích, còn Ko thấy đám đông ủng hộ mới là gánh nặng. Cách chống của anh vẫn là cắt bớt suy nghĩ, không phân tích thêm. (Xem "Filler: tự tin dựng có chủ đích, hồ sơ từ 19 video phỏng vấn".)'},
      {h:'Người thân ngồi cạnh bàn: chỗ dựa dùng được ngay giữa trận', p:'Chung kết thế giới 2025 có cả anh trai Ko Pin-Yi và em trai Ko Ping-Han ngồi ngoài. "Có họ ở bên ngoài sân, với tôi là trợ giúp rất lớn, nhất là lúc trận đấu căng hoặc rơi vào thế giằng co, dù chỉ là một câu nói hay một ánh mắt thôi cũng làm tôi thêm rất nhiều cảm giác vững tâm." Người thân không cần đưa lời khuyên chiến thuật nào; chỉ một câu nói hay một ánh mắt đã đủ tạo ra trạng thái vững tâm đó. Anh khác Filler ở chỗ này: Filler dùng hệ thống hỗ trợ để chuẩn bị trước giải, Ko dùng người thân làm công cụ ngay trong lúc trận đang căng.'},
      {h:'Thua thì soi vào mình, và cái đích là giữ mức', p:'Về trận thua tệ nhất, anh nói gọn: "Năm 2015 khi tôi thua Shane Van Boening ở tứ kết. Tôi đã không chơi đúng mức bình thường của mình." Trong cả 13 nguồn không có một lần nào anh đổ cho bàn, bi, trọng tài hay may rủi. Mục tiêu dài hạn anh cũng đặt theo trạng thái, không theo danh hiệu: "Kể cả khi đã đạt được những thành tích ấy rồi, tôi vẫn mong mình giữ được mức thành tích như thế mỗi năm." Châm ngôn anh tự nêu là "Chưa tới giây phút cuối cùng thì không bỏ cuộc".'},
    ]},
  {key:'psy_pro_sanchezruiz', tag:'Cơ thủ', title:'Francisco Sánchez Ruiz: bỏ ý nghĩ “mình thắng được”, và quy trình bốn bước ở viên bi quyết định, hồ sơ từ 10 video/bài phỏng vấn',
    intro:'Rút từ 08 video phỏng vấn và 02 bài báo về Francisco Sánchez Ruiz (Tây Ban Nha, biệt danh The Ferrari, vô địch thế giới 9 bi 2023, US Open 2022, từng số 1 thế giới, hạng 5 FargoRate), trải từ 01/2021 tới 04/2026, gồm cả nguồn tiếng Anh và tiếng Tây Ban Nha. Bước ngoặt tâm lý của anh xác định được ngày tháng, và anh là một trong số ít cơ thủ đỉnh cao mô tả được cách xử lý áp lực thành từng bước cụ thể.',
    body:[
      {h:'Bước ngoặt đến từ một danh hiệu', p:'Nhiều năm liền anh vào bán kết và chung kết mà không vô địch. Đầu 2022 anh thắng Derby City Classic, sau đó là chuỗi US Open, World Cup of Pool, vô địch thế giới 9 bi. Ngay sau chức vô địch thế giới, anh nói với ban tổ chức: "Khi tôi vô địch Derby City Classic năm ngoái, mọi thứ trong cách nghĩ của tôi thay đổi hết. Khi anh thắng một giải lớn, sự tự tin của anh vọt xuyên trần nhà." Anh mô tả cơ chế rất gọn: "Tôi nghĩ, được rồi, nếu mình làm được một lần thì mình làm lại được."'},
      {h:'Ý nghĩ "mình thắng được" là một cái bẫy', p:'Nói chuyện với David Alcaide năm 2026, anh chỉ đúng vào ý nghĩ mà ai cũng tưởng là tốt: "Cứ tới được vòng đó là tôi lại nghĩ \'Được rồi, mình thắng được. Mình thắng được.\' Tôi cho đó là sai lầm lớn, bởi có khi anh đánh hay mà anh vẫn thua." Bản thay thế anh dùng bây giờ đảo ngược trật tự nhân quả: "Tôi muốn thành tay cơ khá hơn, vì nếu tôi khá hơn thì tôi sẽ thắng danh hiệu. Trước đây thì tôi đi theo thứ tự ngược lại." Mục tiêu được dời từ chỗ không điều khiển được sang chỗ điều khiển được.'},
      {h:'Áp lực nặng nhất đời anh: cứng người tại chỗ, và anh vẫn thắng trận đó', p:'Kể về một trận hill-hill (hai bên cùng chỉ còn một ván là thắng) với Carlo Biado: "Tôi thấy áp lực khủng khiếp, áp lực khủng khiếp, tới mức tôi không nói được gì, vì tôi thấy như mình không cử động nổi. Cuối cùng tôi thắng, nhưng có lúc thì anh thua." Người tập hay coi cảm giác cứng người là bằng chứng mình chưa đủ trình. Lời anh kể nói ngược lại: cứng người là trạng thái bình thường của người sắp thắng ván cuối. Anh cũng không đặt mục tiêu xoá nó đi: "Anh phải cảm thấy áp lực, vì cảm thấy áp lực là chuyện quan trọng. Nhưng chỉ có thế thôi, cứ đánh và tận dụng cơ hội của mình."'},
      {h:'Bốn bước ở những viên bi quyết định, và bẫy nhịp độ theo hai chiều', p:'Trả lời câu hỏi của khán giả về cách kiểm soát áp lực ở bi cuối trận, anh nói cụ thể tới mức dùng được ngay: "Hồi đầu, cứ hồi hộp lên là cái hồi hộp ấy làm tôi đánh nhanh hơn, và nhanh hơn thì dẫn tới hỏng. Thứ kinh nghiệm đem lại là: đúng vào khoảnh khắc áp lực đó thì dừng lại, chuốt lơ, và nghĩ lại mọi thứ lần thứ hai." Bước cuối là hơi thở: "Trên hết là thở trước khi vào cơ, một nhịp đếm ngược kiểu 3, 2, 1, rồi đánh." Anh cảnh báo cả chiều ngược: "Nếu anh dừng quá lâu thì cũng sai, vì anh tự bơm thêm áp lực cho chính mình. Vấn đề là tìm ra điểm cân bằng của riêng anh."'},
      {h:'Sau trận thua đậm, việc bị cấm là nghỉ', p:'Quy tắc anh nêu gọn và trái với phản xạ thường gặp: "Quan trọng nhất là giữ nguyên lịch sinh hoạt cũ và giữ nguyên khát khao cũ. Điều tệ nhất anh có thể làm là nói \'thôi, tôi nghỉ một tháng không đánh\'." Bằng chứng anh đưa ra là chuỗi thật của chính mình sau một trận thua 11-9 mà anh gọi là đau nhất: "Tôi trải qua mấy ngày rất tệ. Nhưng chính trận thua đó bắt tôi phải nghĩ lại một chút, và giải kế tiếp tôi về thứ ba, giải kế nữa là Euro Tour thì tôi vô địch." Anh cho phép mình đau vài ngày, không tới vài tuần.'},
      {h:'Trận dễ hơn mới là trận nguy hiểm', p:'Ở giải anh tự chấm là chơi hay nhất năm đó, đối thủ tứ kết bị đổi vào phút chót thành một người anh cho là dễ hơn, và anh thua. Anh tự mổ: "Cú đổi đối thủ vào phút chót ấy cho tôi thêm chút tự tin, nhưng tôi tiêu hoá nó không tốt, và tôi đánh không ra gì, hỏng rất nhiều cú." Trận anh chịu áp lực nặng nhất thì anh thắng, còn trận anh thấy nhẹ hơn thì anh thua.'},
      {h:'Mặt anh trưng ra trên bàn là mặt anh chọn cho đối thủ đọc', p:'"Ngoài bàn thì tôi ổn, tôi không phải người hung hăng. Nhưng trên bàn tôi cố làm một người khác. Tôi nhớ ba, bốn năm trước, gặp một cú khó là tôi lộ ra kiểu \'ừ thì, cú này không chắc lắm\', vì đối thủ họ nhìn thấy hết, họ thấy anh đang chịu áp lực. Như thế là không tốt." Anh giữ đúng nguyên tắc này cả ngoài đời: năm phút sau một trận thua sốc, một cậu nhóc tới chọc rằng hôm nay anh đánh như Toyota, đâu phải Ferrari, và anh chỉ đáp "bạn ơi, bạn thân thiện quá". Chính anh năm 11 tuổi từng bật khóc rồi bỏ giải về nhà vì bốc trúng một đối thủ mạnh. Bản lĩnh thi đấu ấy là thứ anh tự dựng lên.'},
      {h:'Thua vòng 64 Arizona Open 08/2026: chỉ đúng chỗ hỏng, không kiếm cớ', p:'Ngày 14/08/2026 tại Arizona Open ở Yuma, giải loại trực tiếp một lần thua với 128 cơ thủ, anh thua Nicholas Tan 8-10 ngay vòng 64. Bản tin ban tổ chức hôm sau dẫn nguyên lời anh: "Tôi biết đây sẽ là một giải đấu tàn khốc, và hôm nay tôi phải trả giá. Tôi đánh mất quyền kiểm soát trận đấu và mắc vài lỗi mà bình thường tôi không mắc." Rồi anh chỉ thẳng vào chỗ trận đấu tuột đi: "Ở tỷ số 8-8, Nicholas chơi hay hơn đúng vào lúc quan trọng và xứng đáng thắng. Thật đáng thất vọng." Anh không đổ chữ nào cho may rủi hay mặt bàn, dù vừa đánh Florida Open xong tuần trước đó. Hai nguyên nhân anh nêu đều thuộc về mình, và anh nói thẳng cảm giác thất vọng, không nuốt vào. Lần thua này áp đúng quy tắc anh nêu từ 2021: cho phép mình đau, nhưng đau vào đúng chỗ gọi được tên.'},
      {h:'Đổi cách nghĩ ngay giữa giải, rồi vô địch US Open lần hai', p:'US Open 2026 (Frisco, Texas, 30/08/2026), anh kể khởi đầu giải rất tệ: "Tôi có một tuần vất vả. Đầu giải tôi vật lộn ghê lắm, nhưng tôi đổi cách nghĩ và chỉ cố tận hưởng từng trận, chuyện gì xảy ra thì xảy ra." Ở ván quyết định chung kết, khi Robbie Capito đã áp sát điểm thắng, anh mô tả đúng ba việc phải làm: "Lúc cậu ấy ở hill, tôi chỉ giữ tập trung, tin vào bản thân và tin vào lối đánh của mình cho tới tận cùng. Tôi không hề bỏ cuộc." Anh thắng 13-12, lấy áo khoác xanh US Open lần thứ hai sau 2022. Lần đầu tiên nguyên tắc "mục tiêu là khá hơn, danh hiệu tự tới" (mục 2) hiện ra thành thao tác ngay giữa một giải đang đấu, không còn là lời kể lại sau này.'},
    ]},
  {key:'psy_pro_shanevanboening', tag:'Cơ thủ', title:'Shane Van Boening: chơi lỏng tay, và hạn dùng một ván cho cơn giận, hồ sơ từ 12 video/bài phỏng vấn',
    intro:'Rút từ 09 video phỏng vấn và 03 bài báo về Shane Van Boening (Mỹ, biệt danh The South Dakota Kid, vô địch thế giới 9 bi 2022, 05 lần vô địch US Open, 18 kỳ Mosconi Cup, điếc bẩm sinh), trải từ 09/2014 tới 08/2026. Anh coi áp lực là một triệu chứng đo được ở cánh tay, và xử lý nó ngay tại chỗ đo được.',
    body:[
      {h:'Áp lực đọc ở cánh tay', p:'Ngay sau trận lật ngược Mika Immonen từ 10-3 ở giải vô địch thế giới 2022, anh mô tả cánh tay, không nhắc chữ lo nào: "Tôi không sao vào được vùng của mình, kiểu như đang cố giải phóng cú đẩy ấy. Mọi thứ chặt quá." Cách gỡ cũng nằm ở cơ thể: "Tôi cứ thả ra thôi. Cứ để nó bung. Tôi thôi không cố điều khiển viên số 1 nữa." Anh nói thẳng trật tự nhân quả của mình: "Nếu tôi thấy lỏng tay thì tôi sẽ không thấy áp lực." Lỏng tay đến trước, hết áp lực đến sau; anh không chờ hết lo rồi mới dám đánh thoải mái.'},
      {h:'Cơn giận sống vài tiếng, nhưng chỉ được điều khiển tay đúng một ván', p:'Anh không giả vờ mình không giận: "Cơn giận sẽ nằm trong người anh chắc cỡ vài tiếng, một khi anh dính một cú xui thật nặng." Khi được hỏi giữa trận thì cú xui bám bao lâu, anh trả lời khác hẳn: "Nó chỉ bám tôi trong đúng ván đó. Chỉ ván đó thôi. Rồi hết ván ấy thì đi tiếp, chờ tới lượt mình." Hai con số không mâu thuẫn: vài tiếng là độ dài thật của cảm giác, một ván là hạn mức anh cho phép nó điều khiển tay mình. Anh học điều này từ việc ngồi xem người khác thua: "Khi họ bị mấy cú xui làm ảnh hưởng, tức là anh nắm được họ về mặt cảm xúc rồi. Tôi không muốn ở vào vị trí đó." Vượt ngưỡng thì anh dùng một thao tác vật lý, không dùng lời tự nhủ: ở giải thế giới 2022, sau khi đối thủ khiếu nại trọng tài, anh xin tạm dừng (timeout): "Tôi có chút giận trong người. Nên tôi phải đi vào nhà vệ sinh, làm sạch đầu một chút, rồi tập trung lại."'},
      {h:'Thu hẹp thế giới lại còn mình và cái bàn', p:'Được hỏi mong gặp ai ở giải, anh đáp gọn: "Chỉ có tôi với chính tôi, hết." Người dẫn nêu Fedor Gorst làm đối chứng, rằng Gorst luôn đánh theo người, anh chỉ nói: "Có lẽ tôi khác hầu hết các cơ thủ khác. Tôi cứ vào, đánh hết các trận của mình, và làm tốt nhất trong khả năng. Thắng giải thì thắng. Không thắng thì thôi." Anh điếc bẩm sinh và coi đó là lợi thế: "Khi tôi đánh một giải bi-a, tôi chỉ việc tắt nó đi. Khi tôi vô địch US Open lần đầu, tôi tắt hết mọi thứ." Bộ lọc của anh vẫn có chọn lọc: "Tôi vẫn muốn nghe tiếng bi rơi vào lỗ. Tôi thích âm thanh ấy." Tín hiệu từ cú đánh của mình thì giữ, tín hiệu từ bên ngoài thì cắt.'},
      {h:'Thứ gây phân tâm số một, theo anh, là cái điện thoại', p:'Anh nói gay gắt nhất ở chỗ này: "Thứ gây phân tâm số một là cái điện thoại chết tiệt." Cách anh làm rất thô sơ: "Khi tôi tới quán bi-a, tôi bỏ điện thoại vào trong bao cơ, rồi tôi ngồi đó đánh straight pool. Tôi không ngồi chờ điện thoại reo hay gì cả." Anh gọi thẳng đó là lời khuyên lớn nhất của mình cho cơ thủ Mỹ trẻ: "Các cậu cần dẹp cái điện thoại đi. Tới quán bi-a thì cất nó đi và đi đánh bi-a."'},
      {h:'Chấp nhận thua là điều kiện để còn tỉnh táo', p:'Câu ngắn nhất và nổi tiếng nhất của anh, nói với 60 Minutes năm 2022: "Anh phải chấp nhận chuyện thua. Không chấp nhận thua thì anh sẽ phát điên mất thôi." Cùng bài, được hỏi có thể hoàn hảo trong môn này không, anh đáp: "Không. Tôi đã cố hết sức, suốt bao nhiêu năm nay." Ở khâu tập thì đòi hỏi vẫn nguyên: "Tôi muốn đánh cú đó cho hoàn hảo. Cách duy nhất là làm đi làm lại, làm mãi." Đòi hỏi cao ở quá trình mà buông ở kết quả thì thành bản lĩnh; làm ngược lại thì thành lo âu.'},
      {h:'Gọi thẳng trận thua là hỏng, rồi chỉ đúng chỗ hỏng của từng trận', p:'Anh mất 19 năm mới vô địch thế giới, qua hai lần thua chung kết. Anh kể lại và xếp hai trận vào hai nguyên nhân khác nhau: "Đánh với Ko Pin Yi, tôi mắc đúng một sai lầm lúc đang dẫn", còn trận sau thì "Albin đánh hoàn hảo, tôi chẳng làm gì hơn được". Sau khi thua chung kết Florida Open 2025, anh quay lại năm 2026 và vô địch: "Tôi thấy đáng lẽ tôi đã vô địch giải này từ một năm trước. Tôi học từ mấy sai lầm đó và quay lại với đúng một mục tiêu: chuộc lại."'},
      {h:'Cày 1.000 cú một ngày, và tự lắp phanh cho chính mình', p:'"Khi tôi đứng ở bàn bi-a thì tôi cực kỳ chuyên nghiệp. Tôi sẽ đánh đúng cú đó 100 lần trong một ngày, hoặc có khi 1.000 lần. Rất nhiều lần đang tập, tôi không biết mấy giờ rồi." Chính anh lại là người chủ động đi câu cá để cân bằng: "Tôi cần chút cân bằng trong đời mình. Lấy thuyền ra hồ rồi tận hưởng, sau đó quay lại bàn bi-a là sẵn sàng luôn, người mới tinh lại." Anh kể chuyện bắt gặp Joshua Filler đánh bi ở sảnh khách sạn sau khi đã bị loại, và hỏi cậu ấy: "Mấy cậu có thú vui nào khác không đấy?" Rồi nói thêm: "Kiểu đó không kéo dài mãi được đâu. Tôi từng như thế." Ở tuổi 42 anh vẫn vô địch, và thước đo anh dùng để chấm mình vẫn là thứ anh kiểm soát được: "Tôi chỉ sống một lần. Tôi phải cố hết sức và không để lại hối tiếc nào."'},
      {h:'Lúc phong độ đỉnh, anh vẫn mô tả bằng ngôn ngữ cơ thể', p:'Ngay sau chức vô địch Florida Open, anh đi một mạch ở Arizona Open (Yuma, 13-16/08/2026): thắng Wayne Farnum 10-0 trong 37 phút, rồi Albin Ouschan 10-6 và Felix Vogel 10-1, ba trận chỉ mất 07 ván. Nói với ban tổ chức ngày 15/08/2026: "Tôi thấy ổn. Lúc này mọi thứ trên bàn đều thấy rất tự nhiên. Tôi hoàn toàn kiểm soát được cả hai trận, và mấy tuần qua tôi đều thấy như vậy." So với câu năm 2022 "mọi thứ chặt quá", anh vẫn dùng đúng một trục để đo cả lúc tệ lẫn lúc hay: chặt là hỏng, tự nhiên là đang chạy, không vế nào nói về lo hay tự tin. Hôm trước đó, khi được hỏi mục tiêu cả tuần, anh vẫn trả lời bằng chữ cũ của mình: "Tôi chỉ muốn chơi bi-a cho vui tuần này, rồi hy vọng giữ được đà từ tuần trước."'},
      {h:'Thắng rồi vẫn tự chấm thật: "trận đó tôi may"', p:'Tại Arizona Open (Yuma, 13-16/08/2026), sau khi vượt Carlo Biado rồi thắng David Alcaide để vào bán kết, anh nói với ban tổ chức: "Cảm giác tốt khi lại vào bán kết. Cả tuần tôi đã nói là hai tháng qua tôi cày rất nhiều, và chưa bao giờ tôi thấy tự tin đến thế." Rồi anh tách hai trận ra hai loại: "Với Carlo thì tôi biết mình phải làm gì. Tôi biết lối chơi và phong cách của cậu ấy nên tôi chuẩn bị đúng cho việc đó và thắng được. Còn với David thì tôi đánh không hay. Tôi mắc mấy lỗi và thấy mệt. Cậu ấy thừa sức thắng trận đó, chỉ là cuối trận bi lăn về phía tôi và tôi gặp may." Thói quen chỉ đúng chỗ hỏng của từng trận, như khi anh kể về hai lần thua chung kết thế giới, lần này được áp cho cả một trận anh thắng. Câu chốt của anh vẫn giữ kiểu cắt hạn quen thuộc: "Giờ tôi cần nghỉ, đặt lại từ đầu, rồi mai đánh tiếp." Hôm sau anh thua Aleksa Pecelj 10-11 ở bán kết.'},
      {h:'US Open 2026: đánh hỏng thì đổi một thứ đo được, không đổi tâm trạng', p:'Ngày thi đấu thứ ba của US Open 2026 (Frisco, Texas), anh thua Marc Bijsterbosch 6-9, rơi xuống nhánh thua, rồi bị Phạm Phương Nam (Việt Nam) dẫn 2-5 khi chỉ còn một mạng. Anh gỡ liền bảy ván để thắng, và kể lại không có chữ nào về ý chí: "Đầu trận tôi đánh dở, nhưng tôi đổi cú mở bi, rồi bi bắt đầu lăn về phía tôi." Trục cũ của anh vẫn giữ nguyên: áp lực là triệu chứng đo được ở cú đánh, nên cách gỡ cũng là một biến đo được, ở đây là cú mở bi, không cần câu tự động viên nào. Hai ngày sau anh dừng ở vòng 32 trước Fedor Gorst 7-10, sau khi đã dẫn 4-0 rồi để đối thủ gỡ liền bảy ván; giấc mơ US Open lần thứ sáu vẫn treo.'},
    ]},
  {key:'psy_pro_yapp', tag:'Cơ thủ', title:'Aloysius Yapp: đánh xuyên qua cái run, và ba công cụ kéo đầu về hiện tại, hồ sơ từ 16 video/bài phỏng vấn',
    intro:'Rút từ 16 nguồn công khai về Aloysius Yapp (Singapore, số 1 thế giới 2026, vô địch thế giới 8 bi 2026, người đầu tiên đoạt ba Major liên tiếp trong một năm), trải từ 12/2021 tới 08/2026, gồm podcast tiếng Anh, phỏng vấn tạp chí Nhật và các bản tin có trích dẫn trực tiếp. Anh không giấu run, không giấu nghi ngờ, và có sẵn một bộ công cụ xử lý áp lực cụ thể tới mức người tập dùng lại được ngay.',
    body:[
      {h:'Một năm nghi ngờ, và nó bắt đầu ngay sau chức vô địch', p:'Yapp mô tả được cả đường lây lan của sự mất tự tin: "Ban đầu nó chỉ xuất hiện ở cuối mỗi giải, vì tôi cứ không đạt được điều mình kỳ vọng. Rồi nó ngấm vào đời sống bi-a hằng ngày, tôi bắt đầu nghi ngờ từng phần một trong lối chơi của mình. Từ đó thì cứ trượt dốc." Chuỗi này khởi đầu sau một chức vô địch, không phải sau một trận thua. Kỹ thuật cũng không phải thứ kéo anh ra: ở Reyes Cup 2024, một đồng đội bảo anh "cứ thả lỏng và tận hưởng", và anh nhận ra "trước đó tôi chỉ nghĩ mỗi chuyện phải thắng, và tôi quên mất việc tận hưởng".'},
      {h:'Run tay thành bằng chứng mình chịu được', p:'Ván cuối chung kết Florida Open 2025: "Áp lực khổng lồ, tay tôi run rất mạnh, cộng thêm đồng hồ đếm giờ, nó biến tôi thành một mớ thần kinh rối loạn hoàn toàn. Vậy mà tôi vẫn dọn được ván đó." Chung kết US Open còn nặng hơn: "nó không còn giống cánh tay của tôi nữa". Bài học anh rút ra đảo ngược thứ tự thường thấy: "Nếu anh đánh xuyên qua được cảm giác run, nó cho anh sự tự tin ở chỗ biết rằng mình chịu được." Tự tin đến sau khi đã làm được trong lúc run; anh không đợi có tự tin rồi mới bắt đầu.'},
      {h:'Ý nghĩ nguy hiểm nhất là "mình sắp thắng giải này"', p:'Dẫn Shane Van Boening 9-5 ở chung kết Florida Open 2025, anh biết chính xác chỗ hỏng: "Rồi cái ý nghĩ \'này, mình có khi thắng giải này thật\' quay lại trong đầu tôi, và tôi bắt đầu mắc lỗi." Van Boening gỡ hoà 9-9. Ở chiều ngược lại, giải anh vô địch năm 2024 là giải anh bước vào chung kết với tâm thế "thật ra tôi không thấy tự tin lắm… tôi không để nó chiếm chỗ trong đầu, chỉ muốn chơi bài của mình". Thứ anh chủ động chặn là viễn cảnh thắng, không phải nỗi sợ thua.'},
      {h:'Ba tầng xử lý áp lực ngay giữa trận', p:'Được hỏi làm gì khi áp lực dâng lên giữa trận, anh trả lời theo ba tầng. Hơi thở: "việc tôi làm là tập trung vào hơi thở của mình". Hiện tại: "tôi vẫn có những ý nghĩ đó khi đánh, nhưng khi đang trong trận thì anh chỉ có thể tập trung vào hiện tại". Tầng đắt nhất là dời tiêu điểm sang một tham số đo được: "Kể cả khi tôi sợ cú đó, tôi sẽ dồn thêm chú ý vào phần thực hiện. Nếu tôi biết mình sắp đánh quá mạnh, tôi dời tiêu điểm sang lực đi của cú đánh." Nỗi sợ vẫn còn đó; cái đầu được giao một việc khác để làm.'},
      {h:'Ba mươi phút một mình, và tiêu chí để gọi huấn luyện viên', p:'"Trước trận, tôi cố hết sức ở một mình ít nhất 30 phút, để tôi sắp xếp lại đống ý nghĩ trong đầu." Tiêu chí phân loại của anh rất gọn: "Nếu tôi bắt đầu nghĩ quá nhiều thì tôi sẽ nói chuyện với huấn luyện viên. Nhưng nếu những ý nghĩ đó là loại tôi biết cách xử lý, hoặc đã từng xử lý rồi, thì tôi thích ở lại với suy nghĩ của mình, im lặng và từ từ chuẩn bị." Anh phân loại theo câu hỏi "đã gặp loại này chưa", không theo mức khó chịu. Thói quen đứng dậy, đi vòng bàn, chuốt lơ rồi mới cúi xuống lại là thứ thầy anh dạy từ nhỏ, hồi khách người lớn hay chơi xấu cậu bé ở quán bi-a.'},
      {h:'Thua trận mở màn khi đang là số 1: bỏ nhãn xuống trước, sửa kỹ thuật sau', p:'Florida Open 2026, vừa lên số 1 thế giới, anh thua ngay trận đầu trước một tay cơ ngoài nhóm hàng đầu. Lời anh ngay hôm đó: "Giờ thì tiêu điểm của tôi đổi hoàn toàn. Tôi không còn nghĩ tới chuyện bảo vệ danh hiệu hay chuyện là số 1 thế giới nữa. Tôi chỉ cần thắng trận kế tiếp, sống sót trong giải và xây lại từ đó." Thứ bị bỏ xuống trước tiên là các nhãn thứ hạng, còn mục tiêu thu về đúng một trận. Khi bị loại ba ngày sau, anh vẫn tách bạch chất lượng chơi với kết quả: "Tôi không nghĩ mình chơi tệ, nhưng đối thủ chơi hay hơn ở đúng lúc quan trọng."'},
      {h:'Chữ "may mắn" của anh đứng cạnh 220 giờ tập trong một tháng', p:'Hỏi bí quyết đánh bại Van Boening, anh trả lời đúng bảy chữ: "Đừng trượt và gặp may." Số đo kể chuyện khác: thời phong toả, tuyển thủ Singapore chấm công 50 tới 60 giờ tập mỗi tháng, còn bảng của Yapp có tháng ghi hơn 220 giờ, và thầy cũ nói tới nay anh vẫn tập tám tiếng mỗi ngày. Chính anh cũng nói bản lĩnh không có lối tắt: "Nếu anh muốn giỏi dưới áp lực thì anh phải đi qua trọn cái quá trình đó. Cứ tiếp tục đặt mình vào tình huống khó chịu ấy thì tự nhiên anh sẽ quen." Chép lại chữ "may mắn" mà bỏ mất khối lượng tập đứng sau nó là chỉ học được phần vô hại.'},
      {h:'Mặt trái của lý thuyết may mắn: lúc anh thấy nó cạn', p:'Hai tuần sau ngày lên số 1 thế giới, Yapp thua sớm ở cả Florida Open lẫn Arizona Open. Bị loại ở vòng 32 ngày 15/08/2026, anh gọi tên chính xác thứ đang thiếu: "Hôm nay là một ngày khó. Tôi không thấy mình ở trạng thái tốt nhất, và tôi vẫn đang cố làm quen với bộ đồ nghề mới. Có những ngày như vậy thì chán lắm, nhất là khi anh thấy như mình đã mất đi một phần cái may mắn trước đây từng có." Hôm trước đó, lúc vừa thắng 10-7, anh cũng không tự khen: "Tôi nhẹ người vì thắng được, nhưng tôi không hài lòng với màn trình diễn của mình." Lần này lý thuyết may mắn ở mục trên được đọc theo chiều cạn, và anh vẫn khoá lại bằng đúng công thức cũ: "Cuộc chơi đôi khi là vậy. Tôi phải nhận lấy, học từ đó và đi tiếp."'},
      {h:'Nhận là mình đang chịu sức nặng của chính cái nhãn "số 1 thế giới"', p:'Cuối tháng 08/2026, bảo vệ danh hiệu US Open với tư cách số 1 thế giới, Yapp thua David Alcaide 7-10 ngay vòng 64. Lần này anh bỏ chữ "may mắn", gọi thẳng tên sức nặng: "Mấy giải gần đây tôi thật sự thấy áp lực của việc là đương kim vô địch, cộng thêm chuyện là số 1 thế giới. Tôi cũng đang phải làm quen với bộ đồ nghề mới và chưa thấy tự tin như mình muốn." So với câu ba tuần trước ("tôi không còn nghĩ tới chuyện bảo vệ danh hiệu hay chuyện là số 1 thế giới nữa"), dời tiêu điểm khỏi thứ hạng trong một trận thì dễ, giữ được qua cả một mùa thì khó. Kế hoạch anh nêu ra vẫn tối giản: "Giờ là lúc gạt lại từ đầu, quay về tập, và làm việc để lấy lại sự tự tin. Tôi muốn trụ được ở trên đỉnh."'},
    ]},
  {key:'psy_pro_changjunglin', tag:'Cơ thủ', title:'Chang Jung-Lin: hạ kỳ vọng xuống bằng không rồi để tay nghề tự chạy, hồ sơ từ 13 bài phỏng vấn',
    intro:'Rút từ 13 nguồn phỏng vấn công khai về Chang Jung-Lin (張榮麟, Đài Loan, 1985-2025, vô địch thế giới 8 bi 2012, từng số 1 thế giới, á quân thế giới 9 bi 2019), trải từ 02/2012 tới 07/2025, gần như toàn bộ là tiếng Trung vì anh không có phỏng vấn dài nào bằng tiếng Anh. Anh liên tục tìm cách hạ trọng lượng của kết quả xuống để giữ được nhịp đánh, và chính anh khai ra rằng quan hệ của mình với áp lực đã đổi hẳn theo tuổi nghề.',
    body:[
      {h:'Hai ý nghĩ trái chiều tranh nhau làm hỏng nhịp đánh', p:'Cuối 2023, sau khi dẫn 4-0 rồi để thua liền ba ván trước một đối thủ vô danh, anh không đổ cho kỹ thuật: "Không buông lỏng ra được! Cái ý nghĩ vừa muốn thắng vừa sợ thua cứ trồi lên hoài, cả cái nhịp đánh nó không đúng." Trong lời anh, thứ vỡ đầu tiên là nhịp, kỹ thuật còn chưa tới lượt. Anh cũng không cho mình dừng ở phần đổ lỗi; câu ngay sau đó là: "Nhưng tôi thấy đó không phải là lý do, tôi sẽ tìm cách phá qua." Đánh nhanh hơn hoặc chậm hơn thường lệ là dấu hiệu hai ý nghĩ kia đang cãi nhau trong đầu, nên phải chữa ở tầng ý nghĩ, đừng đi chữa tay.'},
      {h:'Kỳ vọng nặng như vừa đi vừa ôm một hòn đá', p:'Cùng buổi phỏng vấn ấy, được hỏi mục tiêu ở giải vô địch thế giới, anh trả lời: "Chỉ mong đừng tèo sớm quá là được rồi! Ôm kỳ vọng quá lớn thì cũng như vừa đi vừa ôm một hòn đá. Cái tôi nghĩ là: bóng tới thì đánh, phải làm sao thì làm vậy." Câu này là một phép tính về sức, khác lời khuyên đạo đức kiểu đừng tham thắng: mang thêm khối lượng thì đi chậm lại. Trước mỗi buổi đánh, đặt một vạch đích thấp hơn vạch đích thật, rồi thi đấu bằng đúng một mệnh lệnh: bóng tới thì đánh.'},
      {h:'Anh tự chốt cột mốc sớm hơn đích, suốt 20 năm, ở cả ba danh hiệu', p:'Năm 2012, ngay sau khi vô địch thế giới 8 bi: "Hôm qua lần đầu vào tới bán kết là tôi đã thấy mình lập được cột mốc rồi, không ngờ còn đoạt được cả chức vô địch." Năm 2017, trước trận tranh huy chương vàng châu Á: "Dù ai thua ai thắng, hai đứa tôi vào tới trận tranh vàng là đã hoàn thành nhiệm vụ rồi." Năm 2022: "Thành tích là thứ gặp được, cầu thì không được, mục tiêu chỉ là mong đánh cho tốt từng trận một là được." Ba mốc cách nhau nhiều năm, cùng một thao tác: hạ vạch đích để bớt gánh nặng, rồi đánh.'},
      {h:'Áp lực do môi trường sinh ra thì anh đổi nó thành mệnh lệnh dẹp tạp niệm', p:'Lần đầu dự một giải lớn ở đại lục năm 2018, anh nói: "Giải đấu rất quy củ, cái đó làm tôi rất có áp lực; hễ bước vào môi trường như thế này là tôi buộc phải làm cho mình không còn tạp niệm, dốc toàn tâm toàn ý vào." Chỗ đáng học nằm ở chữ "buộc": với anh, áp lực là lực ép mình vào trạng thái tập trung, không phải thứ chỉ để chịu đựng hay phải làm cho biến mất. Trước đó một năm, khi so mình với đối thủ, anh cũng chọn đúng một đại lượng để tự nhận là thế mạnh: "Cậu ấy phá bi tốt, còn tôi thì sức chịu áp lực đủ."'},
      {h:'Quy trình trước cú đánh không đổi ở đúng hai chỗ dễ bỏ nhất', p:'Chung kết Derby City Classic 2019, bị Joshua Filler dẫn 4-0 rồi thắng ngược 11-9, anh nói gọn: "Tôi biết là phải kiên nhẫn. Không được vội." Nhà báo có mặt tả thêm: "Không biểu lộ cảm xúc, cú dừng có chủ ý của Chang sau mỗi lần đánh." Bốn năm sau, một cây bút Trung Quốc mô tả y hệt: "Dù đang dẫn cách biệt lớn, dù chỉ là một cú đánh dễ, động tác ngắm và đưa cơ của anh trước sau vẫn y như một." Người tập hay giữ quy trình rất tốt ở bi khó rồi tự cho mình đi tắt ở bi dễ, và Chang không bao giờ nới tay ở đúng chỗ đó.'},
      {h:'Càng muốn thì càng không được, và cách anh đổi góc nhìn về may rủi', p:'Năm 37 tuổi, anh gọi môn bi-a là thứ mình "vừa yêu vừa hận": "Đánh tới tuổi này rồi mới thấy có những lúc càng muốn thì càng không được, có những lúc may rủi chi phối cả một trận đấu." Bài báo ghi rõ sự bất định ấy từng đẩy anh tới mức muốn bỏ cuộc. Công cụ anh dùng để sống chung với nó đã đổi: "Ngày trước thì tự nhủ trận sau sẽ tốt hơn; bây giờ thì buông nhẹ hơn, đổi góc mà nghĩ, lúc anh gặp may quá thì thành ra đối thủ lại hận anh." Anh đi từ chỗ chờ được đền bù sang chỗ thấy may rủi vốn đối xứng, không nhắm vào ai.'},
      {h:'Thước đo thay cho thứ hạng là trạng thái, và nó đổi theo tuổi nghề', p:'Từng đứng số 1 thế giới, nhưng anh nói: "Điểm mấu chốt là trạng thái ấy, có giữ được trạng thái tốt của mình hay không", và cho rằng điều đó có ý nghĩa hơn thứ hạng. Năm 2017 anh mô tả thứ giữ mình ở lại là "cứ luôn tận hưởng đúng cái cảm giác bóng không vào là chết". Bảy năm sau, sau chức vô địch châu Á 2024: "Đánh hơn hai chục năm rồi, cái tâm hơn-thua đã không còn như hồi đó nữa." Cùng động từ tận hưởng, hai đối tượng khác hẳn; quan hệ với áp lực vì thế thay đổi được, và đo được.'},
    ]},
  {key:'psy_pro_johannchua', tag:'Cơ thủ', title:'Johann Chua: đổi chủ ngữ từ “tôi” sang “chúng tôi” để áp lực khỏi nuốt chửng, hồ sơ từ 12 video/bài phỏng vấn',
    intro:'Rút từ 12 nguồn công khai về Johann Chua (Philippines, biệt danh "Bad Koi", hạng 10 FargoRate, vô địch Hanoi Open 2024 và World Cup of Pool 2023, hai lần vô địch Reyes Cup), trải từ 06/2024 tới 10/2025. Anh không giấu run, cũng không dùng ý chí để dẹp run. Cách anh chọn là đổi chủ ngữ của trận đấu, từ "tôi đang đánh" thành "chúng tôi đang đánh".',
    body:[
      {h:'Áp lực đánh vào đầu trận, và anh nói thẳng ra', p:'Về chính trận chung kết Hanoi Open 2024 mà anh thắng Ko Pin-Yi 13-7: "Như mọi người thấy ở đầu trận, tôi run bần bật, áp lực với tôi lúc đó quá lớn và tôi hoàn toàn bị ngợp." Mười sáu tháng sau, thua bán kết US Open 2025 trước Fedor Gorst, anh mô tả gần như y hệt: "Mấy ván đầu tôi thấy không thoải mái, áp lực quá lớn, tôi gom lại được mình vào giữa trận nhưng hơi muộn." Cơn ngợp tới ở cùng một chỗ, chỉ khác tốc độ gỡ. Chua không dựng hình ảnh người lạnh lùng, cũng không lấy áp lực ra làm cớ.'},
      {h:'Câu chống áp lực đáng chép ra giấy', p:'Giữa lúc bị ngợp ở chung kết Hanoi Open, anh gọi tên những người đứng sau lưng mình: "Đó là lúc tôi nghĩ tới vợ tôi Geona và hai đứa con, Justine và Jasmine, tới những người ủng hộ tôi và đồng bào tôi." Rồi câu chốt: "Đó là lúc tôi nhận ra mình không đơn độc trong trận đấu này. Bởi nếu tôi nghĩ chuyện này chỉ là chuyện của mình tôi thì áp lực sẽ nuốt chửng tôi." Đánh xong bi tám quyết định, anh hét "attin na to", nghĩa là "cái này là của chúng ta". Chia gánh nặng ra cho nhiều người là một kỹ thuật hẳn hoi.'},
      {h:'Tự tin đứng ở cuối chuỗi', p:'Trình tự anh mô tả đi ba nhịp: nghĩ tới người khác, mượn can đảm từ họ, "và tôi bắt đầu tin vào chính mình". Nói về năm bước ngoặt 2024, anh cũng đặt kết quả trước niềm tin: "Giải vô địch thế giới là bước ngoặt, và việc về hạng ba ở đó cho tôi đúng sự tự tin mà tôi đang cần." Sau chức vô địch Reyes Cup: "nó cho tôi rất nhiều tự tin". Joshua Filler đi đường ngược lại: tự tuyên bố mình giỏi nhất để khởi động. Với người chưa dựng nổi niềm tin từ hư không thì đường của Chua khả thi hơn: đi kiếm một kết quả thật đủ nặng rồi tiêu dần vốn sinh ra từ nó.'},
      {h:'Hai thước đo khác nhau cho hai loại trận thua', p:'Thua bán kết giải vô địch thế giới 2024 sau khi đã dẫn 6-2, anh nói: "Không ai nhớ người về thứ ba là ai, nhưng tôi thì nhớ, vì nó chứng minh rằng tôi đang tiến gần hơn." Cú thua sớm ở một giải nhỏ hơn nhiều lại bị anh xếp vào loại khác hẳn: "Hồi chuông báo thức với tôi là giải UK Open. Sau giải đó về nhà, tôi lao vào sửa toàn bộ các điểm yếu của mình." Hai tháng sau anh vào bán kết thế giới, cuối năm leo từ hạng 60 lên top 5. Dùng nhầm thước, tự an ủi lúc đáng báo động, là hỏng cả hai đằng.'},
      {h:'Chấp nhận điểm yếu, và tập luôn phần đầu óc', p:'"Tôi học được cách chấp nhận các điểm yếu của mình và đổ hết vào việc tập. Tôi tập đúng những thứ tôi còn thiếu, cả về mặt tinh thần lẫn thể chất." Trước đó anh phải làm một việc khó hơn: "Tôi trở nên thành thật với chính mình, chấp nhận sự thật rằng mình còn cả đống thứ phải chỉnh." Chua coi tâm lý là hạng mục tập được, ngang hàng cú mở hay cú kê, và mọi câu anh nói về áp lực đều ở thì đang tiếp diễn: "tôi đang học cách ôm lấy nó, tận hưởng khoảnh khắc, và chỉ tập trung vào từng trận một".'},
      {h:'Thắng rồi vẫn chưa hài lòng, nhưng không đay nghiến', p:'Thắng trận mở màn giải vô địch thế giới 2025: "Tôi không thực sự hài lòng với màn trình diễn của mình. Tôi chỉ thấy mình may vì có nhiều cơ hội." Thắng đậm ngày mở màn Hanoi Open 2025: "Tôi hài lòng với kết quả nhưng chưa thực sự hài lòng với lối chơi của mình. Tôi biết mình chơi được hay hơn thế." Khuôn lặp lại ở cả ba mức thành tích: khen kết quả, giữ nguyên yêu cầu với chất lượng chơi. Nhờ vậy vốn tự tin không biến thành tự mãn, và anh không phải chửi mình.'},
      {h:'Đám đông chống mình thì đi đường vòng, không đối đầu', p:'Chung kết Hanoi Open 2024, hơn 3.000 khán giả: "80 phần trăm, có khi tới 90 phần trăm trong số đó cổ vũ cho Ko Pin-Yi." Chua nghĩ tới những người ủng hộ mình ở nơi khác rồi đứng lên bằng chỗ dựa đó, khác kiểu lấy thù địch làm động lực "tôi muốn thắng cả đám đông". Phép thử thật nằm ở trận thua sớm ngay tại Manila trước khán giả nhà: "Tôi đau lắm, nhất là ở ngay quê nhà. Nhưng đó là cuộc chơi, có lúc nó theo ý mình, có lúc không. Dù vậy người hâm mộ thật tuyệt vời." Áp lực sân nhà là cái cớ sẵn có nhất, và anh không dùng.'},
    ]},
  {key:'psy_pro_carlobiado', tag:'Cơ thủ', title:'Carlo Biado: đổi thước đo từ thắng-thua sang “có ra được bài của mình không”, hồ sơ từ 12 video/bài phỏng vấn',
    intro:'Rút từ 12 nguồn công khai về Carlo "The Black Tiger" Biado (Philippines, vô địch thế giới 9 bi 2017 và 2025, vô địch thế giới 10 bi 2024, vô địch US Open 2021), trải từ 01/2018 tới 10/2025, phần lõi là báo Philippines trích dẫn trực tiếp lời anh bằng tiếng Tagalog. Anh tự gọi tên bệnh của mình là "nỗi sợ đến trước", rồi chữa bằng cách đổi thước đo chấm điểm bản thân; kỹ thuật thì giữ nguyên.',
    body:[
      {h:'Tự chẩn đoán: "nỗi sợ đến trước"', p:'Nhiều năm liền Biado vào bán kết các giải thế giới rồi thua, và anh không đổ cho tay cơ: "Đầu tiên là World 9-Ball, tôi thua ở bán kết; rồi World 10-Ball tổ chức ngay tại nước mình, lại vào bán kết, lại thua." Nguyên nhân anh chỉ ra là: "Vì nỗi sợ đến trước. ‘Giờ mình phải làm gì đây? Làm sao mình lách qua được tình huống này?’" Cả hai câu hỏi chạy trong đầu anh đều xoay quanh chuyện làm sao thoát khỏi đây, không câu nào hỏi cú này đánh thế nào.'},
      {h:'Khúc ngoặt là một trận thua, và thước đo mới', p:'Anh tự xác định bước ngoặt nằm ở trận chung kết anh thua Ko Pin-Yi năm 2015: "Dù thua trận chung kết đó, tôi vẫn chơi ra được bài của mình. Lối chơi của tôi bung ra được. Dù thua, tôi vẫn vui lắm vì tôi đã cho người Philippines xem một trận hay." Kể lại tám năm sau, anh nói thêm phần bài học: "Trận đó dạy tôi rất nhiều, dạy tôi cách xử lý cái run, cách sẵn sàng cho những khoảnh khắc lớn nhất." Đích đến không phải hết run: "Tới năm 2017, ở trận chung kết tôi vẫn run, nhưng tôi tận hưởng được nó. Chính chỗ đó tạo ra toàn bộ khác biệt."'},
      {h:'Đặt trạng thái ngược với thứ tỷ số đang gợi ra', p:'Bị Aloysius Yapp dẫn 3-8 ở chung kết US Open 2021, anh thu mục tiêu về đúng một cú: "Tôi tự nhủ hễ tôi giành được quyền phá thì tôi sẽ tận dụng nó bằng hết. Nên tôi giữ mình thả lỏng và chơi bài của mình." Anh thắng liền 10 ván. Bốn năm sau, dẫn Fedor Gorst 9-2 ở chung kết thế giới, anh làm điều ngược lại: "lúc tôi dẫn 9-2, tôi vẫn không dám thả lỏng chút nào." Hai lời khai cách nhau bốn năm cùng một khuôn, nên khó coi là câu nói tuỳ hứng.'},
      {h:'Ở trận áp lực nhất đời, thứ anh nhắm tới là mức bình thường', p:'Chính anh gọi chung kết US Open 2021 là "trận đấu dồn nén nhiều áp lực nhất mà tôi từng đánh trong cả sự nghiệp". Thứ anh tự dặn mình lại là mức thường ngày: "Lúc đó, tôi chỉ tự bảo mình tập trung và chơi đúng bài thường ngày của mình." Chỗ dựa anh nêu cũng là thứ đã có sẵn, không phải lời tự nhủ về tương lai: "tôi từng đánh ở những giải đỉnh cao trước những tay cơ giỏi nhất thế giới, nên tôi biết cách xử lý cảnh đó."'},
      {h:'Áp lực của anh đến từ quan hệ và tiền thưởng', p:'Giải vô địch thế giới 2025, anh thắng tay cơ số một thế giới ở chung kết, nhưng trận anh khai là căng nhất lại là bán kết gặp một người Philippines: "Tôi bị áp lực nhiều hơn ở trận bán kết gặp Bernie. Bây giờ người Philippines giỏi nhiều lắm, nhất là đám trẻ." Hai nguồn áp lực anh nêu đều không phải trình độ đối thủ: "Tôi căng nhất ở những trận gặp chính đồng hương Philippines, và cũng bị áp lực vì tiền thưởng quá lớn." Anh cũng vào giải với kỳ vọng thấp: "Tôi không hề nghĩ mình sẽ thắng, vì tôi vừa đi Việt Nam rồi Indonesia về, người đã thấy mệt sẵn."'},
      {h:'Hạ mức đặt cược trước khi vào chung kết', p:'Trước trận chung kết thế giới 2025, anh và vợ chốt sẵn một điều kiện: "Tôi nói với vợ rằng chỉ cần tôi đặt chân được vào chung kết thì thắng hay thua gì chúng tôi cũng chia tiền thưởng cho trại trẻ mồ côi." Điều kiện đặt ở việc đã hoàn thành, không đặt ở kết quả chưa xảy ra, và vế thắng-hay-thua được nói ra trước khi trận diễn ra. Điều đó không làm anh bớt muốn thắng: "Còn trận chung kết đó thì tôi tập trung cực độ, tôi rất muốn giành bằng được chức vô địch."'},
      {h:'Xả căng đặt trước cú quyết định, và giữ đầu nhẹ là một phần của việc', p:'Kể lại ván ăn chức vô địch thế giới đầu tiên: "Sau khi ăn xong bi số 8, tôi hét lên vì sướng, để xả hết căng thẳng trước khi đưa nốt bi số 9 vào lỗ." Tiếng hét nằm giữa hai cú đánh: anh dọn trạng thái xong rồi mới vào cú cuối. Cùng chiều đó, anh xếp việc giữ đầu nhẹ ngang hàng với khối lượng tập: "Tôi làm việc rất chăm, và tôi cố tránh căng thẳng cùng những lo nghĩ thừa." Anh cũng nói thẳng tự tin ở mình đến sau chiến thắng: "Chiến thắng cho tôi sự tự tin khi chơi và châm ngòi để tôi đi tiếp."'},
      {h:'Thắng trắng 10-0 vẫn chấm trận trước là "may"', p:'Florida Open tháng 08/2026, Biado thắng trắng 10-0 ở ngày thi đấu thứ ba. Câu đầu tiên anh nói sau đó lại nhắc tới trận trước: "Tôi thấy mình may mới qua được trận đầu tuần này với lối chơi hôm ấy, nên tôi biết hôm nay phải nâng mức lên, và tôi nghĩ tôi đã làm được." Thắng cả hai trận, nhưng anh chỉ chấm một trận là đạt, vì thước đo vẫn là có ra được bài của mình hay không. Ngay sau trận thắng trắng, việc anh nêu là đi tập tiếp: "Tôi vẫn muốn dành thời gian tập, nhất là cú phá, vì từ đây trận nào cũng khó hơn."'},
    ]},
  {key:'psy_pro_jaysonshaw', tag:'Cơ thủ', title:'Jayson Shaw: sức chịu áp lực là trạng thái, không phải tính cách, hồ sơ từ 25 video/bài phỏng vấn',
    intro:'Rút từ 23 video phỏng vấn và 02 bài báo về Jayson Shaw (Scotland, "Eagle Eye", hạng 12 thế giới, vô địch US Open 2017, hai lần được chọn là cơ thủ xuất sắc nhất (MVP) Mosconi Cup, kỷ lục 714 và 832 bi liên tiếp), trải từ 2008 tới cuối 2025. Hiếm có cơ thủ đỉnh cao nào kể lại trọn vẹn một lần sụp đổ tâm lý như anh, từ lúc ý nghĩ nghi ngờ len vào giữa trận cho tới lúc dựng lại được.',
    body:[
      {h:'Anh đặt điều kiện thắng ở cái đầu', p:'Câu gọn nhất của cả hồ sơ, nói trước European Open 2022: "Tôi thấy nếu tôi sẵn sàng về mặt tinh thần thì tôi rất khó bị đánh bại. Mấy giải vừa rồi tôi thật sự không có mặt ở đó về mặt tinh thần." Điều kiện anh đặt ra là tinh thần, không phải khối lượng tập: cùng buổi đó anh khai đang tập tám tới chín tiếng mỗi ngày. Câu ấy đọc theo chiều ngược lại cũng đúng, và anh đã sống qua chiều đó.'},
      {h:'Ý nghĩ nghi ngờ len vào giữa trận, kể từng bước', p:'Về quãng 2021-2022, anh mô tả chính xác cái triệu chứng mà người tập nào cũng gặp: "Tôi vào trận rồi nghĩ những chuyện quái gở kiểu ‘chắc mình thua trận này mất, mình sẽ trượt quả này’. Sự tự tin biến mất hoàn toàn." Trước đó còn một dấu hiệu sớm hơn và nguy hiểm hơn, là mất cảm giác với chính môn mình yêu: "Đi thi đấu mà tôi không quan tâm. Thứ đáng lẽ tôi phải yêu, mà tôi chẳng còn cảm xúc nào với nó. Nên tôi cứ đi qua các động tác cho xong." Anh kết lại: "Có rất nhiều thứ về mặt tinh thần đủ sức đánh gãy anh. Nó suýt đánh gãy tôi thật sự."'},
      {h:'Đường ra bắt đầu ở phòng tập thể lực', p:'Shaw hồi phục theo một thứ tự đáng chép lại: sửa cơ thể và cắt nguồn nhiễu trước, không tăng giờ tập bi-a. "Tôi phải bắt đầu tập thể lực. Không lên mạng xã hội, tránh xa hết mấy thứ đó. Chỉ tập trung vào những người quanh mình." Ba tuần anh giảm khoảng 9 cân. Nguyên tắc chống trượt của anh nhắm đúng vào từng ngày cụ thể: "Đừng có kiểu ‘thôi hôm nay nghỉ, mai đi’, cái đó chỉ dẫn tới mai cũng không đi, rồi một tuần sau tôi lại ăn bậy và lại rơi vào chỗ tệ hại."'},
      {h:'Thứ quyết định trận đấu là tốc độ buông một sai lầm, đo bằng số ván', p:'Từ năm 2017 anh đã chỉ đúng vào nguyên nhân thua thật sự của mình: "Có lúc tôi thua là do chính cái đầu mình: không xử lý sai lầm đủ nhanh, và để nó ảnh hưởng suốt hai ba ván." Hai ba ván là đơn vị rất cụ thể, và cũng là khoảng đủ để quyết định một trận đấu. Thay đổi lớn nhất anh tự nhận là rút ngắn khoảng đó: "Trước đây nó đeo bám tôi cả tuần, có khi hai tuần. Giờ thì tôi buông rất nhanh." Anh cũng phân loại: có kiểu thua lành, và có kiểu thua mà ngồi xem tiếp cũng thấy khó chịu.'},
      {h:'Ngồi xem chịu áp lực nặng hơn đứng đánh', p:'Quan sát tinh nhất của Shaw đến từ lần anh ngồi khán đài xem Mosconi Cup trước khi được chọn vào đội: "Tôi thấy áp lực khi ngồi xem còn nặng hơn lúc đứng trong sàn đấu. Mỗi cú đánh là tay tôi lại toát mồ hôi. Khi anh ở trong đó, anh kiểm soát được. Còn ngồi xem thì anh chẳng kiểm soát được gì." Đứng đánh trước 2.000 người gào thét mà lại dễ chịu hơn ngồi lẫn trong đám 2.000 người đó. Từ hai vế anh đặt cạnh nhau, người lập hồ sơ suy ra: áp lực tỉ lệ nghịch với quyền kiểm soát, còn độ lớn của khoảnh khắc thì không quyết định.'},
      {h:'Hưng phấn phải quản được', p:'Shaw nổi tiếng vì la hét ăn mừng, nhưng chính anh xếp mức hưng phấn quá đà vào diện lỗi cần sửa: "Mấy kỳ Mosconi đầu tiên tôi hưng phấn hơi quá đà mà lại không quản được nó. Vừa hưng phấn vừa quản được lối chơi là chuyện làm được. Còn tôi hồi đó bị cuốn theo đám đông, không giữ được cân bằng." Từ anh dùng cho trạng thái đúng là "cân bằng", không phải "máu lửa". Chép lại phần biểu diễn mà bỏ mất chữ cân bằng là chỉ chép được phần vô hại.'},
      {h:'Tự tin hay ngạo mạn: tiêu chí là có làm được hay không', p:'Bị gọi là ngạo mạn suốt sự nghiệp, anh phân định bằng một tiêu chí dùng lại được: "Anh có thể là tay cơ xuất sắc, nhưng tôi không sợ anh. Tôi mười hai tuổi, anh ba mươi, với tôi chẳng khác gì. Trong đầu tôi, tôi biết mình đủ tài để thắng anh." Rồi phần tự ràng buộc: "Chắc mình đã chẳng nói nhiều đến thế nếu không làm được. Vì tôi không muốn ra đó phát ngôn rồi bước vào đánh và thua." Đứng sau lời tuyên bố là tám chín tiếng tập mỗi ngày và những buổi tập chán nhất: có giai đoạn anh chỉ đẩy bi chạm băng và đánh thủ (safety) hàng giờ, gần như không nhắm lỗ cú nào.'},
    ]},
  {key:'psy_pro_ouschan', tag:'Cơ thủ', title:'Albin Ouschan: bộ công cụ dùng lúc ngồi chờ, hồ sơ từ 15 video/bài phỏng vấn',
    intro:'Rút từ 15 nguồn công khai về Albin Ouschan (Áo, vô địch thế giới 9 bi 2016 và 2021, vô địch thế giới 8 bi 2025), trải từ 2017 tới 11/2025, gồm bốn podcast dài tiếng Anh, một bản tự bình luận trận chung kết của chính anh và các bài báo có trích dẫn trực tiếp. Người mang biệt danh Smooth Operator lại tự kể rằng mình run tay tới mức quên cách thở, và bù lại bằng một bộ thao tác nhỏ, cụ thể, đặt hết vào lúc ngồi chờ trên ghế.',
    body:[
      {h:'Tâm lý được xử lý lúc ngồi chờ trên ghế', p:'Được hỏi khuyên gì cho người chơi đang vấp về tâm lý, Ouschan rào trước rồi mới đưa công cụ: "Không phải thứ gì như kỹ thuật thở cũng làm dịu được mọi người, nó không giống nhau với mỗi người. Nhưng tôi đọc rất nhiều sách của các vận động viên môn khác về các kiểu thở, và nó hợp với tôi lắm. Một cái tên là 5-5-7: hít vào 5 giây, thở ra 5 giây, rồi nín 7 giây, xong lặp lại." Liều lượng và chỗ dùng anh nói rõ: "Tôi làm ba, bốn lượt khi gặp tình huống rất hóc búa" và "tất nhiên rồi, tôi làm nó khi đang ngồi trong ghế là chính". Điều kiện đi kèm dễ bị bỏ qua nhất: "Nếu anh gặp đúng tình huống đó 10, 15, 20 lần, anh sẽ biết cơ thể mình phản ứng ra sao. Và rồi anh phải tìm đúng công cụ để đối phó với nó." Nhận diện phản ứng trước, chọn công cụ sau.'},
      {h:'Một câu tự nhủ cố định để cắt chuỗi hỏng, kể lại giống nhau sau bốn năm', p:'Chung kết thế giới 2021, đang dẫn thì trượt bi 6 ở tỷ số 7-7 và bị Omar Al Shaheen bứt lên. Bản kể ngay sau giải: "Tôi nhìn thẳng xuống sàn khoảng ba tới năm phút... rồi tôi tự nhủ: được, Omar, mày đang ở mốc chín, nhưng đó là ván cuối của mày. Từ thời điểm đó anh ta không ghi thêm được bi nào." Bốn năm rưỡi sau, ở một podcast khác, anh kể gần như trùng khớp: "Cú trượt đó đẩy tôi vào một chỗ rất tối... rồi tôi ngồi trong ghế tự nhủ: được rồi, đó là ván cuối của mày." Ba nét đáng chép: một câu ngắn, dứt khoát, nhắm vào đối thủ, không phải lời động viên bản thân; nói lúc ngồi chờ trên ghế; và đi kèm một hành động cắt thị giác là nhìn xuống sàn.'},
      {h:'Mức run không dự báo được chất lượng chơi', p:'Quan sát của anh trái với giả định phổ biến nhất: "Đôi khi nó thật điên rồ, vì có lúc tôi thấy cực kỳ căng thẳng mà lại đánh hoàn hảo, có lúc tôi cũng cực kỳ căng thẳng nhưng cú nào tay cũng giật. Anh không phải lúc nào cũng làm chủ được cơ thể mình." Về bi 8 quyết định chức vô địch thế giới 2025: "Tôi run kinh khủng. Tôi không biết thở sao cho đúng nữa và cũng không biết khi nào thì nên đánh." Anh không đổ cho độ khó của cú đó; nguyên nhân anh chỉ đích danh là hai ván trước đã có thể kết thúc mà không kết thúc được: "Chính vì thế tôi tự chất thêm áp lực lên mình."'},
      {h:'Tự tin là kết luận rút từ số lần lặp', p:'Câu chốt của anh khi được hỏi lời khuyên cho người nghiệp dư không nói gì về cảm xúc: "Cuối cùng thì anh phải có niềm tin vào chính mình. Hãy tự tin, bởi vì anh đã làm cú đó cả nghìn lần trong lúc tập. Anh đã làm nó cả nghìn lần trong các giải đấu rồi." Chiều ngược lại cũng do anh nói ra, về giải 8 bi 2025, môn anh gần như không tập: "Tôi lạc lối ngay trên bàn. Tôi lập một kế hoạch sau cú phá, đánh được hai bi thì nhận ra kế hoạch đó không ổn, thôi làm kế hoạch khác, rồi lại hai bi nữa là hỏng tiếp." Thứ kéo anh về trạng thái quen thuộc trong tuần đó cũng là số ván đã đánh, không phải ý chí.'},
      {h:'Đặt mốc thấp hơn khả năng để tháo áp lực, cùng một cách ở ba giải', p:'Về chức vô địch thế giới đầu tiên năm 2016: "Tôi không hồi hộp mấy, vì tôi đã đạt mục tiêu của mình rồi. Mục tiêu của tôi vốn chỉ là: có lẽ vào bán kết hay tứ kết. Nên khi đã đạt mục tiêu rồi thì tôi không còn hồi hộp nữa, và đó là một điểm rất mạnh trong lối chơi của tôi." Trước giải thế giới 2022 anh nói "mục tiêu đầu tiên của tôi có lẽ là vào Top 16, và từ đó trở đi thì chuyện gì cũng có thể xảy ra"; ở giải 8 bi 2023 là "mục tiêu chính của tôi có lẽ là vào tới vòng 32". Thứ anh nhắm là một mốc vừa tầm, chưa phải chức vô địch; phần còn lại anh chơi ở trạng thái không còn gì để mất.'},
      {h:'Cái công tắc: trông như đã bỏ cuộc trên ghế, vẫn trăm phần trăm khi về bàn', p:'Bị chọc rằng anh nổi tiếng hay tụt tinh thần thấy rõ, Ouschan không chối: "Kể cả khi anh nhìn tôi ngồi trong ghế và thấy như tôi chẳng buồn quan tâm nữa, chỉ muốn về nhà thôi, tôi vẫn dốc trăm phần trăm ngay khi quay lại bàn. Nó như một cái công tắc tôi bật hoặc tắt được, ngay khi đối thủ mắc lỗi. Và tất nhiên không phải lúc nào cũng chạy." Bằng chứng: chung kết Championship League Pool 2022, bị Joshua Filler dẫn 4-0 trong trận chạm 7, "tôi đã nghĩ chắc chắn mình sẽ bị thua trắng, một trăm phần trăm", rồi anh thắng. Lúc ngồi chờ, anh vẫn làm việc: "tôi đang chuẩn bị cho cú phá kế tiếp của mình để lấy lại tập trung, vì trận đấu vẫn chưa xong".'},
      {h:'Đám đông thù địch là thứ phải sống sót qua, và anh dám tự rút', p:'Khác hẳn Joshua Filler, Ouschan mô tả đám đông chống mình như một cú sốc thể chất. Về trận gặp Earl Strickland ở Mosconi Cup 2022 tại Las Vegas: "Đột nhiên anh bước xuống cầu thang và cảm giác như vừa bị sét đánh... Mười, mười lăm phút đầu tôi không biết phải làm gì, không nhìn ra các thế bi, không nhìn ra đường dọn bàn nào cả." Hiếm ai làm như anh: tự báo mình đang bị ảnh hưởng rồi nhường suất thi đấu ngày cuối cho Filler: "Họ đã vào được trong đầu tôi một chút... Tôi nói: tôi sẵn sàng, nhưng tôi muốn thắng. Tôi không quan tâm danh hiệu cơ thủ xuất sắc nhất." Ở chỗ khác anh cũng mô tả cơ chế méo tri giác dưới áp lực: "Anh thấy mấy cái lỗ bốn inch còn nhỏ hơn nữa, ai cũng sợ và các lỗ càng co lại."'},
    ]},
  {key:'psy_pro_szewczyk', tag:'Cơ thủ', title:'Wojciech Szewczyk: hạ biên độ cảm xúc xuống gần bằng không, hồ sơ từ 6 video/bài phỏng vấn',
    intro:'Rút từ 6 nguồn công khai về Wojciech Szewczyk (Ba Lan, vô địch thế giới 10 bi 2022, chung kết UK Open 2026), trải từ 08/2021 tới 05/2026, gồm một podcast 66 phút, một phỏng vấn có phụ đề người làm, một bài phỏng vấn độc quyền và ba bản tin có trích dẫn trực tiếp. Người khác dâng cảm xúc lên để lấy đà, còn anh ghì nó xuống gần bằng không, và cắt phản ứng với thất bại để cắt áp lực cho lần sau.',
    body:[
      {h:'Cú đánh lấy chức vô địch thế giới: "cố để không cảm thấy gì cả"', p:'Bi 10 cuối cùng của chung kết thế giới 2022, sau khi đã đánh trận chạm 10 thứ tư trong ngày, anh mô tả đúng thao tác trong đầu: "Tôi đã cố để không cảm thấy gì cả, bởi một khi anh bắt đầu cảm thấy ở khoảnh khắc kiểu đó, anh rất dễ bị cảm xúc nhấn chìm. Tôi chỉ muốn giữ cánh tay đi thẳng, đánh cú đó, cho bi vào lỗ, rồi mới ăn mừng." Cảm xúc chỉ bị hoãn lại tới lúc bi đã nằm trong lỗ. Độ dễ của cú đánh cũng không làm anh nhẹ đi: "Áp lực rất lớn, bởi quả 10 đó cực dễ, nhưng cú nào cũng có thể trượt."'},
      {h:'Phản ứng đẻ ra áp lực', p:'Sau hai trận thua 8-9 làm mất huy chương The World Games 2025, anh rút ra công thức gọn nhất của mình: "Một khi anh đã thua một trận thì chuyện đó xong rồi, nhưng phản ứng của anh thì có thể nhào nặn những gì sắp tới. Nếu anh không phản ứng thái quá với việc thua, thì áp lực sẽ ít đi." Người ta thường nghĩ áp lực có trước nên mới bùng nổ khi thua; anh đảo lại thứ tự. Chỗ cần can thiệp vì thế là hành vi: bớt làm ầm lên sau trận thua, vì hành vi thì điều khiển được, còn nỗi sợ thì không.'},
      {h:'Buổi khởi động không phải lời tiên tri', p:'Trận buổi sáng gặp Kevin Cheng ở US Open, anh có nguyên một bàn trống 30 phút trước giờ đánh: "Tôi khá hồi hộp, khá lo lắng. Tôi không bỏ nổi một quả bi. Thật lòng là tôi không dọn nổi cái gì cả. Tôi cứ đánh và bi thì đi xa lỗ đến thế, tôi không hiểu chuyện gì đang xảy ra." Rồi vào trận anh dọn liền tám ván. Một buổi khởi động tệ ngay trước giờ đánh không nói được gì về trận sắp tới; coi nó là điềm báo rồi bước vào với niềm tin đã hỏng sẵn mới là chỗ mất trận thật.'},
      {h:'Trạng thái đỉnh cao là tự tin cộng bình tĩnh', p:'Màn trình diễn hay nhất đời anh, theo lời anh, là một giải nhỏ ở Ba Lan năm 2018, không phải chức vô địch thế giới: anh làm 11 loạt mở-và-dọn-bàn liên tiếp và tỷ số sát nhất cả giải là 9-4. Anh gọi tên cảm giác ấy là "một cảm giác tự hào về chính mình, cộng với sự tự tin cực độ và sự bình tĩnh, hai thứ lại đi cùng nhau. Một vận động viên thật sự yêu chính thứ này." Người tập hay lấy hưng phấn làm dấu hiệu phong độ rồi bắn tung mọi cú. Theo anh, dấu hiệu đúng là niềm tin cao trong lúc nhịp vẫn thấp.'},
      {h:'Không biết sợ là trạng thái đạt được', p:'Được hỏi ai là cơ thủ không biết sợ (fearless) nhất, anh chọn David Alcaide và giải thích: "Đôi lúc anh thấy được là ông ấy đang cảm nhận áp lực, nhưng ông ấy chống lại nó đẹp lắm. Lúc ông ấy chiến đấu hết sức bằng cả trái tim, ông ấy trở nên không biết sợ, kiểu như mạnh hơn nỗi sợ của chính mình." Hình mẫu anh chọn là người vẫn để lộ áp lực, không phải người trông lạnh như băng. Theo cách anh mô tả, muốn đạt trạng thái đó thì nỗi sợ phải có mặt trước đã.'},
      {h:'Sáu mươi giải Euro Tour, mười bốn năm, và cách sống với chuỗi suýt-được', p:'Năm 2021, đã ở nhóm đầu thế giới, anh vẫn nói: "Tôi đã đánh khoảng 60 giải Euro Tour trong đời rồi, mà vẫn chưa thắng nổi một giải nào" và "bao nhiêu lần đau lòng, bao nhiêu trận thua ở ván quyết định trong những trận lớn". Anh dựng một khung ý nghĩa để sống với chuỗi đó: "Cảm giác như tôi đang đi từng bước nhỏ, có lẽ tới cuối thì nó sẽ ngon hơn." Anh thắng Euro Tour đầu tiên tháng 3/2026, ở tuổi 31. Câu nói ngay sau trận nhắc tới thứ vừa được gỡ ra, chưa nói gì về niềm vui: "Giờ áp lực đã hết rồi."'},
      {h:'Tự học không thầy, và câu nói về việc không có ai để nói dối', p:'Ba Lan không có huấn luyện viên chuyên nghiệp, nên từ 15 tuổi anh tự đi tìm hiểu: "Tôi khá phân tích về trò này, nên tôi thích soi mọi yếu tố mà mình soi được, cả mặt tâm lý lẫn mặt kỹ thuật." Anh cộng giờ trên bàn với hai ba tiếng làm việc ngoài bàn mỗi ngày thành khoảng tám tiếng, rồi chốt: "Đó là thứ lao động rất căng, bởi vì không có ai để mà nói dối cả. Anh không có sếp. Nếu anh làm việc tử tế, anh biết. Nếu anh làm dở, anh cũng biết." Anh cũng không giấu chỗ thiếu: "Có lẽ đây cũng là thứ tôi đã thiếu trong sự nghiệp, kiểu như một ê-kíp hỗ trợ mình, một huấn luyện viên."'},
    ]},
  {key:'psy_pro_wiktorzielinski', tag:'Cơ thủ', title:'Wiktor Zieliński: người tự nhận điểm yếu lớn nhất là cái đầu, rồi dựng hàng rào quanh nó, hồ sơ từ 7 video/bài phỏng vấn',
    intro:'Rút từ 03 phỏng vấn video, 02 bài báo phỏng vấn và 02 tuyên bố tự viết của Wiktor "The WiZ" Zieliński (Ba Lan, vô địch Euro Tour trẻ nhất lịch sử năm 16 tuổi, từng số 1 thế giới WPA, hạng 15 FargoRate), trải từ 02/2022 tới 09/2025. Anh khai thẳng phần tâm lý là chỗ hỏng của mình và thừa nhận không biết cách tập nó, nên chọn cắt bớt những thứ sinh ra áp lực.',
    body:[
      {h:'Tự khai điểm yếu lớn nhất là cái đầu, và không biết cách tập nó', p:'Đang là người vừa vô địch hai chặng Euro Tour liên tiếp, anh nói: "Thành thật mà nói vấn đề lớn nhất của tôi vẫn là cái đầu, vì với tôi chịu áp lực là chuyện khó. Trong quá khứ tôi đã sụp dưới áp lực rất nhiều lần." Bị hỏi mỗi lần sụp thì học được gì để lần sau khá hơn, anh đáp: "Thành thật là tôi không biết trả lời sao. Với tôi phần đó khó tập lắm, tôi khó hình dung nổi làm sao cải thiện nó. Tôi cho đó là phần khó nhất của môn này." Ba năm sau, khi đã lên số 1 thế giới, anh vẫn chưa có bài tập nào, chỉ có một quy tắc tránh: "Tôi luôn mong vào được các vòng cuối, nhưng tôi không muốn tự đặt áp lực nào lên mình, vì như thế không tốt cho cái đầu."'},
      {h:'Xoá cú hỏng và xoá cả cú ăn may của đối thủ, theo cùng một tiêu chí', p:'Thứ phá hoại theo anh mô tả là cú hỏng còn nằm lại trong đầu: "Anh nghĩ về quả hỏng ở ván đầu, trong khi anh đã sang ván bảy rồi mà vẫn đang nghĩ \'sao mình lại hỏng quả 8 đó\'. Nó tác động vào đầu anh và anh không tập trung được." Với cú đối thủ ăn may, anh dùng đúng thước đo ấy: "Ván đó là của nó, không phải của mình. Tôi đã đánh một quả thủ hoàn hảo mà nó vẫn thắng ván, tôi không tác động được." Ranh giới nằm ở chỗ còn tác động được nữa hay không; đáng hay không đáng thì anh không xét.'},
      {h:'Tay sẽ run, việc cần làm là dời khung cảnh', p:'Về loạt bi quyết định trên bàn truyền hình: "Đến các vòng sau thì chắc chắn tay anh sẽ run, mà tay run thì đánh một quả xa vào lỗ không dễ chút nào. Nhưng thứ tôi cố làm là bước vào bàn với vẻ tự tin, đừng sợ cú này, nó là cú đơn giản thôi. Cứ tưởng tượng là anh đang ở câu lạc bộ của mình và đang tập cú đó. Cứ đánh y như lúc tập." Anh coi run tay là mặc định, không phải sự cố, và cả hai thao tác của anh đều nằm trong đầu: hạ độ khó của cú đánh, rồi dời bối cảnh về buổi tập.'},
      {h:'Áp lực được đo bằng số cơ hội còn lại', p:'Hỏi sân khấu lớn có phải loại áp lực khác không, anh trả lời bằng số học: "Một năm có sáu chặng Euro Tour, mà chỉ có một US Open. Nên anh có sáu cơ hội vô địch Euro Tour trong một năm, còn US Open thì chỉ một cơ hội, vì thế áp lực lớn hơn nhiều." Ba tuần sau, so chung kết ở Las Vegas với chung kết Euro Tour, anh chọn Las Vegas nặng hơn vì đó là lần đầu. Áp lực của anh tỷ lệ với độ hiếm của cơ hội và độ mới của tình huống, không dính tới đối thủ, cũng không dính tới tiền.'},
      {h:'Hai lần đầu óc bận chuyện ngoài bàn, hai lần vô địch', p:'Tháng 2/2022, bạn gái người Ukraine đang tìm đường rời Ukraine giữa chiến sự, anh thua trận đầu rồi thắng một mạch tới cúp: "Rốt cuộc chẳng có áp lực nào cả, vì đầu tôi để ở nơi khác, ở Ukraine." Tháng 3/2022, phòng khách sạn bị đột nhập, ví bị lấy sạch, ba ngày sau anh vô địch giải 192 cơ thủ: "Tôi chỉ cố tập trung vào trận đấu, gần như không cảm xúc gì, vì đầu tôi để ở nơi khác, chắc là tôi bị sốc. Tôi vẫn muốn thắng, nhưng không có cái áp lực lớn đó đè lên tôi." Không ai đi tìm biến cố để đánh hay hơn, nhưng hai ca này chỉ đúng chỗ đau: thứ phá anh là giá trị anh gán cho trận đấu.'},
      {h:'Tập một mình trong im lặng, và đó là bước nhảy lớn nhất của anh', p:'"Tôi đã thay đổi cả hệ thống tập. Tôi bắt đầu tập một mình nhiều hơn từ khi dịch Covid nổ ra. Trước kia tôi chủ yếu chỉ đánh vài séc với bạn bè, còn giờ thì gần như lần nào tôi cũng cố tập một mình." Trên podcast anh nói kỹ hơn: tập thì không bật nhạc, muốn yên tĩnh tuyệt đối; nhưng vào giải thì "tôi thích đánh trước khán giả, có cảm xúc, chính thứ đó thúc tôi bung ra trận hay nhất". Buổi tập im lặng ấy là nơi anh tưởng tượng mình quay về ở cú đánh nặng nhất của giải, như anh kể về loạt bi quyết định ở trên.'},
      {h:'Giấc mơ cố định 15 năm, mốc thời gian thì cố ý bỏ trống', p:'Với báo: "Giấc mơ vô địch thế giới có trong tôi từ năm mười tuổi, và chắc chắn tôi sẽ không ngừng chơi bi-a cho tới khi làm được điều đó." Ở tầng ngắn hạn thì ngược lại: "Tôi không đặt mốc thời gian nào cho việc vô địch giải nào cả. Bây giờ tôi không có mục tiêu nào hết, chỉ chơi trận của mình rồi xem chuyện gì xảy ra." Cùng cách đó, anh từ chối nhận mình là cơ thủ Ba Lan hay nhất: "Việc xác định ai giỏi nhất không phải việc của tôi." Quy tắc này hiện ra trọn vẹn trong tuyên bố năm 2025 của anh: "Kết quả ra sao cũng được. Nhưng như mọi khi, tôi sẽ dốc 100%."'},
    ]},
  {key:'psy_pro_antonraga', tag:'Cơ thủ', title:'Anton Raga: điểm tựa đặt ngoài bàn bi-a, và một lỗi nhịp độ sống mười năm, hồ sơ từ 6 video/bài phỏng vấn', who:'Anton Raga',
    intro:'Rút từ 6 nguồn công khai về Anton "The Dragon" Raga (Philippines, á quân China Open 2019, á quân European Open 2023, hạng 16 FargoRate), trải từ 2013 tới 2025: hai video phỏng vấn của hãng vải bàn CPBA năm 2021 có bản dịch tiếng Anh dựng sẵn trong khung hình, ba bài SunStar Cebu các năm 2013, 2015 và 2025, cùng hai bài quan sát của trang 77.billiards. Anh gần như không có bộ công cụ tâm lý nào, đặt toàn bộ điểm tựa vào người thân ở ngoài phòng đấu, và mang một lỗi nhịp độ bị gọi tên từ năm 15 tuổi mà mười năm sau vẫn còn nguyên.',
    body:[
      {h:'Áp lực là đối thủ phải đánh lại, và cả bộ công cụ chỉ có hai động tác', p:'Được hỏi thẳng cách xử lý áp lực, Raga trả lời đúng một câu: "Tôi chống lại áp lực của mình bằng cách cố thả lỏng và tập trung vào mục tiêu." Động từ anh chọn là chống lại, tức xếp áp lực vào loại đối thủ; Joshua Filler coi hồi hộp là động lực, còn Albin Ouschan coi nó là phản ứng cơ thể cần công cụ riêng để dập. Trong cả 24 câu hỏi của buổi phỏng vấn không có một kỹ thuật thở, một câu tự nhủ hay một quy trình trước cú đánh nào được nêu ra. Bộ công cụ mỏng tới mức gần như không có gì để hỏng; đó vừa là sức bền vừa là chỗ hở của anh.'},
      {h:'Hỏi điểm mạnh trong trận, đáp bằng tên vợ con', p:'Câu hỏi là điểm mạnh của anh bên trong trận đấu, chỗ cơ thủ thường kể ra cú phá hay khả năng dọn bàn. Raga đáp: "Gia đình tôi và con tôi. Lúc nào đánh tôi cũng nghĩ tới con." Điểm tựa của anh không nằm ở thứ gì thuộc về bàn bi-a, cũng không nằm ở chính mình. Ghép với câu ở trên thì ra một cơ chế hoàn chỉnh: thả lỏng để hạ mức kích thích, rồi kéo chú ý về một hình ảnh đủ nặng để nó khỏi trôi sang tỷ số. Ở buổi hỏi nhanh cùng ngày, được hỏi anh giỏi gì ngoài bi-a, câu trả lời cũng là "chăm con cho tốt".'},
      {h:'Xử lý thua: chấp nhận, giữ mình cứng, rồi tin phần thắng chỉ đang tới muộn', p:'Được hỏi làm cơ thủ thì học được gì, phản xạ đầu tiên của Raga là hạ thấp chính mình rồi mới nói nội dung: "Học được gì à, chẳng nhiều nhặn gì. Chỉ là nếu thua thì phải chấp nhận. Cứ vững vàng thôi. Hôm nay thua thì rồi khoảnh khắc chiến thắng cũng sẽ tới." Cấu trúc gồm ba nhịp: chấp nhận, giữ cứng, tin vào độ trễ; không nhịp nào là tìm nguyên nhân hay xem lại băng hình. Kiểu chịu đựng bền bỉ này giữ người ta khỏi sụp sau trận thua đau, nhưng tự nó không sinh ra bản sửa lỗi.'},
      {h:'Lỗi nhịp độ bị gọi tên năm 2013, mười năm sau vẫn còn nguyên', p:'Chỉ ở chỗ này mới có người trong nghề chẩn thẳng vào tâm lý thi đấu của Raga. Năm 2013, Roberto "Superman" Gomez khen cậu bé 15 tuổi có đủ tài để thành vô địch thế giới, rồi nói ngay chỗ hỏng: "Chỉ hơi nôn nóng thôi, nó muốn kết thúc ván đấu ngay lập tức. Và đôi khi nó không nghĩ hết nước cho cú đánh của mình. Tôi đã bảo nó đừng vội ở các cú đánh." Mười năm sau, trang 77.billiards tả Raga ở chung kết European Open 2023: "Anh đi rất nhanh, với vô số động tác nhỏ và cuống, có lẽ để che đi sự hồi hộp anh đang cảm thấy, dù nét mặt vẫn điềm nhiên." Hai lời mô tả cách nhau một thập kỷ, từ hai người không liên quan, chỉ vào đúng một chỗ.'},
      {h:'Thắng thì gọi là ăn may, và lời đầu tiên sau chức vô địch là tên người khác', p:'Năm 2015, 17 tuổi, vừa đoạt chức vô địch thứ hai trong hai tuần, Raga nói về trận chung kết: "Ăn may thôi. Bungay cũng khó đấu lắm. Cú đưa cơ của anh ấy rất tốt, đánh thủ cũng tốt. Tôi chỉ ăn may thật đấy." Bốn câu, hai câu đầu cuối đều là chữ ăn may, ở giữa là lời khen người anh vừa đánh bại. Mười năm sau, vô địch SBA Philippine Open 2025, câu anh nói là: "Tôi muốn dâng chiến thắng này cho gia đình tôi, bạn bè tôi, những người ủng hộ tôi, và Chúa." Lại một câu không có chỗ nào dành cho chính mình. Nét này chặn được đường dẫn từ thắng lợi tới tự mãn, nhưng người quy chiến thắng cho vận may thì cũng không tích lại được vốn tự tin từ chính những trận đã thắng.'},
      {h:'Phần chuẩn bị được canh chặt lại nằm hết ở thân thể', p:'Trước giải anh chuẩn bị thế nào: "Tôi luôn tập một tháng trước giải." Trước trận anh tránh gì, câu trả lời gọn bốn chữ: "Đổ bệnh và thức khuya." Ở buổi hỏi nhanh, anh khai tập 07 tiếng mỗi ngày và giờ tập tốt nhất là buổi chiều. Toàn bộ phần chuẩn bị của Raga là chuẩn bị vật lý (số giờ trên bàn, giấc ngủ, sức khoẻ), không có mục chuẩn bị tinh thần nào, cũng không có mục nào canh nhịp độ. Thứ gì anh được dạy thì anh canh chặt, thứ gì không ai dạy thì để trống.'},
      {h:'Chưa từng định làm cơ thủ, và thang đo thành công là chiếc xe', p:'Được hỏi có muốn trở thành cơ thủ không, chữ đầu tiên là "Không": "cạnh nhà tôi có một chỗ chơi bi-a, vì thế mà tôi chơi. Một chuyện có thật về tôi là tôi phải đứng lên ghế mới chơi được." Anh bắt đầu năm 09 tuổi, nhỏ tới mức không với tới mặt bàn, và người dạy anh là "tất cả mọi người". Năm 15 tuổi anh nói dồn hết vào bi-a chính vì không được đi học. Đường vào nghề không có bước chọn nào, nên thang đo cũng đi theo: hỏi dựa vào đâu để nói mình đã thành công, anh đáp "từ giải China Open, tôi mua được xe, tôi có đầu tư. Dù hiện giờ tôi chưa có nhà"; hỏi sẽ chơi tới bao giờ, anh đáp "chừng nào thân thể và mắt tôi còn được". Không một danh hiệu nào được nêu làm đích trong cả buổi phỏng vấn.'},
    ]},
  {key:'psy_pro_kaci', tag:'Cơ thủ', title:'Eklent Kaçi: người tự lực tuyệt đối, không thầy và không huấn luyện viên tâm lý, hồ sơ từ 11 video/bài phỏng vấn',
    intro:'Rút từ 02 phỏng vấn video (podcast Doggin\' It 34 phút và chương trình Off The Rail của Matchroom), 07 bài báo có trích dẫn trực tiếp (WPA, Matchroom/World Nineball Tour, Sky Sports) và 02 tuyên bố Kaçi tự viết công khai, trải từ 11/2019 tới 03/2026. Anh chưa từng có huấn luyện viên kỹ thuật lẫn huấn luyện viên tâm lý, tập một mình và đi thi đấu một mình gần mười năm, và toàn bộ cách anh xử lý áp lực mọc ra từ đúng cái nền đó.',
    body:[
      {h:'Không thầy, không huấn luyện viên tâm lý, và anh nói thẳng ra', p:'Bị hỏi thẳng về chuyện có người kèm cặp hay không, Kaçi trả lời: "Cả đời tôi chưa từng có huấn luyện viên. Cả đời tôi chưa từng có huấn luyện viên tâm lý. Chỉ có mình tôi thôi. Hồi bé mà có ai đến bảo \'này, để tao chỉ mày cú này\' thì tôi sẽ nói: thôi, để tự tôi tìm ra." Sự chai lì ấy do hoàn cảnh rèn ra, ý chí không phải nguồn gốc: "Chẳng có mấy cơ thủ Albania đi đánh khắp thế giới. Suốt tám chín năm nay tôi đi khắp nơi, quen đánh ở mọi chỗ mà không có ai đứng sau lưng, không có ai theo dõi hay cổ vũ mình. Nên có người ủng hộ hay không, với tôi cũng vậy. Kể cả khi có bạn bè ngồi phía sau, thứ duy nhất tôi thực sự nhìn thấy là cái bàn bi-a."'},
      {h:'Tự tin là điều kiện để lên đường', p:'Năm 2021, khi mới vào bán kết World Pool Masters, anh nói câu gọn nhất về nét này: "Nếu tôi không nghĩ mình đi được tới cùng thì tôi đã chẳng đến đây." Năm năm sau, ở Premier League Pool 2026, vẫn đúng khuôn ấy: "Tôi tin vào lối đánh của mình và tôi biết mình đủ sức vô địch giải này." Ngay sau danh hiệu đơn đầu tiên ở đấu trường Matchroom, anh nói về vị thế, không nói về cảm xúc: "Tôi cảm thấy từ giờ tôi sẽ là một vấn đề lớn hơn ở các giải Matchroom." Ba câu cách nhau năm năm, cùng một hình dạng: sự tự tin được khai trước trận, làm điều kiện tham dự.'},
      {h:'Đối thủ bị loại khỏi phương trình, nhưng chỉ theo một chiều', p:'Về việc hạ đối thủ lớn: "Nếu anh thấy mình đang đúng phong độ thì anh chẳng bận tâm đối thủ là ai. Anh chỉ tập trung đánh cho đúng, và nếu đánh đúng lối của mình thì chẳng có gì hỏng được." Nói về Sánchez Ruiz, người đã dẫn anh 5-1 ở chung kết thế giới: "Nó có thắng liên tục mười năm thì nếu tôi được gặp nó tôi chỉ mạnh thêm thôi. Chuyện đó chỉ đẩy tôi tập trung hơn." Cùng buổi phỏng vấn anh thừa nhận chiều ngược lại: gặp người chưa vô địch giải lớn nào và đã bị bỏ xa thì "tôi cố chơi cho vui một chút". Đối thủ không đẩy anh xuống được, chỉ có thể khiến anh lơi ra.'},
      {h:'Bị dẫn 1-5 ở chung kết thế giới, câu lệnh duy nhất là \'cứ đánh tiếp\'', p:'Chung kết World 10-Ball 2023, Kaçi bị dẫn 1-5 rồi thắng 09 trong 11 ván cuối. Ngay sau trận: "Tôi có làm gì sai đâu. Tôi tự nhủ: \'cứ đánh tiếp thôi\'. Tôi cố giữ tập trung vì đây là chung kết thế giới, đâu phải lúc nào cũng được đứng ở chỗ này. Tôi chỉ chờ cơ hội của mình." Ba tháng sau anh thêm vế mà ít cơ thủ chịu nói: "Mọi thứ đã có thể hỏng hết. Và tôi cũng may là có mấy cú ăn may đó, bởi không phải cú thủ nào cũng là cú chắc ăn." Hai mệnh đề đứng cạnh nhau mà không triệt tiêu nhau: không làm gì sai, và có may.'},
      {h:'Đổi bên phá: cắt trạng thái lái tự động bằng một biến vật lý nhỏ', p:'Ở chung kết UK Open 2023 anh đổi bên phá dù đang phá rất tốt, và lý do anh đưa ra không thuộc về hình học: "Có những trận tôi phá ba bốn lần liên tiếp, phá hoàn hảo, rồi tới lần thứ năm thứ sáu thì tôi đánh quá tay. Chỉ cần một góc mới thôi: anh đổi một chút là như thể anh tập trung lại từ đầu, lấy lại tiêu điểm, cam kết lại với cú đánh. Nó cũng là chuyện tâm lý nữa." Quyết định trông như chiến thuật này thực chất là quy trình chống trôi tập trung: không cần ý chí, chỉ cần đổi một biến nhỏ.'},
      {h:'Ngồi chờ lâu là kẻ thù, và anh dùng nó ngược lại', p:'Bị kéo vào một trận dài lê thê ở UK Open 2023, anh xử lý bằng luật, không ngồi nhẫn nại: "Người ta đánh mỗi cú lâu quá và để tôi ngồi ghế cả tiếng đồng hồ. Tôi yêu cầu bấm giờ và mọi thứ thay đổi." Ngay tối đó anh nêu tiêu chuẩn: "Một tiếng trôi qua mà mới xong sáu bảy ván thì phải yêu cầu bấm giờ chứ." Sau khi vô địch bằng trận thắng Joshua Filler 13-4, anh nói ra đúng cơ chế mình vừa dùng để hạ đối thủ: "Joshua không có nhiều cơ hội, mà ngồi ghế quá lâu thì người ta không thấy thoải mái."'},
      {h:'Tách \'đánh dở\' khỏi \'thua\': hai sổ riêng, ghi thật lạnh', p:'Vừa thắng để vào top 16 UK Open, anh vẫn tự đánh giá: "Tôi may và tôi mừng vì thắng được trận này, bởi mười ván cuối tôi đánh rất tệ." Chiều ngược lại, kể về ba năm ở giải vô địch thế giới 10 bi, anh cho rằng năm về ba mình đánh hay hơn năm vô địch. Cùng lối đó, thất bại thì anh khai ra, không giấu: "Năm ngoái với tôi là thất vọng. Tôi bị loại sớm và chuyện đó cứ ở lại trong tôi. Lần này tôi muốn cho thấy một phiên bản khác của mình." Người ghi lẫn hai sổ sẽ tự mãn sau trận thắng may và tự đập mình sau trận thua đánh tốt.'},
      {h:'Tháng 8/2026: thua sớm mà không đổ cho điều kiện bên ngoài', p:'Hai phát biểu cách nhau năm ngày cho thấy cả hai đầu của con lắc. Ngày 09/08/2026, vào bán kết Florida Open, Kaçi vẫn dùng đúng khuôn tự tin cũ: "Tôi thấy rất khoẻ. Năm nay tôi làm việc thật sự chăm để lấy lại phong độ tốt nhất, và tôi biết mình làm được gì. Đánh với ai cũng không quan trọng. Tôi tin vào lối đánh của mình, và nếu cú phá chạy và tôi vào được vùng của mình thì tôi biết mình đấu được với bất kỳ ai." Ngày 14/08/2026, thua Sun Yi Hsuan 7-10 ngay vòng đầu Arizona Open, anh nói: "Tôi tiếc vì ra sớm quá, nhưng đó là cuộc chơi. Ở thể thức này không ai an toàn cả, và hôm nay tôi phải trả giá. Đó là một hồi chuông cảnh tỉnh. Tôi cần học từ nó và quay lại mạnh hơn." Lần này không có một chữ nào về bi cái, ánh sáng bàn hay nhịp đánh của đối thủ, khác hẳn cách anh truy nguyên nhân ra bên ngoài sau trận thua giải thế giới 2025.'},
      {h:'Chọc phá đối thủ như một công cụ, rồi tự cười vào nó khi thua', p:'US Open 2026, ngày mở màn, Kaçi thua Earl Strickland 8-9 ở ván quyết định. Strickland gây sự ngay tại bàn, Kaçi đáp gọn lỏn rồi sau trận nhận thẳng phần lỗi của mình: "Tôi cho ông ấy mấy ván dễ, bi 9 nằm sẵn miệng lỗ. Ông ấy hôm nay đánh khá hay. Đánh với Earl vui lắm, nhìn ông ấy vẫn còn thi đấu là vui rồi." Trên trang cá nhân, anh tự bóc cả bộ đồ nghề tâm lý của mình: "Tôi đã làm mọi cách để kéo The Pearl ra khỏi lối đánh của ông ấy: nói kháy, đi lại lúc ông ấy đang cúi xuống, uống nước lúc ông ấy đang nghĩ, xin hai lần tạm dừng để phá nhịp. Thế mà vẫn không thắng nổi. Một ông 65 tuổi mà mạnh cỡ đó thì thế nào?" Chỗ đáng học là giọng đùa khi kể: thứ đã dùng mà không thắng được thì chỉ còn là một chi tiết buồn cười, không thành cái cớ. Đó là lần thứ hai liên tiếp trong một tháng anh thua mà không đổ cho điều kiện bên ngoài.'},
    ]},
  {key:'psy_pro_duongquochoang', tag:'Cơ thủ', title:'Dương Quốc Hoàng: hạ kỳ vọng xuống trước rồi mới vào bàn, hồ sơ từ 13 bài phỏng vấn', who:'Dương Quốc Hoàng',
    intro:'Rút từ 13 bài báo có trích dẫn trực tiếp lời Dương Quốc Hoàng "Hoàng Sao" (Việt Nam, hạng 18 thế giới, cơ thủ Việt Nam và châu Á đầu tiên vô địch một giải Major của Matchroom), trải từ 01/2024 tới 08/2026. Anh mô tả mình bằng ngôn ngữ sức bền, không bằng ngôn ngữ tự tin, và hai bước ngoặt lớn nhất sự nghiệp đều đến đúng lúc anh vào giải mà không đặt mục tiêu thành tích.',
    body:[
      {h:'Bước ngoặt đến khi kỳ vọng bị hạ xuống thấp nhất', p:'Giải vô địch thế giới 9 bi 2023 là giải anh loại đương kim vô địch Shane Van Boening 11-10 rồi vào tứ kết. Tâm thế lúc vào giải, do chính anh kể: "Tôi dự giải mà không đặt mục tiêu thứ hạng cao, vì phong độ lúc ấy của tôi không tốt, trong khi đây là giải vô địch thế giới, một sự kiện khổng lồ với rất nhiều đối thủ mạnh." Tâm thế ấy khác buông xuôi, vì cùng câu trả lời anh nói tiếp: "Có căng thẳng đôi chút, nhưng tôi vẫn cố chơi khôn." Kỳ vọng về kết quả hạ xuống, yêu cầu về cách chơi giữ nguyên.'},
      {h:'Trạng thái tốt nhất là "vừa đủ"', p:'Kể lại giải Premier League Pool 2026 mà anh vô địch, anh gọi thể thức đánh liên tục nhiều ngày là "cỗ máy vắt sức", rồi mô tả trạng thái thi đấu tối ưu bằng một hình ảnh rất đời: "Nó giống như một bữa ăn: ăn không quá no để sinh ra chây ì, nhưng cũng không bị đói. Một trạng thái \'vừa đủ\' để thấy rằng cả giải đấu và bản thân các cơ thủ vẫn còn dư địa để bùng nổ hơn nữa." Anh đo bằng câu hỏi còn dư địa hay không, cùng hướng với việc hạ kỳ vọng ở trên: đưa mức kích hoạt về giữa, không đẩy lên tối đa.'},
      {h:'Gọi tên đủ mọi bất lợi trước, rồi mới xử lý', p:'Trước giải thế giới 10 bi 2025 trên sân nhà, anh nói: "Thi đấu trên sân nhà có chút áp lực nhất định từ bản thân và người hâm mộ. Nhưng nếu vượt qua áp lực đó, tôi sẽ có động lực rất lớn." Sáu ngày sau anh lặp lại đúng khuôn ấy giữa giải, nên đây là cách nghĩ đã định hình, không phải câu nói xã giao. Cùng giải đó, trước trận gặp Joshua Filler, anh khai thẳng cả cái bụng đang trúng thực: "Tôi chỉ ăn được một tô cháo. Nên khi vào trận, gặp đối thủ đẳng cấp như Filler, tôi càng thêm áp lực." Rồi anh thua set một 1-4 và ngược dòng thắng 3-2. Trong toàn bộ tư liệu công khai không có một câu nào anh nói mình không thấy áp lực.'},
      {h:'Cột mốc anh tự đặt là một trạng thái', p:'Sau mùa Premier League Pool 2025 chơi kém và bị chỉ trích nặng trên mạng, anh viết thư ngỏ trên trang cá nhân: "Tôi không viết ra những dòng này để thanh minh... Tôi chỉ muốn ghi lại một điều: Tôi biết rất rõ mình đang ở đâu", và "Tôi không hoàn hảo, không thắng mãi, nhưng tôi không bỏ cuộc". Lời hứa anh tự đặt cho mình là chơi cho đến lúc lòng mình không còn sợ nữa. Một cột mốc kiểu ấy không sụp khi thua trận kế tiếp, nên chống được dư luận.'},
      {h:'Tự tin là thứ phải giữ, nhưng vẫn cho phép mình sướng', p:'Tháng 02/2026 anh thắng Sánchez Ruiz 7-4 ở chung kết Premier League Pool, sau khi dẫn 6-2 rồi trượt bi số 9 cho đối thủ rút ngắn còn 4-6. Lời anh nói ngay sau đó: "Có những lúc khó khăn, nhưng tôi cứ tiếp tục tin vào bản thân và giữ tập trung cho tới cuối cùng." Hai động từ đều là động từ duy trì, không có động từ bùng nổ nào. Khi kể lại lúc cầm cúp thì anh không hạ giọng khiêm tốn: "Nói thật là cảm giác lúc ấy nó... \'sĩ\' thật sự mọi người ạ. Sướng lắm!" Người chỉ biết chịu đựng mà không biết hưởng thì khó trụ lâu ở nghề này.'},
      {h:'Nét nền: người không nghĩ xa, và một lời dặn ngoài chuyên môn', p:'Anh tự mô tả tính mình khi rời quê vào TP HCM với hai triệu đồng trong tay: "Bản tính tôi là không lo nghĩ quá xa, trong đầu chỉ xác định khi vào đó sẽ dùng hai bàn tay kiếm sống." Người thầy đầu tiên, ông Lưu Minh Phúc, để lại cho anh một lời dặn ngoài cú đánh: phải nghĩ trước khi nói bất cứ điều gì. Theo VnExpress, chính lời dặn đó tạo nên phong thái không vội của anh khi rơi vào thế bi khó hay bị dẫn sâu. Chỗ hỏng cần vá được xác định là tính bốc đồng, không phải kỹ thuật.'},
      {h:'Từng định bỏ hẳn, và động cơ hiện nay nằm ngoài bản thân', p:'Cuối 2022 anh đã tính dừng: "Tôi từng muốn từ bỏ sự nghiệp thi đấu quốc tế cuối năm 2022, sau khi đánh ba giải ở Mỹ mà không thành công. Khi đó, tôi tính tới việc sẽ ngừng thi đấu, tập trung kinh doanh trong nước." Sau chức vô địch 2026, thứ anh nói tới lại là người khác: "Tôi mong chiến thắng này truyền cảm hứng cho các cơ thủ trẻ Việt Nam dám mơ lớn hơn và làm việc chăm hơn." Mục tiêu ngoài bàn đấu của anh cũng theo chiều đó: mở câu lạc bộ riêng cho người trẻ tập, mà theo lời anh, "cũng là cách để tôi giữ lửa cho chính mình".'},
    ]},
  {key: 'psy_pro_naoyukioi',
  tag: 'Cơ thủ',
  title: 'Naoyuki Oi: bỏ kỳ vọng, giữ đúng một luật là không đạp phanh, hồ sơ từ 14 bài phỏng vấn',
  who: 'Naoyuki Oi',
  intro: 'Rút từ 14 bài phỏng vấn công khai trải từ 03/2017 tới 04/2026: 11 bài dài của báo chuyên ngành Nhật Bản Billiards Days, cùng 03 nguồn tiếng Anh (Sky Sports, Matchroom Pool). Oi không có, và cũng không cần, cảm giác mình mạnh hơn đối thủ; thứ thay chỗ cho sự tự tin là một luật vận hành duy nhất mà anh gọi bằng hình ảnh chân ga và chân phanh.',
  body: [{
    h: 'Không có cảm giác mạnh hơn ai, và vẫn ra trận với nền đó',
    p: 'Suốt gần mười năm phỏng vấn, câu tự đánh giá của Oi gần như không đổi. Năm 2017: "Tôi đánh với hầu hết mọi người trong tâm thế \'người này mạnh hơn mình\'. Ít nhất là chẳng có đối thủ nào để mình đánh mà thư thả được, mà cũng chẳng ai đang đánh thư thả cả." Năm 2021, khi đã vào top 5 thế giới, vẫn y hệt: "Cảm giác \'mình hơn về thực lực\' thì hoàn toàn không có. Ai cũng mạnh, và ai cũng đang đánh nhau ở chỗ mỏng như tờ giấy." Tới 2023 anh mô tả chính xác trạng thái mang ra bàn: "Tôi chẳng nghĩ là mình thắng được, mà cũng chẳng nghĩ là mình sẽ thua." Thứ anh gỡ bỏ là kỳ vọng, và người không dự báo kết quả thì giữa trận không có gì để bị phản bội.'
  }, {
    h: 'Chân ga và chân phanh: đạp nhẹ cũng được, nhưng đừng phanh',
    p: 'Mô hình cốt lõi của Oi, nói năm 2021: "Thấy sợ thì cứ đánh theo kiểu của người đang sợ, thấy chắc vào thì cứ đánh theo kiểu tin là nó vào. Nói gọn thì tôi muốn giữ chân ga đạp liên tục. Có lúc đạp mạnh, có lúc để máy chạy chậm, nhưng phanh thì tôi cố hết sức không đạp." Lý do rất cụ thể: "Càng đạp phanh tôi càng thấy mình mất quyền kiểm soát chính mình. Rõ nhất là lúc thua trận: nhiều tay cơ xuống tinh thần rồi đạp phanh ở đúng chỗ đó." Khác hẳn lối suy nghĩ tích cực thông thường, anh không đòi cảm xúc phải đổi màu: "Tiêu cực thì cứ để nguyên nó là tiêu cực mà nhận lấy, rồi cố nhìn về phía sáng nhất có thể và làm tiếp thôi." Thứ anh chống là quãng thời gian chết sau khi thua; cảm xúc xấu thì anh để yên.'
  }, {
    h: 'Bỏ hẳn việc kiểm điểm, nhưng không bỏ việc chuẩn bị',
    p: 'Năm 2023 Oi khai thẳng: "Giờ đánh hỏng tôi thật sự không bận tâm, cũng không truy lý do. Vì lý do thì biết thừa rồi còn gì. Tôi định không kiểm điểm nữa, chỉ nhìn về phía trước thôi." Ba năm sau anh nói lại kèm lý do: "Đúng y hệt tình huống ấy, đúng y hệt viên bi ấy thì sẽ không bao giờ đến nữa." Thứ thay chỗ cho việc kiểm điểm là một thước đo khác: "Trận thua hay trận thắng, tất cả những gì làm được và nghĩ ra được vào lúc ấy thì tôi đều đã làm." Phần anh không bỏ là chuẩn bị: mùa đông là lúc anh bận nhất vì chuẩn bị cả năm. Việc kiểm điểm dồn vào lúc chuẩn bị, không làm sau mỗi trận thua.'
  }, {
    h: 'Chỗ hỏng anh tự nhận: dẫn trước rồi sập',
    p: 'Oi không giấu phần tối. Sau khi dẫn 6-2 rồi thua 6-11 ở bán kết China Open 2024: "Chuyện tôi chạy trước rồi giữa chừng đâm ra kỳ quặc là một dạng khá hay gặp ở tôi. Đã gặp bao nhiêu lần rồi mà lần này vẫn thế. Tôi chỉ giãy giụa loạn lên rồi kết thúc." Câu anh rút ra đáng chép lại: "Trong ăn thua thì lúc sắp thắng là lúc nguy hiểm nhất, bởi vì lúc mình sắp hạ được đối thủ chính là lúc đối thủ mạnh lên nhất." Đầu 2026, dẫn 11-0 ở chung kết rồi bị gỡ 3 ván, anh vẫn nói: "Tôi nao núng chứ. Cùng là con người, nên cái gì mình làm được thì đối thủ cũng làm được." Cùng một niềm tin vừa là nguồn sức mạnh vừa là nguồn rò rỉ.'
  }, {
    h: 'Lượng khởi động phải là hằng số, dù trận lớn hay nhỏ',
    p: 'Bài học đắt nhất trong hồ sơ đến từ trận chung kết European Open 2025 thua Joshua Filler: "Tôi tập trước trận chung kết quá nhiều, vào trận thì lại gồng quá mức. Ngược lại Joshua thì y như mọi khi, khoảng 25 phút trước giờ đấu mới xuất hiện ở bàn tập, đánh loáng một cái rồi vào trận. Còn bên này thì tập những một tiếng rưỡi." Nguyên nhân sâu hơn nằm ở trận bán kết, khi anh dồn hết năng lượng cảm xúc vào việc trả thù đối thủ đã hạ mình ở vòng loại: "Tôi tập trung dồn màn trình diễn tốt nhất vào trận bán kết, kết quả là trả được nợ nhưng cũng xả sạch ở đúng chỗ đó." Anh tập gấp ba lượng thường lệ vì trận quan trọng gấp ba, và chính việc đó cho thấy trận ấy đã bị coi là khác thường trước cả khi vào bàn.'
  }, {
    h: 'Áp lực đến từ thứ cần chứng minh, đám đông thì không',
    p: 'Trái với hình dung về cơ thủ Nhật kín tiếng, Oi nói: "Càng nhiều người nhìn thì tôi càng dễ tập trung." Áp lực ở anh đến từ việc mang một điều cần chứng minh vào bàn. Về nhà tài trợ: "Tôi muốn đáp lại sự hỗ trợ của mọi người. Nhưng cứ muốn đáp lại, muốn đáp lại, rồi lòng nặng trĩu mà hỏng việc thì tôi cũng không thích, nên trong lúc thi đấu tôi chuyển kênh." Về một hướng kỹ thuật mới vừa tìm ra: "Đi thi đấu trong trạng thái đó thì khó lắm. Ham muốn chứng minh mà mạnh thì áp lực cũng mạnh theo." Món nợ ân tình, mối thù cần trả, giả thuyết cần chứng minh, cả ba đều làm hỏng như nhau.'
  }, {
    h: 'Câu cá dạy anh rằng cố hết sức vẫn có thể không được đền đáp',
    p: 'Khi được hỏi điều gì khác giữa lần vô địch Japan Open 2019 và hai lần á quân trước đó, Oi đưa ra câu trả lời ngoài kỹ thuật: "Tôi bớt xét nét chính mình đi. Chắc là vì tôi bắt đầu đi câu." Anh đi câu không phải để khuây khoả: "Câu cá thì tôi cũng làm hết sức. Việc gì cũng vậy, có những chuyện mình cố hết sức mà chẳng được đền đáp gì. Câu cá là thứ hay lộ ra điều đó nhất. Chính câu cá đã dạy tôi rằng có những lúc làm gì cũng không xuôi." Hệ quả trực tiếp lên tâm thế thi đấu, nói ngay trong bài đó: "Lần này tôi cũng ở trong tâm thế cỡ \'thua thì thua chứ sao\'." Đối chiếu với chức vô địch 2018, câu tự thuật giống tới mức đáng ngờ: "Ít nhất lần này tôi không nghĩ kiểu \'thua thì làm sao\'."'
  }]
}, {
  key: 'psy_pro_jonasmagpantay',
  tag: 'Cơ thủ',
  title: 'Jonas Magpantay: thua bốn lần trong năm ngày rồi vô địch thế giới, hồ sơ từ 9 video/bài phỏng vấn',
  who: 'Jonas Magpantay',
  intro: 'Rút từ 9 nguồn công khai về Jonas "The Silent Killer" Magpantay (Philippines, vô địch Qatar World Cup 10 bi 2025, vô địch Universal Open 2026), trải từ 11/2025 tới 06/2026: ba bài của trang 77.billiards, báo BusinessWorld và Philstar dẫn phỏng vấn của Liên đoàn Bi-a Qatar, ba tờ báo tiếng Tagalog Abante, Fastbreak và Police Files Tonite, cùng Rebanse.ph. Anh không có bộ công cụ tâm lý trong trận, nhưng có một khung thời gian rất dài để chứa thất bại: mọi trận thua đều được xếp vào chỗ "chưa tới thời khắc đã định".',
  body: [{
    h: 'Xử lý trận thua bằng một lời hẹn với chính cái danh hiệu',
    p: 'Tháng 09/2025 anh thua Carlo Biado ở vòng 16 giải vô địch thế giới 10 bi tại Thành phố Hồ Chí Minh. Sau trận, anh đăng lên Facebook: "Tôi biết mọi chuyện chưa kết thúc ở đây. Rồi sẽ có ngày tôi lấy được ngươi. Cứ chờ tôi. Tôi sẽ không buông ngươi. Khi đến đúng thời khắc đã định cho hai ta, tôi sẽ chiếm được ngươi, ngôi vô địch thế giới 10 bi." Anh gọi cái danh hiệu là "ngươi", không nhắc tới người vừa thắng mình, và cả đoạn không có một chữ nào về nguyên nhân thua. Hai tháng sau anh vô địch thế giới thật.'
  }, {
    h: 'Thua cả bốn vòng loại rồi vô địch trong cùng một tuần',
    p: 'Ở Doha tháng 10-11/2025, mỗi tay cơ có bốn lần thử qua vòng loại. Magpantay đánh cả bốn và thua cả bốn, trong đó hai lần thua 6-7 khi chỉ còn cách suất chính thức đúng một ván. Anh lọt vào giải chính bằng suất điểm sau khi một người khác rút lui, rồi hạ liền Szolnoki, Biado, Szewczyk, Feijen, Neuhausen và Kural để lấy cúp. Trang 77.billiards viết anh "trông gần như không thể bị đánh bại suốt giải, chẳng giống một người đã phải đánh vòng loại bốn lần chỉ để lọt vào giải chính". Trận vừa thua gần như không mang theo trọng lượng nào sang trận kế.'
  }, {
    h: 'Vô danh được anh dùng như chỗ trú',
    p: 'Trước trận chung kết ở Doha, Liên đoàn Bi-a Qatar hỏi anh cảm giác thế nào. Anh đáp: "Điều đó có ý nghĩa rất lớn với tôi, vì đây là lần đầu tôi dự giải ở Qatar và không ai biết tôi là ai, nên tôi thấy thoải mái và tôi chỉ muốn đánh đúng bài của mình." Câu trả lời là một chuỗi nhân quả: không ai biết tôi, nên tôi thoải mái, nên tôi đánh đúng bài. Ở giải lớn đầu tiên của mình, người chơi khó có trạng thái nào tốt hơn thế, và nó chỉ dùng được một lần.'
  }, {
    h: 'Thắng rồi thì quy công cho ngày đẹp, không quy cho mình',
    p: 'Được hỏi trận nào khó nhất, anh chọn trận thắng Biado lần đầu tiên trong đời: "Người tôi vất vả nhất đúng là Carlo Biado. Anh ấy là nhà vô địch thế giới của chúng ta mà. Nhưng cũng may là hôm đó lối đánh của tôi lên thật. Ngày hôm đó của tôi đẹp lắm, cứ như mọi thứ đều thuận cho tôi." Cả câu chỉ có một mệnh đề nói về năng lực bản thân, và nó mở đầu bằng chữ "cũng may là". Kiểu quy nhân này che chắn rất tốt khi thua, nhưng không tích thành vốn tự tin mang sang trận sau.'
  }, {
    h: 'Đang là nhà vô địch thế giới vẫn nói có người đánh hơn mình',
    p: 'Trong đúng tuần lễ vô địch, anh nói về đàn em: "AJ Manas thì đúng là đẳng cấp khác. Mỗi lần bọn tôi đánh biểu diễn với nhau là tôi thua cậu ấy. AJ đúng chuẩn tầm vô địch thế giới rồi." Cùng buổi, anh tự chèn thêm một mệnh đề không ai hỏi: "Tôi không nói tôi là người giỏi nhất đâu, chỉ mong nó thành nguồn động viên rằng hoá ra chuyện đó là có thể." Đặt cạnh Joshua Filler, người tự nhủ mình là tay cơ giỏi nhất vì nếu không nghĩ thế thì chẳng có tự tin nào, Magpantay dựng cái nền hoàn toàn ngược lại.'
  }, {
    h: 'Động cơ gốc: lời dặn của người cha đã mất',
    p: 'Chị gái anh kể lại lời cha, người dạy bi-a cho cả mấy chị em: "Con hãy đánh sạch, đừng bán trận dù người ta trả hàng tỷ. Danh dự người chơi thì tiền không mua được. Hãy đánh sòng phẳng, không chèn ép ai. Hãy khiêm nhường và được mọi người kính trọng. Đến đúng thời điểm của Chúa, phần thưởng rồi cũng sẽ tới." Câu cuối dùng đúng khung mà anh viết sau trận thua. Cách xử lý thất bại ấy được thừa kế từ một câu dặn, anh không tự nghĩ ra như một kỹ thuật, nên nó bền như một niềm tin.'
  }, {
    h: 'Ba điều lấy được cho người tập',
    p: 'Một, đặt trận thua vào trục thời gian dài hơn trận đấu để khỏi kết luận vội về năng lực mình, nhưng phải bù thêm phần Magpantay không có: một vòng chẩn đoán hỏng ở đâu rồi về tập đúng chỗ đó. Hai, khi chưa ai biết mặt thì đó là lúc đánh mạnh dạn nhất, đừng vội mong nổi tiếng. Ba, sau mỗi trận thắng hãy ép mình nêu ít nhất một điều chính mình đã làm để thắng; làm vậy thì kết quả mới thành vốn tự tin, thứ mà câu "hôm đó mọi thứ đều thuận cho tôi" không tạo ra được.'
  }]
}, {
  key: 'psy_pro_orcollo',
  tag: 'Cơ thủ',
  title: 'Dennis Orcollo: người không có ngôn ngữ cho áp lực, chỉ có động tác phải làm, hồ sơ từ 07 video/bài phỏng vấn',
  who: 'Dennis Orcollo',
  intro: 'Rút từ 06 video phỏng vấn có phụ đề tiếng Anh gốc (OnTheRailTV 54 phút trước trận cá độ 200.000 đô la, kênh riêng của anh, The Billartist, Thomas Heal, cùng 02 nguồn kiểm chéo) và bài phóng sự dài của ESPN The Magazine, trải từ 05/2012 tới 12/2024. Trong suốt 12 năm tư liệu, Orcollo gần như không bao giờ mô tả cảm giác của mình; hỏi về áp lực thì anh trả lời bằng một việc phải làm ngay tại bàn.',
  body: [{
    h: 'Cả bộ công cụ tâm lý gói trong một câu, và cả bốn phần đều là hành động',
    p: 'Một người hâm mộ hỏi thẳng anh khuyên gì để rèn cái đầu. Orcollo trả lời trọn vẹn: "Hãy học cách rèn cái đầu mình để giữ tập trung trong ván đấu, và giữ bình tĩnh trong ván đấu, và cố đừng để lộ bất cứ cảm xúc nào kể cả khi ván đấu đang không thuận cho anh, và cố giữ tinh thần tích cực." Bốn mệnh lệnh, cả bốn đều làm được ngay tại bàn, không cái nào đòi phải thay đổi con người mình trước. Hơn mười năm trước, phóng viên ESPN đã ghi lại đúng kết quả của nó: chỉ nhìn mặt anh thì đối thủ không thể biết anh vừa vào cú đó hay vừa trượt.'
  }, {
    h: 'Đang chơi tệ thì đợi, đừng đẩy',
    p: 'Được hỏi xử lý thế nào khi bị xui và đang mất nhịp, anh nói: "Khi anh gặp thế bi xấu, khi anh đang chơi vật vã, anh phải kiên nhẫn. Anh phải thả lỏng, và cứ tự nói với mình kiểu thả lỏng đi và cố quay lại." Rồi phần lý lẽ đứng sau: "Khi anh vật vã, đó chỉ là một phần của trò chơi thôi. Không phải lúc nào anh cũng gặp may. Thứ tôi làm là tôi phải chờ, chờ, và lỗi cũng là một phần của trò chơi. Cứ chờ đi, rồi lát nữa anh sẽ thấy." Chữ chờ lặp bốn lần trong một đoạn ngắn. Mô hình này có giới hạn: nó sinh ra trong các trận cá độ hàng chục ván, còn trận ngắn ở giải không đủ thời gian cho nó chạy hết.'
  }, {
    h: 'Phạm vi chú ý dừng lại ở mặt bàn, nhưng không đóng cửa với đám đông',
    p: 'Trước trận cá độ lớn nhất đời, anh nói: "Lần nào tôi đánh tôi cũng không quan tâm, tôi chỉ nghĩ tới ván của mình. Tôi thật sự không nghĩ tới chuyện mình đang đánh với ai." Ba năm sau, hỏi anh làm gì với đám đông và áp lực: "Không gì cả. Lần nào đánh tôi cũng chỉ tập trung cái đầu mình vào cái bàn. Nhưng tất nhiên là tôi tự tin hơn, với đám đông, cổ vũ cùng anh, tích cực." Nửa sau mới đáng giá: đám đông vẫn được vào, chỉ là không được giao việc gì; không cần họ anh vẫn chơi được, có họ thì tốt hơn.'
  }, {
    h: 'Bài học lớn nhất đời anh: thần tượng trong đầu làm hỏng ván đấu',
    p: 'Năm 2003 anh gặp Efren Reyes lần đầu trong một trận tiền, được chấp hai ván, thua 25-9. Suốt năm sau đó anh thua Reyes nhiều tới mức nghĩ mình không xứng đứng chung bàn. Anh tự chẩn nguyên nhân bằng hai câu: "Lúc nào tôi cũng nghĩ về Efren. Tôi không nghĩ về ván đấu." Thứ gỡ được nó năm 2005 là một ý nghĩ rất gọn: mình còn trẻ, lợi thế duy nhất của ông ấy là kinh nghiệm; tỷ số hôm đó là 25-24 nghiêng về anh. Chỗ hỏng nằm ở đối tượng chú ý, không nằm ở tay cơ.'
  }, {
    h: 'Câu tự nhủ khi bị dồn là một mệnh lệnh giao việc',
    p: 'Khi mang lối chơi cá độ sang các giải ở Mỹ, anh thua nhiều vì trận giải quá ngắn cho chiến lược lật ngược của mình. Câu anh dùng để tự sửa chỉ có ba chữ: "Tìm một giải pháp." Câu ấy không có chữ bình tĩnh hay chữ mình làm được nào; cái đầu được giao một việc phải làm ngay, và việc đó nằm trên bàn, không nằm trong cảm xúc, cùng họ với câu tập trung cái đầu vào cái bàn.'
  }, {
    h: 'Trận đánh tiền là một thiết bị đo',
    p: 'Chỗ độc đáo nhất trong phương pháp của anh nằm ở trận đánh tiền: "Tôi thích chơi trước giải, nên tôi đánh trận tiền để kiểu như kiểm tra ván của mình. Anh sẽ thấy anh đang yếu hay không. Rồi anh có thể sửa." Chỗ hỏng chỉ hiện ra khi có thứ thật để mất, buổi tập một mình không làm nó hiện ra. Lời khuyên tập luyện của anh khớp đúng mạch ấy: "Cố tập ba tới năm tiếng một ngày vào tất cả chỗ yếu của anh." Người bảo trợ kể rằng giữa các trận của một giải đang diễn ra, anh đứng luyện đúng những thứ anh cho là điểm yếu của mình.'
  }, {
    h: 'Thắng thì ghi cho hoàn cảnh, thua thì đi sửa cái tay',
    p: 'Thắng giải bộ môn One Pocket đầu tiên ở Mỹ, phản ứng của anh là: "Tôi không thấy hài lòng. Tôi thấy mình chưa thật sự mạnh, chỉ là lần đó có lẽ tôi gặp một đợt chạy tốt thôi. Nên tôi vẫn học tiếp." Ở chiều ngược lại, lần duy nhất trong cả hồ sơ anh nhận mình bị áp lực đè là khi trượt một cú 9 bi trước người quen ở quê nhà: người khác đưa sẵn lối thoát "có lẽ vậy, tôi không biết", anh không lấy, chỉ nói "Ừ, áp lực. Tôi trượt cú đó. Cú dễ mà." Cả hai chiều đều đưa anh về cùng một chỗ: đổ giờ tập vào đúng điểm yếu.'
  }]
},
  {
  key: 'psy_pro_wukunlin',
  tag: 'Cơ thủ',
  title: 'Wu Kun-Lin: thu hẹp thời gian xuống một phút để gánh nổi áp lực, hồ sơ từ 14 bài phỏng vấn',
  who: 'Wu Kun-Lin',
  intro: 'Rút từ 14 bài báo Đài Loan có trích dẫn trực tiếp, trải từ 12/2017 tới 01/2026. Wu Kun-Lin (吳坤霖, "Monster", hạng 22 FargoRate) chống áp lực bằng cách kéo chú ý ra khỏi kết quả rồi ghim vào thao tác gần nhất trước mắt: một mệnh lệnh cắt suy nghĩ cộng một danh sách việc phải làm ngay.',
  body: [{
    h: 'Mệnh lệnh chống áp lực phải có vế khẳng định',
    p: 'Năm 2017, trước trận bán kết thế giới đầu đời, anh chỉ có nửa đầu: "Tôi cứ không nghĩ nhiều nữa, đằng nào cũng buông tay mà đánh." Tám năm sau, ở loạt bắn luân lưu quyết định chức vô địch thế giới, câu ấy đã thành quy trình đủ hai vế: "Một phút cuối này đừng nghĩ lung tung, làm cho đúng từng kỹ thuật, từng động tác, tập trung đưa bi vào lỗ." Bảo đầu óc đừng nghĩ về việc hỏng thì nó vẫn nghĩ; giao cho nó ba việc cụ thể thì nó bận. Vế khẳng định của bạn phải là thao tác nhìn thấy được, không phải trạng thái mong muốn.'
  }, {
    h: 'Cắt khung thời gian xuống mức nhỏ nhất còn kiểm soát được',
    p: 'Anh chọn đơn vị nhỏ hơn cả "giải này" lẫn "trận này": "một phút cuối này". Câu ấy nói ở loạt bắn quyết định tấm huy chương vàng thế giới đầu tiên, sau tám năm mang danh hiệu "vua về nhì" và sau năm lần vào bán kết thế giới trắng tay. Gặp cú đánh quyết định, hãy tự hỏi khung nhỏ nhất mình còn kiểm soát được là bao lớn, rồi cắt đúng bằng đó; ván sau và giải sau đều nằm ngoài.'
  }, {
    h: 'Áp lực là công thức hai vế',
    p: 'Đánh giải đồng đội trên sân nhà năm 2024, anh nói: "Đánh ở Đài Loan là phải vác trên vai ánh mắt của đồng đội, cộng thêm áp lực chủ nhà. Nhưng cái vui của thi đấu cũng nằm ở chỗ có áp lực, đó mới là chỗ đáng sợ nhất!" Câu ấy không tuyên bố đã chinh phục được áp lực: nó vẫn đáng sợ nguyên vẹn, và anh chọn đứng vào đó. Cùng bài, anh kể thẳng cú hỏng bi then chốt của mình và cảm giác "như thể đã làm hại cả đội".'
  }, {
    h: 'Cho ký ức thất bại hiện lên, rồi trả lời nó bằng mệnh lệnh khác',
    p: 'Ở loạt luân lưu bán kết thế giới 2025, khi đối thủ Ba Lan vừa hỏng quả thứ 9, thứ hiện lên trong đầu anh là cú đánh hỏng của chính anh ở loạt luân lưu chung kết đồng đội thế giới 2023, trận tuyển Đức giành cúp. Anh không kể chuyện cố xua hình ảnh cũ đi; hình ảnh tự đến, rồi anh đáp lại bằng câu tự nhủ ba bước. Đánh vào quả quyết định xong anh hét lên một tiếng, "áp lực lập tức được xả ra": giữ căng tới cuối rồi xả một lần, không cố thả lỏng giữa chừng.'
  }, {
    h: 'Mổ trận thua bằng nguyên nhân kỹ thuật, cấm mượn hoàn cảnh',
    p: 'Thua bán kết thế giới 2023 sau nhiều ngày nôn mửa vì lạ nước lạ cái, trời âm 10 độ, anh nói: "Đối thủ thật sự chơi hay hơn tôi, chỉ còn cách lần sau cố gắng tiếp." Không câu nào viện tới cơ thể đang ốm. Thua tứ kết tháng 01/2026, anh gọi tên đúng hai lỗi: phá bi không lý tưởng, nhịp độ từ đầu tới cuối không nắm được. Mẫu mổ trận của anh gồm một câu nhận sai và một câu về lần sau, không có phần thứ ba dành cho hoàn cảnh.'
  }, {
    h: 'Gọi đoạn chơi tệ là vùng nhiễu động',
    p: 'Sau khi vô địch All Japan 2024, anh viết: "May là phần thể hiện về sau đã bù lại được đoạn nhiễu loạn lúc đầu." Chữ anh dùng là 亂流, vùng nhiễu động, mượn từ hàng không. Nhiễu động đi qua rồi hết, và không nói gì về tay nghề phi công. Coi một đoạn hỏng liên tiếp là bằng chứng về năng lực bản thân thì đoạn đó kéo dài; coi nó là vùng thời tiết xấu thì đoạn đó có điểm kết.'
  }, {
    h: 'Chuẩn bị bù cho hoàn cảnh, đừng than về hoàn cảnh',
    p: 'Về giải đấu ở Ba Lan giữa mùa âm 8 tới âm 10 độ: "Đi bộ từ khách sạn tới nhà thi đấu là tay cứng đờ. May mà bọn tôi đều tới sớm để khởi động, làm ấm tay, vào trận mới phát huy bình thường được." Câu chuyện kết thúc bằng biện pháp, không bằng lời than. Cùng lối nghĩ ấy, tháng 12/2025 anh đổ gần hết tiền thưởng nhiều năm dựng câu lạc bộ riêng ở Cao Hùng: "Có chỗ của riêng mình thì tâm trạng ổn định hơn, không phải chạy khắp nơi tìm chỗ tập nữa!"'
  }]
},
  {
  key: 'psy_pro_alexkazakis',
  tag: 'Cơ thủ',
  title: 'Alex Kazakis: người gọi thẳng tên nỗi sợ bóp cò hụt của mình, hồ sơ từ 09 video/bài phỏng vấn',
  who: 'Alex Kazakis',
  intro: 'Rút từ 06 video phỏng vấn (Predator Cues, WPA, Karl Boyes, EPBF, Qopen TV) và 03 bài báo có trích dẫn trực tiếp (Matchroom Pool, Sky Sports, AZBilliards), trải từ 03/2017 tới 08/2026. Cơ thủ Hy Lạp này công khai gọi tên nỗi sợ của mình bằng đúng chữ mà giới bi-a dùng để chê nhau, dogging it, tức bóp cò hụt ở cú quyết định. Lối thoát của anh tới từ hai cái tát của một đồng nghiệp.',
  body: [{
    h: 'Thứ anh sợ là phiên bản cũ của chính mình',
    p: 'Sau ba lần hụt trong năm tháng (trận cuối Mosconi Cup 2018, cú 9 hỏng ở chung kết World Pool Masters 2019, bán kết thế giới thua Filler), Kazakis mô tả cơ chế vết thương rất gọn: "Có những lúc đang chịu áp lực thì tôi nghĩ rằng chắc mình lại sắp làm lại chuyện đó nữa, và chuyện ấy nặng nề lắm." Về trận Mosconi Cup thua đó, anh nói thẳng điều ít ai chịu nói: "Tôi tưởng mình chịu được áp lực nhưng tôi đã không chịu được. Tôi có cơ hội của mình mà không tận dụng được, vì áp lực quá lớn." Lúc đó anh đang đứng hạng nhất thế giới. Đối thủ hoàn toàn nằm ngoài phương trình.'
  }, {
    h: 'Chuỗi leo thang ba bước, cú trượt chỉ là bước một',
    p: 'Kể về trận bán kết World Pool Masters 2021, anh mô tả đúng trình tự sụp đổ: "Tôi bắt đầu trượt một, hai, ba bi, cứ thế liên tục. Và khi đầu óc tôi bắt đầu tệ hẳn đi, tôi bắt đầu nghĩ: trời ơi, lại nữa rồi, mày lại trượt rồi... rồi tôi không thoát ra khỏi cái đầu của mình được." Rồi bước ba: "Tất cả những con quỷ từ năm ngoái ùa vào trong đầu tôi." Cú trượt là nguyên nhân gần; thứ giữ trạng thái hỏng ở lại là ký ức thất bại cũ được giọng tự chửi gọi về.'
  }, {
    h: 'Mười giây tự trách ăn hết đồng hồ ở cú quan trọng nhất sự nghiệp',
    p: 'Tự mổ lại ván 8-8 của chung kết 2019 mà anh thua, Kazakis chỉ vào chỗ hỏng thật, và nó nằm ngoài cú đánh: "Sai lầm lớn nhất của tôi là khi tôi làm hỏng cú số 8 và trượt vị trí, tôi mất chừng mười giây kiểu \'mình vừa làm gì thế, tại sao, tại sao\'. Rồi đột nhiên tôi chỉ còn 20 giây... mười giây đó tôi vứt đi mất." Giải có đồng hồ 30 giây mỗi cú. Anh dùng một phần ba để tự trách, rồi quyết định cú lớn nhất đời bằng phần còn lại.'
  }, {
    h: 'Cú đúng là cú mà cái tay đang run của anh còn đánh được',
    p: 'Anh chọn đánh thủ, bỏ cú bắn băng vào bi 9, và lý do là một phép tự đánh giá lạnh: "Bởi vì tôi biết mình, và về cú bắn băng thì tôi không giỏi lắm... tôi không có thời gian, lại đang hồi hộp, đang đánh bi cái không tốt vì hồi hộp. Nên tôi có cảm giác là bắn băng thì tôi sẽ trượt." Câu tổng kết lật ngược thứ tự thông thường của việc chọn cú: "Không phải chuyện cú đúng hay cú sai. Là chuyện anh cảm thấy thế nào ở từng cú một." Cách này che được những cú anh chắc chắn hỏng, nhưng cũng chính nó đẩy anh vào phương án an toàn ở đúng lúc lẽ ra phải liều.'
  }, {
    h: 'Hai cái tát của Kelly Fisher: công cụ đến từ bên ngoài, và anh kể lại không giấu',
    p: 'Vừa thắng bán kết 2021 mà anh đi ra tự đập mình. Kelly Fisher chặn lại, anh đáp: "Tôi không quan tâm. Tôi không muốn vào chung kết. Tôi lại bóp cò hụt nữa rồi." Cô cảnh cáo rồi tát thật. "Và thật ra sau đó tôi thấy khá hơn. Tôi thề. Mọi thứ dừng lại hết. Toàn bộ tiêu cực, mọi thứ, dừng lại hết." Câu chỉnh hướng đi kèm: "Chúng ta không phải người máy... anh không phải cái máy để lúc nào cũng đánh hoàn hảo. Đừng khắt khe với bản thân đến thế." Năm phút sau anh quay lại xin một cái bên má kia cho cân; anh hiểu ngay thứ vừa xảy ra là một công cụ, không phải tai nạn.'
  }, {
    h: 'Đàn bò gặm cỏ: chu kỳ hai pha giữa cái ghế và cái bàn',
    p: 'Bạn gái hết cách, ném cho anh một câu vô nghĩa: "Em nói gì thì anh cũng nghĩ theo hướng tiêu cực. Thôi anh cứ nghĩ về mấy con bò đi." Đêm chung kết, anh ngồi ghế run bần bật, rồi câu ấy quay lại: "Tôi bắt đầu nghĩ tới cảnh mấy con bò ngoài đồng đang gặm cỏ, rồi tôi bật cười... cái đó làm tôi thả lỏng ra được." Nó thành quy trình lặp mỗi ván: "Tôi thả lỏng khi ngồi trên ghế, trọng tài đang xếp bi, vẫn nghĩ những điều tích cực... mỗi ván lại một chuyện khác." Còn trên bàn thì ngược hẳn: "Tôi nghĩ về ván đấu. Tôi không nghĩ gì khác." Kết quả: 9-0, tỷ số chênh nhất lịch sử chung kết giải. Mồi ấy chạy được vì nó không dính gì tới bi-a, nên không có đường nối ngược về sổ nợ cũ.'
  }, {
    h: 'Thắng mà thấy nhục, và danh hiệu đầu tiên đã đổi cái gì',
    p: 'Ăn cú 9 vào chung kết mà anh không ăn mừng: "Tôi thắng mà cảm giác như tôi thua. Tôi nghĩ: nếu tôi đánh kiểu này thì tôi xứng đáng thắng ở chỗ nào." Anh giữ hai cuốn sổ tách biệt, sổ kết quả và sổ chất lượng đánh, không cho cuốn này an ủi cuốn kia. Sau danh hiệu lớn đầu tiên, cấu trúc đó mới đổi: "Kể cả khi anh trượt một cú quyết định, mà chắc chắn tương lai tôi sẽ trượt, và chắc chắn ai rồi cũng sẽ trượt, vì chẳng ai hoàn hảo... kể cả khi chuyện đó xảy ra bây giờ, tôi biết là mình vẫn có thể thắng vào một ngày khác." Kỹ thuật anh đã có từ 2018, năm anh đứng hạng nhất thế giới. Danh hiệu đem lại cho anh quyền được trượt một cú mà không mất cả bản dạng.'
  }]
},
  {
  key: 'psy_pro_nielsfeijen',
  tag: 'Cơ thủ',
  title: 'Niels Feijen: biến áp lực thành thứ tự thao tác, hồ sơ từ 25 video/bài phỏng vấn',
  who: 'Niels Feijen',
  intro: 'Rút từ 25 nguồn công khai trải từ 02/2012 tới 05/2026: phỏng vấn dài, podcast, phỏng vấn tại giải và 13 video ngắn YouTube Shorts "Mental Mondays" trên kênh riêng. Feijen là cơ thủ đỉnh cao hiếm hoi biến phần tâm lý thành nghề thứ hai, nên lời ông có dạng hệ thống: mỗi hiện tượng được gọi đúng tên rồi gắn với một thao tác phải làm ngay tại bàn.',
  body: [{
    h: 'Người dạy tâm lý cũng run',
    p: 'Sau khi thắng Fedor Gorst tại The International 2024, Feijen kể lại đoạn cuối trận không hề tô vẽ: "Tôi có một ván mở rất đẹp mà lại trượt bi 3, tôi chỉ đơn giản là hồi hộp. (…) Cuối cùng tôi phá rồi dọn bàn một ván rất tốt. Tôi run kinh khủng, nhưng tôi vượt qua được." Thứ ông nêu ra là thứ tự thao tác khi đang run: "Khi tỷ số 9-8 rồi thì là: kiểm soát cơ thể, thở cho tốt, đừng coi cú nào là chắc chắn, cứ cố giữ mọi thứ đơn giản." Việc đầu tiên trong danh sách nhắm vào cái thân, chưa phải cái đầu.'
  }, {
    h: 'Câu hỏi đúng lúc đang hỏng: cần làm gì để đánh ra một cú tốt',
    p: 'Feijen chỉ dùng một câu hỏi để kéo mình về, và câu ấy lặp lại gần như nguyên văn qua nhiều nguồn cách nhau nhiều năm: "Anh cần làm gì để đánh ra một cú tốt? Tập trung vào hơi thở. Tập trung vào các bước anh phải đi." Hình ảnh ông dùng để chặn cái đầu đang so sánh: "Anh là người leo núi đang đứng dưới chân vách nhìn lên. Anh không thể trông đợi nhảy một phát lên đỉnh." Thứ ông dạy là cách trả lời câu hỏi đó trong lúc đang sợ, không phải cách hết sợ.'
  }, {
    h: 'Áp lực phần lớn do tự mình làm ra, và nguồn của nó là kỳ vọng',
    p: '"Kỳ vọng là những luật bất thành văn, những chuẩn mực và đòi hỏi mà người chơi tự đặt lên mình: mình phải thắng trận này. Mình buộc phải vào tứ kết. Mình không được phép thua thằng này. Tất cả đều là đỗ hay trượt, sống hay chết. Thi đấu không vận hành như thế." Bằng chứng rõ nhất là loạt 416 bi 14-1 năm 2012 của chính ông. Không đối thủ, không khán giả, không tiền thưởng, nhưng "tôi không hồi hộp cho tới quãng bi thứ 260", đúng chỗ con số bắt đầu chạm vào một kỷ lục quốc gia.'
  }, {
    h: 'Danh sách hai rổ: gạch đi, và đem đi tập',
    p: 'Bài tập cụ thể nhất của ông là lập danh sách mọi thứ đang làm mình căng trước giải rồi tự gạch bớt: "Tôi không muốn gặp thằng này con kia: gạch đi, anh không điều khiển được. Tôi muốn thắng quá mức: không điều khiển được cái thắng, anh phải tập trung vào quy trình. Phòng ẩm quá, mặt bàn nảy quá: gạch đi. Anh chỉ có thể thích nghi thôi." Ông không gạch hết: cảm giác áp lực trong trận và cơn tuột tay sau khi phạm lỗi được giữ lại, vì đó là thứ tập được.'
  }, {
    h: 'Sau cú hỏng thì đọc lại mặt bàn, đừng đọc lại bản thân',
    p: 'Thời gian ngồi chờ trên ghế ông dành để thu thập dữ liệu: "Thực ra cú phá vừa rồi đã xảy ra chuyện gì? Anh đánh mỏng quá? Dày quá? Xoáy nhiều quá? Cầm lấy thông tin đó, chỉnh lại, rồi cải thiện." Câu chốt thẳng đến mức hơi phũ: "Đừng có ngồi trên ghế mà mếu máo về những cú sai của mình, vì làm thế là anh đang tự đào huyệt cho mình thôi." Rồi ông giao một việc cho lượt tới bằng đúng một câu từng dùng ở tỷ số 8-8 tại World Cup of Pool: "Lượt vào bàn tiếp theo của tôi sẽ là lượt hay nhất của tôi."'
  }, {
    h: 'Tự tin là kết quả cuối',
    p: 'Chỉ dẫn ngược bản năng nhất của ông dành cho lúc đang tuột: "Dưới áp lực, khi cánh tay đang không ổn, điều quan trọng là anh phải tự dọn cho mình những cú dễ. Hạ kỳ vọng xuống một chút. Anh đâu phải Siêu nhân mọi lúc. Đôi khi việc cần làm là tự đưa mình vào những thế đơn giản, hết lần này tới lần khác, rồi sự tự tin sẽ bắt đầu lớn lên." Cùng lẽ ấy, đừng đợi mình hết run trong một cú đánh: sau một bi suýt trượt giữa loạt 416, chính ông cần thêm chừng 30 bi nữa mới thư giãn lại được.'
  }, {
    h: 'Bốn chữ độc nhất, và phép sửa mất một giây',
    p: '"Đó là câu \'lại thế nữa rồi\'. Dội nó xuống bồn cầu ngay lập tức. Anh không phải nạn nhân. Hãy chịu trách nhiệm cho lượt vào bàn của mình. Một cú xui không có nghĩa là hết trận. Bi 9 có sẵn 10 tới 15% là may rủi." Cách gỡ đúng chất ông là sửa chính câu chữ, không đè nó xuống: "Anh chỉ cần gạch đúng một chữ \'nữa rồi\' đi, thế là còn lại \'nào, vào việc\'." Con số 10-15% may rủi ấy không phải lời chống chế: ông dùng đúng nó khi trả lời phỏng vấn ngay sau trận thua kết thúc giải The International 2024.'
  }]
},
  {key:'psy_pro_dangjinhu', tag:'Cơ thủ', title:'Dang Jinhu: mang sẵn áp lực vào phòng tập để ngày thi đấu không còn lạ, hồ sơ từ 6 bài phỏng vấn', who:'Dang Jinhu',
    intro:'Rút từ 06 bài báo Trung Quốc có trích dẫn trực tiếp, trải từ 04/2012 tới 08/2025 (Tề Lỗ Vãn Báo, Sưu Hồ, Tinh Bài, Lao Động Báo, Tencent News, Tân Hoa Xã). Dang Jinhu (党金虎, “Golden Tiger”, đội trưởng tuyển bi-a Mỹ Trung Quốc, vô địch Spanish Open 2023) để nguyên sức nặng của áp lực và tập cho mình quen mang nó.',
    body:[
      {h:'Mang áp lực vào phòng tập trước khi gặp nó ở trận đấu', p:'Năm 2012, được hỏi người ra quán chơi khác gì người sống bằng bi-a, anh trả lời không dính tới kỹ thuật: "Người ta đánh bi, quả này không vào thì đôi khi còn thành một trận cười. Bọn tôi thì hoàn toàn khác: quả này bắt buộc phải vào, vào là đương nhiên, không vào thì có thể ảnh hưởng tới tôi rất nhiều. Lúc nào cũng mang cái áp lực đó mà tập bi." Anh tự đặt cho mình một luật bất công về cảm xúc (thắng không được thưởng, hỏng thì bị phạt) và sống với luật ấy hằng ngày. Buổi tập mà dễ chịu hơn trận đấu thì trận đấu sẽ luôn là môi trường lạ.'},
      {h:'Trạng thái thi đấu mang hai vế mâu thuẫn', p:'Kể lại chung kết Spanish Open 2023 (thắng Marc Bijsterbosch 13-12 sau khi bị dẫn 9-6): "Vừa căng vừa hưng phấn, vừa muốn giữ được bình tĩnh, lại vừa sợ không kìm nổi nhịp độ. Tôi cắn răng gánh cho được áp lực của từng ván một, đánh mãi tới điểm quyết định 12-12." Anh không nhận là mình đã bình tĩnh. Anh gánh theo "từng ván": đặt xuống rồi nhấc lên lại 25 lần, mỗi lần chỉ vác một ván. Anh chỉ xả đúng một lần, khi trận đã xong hẳn.'},
      {h:'Hạ kỳ vọng bằng dữ kiện, rồi đáp lại bất lợi bằng biện pháp', p:'Trước giải Tây Ban Nha, anh chỉ đọc đúng tình hình, không tự nhủ câu nào: đã hơn ba năm không dự giải quốc tế, khoảng cách trình độ là có thật, nên không kỳ vọng nhiều. Sang tới nơi, anh thấy miệng lỗ bàn nhỏ hơn trước rất nhiều: "May là ba năm nay việc tập luyện chưa từng gián đoạn, tôi cũng thường xuyên tập bi-a kiểu Trung để nâng độ chuẩn xác lên. Nhìn từ giải đấu mà nói, cách tập ấy đã cho hiệu quả thật." Chuyện hoàn cảnh bất lợi khép lại bằng một biện pháp, không có lời than nào.'},
      {h:'Mổ trận thua: nói lỗi kỹ thuật trước, may rủi nói sau', p:'Thua tứ kết 10 bi World Games 2025 vì hụt bi số 9 đứng ngay miệng lỗ, anh nói: "Ván cuối, khi dọn tới bi số 9, thật ra tôi đã đánh mỏng. Nếu thắng ván đó, ván quyết định do tôi phá bi, tôi có hơn 55% cơ hội thắng. Nhưng cuối cùng vẫn không đưa được bi vào." Rồi mới đóng lại: "Bi thì tròn, chuyện gì cũng có thể xảy ra" và "đây là một phần của cuộc thi đấu". Đảo thứ tự hai phần ấy thì hỏng cả: nói may rủi trước là chối trách nhiệm, còn chỉ nói lỗi mà thiếu câu đóng lại thì cơn dằn vặt kéo sang cả trận sau.'},
      {h:'Có một vai ngoài bảng tỉ số thì thua xong vẫn còn chỗ đứng', p:'Năm 2014, đội bốn người lần đầu dự giải thế giới, anh kể: "Ngay từ lúc tập, cả đội đã thường xuyên khen nhau để nâng tự tin lên", riêng với một đồng đội trẻ thì "cứ có việc hay không có việc là khen cậu ấy vài câu, cả tổ xúm vào khen". Mười một năm sau, vài chục phút sau khi chính mình bị loại ở World Games, anh vẫn nói: "Tôi vẫn sẽ mang năng lượng tích cực tới cho các đồng đội khác." Nhận một vai trong nhóm (kèm người mới, ngồi ngoài xem đồng đội đánh) cho bạn một chỗ đứng mà trận thua không lấy đi được.'},
      {h:'Người trong cuộc thì mê, người ngoài cuộc thì tỉnh', p:'Về việc mình làm cho đồng đội trong trận: "Chẳng hạn những vấn đề gặp phải trong trận, lúc gọi tạm dừng thì nên điều chỉnh thế nào. Dù sao bi-a có lúc là người trong cuộc thì mê, người ngoài cuộc thì tỉnh." Anh dùng quyền gọi tạm dừng như một công cụ có kỹ thuật riêng, để trả lời câu hỏi dừng rồi thì chỉnh cái gì, không để nghỉ. Chính người nói ra nguyên lý ấy vẫn tự vả vào mặt mình trên đường về ghế sau cú hụt, nên anh đặt trọng tâm vào con mắt của người thứ hai đứng ngoài, không trông vào việc tự trấn tĩnh.'},
      {h:'Vấp ở giải lớn là tài sản, và cú vấp càng đau thì nhớ càng lâu', p:'Tháng 12/2022, sau khi cả anh lẫn học trò cùng bị loại, anh nói về cậu học trò: "Cậu ấy còn trẻ, đánh được, nhưng chưa tự tin. Tâm thế loạn lên một chút là cả trận không giữ nổi nhịp độ." Rồi: "Mong cậu ấy vấp một lần khôn một lần. Ở những giải lớn thế này, cú vấp càng đau thì trí nhớ lại càng tốt." Khi nói câu ấy, anh 36 tuổi, đã đánh chuyên nghiệp gần hai mươi năm, chưa có danh hiệu quốc tế nào, và sáu tháng sau thì vô địch thế giới. Theo anh, thiếu tự tin lộ ra ở việc mất nhịp; cú đánh trượt chưa nói lên điều đó.'}
    ]},
  {key:'psy_pro_oliverszolnoki', tag:'Cơ thủ', title:'Olivér Szolnoki: dự báo sai lầm trước khi nó tới, rồi rút ngắn thời gian sống chung với nó, hồ sơ từ 09 nguồn phỏng vấn', who:'Olivér Szolnoki',
    intro:'Rút từ 09 nguồn phỏng vấn công khai (báo Hungary có trích dẫn trực tiếp, thông cáo sau trận của Matchroom, một video phỏng vấn 7 phút bằng tiếng Anh), trải từ 06/2021 tới 06/2026. Szolnoki (huy chương đồng thế giới 2021, vô địch châu Âu 2024, vàng World Games 2025, ba danh hiệu World Nineball Tour trong hai tháng năm 2026) không dựng hình ảnh lạnh lùng. Anh gọi thẳng tên sự run, coi sai lầm là chuyện đã dự báo trước, và tự chấm điểm bằng chất lượng tập trung, không bằng tỷ số.',
    body:[
      {h:'Dự báo sai lầm trước khi vào trận, cho cả hai bên', p:'Sau khi thắng chung kết World Games 2025, lấy tấm vàng đầu tiên của bi-a Hungary tại đại hội này, anh kể lại cách nghĩ: "Tôi cố bước qua những cú hỏng của mình càng nhanh càng tốt. Tôi biết đây là trận chung kết, với cả hai đứa tôi thì có lẽ là trận lớn nhất sự nghiệp... nên tôi biết sớm muộn gì cả hai cũng rơi vào áp lực và sẽ có sai lầm. Tôi cố coi chuyện đó là tự nhiên." Mấu chốt nằm ở thì của câu: anh xếp sai lầm vào loại chuyện bình thường từ trước khi nó xảy ra. Nhờ vậy, cú hỏng không còn là bằng chứng rằng hôm nay mình tệ.'},
      {h:'Chữa cái run bằng biện pháp kỹ thuật', p:'Về cú số 9 kết thúc trận thắng Shane van Boening 11-5 ở World Pool Championship 2021, sau khi bị dẫn 1-5: "Tôi thật sự mừng vì cú số 9 cuối cùng là một cú thẳng, bởi lúc đó tôi rất hồi hộp, nhưng tôi đã để lại cho mình một quả mà tôi biết chắc mình không thể trượt." Anh không tự nhủ hãy bình tĩnh. Anh xếp thế bi sao cho cú quyết định dễ tới mức căng thẳng không đủ sức làm hỏng. Biết mình đang căng thì đừng chọn phương án cần bàn tay vững nhất; chọn phương án chịu được bàn tay đang run.'},
      {h:'Đẩy phần việc khó sang bên kia bàn', p:'Mẫu này lặp lại ở hai trận lớn nhất. Trận 2021: "Tôi tìm ra được một cú phá chạy được, nhờ đó khống chế các ván bằng cách chơi an toàn và moi cơ hội từ anh ấy. Tôi không cho anh ấy nhiều cơ hội." Chung kết World Games 2025: "May là tay người Peru có hỏng vài lần, và từ những cú đó tôi rèn ra được lợi thế, giữ tới hết trận, dù chỉ vừa đủ." Ai phải đánh nhiều cú khó hơn thì người đó chịu nhiều áp lực hơn, nên chơi an toàn ở đây vừa là chiến thuật vừa là cách phân bổ áp lực.'},
      {h:'Kể lại cú xui đủ chi tiết, kèm cả phần lỗi của mình', p:'Bán kết Spanish Open 12/2025, dẫn 9-5: "Tôi đánh một cú an toàn hoàn hảo lên bi 8, giấu sau bi 9, nhưng bi ấy chạm ba băng rồi rơi vào lỗ góc. Sau đó đối thủ làm hai cú phá và dọn, còn cú phá của tôi thì không ăn, đột nhiên thành 9-9. Nhưng may là tôi thu mình lại được và thắng." Anh không gói mọi thứ vào một chữ "xui": lời kể có đủ chi tiết kỹ thuật, có cả câu nhận phần lỗi ở cú phá hỏng. Động từ anh dùng cho việc lật lại, tiếng Hungary, nghĩa đen là nhặt mình lại.'},
      {h:'Tách kết quả khỏi chất lượng chơi', p:'Ở Vienna 11/2022, được hỏi có phải ứng viên số một cho chức vô địch không: "Với bi-a thì khó nói lắm, chỉ cần một hai lần bi lăn xui là bạn có thể chơi hoàn hảo mà vẫn thua. Nên tôi sẽ không nói mình là ứng viên số một đâu, không đời nào." Ngay câu sau anh nói rõ chỗ đặt sự chú ý: "Tôi tập trung vào trận kế tiếp, từng cú một, từng trận một. Tất nhiên là tôi đang cố thắng giải." Anh bỏ hẳn việc dự đoán kết quả, vẫn giữ tham vọng về kết quả, và neo hành động vào từng cú đánh.'},
      {h:'Chấm điểm bằng quy trình, và bằng cả một giai đoạn', p:'Sau khi thua bán kết thế giới 2021, anh tổng kết đúng ba phần: "Tôi cảm thấy suốt cả giải mình đã tập trung tốt, đã chiến đấu một cách tận tâm. Tôi có hơi thất vọng vì không vào được chung kết, nhưng tôi tiếp tục chuẩn bị cho những việc phía trước." Không có phần thứ tư để đổ lỗi hoàn cảnh. Bốn năm sau, khi tự đánh giá phong độ, anh cộng cả hai tuần lại và tính cả một kết quả không phải chức vô địch: "Ở Pro Billiard Series tôi về hạng 9, nên tôi nghĩ hai tuần vừa rồi mình đã chơi khá mạnh."'},
      {h:'Tập nhiều mà kết quả không tới thì nghỉ hẳn, đừng tăng giờ tập', p:'Cuối 2022, sau nửa năm đi giải liên tục: "Từ tháng Tư tới tháng Mười tôi đi suốt, và tôi thấy hơi kiệt sức vì tập rất nhiều mà kết quả cứ không tới. Tôi thua nhiều trận ở ván quyết định. Nên tôi nghĩ, ít nhất tôi có thể nghỉ một tháng tới một tháng rưỡi để đầu óc rời khỏi chuyện đó rồi quay lại mạnh hơn." Anh vào lại theo hai bậc: một giải nhỏ ít sức ép để lấy lại cảm giác thi đấu, rồi mới tới giải lớn. Anh không cho rằng mình tập chưa đủ: khối lượng tập đã đủ, phần thiếu nằm ở chỗ khác.'}
    ]},
  {key:'psy_pro_robbiecapito', tag:'Cơ thủ', title:'Robbie Capito: buông kỳ vọng thì tay mới được thả, hồ sơ từ 14 video/bài phỏng vấn', who:'Robbie Capito',
    intro:'Rút từ 14 nguồn công khai về Robbie Capito (sinh 2001, thi đấu cho Hồng Kông, cha mẹ người Philippines, vô địch UK Open 2024), trải từ 07/2020 tới 08/2026: bài anh tự viết trên trang Học viện Thể thao Hồng Kông, hai buổi phỏng vấn dài của Natural Angle và Absolute Pool, podcast Level 2 Billiards 49 phút, cùng SCMP, Spin.ph và các trang giải đấu. Anh coi phần tâm lý là môn học dở dang của chính mình, và lần đánh hỏng nào cũng được anh truy về chỗ tâm trí đặt sai đối tượng.',
    body:[
      {h:'Mục tiêu anh đặt trên cả danh hiệu: phần đầu óc', p:'Tháng 08/2025, được hỏi muốn gì trong hai năm tới, anh đáp: "Tất nhiên tôi muốn thêm ít nhất một danh hiệu major nữa, và giải vô địch thế giới thì lúc nào cũng nằm trong tầm mắt. Nhưng quan trọng nhất là tôi muốn khá lên về mặt tâm lý." Hai người dẫn hỏi lại tới hai lần vì tưởng nghe nhầm. Ba năm trước, khi mới sang Mỹ đánh chuyên nghiệp chưa đầy hai tháng, anh cũng lấy đúng phần ấy làm thước đo tiến bộ, không lấy thành tích: "Chưa đầy hai tháng mà tôi đã thấy phần tâm lý của mình khá lên."'},
      {h:'Đánh hỏng vì tâm trí đặt nhầm chỗ, kỹ thuật không có lỗi', p:'Trận đầu tiên gặp thần tượng Efren Reyes, anh bị dẫn 1-5 và tự mổ ra nguyên nhân: "Đầu óc tôi loạn hết cả. Nó tới mức tôi không muốn làm ông ấy thất vọng, cũng không muốn làm khán giả thất vọng, thành ra tôi không còn tập trung vào ván đấu. Tôi lại đi tập trung vào khán giả, vào Efren, hoàn toàn sai." Thứ đánh gục anh là nỗi sợ làm người khác thất vọng, còn nỗi sợ thua thì không. Anh chữa bằng một hành động vật lý: xin nghỉ giữa trận, quay lại thắng ngược 9-6, và gọi đó là "một cú gạt công tắc trong đầu".'},
      {h:'Cú vung cơ “kệ đi”: thứ khoá tay anh là cái kỷ lục sắp phá', p:'Năm 17 tuổi, bị số một thế giới Eklent Kaçi dẫn 1-7 ở giải vô địch thế giới, anh coi như đã thua rồi mới ngược dòng thắng. Bảy năm sau anh giải thích: "Khi đứng ở vòng 32 thì tôi đang sắp phá kỷ lục Hồng Kông, trong đầu quá nhiều thứ. Tôi biết mình làm được đến đâu, nhưng lúc ấy không đánh được đúng bài của mình. Cú kệ đi đó chỉ là cho phép tôi được là tôi." Ở khoảnh khắc căng nhất, câu anh tự nhủ là một mệnh lệnh kỹ thuật đúng một tầng, không dính tới cảm xúc: "chỉ cần một cú phá hay thôi".'},
      {h:'Bỏ lại cái lửa của tay cơ trẻ, đổi lấy công thức thu hẹp phạm vi', p:'"Tôi ăn thua cực kỳ, kể cả khi thắng mà đánh dở thì tôi cũng gặm nhấm cả ngày. Nhưng bây giờ ở đẳng cấp này thì không làm thế được, vì anh phải giữ bình tĩnh. Lúc trẻ thì thoát được, vì mặt bằng hồi đó chưa cao lắm, cái lửa trong người thật sự có thể làm anh thắng." Thay vào đó là một câu anh lặp gần như nguyên văn qua nhiều giải: "Tôi không đặt áp lực lên mình, cứ đánh từng trận một, từng ván một, từng viên bi một." Cụm anh chọn là "không đặt áp lực lên mình", tức chỉ nhận phần mình tự chất thêm; anh không nói là "không thấy áp lực". Anh cũng chỉ đòi bình tĩnh "đúng lúc cần", không đòi bình tĩnh cả trận.'},
      {h:'Thua thì gọi tên nguyên nhân ngoài bàn rồi cắt đúng một ngày', p:'Bị loại sớm ở Las Vegas 2022, anh không đổ cho đối thủ hay cho bàn: "Có lẽ quá nhiều chuyện trước giải làm tôi mất tập trung. Tôi cũng không biết chính xác là chuyện gì: nhà tài trợ mới, mấy trận biểu diễn trước giải, chỉ là đầu óc tôi thấy không ổn. Nhưng chuyện đó qua rồi. Tôi sẽ nghỉ một ngày, gỡ đầu ra khỏi mọi thứ, chỉnh đốn lại, rồi quay về làm việc." Anh dám nhận là chưa rõ nguyên nhân, không vội chộp một lý do nghe hợp lý. Việc hồi phục có hạn cụ thể, không kéo dài tới lúc thấy khá hơn.'},
      {h:'Tự học tâm lý bằng sách và podcast, và không giấu chỗ mình còn hỏng', p:'Được hỏi có huấn luyện viên tâm lý không, anh đáp: "Tôi cố học từ khắp mọi nơi, sách này, podcast này. Xem người ta xử lý tình huống khó thế nào rồi đưa vào lối chơi của mình ra sao, vì mỗi người có những từ khoá kích hoạt khác nhau để đưa mình vào trạng thái đó. Tôi vẫn đang ở giai đoạn hiểu chính mình nhiều hơn." Bộ công cụ ấy chưa thành áo giáp: sau vụ tranh cãi với trọng tài ở Arizona 2026, anh viết công khai "Tôi thừa nhận là lúc ấy cảm xúc đã lấn át tôi", còn về trận thua sau đó thì gọn một câu không bào chữa: "Đối thủ đơn giản là đánh hay hơn. Bi-a là thế."'},
      {h:'Ba điều lấy được cho người tập', p:'Một, đánh dở ở trận quan trọng thì hỏi tâm trí đang đặt ở đâu trước khi hỏi kỹ thuật hỏng chỗ nào; muốn cắt một chuỗi đang trôi xấu thì đứng dậy khỏi bàn, đừng cố nghĩ ra cách sửa ngay tại chỗ. Hai, thứ khoá tay thường là kỳ vọng hơn là đối thủ, nên trước trận lớn hãy viết ra mình đang mong nhận được gì rồi cố tình gạt sang một bên, đúng tinh thần "từng trận một, từng ván một, từng viên bi một". Ba, coi phần tâm lý là một môn có giáo trình và tự đi kiếm giáo trình đó. Capito đã vô địch major ở tuổi 24 mà vẫn xếp việc khá lên về tâm lý trên cả danh hiệu thế giới.'},
      {h:'US Open 2026: dẫn 7-0 vẫn không cho mình thả, rồi nói câu tự tin mạnh nhất đời', p:'Vào chung kết US Open 2026, Capito hạ Gorst 10-8 rồi Aleksa Pecelj 10-5. Lúc đang dẫn Pecelj 7-0, anh vẫn không cho mình nghỉ tay: "Cậu ấy dạo này đánh rất hay, và kể cả khi tôi dẫn 7-0, tôi biết cậu ấy vẫn quay lại được nếu tôi cho cậu ấy một cơ hội. Tôi chỉ phải giữ tập trung và tiếp tục làm đúng thứ mình đang làm." Trước trận chung kết, anh nói câu tự tin mạnh nhất trong toàn bộ tư liệu về mình: "Giờ chỉ còn đúng một trận giữa tôi và một danh hiệu major nữa. Nếu tôi đánh đúng sức mình, tôi tin không ai thắng nổi tôi." Anh thua Francisco Sánchez Ruiz 12-13 ở ván quyết định. Đặt cạnh kết quả ấy, lời tự tin nói ra trước trận là công cụ để bước vào trận, không phải lời tiên tri. Vài ngày sau, anh được chọn dự Reyes Cup 2026 và viết: "Được xướng tên cạnh Carlo Biado, người thầy của tôi, người cha của tôi trong môn này, làm khoảnh khắc này mang ý nghĩa vượt xa một suất tuyển chọn."'},
    ]},
  {key:'psy_pro_danielmaciol', tag:'Cơ thủ', title:'Daniel Maciol: quản trị năng lượng, không đấu với thần kinh, hồ sơ từ 11 video/bài phỏng vấn',
    intro:'Rút từ 11 nguồn công khai có lời trực tiếp của Daniel Macioł (Ba Lan, hạng 28 Fargo Rate), trải từ 08/2014 tới 03/2026: bốn video bản tin của Liên đoàn bi-a châu Âu EPBF thời anh còn thiếu niên, và bảy bài báo có trích dẫn trực tiếp trên AZBilliards, EPBF và Radio Kielce. Anh gần như không nói về sợ hãi hay run tay; thứ anh hay nói là độ đều, mức năng lượng và việc sửa đúng một bộ phận kỹ thuật đang hỏng.',
    body:[
      {h:'Chấm điểm bằng độ đều, không bằng đỉnh cao', p:'Sau khi đoạt hai huy chương vàng ở giải vô địch châu Âu 2026 tại Antalya, thứ anh tự khen là độ đều: "Chắc chắn đó là một trong những màn trình diễn mạnh nhất của tôi. Đánh giải kéo dài hơn một tuần thì không dễ, mà tôi thấy mình cực kỳ đều ở từng trận một. Tôi không có lúc lên lúc xuống nào cả... Tôi cũng tự hào về cách mình quản lý năng lượng." (EPBF, 11/03/2026). Thước đo anh đặt cho bản thân là khoảng chênh giữa trận tốt nhất và trận tệ nhất.'},
      {h:'Hồi phục là một hạng mục có chỗ trong lịch', p:'Buổi sáng ngày anh vô địch 10 bi châu Âu 2026, anh vừa thua một trận 8 bi rất tệ. Anh kể lại đủ bốn nhịp: "Sáng nay tôi đánh một trận 8 bi rất tệ và tôi thấy rất tệ, và sau trận đó tôi cố hồi lại tốt nhất có thể, và tôi làm được, nên các trận sau đánh dễ hơn hẳn với tôi." (AZBilliards, 06/03/2026). Chiều đó anh thắng ba trận cuối với tổng tỷ số 24-5. Thứ anh mô tả là một khoảng thời gian dành riêng để hồi phục, đặt xen vào giữa các trận; trận thua vẫn làm anh thấy rất tệ.'},
      {h:'Chẩn đoán bằng bộ phận kỹ thuật, không bằng tâm trạng', p:'Bị Diego Pedro Simon dẫn 0-3 ở tứ kết rồi thắng 9-3, bản tường thuật của anh không có chữ nào về cảm xúc: "Cậu ấy vào trận cực chắc, dọn trọn hai ván, còn tôi hỏng một cú phá nên cậu ấy dẫn 3-0. Tôi biết cậu ấy đang phá bi rất tốt và tôi cũng cần cải thiện cú phá của mình. Điều đó đã xảy ra, tôi bắt đầu phá tốt hơn." (AZBilliards, 09/03/2026). Khi bị đuổi từ 8-5 về 8-7 ở chung kết đồng đội thế giới, anh cũng nói theo lối ấy: "tới một lúc thì cú mở bi của tôi ngừng ăn" (Radio Kielce, 28/07/2024). Chẩn đoán kiểu này giữ cho vấn đề còn sửa được ngay trong trận.'},
      {h:'Bị dẫn hay đang dẫn đều chỉ một câu: chờ cơ hội của mình', p:'Bị Felix Vogel dẫn 1-4 ở chung kết Euro Tour Tallinn 2024 rồi thắng ngược 9-7, công thức anh nêu chỉ có hai vế: "Tôi cố giữ tập trung và chờ cơ hội của mình, rồi tôi đánh được vài ván tốt liên tiếp ở cuối trận." (AZBilliards, 17/02/2024). Hai năm sau, lúc đang dẫn ở chung kết 9 bi châu Âu, anh tả trạng thái của mình bằng một câu rất nhạt: "Jonas không kiếm được nhiều điểm nên tôi thấy khá ổn với thế dẫn của mình, rồi từng bước một, tôi tiến gần hơn và gần hơn." (AZBilliards, 10/03/2026).'},
      {h:'Áp lực được nêu tên rồi bỏ qua ngay trong cùng một câu', p:'Lần duy nhất trong toàn bộ tư liệu anh dùng chữ áp lực về bản thân là sau trận chung kết 10 bi thắng trắng: "Có lẽ áp lực đè lên tôi nhiều hơn, nhưng tôi chỉ cố giữ tập trung và chơi thứ bi-a của mình." (AZBilliards, 06/03/2026). Anh thừa nhận vị thế kèo trên là gánh nặng thật, rồi xử lý bằng một cách không có gì đặc biệt: không kỹ thuật thở, không câu thần chú, không nghi thức. Với người đã quản trị trạng thái ở tầng nền, cái neo lúc căng có thể chỉ mỏng đến thế.'},
      {h:'Tự đánh giá lạnh, kể cả giữa lúc thắng đậm nhất', p:'Vừa lấy hai tấm vàng châu Âu, anh vẫn nói về giải kế tiếp bằng dữ kiện, không rào bằng lời khiêm tốn: "Ở đây không đông người lắm vì trùng lịch với European Open, nên tôi thấy dàn thí sinh không mạnh như thường lệ." Rồi anh gọi thẳng mùa cũ của mình là tệ, kèm số: "Năm ngoái ở sân chơi này tôi khá tệ, chắc chỉ đúng một lần vào tới tứ kết. Mà tôi có thể làm tốt hơn thế." Đang thắng, anh vẫn chủ động đưa may mắn vào bản tự đánh giá: "nhiều thứ đã thuận cho mình, ở những trận như thế thì mình cũng có phần may" (EPBF, 11/03/2026).'},
      {h:'Thang thời gian dài, và mục tiêu mới đặt ngay khi vừa đạt mục tiêu cũ', p:'Câu đầu tiên sau danh hiệu Euro Tour đầu đời không nói về trận chung kết vừa xong: "Tôi nhớ hồi 15 tuổi tôi đánh giải Euro Tour đầu tiên của mình, và mục tiêu khi đó là vào tới vòng 32. Vậy mà sau tám năm, cuối cùng tôi cũng vào được một trận chung kết và thắng nó." (AZBilliards, 17/02/2024). Ngay sau tấm vàng 10 bi 2026, khi giải còn nhiều ngày, anh lập tức đặt mục tiêu mới để phần còn lại không rơi vào trạng thái đã xong việc: "mục tiêu của tôi, sau danh hiệu này, là thành cơ thủ xuất sắc nhất giải, nên tôi sẽ dành thêm thời gian hồi phục nữa."'},
      {h:'Không đặt mục tiêu cho cả năm, chỉ đặt cho từng giải', p:'Trở lại sau kỳ nghỉ hè, tại Longoni Italian Open ở Treviso (21/08/2026), Macioł được hỏi về mục tiêu mùa giải và trả lời thẳng là không có: "Tôi không tự đặt cho mình mục tiêu cụ thể nào cho cả năm. Mấy tháng tới có quá nhiều giải nên tôi chỉ cố tập trung vào từng giải một." Anh coi kỳ nghỉ giữa mùa là một quãng có tính toán trong lịch: "Kỳ nghỉ hè rất quan trọng với tôi; tôi có thời gian rảnh nên dành nó để tập, ở bên bạn bè, bên vị hôn thê, nên tôi thấy mình đã sẵn sàng cho những giải sắp tới." Đặt cạnh thói quen đặt mục tiêu cụ thể tới mức lẻ ngay giữa một giải đang diễn ra (như ở mục “Bị dẫn hay đang dẫn” bên trên), anh nhiều khả năng chia độ mục tiêu theo thang thời gian: càng gần càng cụ thể, càng xa càng để trống.'},
    ]},
  {key:'psy_pro_jundelmazon', tag:'Cơ thủ', title:'Jundel Mazon: bình tĩnh trước, tự tin sau, hồ sơ từ 4 bài phỏng vấn', who:'Jundel Mazon',
    intro:'Rút từ 06 trích dẫn thật trong 04 bản tin có lời trực tiếp của Jundel “Janno” Mazon (Philippines, hạng 29 Fargo Rate, rating 820), trải từ 08/2010 tới 10/2011. Mazon không có buổi phỏng vấn dài nào bằng tiếng Anh trên mạng công khai, nên tư liệu mỏng, nhưng sáu câu ấy nhất quán hiếm thấy: thắng thì gọi là may, thua thì khép lại trong một câu, và sự tự tin luôn đến sau sự bình tĩnh.',
    body:[
      {h:'Thứ tự phục hồi: bình tĩnh, vào guồng, rồi mới tin mình thắng được', p:'Chung kết Guinness World Series of Pool 10 bi tại Jakarta ngày 31/07/2010, Mazon bị chủ nhà Irsal Nasution dẫn 1-5 trước một khán đài cổ vũ đối thủ, rồi thắng liền 08 ván để kết thúc 10-5. Anh kể lại: "Chắc chắn đó là một trận leo dốc rất khó, nhưng tôi lấy lại được sự bình tĩnh của mình ở khúc giữa trận. Từ lúc đó trở đi tôi vào guồng, và chính lúc ấy tôi biết mình có cơ." Ba mốc nằm gọn trong một câu, và thứ tự của chúng đáng học nhất: trong lời kể của Mazon, tự tin chỉ xuất hiện khi cỗ máy đã chạy, không đóng vai khởi động. Người đang bị dẫn mà đi tìm tự tin trước là chạy ngược chiều với mô tả này.'},
      {h:'Trận lật ngược được kể bằng việc mình làm, không bằng việc đối thủ sụp', p:'Vế cuối của cùng câu trên là "Thế nên tôi cứ đẩy tiếp cho tới tận cùng." Đối thủ lúc đó đang dẫn 5-1, có khán đài, và theo bản tin thì đã sụp hẳn sau khi bị gỡ, vậy mà lời Mazon không có chữ nào về chuyện đó. Anh chỉ tả việc của chính mình. Suy ra từ đó (không phải lời Mazon), cơ thủ giữ điểm tựa ở phía trong sẽ không mất điểm tựa khi đối thủ hồi phong độ, còn người treo nó vào phong độ bên kia bàn thì mất ngay.'},
      {h:'Lần duy nhất anh tuyên bố tự tin, và cái bảo hiểm giấu trong đó', p:'Sau khi hạ Dominic Ting 9-1 để vào vòng chính Philippine Open, ngày 01/04/2011 anh nói với GMA News: "Mức tự tin của tôi đang rất cao. Tôi tin là tôi thừa sức hạ được anh ta. Nếu anh ta có thắng tôi thì tôi nghĩ đó chỉ là ăn may thôi." Chỗ mạnh nằm ở câu sau: anh rút trước ý nghĩa của viễn cảnh thua, biến nó thành chuyện may rủi, không để nó thành bằng chứng đối thủ hơn mình. Thắng thì đúng dự kiến, thua thì không đụng tới lòng tin vào năng lực, một dạng bảo hiểm tâm lý dựng sẵn trước khi vào trận.'},
      {h:'Nhưng khi thắng thì lại tự gọi là ăn may', p:'Sáu tháng sau, thắng đồng hương Lee Vann Corteza 11-10 ở bán kết China 9-Ball tại Hợp Phì ngày 07/10/2011, anh nói: "Toàn là may thôi. Tôi mong cái may này còn theo tôi tới trận chung kết gặp Chao Fong Pao." Anh dùng cùng một chữ “may” theo hai chiều ngược nhau: đối thủ thắng mình là may, mình thắng cũng là may. Chiều nào cũng che chắn: chiều thứ nhất chặn thất bại làm hỏng lòng tin, chiều thứ hai chặn chiến thắng làm phồng kỳ vọng ngay trước một trận chung kết. Hai chiều ấy mâu thuẫn thật trong tư liệu, nên bài nêu cả hai, không chọn bừa một bên.'},
      {h:'Trận thua: chẩn đoán bằng thứ tự, rồi khép lại trong bốn chữ', p:'Thua Chao Fong Pao 8-11 ở chung kết ngày hôm sau, sau khi bị dẫn 4-1 rồi 9-4, anh nói với huấn luyện viên: "Đuổi theo cực khó, tại ông ấy vượt lên trước ngay từ đầu." Anh không nêu một cú hỏng nào, chỉ nêu cấu trúc trận. Đối chiếu với trận thắng 2010 thì khác biệt lộ ra: năm 2010 anh có một khúc giữa trận để lấy lại bình tĩnh, năm 2011 thì không. Rồi anh nói thêm đúng một câu: "Thôi để lần sau gỡ lại." Chỉ vài phút sau khi mất 8.000 đô la chênh lệch tiền thưởng, lời anh đã hướng về giải sau. Cách này giữ cho tâm lý không lún, nhưng nếu chỉ có thế thì lỗi vẫn nguyên ở giải kế tiếp.'},
      {h:'Thang đo giá trị: chất lượng đối thủ, và những người không bỏ rơi mình', p:'Về danh hiệu lớn đầu tiên, anh nói với Inquirer ngày 01/08/2010: "Danh hiệu này rất đặc biệt, vì đó là danh hiệu đầu tiên của tôi, và còn vì giải này có rất nhiều tay cơ lớn", và "Chiến thắng này dành cho đồng bào tôi, nhất là những người không bỏ rơi tôi ngay cả trong lúc tôi chẳng thắng được gì." Anh đo giá trị bằng mật độ đối thủ mạnh, không bằng 40.000 đô la tiền thưởng. Vế "trong lúc tôi chẳng thắng được gì" là câu duy nhất trong toàn bộ tư liệu chạm tới quãng dài trước đó của đời anh.'},
      {h:'Ba chỗ trống phải thừa nhận, không lấp bằng suy đoán', p:'Tư liệu công khai về Mazon không trả lời được ba câu hỏi trọng yếu: anh hồi hộp tới mức nào, anh làm gì trước mỗi cú đánh, và anh nghĩ gì về khán giả chống lại mình. Trận lớn nhất đời anh diễn ra trước một khán đài Indonesia cổ vũ đối thủ, và anh không nói một chữ nào về khán đài ấy. Toàn bộ 06 trích dẫn đều rơi vào 14 tháng của 2010-2011, không có lời nào sau đó dù anh vẫn đang ở hạng 29 thế giới. Lấp các chỗ trống này là bịa, nên bài để trống.'},
    ]},
  {key:'psy_pro_davidalcaide', tag:'Cơ thủ', title:'David Alcaide: coi tập trung là lượng hữu hạn, và cắt mọi thứ nằm ngoài mặt bàn, hồ sơ từ 11 video/bài phỏng vấn', who:'David Alcaide',
    intro:'Rút từ 11 nguồn công khai (bốn bài viết có trích dẫn trực tiếp của World Nineball Tour, Matchroom và báo Tây Ban Nha Bola-8; bảy video và podcast tiếng Anh), trải từ 11/2011 tới 04/2026. Alcaide (vô địch World Pool Masters 2017 và 2019, European Open 2023, Philippines Open 2025, người lớn tuổi nhất từng đoạt một danh hiệu Matchroom Major) không dựng niềm tin bằng câu “tôi giỏi nhất”. Anh nói thẳng điều ngược lại, rồi dựa vào một tiêu chí tự chấm không dính tới kết quả và một kỷ luật cắt bỏ mọi thứ nằm ngoài mặt bàn.',
    body:[
      {h:'Nền tự tin dựng ngược với Filler', p:'Bốn ngày sau chức vô địch European Open 2023, được hỏi đã quen với áp lực đồng hồ đếm giờ chưa, anh trả lời: "Nếu tôi trượt thì thôi, tôi biết tôi không phải tay cơ giỏi nhất thế giới, nhưng tôi luôn cố hết sức mình." Ở điểm này anh khác hẳn Joshua Filler, người tự tuyên bố mình là số một để lấy nhiên liệu thi đấu. Tiêu chí của Alcaide được anh nói rõ hai năm sau: "Khi mang cúp về nhà, tôi muốn cảm thấy mình đã cho đi 100%." Thước đo ấy không phụ thuộc vào đối thủ hay bảng điện tử, nên vẫn dùng được ở những ngày thua.'},
      {h:'Câu tự nhắc gọi đúng tên mình, và ra lệnh cho thân thể', p:'Kể lại cú khó nhất trận chung kết European Open 2023, lúc đang bị dẫn 11-12 với bi cái nằm sát băng: "Nhưng tôi tự nhủ: David, đây là cú phải đánh, đừng đi tìm cú khác, đây mới là lựa chọn đúng. Được rồi, đừng lo, tập trung vào đúng cú này thôi. Đừng động đậy lúc đánh, đừng động đậy." Câu ấy có hai lớp: anh gọi chính mình bằng tên riêng ở ngôi thứ hai, và nội dung là một mệnh lệnh cơ học, không phải lời trấn an. Nhóm của anh dùng chung khuôn ấy: Sánchez Ruiz cũng nhắc anh đúng dạng đó, "David, thả lỏng ra."'},
      {h:'Nghĩ tới suất tuyển là thua, và anh nêu cả mốc thời gian', p:'Luận điểm anh lặp lại nhiều nhất, ở ba nguồn cách nhau hai năm: "Nếu đang nghĩ \'ồ, thắng vòng này thì mình có cửa vào Mosconi\', bạn thua. Lúc nào cũng thua." Anh còn nêu một quan sát đối chiếu được: "Sau tháng Tám là trình độ các cơ thủ tụt xuống. Mà biết vì sao không? Họ bắt đầu nghĩ tới Mosconi, bắt đầu soi đối thủ." Rồi anh tự áp vào mình bằng một tỷ lệ: "Không thể cho 100% nếu 85% ở mặt bàn còn phần còn lại nhìn sang bảng xếp hạng." Mức bào mòn chỉ 15% ấy anh đã coi là không chấp nhận được.'},
      {h:'Không tra đối thủ vòng sau trước khi đi ngủ', p:'Nguyên tắc trên thành một thói quen dễ bắt chước: "Có những hôm vừa lọt vào vòng 64, chúng tôi đi ăn tối rồi về phòng đi ngủ. Tôi không muốn biết đối thủ vòng 64 của mình là ai. Đến lúc dậy tôi mới cầm điện thoại lên và biết à, mình đánh lúc 11 giờ, gặp người này." Anh cũng không bao giờ xem nhánh thua: "Không bao giờ xem nếu thua thì mình rơi xuống đâu." Biết đối thủ thì được, miễn đúng lúc: buổi tối là vùng cấm, sáng ngày thi đấu thì được.'},
      {h:'Đọc thần kinh đối thủ rồi chỉnh mức rủi ro', p:'Ở chung kết Philippines Open 2025 gặp một người lần đầu vào chung kết Major, anh thừa nhận mình không đúng sức: "Tôi hỏng mất ba bốn ván. Nhưng cứ mỗi lần tôi đánh hỏng, tôi lại nhìn sang, thấy cậu ấy đang rất căng. Vì thế hễ vào thế an toàn là không để lại cho cậu ấy bất cứ cú dễ nào." Quy tắc hai phần anh rút ra: "Nếu gặp Shane, Ko Pin-Yi, Jason, Filler hay Fedor thì phải liều nhiều cú hơn. Nhưng với người lần đầu vào chung kết thì có lẽ cách nghĩ đúng là đừng để lại cho họ cú nào dễ cả." Anh thắng trận đó 13-3.'},
      {h:'Tách kết quả khỏi chất lượng chơi, coi đó là đặc tính của môn', p:'Cùng một mệnh đề xuất hiện ở ba nguồn khác nhau: "Bi-a là môn duy nhất mà bạn vừa vô địch xong thì giải sau có thể thua ngay vòng đầu, snooker không thế, carom không thế, các môn khác trên đời cũng không thế." Bản anh áp cho mình: "Thắng hay thua ở vòng nào cũng chẳng nói lên điều gì. Có hôm cảm giác rất tốt mà vẫn dừng ở vòng 32, có hôm cảm giác chẳng ra gì mà lại thắng." Mệnh đề ấy làm đúng một việc: không cho một trận thua sớm trở thành bằng chứng rằng mình đã tệ đi.'},
      {h:'Tuổi tác bị bác bỏ, và thước đo cuối cùng không phải cúp', p:'Vô địch European Open ở tuổi 44 rồi Philippines Open ở tuổi 46, anh nói: "Nhiều người mặc định rằng qua tuổi 40 là cơ hội giảm đi so với những tay trẻ. Nhưng năm ngoái tôi chứng minh điều ngược lại. Thành công của tôi đến từ làm việc miệt mài, không phải từ tuổi tác." Ở ván quyết định trận gặp thần đồng 16 tuổi Jaybee Sucal, anh bước tới tháo hộ đầu cơ nhảy bị kẹt của đối thủ trong lúc đồng hồ đang chạy, rồi giải thích: "Với tôi đó mới là chiếc cúp lớn nhất: đến khi sự nghiệp khép lại, tôi muốn nói được rằng tôi đã tôn trọng tất cả các cơ thủ." Sự tôn trọng ấy không thay cho khát khao thắng; từ năm 2011 anh đã nói "Ở trên bàn thì tôi không có bạn."'},
      {h:'Tự tin cộng dồn trong một ngày ba trận, và vẫn không cho phép nghĩ tới chức vô địch', p:'US Open 2026 ở Frisco, Texas: Alcaide loại đương kim vô địch kiêm số 1 thế giới Aloysius Yapp ở vòng 64, rồi thắng tiếp Chang Yu-Lung và Jayson Shaw trong cùng một ngày để vào tứ kết. Anh tả một đường đi lên đo được, không có bản lĩnh dựng sẵn từ đầu: "Một ngày dài với ba trận rất nặng, nhưng giờ tôi thấy rất ổn. Trận đầu cú phá bi của tôi không ăn, nhưng tới cuối ngày thì nó khá lên nhiều. Tôi thấy mình khá lên sau từng trận và tự tin hơn sau mỗi lần thắng." Rồi anh tự chặn mình lại đúng theo nguyên tắc không nghĩ tới suất tuyển hay vòng sau đã nêu ở trên: "Tôi chưa muốn nghĩ tới chuyện vô địch, dù tất nhiên nếu được thì sẽ rất đặc biệt. Tôi vẫn nhớ hồi thấy bạn tôi Francisco vô địch giải này năm 2022, nó đặc biệt với cậu ấy thế nào. Tôi rất muốn được nếm cảm giác đó." Hai ngày sau anh dừng ở bán kết, thua 6-10 trước chính Sánchez Ruiz: nguồn cảm hứng và người chặn đường là cùng một người.'},
    ]},
  {key:'psy_pro_xuezhenqi', tag:'Cơ thủ', title:'Xue Zhenqi: đổi thước đo thắng thua, không cố nâng niềm tin, hồ sơ từ 7 video/bài phỏng vấn', who:'Xue Zhenqi',
    intro:'Rút từ 07 nguồn công khai có lời trực tiếp của Xue Zhenqi (薛珍麒, Trung Quốc, Fargo 820), trải từ 03/2025 tới 07/2026: ba buổi phỏng vấn video có phụ đề in sẵn (hai của kênh giải Duya, một buổi 12 phút của Tân Văn Tân Vân) và bốn bài báo Trung Quốc có trích dẫn trực tiếp. Anh giữ được bình tĩnh bằng cách đổi hẳn thứ được đem ra đo thắng thua, không bằng cách nâng niềm tin vào bản thân, và anh chỉ làm phép đổi đó sau khi đã gọi tên xong lỗi của mình.',
    body:[
      {h:'Áp lực đến từ chính mình', p:'Tháng 3/2025 anh đi từ vòng loại vào tới chung kết giải 2 triệu tệ, gặp cơ thủ số một Trung Quốc biệt danh “Sở Bá Vương”, rồi thua ở ván thứ 40. Ngay sau trận, phóng viên hỏi có thấy áp lực khi đấu người đó không. Anh đáp: "Áp lực thì không đến mức gọi là áp lực. Thật ra áp lực không đến từ anh ấy, nó đến từ chính tôi." Anh xếp cảm giác khi đấu đối thủ dưới mức đáng gọi là áp lực, rồi chỉ thẳng chỗ áp lực thật nằm; anh không nói là mình hết sợ người đó.'},
      {h:'Cơ chế hỏng gói trong một câu: có ý nghĩ là đánh không nổi', p:'Anh tả được cả thứ tự các bước hỏng, ngoài phần cảm giác: "Kể cả nửa sau trận đấu, tôi thấy… chắc là trong đầu đã có ý nghĩ rồi, thế là thấy đánh không nổi nữa." Chữ “ý nghĩ” ở đây là bắt đầu nghĩ tới kết quả. Anh không chống lại nó bằng ý chí như nhiều cơ thủ khác: "Nhưng đến trận chung kết rồi thì làm sao mà không có ý nghĩ gì được, phải không. Đó là lẽ thường của con người." Anh nhận là không làm im được trong đầu, rồi đi đường khác.'},
      {h:'Áp lực cuối trận là hoá đơn của sự cẩu thả lúc đang dẫn', p:'Được hỏi lúc bị đuổi điểm có áp lực tâm lý không, anh trả lời bằng một câu chẩn đoán, không than: "Vì trong lúc anh đang dẫn cách biệt lớn, thực chất là các chi tiết nhỏ đã không được kiểm soát cho tới nơi; đến về sau anh sẽ thấy có áp lực." Theo cách anh mô tả, áp lực cuối trận là triệu chứng, nguyên nhân nằm từ trước. Chỗ phải làm việc vì thế là lúc đang dẫn 6-1 và thấy dễ chịu nhất, trước khi bảng điểm sát nút.'},
      {h:'Đóng lại trận thua theo đúng ba bước, không được đảo thứ tự', p:'Bước một, nhận trạng thái thật: "Anh bảo không hụt hẫng à? Nói vậy chắc chắn là nói dối." Bước hai, gọi tên lỗi khi bị hỏi về cú bi số 7 làm anh mất chức vô địch: "Ông trời đã cho tôi cơ hội rồi, mà tôi không nắm được." Bước ba, và chỉ sau hai bước trên, mới đổi thước đo: "Tôi đã thắng rồi. Vì tôi đã thắng được rất nhiều người ủng hộ tôi. Rồi đi được tới bước này, tôi cũng đã thắng được chính mình rồi." Câu cuối đứng một mình là lời tự an ủi rẻ tiền; đứng sau hai bước kia thì thành một thao tác đóng sổ đúng cách.'},
      {h:'Tự hạ cấp mình đúng lúc nổi tiếng nhất', p:'Tháng 5/2025, khi vừa có thêm hơn một triệu người theo dõi và sắp khoác áo đội tuyển quốc gia, anh nói: "Tôi thấy tư cách hiện giờ của tôi nhất định không phải là một cơ thủ đủ tư cách… Bây giờ tôi chắc chỉ tính là một người làm nội dung mạng đủ tư cách thôi." Anh khai luôn lý do: bận, ít tập, không chuẩn bị đủ cho giải. Suy ra từ đó (anh không tự nói): người đã tự tuyên bố mình chưa đủ tư cách thì bước vào bàn đấu không còn gì để mất, kết quả tốt nào cũng là thặng dư.'},
      {h:'Đám đông vừa là chỗ dựa vừa là món nợ', p:'Anh đưa hẳn khán giả vào định nghĩa thắng thua: "Tuy Chu Bỉnh Kiệt rất giỏi… nhưng tôi cảm thấy người hâm mộ ở sân có khi lại ủng hộ tôi nhiều hơn." Cũng trong câu trả lời ấy, chỉ vài giây sau, anh nói ra cái giá: "Lần này tôi cảm thấy vì tiếng hò của người hâm mộ quá lớn, nên từ đầu tới cuối tôi đều thấy thật ra mình đang đánh vì người hâm mộ." Đặt cạnh câu về “ý nghĩ” ở trên, rất có thể chính món nợ với đám đông đã chen vào đầu anh; đây là suy luận, anh không tự nối hai câu đó.'},
      {h:'Hai trận thua giống hệt nhau, cách nhau 12 năm', p:'Anh đến với bi-a năm 13 tuổi sau khi bố mẹ ly hôn, chưa từng có thầy, bố phản đối tới tận năm anh 30 tuổi, năm 2019 trong người chỉ còn 2.000 tệ. Năm 2013 anh thua chung kết snooker toàn tỉnh Quảng Đông cũng vì đúng một quả bi cuối: "Tôi cũng chỉ cần đánh vào một quả bi thôi… Mà tôi không đánh vào, rồi thua. Ngồi lì ở đó chừng một tiếng đồng hồ, đứng dậy thì cả lưng ướt sũng." Rồi anh chốt lại cách mình nhìn những trận như thế: "Vận động viên nào cũng sẽ có trải nghiệm kiểu này. Không có trải nghiệm này thì rất khó lên tới đỉnh."'},
    ]},
  {key:'psy_pro_leevanncorteza', tag:'Cơ thủ', title:'Lee Vann Corteza: gỡ áp lực ra khỏi mình rồi mới đánh, hồ sơ từ 9 nguồn phỏng vấn', who:'Lee Vann Corteza',
    intro:'Rút từ 09 nguồn có lời trực tiếp của Lee Vann “The Slayer” Corteza (Philippines, hạng 32 Fargo Rate, rating 820), trải từ 12/2009 tới 08/2025, dày nhất là bài hồ sơ dài của Billiards Digest tháng 08/2010. Corteza là mẫu ngược với Joshua Filler: anh chủ động gỡ áp lực khỏi mình trước, không lấy hồi hộp làm nhiên liệu, và sự tự tin của anh phải được nạp bằng một chiến thắng cụ thể.',
    body:[
      {h:'Chuỗi bốn bước: gỡ áp lực, tận hưởng, thả lỏng, rồi mới tập trung', p:'Sau khi vô địch China Open 9 bi tại Thượng Hải tháng 05/2013, trận có 12 trên 17 ván là phá bi rồi dọn bàn (break-and-run), anh nói: "Giải này khó lắm, có quá nhiều tay cơ giỏi. Tôi đã cố để mình không bị đè dưới áp lực và tôi thật sự tận hưởng trận đấu này. Đó là một trong những chìa khoá của hôm nay. Tôi đã thả lỏng. Và chính điều đó giúp tôi giữ được tập trung suốt cả trận." Chuỗi này chạy đúng một chiều, và tập trung đứng ở cuối chuỗi: tập trung sinh ra khi đã thả lỏng, không bị ép ra bằng ý chí ngay từ đầu. Lời anh là đã cố để không bị đè dưới áp lực, tức có thấy áp lực và phải làm việc với nó; sự thả lỏng ấy không phải đặc ân bẩm sinh.'},
      {h:'Tự tin được nạp bằng một trận thắng có sức nặng', p:'Ba lần khai ở ba giải, ba nguồn, ba năm khác nhau đều cùng một cấu trúc. Sau chức vô địch quốc gia 12/2009, khi phải qua bán kết gặp cựu số 1 thế giới Dennis Orcollo: "Trận gặp Dennis khó lắm. Nhưng khi hạ được anh ấy rồi thì tôi thở phào được một chút và thấy tự tin hẳn khi bước vào chung kết." Sau US Open 10 bi 05/2010, giải anh phải thắng Shane Van Boening 9-8 ở nhánh thua để có suất: "Tôi có được sự tự tin sau khi thắng Van Boening." Và sau China Open 2013: "nó sẽ cho tôi rất nhiều tự tin trong những tháng sắp tới." Thắng trước, tự tin sau, ngược hẳn Filler, người tự tuyên bố tự tin như điều kiện làm việc rồi mới bước vào giải. Suy ra từ đó (không phải lời Corteza): với kiểu vận hành này, gặp đối thủ mạnh ở vòng ngoài là dịp nạp nhiên liệu, không phải xui.'},
      {h:'Cú trượt: cười xoà ra ngoài, ghi nợ bên trong, trong cùng một câu', p:'Nói với Billiards Digest tháng 08/2010: "Nếu tôi trượt, tôi cười xoà cho qua. Nhưng tận đáy lòng, tôi muốn có thêm một cơ hội nữa để chứng minh rằng tôi ăn được cú đó. Tôi nghĩ theo hướng tích cực. Tôi là một tay cơ rất lì." Hai phần của câu làm hai việc ở hai thời điểm khác nhau: phần cười xoà dập cảm xúc ngay tại bàn để cú hỏng không lây sang cú sau, phần đòi thêm cơ hội giữ lại chỗ cần sửa cho sau trận. Chỉ có phần đầu thì thành dễ dãi với mình; chỉ có phần sau thì mang cơn tức đi hết trận.'},
      {h:'Vẻ ngoài thư thái là thật, và độ căng bên trong cũng thật', p:'Bill Stock, giám đốc giải US Open 10 bi, mô tả: "Với đa số người xem qua loa thì trông anh ta thư thái vì hay cười, nhưng khi anh ta cúi xuống trên bi cái để chuẩn bị đánh thì độ tập trung là cực cao. Nhìn vào mắt là thấy." Ralf Souquet nói thêm về tác động lên đối thủ: "Trông anh ta lúc nào cũng như thể không thể trượt được... Cái khí thế tích cực của anh ta ở bàn làm đối thủ khó chơi hơn." Hai lời ấy của người khác, không phải của Corteza, nhưng khớp với bản tin AZBilliards ngày anh hạ Filler 11-4 ở chung kết Derby City Classic 2020 với chỉ số TPA .978: "Corteza là tay cơ điềm tĩnh nhất dưới áp lực trong tất cả những người đang chơi."'},
      {h:'Cột mốc luôn tự dời, và thang đo là chất lượng đối thủ, không phải tiền', p:'Ngay sau danh hiệu quốc tế lớn nhất tính tới lúc đó, anh đã dời đích: "Sau khi thắng US Open 10 bi, tôi nhận ra là mình đã làm được. Nhưng rồi tôi lại nhận ra mình vẫn chưa thắng US Open 9 bi. Tôi vẫn còn đói lắm." Anh cũng không định giá chiến thắng bằng tiền: "Thắng một giải mà anh phải đấu với những tay cơ giỏi nhất thế giới là một thành tựu rất lớn." Với 40.000 đô la tiền thưởng China Open 2013 trong tay, thứ anh nêu ra lại là khoảng cách thời gian: "Đã ba năm rồi tôi mới thắng một giải lớn." Cơn đói ấy chưa dừng sau 16 năm: ở tuổi 46, tháng 08/2025 anh vẫn hạ liền Lauro Bongay, cựu vô địch thế giới Carlo Biado và James Aranas để vào vòng 32 một giải trong nước.'},
      {h:'Gốc rễ của sự lì: chuyến đi “một tuần” kéo dài hai năm', p:'Corteza không lớn lên trong túng thiếu (cha là kỹ sư, gia đình trung lưu ở Davao), và anh bỏ học vì cái thú thắng độ, không vì nghèo. Về cách rời nhà năm 16 tuổi: "Tôi bảo mẹ là có giải đấu trên Manila. Mẹ hỏi: Con đi bao lâu? Tôi nói một tuần." Chuyến đi ấy kéo dài hai năm, tập 10 tiếng mỗi ngày, đánh độ liên tục, không một lần gọi về nhà. Nơi anh đánh: "Mấy tiệm bi-a hạng bét. Đó là những nơi nguy hiểm. Toàn dân uống rượu và mang dao." Suy ra từ đó (không phải lời Corteza), khả năng cố để không bị đè dưới áp lực nhiều khả năng được rèn ở chính những nơi ấy, nơi mỗi ván thua là mất tiền thật trước mặt những người mang dao; so với đó, một trận chung kết có trọng tài là môi trường an toàn.'},
      {h:'Ba chỗ trống phải thừa nhận, không lấp bằng suy đoán', p:'Tư liệu công khai về Corteza không trả lời được ba câu hỏi: anh làm gì trong mấy giây trước khi cúi xuống, anh xử lý một trận thua lớn ra sao, và khán giả ảnh hưởng tới anh thế nào. Anh về nhì World 10-ball 2009 trước Mika Immonen ngay trên sân nhà Philippines mà không có một lời nào về trận đó; câu duy nhất chạm tới thất bại là câu “cười xoà”, nói về một cú đánh, không nói về một trận. Tư liệu cũng lệch nặng về quãng 2009-2013, từ 2014 tới nay chỉ có đúng một trích dẫn ngắn dù anh vẫn đang ở hạng 32 thế giới. Lấp các chỗ trống này là bịa, nên bài để trống.'},
    ]},
  {key:'psy_pro_moritzneuhausen', tag:'Cơ thủ', title:'Moritz Neuhausen: điều kiện hoá bản thân để trạng thái ngoài bàn không lọt vào trong bàn, hồ sơ từ 14 video/bài phỏng vấn', who:'Moritz Neuhausen',
    intro:'Rút từ 14 nguồn công khai có lời trực tiếp của Moritz Neuhausen (Đức, hạng 33 Fargo Rate, MVP Mosconi Cup 2025, vô địch European Open 2026), trải từ 09/2022 tới 07/2026: ba podcast tiếng Anh dài (The Boom & Freezer Show 111 phút, Doggin\' It 71 phút và 32 phút), phỏng vấn ngay sau lễ trao cúp của Matchroom, ba đoạn phỏng vấn ngắn của The Sharkstream, và bốn bản tin có trích dẫn trực tiếp. Anh dựng một hệ thống hằng số quanh mình để trạng thái trong bàn tách hẳn khỏi mọi thứ xảy ra ngoài bàn, thay cho việc cố tìm sự bình tĩnh.',
    body:[
      {h:'Nguồn áp lực duy nhất là chính mình', p:'Sau lần đầu dự Mosconi Cup và đoạt luôn MVP, anh rút ra một kết luận về chính mình, không về đám đông: "Tôi đã chờ đợi một mức áp lực cao ngất trời, không tưởng tượng nổi. Nhưng rồi tôi bắt đầu nhận ra rằng không ai đặt áp lực lên tôi nhiều bằng chính tôi. Không một ai. Có thể có 10.000 người gào vào tai tôi, tôi vẫn thấy rằng chỉ cần tôi hài lòng với cách mình đánh thì tôi chẳng bận tâm họ nói gì." (The Boom & Freezer Show, 12/2025). Danh sách người có quyền chấm điểm anh chỉ gồm chính anh, huấn luyện viên, và vài cơ thủ anh tin.'},
      {h:'Giảm số biến số trong đời xuống mức tối thiểu', p:'Anh mang đúng một cái gối đi khắp nơi, đeo đúng một cái mặt nạ ngủ, ăn gà với khoai tây suốt mấy tuần liền: "Đi đâu tôi cũng có đúng cái gối đó, vì tôi biết đó là hằng số của mình. Ở đây không có biến số nào cả. Nó an toàn." Anh nêu đích đến của cả việc ấy bằng một ví dụ: "Giả sử có người tông vào xe của tôi, tôi ở nhà không còn xe nữa, rồi tôi đi tới quán bi-a, tôi vẫn sẽ đánh hay, đơn giản vì tôi đã tập cho mình luôn nghĩ theo một kiểu nhất định." Rồi anh chỉ thẳng chỗ hỏng của người khác: "Nhiều cơ thủ hôm nay đánh tuyệt vời, hôm sau đánh tệ hại. Lý do là họ chưa tập cho mình tới mức mà dù ngoài bàn xảy ra chuyện gì, trong bàn họ vẫn làm y một việc như cũ."'},
      {h:'Cục phấn đặt lên điểm ngắm là công tắc chuyển trạng thái', p:'Thói quen dễ nhận ra nhất của anh trên truyền hình có một chức năng tâm lý cụ thể: "Mỗi lần tôi đặt cục phấn lên điểm ngắm, nó chuyển từ luồng suy nghĩ A sang luồng suy nghĩ B." Anh bắt đầu nghi thức này từ giải Premier League Pool 2025, chính giải anh đoạt danh hiệu Matchroom đầu tiên; trước đó anh còn kiêng đặt phấn lên đúng chỗ ấy vì cho là xui. Mục đích cuối cùng là dồn hết sức nghĩ vào đúng một loại việc: "Thứ duy nhất tôi muốn nghĩ tới khi đứng ở bàn là các quyết định chiến thuật thật sự. Tôi không muốn phải nghĩ bây giờ tôi đưa tay tới trước thế nào, đứng ra sao."'},
      {h:'Trạng thái dòng chảy là thứ tập được, không phải may rủi', p:'Anh nói ngược quan niệm phổ biến: "Nhiều người tin rằng vào được trạng thái dòng chảy là chuyện may, rằng chỉ vài người làm được, và chỉ vào được lúc nào đó nhất định. Tôi tin chắc rằng nếu bạn tập cho mình đúng cách, bạn luôn vào được trạng thái dòng chảy ở một mức độ nào đó. Có lúc bạn hoàn toàn biến mất khỏi thế giới, có lúc bạn chỉ ở một trạng thái dòng chảy nhẹ hơn. Nhưng bạn sẽ ở trong trạng thái tập trung tuyệt đối." (12/2025). Anh xếp các nghi thức của mình cùng loại với việc Nadal xoay nhãn chai nước, và nêu đúng nguồn gốc của chúng: "Đó là những thứ ta phát triển ra dưới áp lực nặng, để đối phó với áp lực."'},
      {h:'Chấm điểm bằng chất lượng quyết định, không bằng bi vào lỗ', p:'Nét này ổn định nhất ở anh qua ba năm và nhiều nguồn. Nói về tuần Mosconi Cup: "Dưới áp lực nặng, lúc nào cũng có thể đánh trượt một cú hoặc chơi không hay. Nhưng miễn là đầu óc bạn vẫn ở đó và bạn luôn cố đánh theo xác suất, thì đó là tất cả những gì bạn làm được... Tôi cố đánh những cú tốt nhất về mặt thống kê, và rồi thống kê đã diễn ra đúng như thế." Hai năm trước, sau khi để tuột hai chung kết trong hai tuần: "Tôi không đặt kỳ vọng nào. Tôi chỉ muốn đánh đúng cái cách mình phải đánh, và kết quả sẽ theo sau." (Doggin\' It, 09/2023).'},
      {h:'Bị dẫn 2-7 ở chung kết: một quyết định phân bổ năng lượng', p:'Chung kết European Open 2026, anh bị Mario He dẫn 2-7 rồi thắng ngược. Anh kể lại một quyết định, không kể chuyện gồng lên: "Tôi ngồi trên ghế và tôi chỉ nghĩ đúng một câu: mình sẽ không phí một chút năng lượng nào vào cái gì hết, cứ nhận nó như nó đang là. Rồi khi cơ hội tới, tôi phải dùng nó." (Matchroom Pool, 16/03/2026). Anh cũng khai luôn phần đầu giải rất tệ, và coi đó mới là chỗ đáng giá: "Tôi đã đi từ điểm thấp nhất của khả năng chơi bi-a lên tới có lẽ là điểm cao nhất bây giờ. Mà thực ra điều đó mới có ý nghĩa với tôi hơn, vì tôi đã thật sự quay lại được về mặt tinh thần."'},
      {h:'Ghét thua là nhiên liệu của phòng tập, không phải của bàn đấu', p:'Anh không giấu mức độ thật: "Tới tận hôm nay, không có gì tôi ghét hơn việc thua", và anh không dám chơi cờ bàn với anh rể vì "khi tôi thua thì nó đau tới mức tôi không chịu nổi". Hồi 14-15 tuổi anh còn tự đấm mình sau mỗi trận thua; cơ chế mới anh dựng lên là phân loại nguyên nhân: "Tôi thà nhận kiểu thua này còn hơn thua kiểu xui rủi. Lần này tôi đánh dở hơn thật, và thế là ổn, tôi nhận được, tôi xử lý được." (Doggin\' It, 09/2023). Theo suy luận từ tư liệu, hai thứ đó không mâu thuẫn: cơn ghét thua làm động cơ để tập, còn thước đo quyết định dùng để chấm điểm sau trận.'},
    ]},
  {key:'psy_pro_pagulayan', tag:'Cơ thủ', title:'Alex Pagulayan: đặt luật cho mình trước khi đặt mục tiêu, hồ sơ từ 12 nguồn phỏng vấn', who:'Alex Pagulayan',
    intro:'Rút từ 12 nguồn có lời trực tiếp của Alex “The Lion” Pagulayan (Canada/Philippines, hạng 34 FargoRate, vô địch thế giới 9 bi 2004, BCA Hall of Fame), trải từ bài tự thuật trên Observer Sport Monthly năm 2003 tới podcast Lucky Breaks tháng 04/2026, dày nhất là buổi 95 phút ở The Boom and Freezer Show tháng 07/2026. Năm 17 tuổi anh chốt cho mình một điều kiện để được chơi, mọi thứ khác mọc ra từ đó, và anh công khai điểm yếu tâm lý của mình, không giấu.',
    body:[
      {h:'Luật gốc đặt năm 17 tuổi, và cơn giận bị đóng khung bằng phút', p:'Khi Scott Frost hỏi thái độ vui vẻ giữa giải từ đâu ra, Pagulayan trả lời bằng một quyết định có mốc tuổi, không bằng tính cách: "Năm tôi 17 tuổi, tôi tự nói với mình: nếu mình không chịu nổi việc thua thì chơi làm gì. Tôi biết thua thì đau, nhưng sau đó anh vẫn phải sống tiếp cuộc đời của anh." Từ luật ấy ra một con số đo được, nói năm 2020: "Vừa thua trận lớn thì khó thật, tôi cáu chừng 2, 3 phút, nhiều nhất là 5 phút, sau đó là ổn. Không ai làm ta vui hay buồn được ngoài chính ta." Chính anh lại kể hồi mới lên: thua xong ra ngoài đập nát ngọn cơ thành nghìn mảnh, đám người hút thuốc bên ngoài chạy hết vào trong vì tưởng anh phát điên. Con số 5 phút là đích đến sau mấy chục năm rèn, không phải tính cách trời cho.'},
      {h:'Hồi hộp: ai cũng có, và anh còn muốn có một chút ở đầu trận', p:'Sau khi trượt bi 9 trước Jayson Shaw rồi thừa nhận trên sóng là mình hồi hộp, anh nói: "Ai cũng hồi hộp. Không có lấy một cơ thủ nào chưa từng hồi hộp. Ai bảo họ không bao giờ hồi hộp thì người đó nói xạo. Nhưng là dân chuyên nghiệp, chúng tôi kiểm soát được, vì đã trải qua quá nhiều lần rồi." Năm 2023 anh nói rõ hơn: "Tôi không nhớ nổi có ngày nào đánh độ hay đánh giải mà tôi không hồi hộp. Nhất là ở đoạn đầu. Nhưng càng đánh lâu tôi càng hay hơn." Anh còn chỉ ra một chi tiết ít ai nêu: đồng hồ bấm giờ cắt mất công cụ hạ nhịp, vì "khó mà bắt đầu thở cho đều, uống ngụm nước cho dịu lại, khi anh đang hết giờ đến nơi".'},
      {h:'Kẻ thù thật sự là sự tự nghi ngờ, và nó đánh mạnh nhất khi đã đủ giỏi', p:'Hỏi cái gì đã đổi giữa chuỗi năm về nhì và mùa bắt đầu vô địch, câu trả lời không dính tới kỹ thuật: "Khi anh bắt đầu thua, anh bắt đầu nghi ngờ chính mình. Đó là giai đoạn khó nhất trong cả đời chơi bi-a: anh biết là mình làm được, mà anh lại không làm được, chỉ vì sự tự nghi ngờ chặn anh lại." Anh chỉ thêm một điều trái trực giác: "Khi còn là tay cơ đang lên, thua ở giai đoạn đầu thì không sao, vì tự anh biết mình chưa sẵn sàng. Phần bức bối nhất là lúc anh đã sẵn sàng rồi: đánh độ thì hạ được tất cả, mà đánh giải thì không vô địch nổi." Câu anh dùng để gỡ ra, dẫn từ Anthony Robbins: "Quá khứ không bằng tương lai. Anh học được từ quá khứ, nhưng nếu cứ đắm trong nó thì người duy nhất phải trả giá chính là người đang đắm trong đó."'},
      {h:'Tập phải căng như thi đấu, nếu không thì chỉ là gõ bi', p:'Lời khuyên cụ thể nhất của anh: "Khi tập, tôi luôn coi như mình đang đánh giải, vì tôi không muốn tự tạo cho mình thói xấu là gõ bi cho vui." Chẩn đoán bệnh của người nghiệp dư: "Ngày nào cũng thấy họ tập, đánh sáng cả bàn. Vào giải thì không đánh nổi. Vì lúc tập họ không nghiêm túc. Nhưng nếu anh tập trong trạng thái căng, tới lúc thi đấu anh đã có sẵn nó rồi, nó gần như thành bản năng thứ hai." Áp lực ấy anh tạo bằng cách gắn hệ quả vào từng buổi: "Tập một mình thì bài phải đủ khó. Qua được thì tôi ra trung tâm thương mại tự thưởng. Không qua được thì tôi tập tiếp, tôi phạt chính mình." Lý do anh nêu nằm ở thói quen, chẳng vì kỷ luật cho oai: "Thói quen rất dễ hình thành mà rất khó bỏ."'},
      {h:'Khởi động chậm: ba mươi năm không sửa được, nên anh thiết kế lại quanh nó', p:'Rất hiếm cơ thủ hàng đầu tự khai điểm yếu bằng con số năm như vậy: "Vấn đề của tôi là tôi khởi động rất chậm. Tôi đã sửa nó 30 năm rồi, mà tới hôm nay vẫn đang sửa. Nhưng chỗ mạnh của tôi là ở đoạn cuối." Anh chọn luôn sân đấu hợp với mình: "Khi đánh độ, tôi biết là đua dài và tiền lớn. Tôi chuẩn bị hẳn một tháng cho đúng trận đó. Nên mới có chuyện tôi hầu như không thua trận lớn nào." Nguyên tắc ấy đã có trong bài anh viết cho Observer Sport Monthly năm 2003, hai mươi năm trước: "Trận càng dài thì may rủi càng ít xen vào."'},
      {h:'Động cơ là bị thách, không phải cúp; và tâm lý là tầng cuối cùng phải học', p:'Anh tự nhận điểm yếu thứ hai còn thẳng hơn: "Vấn đề lớn nhất của tôi là cái đầu và tính kỷ luật với môn này, chỉ vì tôi thích làm quá nhiều thứ. Đôi khi tôi ganh với Dennis Orcollo, Shane Van Boening, Joshua Filler: họ chỉ chơi bi-a thôi. Còn tôi chỉ chơi bi-a khi bị thách. Nếu có người thách đánh bộ môn One Pocket ăn 100.000, đang làm gì tôi cũng bỏ ba tháng để chuẩn bị." Về thứ tự học, anh xếp tâm lý ở cuối: "Việc đầu tiên là dựng trí nhớ cơ bắp cho cú đánh, rồi tiến lên bậc kế. Phần cuối cùng, khi anh đã có đủ mọi thứ, đó là lúc phần tâm lý mới vào cuộc. Và đó là phần khó nhất." Bí quyết duy nhất anh chịu công nhận: "Bí quyết đây: không có bí quyết nào cả. Bí quyết là biết chính mình."'},
      {h:'Gỡ áp lực phải làm trước trận, không đợi tới giữa trận', p:'Câu trả lời đầy đủ nhất cho câu hỏi làm sao giữ tinh thần sau một trận thua quan trọng, nói tháng 04/2026: "Trước khi vào trận anh phải đổi cái đầu đã. Nếu anh đổi sang tâm thế tận hưởng ván đấu và học hỏi, quên chuyện thắng đi, thì anh gỡ hết áp lực ra. Chỉ cần anh tự đặt cho mình: thua tôi cũng không sao, miễn là tôi đã cố hết sức và tôi thấy vui khi làm việc đó, thế là đủ." Mốc thời gian nằm ngay trong câu, "trước khi vào trận": quyết định này phải chốt xong trước khi cầm cơ, không tự gọi ra được lúc đang bị dẫn. Anh cũng không tô vẽ năng khiếu: "Người ta bảo tôi có năng khiếu bẩm sinh, ừ, anh cũng bẩm sinh thôi nếu anh đánh 10 tiếng một ngày trong năm năm."'},
    ]},
  {key:'psy_pro_maxlechner', tag:'Cơ thủ', title:'Max Lechner: coi tâm lý là hạng mục kỹ thuật phải thi công, không phải khí chất trời cho, hồ sơ từ 09 video/bài phỏng vấn', who:'Max Lechner',
    intro:'Rút từ 09 nguồn công khai có lời trực tiếp của Max Lechner (Áo, hạng 35 FargoRate, á quân US Open 2022 và International Open 2019), trải từ 11/2019 tới 06/2026: phỏng vấn dài 24 phút của kênh Sharivari (07/2024), podcast Doggin\' It 36 phút ghi ngay sau US Open 2022, hai buổi quay tại bàn của kênh pocketed! (2022), một bản tin trích dẫn của World Nineball Tour và bốn bài báo Áo. Anh thi công từng bộ phận của phần đầu óc, không ngồi chờ cảm giác tự tin, và khi mọi thứ sụp thì lùi về những thứ nhỏ nhất, không gồng lên.',
    body:[
      {h:'Vết thương gốc: chuỗi tứ kết tự đánh hỏng', p:'Lechner có một vệt thua đau ở đúng một vòng đấu, và anh kể rất cụ thể: tứ kết giải vô địch thế giới 2022, dẫn 9-4 trong trận đua tới 11 rồi thua 9-11; năm trước đó cũng tứ kết, cũng hỏng, gặp David Alcaide. Vượt được vòng tứ kết US Open 2022, câu đầu tiên anh nói là về sự nhẹ nhõm: "Trước hết, đây là sự nhẹ nhõm lớn nhất đời tôi, sau khi đã làm hỏng bao nhiêu trận tứ kết. Lần này tôi đánh bại được lũ quỷ trong đầu mình, và tôi đã đi qua được." (World Nineball Tour, 10/2022). Bốn ngày sau anh dùng lại đúng cụm “lũ quỷ” trên podcast Doggin\' It; đó là cách anh thật sự gọi tên vấn đề của mình, không phải câu nói cho hay.'},
      {h:'Niềm tin lúc bị dẫn 2-8 không dựa vào phong độ', p:'Bán kết US Open 2022 anh bị Ko Ping Chung dẫn 2-8 rồi thắng ngược 11-10, và gọi đó là trận hay nhất về tâm lý trong 22 năm cầm cơ. Chỗ đáng học nằm ở cách anh mô tả niềm tin ấy: "Tôi thật sự tin vào bản thân dù đang bị dẫn 2-8 và có lẽ đã chơi dở suốt cả trận. Nhưng tôi vẫn tin vào độ lì tâm lý của mình, vào thể lực của mình và cả vào kỹ năng của mình trên bàn bi, rằng tôi vẫn lật ngược được trận đấu." Anh nói rõ mình đang chơi dở; niềm tin dựa trên ba thứ đã có sẵn từ trước buổi thi đấu, không dựa vào việc tay đang nóng. Khi người dẫn hỏi nói vậy có dễ hơn làm không, anh đáp gọn một từ: "Có."'},
      {h:'Cảm giác quá tốt cũng là một cái bẫy', p:'Trước chung kết US Open 2022 anh chỉ có nửa tiếng nghỉ, và đã tập rất hay ở bàn tập: "Tôi cảm thấy rất, rất tốt ở bàn tập, ăn liền ba bốn ván. Và có lẽ chính điều đó khiến tôi mất trận đấu ở giai đoạn đầu, vì tôi đã đánh quá liều, vì tôi đang cảm thấy quá tốt." Cái quá liều đó rất cụ thể: "Tôi muốn bi cái lúc nào cũng phải vào vị trí hoàn hảo, trong khi chỉ cần ăn bi rồi có đường cho bi kế tiếp là đủ." Lạ là cùng lúc ấy cơ thể lại đi ngược chiều: "Cơ bắp tôi không thả lỏng được như đáng lẽ phải thế, nên tôi hơi căng cứng ở những khoảnh khắc đặc biệt." Bài học anh rút ra gọn bốn chữ: "ít lại là nhiều".'},
      {h:'Quy trình trước cú đánh vừa là nền móng vừa là phao cứu', p:'Hỏi anh làm gì khi đang chơi ở mức B hoặc C, câu trả lời không có chữ nào về ý chí: "Nếu tôi thấy mình run rẩy hoặc mọi thứ cứ không theo ý mình, tôi cố quay về các quy trình của mình, về những thứ nền tảng, chẳng hạn quy trình trước cú đánh. Nếu đầu óc tôi loạn tứ tung, tôi có mấy từ nhất định về việc phải làm gì trên bàn, và tôi cố nhớ chúng rồi xử lý chúng từng từ một, để tìm lại được sự tập trung." (Sharivari, 07/2024). Anh không thổi phồng công dụng: "Không phải lúc nào cũng ăn, nhưng phần lớn thời gian thì có." Quy trình ấy có một nhịp dừng, dùng để kiểm tra, không để thở: "Với tôi nó cần thiết vì tôi luôn kiểm tra lại lần nữa điểm ngắm trên bi mục tiêu." Hỏi nó có ảnh hưởng tới kỹ thuật không, anh đáp: "Với tôi thì không hẳn."'},
      {h:'Bài tập được thiết kế để gây bực', p:'Lechner không tập chịu áp lực bằng đánh độ như Filler; anh dựng luật cho bài tập sao cho chính mình bị kẹt lại: chỉ được sang bài kế tiếp khi làm trọn bài đang làm, hỏng thì quay về từ đầu. Mục đích nằm ở cảm xúc, không ở kỹ thuật: "Mấy bài tập ấy gây ra rất nhiều tức giận và bực bội. Và nếu anh học được cách xử lý tức giận và bực bội ngay trong lúc tập, nó chắc chắn sẽ giúp anh ở giải đấu." (pocketed!, 07/2022). Hai năm sau anh gọi tên cả chuỗi phản ứng: "Càng hỏng nhiều thì càng tức, càng tức thì càng nản, và càng nản thì càng khó. Và anh sẽ gặp đúng mấy thứ đó trong một trận đấu khi mọi việc không theo ý mình." Anh cũng khuyên mỗi tuần chia hai loại buổi: một buổi bài tập, một buổi cứ chơi cho vui, vì "đừng lúc nào cũng làm mấy thứ kỹ thuật, đôi khi nó làm anh bực lắm".'},
      {h:'Tự tin là tài sản bốc hơi được, không phải tính cách', p:'Tháng 11/2019 sau khi vào chung kết International Open: "Và giờ tôi biết là tôi đánh bại được tất cả bọn họ." (Tiroler Tageszeitung). Tháng 05/2021, sau 15 tháng không giải: "Tôi không còn biết mình làm việc này để làm gì nữa." Tháng 10/2022 nhìn lại: "Sau 14 tháng không đánh giải nào, tôi kiểu như mất sạch sự tự tin đã xây được từ thành tích đó, và tôi phải bắt đầu lại từ số không." Lần trở lại đầu tiên anh mô tả: "Tôi thấy như cả đời mình chưa từng đánh một giải đấu. Vòng đầu tiên, tôi run như một chiếc lá. Nhưng rồi anh sẽ quen lại." Toa thuốc chỉ có ở ngoài đời: "Càng thi đấu nhiều thì càng khá lên. Anh phải tự đặt mình vào tình huống đó."'},
      {h:'Tắt điện thoại trước tứ kết, và câu châm ngôn của thầy', p:'Albin Ouschan khuyên anh cắt sạch mạng xã hội trước trận tứ kết US Open 2022, và Lechner gọi đó là "một phần lớn trong thành công của tôi". Thứ gây hại lại chính là lời chúc mừng: "Họ chúc mừng anh và họ chỉ muốn điều tốt nhất cho anh thôi, nhưng nó vẫn chui vào đầu anh quá nhiều và làm mọi thứ khó thêm... Anh đọc về Mosconi Cup, anh đọc về tiền thưởng." Điểm tựa cuối của anh là câu của huấn luyện viên đã đi cùng 22 năm: "Kể cả khi tôi đang bị dẫn, kể cả khi có kẻ đánh bại tôi, hắn sẽ không bao giờ lấy được cái ý chí muốn thắng ấy của tôi." Câu này tách trận đấu (mất được) khỏi ý chí (không ai lấy được), cùng lẽ với nguyên tắc anh mang vào bàn: "Anh không tác động được vào kết quả. Anh chỉ tác động được vào lối chơi của mình."'},
    ]},
  {key:'psy_pro_fujianbo', tag:'Cơ thủ', title:'Fu Jianbo: hạ kỳ vọng thì vô địch, ôm kỳ vọng thì gãy, hồ sơ từ 4 bài phỏng vấn', who:'Fu Jianbo',
    intro:'Rút từ 04 nguồn công khai có trích dẫn trực tiếp lời Fu Jianbo (付剑波 / 傅俭波, Trung Quốc, Fargo 818, hạng 36 thế giới), trải từ 2007 tới 2016: bài chân dung của Tiền Giang Vãn Báo, bài của Ngã Đích Đài Cầu Võng, bản tin phỏng vấn của Sohu Sports và của Hiệp hội Bi-a Trung Quốc. Anh sớm chỉ ra rằng trình độ cơ đã sát thế giới và khoảng cách còn lại nằm ở tâm lý, rồi chính anh trở thành ca bệnh điển hình của khoảng cách ấy.',
    body:[
      {h:'Khoảng cách với thế giới nằm ở tâm lý, không nằm ở cơ', p:'Năm 2007, ngay sau khi cùng Lý Hách Văn mang về chức vô địch thế giới đầu tiên trong lịch sử bi-a Mỹ nam Trung Quốc đại lục, anh nói: "Bây giờ cơ của chúng tôi so với trình độ thế giới đã không còn cách xa mấy, khoảng cách chủ yếu thể hiện ở tâm lý." Anh nói rõ khoảng cách đó là gì: "Nhiều cơ thủ nước ngoài đã hoàn toàn tận hưởng trận đấu rồi, thắng thua đều cười xoà cho qua; cơ thủ của chúng tôi thiếu đúng cái ung dung đó." Chỗ đối thủ hơn, theo anh, là họ nhẹ người hơn; anh không nói họ giỏi hơn.'},
      {h:'Chức vô địch thế giới đến từ một mục tiêu đặt thấp', p:'Bài báo ghi rõ: trước World Cup of Pool 2007, hai người chỉ tự đặt mục tiêu vào top 8. Chính trong trạng thái buông nhẹ đó, họ đi một mạch tới ngôi vô địch, thắng đội Phần Lan 11-10 ở loạt cơ thứ 21. Lúc thắng, ý nghĩ đầu tiên của anh là một món nợ được trả, chưa phải vinh quang: "Lúc ấy ý nghĩ đầu tiên trong đầu tôi là hai mươi năm đời cơ thủ rốt cuộc cũng có một lời giải trình."'},
      {h:'Muốn quá mức thì gãy: tấm huy chương bạc đẩy anh ra khỏi truyền thông', p:'Tháng 5/2011 anh giành á quân giải vô địch 10 bi thế giới ở Philippines, thành tích cá nhân tốt nhất của bi-a Mỹ nam Trung Quốc lúc đó. Đầu tháng 6, gặp phóng viên, anh chỉ nói một câu: "Xin lỗi, tôi không nhận bất cứ cuộc phỏng vấn nào của truyền thông!" Huấn luyện viên đội tuyển Tăng Trọng Hào nói ra phần anh không nói: "Sau khi lấy á quân ở Philippines, lão Phó chịu áp lực rất lớn, tâm trạng cũng rất tệ; anh ấy muốn ngôi vô địch quá mức." Cùng một người, cùng một trình độ cơ: đặt mục tiêu top 8 thì vô địch thế giới, muốn vô địch quá mức thì dừng ở bạc rồi tan nát nhiều tháng.'},
      {h:'Sự ung dung của anh là biến số, và anh tự biết điều đó', p:'Năm 2016, đánh đôi nam nữ cùng Bạch Cáp và thắng nhẹ trận đầu, anh nói đùa với phóng viên: "Tôi thấy hai đứa tôi có thể gọi là cặp đôi hip-hop." Rồi ngay câu kế anh tự gỡ: "Nhưng trong bảng vẫn còn đối thủ mạnh; tôi đoán gặp phải tay ghê gớm thì hai đứa tôi hết hip-hop nổi." Qua câu ấy, anh biết sự nhẹ nhõm của mình phụ thuộc vào độ mạnh của đối thủ, anh không làm chủ được nó. Chín năm sau lời chẩn đoán 2007, anh vẫn chưa lấy được thứ mình từng nói là còn thiếu, và anh nói ra bằng giọng đùa, không giấu.'},
      {h:'Gốc rễ: không chịu thua, rồi tám năm cây cơ đóng bụi', p:'Anh kể lần đầu cầm cơ: "Tôi là người không chịu thua. Hồi đó tôi chừng 13 tuổi... sau vì một câu đùa, phải so tài với người ta cho vui, thế là cứ ù ù cạc cạc mà cầm lấy cây cơ." 16 tuổi anh đã không còn đối thủ ở quê, nhưng gia đình cấm theo nghề, và tám năm tiếp theo là tám năm bỏ hoang: "Quãng đó tôi đổi hơn 20 nơi làm việc, nhưng thường làm chẳng được bao lâu là bỏ, vì không tìm được cái nhiệt tình ấy." Lối thoát gói trong một câu: "Sau nhà hỏi tôi rốt cuộc muốn làm gì, tôi nói tôi muốn đánh bi-a." Với người mất tám năm vì không được làm nghề mình muốn, chức vô địch là bằng chứng nhiều hơn là phần thưởng.'},
      {h:'Thua ở vùng lạ thì mô tả đúng cái mù của mình rồi rút', p:'Tháng 11/2012, thua 3-9 ở giải 8 bi, anh không đổ cho bàn hay may rủi. Anh kể rất cụ thể: 8 bi có lúc người ta thấy rất đơn giản mà anh lại thấy rất phức tạp, có khi một bàn bi bày ra đó anh không biết phải đánh thế nào. Về khoảng cách giữa hai nội dung, anh chỉ nói bốn chữ: "Khác nhau nhiều quá!" Rồi anh hạ kỳ vọng xuống đúng mức, không đặt mục tiêu gây dựng đẳng cấp ở mảng 8 bi. Cách anh quản lý sự nghiệp là chọn chỗ để không đánh, không ép mình giỏi mọi thứ.'},
      {h:'Kéo dài đời cơ thủ bằng cách đổi sân, không chống lại tuổi', p:'Năm 2004 anh bỏ hẳn snooker vì tính được rằng nghề đó hết ở tuổi 35, chọn 9 bi để đi xa hơn: "Nghề nào phải chuyên nghề nấy. Tôi thấy giữ được phong độ thêm 5 năm nữa chắc không thành vấn đề." Anh nói câu đó năm 2007 và đã ước lượng thấp hơn thực tế gần hai mươi năm. Ngoài năm mươi tuổi, anh lại chuyển phần lớn lịch thi đấu sang hệ trung thức cửu cầu trong nước, và tháng 6/2026 vẫn vào tới vòng 16 giải có tiền vô địch 10 triệu nhân dân tệ. Theo suy luận từ tư liệu, ba lần ấy là cùng một nước đi: rời chỗ mình sẽ già nhanh sang chỗ mình còn dùng được.'},
    ]},
  {key:'psy_pro_jefreyroda', tag:'Cơ thủ', title:'Jefrey Roda: nói thật về áp lực, đo giấc mơ bằng số trận còn lại, hồ sơ từ 04 bài báo phỏng vấn', who:'Jefrey Roda',
    intro:'Rút từ 07 trích dẫn thật trong 04 bài báo và thông cáo có trích dẫn trực tiếp, từ 12/2024 tới 08/2026. Cơ thủ Philippines sinh năm 2000, biệt danh “Deathstroke”, vô địch Chinese Taipei Open 2024. Không có phỏng vấn dài nào nên tư liệu mỏng, nhưng nét tâm lý hiện lên rất rõ: bên trong anh khai là áp lực ghê gớm, bên ngoài đối thủ đọc được sự điềm tĩnh.',
    body:[
      {h:'Thắng lớn xong, cảm giác đầu tiên là nhẹ nhõm', p:'Ngày 15/08/2026 tại Arizona Open, Roda hạ Joshua Filler 10-4 rồi hạ tiếp Jeffrey De Luna 10-7 để vào bán kết. Câu đầu tiên anh nói không dính tới trình độ: "Hôm nay tôi thấy áp lực ghê gớm, nên tôi thực sự nhẹ nhõm vì đã đi qua được." Anh chọn chữ nhẹ nhõm, không chọn hạnh phúc: cảm giác của người vừa thoát khỏi một thứ nặng, chưa phải của người vừa nhận được một thứ quý. Khác Filler, người tả cách dùng áp lực, anh chỉ khai là có và mình đã qua.'},
      {h:'Trận khó nhất là trận với người mình quý, không phải với người mạnh nhất', p:'Trong đúng ngày ấy, anh không nói một chữ nào về Filler. Trận anh gọi là khó lại là trận với bạn: "Jeffrey là đồng hương của tôi và anh ấy như anh em ruột với tôi, nên đánh với một người như thế mà lại có một suất bán kết đặt trên bàn thì chẳng bao giờ dễ." Suy ra từ đó (không phải lời Roda): với anh, độ khó của trận tỷ lệ với số ràng buộc phải tạm cắt để đánh hết sức, nhiều hơn là với trình độ đối thủ. Anh thuộc câu lạc bộ Marboys, nơi đồng đội cũng là bạn tập hằng ngày, nên cảnh này lặp lại liên tục.'},
      {h:'Gọi chuỗi thắng là “may”, rồi kéo cái may sang trận sau', p:'Cùng lần phát biểu đó: "Tuần này tôi thấy mình rất may, nhất là hôm nay, nên hy vọng cái may đó còn tiếp tục vào ngày mai." Tỷ số 10-4 trước nhà vô địch UK Open không phải tỷ số của may mắn. Phản xạ này trùng đúng phản xạ đã ghi ở Jundel Mazon 14 năm trước. Có thể đó là phép lịch sự văn hoá, cũng có thể là cách chặn kỳ vọng phồng lên ngay trước một trận bán kết; dù là gì, điểm chung nằm ở nửa sau câu: miệng hạ thấp công của mình, nhưng đầu anh đã đứng ở trận kế tiếp.'},
      {h:'Nghi ngờ bản thân được đặt ngang hàng với thử thách, không bị giấu', p:'Sau chức vô địch World Nineball Tour đầu tiên tại Chinese Taipei Open 12/2024, khi lật ngược từ 8-11 trước cựu vô địch thế giới Ko Pin Yi để thắng 13-11: "Con đường chưa bao giờ dễ, nó đầy thử thách, đầy vấp ngã, đầy những lúc hoài nghi, nhưng tôi luôn tin rằng với sự bền bỉ, niềm tin và làm việc chăm chỉ thì ngày này sẽ tới." Chiều nhân quả anh nêu ngược với lối thường gặp (thắng rồi mới tin): anh luôn tin, nên ngày ấy tới.'},
      {h:'Đo giấc mơ bằng số trận còn lại, không bằng danh hiệu', p:'Câu chốt của lần phát biểu 08/2026 là nét kỹ thuật tâm lý rõ nhất trong cả hồ sơ: "Vô địch một giải Major của World Nineball Tour là giấc mơ của tôi, và bây giờ tôi còn cách hai trận." Anh nêu giấc mơ rồi lập tức quy nó ra đơn vị đếm được. Cách này giữ nguyên độ lớn của mục tiêu, thu nó về kích cỡ cầm nắm được, và không hứa hẹn điều gì để phải trả giá nếu thua. Hôm sau anh thua Denis Grabe 8-11 ở bán kết, và không có phát biểu nào sau trận đó.'},
      {h:'Bên trong khai là áp lực, bên kia bàn đọc ra sự điềm tĩnh', p:'Sau khi thua Roda ở vòng 16 World Pool Championship 2025 trong một trận hoà điểm ván cuối, Dương Quốc Hoàng viết: "Roda đánh như một chiến binh: điềm tĩnh, chính xác, và bản lĩnh ở thời khắc quyết định." Roda không bao giờ dùng ba chữ đó cho mình. Dữ kiện ủng hộ chúng: lật ngược 8-11 để vô địch Đài Bắc, hạ Filler 10-4, và ở chung kết World Teams Championship 02/2026 anh là người ghi cú quyết định sau khi Carlo Biado (nhà vô địch thế giới ba lần) đã trượt. Đối thủ nào tin rằng Roda đang thoải mái là đang đọc sai.'},
      {h:'Chỗ hồ sơ này còn trống: không có một dòng nào về cách anh xử lý thua', p:'Mọi lời Roda nói công khai đều nói sau hai chiến thắng. Anh đã thua nhiều trận lớn (tứ kết US Open 2024, bán kết Hanoi Open 2024, tứ kết World Pool Championship 2025, bán kết Arizona Open 2026) mà không có phát biểu nào. Mô tả duy nhất theo chiều ngược là câu của ban tổ chức về bán kết Hanoi 2024: "thần kinh đã thắng cơ thủ người Philippines, dẫn tới một cú trượt chí mạng ở bi số 4", nhưng đó là suy diễn của người viết bản tin từ một cú trượt, không phải lời người trong cuộc. Hồ sơ này chỉ có nửa chân dung: nửa của người vừa thắng.'},
    ]},
  {key:'psy_pro_jeffreyignacio', tag:'Cơ thủ', title:'Jeffrey Ignacio: người đo nghề bằng giờ đứng bàn, không bằng lời tuyên bố, hồ sơ từ 2 bài phỏng vấn và bản tin', who:'Jeffrey Ignacio',
    intro:'Rút từ 08 trích dẫn thật của Jeffrey “The Cobra” Ignacio (Philippines, hạng 38 Fargo Rate) trong 02 nguồn: bài phỏng vấn trực tiếp của Rappler ngày 24/07/2016 tại Star Billiards Center, Quezon City, và phát biểu sau chức vô địch TAOM Arena Open đăng trên Daily Tribune ngày 20/05/2026. Ignacio không có buổi phỏng vấn dài nào trên mạng công khai, nên tư liệu mỏng, nhưng hai mốc cách nhau 10 năm cho ra cùng một khuôn: nói về nghề bằng số giờ và điều kiện sống, rút phần công của mình ra khỏi mọi câu về thành tích.',
    body:[
      {h:'Hai năm sống theo ca 3 giờ chiều tới 3 giờ sáng', p:'Năm 2016, phóng viên Rappler gặp anh ngay tại quán bi-a nơi anh lớn lên trong nghề, và câu đầu tiên anh nói là về giờ giấc, chưa phải danh hiệu: "Hồi 2013 tới 2014 tôi ở đây từ 3 giờ tới 3 giờ. Từ 3 giờ chiều tới 3 giờ sáng." Mười hai tiếng một ngày, kéo hai năm. Được hỏi về sự nghiệp, thứ anh đưa ra trước tiên là khối lượng giờ đứng bàn. Hai năm đó kết thúc bằng trận chung kết China Open 2014, giải xếp hạng thế giới đầu tiên anh vào tới trận cuối. Anh không kể mình tập gì trong khối giờ ấy, nên đây là bằng chứng cho khối lượng, chưa cho biết cách tập.'},
      {h:'Đánh ăn tiền và đánh giải là hai nghề khác nhau', p:'Nét có giá trị thực dụng nhất trong hồ sơ được Ignacio nói qua người khác, Skyler Woodward, tay cơ Mỹ mà anh từng hạ ở chung kết US Bar Table 2015: "Nếu anh ấy đánh độ ở Philippines thì nhiều người hạ được anh ấy, nhưng ở Mỹ, hễ có giải nặng ký là anh ấy hay vô địch." Câu này tách trình độ ra khỏi kết quả: cùng một tay cơ, hai môi trường cho hai hạng thành tích. Phần sau là suy luận từ tư liệu, không phải lời anh: trong trận cá độ, thua ván này còn gỡ ván sau và trận kéo tới khi một bên hết tiền; trong giải đấu, mỗi trận là một cửa đóng lại vĩnh viễn. Người quen kiểu thứ nhất học được bản lĩnh chịu tiền thật, nhưng chưa tự động học được cách chịu kiểu thua là hết của giải đấu.'},
      {h:'Động cơ đặt ở ngoài trận đấu: thắng giải để đổi điều kiện sống', p:'Được hỏi thích đánh độ hay đánh giải, anh trả lời bằng một chuỗi nhân quả rất gọn: "Nếu được chọn, tôi thích đánh giải hơn. Thắng một giải lớn thì nhà tài trợ sẽ nhiều lên. Người ta biết tới mình, và cả cuộc đời mình có thể đổi khác." Thắng giải kéo theo tài trợ, tài trợ kéo theo đổi đời; chuỗi đó không có tiền thắng cược, dù chính nó nuôi anh suốt thời trẻ. Joshua Filler nói động cơ của mình là ghét thua và muốn thấy mặt mình trên cúp; động cơ của Ignacio nằm ở điều kiện làm nghề, ngoài bàn đấu.'},
      {h:'Khen người trẻ: không sợ đối thủ trước, tay nghề sau', p:'Chỉ sang một cậu bé đang tập cách đó vài bàn, Ignacio khen đúng ba nét theo thứ tự: "Thằng đó không sợ đối thủ nào cả. Ra cơ nhanh và ăn bi rất giỏi." Phẩm chất tâm lý đứng trước, hai phẩm chất kỹ thuật đứng sau. Một cơ thủ chuyên nghiệp được tự do chọn cách khen người trẻ thì thứ bật ra trước tiên thường là thứ anh ta coi trọng nhất. Chỗ này cũng là chỗ duy nhất trong toàn bộ tư liệu Ignacio nói tới nỗi sợ, và anh nói về nó ở người khác; chưa từng ai hỏi anh về nỗi sợ của chính mình.'},
      {h:'Niềm tin đến sau khi thoát hiểm, không đến trước', p:'Tháng 05/2026, Ignacio vô địch TAOM Arena Open ở Kuala Lumpur, thắng đồng hương Sean Mark Malayan 13-1 ở chung kết. Anh đặt mốc của cả giải vào một trận không ai để ý, chưa phải trận cuối: "Tôi đã cảm thấy có điều gì đó đặc biệt ngay sau khi sống sót qua trận hill-hill gặp người đồng hương." Đối chiếu tỷ số các vòng trong đều không sát nút, trận đó nằm ở vòng sớm hơn vòng 32. Thứ tự anh tả (thoát hiểm trước, cảm giác đặc biệt sau, rồi cả giải trôi tới mức chung kết chỉ mất một ván) trùng gần như từng chữ với cách Jundel Mazon kể trận vô địch của anh ta. Người ngồi đợi cảm giác tự tin xuất hiện rồi mới dám vào giải là đang chờ nhầm thứ tự.'},
      {h:'Bốn lời cảm ơn, không lời nào dành cho mình', p:'Câu tổng kết chức vô địch lớn nhất đời anh: "Chúng tôi lại may mắn giành được thêm một chức vô địch. Gửi tới đối thủ của tôi ở trận chung kết, Sean Mark Malayan: cậu đã chơi rất hay suốt cả giải. Chúc mừng cậu, anh em." Chủ ngữ là “chúng tôi” cho một giải đấu đơn; thành quả được gọi là may mắn; câu dành cho người thua 13-1 dài hơn câu dành cho chính mình. Cộng với lời tạ ơn ơn trên và lời cảm ơn nhà tài trợ ở đoạn trước, có bốn chủ thể được nhắc và không chủ thể nào là bản thân anh.'},
      {h:'Cùng một cấu trúc câu qua 10 năm, và chỗ phải cẩn thận khi bắt chước', p:'Năm 2016, được hỏi có mơ chức vô địch thế giới không, anh trả lời bằng thể bị động: "Tôi vẫn mơ tới điều đó, nhưng tôi không dám nói là nó có được cho hay không." Năm 2026, sau chức vô địch: "Tạ ơn Chúa đã dẫn dắt tôi suốt giải này." Năng lực đã đổi hẳn mà cấu trúc vẫn vậy: thành quả đến từ bên ngoài. Cách nói ấy cắt được áp lực kỳ vọng vì không tự hứa thì không tự nợ, nhưng cũng không tạo ra cái đà tuyên bố mà Filler coi là điều kiện làm việc của mình. Cũng phải ghi khả năng đơn giản nhất: ở Philippines, hạ thấp công của mình sau chiến thắng là phép lịch sự thông thường, nên chưa thể tách đâu là cơ chế tâm lý, đâu là quy ước văn hoá.'},
    ]},
  {key:'psy_pro_mariohe', tag:'Cơ thủ', title:'Mario He: giấu cảm xúc trên bàn, xả hết cảm xúc ngoài bàn, hồ sơ từ 05 video/bài phỏng vấn', who:'Mario He',
    intro:'Rút từ 05 nguồn công khai có lời trực tiếp của Mario “Panda” He (Áo, hạng 39 Fargo Rate, hai lần vô địch World Cup of Pool, á quân European Open 2026), trải từ 03/2020 tới 03/2026: podcast The Golden Break của Matchroom dài 32 phút, hai bài phỏng vấn viết trên AZBilliards và SpadePoker, một video hỏi-đáp ngắn 01 phút 40 giây, và bản tin có trích dẫn của World Nineball Tour. He là người rất giàu cảm xúc, và anh tự đặt luật cho mình về nơi cảm xúc được phép lộ ra.',
    body:[
      {h:'Mặt phẳng lì là chiến thuật học từ cờ vua', p:'He mang thói quen từ nhiều năm thi đấu cờ vua sang bàn bi-a, và giải thích nó như một tính toán: "Trong cờ vua anh phải có bộ mặt lì như đánh bài, bởi khi anh đang gặp khó mà anh biểu lộ ra, đối thủ sẽ thấy, rồi anh ta bắt đầu chơi hay hơn, đi những nước hay hơn, nghĩ dễ hơn, và nó làm anh ta bình tâm lại." Anh chuyển thẳng nguyên tắc ấy sang bi-a: "khi đối thủ phản ứng dữ dội lúc trượt một cú mà anh nhìn thấy, nó đẩy đối thủ chơi tốt lên và kéo anh chơi tệ đi", rồi chốt "khi anh dễ bị đọc, thắng những người giỏi hơn sẽ khó hơn" (podcast The Golden Break, Matchroom Pool, 11/2022).'},
      {h:'Phía sau vẻ lạnh là một người giàu cảm xúc', p:'Người dẫn podcast kể đã thấy He ngồi khóc ở phía bên kia sân đấu sau một trận thua ở European Open, và He không chối: "Tôi nghĩ là có. Nhưng tôi cố giữ nó cho riêng mình, không muốn để người khác thấy. Nhưng đúng, tôi nghĩ tôi là người giàu cảm xúc." Về chính trận đó: "Có lúc tôi đang áp đảo trận đấu, rồi tôi để tuột nó đi, bằng cách nào đó... Tôi lái xe về nhà và chỉ biết nghĩ, chết tiệt thật." (11/2022). Thứ anh kiểm soát là chỗ cảm xúc được phép hiện ra; cường độ thì anh không kìm.'},
      {h:'Xả cảm xúc là việc bắt buộc, và mất ba tới bốn ngày', p:'He không giả vờ quên sau một đêm. "Anh cần tống những cảm xúc xấu ra ngoài. Khi anh thấy không thoải mái, khi có chuyện tệ xảy ra, anh phải xả nó ra: bằng nói chuyện, bằng vào phòng tập và quần cho nát phòng tập, bằng gì cũng được. Tôi làm hỗn hợp cả hai: nói thật nhiều, và vào phòng tập." Người nghe anh nói là bạn thân, chị gái và bố mẹ. Mốc phục hồi anh tự nêu: "không phải một ngày sau đâu, phải ba bốn ngày sau" (11/2022).'},
      {h:'Chấm trận thua bằng quy trình, không bằng kết quả', p:'Công cụ cụ thể nhất của He mượn từ poker rồi dùng chung cho cả hai môn: "Anh phải tự hỏi mình: lần sau tôi có đánh như thế này nữa không? Nếu câu trả lời là có, thì anh chẳng có gì phải lo hay phải tự vấn cả. Còn nếu anh đã mắc lỗi thì anh phải học từ nó." Anh còn chỉ ra cái bẫy trí nhớ đi kèm: "Người ta chủ yếu nhớ lúc mình thua, nhưng lẽ ra không nên nghĩ về nó theo kiểu đó." (phỏng vấn SpadePoker, 05/2024).'},
      {h:'Buổi tập là chỗ trả lời câu hỏi đó', p:'Việc rà lỗi không dừng ở suy nghĩ. Về nội dung tập thời chuyên nghiệp, He nói: "Tôi có dùng vài bài tập, nhưng chủ yếu là dựng lại những tình huống khó từ các trận đã đánh, cùng với những cú đánh chuẩn", 4-5 buổi mỗi tuần, mỗi buổi 2-4 tiếng vào tuần được nghỉ (AZBilliards, 03/2020). He nói hai điều này ở hai bài khác nhau; nối chúng thành một vòng khép kín là suy luận từ tư liệu.'},
      {h:'Mục tiêu đặt theo trạng thái: có mặt ở ngày cuối', p:'"Tôi cứ làm như với mọi giải khác: mục tiêu của tôi luôn là có mặt ở ngày cuối. Đó là mục tiêu của tôi cho tất cả các giải." Cũng chính lúc đó, khi nói về suất Mosconi Cup đang treo phía trên, anh thừa nhận thẳng rằng kỹ thuật đè ý nghĩ không chạy: "Tôi không muốn nghĩ tới nó, nhưng nó không chịu rời khỏi đầu anh, nhất là lúc đã gần tới giai đoạn đó." (11/2022). Một cơ thủ hạng thế giới cũng không ép được ý nghĩ về danh hiệu ra khỏi đầu; việc làm được là hạ mục tiêu công bố xuống mức đạt được.'},
      {h:'Dồn 110% vào một việc, và tự nhận lỗi', p:'He bỏ bóng đá, rồi bỏ cờ vua, rồi bỏ cả poker: "Khi anh dồn 110% vào một việc, tôi nghĩ nó tốt hơn là cố làm hai việc cùng lúc, vì tôi không tin anh có thể làm cả hai việc ở mức 110%." Nét ấy hiện cả ở chuyện nặng nhất đời anh, mất suất Mosconi Cup 2018 vì thuốc huyết áp dính danh mục cấm: "Nếu chuyện đó không xảy ra lúc ấy thì kiểu gì sau này nó cũng xảy ra, bởi đó là lỗi của tôi." (11/2022).'},
    ]},
  {key:'psy_pro_changyulung', tag:'Cơ thủ', title:'Chang Yu-Lung: hạ bớt máu ăn thua rồi trả giá cho việc đó, hồ sơ từ 10 nguồn phỏng vấn', who:'Chang Yu-Lung',
    intro:'Rút từ 10 nguồn công khai tiếng Trung, trải từ 01/2015 tới 10/2024, trong đó có buổi trò chuyện 32 phút năm 2020 và clip DAZN năm 2024. Chang Yu-Lung (張玉龍, “Ngọc Diện Phi Long”, cựu số 1 thế giới, hạng 40 FargoRate) là cơ thủ hiếm hoi nói thẳng rằng anh đã tự hạ cường độ ham thắng của mình xuống, và nêu luôn cái giá phải trả.',
    body:[
      {h:'Bình tĩnh hơn không đồng nghĩa đánh hay hơn', p:'Năm 2020, bị hỏi vì sao thành tích sa sút, anh không đổ cho tuổi hay cho bàn: "Cũng không phải là tôi không tập, hay hết nhiệt với môn này. Nhưng thi đấu thì có lẽ không còn kiên cường ham thắng như hồi mới bắt đầu nữa, thắng thua không còn coi nặng như trước." Anh gọi trạng thái mới là “thuận theo tự nhiên”, và đặt nó ngay cạnh chuỗi kết quả đi xuống. Chính anh nối hai điều ấy với nhau, người ngoài không phải suy ra.'},
      {h:'Chỗ khó nhất là điểm cân, và anh thừa nhận chưa cân được', p:'Ngay sau khi mô tả trạng thái bình tĩnh, anh tự chỉ ra vấn đề: "Cái này thật ra cũng là một điểm khá khó cân cho cơ thủ." Người dẫn chương trình nói giúp cơ chế: càng phẳng lặng thì càng đánh đúng sức bình thường, nhưng hễ cái tâm được-mất nhẹ đi thì lại thiếu mất cảm giác tranh đua. Chang chốt: "Nói chung ở chỗ này là khó cân hơn cả." Anh nói hai lần rồi dừng, không đưa ra cách giải nào. Lời ấy thật hơn mọi khẩu hiệu kiểu thả lỏng đi rồi sẽ đánh hay.'},
      {h:'Xem lại băng cũ để lấy lại tâm thế, không chỉ lấy lại tay', p:'Kỹ thuật cụ thể nhất anh tự kể: "Đôi khi cảm giác bi không giữ được, chỉ còn cách đi tìm mấy đoạn video ngày trước, rồi bồi lại cảm giác tay của mình lúc đó, rồi mới đi tập mô phỏng lại, tức là cái tâm thế của mình hồi ấy, hay cảm giác tay các thứ, đều phải đi xem lại video cũ." Trong câu của anh, chữ “tâm thế” đứng ngang hàng với “cảm giác tay”. Trí nhớ về sự tự tin thì hay bịa; đoạn băng mình từng đánh hay thì không bịa được.'},
      {h:'Từ chối chuẩn hoá chính mình, và biết mình mất gì', p:'Anh có tư thế đứng cao nhất Đài Loan, tự mò ra, không ai dạy: "Cũng chẳng có tư thế nhất định nào cả, thấy nhìn rõ, đứng thoải mái nhẹ nhõm là được." Về cú mở theo công thức đang thịnh hành, anh nói: "Nếu mở theo công thức thì tôi thấy đánh lên không còn cảm giác tay của riêng mình nữa, nên tôi không muốn tập kiểu đó." Anh nêu chuyện này ngay trong đoạn giải thích vì sao kết quả đi xuống, nên anh không coi đó là lựa chọn không mất gì.'},
      {h:'Nói thẳng mình thiếu hạ tầng tâm lý', p:'Tháng 8/2024, ở tuổi 43, anh so sánh: "Người ta lúc thi đấu thì tâm thế rất bình ổn. Tôi nghe họ kể, cả về tập luyện lẫn về tâm thế họ đều có điều chỉnh, kiểu như đi tìm những người thầy tâm lý. Còn tôi, đôi lúc đang đánh thì thấy mông lung, phải cần có bạn giúp mình để ý chỗ yếu hoặc điểm mù, xong trận rồi mới rà lại được." Cùng bài, anh quy cả việc chưa quen thể thức mở luân phiên về “chuyện tâm thế”, không quy về kỹ năng.'},
      {h:'Ý chí đến sau kết quả', p:'Anh kể mình ra nước ngoài thi đấu không vì tham vọng: giải trong nước tiền thưởng ngày càng ít, "mà đánh cũng chẳng có cái cảm giác ham thắng ấy nữa, thôi thì ra ngoài đánh thử xem sao". Rồi máu ăn thua quay lại đúng lúc anh bắt đầu thắng: "Cứ đánh mãi rồi thấy ý chí chiến đấu càng lúc càng mạnh lên, thấy bắt đầu có cơ hội, thế là cứ từ từ đẩy lên. Cũng chẳng có kế hoạch gì đâu." Ngôi số 1 thế giới năm 2015 đến lúc anh đang đi dạy ở nước ngoài: "Không ngờ một giấc ngủ dậy đã thấy mình thành số 1 thế giới."'},
      {h:'Trận nhớ nhất là trận kéo lại từ thế thua, và là trận đánh đôi', p:'Được hỏi trận ấn tượng nhất, anh không chọn danh hiệu cá nhân nào: "Giải đôi World Cup năm 2015, trận chung kết, ban đầu chúng tôi bị dẫn tới bốn năm ván, rồi hai đứa từ từ kéo tỷ số về hoà, thậm chí vượt lên, rồi tới chức vô địch, cái cảm giác phấn khích đó không có cách nào nói đơn giản được." Thứ anh tả là quá trình kéo lại, chưa phải khoảnh khắc nâng cúp. Cùng mạch ấy, sau trận thua bán kết 2017 anh chỉ nói: "Thật sự đã dốc hết sức rồi, chúng tôi có cơ hội thắng, nhưng đều không nắm được." Không một chữ đổ lỗi.'},
    ]},
  {key:'psy_pro_pijuslabutis', tag:'Cơ thủ', title:'Pijus Labutis: thu hẹp sự chú ý, không nâng cường độ, hồ sơ từ 09 video/bài phỏng vấn', who:'Pijus Labutis',
    intro:'Rút từ 05 phỏng vấn video (04 podcast dài, tổng gần 03 tiếng) và 04 nguồn viết, trải từ 01/2023 tới 07/2026. Cơ thủ Lithuania sinh 1997, vô địch Hanoi Open 2025 và Derby City Bigfoot 2025. Mọi cơ chế chịu áp lực của anh đều đi một hướng: cắt bớt số thứ phải nghĩ tới.',
    body:[
      {h:'Đối tượng của trận đấu là cái bàn, không phải người bên kia', p:'Được hỏi làm sao đánh với bạn thân trong trận lớn, anh trả lời: "Có người bảo anh ra đó để giết đối thủ. Không. Anh ra đó để trình ra cái tốt nhất của chính mình, bởi tôi chỉ nhận lấy thứ mà cái bàn sẽ cho tôi. Nếu là tâm thế này thì tôi thậm chí không đánh với Moritz. Tôi đánh với chính tôi, tôi đánh với cái bàn." Hệ quả anh rút ra ngay sau đó: "Có lúc anh đổ được cho trọng tài xếp bi tồi, có lúc đổ được cho cái bàn vì mặt bàn lệch, nhưng không bao giờ là đối thủ. Anh ta chẳng làm gì sai." Đánh với bạn vẫn không dễ; việc anh làm chỉ là đổi đối tượng chú ý.'},
      {h:'Bị dồn 7-1 thì hạ mục tiêu từ thắng trận xuống thắng ván', p:'Derby City Classic 2024, sau 25 tiếng thi đấu không ngủ, anh bị Joshua Filler dẫn 7-1 ở set hai. Anh làm cùng lúc hai việc, hạ giá kết quả và giữ giá nỗ lực: "Tôi tự nói với mình rằng tôi có thể thua trận này, chẳng sao. Nhưng tôi sẽ thật sự giận chính mình nếu tôi không thử chiến đấu một chút." Rồi cắt nhỏ đích đến: "Tôi không cần đi tới ván tám. Tôi cần đi tới ván bốn, rồi cần đi tới ván năm, rồi xem tiếp chuyện gì xảy ra." Anh gỡ về 7-7 và đưa trận đấu tới ván quyết định.'},
      {h:'Nghịch lý: ốm và nóng làm anh chơi hay hơn', p:'Về chung kết Hanoi Open 2025 mà anh thắng 13-7: "Thứ thật sự giúp tôi là cái nóng. Khi anh ốm, anh chỉ tập trung được vào đúng một thứ vì đầu anh đang bận chiến đấu với bệnh. Lúc đó tôi nghĩ nhiều về chuyện đừng ngất ra đấy. Anh chỉ đi theo đúng một thứ, và đó cũng là thứ giúp anh không nhìn thấy khán giả." Anh nói cùng điều ấy về Mosconi Cup 2025 khi sốt suốt giải: "Cơ thủ đánh lúc ốm còn hay hơn lúc khoẻ, chỉ vì anh buộc phải tập trung vào một thứ. Anh không nghĩ quá nhiều." Suy ra từ đó (anh không tự nói): với người mà điểm yếu là nghĩ nhiều, bị cắt bớt khả năng nghĩ hoá ra lại có lợi.'},
      {h:'Mục tiêu là trạng thái, kết quả để nó tự tới', p:'Bốn nguồn cách nhau ba năm rưỡi ghi cùng một cấu trúc. Năm 2023: "Tôi không tập trung vào chuyện thắng các giải lớn. Tôi chỉ muốn ổn định." Năm 2024, khi đang ốm và lệch múi giờ: "Mỗi lần một cú. Chẳng có bí quyết nào." Năm 2026, trước chuỗi năm tuần thi đấu ở Mỹ: "Tôi thường không có mục tiêu. Tôi muốn ổn định nhất có thể và cảm thấy tốt nhất có thể. Nếu tôi làm được thế thì kết quả sẽ tới." Lặp lại qua nhiều nguồn như thế thì khó coi là câu đối đáp cho qua; đó là cách anh thật sự vận hành.'},
      {h:'Cố tình không lấy Mosconi Cup làm mục tiêu, vì đặt vào là hỏng', p:'Là cơ thủ Lithuania đầu tiên dự Mosconi Cup, nhưng anh nói: "Mosconi chưa bao giờ là mục tiêu của tôi. Mục tiêu tổng thể của tôi là trở thành nhà vô địch thế giới." Lý do anh nêu là một phép tính về cái giá tâm lý, không phải sự thờ ơ: "Nếu anh thật sự bắt đầu đuổi theo nó, sống chỉ vì nó, nó sẽ huỷ hoại anh. Đó là mục tiêu đẹp để đặt ra, nhưng anh không thể chỉ tập trung vào mỗi thứ đó." Với cơ thủ châu Âu, muốn có vé gần như bắt buộc phải vô địch một giải Major; biến điều đó thành mục tiêu là tự đặt cho mình một điều kiện gần bất khả.'},
      {h:'Hình dung dùng để khử độ mới lạ, không phải để nạp động lực', p:'Khi người dẫn nói về tự nhủ tích cực, anh chữa lại: "Tôi thiên về chuyện hình dung hơn. Nếu anh làm nhiều, anh thật sự bắt đầu tin nó sẽ thành thật." Ví dụ anh đưa ra là chức vô địch châu Âu lứa trẻ: "Tôi đã hình dung cảnh mình đứng trên bục với cái cúp. Rồi tôi đứng đó với cái cúp, và tôi không thấy phấn khích lắm, vì tôi từng ở đây rồi." Bộ khung anh khai năm 2026 cũng theo hướng ấy: thiền 10-15 phút gần như hằng ngày, tắm nước đá, phòng gym 4-6 buổi một tuần. Năm 2023 anh từng tự nhận tâm lý là “phần yếu nhất” của mình.'},
      {h:'Cho cảm xúc hai tiếng, rồi mới được phân tích', p:'Về trận thua Filler ở Derby: "Vài tiếng đầu bao giờ cũng kiểu, cảm xúc chen vào và anh cứ nghĩ đáng ra mình phải thắng, mình vừa có cơ hội lớn nhất đời mình. Và anh cứ tự đánh mình như thế hai, ba tiếng, cho tới khi anh bắt đầu từ từ phân tích nó. Rồi anh nhận ra là ổn thôi, anh chỉ việc đi tiếp và nhặt ra những thứ tốt." Anh tả một trình tự có thời hạn, không tả một cái đầu miễn nhiễm: cảm xúc trước, phân tích sau, và cảm xúc được cấp thời gian, không bị cấm. Anh cũng thừa nhận có đập bàn và luôn hối hận sau đó: "trò này làm anh phát điên".'},
    ]},
  {key:'psy_pro_sanjinpehlivanovic', tag:'Cơ thủ', title:'Sanjin Pehlivanović: giữ nguyên khâu chuẩn bị dù trận to hay nhỏ, hồ sơ từ 10 video/bài phỏng vấn', who:'Sanjin Pehlivanović',
    intro:'Rút từ 04 video có lời anh nói tiếng Anh (KAMUI 2018, Matchroom Pool 2025) và 06 bài báo có trích dẫn trực tiếp (MeridianSportBH, Radiosarajevo, Absolute Pool, World Nineball Tour), trải từ 2018 tới 03/2026. Cơ thủ Bosnia hạng 42 FargoRate này vận hành theo một nguyên tắc đơn giản: áp lực được phép đổi, khâu chuẩn bị thì không.',
    body:[
      {h:'Trận càng lớn, chuẩn bị càng phải giống hệt', p:'Khi được hỏi về áp lực ở các giải lớn, anh trả lời: "Giải càng lớn thì áp lực càng lớn, chuyện đó quá bình thường, nhưng khâu chuẩn bị thì luôn y hệt." Rồi anh tự hạ kỳ vọng ngay trong cùng câu: "Như mọi cơ thủ trong mọi môn, lúc nào bạn cũng thua nhiều hơn thắng. Tôi đã thua thật sự rất nhiều trận, nên tôi cố làm mọi thứ giống hệt nhau, bất kể đó là trận đấu kiểu gì." Anh chống áp lực ở khâu quy trình, không ở trong đầu: giữ nguyên thứ mình làm trước trận là cắt bớt một đường để tầm vóc trận đấu tác động vào mình.'},
      {h:'Cơn ác mộng riêng biến thành cái trần dưới', p:'Chung kết châu Âu 2021, dẫn Joshua Filler 8-7, anh trượt một quả bi dễ và thua 8-9. Anh gọi đó là "cơn ác mộng vĩnh viễn" của mình, phân tích lại, tìm ra vai có xê dịch, rồi vẫn nói thẳng: "Tôi sẽ không bao giờ giải thích được chính xác chuyện gì đã xảy ra." Câu kế tiếp là cách anh dùng cơn ác mộng ấy: "Khi điều tệ nhất đã xảy ra rồi thì sau đó chỉ có thể tốt lên thôi. Giờ tôi còn giỏi hơn khi bị áp lực, tôi cứ chơi lối chơi của mình, đối thủ là ai không quan trọng."'},
      {h:'Học thua là điều kiện, không phải hậu quả', p:'"Nỗi sợ thua trói chân người ta. Nếu bạn không học cách thua thì bạn không bao giờ thắng được, chuyện đó đúng 100%", và anh chứng minh bằng hành vi, không bằng lời: "Chính tôi đã bỏ tiền đóng lệ phí dự cả những giải mà tôi biết trước là mình sẽ thua hai trận." Người tập nghiệp dư thường làm ngược lại, né bảng đấu mạnh để giữ tỷ lệ thắng đẹp rồi đứng yên nhiều năm.'},
      {h:'Sân nhà: gọi tên áp lực rồi đổi nó thành adrenaline', p:'Sarajevo tổ chức giải Major hai năm liền và anh nói về áp lực cả hai lần. Năm 2025: "Giải nào tôi cũng muốn đi sâu, nhưng giải này thì đặc biệt. Tôi có thấy áp lực một chút, nhưng tôi mê adrenaline, nên nó đẩy tôi chơi tốt hơn." Năm 2026, giọng thẳng hơn: "Có một giải Major ở Sarajevo là điều rất đặc biệt, nhưng tất nhiên đánh ở nhà thì áp lực rất lớn." Trước đó, khi giải mới được công bố, câu đầu tiên anh nói là "tôi không muốn tự đặt quá nhiều áp lực lên mình".'},
      {h:'Bốn bước xử lý một trận thua đau', p:'Bị loại ở ván quyết định ngay trước khán giả nhà tại European Open 2026, anh trả lời gọn đúng bốn bước: "Bị loại kiểu này thì thật sự đau, nhất là khi đang chơi trước khán giả nhà. Tiếc là bi không lăn theo ý tôi và cú mở của tôi không chạy đúng như tôi cần. Xin chúc mừng Imran, anh ấy xứng đáng thắng. Giờ là lúc thiết lập lại, rút kinh nghiệm, và chuẩn bị tốt hơn cho giải tới." Thừa nhận cảm xúc, chỉ ra nguyên nhân kỹ thuật cụ thể, công nhận đối thủ, rồi chuyển sang việc chuẩn bị; không câu nào đổ cho áp lực.'},
      {h:'Cái giá trả bằng thân thể, và hai chỗ để trút', p:'"Tôi cố hết sức giữ tâm thế tích cực suốt kỳ giải, vì ở giải đấu bạn tiêu hao rất nhiều bản thân mình. Tôi nhớ hình như là Premier League Pool, tôi sụt chừng sáu cân trong một tuần khi vào tới bán kết." Anh cũng thừa nhận điều ít ai nói ra: một năm đi đường tám tới chín tháng, có lúc "tự hỏi mình có cần tất cả những thứ này không; ai bảo những ý nghĩ như thế chưa bao giờ chạy qua đầu họ thì người đó nói dối". Thứ giữ anh lại là hai địa chỉ cụ thể: phòng tập tạ, "cái van xả tốt nhất của tôi", và câu lạc bộ của gia đình, nơi anh gọi là "chỗ trú".'},
      {h:'Không bao giờ hài lòng, và tự biết đó có thể là điểm hỏng', p:'Năm 2022, lúc 20 tuổi: "Tôi luôn mơ một cái gì đó lớn và không bao giờ hài lòng. Có thể đó cũng là điều dở, có thể theo một cách nào đó tôi không biết tận hưởng khoảnh khắc. Và kể cả khi trở thành nhà vô địch thế giới, tôi vẫn sẽ không hài lòng." Ba năm sau, anh đặt điều kiện ngược lại cho chính sự nghiệp: "Tôi chỉ muốn tận hưởng nó. Nếu tôi ngừng tận hưởng, tôi sẽ dừng lại." Hai câu chỉ hoà nhau nếu tách ra: thứ anh tận hưởng là quá trình đứng ở bàn, thứ anh không bao giờ hài lòng là kết quả.'},
    ]},
  {key:'psy_pro_bernieregalario', tag:'Cơ thủ', title:'Bernie Regalario: hồi hộp thì nhận, tự tin thì treo vào buổi tập, hồ sơ từ 6 bài phỏng vấn', who:'Bernie Regalario',
    intro:'Rút từ 08 trích dẫn thật trong 06 bản tin có lời trực tiếp của Bernie “Li\'l Prince” Regalario (Philippines, sinh 2005, hạng 44 Fargo Rate, rating 813), trải từ 06/2019 tới 03/2024. Regalario chưa có buổi phỏng vấn dài nào bằng tiếng Anh trên mạng công khai nên tư liệu mỏng, nhưng tám câu ấy chạy gần như y hệt nhau ở tuổi 14, 18 và 19: không giấu hồi hộp, không dựng vẻ lì lợm, và đặt điểm tựa vào khối lượng đã tập, không vào cảm giác tự tin.',
    body:[
      {h:'Hồi hộp tan dần trong lúc chơi', p:'Tháng 10/2023, 18 tuổi, lần đầu dự một giải Matchroom, Regalario hạ đương kim vô địch US Open Ko Ping-Chung 9-2 ở Hanoi Open. Ngay sau đó anh nói: "Nó có ý nghĩa rất lớn vì đây là lần đầu tiên tôi dự một giải như thế này. Tất nhiên là tôi đã rất, rất hồi hộp, nhưng càng đánh thì tôi càng chơi tốt lên." Cách gỡ anh nêu là thời gian chơi, không có câu tự nhủ hay nhịp thở nào. Ba tháng sau, vào tứ kết Chinese Taipei Open, thứ anh nêu ra vẫn là đà, chưa phải danh hiệu: "Tôi mong mình giữ được cái đà này." Hai câu cùng một cách hiểu về phong độ: phong độ tích luỹ theo số ván đã đánh, không bật lên theo ý chí. Hệ quả là những ván đầu luôn là vùng nguy hiểm, và đừng đợi hết run rồi mới cho phép mình chơi hay.'},
      {h:'Gặp tên lớn: phản ứng là phấn khích, rồi đổi ngay thành một buổi tập', p:'Cùng buổi trả lời ở Hà Nội, anh kể: "Tôi nhìn nhánh đấu và thấy đối thủ kế tiếp của mình là Ko Ping-Chung, và tất nhiên là tôi thấy phấn khích. Tôi tập trước trận, rồi tôi cứ chơi đúng lối chơi của mình thôi." Với anh, phấn khích là phản ứng hiển nhiên, nên mới có chữ “tất nhiên”. Cả câu là một chuỗi ba bước đúng thứ tự: thấy tên đối thủ, thấy phấn khích, đi tập, rồi vào trận giữ nguyên lối chơi. Chỗ hỏng phổ biến nằm giữa bước hai và bước ba, khi người ta ngồi nghĩ về đối thủ suốt tới giờ đánh, không đi tập.'},
      {h:'Tự tin treo vào việc đã làm, không dựng trước bằng lời', p:'Tháng 3/2024, 19 tuổi, lần đầu sang Mỹ thi đấu Premier League Pool với lịch ngày đầu gặp liên tiếp Albin Ouschan, Joshua Filler và số 1 thế giới Francisco Sanchez Ruiz, anh nói: "Tôi đã tập cực kỳ chăm để chuẩn bị cho giải này, và tôi tin là mình chơi được." Cấu trúc câu quan trọng hơn nội dung: phần tự tin đứng sau và treo vào phần chuẩn bị. Joshua Filler tự dựng niềm tin như một công cụ nghề; ở Regalario, tự tin là kết luận rút ra từ một việc đã xảy ra. Cách này không sụp khi đối thủ chơi hay, nhưng cũng không có gì để bám vào ở giải mà mình biết là vào chưa đủ tập.'},
      {h:'Động cơ đặt ở ngoài bản thân: lá cờ và những người đã bỏ tiền ra', p:'Trước chuyến đi Mỹ, ngày 18/03/2024, anh cảm ơn đích danh giám đốc Matchroom Emily Frazer cùng hai người chống lưng chi phí ở câu lạc bộ Marboys, rồi nói: "Tôi sẽ làm hết sức mình vì lá cờ và vì đất nước." Ở tuổi 19, câu tự nói về động cơ của anh không có chữ nào về tiền, thứ hạng, hay việc chứng minh bản thân. Suy ra từ đó (anh không tự nói): động cơ đặt bên ngoài không cạn khi tự ái đã no, nhưng nó đưa thêm người vào phòng, và mỗi cú hỏng có thêm một địa chỉ để thấy có lỗi.'},
      {h:'Thua chung kết: đóng lại bằng lòng biết ơn, không bằng chẩn đoán', p:'Thua đàn anh Carlo Biado 7-13 ở chung kết Chinese Taipei Open tháng 01/2024, anh viết ngay sau trận, được hai toà báo lớn dẫn nguyên văn: "Thua anh Carlo Biado ở chung kết, nhưng em vẫn rất biết ơn vì đã vào được tới trận cuối. Chúc mừng anh." Câu chỉ có ba thành phần: nêu sự thật thua, nêu điều mình biết ơn, chúc mừng người thắng. Phải đọc đúng bản chất của nó: một bài đăng công khai, đã qua bộ lọc hình ảnh. Bài đăng cho biết chắc hình mẫu anh muốn giữ khi thua, chưa cho biết anh thật sự nghĩ gì nửa giờ sau đó.'},
      {h:'Cam kết về nỗ lực, không cam kết về kết quả, từ 14 tới 19 tuổi', p:'Năm 2019, khi mới 14 tuổi và đang chuẩn bị lên lớp 9, anh nói về giải sắp tới: "Tôi sẽ làm hết sức mình ở giải Wilde Blu 9 bi và 10 bi cuối tuần này." Năm năm sau, trước giải đầu tiên trong đời ở Mỹ, câu vẫn là "tôi sẽ làm hết sức mình vì lá cờ và vì đất nước". Cùng một khuôn: không hứa vô địch, không nêu mục tiêu thứ hạng, không nêu đối thủ phải hạ. Có thể đó chỉ là khuôn nói lễ phép mà báo Philippines vẫn trích của mọi vận động viên trẻ; còn nếu đó là cách anh tự đặt mục tiêu thật, thì thứ anh cầm trong tay là phần việc mình làm, chưa phải kết quả trận đấu, và một trận thua không làm mất thang đo về chính mình.'},
      {h:'Bốn chỗ trống phải thừa nhận, không lấp bằng suy đoán', p:'Tư liệu công khai không trả lời được: anh làm gì trước mỗi cú đánh, anh nghĩ gì về đám đông, anh xử lý trận thua ra sao ở phía trong, và anh muốn danh hiệu nào. Chữ “hồi hộp” xuất hiện đúng một lần, năm 2023, và anh nói nó tan đi. Cả 08 câu đều rơi vào quãng 2019-2024, tức trước bán kết thế giới 2025 ở Jeddah, bước nhảy lớn nhất đời anh. Mọi điều ghi ở đây là chân dung của một người trước bước nhảy đó.'},
    ]},
  {key:'psy_pro_jamesaranas', tag:'Cơ thủ', title:'James Aranas: run tay vẫn đánh, và neo lòng tin vào thế bi, không vào cảm giác, hồ sơ từ 8 nguồn phỏng vấn', who:'James Aranas',
    intro:'Rút từ 10 câu nói thật trong 08 nguồn có lời trực tiếp của James “Dodong Diamond” Aranas (Philippines, sinh 1992, hạng 46 FargoRate, rating 811), trải từ 04/2018 tới 07/2025. Aranas chưa có buổi phỏng vấn dài nào bằng tiếng Anh nên tư liệu mỏng, nhưng mười câu ấy chỉ đúng một mẫu: kỹ năng ở tầm đỉnh, lòng tin vào bản thân thì luôn đi sau, và anh bù bằng hai thứ nằm ngoài mình là thế bi trước mắt và những người đứng sau lưng.',
    body:[
      {h:'Run tay vẫn đánh, và neo vào thế bi', p:'Ngày 11/05/2023 tại Brentwood (Anh), Aranas vào World Pool Masters bằng suất đặc cách, hạng 75 thế giới, và hạ số 1 thế giới kiêm đương kim vô địch thế giới Francisco Sanchez Ruiz 9-7 ngay vòng một. Ngay sau trận anh nói với Matchroom Pool: "Tôi đã rất hồi hộp, nhưng tôi biết là mình phải chiến. Lúc đầu tay tôi run. Tôi tự trấn tĩnh lại, và tôi biết rằng chỉ cần thế bi mở ra là tôi đủ sức dọn bàn." Trình tự bốn bước ấy không có bước nào là chờ hết run. Phần cuối đáng học nhất: thứ anh tin là một mệnh đề có điều kiện, đối chiếu được bằng mắt ngay trên mặt bàn, khác với “tôi đang chơi hay” hay “tôi mạnh hơn nó”. Joshua Filler tuyên bố "trong đầu tôi, tôi biết mình là tay cơ giỏi nhất", tức dựng niềm tin về con người mình; Aranas dựng niềm tin về năng lực kỹ thuật trong một tình huống cụ thể. Điểm tựa ấy nhỏ hơn nhưng không cần bảo trì và không sụp khi đối thủ chơi hay.'},
      {h:'Chỗ hỏng: từng từ chối lời mời dự giải lớn vì không tin mình đủ sức', p:'Trang 77.billiards, 20/08/2023, thuật lại buổi phỏng vấn Aranas dành cho kênh Window\'s Open trước World Cup of Pool: sau gần 05 năm thi đấu khắp nơi mà chưa có danh hiệu quốc tế lớn nào, anh thừa nhận Alex Pagulayan nói đúng khi bảo anh cần một hình dung rõ ràng về con người cơ thủ mình muốn trở thành; và đã có những lần anh từ chối lời mời dự giải danh giá, kể cả lời mời của Matchroom, vì không tin đủ vào khả năng của mình. Đó là lời thuật lại của người viết bài, không phải lời Aranas, nhưng mốc thời gian ủng hộ nó: danh hiệu quốc tế lớn đầu tiên của anh tới ngay sau đó. Chỗ hỏng nằm ở việc tự xếp hạng mình; tay cơ của anh thì chưa bao giờ có vấn đề.'},
      {h:'Động cơ là lá cờ, không phải tiền hay thứ hạng', p:'Ngày 19/07/2023, hai tuần sau chức vô địch World Cup of Pool, Aranas nói với các nhà báo thể thao Philippines (Manila Standard ghi lại): "Mơ ước thật sự của tôi là được làm vận động viên đội tuyển quốc gia. Tôi muốn mang lá cờ Philippines mỗi lần tôi ra trận", và "Bằng mọi giá, tôi sẽ làm mọi thứ để vào được đội tuyển quốc gia." Người vừa vô địch World Cup of Pool cho Philippines khi đó vẫn chưa phải tuyển thủ quốc gia. Mức chênh giữa thành tích và danh phận ấy giải thích cường độ của câu "bằng mọi giá": thứ anh muốn là được công nhận là người đại diện cho nước mình, hơn là thêm danh hiệu.'},
      {h:'Sẵn sàng để người khác thắng thay mình', p:'Ngày 24/07/2025 tại Jeddah, lần đầu vào vòng 16 một kỳ vô địch thế giới sau khi hạ David Alcaide và Mickey Krause, anh nói với World Nineball Tour: "Có nhiều người Philippines cùng đứng đây với tôi, điều đó có ý nghĩa rất lớn. Tôi tin một trong số chúng tôi có thể mang chức vô địch này về cho đất nước. Kể cả nếu người đó không phải tôi, tôi vẫn tự hào khi thấy một người Philippines lên ngôi." Câu này hiếm gặp trong thể thao cá nhân, và có hai mặt: động cơ đặt ở tập thể thì tháo bớt tải cho mỗi cú đánh, nhưng người đã tự cho phép mình thua cũng có ít lý do hơn để cào cấu giành ván cuối. Anh thua Ko Ping Chung ở chính vòng 16 ấy.'},
      {h:'Trong nội dung đôi, đồng đội là chỗ dựa của anh', p:'World Cup of Pool 2023 là nội dung đôi đánh luân phiên, mỗi người chỉ kiểm soát một nửa số cú. Aranas và Johann Chua vào giải với tư cách hạt giống trắng, ba lần liên tiếp mất thế dẫn lớn rồi vẫn thắng, và trở thành đội hạt giống trắng đầu tiên vô địch. Hỏi về những khoảnh khắc căng nhất, Aranas không nói về mình: "Cậu ấy làm được hết những cú cực khó. Tôi có thể dựa vào cậu ấy." Hai người quen nhau từ năm 13 tuổi, học chung trường. Mẫu tâm lý đặt điểm tựa ra ngoài bản thân hợp với nội dung đồng đội hơn hẳn: danh hiệu lớn nhất sự nghiệp anh tới ở đúng nội dung có thêm một người đứng cạnh.'},
      {h:'Trục ổn định nhất suốt bảy năm: nhớ những người đã đỡ mình', p:'Năm 2018, khi được hỏi lời khuyên cho người trẻ, anh trả lời bằng tiếng Filipino: "Luôn nhớ mình từ đâu tới, và đừng bao giờ quên những người đã giúp mình đi tới được giấc mơ." Năm 2023, câu đầu tiên anh nói sau chức vô địch thế giới là "Tôi muốn cảm ơn bạn bè, gia đình và tất cả người Philippines ở quê nhà. Không có gia đình thì tôi đã không ở đây." Năm 2025, vẫn là những người Philippines đứng cùng anh. Ba mốc cách nhau bảy năm cùng nêu đúng một thứ, và không mốc nào nhắc tiền, thứ hạng hay việc chứng minh với ai; trục này bền hơn cả trục nói về sự hồi hộp.'},
      {h:'Số đo ủng hộ mẫu này: ván quyết định anh thắng nhiều hơn ván thường', p:'Theo trang dữ liệu Billiard Walker (cập nhật 30/08/2026), tỷ lệ thắng chung của Aranas ở vòng chính là 62,1% (77 thắng / 47 thua), nhưng tỷ lệ thắng ở trận hill-hill (hai bên cùng chạm ván quyết định) là 69,2% (09 trên 13). Ở ván quyết định anh mạnh hơn bình thường, con số hiếm vì phần lớn cơ thủ tụt xuống ở đó. Con số khớp với cơ chế đã nêu: người neo vào thế bi, không neo vào cảm giác, thì không mất neo khi sức ép tăng. Chỗ anh gãy nằm ở chiều ngược lại: bán kết Masters 2023 anh dẫn Ko Pin-Yi 9-7, chỉ còn hai ván là vào chung kết, rồi thua bốn ván liên tiếp, đúng lúc thứ phải nghĩ tới đã chuyển từ thế bi trước mặt sang kết quả sắp tới.'},
    ]},
  {key:'psy_pro_skylerwoodward', tag:'Cơ thủ', title:'Skyler Woodward: hạ trọng lượng trận đấu, không cố tăng sức chịu đựng, hồ sơ từ 11 video/bài phỏng vấn', who:'Skyler Woodward',
    intro:'Rút từ 11 nguồn có lời trực tiếp của Skyler “Bluegrass Badass” Woodward (Mỹ, hạng 48 FargoRate, rating 811, hai lần MVP Mosconi Cup), trải từ 11/2015 tới 10/2025, dày nhất là hai podcast dài: Doggin\' It tập 30 (03/2021) và The Boom and Freezer Show tập 5 (07/2025). Woodward chống áp lực bằng cách hạ thấp cái giá của trận đấu, không bằng cách chịu đựng giỏi hơn, và anh là một trong số rất ít cơ thủ tự nói ra mặt trái của chính công cụ ấy.',
    body:[
      {h:'Lá chắn gốc: “tuần sau anh vẫn phải gặp lại tôi”', p:'Khi được hỏi làm sao giữ được bình tĩnh ở những ván quyết định, Woodward truy về thời thiếu niên đánh giải bàn nhỏ mỗi cuối tuần: "Tôi tự bảo mình: áp lực là cái gì? Nó quan trọng ở chỗ nào? Nếu tôi thua thì tôi thua, tôi đi giải kế tiếp. Tuần sau lại gặp anh thôi. Nếu tôi thắng thì tôi thắng, tuần sau vẫn lại gặp anh. Nên dù thế nào thì cũng chẳng thay đổi được gì." Ý anh là trận này không nặng như vẻ ngoài của nó; anh không tự nhận mình mạnh hơn áp lực. Ngay câu kế tiếp anh tự chỉ ra chỗ hỏng: "Có thể ở vài mặt thì nó tốt, nên cũng có thể có lúc nghĩ như thế lại không phải là hay nhất, vì ở những giải lớn này thì anh muốn thắng. Đáng lẽ anh nên tự đẩy mình mạnh hơn một chút." Một cái đầu không sợ thua cũng là một cái đầu khó ép mình cố thêm.'},
      {h:'Mười năm để sửa lại bản tự đánh giá của chính mình', p:'Năm 2015, trước kỳ Mosconi Cup đầu tiên ở tuổi 22, anh nói với World Nineball Tour: "Tôi chưa bao giờ thực sự thấy hồi hộp hay áp lực. Tôi biết Mark và vài người nữa đã bảo tôi rằng giải này khác hẳn mọi giải khác." Anh dẫn lại lời cảnh báo rồi gạt đi. Sau 10 kỳ dự giải, lời khai đảo chiều: "Phải cứng đầu óc mới đánh nổi Mosconi. Đánh bao nhiêu lần cũng thế thôi. Tôi đánh 10 lần rồi mà năm nào cũng vẫn căng." Anh phân định rõ hai loại giải: "Tôi cố để không cảm thấy áp lực, nhất là ở các giải thường. Còn Mosconi Cup thì lần nào tôi cũng cảm thấy. Cái đó thì không thoát được."'},
      {h:'“Chờ tới lượt mình”: biến thời gian ngồi chờ thành thời gian trung tính', p:'Sau khi thắng Ko Ping Chung 10-0 ở Spanish Open 2023, anh dùng chính trận đó để giải thích vì sao không bao giờ buông khi bị dẫn: "Chuyện đó cho thấy những tay cơ hàng đầu có thể thắng liền bao nhiêu ván mà đối thủ không thắng nổi ván nào. Nên tôi cứ ngồi đó, tôi thật sự chỉ đang chờ tới lượt mình. Nếu anh làm được thế thì tại sao tôi lại không làm được? Chỉ cần tôi được lên bàn và có cơ hội, thì mọi thứ nằm ở tôi." Anh đọc chuỗi thắng của đối thủ thành bằng chứng rằng chuỗi thắng là thứ làm được, không thành bằng chứng rằng mình thua. Anh cũng không giả vờ là ý nghĩ xấu không tới: "Lúc bị dẫn thì tôi cảm thấy nó. Tôi tự nhủ, thật à, lại thế này nữa à? Nhưng chỉ cần tôi có một cơ hội là tôi bắn ngay."'},
      {h:'Chịu được ba nghìn người la ó, gục trước hai trăm người ngồi im', p:'Nét lạ nhất của hồ sơ nằm ở đây. Về trận gặp Jayson Shaw ở châu Âu: "Tôi không nghe thấy ai hò cho mình. Tôi thấy như mình đứng đó một mình, và nó giống như mọi thứ đều không còn quan trọng nữa. Tôi chỉ muốn thắng để đáp trả đám đông." Nhưng sau lần đầu dự Reyes Cup ở Manila tháng 10/2025: "Có hai ba trăm khán giả mà im phăng phắc... Nó làm tôi nhận ra rằng tôi thà có mười người trên khán đài, hoặc ba nghìn người cùng lúc gào vào mặt mình, còn hơn. Chính cái im phăng phắc ấy mới hạ được tôi." Suy ra từ đó (anh không tự nói): hệ thống của Woodward chạy bằng năng lượng bên ngoài, kể cả năng lượng thù địch cũng được, miễn là có; môi trường trung tính không cho anh thứ gì để chuyển hoá.'},
      {h:'Dưới áp lực, nhịp chậm lại và cái chạy ra là thứ đã thuộc ở nhà', p:'Nói với Karl Boyes tại US Open 2022, khi được hỏi cây cơ mới có bị “chui vào đầu” lúc căng không: "Áp lực chắc chắn làm thay đổi chuyện đó, vì lúc tập thì cú nào cũng vào, bởi anh đang vung cơ thoải mái. Còn áp lực thì làm anh chậm lại, và anh gần như quay về đúng những gì anh đã thuộc ở nhà." Hai hệ quả trong một câu: áp lực làm chậm, không làm vội, và nội dung buổi tập quyết định nội dung trận đấu. Nội dung tập của anh cực gọn: "Tôi chỉ rải 12 bi ra bàn rồi tập ăn hết theo thứ tự... Trước giải tôi cố tập ít nhất 2 tiếng mỗi ngày." Anh thừa nhận không làm nổi bài tập lặp: "Tôi không ngồi đó dựng thế bi, đánh lại, dựng lại được", nên phần cần sửa được gài thẳng vào lúc tập ăn bàn.'},
      {h:'Trận vừa thua tạo ra khoản nợ, không tạo ra sự né tránh', p:'Ở Mosconi Cup 2019, khi Joshua Filler đang thắng các tay cơ Mỹ khác với tỷ số cộng dồn 15-1, Woodward chủ động xin gặp: "Tôi bảo Johan: tôi không biết Filler sẽ được xếp ở trận nào, nhưng anh nghĩ anh ta đánh ở đâu thì cứ xếp tôi vào đó." Lý do anh nêu là một tính toán: "Hạ được anh ta thì nó sẽ hạ sự tự tin của họ xuống, vì anh ta chắc chắn là người đáng gờm nhất bên đó." Anh thắng trận đó và đoạt MVP. Cùng nét ấy ở giải cá nhân, khi bốc trúng hai người vừa loại mình trong vòng hai tuần: "Tôi kiểu, đúng rồi, tôi muốn gặp lại họ vì họ vừa hạ tôi. Tôi muốn đòi lại."'},
      {h:'Hai loại thất bại, hai cách xử khác nhau', p:'Loại một, lỗi của mình, anh mổ tới nơi: "Nếu tôi trượt do lỗi của tôi, nếu tôi chọn sai cú, thì tôi nghĩ về cú trượt đó: tại sao tôi lại trượt? Đáng lẽ tôi không nên đánh quả này, đáng lẽ nên chặn." Loại hai, thua mà không có lỗi nào, anh đóng lại ngay: "Mà tôi đánh hoàn hảo. Tôi chẳng làm gì sai cả." Kèm bằng chứng từ chính đời mình: "Anh có thể chơi hoàn hảo mà vẫn thua. Mới cách đây vài năm, thời điểm đó tôi đang chơi hay nhất đời mình mà chẳng ra kết quả nào. Đó là một trong những năm tệ nhất của tôi." Về khoảng trống lớn nhất trong bảng thành tích (chưa có danh hiệu cá nhân cỡ thế giới, ba lần vào bán kết major đều thua người sau đó lên ngôi), anh chọn cách nhìn thuần xác suất: "Cứ gõ cửa mãi thì rồi cửa cũng phải mở."'},
    ]},
  {key:'psy_pro_kyleamoroto', tag:'Cơ thủ', title:'Kyle Amoroto: giữ nguyên đánh giá cho mình sau trận thua, neo động cơ vào đứa trẻ ngày trước, hồ sơ từ 7 nguồn phát ngôn công khai', who:'Kyle Amoroto',
    intro:'Rút từ 14 phát ngôn thật của Kyle “Sharp Shooter” Amoroto (Philippines, sinh 2002, hạng 50 FargoRate) trong 07 nguồn công khai trải từ 06/2024 tới 09/2026: bài đăng Instagram và Facebook chính chủ, cùng lời xin lỗi 08/2024 và các câu được The Manila Times dẫn nguyên văn. Amoroto chưa từng có buổi phỏng vấn dài nào bằng tiếng Anh, nên toàn bộ trích dẫn ở đây là chữ anh tự viết, không phải lời nói ứng khẩu. Chúng cho biết chắc hình mẫu anh muốn giữ, chưa cho biết anh nghĩ gì lúc cúi xuống vào cơ.',
    body:[
      {h:'Thua sát nút thì giữ nguyên điểm chấm cho màn trình diễn', p:'Ngày 05/06/2024, bị loại khỏi giải vô địch thế giới ở Jeddah sau một trận hill-hill (hai bên cùng chạm ván quyết định), anh viết ngay trong ngày: "Giải vô địch thế giới của tôi ở Jeddah đã kết thúc. Tôi đã chơi tốt, đúng phiên bản tốt nhất của lối chơi của mình, nhưng vận may đã không đến trong trận hill-hill." Câu tự đánh giá đứng nguyên, phần thiếu được gán cho vận may, không gán cho năng lực. Cách này bảo vệ được sự tự tin qua đêm; mặt trái (suy ra từ tư liệu, anh không tự nói) là nó dễ nuốt mất bước ngồi tìm xem hỏng ở đâu. Cách dùng được là giữ cả hai như hai việc riêng.'},
      {h:'Đóng trận thua bằng lịch trình, không bằng chẩn đoán', p:'Ngay dưới câu thông báo bị loại ở Jeddah là danh sách chín giải anh sẽ đi tiếp trong năm, rồi hai câu ngắn: "Tôi sẽ trở lại mạnh hơn!" và "Như mọi khi, đi tiếp giải sau." Chữ “như mọi khi” quan trọng nhất trong câu, vì nó báo đây là nếp đã thành, không phải một lần gồng lên. Với người hay ngồi lại nhiều ngày sau một trận thua, thứ đáng chép về là cơ chế, hơn là thái độ lạc quan: có sẵn việc kế tiếp đã ghi ra giấy thì trận vừa rồi hết chỗ để ở lại.'},
      {h:'Động cơ neo vào đứa trẻ ngày trước, không neo vào danh hiệu phía trước', p:'Tối 23/11/2025, sau khi hạ chính đàn anh Johann Chua 11-5 để vô địch All Japan Championship, anh viết: "Trước đây tôi là người ngồi xem. Bây giờ tôi là người bị nhìn vào." Rồi câu đáng giữ nhất của cả hồ sơ: "Hãy luôn nhìn lại phiên bản nhỏ tuổi hơn của chính mình, vì mọi giấc mơ đều bắt đầu từ đó, và ở đó bạn sẽ tìm lại được lý do vì sao mình bắt đầu." Kỹ thuật tự nhắc này dùng được ngay: lúc mất động lực, hỏi hồi đó mình bắt đầu vì cái gì, đừng hỏi mình muốn đạt gì. Điểm neo đặt ở quá khứ không hụt đi khi chuỗi kết quả xấu đi.'},
      {h:'Trận nguy hiểm nhất là trận gặp chính hình mẫu của mình', p:'Cũng trong bài đăng đó, anh cảm ơn đúng người anh vừa đánh bại: "Từ khi tôi còn bé, anh là lý do khiến tôi tin rằng mình có một chỗ trong môn này." Anh bị Chua dẫn 0-3 ở chung kết rồi thắng liền năm ván. Suy ra từ đó (anh không tự nói): với người mà động cơ gốc là một hình mẫu cụ thể, trận gặp chính hình mẫu ấy dễ bị đánh trong tư thế đàn em, và tư thế đàn em ở đây nếu có thì cũng chỉ kéo dài ba ván đầu.'},
      {h:'Ý muốn bỏ cuộc: viết ra công khai, đặt trước danh sách cúp', p:'Tổng kết năm ngày 31/12/2025, năm thành công nhất đời anh, mở đầu bằng những thứ có trước cúp: "Trước khi có được những chiếc cúp này, đã có những trận thua, những nỗi hoài nghi, và những lúc muốn bỏ cuộc. Thất bại đã thử thách sự kiên nhẫn, tính kỷ luật và niềm tin của tôi, nhưng nó chưa bao giờ chặn được tôi." Ba mức khác nhau đặt sát nhau: thua là sự kiện, hoài nghi là trạng thái, muốn bỏ cuộc là ý định. Ba thứ bị thất bại thử thách đều không thuộc về kỹ thuật: kiên nhẫn, kỷ luật, niềm tin.'},
      {h:'Cú ngã lớn nhất nằm ngoài bàn bi-a, và anh tự chẩn đoán bằng hai chữ', p:'Tháng 09/2024, Amoroto bị đình chỉ khỏi các giải thuộc World Nineball Tour vì cáo buộc dàn xếp một trận đấu riêng ở Philippines, và mất gần hết nhà tài trợ. Trong lời xin lỗi công khai trước đó, anh viết: "Mấy ngày qua tôi không ngủ được", và "Sự vội vàng và lòng tham của tôi đã dẫn tới một sai lầm nghiêm trọng." Đối chiếu với mục đầu tiên thì lộ ra một khuôn: thua trên bàn thì phần thiếu quy cho vận may, sai ngoài bàn thì quy thẳng vào tính cách mình. Cũng trong bài ấy có câu duy nhất anh nói bi-a là gì với mình: "Đây là đam mê của tôi, là việc của cả đời tôi."'},
      {h:'Sau cú ngã: mục tiêu không đổi theo phong độ', p:'Tháng 12/2025 anh viết bằng tiếng Philippines một câu chơi chữ: "May mà tôi vẫn giữ được thói cứ nện tới nện lui, hơn là ngồi rầu rĩ mãi." Đầu tháng 9/2026, trước khi bay đi Thượng Hải dự China Open, tức hai tuần sau chức vô địch Formosa Cup và bốn tháng sau Peri-Laili Cup: "Chúc tôi may mắn nhé, mục tiêu vẫn y như cũ." Anh không nâng kỳ vọng theo chuỗi thắng, cũng không hạ xuống sau chuỗi thua. Tư liệu công khai không cho biết mục tiêu ấy cụ thể là gì, và cũng không có một chữ nào của anh về quy trình trước cú đánh hay về đám đông; đó là hai chỗ trống phải thừa nhận, không lấp bằng suy đoán.'},
    ]},
  {key:'psy_pro_denisgrabe', tag:'Cơ thủ', title:'Denis Grabe: gọi tên khuyết điểm rồi sửa, và xây tự tin từ bằng chứng, hồ sơ từ 07 video/bài phỏng vấn', who:'Denis Grabe',
    intro:'Rút từ 02 podcast dài (tổng gần hai tiếng) và 04 bài phỏng vấn viết, trải từ 07/2023 tới 08/2026. Cơ thủ Estonia sinh 1990, vô địch Maldives Open 2024, thắng Joshua Filler ở chung kết Las Vegas Open 2025 sau khi bị dẫn hai set, đoạt danh hiệu Major đầu tiên ở tuổi 36. Anh nói thẳng hai khuyết điểm tâm lý cũ của mình rồi tả bản sửa, và niềm tin nào của anh cũng lắp từ thành tích đã có, không tự tuyên bố.',
    body:[
      {h:'Hai khuyết điểm anh tự khai, và thước đo anh thay vào', p:'Được hỏi thẳng có phải phần tâm lý đang giữ chân mình lại, anh đáp: "Trước kia tôi nghĩ mình đã quá cáu với mấy cú may của đối thủ. Và trước kia có lẽ tôi buông quá dễ, còn giờ tôi cố chiến đấu tới cùng. Tôi cố tập trung hơn, nghiêm túc hơn và dốc trăm phần trăm, để ngay cả khi thua tôi vẫn biết mình đã làm hết sức." Cả hai khuyết điểm đều là chuyện đầu óc, không dính kỹ thuật, và anh gọi tên chúng không quanh co. Thước đo anh dùng bây giờ là một thứ tự chấm được ngay sau trận, không lấy kết quả, nên vẫn dùng được trong ngày chơi tệ.'},
      {h:'Câu “thua cũng chẳng sao” là công cụ, không phải niềm tin', p:'Chung kết Maldives 2024, anh dẫn 9-4, trượt bi quyết định rồi bị gỡ về 9-9. Ý nghĩ trong đầu lúc ấy: "Thua thì thua thôi, đời vẫn tiếp diễn, nó chỉ là một trận đấu. Tôi cố giữ tinh thần tích cực rằng mình vẫn còn cơ hội thắng, và nếu có cơ hội thì tôi có thể dọn sạch bàn." Chưa đầy một phút sau, kể lại cùng tình huống đó, anh nói: "Tôi hẳn đã suy sụp nếu thua trận đó." Hai câu không loại trừ nhau: câu thứ nhất là thứ nói với mình lúc còn phải cầm cơ, câu thứ hai mới là giá trị thật của trận đấu.'},
      {h:'Đợi bằng chứng đủ nhiều rồi mới cho phép mình nghĩ tới chuyện thắng', p:'Suốt ba năm anh dùng đúng một hình ảnh để tả sự nghiệp mình: gõ cửa mà chưa vào được. Giữa giải Maldives 2024 là lần đầu anh đổi giọng: "Mình lúc nào cũng hạng ba, hạng năm, hạng bảy... Tôi muốn thắng giải này, đã đến lượt tôi." Chuỗi suy nghĩ ấy bắt đầu bằng dữ kiện, không bằng ý chí: thắng ngược một trận sau khi bị dẫn, rồi nhìn nhánh đấu, cộng thêm thành tích cũ: "Tôi từng đứng thứ ba giải vô địch thế giới 10 bi, nên điều đó cho tôi sự tự tin." Cách này chắc hơn nhưng chậm: anh đợi tới 34 tuổi mới dám nghĩ tới chuyện vô địch.'},
      {h:'Nơi người ngoài thấy áp lực thì anh thấy một con số', p:'Cú đánh phân định trận chung kết Las Vegas 2025 được giới bình luận gọi là “không có thứ áp lực nào lớn hơn”. Grabe kể lại nó bằng thống kê: "Tính tổng cộng, tôi đã đánh ba trận phải phân định bằng loạt luân lưu, và tôi vào cả 12 cú. Nó cho thấy tôi khá giỏi thể thức luân lưu." 12 trên 12 là dữ kiện, và anh dùng dữ kiện đó làm kết luận về bản thân. Anh vẫn kèm câu tự hạ: "Loạt luân lưu có vẻ cũng hợp với tôi, dù nó có phần may rủi hơn một chút."'},
      {h:'Đọc thể thức giải như một cách khoá khuyết điểm của mình', p:'Sau khi lội ngược dòng thắng Filler từ chỗ bị dẫn hai set, anh giải thích: "Riêng tôi thì tôi thích thể thức chia set. Có nhiều thời gian chơi hơn và nhiều cơ hội hơn, kể cả khi anh trượt vài bi. Với thể thức đua tới 9, có khi anh chỉ trượt một bi là bị dẫn 8-2 và chẳng làm được gì nhiều." Sở thích ấy thật ra là phép quản trị rủi ro: thể thức chia set giới hạn thiệt hại của một sai lầm trong phạm vi một set, tức khoá đúng cái tật buông sớm mà anh đã tự khai.'},
      {h:'Quy trình có điều kiện, và điều kiện là kết quả', p:'Hỏi về bùa may và mê tín, anh đáp: "Không hẳn, nhưng tôi có mấy thứ của riêng mình. Tôi có quy trình riêng: hễ còn thắng thì tôi cứ lặp lại đúng quy trình đó mãi." Thứ anh tả là một nguyên tắc, không phải nghi thức bất biến: đang thắng thì đừng đổi bất cứ thứ gì. Đi kèm là một chi tiết rất đúng người: bạn thân Alex Kazakis tặng anh con Angry Bird và anh mang theo trong hành lý, "vì đôi khi tôi cũng nổi cáu".'},
      {h:'Quản lý năng lượng, không quản lý thứ hạng', p:'Điểm số không phải mục tiêu: "Điểm Fargo không phải thứ tôi cần đạt được. Tôi muốn có một danh hiệu thế giới lớn." Cách chọn lịch cũng vậy: "Giờ tôi chọn lọc giải để đi. Trước kia có lẽ tôi đánh gần như mọi giải, nhưng như thế quá căng thẳng, quá mệt." Anh bỏ hẳn lối cày 12 tiếng của thời trẻ và thừa nhận không hợp với kiểu tập bài bản: "Tôi nghĩ mình không bao giờ làm nổi chuyện đó, ngồi lì sáu tiếng liền chạy mấy bài tập nọ kia." Lựa chọn ấy là của người đã có gần 30 năm nền tảng, không phải công thức cho người mới.'},
    ]},
  {key:'psy_pro_marcoteutscher', tag:'Cơ thủ', title:'Marco Teutscher: gỡ áp lực ra khỏi bàn đấu, và giấu nghi ngờ khỏi mắt đối thủ, hồ sơ từ 05 video/bài phỏng vấn', who:'Marco Teutscher',
    intro:'Rút từ 01 phỏng vấn video 11 phút và 04 bài phỏng vấn viết (Hà Lan, New Zealand), trải từ 05/2019 tới 06/2024. Cơ thủ Hà Lan sinh 1992, biệt danh “Shark”, 07 lần vô địch quốc gia, vô địch US Open 10 bi 2019, sống ở New Zealand từ 2015. Anh gọi tâm lý là 80% của môn này, và xây phần 80% đó bằng cách chủ động gỡ bỏ nguồn áp lực nặng nhất là tiền, không bằng cách chịu áp lực nhiều hơn.',
    body:[
      {h:'Con số anh tự đưa ra: 80% là tâm lý', p:'Được hỏi thứ gì phân biệt người chơi được với người chơi giỏi, anh đáp: "Ai cũng chơi bi-a được, nhưng để chơi giỏi thì 80% nằm ở bản lĩnh tâm lý và sự tự tin: tự xoay xở được dưới áp lực, giữ được cái đầu lạnh, và biến kinh nghiệm của mình thành lợi thế." Thành phần thứ ba anh xếp ngang hàng với hai thành phần kia là kinh nghiệm, và anh dùng kinh nghiệm làm căn cứ cho niềm tin, không tự tuyên bố suông: "Tôi đã chơi nhiều năm và tôi có rất nhiều kinh nghiệm; tôi biết trong mình có đủ thứ để đánh bại các đối thủ."'},
      {h:'Nghi ngờ không cần xoá, chỉ cần giấu', p:'Câu nói thẳng nhất của anh về đối kháng tâm lý: "Ngoài kia anh chỉ có một mình, và ở trong đầu mình rất nhiều, và anh không được phép để đối thủ nhìn thấy có bất kỳ nghi ngờ nào đang chạy qua đầu anh. Một khi họ thấy, thế là xong." Phần đầu câu thừa nhận nghi ngờ vẫn có mặt trong đầu. Cách của anh là cách ly nghi ngờ khỏi phần cơ thể đối thủ nhìn thấy được (dáng đi, nhịp thở, tốc độ vào cơ), không cố loại bỏ nó.'},
      {h:'Bảy tám năm túng tiền là nơi bản lĩnh được rèn', p:'Anh đánh Euro Tour liền sáu bảy năm với giải nhất chỉ tầm 8.000 đô New Zealand: "Có vài lần tôi thực sự chật vật về tiền bạc, chỉ để tiếp tục chơi và tiếp tục chơi." Anh coi đó là chỗ mình thay đổi: "Nó khiến tôi hiểu ra mình phải đào sâu tới mức nào. Cảm giác phải trông cậy vào tiền là một cảm giác hoàn toàn khác, và nó thực sự căng thẳng, nhưng nó chắc chắn đã giúp tôi trong sự nghiệp bây giờ." Tính theo lời anh, khoảng 40% quãng đường nghề là giai đoạn túng thiếu: "Tôi chơi bi-a 19 năm rồi, và tôi nói ít nhất bảy tám năm trong đó thực sự khó khăn."'},
      {h:'Nước đi trái chiều: hạ mức cược xuống để chơi hay hơn', p:'Khi chuyển sang New Zealand, anh tính rất tỉnh: "Một trong những mục tiêu chính của tôi là có ít nhất một công việc bán thời gian, hay một nguồn thu ổn định, bởi tôi không muốn phụ thuộc vào tiền thưởng bi-a nữa. Và họ cho tôi sự tự do và cái đầu mà tôi cần để chơi thứ bi-a của mình." Hệ quả lên lối chơi anh tự chỉ ra: nhiều năm anh chơi thủ vì cần tiền, không vì chiến thuật, rồi "tôi đã thay đổi trong vài năm gần đây, bởi tôi không còn trông cậy vào tiền từ bi-a nữa", dám mạo hiểm trở lại, "và nó làm cho việc chơi bi-a trở nên tốt hơn với tôi".'},
      {h:'Vùng nhập tâm đã hết ý nghĩa, và cái giá đi kèm', p:'Hỏi anh có cảm nhận sớm được hôm nay là ngày của mình không, anh trả lời chệch hẳn câu hỏi: "Vì tôi đã chơi lâu như vậy rồi, tôi thấy chuyện đó không còn nằm ở cái cảm giác ấy nữa. Hồi trẻ, có những lúc, à, tôi cảm nhận được, tôi đang trong vùng nhập tâm. Còn bây giờ, vì tôi đã chơi quá nhiều trận gần như hoàn hảo, tôi cũng đòi hỏi ở bản thân rất nhiều. Nên nếu tôi trượt kiểu một bi trong cả trận, thì nó không khiến tôi thấy mình đã chơi thật sự hay." Phần đầu là sự trưởng thành: đánh theo quy trình, không đợi cảm hứng. Phần sau là cái giá anh không tự gọi tên: một tiêu chuẩn khắt khe tới mức cắt sạch phần thưởng tinh thần.'},
      {h:'Mốc đẳng cấp thế giới đo bằng trạng thái, không đo bằng cúp', p:'Hỏi khi nào anh tin mình thuộc đẳng cấp thế giới: "Tôi có nhiều kết quả tốt, chỗ này chỗ kia vài giải hay. Nhưng để có thể không bận tâm chuyện mình đang gặp cơ thủ giỏi, để thấy thoải mái khi đánh với nhóm hàng đầu, đó lại là chuyện khác." Kết quả thì anh đã có từ lâu; thứ anh đợi là ngày đối diện nhóm đầu không còn làm anh bận tâm. Cùng lẽ đó, chức vô địch US Open 10 bi 2019 với anh có giá trị ở danh sách người bị hạ, không ở tấm cúp: "Đó là một trong những giải mà tôi thắng liền năm sáu trận trước những cơ thủ đỉnh của đỉnh."'},
      {h:'Định mức 40 giờ do mẹ đặt ra, và triết lý dồn hết vào một thứ', p:'Điều kiện để anh được bỏ đường học hành theo bi-a không do huấn luyện viên nào đặt: "Điều hay mà mẹ tôi nêu ra là, khi tôi quyết định đi chơi bi-a toàn thời gian, thì tôi phải tập kiểu 40 tiếng một tuần, như một người đi làm bình thường. Và đúng vậy, đó gần như chính xác là những gì tôi đã làm." Bi-a được đóng khung là nghề ngay từ đầu, không phải đam mê được nuông chiều. Động cơ giữ anh qua những năm đói thì anh nói ở dạng ngắn nhất năm 2024: "Tôi tin chắc rằng nếu anh dồn hết tập trung vào một thứ, về sau nó sẽ trả công cho anh."'},
    ]},
  {key:'psy_pro_aleksapecelj', tag:'Cơ thủ', title:'Aleksa Pecelj: ở yên trong hiện tại, gặm từng ván để lật ngược thế trận, hồ sơ từ 05 bài phỏng vấn', who:'Aleksa Pecelj',
    intro:'Rút từ 05 bài báo có trích dẫn trực tiếp của World Nineball Tour, đăng từ 08/2026 tới 11/2026, cộng dữ kiện trận đấu từ Absolute Pool và báo Serbia. Cơ thủ Serbia sinh 1999, á quân Arizona Open, vô địch Phoenix Open, tân binh đánh cú bi quyết định trao cúp Mosconi 2026 cho châu Âu. Tư liệu chỉ gồm câu nói ngắn sau trận, nên hồ sơ mỏng hơn các bài khác; nét cốt lõi: khi bị dẫn xa, anh thu trận đấu lại thành từng ván và giữ đầu ở hiện tại.',
    body:[
      {h:'Bị dẫn 1-9 thì gặm từng ván', p:'Tứ kết Arizona Open 08/2026, Albert Januarta dẫn 9-1 trong trận chạm 10, Pecelj thắng 10-9. Sau trận anh nói: "Tôi giữ tập trung vì tôi không muốn để mình run, và tôi thật sự tự hào về cách mình đánh để gỡ từ 1-9." Hai tháng sau anh kể lại trận ấy: "Tôi chỉ cố ở yên trong hiện tại, cố gặm dần từng ván một." Tuần kế tiếp, bị Oliver Szolnoki dẫn 4-8 ở chung kết Phoenix Open, anh ăn 09 trong 10 ván cuối để vô địch 13-9.'},
      {h:'Khen đối thủ, nhận phần may, rồi sang ngày mới', p:'Câu đầu tiên sau trận gỡ 1-9 là lời khen người thua: "Albert đánh hay không tưởng, nhưng tôi thấy cuối trận vận may đã ngả về phía mình." Thứ anh tự hào là cách mình đánh để gỡ, phần việc nằm trong tay mình. Rồi anh khép trận lại ngay: "Mai là một ngày mới. Tôi sẽ giữ tập trung, đánh đúng lối của mình." Hôm sau anh thắng Shane Van Boening 11-10. Suy luận của người lập hồ sơ: cách ghi công này giữ cho cái tôi khỏi phình ra sau một trận gỡ thần kỳ.'},
      {h:'Thừa nhận chưa biết gì, rồi gọi áp lực tới', p:'Trận đơn đầu tay ở Mosconi Cup 2026, anh thắng Skyler Woodward, hai lần MVP, 5-2 trước khán giả Mỹ. Lời anh sau trận có hai vế: "Tôi không biết trước sẽ gặp gì. Ai cũng bảo đám đông điên lắm, áp lực lớn lắm, nhưng cứ dồn thêm áp lực cho tôi đi." Rồi: "Tôi không nao núng. Cứ đưa tất cả bọn họ ra, từng người một." Câu thách thức đứng sau câu thừa nhận, nên nó nghe như một lựa chọn thái độ có chủ ý.'},
      {h:'Chấp nhận đường cong khởi động ở sân khấu mới', p:'Ngay hôm sau trận thắng Woodward, anh có một ngày tồi: để bi 2 treo miệng lỗ cho Mỹ lên dọn bàn, hai lần lọt bi cái, đánh hỏng cú cắt bi 2 ở ván cuối trận đôi. Hai ngày sau chính anh đánh cú kết hợp 4 sang 9 trao cúp cho châu Âu. Ở Reyes Cup một tháng trước, anh nói: "Lối đánh của tôi khá lên từng ngày ở giải này." Suy luận của người lập hồ sơ: anh cần một hai ngày để quen giải mới, và không để một ngày hỏng kéo theo cả giải.'},
      {h:'Gạt kỳ vọng của người khác, nuôi giấc mơ của mình', p:'Trước Reyes Cup anh nói: "Tôi không cố sống cho vừa kỳ vọng của người khác." Mục tiêu tự đặt thì anh để nó chiếm trọn đầu. Khi chắc suất Mosconi Cup ở Philippines Open: "Chuyện đó nằm trong đầu tôi suốt cả tuần. Giấc mơ thành sự thật." Sau cú đánh quyết định ở Orlando: "Cả tuần tôi mơ được đánh vào quả bi 9 quyết định, và tôi đã làm được ngay lần đầu dự giải." Hai câu cách nhau năm tuần cùng một cấu trúc: hình ảnh đích đến nằm trong đầu cả tuần, rồi thành thật.'},
      {h:'Sức lấy từ đồng đội, người thầy và quê nhà', p:'Lời anh sau cú quyết định dành cho người khác: "Tôi muốn cảm ơn các anh em trong đội đã chống lưng cho tôi và cho tôi sức để đánh được cú lớn ấy, và tất nhiên cả đội trưởng nữa." Về đội trưởng Ralf Souquet ở Reyes Cup: "Tôi sẽ cố học được càng nhiều càng tốt từ anh ấy." Anh tập từ năm 10 tuổi với cha, một cựu cơ thủ chuyên nghiệp. Về cơ thủ trẻ vùng Balkan, anh nói: "Các em ấy thấy được rằng mình có thể bước lên sân khấu lớn", và "Tôi mong mình sẽ là một người đại diện tốt."'},
    ]},
  {key:'psy_pro_rolandgarcia', tag:'Cơ thủ', title:'Roland Garcia: khép trận thua bằng một câu rồi hướng về giải sau, hồ sơ từ 5 bài phỏng vấn', who:'Roland Garcia',
    intro:'Rút từ 07 cụm lời thật của Roland Garcia (Philippines, hạng 55 Fargo Rate, rating 808) trong 05 bài báo, trải từ 12/2017 tới 03/2026. Cả bảy cụm đều nói ngay sau một trận chung kết thua: anh nêu nguyên nhân bằng một câu ngắn, đặt trận thua vào niềm vui chung của bạn bè và đất nước, rồi quay ngay về giải sau. Garcia không có buổi phỏng vấn dài nào trên mạng công khai, nên tư liệu mỏng và mọi nhận định ngoài lời anh đều ghi rõ là suy luận.',
    body:[
      {h:'Trận chung kết nhẹ tênh lại là trận vấp ngay từ đầu', p:'Chung kết vô địch thế giới 9 bi ở Doha ngày 14/12/2017, Garcia gặp đồng hương Carlo Biado. Cả tuần anh hạ Feijen, Ko Pin Yi và Kaçi, rồi vào chung kết thì mắc ba lỗi liền, bị dẫn 0-7 và thua 5-13. Sau trận anh nói với AZBilliards: “Tôi vào chung kết với cảm xúc lẫn lộn, vì phải đánh với một người Philippines khác. Không dễ đâu. Và áp lực dường như không có mặt như ở những trận khác.” Cùng buổi, Biado nói trận ấy ít áp lực nên anh “rất thoải mái, vì thế đánh tốt”. Hai người cùng một điều kiện, kết quả ngược nhau. Cách đọc là suy luận: Garcia đánh hay nhất khi trận còn căng, và lúc áp lực tụt xuống thì độ tập trung tụt theo.'},
      {h:'Nêu lỗi bằng một mệnh đề, rồi chuyển sang chữ “dù sao”', p:'Cũng sau trận ấy anh nói: “Tôi mở đầu bằng vài lỗi, anh ấy tận dụng, và thế là hết. Dù sao thì tôi thật sự vui. Lần đầu dự giải này mà tôi đã đi được tới đây. Hy vọng năm sau tôi dùng được kinh nghiệm này.” Chín năm sau, thua Biado 1-5 ở chung kết US Open One Pocket (03/2026), anh viết trên Facebook đúng khuôn ấy: “Rất vui với màn thể hiện trong chuyến này, tôi chỉ cần luyện thêm vài thứ nữa.” Khuôn này giữ cho đầu óc không lún sau thua. Phần còn để trống là “vài lỗi”, “vài thứ”: anh không gọi tên lỗi nào, trong khi chính tên lỗi mới biến trận thua thành bài tập.'},
      {h:'Đặt trận thua vào niềm vui của bạn bè và đất nước', p:'Với Gulf Times ngày 15/12/2017 anh nói: “Tôi nghĩ Carlo xứng đáng với nó hơn tôi. Tôi rất vui và tự hào cho anh ấy, tôi vui vì danh hiệu đã về với Philippines.” Với AZBilliards cùng ngày anh đi xa hơn: “Việc bạn tôi, đồng hương tôi là Carlo thắng, nghĩa là tôi cũng là người thắng.” Câu “Carlo xứng đáng hơn tôi” xuất hiện ở cả hai tờ báo, tức anh nói ra ít nhất hai lần. Năm 2026 lời chúc mừng vẫn giữ hướng ấy và kèm một lời khen cụ thể: Biado “đánh rất chắc ở chung kết”. Lời khen dành cho đối thủ, còn phần tự nhận xét chỉ có chữ “vui”.'},
      {h:'Công dành cho người khác, chữ “may” dành cho mình', p:'Điều làm anh vui nhất ở giải 2017, theo lời anh với Gulf Times: “Tôi đã đánh tốt trước những cựu vô địch thế giới như Ko Pin Yi và Niels Feijen, rồi Kaçi. Tôi rất nể họ. Tôi nghĩ tôi chỉ may mắn mới đi được tới đây.” Thước đo của anh là chất lượng đối thủ. Ba người vừa thua anh được gọi là đáng nể, còn đường vào chung kết của anh thì là may, dù AZBilliards tả trận bán kết của anh là một màn trình diễn ngoạn mục. Suy luận: tư thế khiêm nhường giữ cho không ai kỳ vọng quá vào mình, nhưng cũng khiến khó bước vào chung kết với niềm tin rằng chỗ đứng ấy là của mình.'},
      {h:'Thua vì cơ thể cạn sức: sức bền cũng là tâm lý chung kết', p:'Tháng 01/2022 ở Tucson (Arizona), anh toàn thắng cho tới chung kết 10 bi, trong đó có Biado, Naoyuki Oi và Sánchez Ruiz, rồi thua Fedor Gorst. Trả lời Radyo Pilipinas qua tin nhắn, anh viết bằng tiếng Tagalog: “Cũng hơi hụt hơi rồi ạ, với lại cơ thể cũng chật vật vì cái rét khắc nghiệt ở đây, nên thật sự là bị hụt ạ” (PhilBoxing, 17/01/2022). Lần này anh không nhắc tới lỗi nào, cũng không nhắc tới đối thủ; nguyên nhân anh nêu là cơ thể của một người ngoài 40 tuổi đã đánh liền nhiều trận. Bài học cho người tập: người cạn sức ở trận cuối thì mọi thói quen giữ bình tĩnh đều yếu đi, nên sức bền phải được tập cùng với tâm lý.'},
      {h:'Đùa ngay tại bàn khi đang thua chung kết', p:'Hai cảnh do phóng viên thuật lại, cách nhau chín năm. Chung kết thế giới 2017, Biado dẫn 9-3, Garcia khai cuộc ăn bi nhưng bi cái rơi lỗ; theo Gulf Times anh chộp quả bi cái lên và làm bộ cắn một miếng, rồi vài ván sau còn gỡ được hai ván liền. Chung kết One Pocket 2026, lúc Biado nhấp cơ cho quả bi vô địch, AZBilliards kể Garcia mỉm cười bước tới huých nhẹ tay anh, và hai người cùng cười nhìn quả bi vẫn lăn vào lỗ. Với người chơi phong trào, cảnh đầu có giá trị nhất: một cú xui lẽ ra làm người ta cáu được biến thành trò đùa ngay tại chỗ, và anh vẫn đánh tiếp được.'},
      {h:'“Thêm một lần á quân nữa”: tự đếm, không bình luận', p:'Câu Facebook tháng 03/2026 kết bằng: “thêm một lần á quân nữa cho tôi.” Báo chí ghi được bốn trận chung kết lớn anh thua sau tuổi 36: thế giới 9 bi 2017, Arizona 10 bi 2022, Puerto Rico Open 2023 (sau khi hạ Joshua Filler ở bán kết) và US Open One Pocket 2026. Cùng giai đoạn anh vô địch Music City Open và Texas Open 9 bi năm 2026, Texas Open toàn thắng cả tuần. Anh gọi tên mẫu hình rồi dừng, câu kế tiếp là “rất vui với màn thể hiện”. Tư liệu chưa có lời nào của anh về quy trình trước cú đánh hay về khán giả, nên hai mảng ấy để trống.'},
    ]},
  {key:'psy_pro_stefankasper', tag:'Cơ thủ', title:'Stefan Kasper: muốn thắng nhưng buông trước kết quả, và thắng ở chính môn mình ghét, hồ sơ từ 8 bản tin phỏng vấn', who:'Stefan Kasper',
    intro:'Rút từ 08 bản tin có trích dẫn trực tiếp của liên đoàn EPBF (02/2025 tới 03/2026) về Stefan Kasper (Đức, hạng 56 Fargo Rate, rating 806, vàng 8 bi châu Âu 2025, vàng 14.1 châu Âu 2026, từng số 01 Euro Tour). Không tìm được phỏng vấn video hay podcast nào, nên mọi câu đều là lời báo chép lại tại giải. Nét cốt lõi: anh muốn thắng thật nhưng gắn ngay một vế tháo ngòi kiểu “tới thì tới”, và sự tự tin của anh dựa vào kỹ thuật hơn là lời tự nhủ.',
    body:[
      {h:'Đứng số 01 mà không thấy áp lực', p:'Tháng 07/2025, đang dẫn đầu bảng xếp hạng Euro Tour mà chưa thắng giải nào, anh nói: “Dù giải nào cũng vào sâu và đã lên tới vị trí số một, tôi không cảm thấy bất kỳ áp lực nào. Chắc chắn tôi muốn thắng một giải Euro Tour, nhưng tới thì tới.” (EPBF, 07/2025). Tám tháng sau, vừa giành vàng 14.1 châu Âu, anh tả đúng tư thế ấy: “Tôi cố giữ bình tĩnh và cố hết sức, nếu như thế là đủ thì tốt, còn nếu không thì cũng chẳng phải tận thế.” (EPBF, 03/2026). Hai vế luôn đi cùng nhau: muốn thắng thật, và cắt trước cái giá cảm xúc của việc thua.'},
      {h:'Ghét môn nào, thắng môn đó', p:'Hai tấm vàng cá nhân của anh tới ở hai nội dung anh công khai nói ghét. Sau chung kết 8 bi châu Âu 2025: “Tôi chưa từng nghĩ tới chuyện vô địch châu Âu ở môn 8 bi, vì tôi ghét 8 bi, giờ vẫn ghét!” (EPBF, 04/2025). Sau 14.1 năm 2026: “Tôi chưa bao giờ thích straight pool, giống 8 bi năm ngoái, và giờ tôi là nhà vô địch châu Âu, nên chẳng có gì để than!” Còn 10 bi, môn anh gọi là sở trường, cho ra hai lần thua chung kết 4-8. Suy luận: ở môn đã tuyên bố không trông đợi gì nhiều, anh vào chung kết với ít thứ để mất hơn; mẫu chỉ bốn trận nên đây mới là giả thuyết.'},
      {h:'Kỹ thuật vững thì tâm lý mới vững', p:'Anh đặt quan hệ nhân quả theo chiều ngược với lối nghĩ quen: “Phần lớn là chuyện tinh thần, nhưng kỹ thuật cho tôi sự tự tin, nên ở những cú đánh chịu áp lực tôi vững hơn.” (EPBF, 03/2025). Cả hai lần nói về thành công năm 2025, anh đều quy về cùng một nguyên nhân là đợt sửa kỹ thuật mùa đông: “Cả mùa đông tôi đã tập rất chăm và công sức ấy đã được đền đáp.” Sự tự tin ở đây là sản phẩm phụ của cú đánh lặp lại được, còn trạng thái tự gọi ra bằng ý chí thì anh không nhắc tới.'},
      {h:'Thua thì gọi tên điểm gãy, rồi đi tiếp', p:'Sau chung kết Italian Open 02/2025 thua Filler 2-10, anh nói đúng ba ý: “Josh quá giỏi, vậy thôi. Lẽ ra tôi đã gỡ được thành 3-3, nhưng sau đó thì tôi không còn cơ hội nào. Nhưng không sao; đây là giải quốc tế hay nhất tôi từng đánh.” (EPBF, 02/2025). Chính Filler nói Kasper vật lộn với độ trơn mặt bàn, nhưng Kasper không nhắc tới lý do đó. Kể về trận thua Grabe ở Las Vegas, anh cũng nhận thẳng “tôi đánh rất tệ” rồi đặt trận ấy vào cả chuỗi giải đang đi lên.'},
      {h:'Đánh đồng đội nặng hơn đánh đơn', p:'Anh là người hiếm hoi nói thẳng: “Đồng đội khác hẳn thi đấu đơn, tôi nghĩ áp lực nhiều hơn.” (EPBF, 04/2025). Ở chung kết đồng đội châu Âu 2025, Đức thắng Áo nhưng chính trận của Kasper là trận thua. Lời anh sau đó: “Hôm nay không phải ngày của tôi. Có lẽ tôi chỉ đứng đó cho đẹp đội hình thôi! Hai cậu này hôm nay làm quá tuyệt.” Đùa tự hạ mình trước, rồi đẩy công trạng sang hai đồng đội trẻ, là cách anh tháo trận thua của mình ra khỏi cái tôi.'},
      {h:'Mệt thì nói là mệt, rồi gạt sang bên', p:'Một tuần sau khi giành vàng 8 bi châu Âu, đang đánh tiếp Euro Tour: “Ở 8 bi giải vô địch châu Âu đã thành công rồi, sao lại không phải ở Euro Tour? Mọi thứ đều có thể. Tôi kiệt sức hoàn toàn rồi, nhưng giờ là ngày cuối nên tôi sẽ cố dồn hết.” (EPBF, 04/2025). Sau chung kết 14.1 năm 2026, anh kể lệch múi giờ đã ảnh hưởng, hôm đó rất mệt, “nhưng đêm qua là đêm đầu tiên tôi ngủ được tử tế, nên không thành vấn đề.” Chiến thắng vừa có được anh dùng làm bằng chứng cho trận tới, và để nó khỏi thành gánh nặng phải giữ.'},
      {h:'Vào nghề muộn, không đặt đích cố định', p:'Anh bỏ thi đấu gần 10 năm sau khi thôi chơi snooker, đánh giải pool nghiêm túc từ khoảng năm 2022, tức lúc đã ngoài 33 tuổi. Về mục tiêu: “Tôi chỉ muốn giỏi hết mức tôi có thể, không đặt một mục tiêu cố định nào. Có điều từng có một mục tiêu là giành một danh hiệu châu Âu, và tôi đã làm được.” (EPBF, 07/2025). Suy luận: việc không có kỳ vọng nghề nghiệp đè nặng từ tuổi trẻ là một phần gốc rễ của sự thả lỏng ấy; đây là suy luận, lời Kasper không nói tới điều đó.'},
    ]},
  {key:'psy_pro_chrismelling', tag:'Cơ thủ', title:'Chris Melling: lấy áp lực làm nhiên liệu, nhưng mang vết sẹo của những ván thua sát nút, hồ sơ từ 05 bài phỏng vấn', who:'Chris Melling',
    intro:'Rút từ 05 bài phỏng vấn và bản tin có trích dẫn trực tiếp (06/2011 tới 11/2026: WPA, Yorkshire Post, hãng cơ Kamui, Matchroom, bet365) về Chris Melling (Anh, hạng 57 Fargo Rate, rating 806, hai lần vô địch thế giới 8 bi kiểu Anh, vô địch China Open 2011, MVP Mosconi Cup 2012). Toàn bộ là lời chép trên báo, không có video. Nét cốt lõi: anh coi áp lực và đám đông là chỗ mình mạnh lên, nhưng thừa nhận tuổi nghề để lại những vết sẹo khiến anh dè dặt hơn, và điểm gãy lớn nhất của anh là một lần không chịu đứng dậy làm lại quy trình.',
    body:[
      {h:'Áp lực là chỗ mạnh lên', p:'Năm 2019 anh nói: “Tôi thích đánh dưới áp lực. Đã đá Mosconi Cup rồi thì tôi nghĩ chẳng còn mấy áp lực nào đè lên mình được nữa.” (Yorkshire Post, 02/2019). Bảy năm sau, nhắc lại lúc khán giả Mỹ la ó anh ở Las Vegas năm 2011: “Tôi tận hưởng áp lực, nó kéo ra thêm một thứ gì đó trong tôi. Khi họ la ó, gào thét, tìm cách làm tôi rối, thật ra việc đó còn thúc tôi lên.” (bet365, 11/2026). Anh cũng nói áp lực “nặng gấp mười” khi đánh đại diện cho đội. Cả hai câu mạnh nhất đều gắn với Mosconi Cup, giải đánh theo đội.'},
      {h:'Giỏi và vĩ đại cách nhau ở áp lực', p:'Ngay sau khi thắng chung kết China Open 06/2011, danh hiệu 9 bi lớn đầu tiên: “Người giỏi đánh hay được ở quán bi-a và ở giải nhỏ. Người vĩ đại thắng được dưới áp lực, trong bầu không khí như thế này.” (WPA, dẫn lại 09/2012). Mười lăm năm sau anh giải thích vì sao châu Âu thắng Mỹ liên tục: “Kỹ thuật của anh lộ ra khi anh bị áp lực.” (bet365, 11/2026). Anh lớn lên từ snooker, đạt break 147 năm 14 tuổi. Nhiều khả năng nền đưa bi rèn từ nhỏ là thứ anh bám vào lúc tay run, dù anh chưa nói thẳng ý này về bản thân.'},
      {h:'Vết sẹo trận mạc', p:'Ở buổi phỏng vấn dài nhất, anh nói khác hẳn giọng tự tin: “Mình bắt đầu có những vết sẹo trận mạc, khi thua rất nhiều ván sát nút. Hồi trẻ thì chẳng sợ gì.” Anh so với việc hồi nhỏ trèo cây không biết sợ độ cao, tới khi ngã gãy cổ tay: “Giờ đứng trên cái thang là chút nỗi sợ ấy lại len vào.” (Kamui, 07/2020). Năm 19 tuổi anh thua bán kết thế giới 8 bi vì nghĩ chẳng ai thắng nổi mình: “Nếu anh tìm cách áp đảo đối thủ mà họ không bị áp đảo, thì anh nên có sẵn phương án. Tôi không có, và điều đó làm tôi mất trận.”'},
      {h:'Bị cắt ngang thì đứng dậy', p:'Trận anh gọi là đáng quên nhất: chung kết thế giới bi-a kiểu Trung Quốc, chạm 21, giải nhất 100.000 đô la Mỹ. Dẫn 19-15, có cú bi 8 dễ, anh đã vào tư thế thì người quay phim bật đèn máy ảnh ngay trước mắt. “Với kinh nghiệm của mình, lẽ ra tôi phải biết đứng dậy, nhưng tôi không làm. Tôi trượt cú ấy, nó ám vào đầu tôi, và cuối cùng tôi thua 19-21.” (Kamui, 07/2020). Một cú trượt kéo theo 06 ván thua liền. Lỗi anh nhận về mình nằm ở việc không làm lại quy trình, dù người gây rối là người khác.'},
      {h:'Thắng giữa năm mất mẹ', p:'Anh kể khoảnh khắc tự hào nhất là China Open năm mẹ được chẩn đoán ung thư: “Tôi không tập trung được, không nghĩ được gì, vậy mà cuối cùng tôi vô địch.” Mẹ mất vài tuần sau. Trong vài tháng anh còn mất bạn thân và một nhà tài trợ. Tới Mosconi Cup tháng 12, đội trưởng gom cả đội nói chuyện, cả phòng khóc: “Tối nay mấy người này đang khóc vì mình… Trước đó tôi chưa từng cảm nhận tình đồng đội kiểu ấy.” (Kamui, 07/2020). Anh kể là năm 2010; hồ sơ thành tích ghi China Open anh thắng và lần đầu anh dự Mosconi Cup đều vào năm 2011.'},
      {h:'Tập phần yếu, đùa ngoài bàn', p:'Trước giải lớn anh tập a băng và cú phá, gần như không tập đưa bi vào lỗ “vì đó là phần mạnh nhất của tôi”. Cú phá là đúng chỗ từng làm anh mất một danh hiệu 8 bi thế giới. Ngoài bàn, anh đi giải cùng Jayson Shaw và Darren Appleton: “Chúng tôi không coi đời quá nghiêm túc và không coi trận đấu quá nghiêm túc. Cứ thế mà làm, cười với nó và tận hưởng nó, mà tôi nghĩ đó là phần chính.” (Kamui, 07/2020). Ngay sau câu đùa, anh vẫn nói hai người bạn thắng nhiều vì “họ làm việc rất cật lực”.'},
      {h:'Việc còn dang dở', p:'Là MVP Mosconi Cup 2012 nhưng không được gọi năm 2013: “Tôi nghĩ hồi ấy tôi là MVP đương nhiệm duy nhất không được mời, và việc đó làm tôi chùn xuống một chút.” Hỏi việc ấy có tiếp lửa không, anh đáp: “Tất nhiên là có.” Anh vẫn muốn quay lại vì “tôi thấy mình còn việc dang dở” (bet365, 11/2026). Năm 2020 anh nói dù nhiều người không xếp anh vào top 20, “tôi đã tới rất gần chiến thắng và tôi nghĩ mình làm được.” (Kamui). Nhiều khả năng cảm giác bị đánh giá thấp là một nguồn động cơ bền của anh, dù anh chưa gọi tên điều đó.'},
    ]},
  {key:'fitness', tag:'Thể lực', title:'Bài tập thể lực cho cơ thủ',
    intro:'Bi-a không cần cơ bắp lớn, nên phần thể lực hay bị bỏ hẳn. Nhưng bi-a cần bốn thứ rất cụ thể: thân người giữ yên được trong lúc tay chuyển động, lưng chịu được vài trăm lần cúi xuống đứng lên, cổ tay không rung ở cú cuối, và đủ sức bền để trận thứ năm không tệ hơn trận đầu.',
    body:[
      {h:'Mục tiêu là giữ yên, chưa cần mạnh', p:'Cả chương trình dưới đây nhắm tới một việc: mọi phần cơ thể trừ cánh tay sau đều đứng yên trong lúc ra cơ. Mạnh thêm mà không giữ yên được thì chẳng giúp gì cho bi-a, và nhiều người tập sai hướng ngay từ chỗ này. (Xem "Tư thế và đường thẳng cơ thể: nền móng không ai nhìn thấy".)'},
      {h:'Cơ lõi và lưng dưới đứng đầu danh sách', p:'Nhóm cơ này quyết định thân người có yên hay không, và cũng chống lại cơn đau lưng của người chơi lâu năm. Ba bài là đủ: plank (chống khuỷu giữ thân thẳng), bird-dog (quỳ bốn điểm, duỗi chéo tay chân) và dead bug (nằm ngửa, duỗi chéo tay chân), mỗi bài hai tới ba lượt, hai tới ba buổi mỗi tuần. Giữ đúng tư thế quan trọng hơn giữ lâu. (Xem "Đau lưng, cổ và vai gáy".)'},
      {h:'Vai và lưng trên cho tư thế cúi bàn', p:'Giữ tư thế cúi hàng giờ đòi cơ lưng trên và cơ xoay vai đủ bền; thiếu bền thì vai sụp dần và đường cơ lệch theo mà bạn không thấy. Chèo bằng dây thun, superman (nằm sấp nâng tay chân) và các bài kéo nhẹ là đủ, hai tới ba buổi mỗi tuần.'},
      {h:'Cổ tay và cẳng tay cho cú cuối không rung', p:'Cuộn cổ tay với tạ nhẹ, gập duỗi cổ tay và bóp bóng đều nhắm vào độ bền của nhóm cơ giữ cây cơ ổn định cuối buổi dài. Tập nhẹ mà nhiều lần, đừng tập nặng, vì mục tiêu là bền, khoẻ chưa cần. (Xem "Run tay: nguyên nhân sinh lý và cách xử lý".)'},
      {h:'Chân và thăng bằng', p:'Thế đứng vững bắt đầu từ chân, nên squat (gập gối hạ hông) nhẹ và bài đứng một chân ba mươi giây mỗi bên giúp trực tiếp cho đường cơ. Thăng bằng tốt còn giúp bạn giữ tư thế ở những cú phải với xa hoặc đứng lệch.'},
      {h:'Sức bền cho ngày giải', p:'Đi bộ nhanh hoặc đạp xe hai mươi tới ba mươi phút, hai tới ba lần mỗi tuần, là đủ để trận cuối ngày không tụt hẳn so với trận đầu. Ai hay đánh giải một ngày nhiều trận thì phần này đáng công nhất. (Xem "Giữ sức khi đánh giải cả ngày".)'},
      {h:'Tập độ dẻo sau buổi chơi', p:'Giãn cổ tay, vai, ngực, hông và lưng nên làm sau khi chơi hoặc vào ngày nghỉ; đừng làm ngay trước khi vào bàn, vì giãn sâu làm giảm cảm giác kiểm soát lực. (Xem "Giãn cơ và phòng chấn thương do lặp động tác".)'},
      {h:'Đừng tập nặng sát ngày thi đấu', p:'Mỏi cơ làm lệch cảm giác lực và làm tay kém ổn định, nên buổi tập nặng phải cách ngày thi đấu ít nhất hai ngày. Trước giải chỉ giữ phần giãn và phần khởi động, bỏ hẳn phần tăng tải.'},
      {h:'Đều đặn thắng cường độ', p:'Hai buổi ngắn mỗi tuần giữ được suốt sáu tháng cho kết quả tốt hơn nhiều so với một tháng tập hăng rồi bỏ. Cần khung có sẵn để theo thì dùng bản tám tuần. (Xem "Chương trình thể lực tám tuần cho cơ thủ".)'},
    ]},
  {key:'phy_program', tag:'Thể lực', title:'Chương trình thể lực tám tuần cho cơ thủ',
    intro:'Biết cần tập gì và tập được thật là hai chuyện, và khoảng cách giữa hai chuyện thường chỉ là thiếu một khung cụ thể để theo. Bản dưới đây gọn tới mức không cần phòng tập, không cần dụng cụ gì ngoài một dây thun, mỗi buổi không quá hai mươi phút.',
    body:[
      {h:'Ba buổi mỗi tuần, mỗi buổi hai mươi phút', p:'Hai buổi tập sức và một buổi tập bền, cách nhau ít nhất một ngày. Chọn cố định ba ngày trong tuần rồi giữ nguyên suốt tám tuần, vì số buổi làm được mới quyết định kết quả, nội dung buổi tập đứng sau.'},
      {h:'Tuần một tới tuần hai: dựng nền tư thế', p:'Mỗi buổi sức gồm plank (chống khuỷu giữ thân thẳng) hai mươi giây ba lượt, bird-dog (quỳ bốn điểm, duỗi chéo tay chân) tám lần mỗi bên hai lượt, dead bug (nằm ngửa, duỗi chéo tay chân) tám lần mỗi bên hai lượt, chèo dây thun mười hai lần hai lượt. Giai đoạn này chỉ lo làm đúng động tác, chưa tăng gì.'},
      {h:'Tuần ba tới tuần bốn: thêm cổ tay và chân', p:'Giữ nguyên phần trên, thêm cuộn cổ tay mười lăm lần hai lượt mỗi chiều, squat nhẹ mười hai lần hai lượt, đứng một chân ba mươi giây mỗi bên. Plank tăng lên ba mươi giây. Buổi bền nâng lên hai mươi lăm phút.'},
      {h:'Tuần năm tới tuần sáu: tăng tải', p:'Plank bốn mươi lăm giây, các bài còn lại tăng lên ba lượt, dây thun đổi sang loại nặng hơn nếu mười hai lần chèo đã thành dễ. Giai đoạn này tăng thật, nên buổi nào thấy tư thế xấu đi thì lùi về mức tuần trước, đừng cố cho đủ số lượng.'},
      {h:'Tuần bảy tới tuần tám: giữ và đo lại', p:'Không tăng thêm, giữ nguyên mức tuần sáu để cơ thể kịp thích nghi. Cuối tuần tám, đo lại bằng ba phép đơn giản: giữ plank được bao lâu, giữ tư thế cúi bàn bao nhiêu phút mà chưa mỏi lưng, và điểm bài tập chuẩn của bạn ở trận cuối một ngày dài. (Xem "Đo độ ổn định của chính mình".)'},
      {h:'Buổi bền là buổi rẻ nhất', p:'Đi bộ nhanh hoặc đạp xe hai mươi tới ba mươi phút, chỉ cần thở nhanh hơn bình thường mà vẫn nói được trọn câu. Không cần chạy, không cần cường độ cao, vì mục tiêu là đủ sức bền cho một ngày giải, đâu phải thành tích thể thao.'},
      {h:'Tuần có giải thì bỏ phần tăng tải', p:'Trong tuần thi đấu, chỉ giữ phần giãn và một buổi bền nhẹ, bỏ hẳn phần tăng tải. Tập nặng trong tuần giải là cách chắc chắn để vào trận với cảm giác lực lệch. (Xem "Bài tập thể lực cho cơ thủ".)'},
      {h:'Bỏ buổi thì tiếp tục, đừng bắt đầu lại', p:'Bỏ một hai buổi trong tám tuần là chuyện bình thường và không xoá đi phần đã tập được. Đúng là cứ tập tiếp ở mức tuần hiện tại; sai, mà rất hay gặp, là coi như thất bại rồi bỏ hẳn chương trình. (Xem "Động lực và kỷ luật tập luyện".)'},
      {h:'Sau tám tuần thì chuyển sang chế độ duy trì', p:'Hai buổi mỗi tuần ở mức tuần sáu là đủ giữ thành quả, và mức đó giữ được lâu dài mà không lấn nhiều vào giờ tập bi-a. Muốn tăng tiếp thì chạy lại vòng tám tuần với mức tải khởi đầu cao hơn.'},
    ]},
  {key:'phy_stretch', tag:'Thể lực', title:'Giãn cơ và phòng chấn thương do lặp động tác',
    intro:'Chấn thương của cơ thủ gần như không bao giờ đến từ một cú đánh mạnh; nó đến từ việc lặp lại cùng một động tác vài nghìn lần trong nhiều tháng ở một tư thế lệch. Loại chấn thương này báo trước rất rõ, có điều dấu hiệu của nó giống cảm giác mỏi bình thường nên gần như luôn bị bỏ qua.',
    body:[
      {h:'Giãn trước hay giãn sau, và vì sao', p:'Trước khi chơi thì chỉ làm ấm, đừng giãn sâu, vì giãn sâu tạm thời làm giảm cảm nhận lực và độ nhạy của cú vung. Giãn sâu để dành cho sau buổi chơi hoặc ngày nghỉ, khi cần chống lại tình trạng cơ co ngắn do giữ tư thế lâu. (Xem "Khởi động cơ thể trước khi vào bàn".)'},
      {h:'Sáu chỗ cần giãn, đúng những chỗ bi-a dùng', p:'Cổ và vai gáy, ngực và vai trước, cẳng tay và cổ tay, lưng dưới, cơ gập hông, và mặt sau chân. Mỗi động tác giữ hai mươi tới ba mươi giây, thở đều, không nín thở, không nhún nảy. Cả lượt mất chừng tám phút.'},
      {h:'Ngực và vai trước là chỗ bị bỏ sót nhiều nhất', p:'Tư thế cúi bàn giữ vai đưa về trước trong nhiều giờ, làm ngực co ngắn và vai càng sụp thêm. Giãn ngực bằng cách tựa cẳng tay vào khung cửa rồi bước một chân lên là bài rẻ nhất để chống lại chuyện đó. (Xem "Đau lưng, cổ và vai gáy".)'},
      {h:'Cẳng tay cần giãn cả hai chiều', p:'Nhóm cơ gập và nhóm cơ duỗi cẳng tay đều làm việc trong cú vung, nhưng người ta thường chỉ giãn một chiều. Duỗi thẳng tay rồi kéo bàn tay về hai hướng ngược nhau, mỗi hướng hai mươi giây, phòng được phần lớn cơn đau quanh khuỷu tay và cổ tay.'},
      {h:'Dấu hiệu của chấn thương lặp động tác', p:'Đau xuất hiện sớm hơn trong mỗi buổi qua từng tuần, đau còn dai dẳng tới sáng hôm sau, hoặc đau dồn vào một điểm nhỏ ở gân, khác với kiểu đau trải rộng ở cơ. Ba dấu hiệu này khác hẳn mỏi cơ thường, nghĩa là phải giảm tải ngay, đừng tập thêm cho quen.'},
      {h:'Giảm tải chưa phải là nghỉ hẳn', p:'Thường chỉ cần giảm số giờ, bỏ những cú cần lực lớn và bỏ phần tập kỹ thuật nặng trong một hai tuần là hết. Cố chơi nguyên khối lượng cũ mong nó tự khỏi là cách biến hai tuần giảm tải thành hai tháng nghỉ. (Xem "Hồi phục sau buổi chơi dài và sau giải".)'},
      {h:'Sửa nguyên nhân, đừng chỉ chữa triệu chứng', p:'Đau lặp lại đúng một chỗ thường do một tư thế lệch hoặc một cách nắm cơ quá chặt, nên không sửa gốc thì giãn cơ chỉ kéo dài thêm ít thời gian. Soi lại tư thế và tay cầm cơ trước khi kết luận cơ thể mình yếu. (Xem "Tay cầm cơ".)'},
      {h:'Đau nhói, tê hoặc yếu thì đi khám', p:'Mỏi và căng là chuyện tập luyện, còn đau nhói ở khớp, tê lan xuống ngón tay hoặc yếu rõ khi cầm nắm thì cần bác sĩ. Đi sớm gần như luôn đỡ tốn hơn, cả về thời gian nghỉ lẫn khả năng quay lại mức cũ.'},
      {h:'Biến tám phút này thành thói quen cuối buổi', p:'Làm phần giãn ngay sau khi cất cơ, cùng chỗ và cùng thứ tự mỗi lần, thì nó thành việc tự động, khỏi phải quyết định làm hay không. Đây cũng là lúc tốt để ghi ba dòng vào sổ trước khi trí nhớ về buổi chơi phai đi. (Xem "Đo độ ổn định của chính mình".)'},
    ]},
  {key:'oth_practice', tag:'Kiến thức khác', title:'Tập cho lên trình: luyện có cấu trúc, đừng chỉ rải bi ra dọn bàn',
    intro:'Bạn ra quán, bày một bộ bi, phá rồi cố dọn bàn, lặp lại hai ba tiếng. Tay quen hơn, nhưng vài tháng sau trình vẫn đứng nguyên chỗ cũ. Bài này tổng hợp lời của các huấn luyện viên và cơ thủ trong podcast Cue the Experts của kênh Bullseye Billiards: Bob Keller, Randy “Pops” Goettlicher, Mark Finkelstein, Rob Moreno, Garrett Williams, cộng thêm vài ý của Nic Barrow, Chisolm Woodson, Tony Piazza và Adam King. Họ nói gần như cùng một điều: buổi tập phải có việc cụ thể, có thước đo, và phải đi kèm với thi đấu thật.',
    body:[
      {h:'Rải bi ra dọn bàn: có tiến bộ nhưng không bền', p:'Bob Keller, người làm kênh Shortstop on Pool, nói 99% người chơi nghiệp dư tập theo một kiểu: bày bộ bi, rải ra, cố dọn bàn, lặp lại hàng giờ. Cách đó có tiến bộ nhưng không bền, nên ông chuyển sang tập theo chủ đề từng buổi: hôm nay bi thẳng, hôm sau cú cắt, hôm sau nữa cú trô. Ông còn đổi cả chỗ tập: ông sang một quán bi-a bên kia thành phố, nơi bạn bè không lui tới, vào tối thứ Sáu và thứ Bảy lúc gần như vắng người, và ở đó chỉ tập. Ông kể đó cũng là lúc ông bỏ nhậu, chuyển từ chơi cho vui sang coi trọng việc tiến bộ (Bob Keller, tập 9, phút 30). Vì thế bước đầu tiên là tách giờ tập khỏi giờ chơi với bạn, trước cả việc chọn bài tập.'},
      {h:'Hai loại bài tập: luyện thao tác rồi mới thử thách', p:'Keller chia bài tập có cấu trúc làm hai loại đi kèm với nhau. Loại thứ nhất luyện thao tác: cách đứng, cách đưa cơ, tức quy trình của bạn. Loại thứ hai là bài thử thách: luyện xong một kỹ năng thì xếp bi theo một hình rồi tự hỏi mình có đi hết các bi theo đúng hình đó, với đúng đường điều bi đó, mà không trượt lần nào không. Ông kể kết quả qua lời người quen: tám tháng trước Keller không ghi nổi ba bi liền, giờ gần như không biết trượt. Ông nói người ta khen hơi quá, nhưng tiến bộ rõ trong khoảng tám tháng đến một năm, và chính lúc bắt đầu làm bài tập ông mới thấy mình chưa giỏi như mình tưởng (Bob Keller, tập 9, phút 30).'},
      {h:'Hai mươi phút cho một việc, và đừng tin “một triệu bi”', p:'Randy “Pops” Goettlicher, huấn luyện viên ở Dallas đã dạy 60 năm, dùng quy tắc ông gọi là 20-20, học từ bác sĩ tâm lý thể thao Michael Wolf: luyện 20 phút, mỗi lần đúng một việc, gom các việc lại cho não tiêu hoá, rồi mới đi tập thực hành dài. Ông tách bốn giai đoạn: học, luyện, tập thực hành, chơi. Luyện là phân tích: nói rõ mình sẽ làm gì và làm thế nào, làm hai ba lần; ông nói giai đoạn này “đau” vì não thích chơi hơn phân tích, và quá khoảng 20 phút thì não quá tải. Người dẫn chương trình kể tự thấy tập liền một giờ thì hiệu quả giảm dần và dễ nhiễm thói quen xấu. Pops cũng bác câu “cứ đánh một triệu bi là giỏi”: đánh mãi một thứ sai thì chỉ giỏi cái sai đó. Theo ông, thói quen xấu không phá được, chỉ thay được bằng một thói quen tốt hơn rồi lặp tới khi nó thành bản năng; sáu tuần luyện đúng cho ra một người chơi tốt sau sáu tháng (Pops Goettlicher, Cue the Experts tập 11, phút 38). Mark Finkelstein, huấn luyện viên bậc thầy PBIA ở New York, nói cùng ý: 20 đến 30 phút luyện có chất lượng đáng hơn nhiều giờ đập bi cẩu thả (Mark Finkelstein, Cue the Experts mùa 3 tập 1, phút 22).'},
      {h:'Độ khó vừa tầm: thành công khoảng 80%', p:'Finkelstein chọn bài tập sao cho học viên làm được khoảng 80%; ông gọi đó là con số để người ta không bỏ cuộc, tức bài làm được, nhưng chưa tới mức lần nào cũng làm được (mùa 3 tập 1, phút 37). Người dẫn chương trình nói thêm: thấy mình có thể lên 90% với chút công là đã tiến bộ thật. Rob Moreno, cựu lính thuỷ đánh bộ Mỹ dạy bi-a 28 năm ở Okinawa, dùng đúng ngưỡng ấy cho bài cú đứng (stop shot): bi đặt ở bảy chấm (diamond) dọc theo bàn, bi mục tiêu vào lỗ góc, mỗi chấm đánh 10 cú, đủ 80% mới sang chấm kế (Rob Moreno, Cue the Experts mùa 3 tập 5, phút 37). Cú chỉ được tính khi bi cái trượt rồi dừng thật; bi cái lăn tiếp, trôi tới hay dạt trái phải đều không tính. Ông nói phần lớn người chỉ đánh mỗi chấm một lần rồi đi tiếp. Phụ đề không nói rõ cách bày bi ở từng chấm, nên phần bày bi bạn tự đặt cho cố định là được.'},
      {h:'Bài tiến lùi: tìm cự ly mình còn vào được', p:'Finkelstein nhắc bài tập tiến lùi (progressive practice), ông cho là của Bob Jewett: đặt bi cách miệng lỗ một chấm; vào thì lùi thêm một chấm, trượt thì tiến lại nửa chấm; sau 15 bi bạn biết ở cự ly nào mình vào nhiều hơn trượt (mùa 3 tập 1, phút 30). Ông dùng con số ấy để quyết trong trận: vào được ở ba chấm mà trượt ở bốn đến sáu chấm thì gặp tình huống tương tự nên phòng thủ, đừng đánh liều rồi biếu bàn. Ông thấy cách này tốt hơn việc lấy một cú hay trượt ra đánh 50 đến 100 lần. (Xem "Đánh hay phòng thủ: biết tỷ lệ của mình trước khi chọn cú".)'},
      {h:'Lặp lại đúng một ván để thấy biên độ sai', p:'Moreno chỉ ra một ảo tưởng quen thuộc: người nghiệp dư bảo “đêm qua tôi phá rồi chạy ba ván, chơi hoàn hảo”, trong khi người giỏi nhìn vào sẽ thấy đủ lỗi trong ba ván đó. Cách ông tập: phá xong mà có cú vào bi 1 và bàn thoáng thì đánh dấu chấm vị trí từng bi trên nỉ, rồi đánh lại đúng những cú đó nhiều lần để thấy lúc nào dư góc, lúc nào góc chưa đẹp, lực đổi ra sao, lặp cho tới khi chạy sạch ván. Với một cú riêng, ông thường đánh khoảng 20 lần, vì đánh 20 lần thì thấy độ dao động của mình lớn cỡ nào, rồi chỉnh nhỏ để có góc tốt hơn; cách này cũng cho biết nên đánh cú ấy vào lỗ giữa hay lỗ góc (mùa 3 tập 5, phút 35). Nic Barrow, huấn luyện viên snooker người Anh, đi cùng hướng với hai mẹo: bỏ biến số bằng dấu nhỏ hoặc bi đánh dấu để đánh đúng một cú 10, 50 hay 100 lần; và gộp hai ba mục tiêu vào một cú, ví dụ tập cú thẳng mà đồng thời luyện lực cho bi cái lăn theo vừa kịp rơi qua mép lỗ (Nic Barrow, Cue the Experts mùa 3 tập 9, phút 44). (Xem "Đo độ ổn định của chính mình".)'},
      {h:'Phá bi: cây chẩn đoán trong hai tháng cuối', p:'Hai tháng cuối trước giải 9 bi triệu đô ở Tokyo, Moreno tập phá bi theo một thứ tự chẩn đoán. Xếp ván 9 bi, phá, rồi đọc kết quả: không có bi nào rơi thì sửa cách xếp bi; có bi rơi mà không có cú vào bi 1 thì sửa cú phá; có cú vào bi 1 nhưng bi dính cụm thì sửa lực. Lặp phá, xếp, lực cho tới khi có thế dọn bàn, chỉ lúc đó mới đánh nốt cả ván, và có thể tập phòng thủ ngay trong cách tập này. Ông dùng giá tập phá bi của Charlie Bond để có thật nhiều cú phá mà vẫn kiểm soát được bi cái; không có nó thì ông cào bi và bi chạy lung tung (mùa 3 tập 5, phút 31). (Xem "Phá bi: chính xác ở tốc độ cao, không phải sức mạnh".)'},
      {h:'Biến lỗi trong trận thành bài tập của tuần sau', p:'Garrett Williams, huấn luyện viên PBIA ở Santa Fe, nhận xét nhiều người trượt thì đập bàn, nhăn mặt, vung tay. Ông cho là họ xấu hổ hơn là giận, vì đã ngờ trước mình sẽ trượt, và màn kịch ấy gỡ cho họ trách nhiệm phải tập cho tốt hơn (Garrett Williams, Cue the Experts tập 6, phút 4). Cách ông làm: trong trận, cú nào gây khó mà còn nhớ thì vẽ sơ đồ ngay cạnh bàn, rồi biến thành bài tập trong vài tuần tới. Không cần tập tới mòn, chỉ cần hiểu vì sao cú đó khó với mình và làm sao cho dễ hơn. Ông in cho học viên tờ giấy mỗi mặt sáu hình bàn để vẽ thế bi, nhờ đó buổi tập nhắm đúng chỗ yếu, khác hẳn kiểu đánh bi tản mạn hàng giờ. Tony Piazza kể đã đổi đúng thói quen này: trước mỗi giải ông lập danh sách cần tập, như bắn băng, đường điều bi hai ba băng, nền tảng, rồi đi từng mục, cố ý tập điểm yếu, không ở lại với cú mình đã giỏi (Tony Piazza, Cue the Experts tập 7, phút 11).'},
      {h:'Tập phần ít ai tập, kể cả chơi không phấn', p:'Finkelstein hỏi có bao nhiêu người luyện tâm lý, luyện thở, luyện đánh với cầu tay (phụ đề chỉ ghi “playing with the bridge”, chưa rõ là cây cầu tay rời hay bàn tay làm cầu), luyện phòng thủ. Ông nêu ví dụ thua 3-2 vì một vị trí xấu, vì bi cái rơi lỗ ở cú phá, hay vì hai cú hỏng ở chỗ phải dùng cầu tay: thứ ít ai nhắc nhưng phải đưa vào bài tập. Ông còn một bài lạ: bắt học viên chơi không phấn, dán băng dính lên đầu cơ hoặc lau sạch phấn. Không phấn thì không dám lạm dụng xoáy, buộc phải nghĩ, chọn bên bi, để lại góc; theo ông xoáy chỉ quan trọng khi thật cần. Ông đặt mốc: thắng được “bóng ma bảy” hay “bóng ma tám” (ghost, lối tự đấu một mình; phụ đề không giải thích con số) ở 9 bi hoặc 8 bi mà không phấn thì mới thật sự biết chơi. Ông nói có thể đánh giải một hai tuần không phấn mà không ai hay (mùa 3 tập 1, phút 16).'},
      {h:'Kế hoạch cả năm, và tập phải đi kèm với đấu', p:'Finkelstein nói người ta tập hằng ngày để “giỏi hơn” mà không có kế hoạch. Cách ông làm: lấy tờ lịch, chọn trong năm giải nào mình có cơ hội làm tốt, rồi tính ngược lại; mỗi giải trước đó gán một việc để luyện, giải này luyện tâm lý, giải kia luyện ghi bi, giải khác luyện điều bi, còn giải mục tiêu thì đi để thắng. Trong khung đó ông xếp chu kỳ: vài tháng luyện cú vung, vài tháng làm bài khó ở mức 80%, rồi nghỉ hai ba ngày trước giải mục tiêu, dựa trên quy luật tập nặng, nghỉ chút, quay lại mạnh hơn (mùa 3 tập 1, phút 17). Adam King nhắc mốc cho việc đổi lớn như cách nắm cơ hay thế đứng: tối thiểu khoảng hai tuần, nên phải làm xong trong giai đoạn tập (Adam King, Cue the Experts tập 10, phút 13). Garrett giữ đều bằng một cuốn lịch có đèn, ngày tập thật thì bấm cho đèn sáng, bỏ ngày nào là để lại khoảng trống tới hết năm, cộng chỉ tiêu 10 giải trong năm kể cả giải nhỏ (tập 6, phút 1). Chisolm Woodson nói nốt phần còn lại: tập và đấu có lợi ngang nhau; không thi đấu thì khó đo mình tiến bao nhiêu vì bài tập khác hẳn lúc trượt có hậu quả, còn chỉ đấu mà không tập thì không sửa được lỗi (Chisolm Woodson, Cue the Experts tập 8, phút 54). Thầy của Keller là Chuck Nielsen nói gọn hơn: không cần giỏi rồi mới đi giải, phải đi giải để giỏi lên (tập 9, phút 11). (Xem "Đặt mục tiêu đúng cách".)'},
      {h:'Bốn việc làm được ngay', p:'1) Buổi tập tới chia đôi: 20 phút luyện đúng một thao tác, rồi một bài thử thách xếp sẵn hình, đi hết mà không trượt mới tính là qua.\n2) Chọn một bài có ngưỡng và ghi số: cú đứng ở bảy chấm, 10 cú mỗi chấm, đủ 8/10 mới lùi; hoặc 15 bi tiến lùi để biết cự ly của mình.\n3) Mang theo giấy bút khi đánh trận: cú nào làm khó, vẽ lại thế bi ngay cạnh bàn, tuần sau tập đúng cú đó.\n4) Mở lịch giải phong trào ba tháng tới, gán mỗi giải một việc để luyện, và chừa ít nhất hai tuần nếu định đổi cách cầm cơ hay thế đứng. (Xem "Cách tập điều bi cho thật sự lên trình".)'},
      {h:'Nguồn', p:'Podcast Cue the Experts, kênh YouTube Bullseye Billiards, người dẫn Jeremiah Gage và Digital Dave. Mốc phút lấy theo phụ đề gốc tiếng Anh; dữ liệu tải về không ghi ngày đăng.\nTập 9, Bob Keller: The Practice Secret That Changes Everything, https://www.youtube.com/watch?v=305MPKbw7VU\nTập 11, Randy “Pops” Goettlicher: 60 Years of Pool Secrets Revealed, https://www.youtube.com/watch?v=WI93vD_r-04\nMùa 3 tập 1, Mark Finkelstein: A Three-Cent Stroke Is a Three-Cent Game, https://www.youtube.com/watch?v=_7j12ahqIxI\nMùa 3 tập 5, Rob Moreno: The Marine Who Taught Okinawa to Play Pool, https://www.youtube.com/watch?v=Iyozie-X68E\nTập 6, Garrett Williams: How to Practice Smarter and Finally Play Your Best, https://www.youtube.com/watch?v=ruKEE54x-A8\nMùa 3 tập 9, Nic Barrow: How to Cue Like a Snooker Pro on a Pool Table, https://www.youtube.com/watch?v=sj8051IgRjw\nTập 7, Tony Piazza: Beating the World’s Best and Building a Thriving Pool Business, https://www.youtube.com/watch?v=veDVD8KIgig\nTập 10, Adam King: Breaking Through Your Pool Ceiling, https://www.youtube.com/watch?v=Ds3Hjx9YJGc\nTập 8, Chisolm Woodson: Strategy Beats Talent, https://www.youtube.com/watch?v=GjwDAxtPEH8'},
    ]},
  {key:'oth_stroke', tag:'Kiến thức khác', title:'Cú vung kiểu snooker: kéo chậm, nắm lỏng, giữ yên sau cú',
    intro:'Bạn ngắm kỹ mà bi vẫn lệch, và không biết lỗi nằm ở mắt hay ở tay. Người chơi snooker được dạy cú vung tỉ mỉ hơn hẳn giới pool, nên bài này lấy Nic Barrow làm chính, huấn luyện viên snooker người Anh từng làm việc với Ronnie O’Sullivan, rồi đặt cạnh lời các huấn luyện viên pool trong podcast Cue the Experts: Adam King, Randy “Pops” Goettlicher, Mark Finkelstein, Emily Duddy và Rob Moreno. Họ khác nhau ở nhiều chi tiết, nhưng gặp nhau ở ba điểm: kéo lui chậm và mượt, tay cầm không gồng, và người phải đứng yên cả sau khi bi đã đi.',
    body:[
      {h:'Kéo lui: tăng tốc dần, giảm tốc dần về không', p:'Khoảng 16 năm trước, Nic Barrow học từ Ronnie O’Sullivan một cách kéo lui (backswing): bắt đầu chậm, tăng tốc dần, rồi giảm tốc dần cho tới khi dừng, không phải kiểu bật tắt “kéo về rồi khựng”. Ông ví với nhạc, to dần rồi nhỏ dần, và nói cách này giữ cánh tay rất lỏng. Sau khi xem dữ liệu từ thiết bị con quay đeo cổ tay do ông cùng đối tác làm ra, ông chốt một thực hành tốt là đưa cơ ra từ từ và dừng từ từ ở cuối. Thầy cũ của ông là Frank Adamson truyền cảm giác ấy bằng tay: nắm đuôi cơ bằng hai ngón, bảo học viên chỉ thả lỏng tay, rồi tự kéo lui và đẩy tới thay cho họ, như bánh phụ của xe đạp trẻ con. Nic nhận xét gần như mọi người mới chơi pool đều kéo cơ gấp, giật lui như đang xé một mảnh vải bò (Nic Barrow, Cue the Experts mùa 3 tập 9, phút 4). Mark Finkelstein, huấn luyện viên bậc thầy PBIA ở New York, có một thí nghiệm cho thấy vì sao: vẽ hai dấu X, chấm bút thật nhanh vào một dấu và chậm vào dấu kia, chấm chậm sẽ sát tâm hơn; tốc độ và khoảng cách càng lớn thì vết tản càng rộng (Mark Finkelstein, Cue the Experts mùa 3 tập 1, phút 33).'},
      {h:'Nắm lỏng: lực đến từ chỗ không gồng', p:'Adam King, huấn luyện viên vùng Denver, kể hồi đầu ông có cú vung rất chính xác nhưng nắm cơ quá chặt: bi gần thì đánh tốt, cần thêm lực thì không có, vì ông chưa hiểu lực của cơ đến từ việc tay không căng, để cơ đi nhanh qua bi mà không bị bàn tay cản. Ông cũng bác lời khuyên phải búng mạnh cổ tay mới có tốc độ cơ. Nhưng lỏng không có nghĩa là buông: tay quá lỏng, nhiều khoảng trống thì cơ lắc; người tách ngón cái hay ngón trỏ khỏi cơ là lỏng nhưng mất kiểm soát. Cách ông dạy: đặt cơ hơi cao hơn trong lòng bàn tay để có cảm giác kiểm soát, nhờ vậy não đỡ chộp cơ khi đi tới, rồi lúc đẩy tới thì không siết, chỉ để trọng lượng cây cơ đi qua bi (Adam King, Cue the Experts tập 10, phút 19). Pops Goettlicher xếp nắm chặt là lỗi số một trong ba lỗi hay gặp nhất và tả chuỗi hỏng: nắm chặt ở tay sau dẫn tới hạ khuỷu tay, hạ khuỷu thì không biết đầu cơ sẽ chạm bi cái ở đâu (Pops Goettlicher, Cue the Experts tập 11, phút 33). Finkelstein không thích cả chữ “tay nắm”; ông đề nghị gọi là tay nôi, tay ôm chim non, hay tay bóp tuýp kem đánh răng, để đầu nghĩ tới sự nhẹ nhàng, bỏ ý siết và đấm (mùa 3 tập 1, phút 33). (Xem "Tay cầm cơ: nắm càng chặt, bi cái càng lệch".)'},
      {h:'Không có kiểu vung chuẩn, chỉ có một luật', p:'Adam King lấy chính các cơ thủ hàng đầu làm bằng chứng: Shane Van Boening hạ khuỷu tay, vung to, cầu tay dài, đưa cơ dài; Alex Pagulayan kéo ngắn và đưa cơ mỗi cú một khác; Joshua Filler kéo và đưa ngắn nhưng đà cơ tốt; Fedor Gorst kéo rất dài, đưa dài. Điểm chung duy nhất là không ai ghìm đà cây cơ khi nó đi qua bi. Ông giải thích não không thích để cơ chạy tự do vì thấy như mất kiểm soát, nên cố giành lại bằng bàn tay, và đó là nguồn của nhiều lỗi (tập 10, phút 28). Pops thêm một đính chính về đưa cơ: hồi 20 đến 22 tuổi, lúc còn đánh cược, cơ thủ giỏi đầu tiên ông gặp dặn đưa cơ càng dài thì trô càng nhiều, xoáy càng mạnh, nên tập tới mức đưa cơ 18 đến 20 inch. Sau này học thầy Jerry Briesath và hai người thầy vật lý, ông kết luận bi cái rời đầu cơ chỉ trong khoảng một phần nghìn giây, nên đoạn đưa cơ dài không đổi được kết quả. Đưa cơ chỉ là đoạn kết của một cú vung đang tăng tốc, và độ dài của nó nên theo đúng cơ thể mình, không theo một con số bịa ra (tập 11, phút 15).'},
      {h:'Cơ ngang: mỗi độ nâng là một phần sai số', p:'Finkelstein nói mỗi độ nâng đuôi cơ thêm là khoảng 2% sai số (con số của ông, phụ đề không nêu cách đo), và người cao rất dễ đánh chúc xuống ba đến năm độ. Đánh vào điểm trên tâm mà cơ chúc xuống thì có lực ép bi cái xuống mặt bàn; nếu không đúng hẳn trục giữa thì sinh thêm thành phần lệch và nảy. Ông bảo nghe được khác biệt: tiếng đập thô khi bi bị ép, và tiếng “ting” gọn khi bi không nảy xuống mặt bàn. Với cú dài, ông cho chỉ cần cỡ một đầu cơ phía trên tâm là đủ để bi cái theo hết chiều dài bàn. Ông kể một buổi dạy ở Baltimore: học viên nhờ chỉ một cú bi cái ở chấm thứ hai băng dài, bi mục tiêu ở chấm thứ ba phía bên kia, sát băng. Ông sẽ để cơ ngang, đánh giữa bi cái, lăn vào và nhận thế bi bàn cho; học viên thì nâng cơ lên rồi bấm xuống, và thú nhận chưa bao giờ vào cú đó (mùa 3 tập 1, phút 47). Cú hỏng mãi theo một cách thì nên đổi cách.'},
      {h:'Đưa cơ thẳng trước, chuyện ngắm để sau', p:'Nic cho rằng ngắm hiếm khi là vấn đề chính. Với người chưa chạy nổi hai ba ván bi một hàng (straight pool), ông thường bảo tạm bỏ hẳn chuyện ngắm: tập cho đường đưa cơ lặp lại được, bớt vòng cung thấy được, cơ dừng yên khi đã đưa ra. Khi cơ đi đúng chỗ mình đang nhắm, não sẽ tự chỉnh phần ngắm rất nhanh, như em bé tập đi; còn đưa cơ lộn xộn thì ngắm giỏi đến mấy bạn cũng không bao giờ biết mình ngắm tốt hay không. Ông đưa ra vòng tự hỏi sau mỗi cú trượt: câu đầu tiên là cơ có đi thẳng không. Có thì lỗi nằm ở ngắm, lần sau chỉnh ngắm; không, tức cơ “bẻ góc” lúc đưa ra, thì lần sau sửa đưa cơ (mùa 3 tập 9, phút 23). Bob Keller nói cùng chiều từ phía khác: ngắm là mắt xác định hướng, nhưng thấy đúng điểm chưa chắc tay đưa cơ tới đúng điểm, nên thứ phải luyện là đường nối mắt, não và tay (Bob Keller, Cue the Experts tập 9, phút 46). Keller còn cho các hệ thống ngắm là vô ích; đó là quan điểm riêng gây tranh cãi, vì Pops trong tập 11 dạy được bảy hệ ngắm. (Xem "Ngắm: bốn hệ thống và cách chọn một hệ để theo".)'},
      {h:'Trung tâm nhìn: sửa chỗ đặt mắt, lỗi đưa cơ tự biến mất', p:'Trung tâm nhìn (vision center) theo Nic là vị trí hai mắt nằm trên cây cơ sao cho một cú thẳng trông đúng là thẳng. Nếu vị trí này sai, cú thẳng không còn trông thẳng, và não buộc tay bù trừ ngay lúc đưa cơ để tìm lại đường ngắm. Ông nói khi chỉnh đúng trung tâm nhìn thì khoảng 8 trên 10 người hết ngay các bất thường khi đưa cơ, vì lúc đó não được thưởng khi đưa cơ thẳng (mùa 3 tập 9, phút 27). Người dẫn chương trình hỏi chuyện học viên bù cơ bằng ngắm, sửa xong cơ thì ngắm lại lệch; Nic trả lời bằng chính khái niệm này. Vì thế một cú vung vòng cung có khi là tay đang sửa hộ lỗi của mắt.'},
      {h:'Đứng rộng hơn, để cơ thể nằm lên bàn', p:'Nic nói 8 trên 10 người chơi nên mở hai chân rộng hơn một chút, để khuỷu tay làm cầu có trọng lượng trên bàn và cảm giác như đang nằm lên bàn. Nhiều người né cảm giác này vì sợ làm hỏng bàn, hoặc thấy mình không thuộc về chỗ đó. Đứng rộng thì người ít động hơn, đầu giữ yên hơn khi đánh. Phép thử của ông: phải tốn sức mới đứng dậy được khỏi bàn, còn lúc xuống bàn thì không phải gắng ép mình (mùa 3 tập 9, phút 50). Emily Duddy, cơ thủ WPBA ở New York, gỡ một niềm tin khác: nhiều người tưởng hai bàn chân phải đặt phẳng trên sàn nên khi với bi thì gồng cả người. Cô bảo học viên nhấc chân sau, kiễng mũi chân, thậm chí đưa chân vào dưới thân để vươn qua cú, vì bi-a là môn thể thao, dùng cả cơ thể; câu cô lặp lại là “chấp nhận khó chịu”, miễn là mọi chuyển động khác bị loại bỏ, chỉ để cổ tay làm việc (Emily Duddy, Cue the Experts mùa 2 tập 5, phút 43). (Xem "Tư thế và đường thẳng cơ thể: nền móng không ai nhìn thấy".)'},
      {h:'Chân đặt một chỗ, và bước chân báo trước cú trượt', p:'Việc đầu tiên Finkelstein dạy là biết chân mình đặt ở đâu trên đường bắn; quay video thì nhiều người thấy chân mỗi lần một chỗ, nền đã lệch thì cú vung, cảm giác và tầm nhìn lệch theo. Ông không bắt đặt gót hay mũi, chỉ đòi bạn biết cách nào hợp mình và lặp lại đúng như thế (mùa 3 tập 1, phút 13). Rob Moreno, chủ tịch PBIA, nói khâu chân bước, tức đi quanh bàn và vào thế đứng, hay bị bỏ sót, dù châu Âu rồi châu Á đang dồn công vào đó; ngồi xem trận ông đoán trước được ai sắp trượt chỉ qua cách họ bước vào cú và căn hàng (Rob Moreno, Cue the Experts mùa 3 tập 5, phút 23). Nic có cách cài thói quen: thử cho tới khi tìm được góc chân trước, chân sau, độ rộng hợp mình, rồi dán hai miếng băng dính giấy đúng chỗ đặt chân và đánh 10 cú liên tiếp, cú nào bước vào chân cũng rơi đúng dấu, không chỉnh. Ông cho rằng đòi 10 cú liên tiếp thì cái đầu nhảy nhót không còn kẽ hở kéo bạn về cách cũ (mùa 3 tập 9, phút 53).'},
      {h:'Giữ yên hai lần: lúc đưa cơ và vài giây sau va chạm', p:'Nic tách việc giữ yên làm hai phần. Một là vai và đầu bất động khi đưa cơ, và ông lưu ý gần như không thể xoay đầu mà vai không dịch. Hai là giữ nguyên tư thế hai ba giây sau khi bi chạm, như một đệm an toàn dưới áp lực, để bạn không bắt đầu nhúc nhích “lái” bi ngay trước lúc đánh. Giữ yên còn cho bạn thời gian nhìn chuyện vừa xảy ra, tự chẩn đoán và lấy phản hồi từ bi, cơ và chính mình trước khi đứng dậy (mùa 3 tập 9, phút 51). Duddy dạy đúng điều đó với tên gọi đóng băng ba giây: tưởng tượng có nhiếp ảnh gia đang chụp ảnh bìa tạp chí, bật người lên là ảnh nhoè, đứng yên thì ảnh đẹp. Cô nói nhiều lỗi nằm trong ba giây ấy, vì cơ thể vừa động thì cây cơ đã động trước. Cô còn dạy “tiễn bi cái bằng mắt”: sau cú chỉ con ngươi được phép đi theo hướng bi cái, như bức chân dung trong nhà ma có đôi mắt dõi theo người xem (mùa 2 tập 5, phút 45). (Xem "Đưa cơ và giữ yên: phần cú đánh xảy ra sau khi đã quá muộn".)'},
      {h:'Một mẹo lạ: đọc trái phải bằng bóng cây cơ trong bi cái', p:'Moreno ngạc nhiên vì rất ít người nhìn bóng phản chiếu của thân cơ trong bi cái (mùa 3 tập 5, phút 26). Ông bảo thay bi cái bằng bi 8 để làm gương cho dễ thấy. Người Philippines giữ cơ thấp, đưa đầu cơ sát dưới bi cái nên thấy bóng thân cơ chĩa thẳng về phía mình, và biết ngay mình đang lệch trái hay phải. Theo ông, bàn tay làm cầu cho biết điểm chạm cao thấp, còn bóng phản chiếu cho biết lệch trái phải, và ít ai dạy mối liên hệ này. Người dẫn chương trình nói chưa nghe ai nhắc tới mẹo này bao giờ. Phần ông nói về cách dùng bóng phản chiếu để tính độ lệch khi đánh xoáy ngang, phụ đề không đủ rõ nên bài không chép lại.'},
      {h:'Bốn việc làm được ngay', p:'1) Nhờ một người nắm đuôi cơ bằng hai ngón và đưa cơ thay bạn vài lần, như cách Frank Adamson dạy, để biết cảm giác kéo lui chậm rồi dừng mượt.\n2) Sau mỗi cú trượt hỏi đúng câu của Nic: cơ có đi thẳng không. Ghi lại cả buổi: nếu đa số là “không” thì tuần này tập đưa cơ, chưa cần đụng tới ngắm.\n3) Dán hai miếng băng dính giấy đánh dấu chỗ đặt chân, đánh 10 cú liên tiếp đúng dấu; trượt dấu thì đếm lại từ đầu.\n4) Mỗi cú trong buổi tập giữ nguyên người đếm thầm ba nhịp sau va chạm, chỉ cho mắt đi theo bi cái. (Xem "Cú vung thẳng: thứ quyết định mọi thứ phía sau".)'},
      {h:'Nguồn', p:'Podcast Cue the Experts, kênh YouTube Bullseye Billiards, người dẫn Jeremiah Gage và Digital Dave. Mốc phút lấy theo phụ đề gốc tiếng Anh; dữ liệu tải về không ghi ngày đăng. Tên thầy của Pops phụ đề ghi “Jerry Bryce”, bài viết là Jerry Briesath vì mô tả mùa 3 tập 1 của cùng kênh viết “Jerry Briesath Award” ở đúng chỗ phụ đề nghe thành “Jerry Bryce Award”.\nMùa 3 tập 9, Nic Barrow: How to Cue Like a Snooker Pro on a Pool Table, https://www.youtube.com/watch?v=sj8051IgRjw\nTập 10, Adam King: Breaking Through Your Pool Ceiling, https://www.youtube.com/watch?v=Ds3Hjx9YJGc\nTập 11, Randy “Pops” Goettlicher: 60 Years of Pool Secrets Revealed, https://www.youtube.com/watch?v=WI93vD_r-04\nMùa 3 tập 1, Mark Finkelstein: A Three-Cent Stroke Is a Three-Cent Game, https://www.youtube.com/watch?v=_7j12ahqIxI\nMùa 2 tập 5, Emily Duddy: Why She Trusts Her Routine Over Talent, https://www.youtube.com/watch?v=-G1U1355ahA\nMùa 3 tập 5, Rob Moreno: The Marine Who Taught Okinawa to Play Pool, https://www.youtube.com/watch?v=Iyozie-X68E\nTập 9, Bob Keller: The Practice Secret That Changes Everything, https://www.youtube.com/watch?v=305MPKbw7VU'},
    ]},
  {key:'oth_routine', tag:'Kiến thức khác', title:'Quy trình trước cú: quyết lúc đứng, cúi xuống chỉ để đánh',
    intro:'Bạn cúi xuống rồi mới nghĩ nên đánh xoáy nào, đứng lên, cúi lại, và cuối cùng đánh một cú lưng chừng. Hoặc bạn đánh nhanh liền mấy bi rồi hỏng đúng bi cuối. Cả hai đều là dấu hiệu chưa có quy trình. Bài này tổng hợp các quy trình mà huấn luyện viên trong podcast Cue the Experts đang dạy: Emily Duddy, Mark Finkelstein, Randy “Pops” Goettlicher, Chris McDaniel, Adam King và Garrett Williams. Mỗi người chia bước một kiểu, nhưng cùng một nguyên tắc: mọi quyết định xong khi còn đứng, cúi xuống chỉ còn việc đánh, và mắt nhìn đâu ở cú cuối phải được chọn từ trước.',
    body:[
      {h:'Không chắc mình có quy trình thì là chưa có', p:'Emily Duddy, cơ thủ WPBA từng xếp hạng 8, kể đã lên tour vài năm cô mới nhận ra mình chưa có quy trình trước cú: mỗi cú lùi ra một kiểu, có lúc bước tới, vào thế chưa chuẩn. Cô nói nhiều người tưởng mình có quy trình, nhưng nếu không chắc thì nghĩa là chưa có; từ đó quy trình trước cú là việc đầu tiên cô làm với mọi học viên, trước mọi nội dung khác (Emily Duddy, Cue the Experts mùa 2 tập 5, phút 19 và phút 23). Randy “Pops” Goettlicher xếp “không có quy trình” vào ba lỗi hay gặp nhất, cùng với nắm chặt và hạ khuỷu tay. Ông kể một bài học đắt giá: ván quyết định 4-4 ở một giải BCA tại Kansas City khoảng năm 1987, đối thủ phá bi để bi cái rơi lỗ, ông phấn khích đặt bi cái giữa bàn để tách cụm và bị bắt lỗi vì luật giải buộc đặt sau vạch đầu bàn. Đối thủ được đặt bi, dọn bàn rồi vô địch. Ông nói dưới áp lực ông mất quy trình, hoặc năm đó ông chưa hề có quy trình cho tình huống đặt bi (Pops Goettlicher, Cue the Experts tập 11, phút 33). Tình huống hiếm gặp cũng cần quy trình như cú đánh.'},
      {h:'Khung ba phần của Finkelstein', p:'Mark Finkelstein, huấn luyện viên bậc thầy PBIA ở New York, chia quy trình làm ba phần. Phần một là quyết định muốn làm gì: bi cái đi đâu, lực bao nhiêu, xoáy bao nhiêu, rồi hình dung cú. Phần hai là vào thế: chân đúng chỗ, tầm nhìn đặt giữa trên bi, trọng lượng hơi dồn về sau vì dồn về trước thì dễ bật người lên. Phần ba là một hệ thống đánh lặp lại mọi lần; ông nêu chuỗi “đặt, mắt, dừng, kết, đứng yên”: dừng cơ ở bi cái, chuyển mắt, kéo chậm, dừng, đánh xuyên qua rồi giữ nguyên người đếm một hai. Ông nói tư thế, hệ thống đánh và cách nhìn góc, lực, xoáy cùng nhất quán thì lặp mãi sẽ thành tự động. Câu ông hay nói: có thể có hệ ngắm triệu đô, cái đầu triệu đô, đường bi trăm nghìn đô, nhưng cú vung chỉ đáng ba xu thì cả ván đấu cũng chỉ đáng ba xu, nên thứ đầu tiên ông dạy là hệ thống đánh (Mark Finkelstein, Cue the Experts mùa 3 tập 1, phút 22). (Xem "Quy trình vào cú: biến kỹ thuật thành thứ lặp lại được".)'},
      {h:'Ba bước của Pops và bảy việc của Chris McDaniel', p:'Pops theo ba bước: nghĩ về cú đánh, đây là bước phân tích; hình dung cú rồi thu hình ảnh ấy về một điểm ngắm cụ thể; đặt tay làm cầu xuống và đánh theo một nhịp cố định, cùng cách khởi động và cùng tốc độ mọi lần (tập 11, phút 43). Ông nói như vậy trong khoảng 10 giây ấy não không còn thời gian nhìn người bên cạnh hay nghe đồng đội. Người dẫn chương trình kể quy trình của mình giống một bài nhạc, mỗi động tác rơi vào một nhịp; Pops nói quy trình của ông cũng đi theo nhạc. Chris McDaniel, huấn luyện viên vùng Denver, đếm theo kiểu khác: đời chơi bi-a là chuỗi những lần đầu cơ chạm bi cái, và mỗi lần có bảy việc nằm trong tay bạn (Chris McDaniel, Cue the Experts tập 5, phút 35). Bốn việc đầu là quyết định: một mục tiêu rõ, rồi chốt ngắm, xoáy và lực, kể cả khi đánh liều cũng phải quyết xoáy và lực. Ba việc cuối thuộc lúc đánh: đặt người đúng, ngắm đúng, đưa cơ đúng. Ông nói người đang nghiêng như chực bật dậy là người chưa đúng, và người giỏi thực ra chốt ngắm sau cùng: nghĩ đường đi của bi cái trước, chọn xoáy và lực cho đường ấy, rồi mới ngắm.'},
      {h:'Chọn điểm đánh khi còn đứng, và vẽ đường bằng mắt', p:'Adam King, huấn luyện viên vùng Denver, dạy chọn điểm đánh trên bi cái ngay khi còn đứng trên đường bắn: cây cơ để gần hông, để “mắt trong đầu” từ từ rơi xuống điểm trên bi cái mà bạn nghĩ sẽ đưa bi mục tiêu vào lỗ và bi cái tới chỗ mong muốn (Adam King, Cue the Experts tập 10, phút 23). Ông nói khi đã hiểu cơ bản về bi cái thì lúc đứng não tự tìm đúng điểm, nhưng cúi xuống thì điểm ấy thường trông “sai”; cứ giữ đúng điểm đã chọn lúc đứng, không siết cơ, không đánh mạnh tới mức bi cái trượt đi trước khi kịp ăn xoáy, thì bi cái sẽ đi đúng chỗ. Finkelstein có cách giúp người khó hình dung: dùng mắt vạch một đường trên bàn, nhìn bi cái rồi vạch tới nơi muốn bi cái đi, sau đó nhìn bi mục tiêu rồi vạch tới lỗ. Bi mục tiêu để sau cùng vì tâm trí hay làm theo điều nó nhìn sau cùng, nên ít nhất bi được vào lỗ; xong thì đứng cảm nhận cú trong tay (mùa 3 tập 1, phút 23). Chris McDaniel kể ba lần treo bi 8 ở miệng lỗ góc trong cùng một trận, và lần nào ông cũng đã “thấy” bi nằm lại miệng lỗ trước khi đánh; từ đó ông chủ động thấy bi rơi vào lỗ trước mỗi cú (tập 5, phút 21). Người dẫn chương trình kể ở một giải gần đây, hễ trong đầu thấy bi lắc miệng lỗ thì anh đưa cơ thử thêm một nhịp để dựng lại hình ảnh bi vào. (Xem "Hình dung và diễn tập trong đầu".)'},
      {h:'Quyết xong thì cam kết: câu “100%” của Duddy', p:'Duddy có chừng 30 giây cho một quyết định lớn, ở giải Ultimate Pool chỉ 15 giây: tấn công hay phòng thủ, phương án nào phần trăm tốt nhất. Quyết xong lúc đứng, cô nói thầm “100%”; cúi xuống, hình dung cú rồi nói “100%” thêm một lần trước khi cơ ra. Nói không được thì nghĩa là chưa cam kết, và cô đứng lên (mùa 2 tập 5, phút 28). Cô cho rằng phần nhiều lỗi đến từ chỗ không cam kết, ví dụ cúi xuống rồi mới nảy ra ý “bi sẽ không đi như mình nghĩ”. Chris McDaniel học bài này qua một lần xấu hổ: chung kết một giải 8 bi BCA được phát sóng, xem lại ông thấy mình đứng nghĩ quá lâu ở mỗi cú, kể cả cú đơn giản, ngượng tới mức không xem hết. Từ đó ông dạy: đã biết đường bi cái, ngắm, xoáy, lực thì cúi xuống đánh đúng cú đó, không còn gì thêm, vì bi không chạy đi đâu khi bạn đứng nhìn. Lời khuyên cuối của ông dành cho người trình thấp: chọn cú sai mà đánh đúng cách vẫn tốt hơn chọn cú đúng mà đánh sai cách; cứ quyết, làm hết sức rồi rút kinh nghiệm (tập 5, phút 34).'},
      {h:'Khi tập nghĩ trước bi cái, khi đấu chỉ nghĩ sau bi cái', p:'Adam King tách hai chế độ nghĩ. Lúc tập, bạn được mổ xẻ mọi thứ phía sau bi cái: tay cầu đặt đâu, nắm cơ thế nào, chân đứng đâu, đầu cao hơn cơ bao nhiêu. Lúc đấu chỉ nghĩ chuyện xảy ra sau bi cái: bi cái bị đánh vào điểm nào, chạm bi mục tiêu ra sao, rồi đi đâu; thấy hơi gồng thì chỉ nhắc nhỏ như nới tay, đưa cơ trọn. Điều ông chú trọng nhất là khoảnh khắc ngay trước khi đẩy cơ ở nhịp cuối: mắt ở đâu, đưa cơ thế nào; phần này phải nhỏ và đơn giản để dưới áp lực vẫn chắc. Ông cho rằng làm thật chắc một kế hoạch tồi còn tốt hơn làm lưng chừng một kế hoạch tuyệt vời. Khi còn ngồi ghế trước trận ông muốn đã biết chính xác mình sẽ chơi thế nào, và cách tiếp cận mỗi cú giống nhau 100%, kể cả khi đang thua 0-8 trong trận chạm 9. Ông không tin vào chuyện “lên một tầm khác” giữa trận, và giữ quy trình đơn giản vì nghĩ quá nhiều thứ quá lâu thì đầu óc kiệt sức (tập 10, phút 12).'},
      {h:'Mắt ở nhịp cuối: chọn trước, đừng để nó tự chạy', p:'Adam King cho rằng điều đáng làm rõ nhất là mắt nằm ở đâu lúc đưa cơ lần cuối. Đảo mắt giữa bi cái và bi mục tiêu bao nhiêu lần là tuỳ người, nhưng khi kéo và đẩy cơ mắt dễ bị phân tán, nên phải quyết trước: nhìn bi cái lần cuối, nhìn bi mục tiêu lần cuối, hay nhìn bi cái chạm bi mục tiêu. Ông nêu Jeremy Jones nhìn bi cái sau cùng, còn đa số thích nhìn cú va chạm. Bản thân ông tìm ra kiểu của mình sớm nhờ đọc một bài phỏng vấn Nick Varner khoảng năm 2000, trong đó Varner nói nếu nhìn bi cái va vào bi 9 thì ông không bao giờ trượt; Adam thử và thấy mình cũng ít trượt hơn (tập 10, phút 36). Finkelstein kể bốn kiểu ông gặp, và ông không thích nhất kiểu vừa kéo cơ vừa chuyển mắt; ông thích làm một việc tại một thời điểm, nên cốt lõi là dừng, đặt mắt vào chỗ định nhìn, kéo chậm, xong thì giữ người (mùa 3 tập 1, phút 29). Trong tập của Garrett Williams, một giọng mà phụ đề không phân vai, nhiều khả năng là Garrett, nói nhiều tay cao thủ và cả huấn luyện viên tự nhận là người nhìn bi cái sau cùng; ông không hiểu họ làm thế nào vì mình không vận hành như vậy, và thước đo cuối cùng chỉ là kiểu đó có giúp bi vào hay không (Garrett Williams, Cue the Experts tập 6, phút 7). Cả ba đều không ép học trò theo kiểu của mình.'},
      {h:'Nhìn có chủ đích ở từng bước', p:'Garrett hỏi học viên “lúc đánh bạn nhìn vào đâu” thì thường nghe “đằng kia”. Ông đòi nhìn có chủ đích theo từng bước: lúc hạ người vào cú, độ lệch thị sai giữa bi cái và bi mục tiêu cho bạn biết mình có thẳng hàng không; lúc đưa cơ thử nên nhìn bi cái để thấy các nhịp ấy có đúng chỗ và có thẳng không; tới lúc đánh thì chuyển mắt từ bi cái sang bi mục tiêu. Ông gọi bi-a là trò chơi nhắm bằng mắt. Một người dẫn chương trình bổ sung: giữa lần nhìn bi cái và lần nhìn bi mục tiêu cần một độ trễ, vì mắt là cơ cần thời gian và não cũng cần thời gian xử lý (phút 7). Finkelstein nối mắt với tâm lý: mắt đảo càng nhanh thì càng lo, máu rút khỏi bàn tay làm tay lạnh; chuỗi hỏng hay gặp là chân đặt mỗi lần một chỗ, mắt nhảy loạn, đầu động, trong một trò chơi mà từng milimét đều tính (mùa 3 tập 1, phút 15). Garrett nói khi dựng lại một cú vừa trượt rồi trượt thêm 10 lần y một kiểu, thủ phạm thường là góc bước vào bàn hoặc tư thế làm mắt nhìn sai cú: đầu lệch hẳn khỏi trục cơ, mắt liếc sang lỗ ngay lúc đang đánh, đầu động theo vai xoay. Trượt đều đặn vào cùng một chỗ là lỗi nhất quán, tức là sửa được (tập 6, phút 45).'},
      {h:'Trượt thì quay về quy trình, ngay trong ván đó', p:'Sau cú trượt, Finkelstein tự hỏi lỗi do ngắm, do cú vung hay do bàn (mùa 3 tập 1, phút 41). Ông nói ai bảo “không biết game mình sai ở đâu” thường là người không có hệ thống; có hệ thống đánh thì sai một cú chỉ cần quay về quy trình ngay trong ván, khỏi phải vật lộn nhiều tuần với một “cơn sa sút”. Người dẫn chương trình nhắc câu ông từng nói: giận mình và gọi mình là đồ ngốc không dạy được gì. Jeremiah Gage, người dẫn chương trình, kể khi xem lại các cú trượt của mình, nhiều lần kết luận là do vội, bỏ nhịp và bỏ quy trình; tin lại vào nhịp và quy trình thì mọi thứ trôi hơn (tập 11, phút 46). Pops nói sau bốn năm chấn thương lưng, thứ khó lấy lại nhất với ông là nhịp. (Xem "Sau lỗi và kiểm soát cảm xúc".)'},
      {h:'Bốn việc làm được ngay', p:'1) Viết quy trình của bạn ra giấy, không quá năm bước, chia hai khúc: khúc đứng (chọn đường bi cái, xoáy, lực, ngắm sau cùng) và khúc cúi (vào thế, nhịp đưa cơ, đánh, giữ yên).\n2) Thêm câu “100%” của Duddy: nói một lần lúc đứng, một lần lúc cúi; không nói được thì đứng lên làm lại từ khúc đứng.\n3) Buổi tập tới thử lần lượt ba kiểu mắt ở nhịp cuối, mỗi kiểu 20 cú: nhìn bi cái, nhìn bi mục tiêu, nhìn cú va chạm. Ghi số bi vào của từng kiểu rồi giữ kiểu tốt nhất.\n4) Trong trận, hễ trượt thì đừng đổi gì cả, cú sau chỉ kiểm lại xem mình có làm đủ từng bước đã viết hay không.'},
      {h:'Nguồn', p:'Podcast Cue the Experts, kênh YouTube Bullseye Billiards, người dẫn Jeremiah Gage và Digital Dave. Mốc phút lấy theo phụ đề gốc tiếng Anh; dữ liệu tải về không ghi ngày đăng.\nMùa 2 tập 5, Emily Duddy: Why She Trusts Her Routine Over Talent, https://www.youtube.com/watch?v=-G1U1355ahA\nMùa 3 tập 1, Mark Finkelstein: A Three-Cent Stroke Is a Three-Cent Game, https://www.youtube.com/watch?v=_7j12ahqIxI\nTập 11, Randy “Pops” Goettlicher: 60 Years of Pool Secrets Revealed, https://www.youtube.com/watch?v=WI93vD_r-04\nTập 5, Chris McDaniel: The Power of the Chair Game and Other Mental Tricks, https://www.youtube.com/watch?v=J5-1bkIXewA\nTập 10, Adam King: Breaking Through Your Pool Ceiling, https://www.youtube.com/watch?v=Ds3Hjx9YJGc\nTập 6, Garrett Williams: How to Practice Smarter and Finally Play Your Best, https://www.youtube.com/watch?v=ruKEE54x-A8'},
    ]},
  {key:'oth_pressure', tag:'Kiến thức khác', title:'Áp lực và ghế chờ: hồi hộp không hết, chỉ quen dần',
    intro:'Ở bàn tập bạn vào cú đó mười lần liền, sang trận có người xem thì tay cứng, tim đập, bi lắc miệng lỗ. Nhiều người nghĩ chơi đủ nhiều thì sẽ hết run; các khách mời của podcast Cue the Experts nói không phải vậy. Bài này tổng hợp lời của Bob Keller, Chisolm Woodson, Emily Duddy, Adam King, Chris McDaniel, Tony Piazza, Mark Finkelstein và Nic Barrow về áp lực: nó sinh ra ở đâu, cơ thể phản ứng thế nào, ghế chờ dùng vào việc gì, và vì sao cái tên của người ngồi bên kia nặng hơn trình của họ.',
    body:[
      {h:'Áp lực sinh ra trong đầu, nên tắt được từ trong đầu', p:'Bob Keller hỏi ngược: bạn tới một giải ở thị trấn lạ, không quen ai, có ai đứng bàn bên ép bạn không? Không. Áp lực đến từ chính đầu mình, nên mình chủ động tắt được. Ông thừa nhận việc này không dễ và tới giờ vẫn vấp khi đánh giải. Chuỗi ông mô tả: muốn thắng đối thủ thì sinh áp lực, nhưng thắng chỉ đến từ việc đánh thật tốt đúng cú đang nằm trước mặt; đưa chú ý về cú đó thì áp lực tan như sương mù (Bob Keller, Cue the Experts tập 9, phút 39). Mark Finkelstein chia cùng ranh giới bằng việc kiểm soát được và không kiểm soát được: bạn không điều khiển việc thắng, không điều khiển bi có vào hay không, nhưng điều khiển chỗ đứng, cú vung, hơi thở (Mark Finkelstein, Cue the Experts mùa 3 tập 1, phút 25). Người dẫn chương trình thêm chữ then chốt là lặp lại được: quy trình đủ đơn giản để lặp lại thì mới thành cái neo qua cơn lo.'},
      {h:'Hồi hộp không hết, chỉ quen dần', p:'Chisolm Woodson, nhiều lần vô địch quốc gia BCA, từng nghĩ chơi nhiều thì hết hồi hộp; ông nói không phải, chỉ là quen đánh trong trạng thái đó, càng nhiều lần càng quen. Câu ông tự nhủ lúc run: tim mình đang đập nhanh, nhưng tay vẫn cử động được, đầu vẫn nghĩ được, mắt tay vẫn phối hợp được, cứ cố hết sức đánh cú này. Ông nhắc đối thủ cũng tim đập nhanh như mình, có khi hơn. Ông cũng nói tập một mình, tưởng tượng đang ở ván quyết định giải quốc gia, ông vẫn không thấy run, nên cách duy nhất có kinh nghiệm là tự đặt mình vào tình huống thật; nhiều người chơi liên đoàn có sẵn giải mà không đi vì ngại áp lực, trong khi áp lực đẩy trình lên và lộ ra điểm yếu. Ngược lại, cú nào đã đánh cả nghìn lần thì hết run, vì chỉ còn là một cú quen (Chisolm Woodson, Cue the Experts tập 8, phút 35). Người dẫn chương trình, nhiều khả năng là Digital Dave, nói nền tảng và quy trình đã thuần thì là thứ để dựa vào khi run (phút 36). (Xem "Run tay: nguyên nhân sinh lý và cách xử lý".)'},
      {h:'Khi hệ thần kinh chiếm quyền', p:'Emily Duddy nói dù bạn là người chơi hạng thấp bắn bi 8 để đưa đội đi Vegas hay cơ thủ bắn bi 9 giành giải thế giới, adrenaline đều dâng vì cú đó có nghĩa với mình. Không có quy trình và nền tảng thì bạn bị hệ thần kinh, bị cơ thể chiếm quyền, nên cả nhà vô địch cũng trượt cú dễ. Vì thế cô đặt thứ tự: chưa có quy trình trước cú và nền tảng thì chưa nên luyện tâm lý, vì tinh thần vững tới đâu nền tảng vẫn đổ khi adrenaline lên (Emily Duddy, Cue the Experts mùa 2 tập 5, phút 25). Adam King giải thích phần gốc rễ: adrenaline cao thì kỹ năng vận động tinh yếu đi, người chơi dồn thêm sức vào mọi cú, cú vung xấu, lực mất kiểm soát, trượt cả bi dễ (Adam King, Cue the Experts tập 10, phút 14). Chris McDaniel nói cảm giác sợ khi thi đấu đến từ hạch hạnh nhân, phần não nhận nguy hiểm như bị hổ đuổi, nên cơ thể chuẩn bị bỏ chạy, mạch máu co lại; cách giảm tác động ngay lập tức là thở tốt, và phải luyện thở cho giỏi để dùng được lúc run. Ông nhắc thêm việc từ ghế đứng dậy ra bàn làm máu và nhịp tim đổi, trong khi bạn phải đánh một cú chính xác đúng lúc cơ thể đang phản ứng như vậy (Chris McDaniel, Cue the Experts tập 5, phút 26). (Xem "Hơi thở và điều tiết hưng phấn".)'},
      {h:'Ghế chờ là chỗ làm việc', p:'McDaniel gọi khoảng ngồi chờ là “kỹ năng ngồi chờ” (chair game): cách bạn ngồi, nghĩ, thở và uống nước lúc chờ, để khi tới lượt bước ra thì đầu và người đã căn chỉnh sẵn. Ông coi đây là lời khuyên ít người nói (tập 5, phút 24). Người dẫn chương trình bổ sung: đấu với người giỏi hơn thì bạn ngồi ghế nhiều hơn đứng bàn, và một người dẫn ước gần nửa thời gian trận là ngồi ghế. Tony Piazza có kỹ năng cụ thể: ông không cầu đối thủ trượt mà chạy hết ván cùng họ trong đầu, xem họ có làm đúng điều mình sẽ làm không, thậm chí khen thầm “cú đó chuẩn”; họ sai thì ghi nhận chỗ đó và tự nhủ mình sẽ không lặp lại. Ông còn theo dõi tốc độ bi, lỗ nhận bi ra sao, băng nào nảy hơn, và gọi đó là mặc thêm áo giáp giữ đầu ở trong trận (Tony Piazza, Cue the Experts tập 7, phút 33). Finkelstein học đúng thói quen ấy từ một người mà phụ đề ghi là Bert Kister: ngồi ghế thì vẫn nhìn bàn, không nhìn quầy, tivi hay người phục vụ, như bác sĩ đang mổ não thì không xem tivi. Người dẫn chương trình kể thử ở một giải và nhờ đó nhận ra một băng nảy mạnh khi đối thủ đánh dài trên băng đó. Finkelstein ví với sòng bạc Las Vegas sống bằng lợi thế 5%: gom thêm hai ba phần trăm từ cú vung, từ cách ngồi quan sát, từ lực, từ đường bi thì cộng lại khoảng 10%, đủ thắng đa số đối thủ (mùa 3 tập 1, phút 26). (Xem "Ngồi chờ tới lượt: vì sao nói chuyện là mất tập trung".)'},
      {h:'Ý nghĩ “mong là” và ý nghĩ chỉ việc', p:'Adam King chia ý nghĩ dưới áp lực làm hai loại. Ý nghĩ không lành mạnh bắt đầu bằng “mong là”: mong chân đặt đúng, mong đừng siết cơ, mong đừng trượt, mong bi cái đủ xa để xuống bi sau. Ý nghĩ lành mạnh chỉ gồm việc trên bàn: đánh bi cái ở điểm này, bi cái đi tới chỗ kia, nhìn điểm chạm. Ông ví não như một đội quân cần một vị tướng giữ mọi người cùng hướng, và việc duy nhất của vị tướng là nhìn bi cái chạm bi mục tiêu. Ông nói người ít thi đấu khi vào giải thường lo âu cao tới mức thấy cả dây giày chặt, áo khó chịu, người bên cạnh nói nhiều, mắt khô (tập 10, phút 40). Tony Piazza thu hẹp tương tự về hai việc, vào bi và điều bi, một bi tại một thời điểm; ông kể lúc mới chơi cúi xuống cú dễ vẫn có tiếng “đừng trượt” trong đầu, và phải mất thời gian mới học được cách đứng dậy, tắt cuộc đối thoại xấu ấy, cả khi đánh lẫn khi ngồi ghế (tập 7, phút 32). McDaniel nhắc một ý nghĩ thoáng qua chỉ là ý nghĩ, không phải bạn (tập 5, phút 26). Nic Barrow đưa một khả năng mà ông tự nói là chưa chắc: tập trung vào thế đứng có thể có lợi ích ẩn, là giao cho phần ý thức một việc riêng để phần vô thức đánh cú bi không bị cản (Nic Barrow, Cue the Experts mùa 3 tập 9, phút 3).'},
      {h:'Muốn thắng, nhưng đừng cần thắng', p:'McDaniel nói nhiều người đánh giải với tâm thế “cần”, đánh trong trạng thái tuyệt vọng, bám vào thứ không kiểm soát được. Cách ông đưa ra: vẫn muốn thắng thật nhiều, nhưng không cần; không cần thì buông được, và kết quả không như ý thì vẫn ổn. Ông thừa nhận ranh giới này mỏng và không phải lúc nào ông cũng giữ được (tập 5, phút 23). Woodson kể hồi trẻ thua một trận sát nút, thua giải là ba đêm không ngủ yên; giờ gần 55 tuổi, trình không lên nữa, ông chấp nhận và chơi cho vui, ở cú quyết định ông nhắc mình trượt cũng không phải tận thế, và có khi lại vào nhiều hơn hồi nghĩ cả thế giới đang đặt cược (tập 8, phút 15). Nic Barrow đề nghị hạ mục tiêu từ “phải đưa mọi bi vào lỗ” xuống “xem chất lượng ngắm của mình hôm nay ra sao”. Ông giải thích cú thẳng gây bực hơn cú có góc chủ yếu vì người chơi mang sẵn kỳ vọng: cú thẳng là dễ, nên phải vào, trượt thì thấy mình vô dụng. Từ Ronnie O’Sullivan ông học thêm câu “thắng nhanh, thua nhanh”: không thể kéo dài một ván đang thua bằng cách dùng thêm thời gian, nên cứ chơi đúng nhịp của mình dù sắp thắng hay sắp thua (mùa 3 tập 9, phút 25). (Xem "Hạ kỳ vọng: đặt hòn đá xuống trước khi vào bàn".)'},
      {h:'Cái tên của đối thủ nặng hơn trình của họ', p:'Ở một giải khởi động trước US Open, Keller thắng 7-4 một người lạ, chơi nhẹ nhõm vì coi đó chỉ là giải khởi động. Xong trận bạn bè mới nói người ấy là nhà vô địch bang Pennsylvania, Eddie Abraham; Keller nói nếu biết trước thì có lẽ ông thua 7-2. Ông kể thêm Henry Granis, tay giỏi ở Denver mà cả quán thua ngay khi thấy ông bước vào: bốc phải đối thủ rất khó, bạn bè hỏi ông nghĩ sao, ông chỉ nhìn rồi đi, thắng khoảng 9-4, rồi bảo họ đi hỏi người kia cảm thấy thế nào về mình. Bài học Keller rút ra: đo độ khó theo tên đối thủ là thái độ sai (tập 9, phút 42). Duddy thấy điều đó từ chiều ngược lại: năm đầu lên tour cô giành giải tân binh của năm ở tuổi 26 vì không ai dè chừng, không có áp lực; vài năm sau phải đấu sòng phẳng với chính những người ấy thì thế khác hẳn (mùa 2 tập 5, phút 29). Piazza còn nghĩ ra một thể thức chưa ai thử: mỗi người ngồi một phòng riêng, có người gõ cửa thì ra đánh lượt mình rồi quay vào, không bên nào thấy đối phương, để tách việc chơi bàn khỏi nỗi sợ tên tuổi. Ông nói thật ra bạn không có đối thủ, đối thủ là chính mình, và ai nhận ra mình đang chơi với cái bàn thì bớt bị đe doạ, ổn định hơn (tập 7, phút 36).'},
      {h:'Xấu hổ khác áp lực, và cơn giận không thắng được trận', p:'Piazza tách hai thứ hay bị gộp: có áp lực, và có xấu hổ; ông coi xấu hổ trước đông người là cảm xúc mạnh nhất phải vượt, vì hệ thần kinh chiếm quyền cả suy nghĩ lẫn cánh tay (tập 7, phút 48). Trận đêm ở US Open, ông được đặt bi mà hụt bi 1 hai lần liền, nghe tiếng cười và lời chê trong đầu, tự hỏi sao không bỏ cuộc luôn. Đang thua 0-6, ông vào được một cú nhảy bi, bạn thân trong khán đài hét lên, mọi thứ khớp lại và trận lên 10-10 trong cuộc đua 11 ván, rồi ông thua. Ông phân biệt trượt với “bóp cò hụt” (choking): bóp cò hụt là để lời nói trong đầu chen vào cú đánh, còn ở cú cuối ông thấy mình đã đánh bình thường. Keller kể chuyện ngược lại: muốn thắng một người không ưa, ông ngắm một cú khó với vẻ giận dữ, đối thủ và người ngồi cạnh bật cười. Ông xấu hổ và hiểu ra gồng lên tạo adrenaline và cường độ nhưng không ai giữ được lâu, nên cường độ không phải cách thắng ở trình cao (tập 9, phút 54 tới 56). Adam King thì nói thẳng: khóc sau trận thua là bình thường nếu bạn thật sự cố gắng. Ông từng dẫn 4-0 ở giải BCA tại Vegas rồi hỏng bi 8 liền mấy lần, thua 5-4, và bài học của ông là cất cơ về phòng khách sạn khi quá bực (tập 10, phút 46).'},
      {h:'Ghi sổ lời tự nói: tự trách là những cú đấm vào gan', p:'Câu lạc bộ của Finkelstein có ba luật: vui, luôn nói điều tốt về bản thân, giữ lời cam kết. Ông bảo học viên mang một cuốn sổ nhỏ, ghi mọi điều mình tự nói trong một ngày hoặc một tuần, rồi đọc lại và hình dung nói đúng những lời ấy với một người lạ. Ông ví lời tự nói xấu với đòn vào gan trong quyền Anh: hiệp một chưa thấy gì, cộng dồn tới hiệp bốn thì gục. Ngay sau đó, theo ngữ cảnh nhiều khả năng vẫn là Finkelstein, có câu nói thẳng là thích đấu với người hay tự trách vì họ chắc chắn sụp; cách đối phó của ông là để lại cho họ cú dài, vì ai cũng sẽ trượt một cú, và lúc trượt họ sẽ tự đập vỡ mình (mùa 3 tập 1, phút 39). Thói tự trách vì thế vừa làm bạn khổ, vừa là điểm yếu đối thủ đọc được.'},
      {h:'Chơi hay mà thua, hay chơi dở mà thắng: bảy khách chia hai phe', p:'Người dẫn chương trình hỏi gần như mọi khách cùng một câu: chọn chơi tệ nhất đời mà thắng, hay chơi hay nhất đời mà thua. Bob Keller chọn thua. Ông kể nhiều năm đặt mục tiêu thắng một người hay một giải cụ thể, đạt rồi thì ông chỉ là người đã thắng người đó, nên đổi sang mục tiêu duy nhất là thành người chơi giỏi nhất mà mình có thể. Khi dạy, ông bảo học trò một cú trượt mà đi đúng quy trình, đưa cơ tốt đáng giá gấp mười cú ẩu, đưa cơ lệch mà vẫn vào, vì cú ẩu không lặp lại được (tập 9, phút 12 tới 13). Pops Goettlicher cũng chọn chơi hay, và kể một trận năm 2018 hai bên mỗi người chạy sáu ván không trượt bi nào, rồi đối thủ phá và chạy luôn ván thứ bảy; ông thua mà vẫn vui (tập 11, phút 58). Rob Moreno chọn chơi chuẩn mà thua vì còn học được, dù tới giờ ông vẫn mơ thấy cú bi 7 treo miệng lỗ trong trận thua Francisco Bustamante 13-8 ở giải Tokyo (mùa 3 tập 5, phút 36 tới 39). Duddy nói cô không đếm thắng thua mà hỏi mình đã chơi thế nào (mùa 2 tập 5, phút 50). Ở chiều kia, Tony Piazza chọn thắng khi chơi tệ, vì thắng được lúc chơi tệ thì lúc chơi hay chắc chắn thắng, và ông quan tâm cột thắng thua hơn hết (tập 7, phút 52). Adam King cũng chọn thắng, kể ông vô địch Wyoming Open 2014 dù tự thấy chơi tệ cả giải, và bài học là lúc không ra gì thì chỉ cần nhìn bi cái chạm bi mục tiêu, có khi thế là đủ (tập 10, phút 53). Woodson nói ông tới để thắng, không bằng mọi giá; thua người chơi hay hơn thì ông chấp nhận, thứ làm ông giận và mất ngủ là chơi không tới mức mình tự đặt ra (tập 8, phút 52). Hai phe khác nhau ở đáp án nhưng cùng bám vào việc mình làm trên bàn; tên đối thủ không có trong phép tính của bên nào.'},
      {h:'Bốn việc làm được ngay', p:'1) Soạn sẵn câu tự nhủ kiểu Woodson cho lúc run: tim đập nhanh nhưng tay vẫn cử động được, cứ đánh hết sức cú này. Lưu nó bằng nút ＋ Tạo câu nhắc nhở ở tab Thi đấu, mục Nhắc nhở.\n2) Ngồi ghế thì làm một trong hai việc: chạy ván cùng đối thủ trong đầu như Piazza, hoặc đọc bàn như Finkelstein, xem băng nào nảy, lỗ nào nhận bi. Thở chậm vài nhịp trước khi đứng dậy.\n3) Mỗi khi trong đầu có câu bắt đầu bằng “mong là”, đổi ngay thành một câu chỉ việc: điểm đánh, đường bi cái, nhìn điểm chạm.\n4) Mang sổ nhỏ ghi lời tự nói trong một ngày thi đấu, tối đọc lại xem có câu nào bạn sẽ không bao giờ nói với người khác. (Xem "Áp lực và khoảnh khắc căng".)'},
      {h:'Nguồn', p:'Podcast Cue the Experts, kênh YouTube Bullseye Billiards, người dẫn Jeremiah Gage và Digital Dave. Mốc phút lấy theo phụ đề gốc tiếng Anh; dữ liệu tải về không ghi ngày đăng.\nTập 9, Bob Keller: The Practice Secret That Changes Everything, https://www.youtube.com/watch?v=305MPKbw7VU\nTập 8, Chisolm Woodson: Strategy Beats Talent, https://www.youtube.com/watch?v=GjwDAxtPEH8\nMùa 2 tập 5, Emily Duddy: Why She Trusts Her Routine Over Talent, https://www.youtube.com/watch?v=-G1U1355ahA\nTập 10, Adam King: Breaking Through Your Pool Ceiling, https://www.youtube.com/watch?v=Ds3Hjx9YJGc\nTập 5, Chris McDaniel: The Power of the Chair Game and Other Mental Tricks, https://www.youtube.com/watch?v=J5-1bkIXewA\nTập 7, Tony Piazza: Beating the World’s Best and Building a Thriving Pool Business, https://www.youtube.com/watch?v=veDVD8KIgig\nMùa 3 tập 1, Mark Finkelstein: A Three-Cent Stroke Is a Three-Cent Game, https://www.youtube.com/watch?v=_7j12ahqIxI\nMùa 3 tập 9, Nic Barrow: How to Cue Like a Snooker Pro on a Pool Table, https://www.youtube.com/watch?v=sj8051IgRjw'},
    ]},
  {key:'oth_decide', tag:'Kiến thức khác', title:'Đánh hay phòng thủ: biết tỷ lệ của mình trước khi chọn cú',
    intro:'Bạn đứng trước một cú khó và tự hỏi: công hay thủ? Nhiều người chọn công vì ngại bị coi là chơi hèn, rồi trượt và biếu bàn. Người dẫn chương trình Cue the Experts hỏi gần như mọi khách mời cùng một câu: phải vào bao nhiêu phần trăm mới nên công. Không ai đưa ra một ngưỡng chung. Bài này tổng hợp câu trả lời của Chisolm Woodson, Nic Barrow, Garrett Williams, Chris McDaniel, Mark Finkelstein và Tony Piazza; chúng gặp nhau ở chỗ: con số phải là tỷ lệ thật của chính bạn, câu hỏi đúng là cú này có dẫn tới thắng ván không, và đã chọn thì cam kết.',
    body:[
      {h:'Cú 55% hay cú phòng thủ 98%', p:'Chisolm Woodson, nhiều lần vô địch quốc gia BCA, nói nhiều người đang có ngay trước mặt một cú phòng thủ làm được khoảng 98%, vậy mà vẫn chọn cú tấn công chỉ vào khoảng 55%, vì ngại tự ái khi phải đánh phòng thủ (Chisolm Woodson, Cue the Experts tập 8, phút 26). Ông nhắc mục tiêu cuối cùng là thắng. Ông thích 8 bi chính vì ở đó chiến thuật nặng ký hơn hẳn các trò đánh theo thứ tự bi (phụ đề ghi “a ball”, nhiều khả năng là 8 bi). Vì thế, trước khi hỏi cú kia khó cỡ nào, hãy hỏi bạn đang so nó với phương án nào. (Xem "Đánh thủ".)'},
      {h:'Biết điểm “x trên 10” của từng cú', p:'Nic Barrow, huấn luyện viên snooker người Anh, nói cơ thủ chuyên nghiệp nhìn một cú là nói được cú này 7 trên 10, cú kia 3 trên 10, vì họ đã lặp từng loại cú 50 tới 100 lần (Nic Barrow, Cue the Experts mùa 3 tập 9, phút 55 tới 58). Người chơi câu lạc bộ không tự biết điểm ấy ngay cả với một nửa số cú họ đang đánh, nên không tính được lợi và rủi ro, và chọn công hay thủ sai. Ông lấy ví dụ golf: người mới luôn đánh giá quá cao khả năng gạt bóng vào lỗ từ khoảng cách 8 bộ. Người dẫn chương trình minh hoạ bằng số của chính mình: cú bi cách hai chấm có thể khoảng 65%, cách ba chấm rưỡi khoảng 35%; ghi lại vị trí bi cái dừng cũng cho thấy biên sai số thường rộng hơn người chơi nghĩ. Mark Finkelstein có bài tập để ra đúng con số ấy cho cự ly. (Xem "Bài tiến lùi: tìm cự ly mình còn vào được" trong "Tập cho lên trình: luyện có cấu trúc, đừng chỉ rải bi ra dọn bàn".)'},
      {h:'Kiểm chứng câu “tôi hay vào cú này”', p:'Garrett Williams, huấn luyện viên PBIA ở Santa Fe, có một phản xạ khi học viên nói “cú đó tôi thường vào”: ông dừng ván, dọn bàn, dựng lại đúng cú ấy và cho đánh nhiều lần để xem có thật là thường vào không (Garrett Williams, Cue the Experts tập 6, phút 23). Mục đích là để họ thấy ký ức về vài lần vào rất mạnh, còn hàng nghìn lần trượt thì bị quên, rồi hai bên bàn xem cú đó có đáng đánh hay nên chọn tình huống khác. Ông nói người chơi không được bám vào những hình ảnh mình tự dựng về mình, kiểu “tôi vào được một nửa số cú bắn băng”; bám vào thực tế thì tự tin chắc hơn, vì bạn biết xác suất thật. (Xem "Tự hiệu chỉnh: đo sai số của chính bạn".)'},
      {h:'Câu hỏi đúng không phải là bao nhiêu phần trăm', p:'Người dẫn chương trình hỏi Chris McDaniel nên công khi vào khoảng 55% hay phải tới 75%. Ông không đưa ngưỡng mà đưa cách nghĩ: cú có thể vào và không có thế phòng thủ khoá được thì công; vào rồi có cơ hội thắng ván thì công; còn vào rồi cũng không dẫn tới thắng ván thì né, tức bỏ cú đó để đánh phòng thủ (Chris McDaniel, Cue the Experts tập 5, phút 40). Garrett, khi được một người dẫn chương trình đang dưới 500 Fargo hỏi cùng câu, cũng không đưa số (tập 6, phút 46). Ông dạy học viên làm cho lựa chọn bớt hệ trọng: giải địa phương hay đêm đánh giải là chỗ để phát triển, nên có hôm muốn luyện phòng thủ thì cứ thủ dù chưa tối ưu, có giai đoạn luyện tấn công thì cứ cam kết đánh cú khó. Thứ ông muốn tránh nhất là chọn phòng thủ vì sợ rồi tự bảo mình rằng đó là cú đúng.'},
      {h:'Phòng thủ là phần duy nhất nói được điều gì đó về đối thủ', p:'Garrett có một lập luận lạ: dọn bàn không nói gì về đối thủ, vì họ vẫn có thể là người giỏi nhất thế giới; chỉ một cú phòng thủ mà họ không thoát được mới tương đương một cú đấm, chỉ ra lỗ hổng trong lối chơi của họ (tập 6, phút 25). Với người chơi đánh giải trình thấp, phòng thủ có thể đơn giản là đẩy bi cái về đầu bàn xa; “an toàn” tính theo việc đối thủ của bạn hôm nay có thoát được không, không tính theo việc một cao thủ có thoát được không. Ông thấy nhiều người né phòng thủ dù nó là phần đối đầu trực tiếp nhất, và phòng thủ làm lộ khoảng cách giữa hình ảnh người chơi tự nghĩ về mình với cái đối thủ phô ra trên bàn.'},
      {h:'Phòng thủ phải có đích, “bên kia” không phải là một vị trí', p:'Garrett khuyên đánh phòng thủ một cách chủ động: đi tới chỗ muốn đặt bi cái, nhìn và hỏi hai câu, có cần bi cái dính sát vào bi kia không, và còn bao nhiêu dung sai để thế thủ đủ kín (tập 6, phút 47). Ông nói “gửi bi sang bên kia” không phải là một vị trí. Còn nếu đã quyết tấn công thì cam kết hoàn toàn; trượt thì biết mình đã chấp nhận rủi ro và được phép trượt. Ông kể với học viên và đồng đội rằng mình đã trượt hàng triệu cú và chỉ mong được trượt thêm hàng triệu cú nữa. Cam kết vì thế áp cho cả hai hướng: thủ có đích rõ, công không ngoái lại.'},
      {h:'Định sẵn cú thứ ba là phòng thủ', p:'Woodson nhìn một lượt cơ như một ván cờ vua: có khi ngay khi bắt đầu lượt ông đã định cú thứ ba từ chỗ này sẽ là phòng thủ, nên hai cú trước chỉ là điều bi để tới được cú phòng thủ đó. Cú ấy đảo chiều thế trận, trước đối thủ nắm quyền, giờ ông nắm toàn bộ. Ông cũng nói dọn bàn đòi hỏi chuẩn bị đường bi từ trước, đánh tới đâu tính tới đó là hỏng. Ông thích xem các cơ thủ chuyên nghiệp đánh 8 bi để đối chiếu đường bi của họ với đường ông sẽ chọn; có lần thấy một người được đặt bi khi còn khoảng năm bi mà mở bằng bi ông cho là sai, ông biết tới hai bi cuối họ sẽ kẹt, không biết đưa bi cái về bi 8 thế nào, như một nước cờ sai mà hậu quả tới muộn (tập 8, phút 27). (Xem "Giữ quyền chủ động: phần lớn là tự đánh mất, không phải bị giành".)'},
      {h:'Bài tập: dừng video và đoán cú tiếp theo', p:'Woodson nói tư duy đường bi là cách não ông vận hành và ông không chắc dạy được. Người dẫn chương trình đề nghị một bài tập: xem một trận hay trên mạng, dừng hình khi người chơi đứng trước một bàn mở, tự nói mình sẽ đánh các bi theo thứ tự nào, rồi phát tiếp xem họ có đánh y vậy không; họ đánh bi khác thì dừng lại, hỏi mình sẽ làm gì từ chỗ đó và đoán tiếp (tập 8, phút 30). Woodson đáp ông chưa từng nghĩ tới cách này. Tony Piazza, người đang bình luận các trận phát trực tiếp, nói nhiều người về xem lại trận của mình với phần bình luận của ông rồi nhắn rằng học được nhiều; người dẫn chương trình nhận xét phản hồi về chiến thuật rất hiếm, chỉ có khi ai đó bình luận trận của bạn (Tony Piazza, Cue the Experts tập 7, phút 26).'},
      {h:'Ép đối thủ phải a băng, và môn rèn đổi cú', p:'Piazza kể ở Reno Open khoảng năm 1998 ông bốc thăm gặp Jose Parica, khi đó là số một thế giới, và thắng 9-4 sau một tháng đi đánh khắp nơi, chơi mỗi ngày. Sau trận, theo phụ đề, Parica nói với người xem rằng Tony cứ bắt ông phải a băng, chỉ toàn a băng; phụ đề đoạn này mờ nên chi tiết chưa chắc. Tony nói được đặt bi từ một cao thủ Philippines là chuyện khó, vậy mà trận ấy ông được bốn năm lần. Ông hiện nay mê bộ môn One Pocket, môn mà theo ông 95% ván là đổi cú qua lại với đối thủ, đặt bẫy hoặc ép đối thủ phải ra phơi, rồi mới chạy bi khi có cú vào lỗ của mình; cả ông và người dẫn chương trình đều nói môn này giúp 9 bi, 8 bi và bắn băng vì cú nào cũng gặp trong đó (tập 7, phút 44). Nic Barrow nhìn từ phía snooker: snooker có chiến lược sâu hơn, nhưng 9 bi có phần áp lực hơn vì không có chỗ trốn, bàn snooker luôn có chỗ để thủ, còn ở 9 bi nhiều lúc bạn bị dồn vào thế phải đánh một cú mình không muốn (mùa 3 tập 9, phút 46).'},
      {h:'Bốn việc làm được ngay', p:'1) Chọn năm cú bạn hay gặp nhất trong trận, mỗi cú đánh 10 lần, ghi điểm “x trên 10”. Từ nay gặp cú nào thì so điểm của nó với cú phòng thủ bạn đang có.\n2) Trước cú khó, hỏi câu của McDaniel: vào rồi có dẫn tới thắng ván không. Không thì né.\n3) Đánh phòng thủ thì đứng ở chỗ muốn đặt bi cái trước khi cúi xuống, và tự trả lời: bi cái có cần dính bi không, dung sai còn bao nhiêu.\n4) Mỗi tuần dừng hình một trận trên mạng ba lần, đoán thứ tự bi rồi so với cơ thủ. (Xem "Đánh thủ".)'},
      {h:'Nguồn', p:'Podcast Cue the Experts, kênh YouTube Bullseye Billiards, người dẫn Jeremiah Gage và Digital Dave. Mốc phút lấy theo phụ đề gốc tiếng Anh; dữ liệu tải về không ghi ngày đăng.\nTập 8, Chisolm Woodson: Strategy Beats Talent, https://www.youtube.com/watch?v=GjwDAxtPEH8\nMùa 3 tập 9, Nic Barrow: How to Cue Like a Snooker Pro on a Pool Table, https://www.youtube.com/watch?v=sj8051IgRjw\nTập 6, Garrett Williams: How to Practice Smarter and Finally Play Your Best, https://www.youtube.com/watch?v=ruKEE54x-A8\nTập 5, Chris McDaniel: The Power of the Chair Game and Other Mental Tricks, https://www.youtube.com/watch?v=J5-1bkIXewA\nTập 7, Tony Piazza: Beating the World’s Best and Building a Thriving Pool Business, https://www.youtube.com/watch?v=veDVD8KIgig\nMùa 3 tập 1, Mark Finkelstein: A Three-Cent Stroke Is a Three-Cent Game, https://www.youtube.com/watch?v=_7j12ahqIxI'},
    ]},
  {key:'oth_learn', tag:'Kiến thức khác', title:'Học bi-a và chọn thầy: tìm người dạy giỏi, đừng chỉ tìm người đánh giỏi',
    intro:'Phần lớn người chơi phong trào học bằng cách xem người khác đánh, nghe vài lời mách ở quán, rồi tự mò. Lên nhanh được một đoạn thì chạm trần và không biết vì sao. Podcast Cue the Experts phỏng vấn chủ yếu là huấn luyện viên, nên đây là chủ đề họ nói nhiều nhất về chính nghề của mình. Bài này tổng hợp lời của Chisolm Woodson, Adam King, Randy “Pops” Goettlicher, Chris McDaniel, Mark Finkelstein, Emily Duddy, Garrett Williams, Tony Piazza, Bob Keller, Rob Moreno và Nic Barrow: chọn thầy thế nào, một buổi học tốt trông ra sao, và học xong thì phải làm gì để tiền học không phí.',
    body:[
      {h:'Người đánh giỏi nhất chưa chắc là người dạy giỏi', p:'Chisolm Woodson nói người chơi giỏi nhất ở địa phương chưa chắc dạy tốt; ông so với golf: muốn học thì tìm huấn luyện viên của người giỏi nhất, đừng nhờ chính người đó. Người dẫn chương trình bổ sung bằng một phép tính: trả tiền học có lợi hơn nhiều so với thách đấu người hơn mình 300 điểm Fargo rồi thua 50 đô mỗi set; Woodson nhìn nhận đây là chuyện cái tôi (Chisolm Woodson, Cue the Experts tập 8, phút 32). Người dẫn chương trình cũng kể Chris McDaniel từng hỏi anh mua cây cơ bao nhiêu tiền, rồi nói số tiền đó bỏ vào buổi học có lẽ giúp nhiều hơn mua cơ mới; sau đó một giọng mà phụ đề không rõ là ai nói thêm, tuỳ trình độ, bỏ một nửa tiền thiết bị vào học thường tạo khác biệt lớn hơn bỏ 2.000 đô cho thiết bị mà không bỏ nổi 500 đô cho học (Chris McDaniel, Cue the Experts tập 5, phút 41).'},
      {h:'Tự học thì lên nhanh, chạm trần sớm', p:'Adam King bắt đầu chơi khoảng 15, 16 tuổi, không ai trong nhà chơi, tự học qua các tạp chí bi-a mượn của bạn; ông lên rất nhanh, sau chừng 18 tháng tới hai năm đã vào vòng loại giải quốc gia thiếu niên, rồi chạm trần sớm và không biết cách vượt (Adam King, Cue the Experts tập 10, phút 4). Ông cho rằng chính chỗ kẹt đó giúp ông hiểu cơ chế tiến bộ, nên thành huấn luyện viên. Woodson kể ông tự học trong nhóm bạn chơi vòng quanh bàn mỗi đêm, không có ai giỏi để học theo, nên cánh tay đưa cơ bó lại như cánh gà; chỉ 45 phút một người giỏi trong vùng chỉ về trô, theo và xoáy cũng đã mở mắt cho ông. Sau khi đã là người giỏi nhất thị trấn, ông tới Dallas học một khoá ba ngày, khoá đó đổi cả cách đánh của ông, và ông nói nếu quay lại ông sẽ đi học sớm hơn vì thói quen xấu rất khó bỏ (tập 8, phút 5 và phút 6). Phụ đề ghi tên thầy là “Randy Gwicker”, nhiều khả năng đó là Randy “Pops” Goettlicher, người dạy khoá ba ngày ở Dallas trong tập 11. Lời khuyên cuối của chính Pops là tìm một người được huấn luyện mà bạn tin trước khi cài các thói quen xấu, và cần vài ngày làm việc cùng nhau, 15 phút hay một ngày thì không sửa được (Pops Goettlicher, Cue the Experts tập 11, phút 60).'},
      {h:'Một buổi học tốt trông thế nào', p:'Mark Finkelstein mở buổi đầu bằng việc hỏi học viên muốn gì, đi đường dài hay chỉ một lần, rồi thả vài bi cho họ chơi, nhìn quy trình, cú vung, có quá nhanh không, có đứng yên không, và ghi một danh sách việc cần sửa (Mark Finkelstein, Cue the Experts mùa 3 tập 1, phút 35). Theo ông phần “ma thuật” là chọn sửa cái nào trước, tư thế, cầu tay, cú vung hay mắt, tuỳ học viên chịu được tới đâu, và làm trước những việc cho thấy tiến bộ nhanh rồi mới vào phần khó, gây bực. Emily Duddy quay video học viên từ phía sau và từ bên hông; có người cô chỉ sửa vài điểm, có người cô dựng lại hẳn từ cách đứng, cách bước vào cú tới mẫu nhìn. Cô khuyên dù chỉ một buổi một tháng, người dạy vẫn thấy những chi tiết nhỏ bạn không tự nhìn ra (Emily Duddy, Cue the Experts mùa 2 tập 5, phút 23 tới 25). Adam King thì đặt bi cái cách bi mục tiêu khoảng bốn chấm rồi xem học viên làm được gì; từ xa mà không làm được gì thì chưa cần biết họ đánh gần ra sao, vì đang có lỗ hổng lớn (tập 10, phút 28). Tony Piazza nói ông chỉ thấy mình dạy hiệu quả khi soạn chương trình buổi học ra giấy, và chê kiểu dạy chỉ đặt bi cho học viên đánh là làm “người nhặt bi” (Tony Piazza, Cue the Experts tập 7, phút 28).'},
      {h:'Một giờ học, ít nhất mười giờ tập', p:'McDaniel nói buổi học không tự sửa được trò chơi của bạn, cái quyết định là bạn áp dụng thế nào; mức tối thiểu ông nêu là 10 giờ tập cho mỗi giờ học (tập 5, phút 43). Ông cũng dặn trước: học có thể làm bạn đánh tệ đi lúc đầu vì đang đổi một thứ gì đó, lùi một bậc để lên hai bậc, và phải thật sự muốn. Người dẫn chương trình hỏi có phải đôi khi phải gỡ bỏ thói quen đã ăn sâu rồi mới dạy lại được không; McDaniel xác nhận đó là chuyện thật. Pops kể một học viên từ Chicago ghi danh khoá ba ngày, học liền tám giờ ngày đầu, sáng hôm sau không tới mà bay về nhà vì muốn luyện ngay những gì vừa học, rồi mới quay lại học nốt (tập 11, phút 25). Garrett Williams nói thành tựu lớn nhất của ông là những học viên đứng ở mức kỹ năng 2 của liên đoàn APA suốt một thập kỷ, sau một hai buổi lên mức 4 hoặc 5. Họ từng nghĩ lỗi là ở mình, trong khi chỉ là chưa ai nói rõ cho họ (Garrett Williams, Cue the Experts tập 6, phút 17).'},
      {h:'Khoa học và nghệ thuật: bắt chước ai, và khi nào thì đừng', p:'Adam King chia việc học làm hai phần (tập 10, phút 25). Phần khoa học là thứ học được từ sách, video: chân đặt đâu để người không vướng, nắm cơ ra sao, cầu tay dài bao nhiêu. Phần nghệ thuật là cách riêng của mỗi người diễn giải nơi và cách đánh bi cái, vì gân, dây chằng, chiều cao, bề rộng vai mỗi người khác nhau, nên không ai nói thay được bạn phải làm gì; để giỏi thật thì cần cả hai. Pops cảnh báo về lối học cũ là bắt chước người giỏi nhất quán: cách đó chỉ chạy khi người mẫu cùng kiểu nghĩ với bạn, phân tích hay sáng tạo, và cùng nhịp; ông là người nhịp “một, hai”, còn nhiều học viên là “một, hai, ba” (tập 11, phút 47). Tony Piazza lại là ví dụ bắt chước thành công: thời chưa có video trên mạng, ông xuống quán bi-a xem người giỏi nhất bang, chép đúng cầu tay và cú đánh của người đó, cả cách đặt cằm lên cơ, rồi mới ghép thế đứng của mình (tập 7, phút 9). Vì thế chép phần khoa học thì an toàn, còn chép nhịp và kiểu nghĩ của người khác thì phải thử xem có hợp mình không.'},
      {h:'Học quá nhiều hệ thống khi nền chưa vững', p:'Duddy tập với thầy đầu tiên Stu Matano khoảng ba năm, sáu giờ mỗi tuần. Một bài của thầy: bày bàn 9 bi, cô nói những cú mình thấy, thầy chỉ ra ba cú cô không thấy hoặc không cân nhắc, rồi hai bên cùng đánh thử. Cô học từ thầy cả hệ thống bắn băng và đường bi, nhưng kể rằng đầu cô đầy toán và hệ thống trong khi nền tảng chưa đủ tốt, nên vướng khi áp dụng; thầy thứ hai giúp cô đưa kiến thức đó về đúng nhịp của mình và dựng quy trình trước cú (mùa 2 tập 5, phút 19 tới 20). Pops kể lúc đã có danh hiệu quốc gia, ông được chỉ hệ ngắm CTE, từ tâm tới mép, và mất hai tuần chỉ để hiểu lại ghi chú của chính mình, hai tuần nữa mới bắt đầu cài được vì thói quen cũ ăn sâu; nay ông dạy được bảy hệ ngắm vì mỗi học viên hợp một hệ khác (tập 11, phút 42). Nic Barrow đưa ra thứ tự ưu tiên: người mới cần kỹ thuật lặp lại được, giỏi hơn thì tới ghi bi, rồi kiểm soát bi cái, rồi tập trung. Ông dùng hình hai kim tự tháp đối xứng: kỹ thuật đáy rộng, càng lên cao càng ít vì đã tự động; tâm lý thì ngược lại, ban đầu chưa cần mấy, kỹ thuật càng tự động thì càng cần nhiều (Nic Barrow, Cue the Experts mùa 3 tập 9, phút 41 tới 43). Hỏi kỹ thuật hay quyết định quan trọng hơn, Moreno chọn kỹ thuật: nếu quyết định đầu tiên của bạn không phải là nâng nền tảng thì bạn đã quyết sai ngay từ đầu; người dẫn chương trình nhận xét hầu hết khách trước đó chọn quyết định (mùa 3 tập 5, phút 30). Woodson nằm ở phe ấy: cú đánh lặp lại được là nền, nhưng thứ nâng trình nhiều nhất là chú tâm vào mặt tinh thần và chiến thuật, dù phụ đề đoạn này không phân vai rõ (tập 8, phút 25 tới 29). (Xem "Ngưỡng đủ tốt: thôi chỉnh kỹ thuật liên tục".)'},
      {h:'Thử một lời khuyên bằng câu hỏi “vì sao”', p:'Nic nêu vài giáo điều ở snooker, như phải đứng vuông góc với đường ngắm hay phải có bốn điểm chạm: tay cầu, tay cầm, cằm và ngực chạm cơ. Thực tế nhiều người chơi không để cơ chạm ngực, và chính ông thấy cơ cọ ngực làm chật chỗ cho cú vung. Cách ông thử một lời khuyên là hỏi “vì sao điều đó giúp” nhiều lần liên tiếp; người nói giáo điều thường phản ứng phòng thủ, nổi cáu hoặc đổi chủ đề, vì giáo điều không chịu nổi việc bị hỏi (mùa 3 tập 9, phút 30). Woodson kể một người ở quán bảo cứ nhắm vào chấm sáng của đèn trên bi là vào lỗ. Ông đặt bi mục tiêu đúng chỗ chấm sáng, đặt bi cái ở giữa hai lỗ giữa bàn, rồi hỏi một chấm sáng thì làm sao biết bi đi vào góc trái hay góc phải; người kia không trả lời được và bỏ đi (tập 8, phút 39 tới 41). Adam King cũng nói nhiều video ngắn trên mạng xã hội chứa lời khuyên sai hoàn toàn, từ người chưa từng thắng nổi một giải địa phương (tập 10, phút 34).'},
      {h:'Hạ thần tượng xuống ngang mình', p:'Bob Keller nói muốn chơi hay nhất thì phải “đẩy thần tượng khỏi bệ”: bạn dựng trong đầu một cái bệ cho Efren Reyes hay Joshua Filler nên với không tới. Ông tự nhắc họ cũng là người, đã có lúc chưa biết chơi và đã luyện mà giỏi lên. Thấy thần tượng đánh một cú đẹp, đừng chỉ khen rồi để họ thành người trên bìa tạp chí; về nhà xếp lại đúng cú đó và tập tới khi làm được. Bản thân ông từng ngồi xem Danny Medina thắng giải, và khoảng 12 năm sau mới thắng được Medina trong một giải 10 bi (Bob Keller, Cue the Experts tập 9, phút 27 tới 28). Duddy kể ở giải WPBA đầu tiên, thắng Liz Ford xong thì cô gặp Vivian Villarreal, người cô ngưỡng mộ, cô như con nai đứng trước đèn xe và thua; nhiều năm sau cô vẫn thua Vivian ở một trận quyết định, nhưng tự hào vì lúc đó cô thấy nền tảng của mình đã không thua Vivian, điều trước kia chưa từng hiện ra trong đầu cô khi nhìn các ngôi sao (mùa 2 tập 5, phút 75).'},
      {h:'Đừng làm cá lớn trong ao nhỏ', p:'Keller gọi đây là lời khuyên lớn nhất ông muốn gửi cho mình năm 30 tuổi. Ông chỉ đánh các giải quanh Denver; chơi mãi với cùng những người đó mỗi tuần thì bạn học được cách thắng riêng từng người ấy, sang giải khác gặp người lạ thì không có sẵn cách thắng nên phải tự xoay (tập 9, phút 35 tới 36). Woodson kể trở ngại lớn nhất của ông là khi thành người giỏi nhất ở thị trấn Vail, không ai thách thức, không cần chơi hay hơn vẫn thắng giải nhỏ, và ông dừng tiến bộ. Ông xuống Denver càng nhiều càng tốt, ngủ nhờ ghế nhà bạn, đánh các giải 10 đô mỗi tối, rồi dọn hẳn xuống đó; ở Denver giải nào cũng có người hơn ông (tập 8, phút 12 tới 14). Piazza chốt lời khuyên cuối của ông theo cùng hướng: ra quán bi-a địa phương đánh với nhiều người khác nhau, nhất là người giỏi hơn, chú ý họ làm gì, ghi chú, rồi sau trận về dựng lại những cú đã thấy để học đường điều bi đó và đem vào trận sau (tập 7, phút 55).'},
      {h:'Học tiếp sau khi tưởng đã biết hết', p:'Rob Moreno kể Buddy Hall dặn ông từ sớm: giữ mình, tránh ma tuý và rượu, tập trung vào lối chơi của mình, để ý mọi chi tiết thì sẽ rất giỏi. Ông thêm một câu ai đó từng nói với ông: thứ đưa bạn lên tầm tiếp theo là những gì học được sau khi đã tưởng mình biết hết, và vì thế ông vẫn đi nhiều khoá học (Rob Moreno, Cue the Experts mùa 3 tập 5, phút 10). Keller tự nhắc bằng câu “bạn không biết điều mình không biết”, và mô tả đường cong: người mới tiến rất nhanh, càng giỏi thì càng tốn nhiều công cho một bước tiến nhỏ hơn (tập 9, phút 59). Cách giữ cho việc học không trôi đi, các khách mời đều nói tới giấy bút: McDaniel tự học bằng nhật ký, đọc sách, lập bảng tính nội dung đã học và đặt mục tiêu (tập 5, phút 7); Moreno ghi sau mỗi giải mình làm tốt gì, lúc đó thấy khoẻ hay mệt, có đói không; Garrett đọc đủ loại sách bi-a vì cách người khác tả cùng một vấn đề từ góc khác đôi khi làm cú đánh sáng ra (tập 6, phút 22).'},
      {h:'Bốn việc làm được ngay', p:'1) Lấy số tiền bạn định chi cho món đồ bi-a sắp mua, chia đôi, nửa dành cho vài buổi học với một huấn luyện viên có chương trình rõ ràng.\n2) Học xong một buổi thì chặn sẵn lịch 10 giờ tập cho đúng nội dung buổi đó trước buổi học kế, và chấp nhận vài tuần đầu có thể đánh tệ hơn.\n3) Nghe một lời khuyên mới ở quán hay trên mạng, hỏi “vì sao nó giúp” ít nhất ba lần, rồi dựng thế bi để thử như Woodson trước khi tin.\n4) Mỗi tháng đi một giải ở chỗ bạn chưa từng đánh, gặp người chưa biết, và ghi lại một cú của người giỏi hơn để về dựng lại. (Xem "Tập cho lên trình: luyện có cấu trúc, đừng chỉ rải bi ra dọn bàn".)'},
      {h:'Nguồn', p:'Podcast Cue the Experts, kênh YouTube Bullseye Billiards, người dẫn Jeremiah Gage và Digital Dave. Mốc phút lấy theo phụ đề gốc tiếng Anh; dữ liệu tải về không ghi ngày đăng.\nTập 8, Chisolm Woodson: Strategy Beats Talent, https://www.youtube.com/watch?v=GjwDAxtPEH8\nTập 10, Adam King: Breaking Through Your Pool Ceiling, https://www.youtube.com/watch?v=Ds3Hjx9YJGc\nTập 11, Randy “Pops” Goettlicher: 60 Years of Pool Secrets Revealed, https://www.youtube.com/watch?v=WI93vD_r-04\nTập 5, Chris McDaniel: The Power of the Chair Game and Other Mental Tricks, https://www.youtube.com/watch?v=J5-1bkIXewA\nMùa 3 tập 1, Mark Finkelstein: A Three-Cent Stroke Is a Three-Cent Game, https://www.youtube.com/watch?v=_7j12ahqIxI\nMùa 2 tập 5, Emily Duddy: Why She Trusts Her Routine Over Talent, https://www.youtube.com/watch?v=-G1U1355ahA\nTập 6, Garrett Williams: How to Practice Smarter and Finally Play Your Best, https://www.youtube.com/watch?v=ruKEE54x-A8\nTập 7, Tony Piazza: Beating the World’s Best and Building a Thriving Pool Business, https://www.youtube.com/watch?v=veDVD8KIgig\nTập 9, Bob Keller: The Practice Secret That Changes Everything, https://www.youtube.com/watch?v=305MPKbw7VU\nMùa 3 tập 5, Rob Moreno: The Marine Who Taught Okinawa to Play Pool, https://www.youtube.com/watch?v=Iyozie-X68E\nMùa 3 tập 9, Nic Barrow: How to Cue Like a Snooker Pro on a Pool Table, https://www.youtube.com/watch?v=sj8051IgRjw'},
    ]},
  {key:'oth_tour', tag:'Kiến thức khác', title:'Đi giải: chuẩn bị cho một ngày đứng bàn mười mấy tiếng',
    intro:'Giải phong trào thường kéo từ sáng tới khuya: ngồi chờ lịch, đánh trên bàn lạ, ăn đồ quán, rồi tới trận quan trọng nhất thì người đã cạn. Trình của bạn không đổi, nhưng phần trình dùng được thì tụt dần theo giờ. Bài này tổng hợp lời của các khách mời podcast Cue the Experts về phần ngoài cú đánh của một ngày giải: Emily Duddy, Garrett Williams, Rob Moreno, Chisolm Woodson, Adam King, Pops Goettlicher và Tony Piazza. Phần cuối là vài chuyện nghề cho ai muốn làm giải, mở quán hay sống bằng bi-a.',
    body:[
      {h:'Ăn gì, ăn lúc nào', p:'Emily Duddy không ăn trong hai giờ trước một trận lớn; cô nói tiêu hoá tốn khoảng 10% năng lượng cơ thể, đây là con số của cô, phụ đề không kèm nguồn. Đánh sáu bảy giờ liền, cô giữ đường huyết bằng đồ ăn nhẹ giàu đạm, thứ cô coi như cứu tinh là bột nước hầm xương pha nước nóng. Cô tránh bánh mì và tinh bột lúc thi đấu vì thấy uể oải, và kiêng rượu trong suốt giải vì càng lớn tuổi càng thấy rõ tác hại (Emily Duddy, Cue the Experts mùa 2 tập 5, phút 57). Người dẫn chương trình nêu vấn đề: ở quán bi-a 8 tới 10 tiếng mà thực đơn chỉ có đồ ăn quán bar. Garrett Williams dặn học viên mang ba lô có chuối, thanh ngũ cốc, gói bột thể thao để pha vào chai nước mua ở quầy; muốn thắng thì phải cho mình mọi cơ hội, nếu đã coi bi-a là thể thao (Garrett Williams, Cue the Experts tập 6, phút 33). Người dẫn chương trình kể thêm nhiều người uống bia từ 11 giờ sáng và ăn đồ béo, rồi tụt đường huyết và tụt cả đầu óc; anh nhắc quán bi-a thường không cho mang đồ ăn ngoài, nên để sẵn trong xe. Trong cùng đoạn có kể một trận Jayson Shaw thấy đường huyết tụt thì lấy chuối trong túi cơ ra ăn. (Xem "Giữ sức khi đánh giải cả ngày".)'},
      {h:'Sức bền: giải lớn là bài kiểm tra thể lực', p:'Rob Moreno nói giải lớn chơi 12 tiếng một ngày, bốn ngày liền; thiếu ngủ và thể trạng kém thì sức bền không theo kịp đối thủ (Rob Moreno, Cue the Experts mùa 3 tập 5, phút 44). Người dẫn chương trình bổ sung: đứng khoảng 18 tiếng một ngày thì phải uống rất nhiều nước, và ai quen mặc áo nỉ có mũ ở bàn phụ sẽ không giữ được thói quen ấy dưới đèn của bàn truyền hình; cởi áo rồi vẫn đổ mồ hôi và khát, áp lực tăng theo từng vòng. Moreno cho biết các hiệp hội huấn luyện ở Đức và Slovenia buộc giảng viên phải có kiến thức về dinh dưỡng, uống nước, sức khoẻ tâm thần và tập trung. Chisolm Woodson và người dẫn chương trình kể ở giải quốc gia có ngày đánh tới 14 tiếng, như một con rô bốt hết pin vẫn chạy, và làm được là nhờ lặp lại các bước quen (Chisolm Woodson, Cue the Experts tập 8, phút 53). Duddy kể hồi 24, 25 tuổi cô tăng khoảng 30 pound, quy đổi chừng 13,6 kg, vì ca làm 12 tiếng ăn uống bừa, rồi kéo lại bằng tập tim mạch tại nhà lúc sáng sớm ba bốn buổi một tuần; cô nói không lấy lại thể lực thì khó qua vòng loại tour năm 2010 (mùa 2 tập 5, phút 61 tới 62). Tony Piazza còn kể một lời khuyên ông coi là kỳ lạ nhất, do một nhà vô địch đưa ra: giữa trận thấy mệt hay đuối thì ra ngoài chạy nước rút hết sức 50 yard rồi đi bộ về, để tim đập lên và cơ thể biết đã tới lúc thi đấu; Tony không xác nhận cách này có hiệu quả (Tony Piazza, Cue the Experts tập 7, phút 7).'},
      {h:'Thói quen trước trận để chỗ lạ thành nhà mình', p:'Garrett kể Mike Tyson trước mỗi trận luôn làm cùng một chuỗi việc, trong đó có ăn một thanh Snickers, đơn thuần là thói quen nạp đường và chút đạm; bước vào võ đài với Tyson như bước vào phòng khách nhà mình, còn đối thủ thì đang ở nhà Tyson (tập 6, phút 34). Áp vào bi-a, ông kể những thứ nên có: ly nước cạnh bàn, cuốn sổ để ghi điều cần sửa sau, ăn trước trận cho sớm, đừng vì sợ nặng bụng mà chờ muộn, một chút không khí ngoài trời; hôm trước ngủ sớm, sáng ăn sáng, đi dạo ra ngoài quán bi-a cho giãn chân. Câu của ông: nếu thi đấu nghiêm túc thì làm như một môn thể thao nghiêm túc. Pops Goettlicher kể quy trình trước trận của ông bắt đầu từ đi vệ sinh, rửa tay, thiền, cất ví, rồi trong trận giữ thao tác như vậy để tập trung tối đa (Pops Goettlicher, Cue the Experts tập 11, phút 35). Duddy thêm một thói quen buổi sáng: đi bộ 15 phút trước giải (mùa 2 tập 5, phút 60). (Xem "Chuẩn bị tâm lý trước trận".)'},
      {h:'Năm sáu cú khởi động để đo bàn, đừng tập lại cú vừa trượt', p:'Garrett thấy nhiều cơ thủ chuyên nghiệp khởi động không hiệu quả: phá một ván, trượt một cú rồi thử lại ba bốn lần ngay đó, trong khi đó không phải lúc học cú đó. Ông đang làm một chuỗi khoảng năm sáu cú chuẩn để đo bàn: bàn chạy nhanh hay chậm, bi cái còn chạy được bao nhiêu sau khi chạm bi, cảm giác băng, đường điều bi ba băng, hai băng và băng ngang bàn. Vì đã quá quen chuỗi cú ấy, ông đánh nó trước mỗi trận là đọc được bàn. Người dẫn chương trình nói thêm nên định sẵn việc gì làm trong 5, 15 hay 30 phút khởi động. Adam King giải thích vì sao cơ thủ giỏi có khi đánh tệ ở vòng sau của giải lớn: vừa phải xử lý adrenaline, vừa gặp một bàn lạ, khô, trơn, cách xếp bi khác, sau cả giải đánh trên các bàn phụ (Adam King, Cue the Experts tập 10, phút 14). Garrett còn nhắc nỉ làm bằng len, kéo căng rồi ghim bên dưới; trời ẩm thì len hút ẩm và chùng đi, băng chạy khác hẳn trên một bàn quen. Ông kể một giai thoại, tự nói có thể chỉ là giai thoại, về một cơ thủ đặt cược một cú bắn băng năm băng rồi mở cửa cạnh bàn chờ năm phút cho độ ẩm phòng đổi (tập 6, phút 28). Moreno kể ở châu Á người ta lau bi bằng chất làm bóng lốp xe gốc silicone vì khí hậu ẩm, không có lớp đó thì bi chạy khác bi ở Mỹ (mùa 3 tập 5, phút 29). (Xem "Nỉ, độ ẩm và tốc độ bàn: bàn hôm nay khác bàn hôm qua".)'},
      {h:'Giữ năng lượng xã hội: người thân ngồi ngoài tầm mắt', p:'Duddy nói chỉ riêng chuyện nói nhiều trong giải, với tài xế, ở quán cà phê, cũng đã hao năng lượng. Cô chọn bạn cùng phòng có thói quen giống mình, như Jen Betta ở cùng cô khoảng 10 năm. Cô dặn chồng chỉ ngồi khu khán đài ở rìa tầm nhìn, vì người thân ngồi sát sẽ tác động tới mình; cô kể có lần vợ một đồng đội ngồi vào chỗ gần, anh ta không vào nổi bi nào. Với người hâm mộ, có lúc cô ký tặng trước trận như một lựa chọn có ý thức, nhưng thường để các trận thách đấu sang sau giải và về phòng nghỉ cho đủ sức (mùa 2 tập 5, phút 64). Vì thế, ngoài giờ đứng bàn, sức của bạn còn bị rút bởi những cuộc trò chuyện trông rất vô hại. (Xem "Tập trung khi có người xem".)'},
      {h:'Nhánh thắng hay nhánh thua, và vì sao giải nhỏ cũng đáng thắng', p:'Ở giải loại kép, người dẫn chương trình nêu một nghịch lý: lên nhánh thắng được nghỉ, nhưng có thể ngồi chờ vài tiếng mà không thi đấu, trong khi đi từ nhánh thua thì liên tục được chơi nên giữ nhịp và cảm giác cơ (tập 8, phút 53). Woodson vẫn thích nhánh thắng và nói đi lên từ nhánh thua rất khó vì cơ hội vô địch thấp. Adam King kể khi các bạn trẻ chê giải địa phương chỉ trả khoảng 68 tới 100 đô, ông đáp rằng học được cách thắng ở đó đáng giá hàng nghìn đô về sau: người ta cần thấy bạn thắng thì mới có nhà tài trợ và người đỡ đầu, và thắng nhiều giải nhỏ giúp bạn tự coi mình là người biết thắng, như võ sĩ đấu nhiều trận dễ trước trận lớn (tập 10, phút 15). Woodson kể lần đầu đi giải BCA ở Las Vegas khoảng năm 1997, hạng mở có khoảng 2.000 người; ông thắng hai trận đầu, thua hai trận sau, nhưng hai trận thắng đã đủ vào hạng có thưởng nên lấy lại tiền lệ phí cộng 20 đô, và từ đó năm nào cũng đi. Ông nói nhiều người đi hằng năm mà chưa có cúp, vì vào được top ba cần nhiều thứ thuận lợi ngoài việc chơi hay (tập 8, phút 8 tới 9).'},
      {h:'Đánh đội: hợp nhau quan trọng hơn tài năng', p:'Woodson kể nhiều đội ông tham gia, trên giấy yếu hơn khoảng 80% số đội khác, vẫn vào tới hạng ba; còn một đội toàn tay rất mạnh mà không hợp nhau thì thua thảm (tập 8, phút 17 tới 18). Ông cho rằng cả đội phải cùng một nhịp tinh thần, tới mức thấy cùng những chuyện buồn cười và chịu ngồi với nhau ngoài bàn. Người dẫn chương trình đồng ý: ở trình cao, tài năng không quan trọng bằng việc đứng sau lưng nhau. Pops Goettlicher, người cùng vợ là Karen đưa thể thức Scotch Doubles, hai người một đội đánh luân phiên từng cú, vào dòng chính của bi-a, kể cách ông điều bi cho đồng đội: vợ ông đánh thẳng rất chắc nhưng khó đưa bi cái đi xa ba bốn chấm, nên ông cố để lại cho bà những cú không đòi bi cái phải chạy xa (tập 11, phút 22). Ở thể thức này người yếu hơn cũng phải đánh tốt thì đội mới thắng, nên cả hai buộc phải cùng tiến bộ.'},
      {h:'Nếu muốn sống bằng bi-a: chuyện nghề từ ba khách mời', p:'Duddy nói cơ thủ chuyên nghiệp không thể sống bằng tiền thưởng vì không đủ mà chi phí cao. Cô ghép nhiều nguồn: cửa hàng, mạng xã hội, tài trợ, sự kiện, giải APA, gặp gỡ người hâm mộ, dạy riêng và lớp nhóm, và nói nhờ vậy cô đang kiếm nhiều hơn bao giờ hết. Lớp nhóm của cô mở ở nhà mỗi tháng một lần, sáu bảy người, 50 đô một người cho hai giờ: giới thiệu, quy trình trước cú, nền tảng, rồi một trận ba đấu ba, quà là găng và phấn; sau một năm nhóm có 30 phụ nữ và buổi nào cũng hết chỗ. Để có lịch đi giải, cô bỏ việc nhà hàng sang làm tiệc lưu động, ca 12 tiếng ba bốn ngày một tuần, tự xếp được lịch và giữ cách làm ấy khoảng 15 năm (mùa 2 tập 5, phút 52). Moreno, người từng viết kế hoạch kinh doanh cho 21 quán bi-a ở Okinawa cùng tổ chức giải, hay dẫn chủ quán ra đứng ở cửa trước và hỏi những toà nhà xung quanh biết gì về quán mình; ở giải 9 bi triệu đô tại Tokyo ông đi quanh các cửa hàng tiện lợi gần đó mà không thấy một tờ rơi nào (mùa 3 tập 5, phút 9 và phút 48). Piazza kể trước khi chốt thuê mặt bằng mở quán ở Aurora, ông và đối tác ngồi giữa căn phòng trống ba bốn lần để hình dung; dốc hết tiền nên đợt COVID suýt làm quán sập, và bài học ông nêu là vây quanh mình bằng những người giỏi hơn mình (tập 7, phút 19).'},
      {h:'Bốn việc làm được ngay', p:'1) Soạn sẵn ba lô đi giải: nước, gói điện giải hoặc bột thể thao, chuối, đồ ăn nhẹ giàu đạm. Ăn bữa chính trước trận đủ sớm để không phải đánh lúc no.\n2) Chọn năm sáu cú chuẩn bạn đã quá quen, gồm một cú đứng, một cú theo dài, một đường điều bi hai băng, ba băng, và đánh đúng chuỗi đó mỗi lần khởi động ở bàn lạ.\n3) Viết quy trình trước trận năm bước, từ đi vệ sinh tới đặt ly nước cạnh bàn, và làm y vậy ở mọi giải để chỗ nào cũng thành nhà mình.\n4) Đi cùng người thân thì xếp chỗ cho họ ở rìa tầm nhìn, và hạn chế trò chuyện giữa hai trận. (Xem "Ăn uống khi đi giải xa nhà".)'},
      {h:'Nguồn', p:'Podcast Cue the Experts, kênh YouTube Bullseye Billiards, người dẫn Jeremiah Gage và Digital Dave. Mốc phút lấy theo phụ đề gốc tiếng Anh; dữ liệu tải về không ghi ngày đăng.\nMùa 2 tập 5, Emily Duddy: Why She Trusts Her Routine Over Talent, https://www.youtube.com/watch?v=-G1U1355ahA\nTập 6, Garrett Williams: How to Practice Smarter and Finally Play Your Best, https://www.youtube.com/watch?v=ruKEE54x-A8\nMùa 3 tập 5, Rob Moreno: The Marine Who Taught Okinawa to Play Pool, https://www.youtube.com/watch?v=Iyozie-X68E\nTập 8, Chisolm Woodson: Strategy Beats Talent, https://www.youtube.com/watch?v=GjwDAxtPEH8\nTập 10, Adam King: Breaking Through Your Pool Ceiling, https://www.youtube.com/watch?v=Ds3Hjx9YJGc\nTập 11, Randy “Pops” Goettlicher: 60 Years of Pool Secrets Revealed, https://www.youtube.com/watch?v=WI93vD_r-04\nTập 7, Tony Piazza: Beating the World’s Best and Building a Thriving Pool Business, https://www.youtube.com/watch?v=veDVD8KIgig'},
    ]},
  {key:'oth_v_choke_easy', tag:'Kiến thức khác', title:'Trượt cú dễ lúc căng: nhận ra mình nghẹn tay kiểu nào rồi chọn đúng cách gỡ',
    intro:'Cú bi gần như thẳng, lúc tập vào gần hết, nhưng tới ván quyết định thì bi lại nảy khỏi miệng lỗ. Nhiều người chơi phong trào đổ cho mình yếu bóng vía, rồi chỉ biết tự nhủ cố lên ở cú sau. Bài này rút từ video “Why You Choke Easy Shots Under Pressure” dài gần 12 phút của kênh Bullseye Billiards, do người dẫn kênh tự nói. Ý chính của người dẫn: nghẹn tay (choking) xảy ra theo hai kiểu khác nhau, và mỗi kiểu cần một nhóm cách gỡ riêng.',
    body:[
      {h:'Cơ thể tưởng mình đang gặp nguy', p:'Theo người dẫn, khi trận căng, hệ thần kinh không phân biệt được một cú bi quan trọng với một mối đe doạ thật, nên chuẩn bị cho những động tác lớn như đánh nhau hay bỏ chạy: cơ căng lên, tim đập nhanh, hơi thở nông đi (người dẫn, phút 0:34). Theo người dẫn, nghẹn tay là một phản ứng đoán trước được, không liên quan tới tính cách (phút 1:34). Từ đó, tự trách mình yếu bóng vía không gỡ được gì, vì thứ cần xử lý là một phản ứng của cơ thể.'},
      {h:'Hai kiểu nghẹn tay, hai cách gỡ khác nhau', p:'Người dẫn tách nghẹn tay làm hai kiểu (phút 0:56). Kiểu thứ nhất là tự kiểm soát động tác (explicit monitoring): bạn bắt đầu điều khiển có ý thức những động tác lẽ ra đã tự động: đang tin cú vung (stroke) của mình thì đột nhiên nghĩ tới khuỷu tay, tay cầm, đoạn đưa cơ. Kiểu thứ hai là phân tâm (distraction): đầu bạn rời hẳn khỏi cú đánh để nghĩ về hậu quả, kiểu lỡ trượt thì sao, mọi người đang nhìn, không được hỏng cú này. Hai kiểu cho cùng một kết quả là trượt cú bình thường vẫn vào, nhưng theo người dẫn mỗi kiểu cần cách gỡ khác (phút 1:20). Năm cách dưới đây được người dẫn gắn với từng kiểu.'},
      {h:'Cách 1: một hơi thở 4-2-6 trước khi cúi xuống', p:'Người dẫn ví hai nhánh thần kinh giao cảm và phó giao cảm như chân ga và chân phanh luôn chạy cùng nhau: lúc áp lực, chân ga bị đạp mạnh; thở sâu không tắt được ga mà đạp phanh mạnh hơn để kéo cân bằng về (phút 1:55). Cách người dẫn làm: lúc còn đứng xem trước và hình dung cú đánh, chưa cúi xuống, hít vào bằng mũi 4 giây, giữ 2 giây, rồi thở ra chậm bằng miệng 6 giây (phút 2:20). Người dẫn nói nhịp thở ra dài hơn là chỗ mấu chốt. Mục tiêu là kéo mình về trạng thái đủ để thực hiện cú, dù áp lực vẫn còn. Người dẫn xếp hơi thở và thiền vào nhóm gỡ kiểu phân tâm (phút 10:54). (Xem "Hơi thở và điều tiết hưng phấn".)'},
      {h:'Cách 2: đặt chú ý ở phía trước bi cái', p:'Lúc đánh dưới áp lực, người dẫn bảo dồn chú ý vào chỗ các viên bi sẽ đi và chuyện đang xảy ra trên bàn, việc cuối cùng nên làm là nghĩ về kỹ thuật (phút 2:53). Lúc tập và học kỹ thuật mới thì nghĩ về động tác là bình thường, nhưng lúc có áp lực, cú vung phải chạy tự động. Người dẫn dẫn lại nghiên cứu về học vận động: chú ý vào kết quả bên ngoài cho thành tích tốt hơn chú ý vào cơ chế bên trong cơ thể, và đây là cách chặn thẳng kiểu tự kiểm soát động tác (phút 3:08). Trên thực tế, lúc chuẩn bị, bạn nghĩ tới bi mục tiêu tìm vào lỗ, hình dung bi cái chạy tới điểm đến, thấy cả cú diễn ra trọn vẹn; không nghĩ tới chuyện giữ khuỷu tay thẳng hay đưa cơ. Người dẫn coi việc bắt gặp mình đang nghĩ về kỹ thuật ở cú căng là tín hiệu đỏ, và khi đó kéo chú ý về lại kết quả bên ngoài (phút 3:39).'},
      {h:'Cách 3: quy trình vào cú bốn bước, chốt bằng ánh mắt yên', p:'Hai cách trên dùng ngay tại chỗ; về lâu dài, người dẫn cho rằng hiệu quả hơn là có một quy trình vào cú đơn giản, lặp lại được, giữ cùng một khung dù tập một mình hay đánh có tiền, chỉ nhịp nhanh chậm có thể đổi theo tình huống (phút 4:10). Bốn bước người dẫn nêu: 1) lập kế hoạch và cam kết với cú; 2) xem trước và hình dung các viên bi chạy thế nào; 3) vào tư thế, chuẩn bị vung; 4) giữ mắt khoá yên vào điểm ngắm (aim) trước khi bắn (phút 4:36). Bước cuối dựa trên hiệu ứng ánh mắt yên (quiet eye): theo nghiên cứu người dẫn dẫn lại, người giỏi ở nhiều nghề cần độ chính xác, kể cả cơ thủ, giữ ánh nhìn ổn định vào mục tiêu ngay trước khi thực hiện; ánh mắt yên giúp lọc bỏ đám đông, hậu quả và những ý nghĩ nghi ngờ, còn người bỏ qua khoảng ấy để đánh vội thì dễ nghẹn hơn nhiều (phút 4:58). Người dẫn kể mới thêm vào quy trình của mình một nhịp dán mắt vào điểm ngắm vài giây trước khi bắn, việc này buộc mình chậm lại, tin đường ngắm và chắc mình đã thấy đúng hình cú, và người dẫn thấy khác rõ ở khả năng thực hiện lúc căng (phút 5:33). Theo người dẫn, quy trình gỡ được cả hai kiểu: khung cố định không cho đầu lang thang sang nỗi lo, còn hai ba giây khoá mắt thì không chừa chỗ cho ý nghĩ về khuỷu tay hay tay cầm (phút 6:12). (Xem "Quy trình trước cú: quyết lúc đứng, cúi xuống chỉ để đánh".)'},
      {h:'Cách 4: năm phút thiền mỗi ngày, ngoài bàn', p:'Cách thứ tư làm ở ngoài bàn: thiền chánh niệm (mindfulness). Người dẫn nói không cần thành bậc thiền sư; lợi ích cho bi-a là tập nhận ra lúc đầu óc đang trôi đi rồi kéo nó về hiện tại, đúng kỹ năng cần khi áp lực ập tới và não muốn nghĩ tới đủ kiểu trượt (phút 6:47). Người dẫn kể đã thiền mỗi sáng và thấy những hôm thiền tốt thì cả ngày tập trung sắc hơn, phản ứng cảm xúc chừng mực hơn, xử lý áp lực tốt hơn cả trên bàn lẫn ngoài đời (phút 7:18). Cách làm: ngồi thoải mái, nhắm mắt, chú ý vào hơi thở; đầu trôi đi thì nhẹ nhàng đưa chú ý về hơi thở. Bạn không cố dừng suy nghĩ mà tập kỹ năng chuyển hướng chú ý; mấu chốt là đều đặn, 5 phút mỗi ngày (phút 7:45). Người dẫn xếp cách này vào nhóm gỡ kiểu phân tâm. Mô tả video có lưu ý thiền không hợp với tất cả mọi người, thấy lo âu hay khó chịu khi thiền thì dừng. (Xem "Tập trung và ở hiện tại".)'},
      {h:'Cách 5: quen dần với áp lực, kể cả áp lực tự đặt', p:'Người dẫn gọi đây là cách mạnh nhất: có kinh nghiệm dưới áp lực, như đánh giải, đặt thứ gì đó vào cuộc, tự quay phát trực tiếp lúc mình đánh (phút 8:44). Khi lặp đi lặp lại, não học được rằng trạng thái hưng phấn ấy không nguy hiểm, cảm giác hồi hộp dần thành bình thường, và bạn tự tin mình vẫn đánh được dù đang run. Người dẫn kèm phép đổi cách hiểu: thay câu “mình run quá, sắp hỏng rồi” bằng “cơ thể đang chuẩn bị để đánh”, tim đập nhanh là đang bơm oxy, tỉnh táo hơn là đang mài sắc tập trung, theo nghiên cứu người dẫn dẫn lại thì cách hiểu này cải thiện thành tích lúc căng (phút 9:23). Không cần giải lớn: áp lực nhẹ tự đặt ra cũng luyện được hệ thần kinh. Ví dụ người dẫn đưa: đặt mục tiêu ghi liền 20 cú trong một bài tập hoặc dọn hết một bộ bi, trượt thì làm lại từ đầu; quay video rồi đăng lên mạng; đánh một ván chạm số với bạn, cược 20 đô; vào giải hằng tuần ở quán; rồi tăng dần mức cược tinh thần (phút 9:54). (Xem "Áp lực và ghế chờ: hồi hộp không hết, chỉ quen dần".)'},
      {h:'Ghép lại: xem mình thuộc kiểu nào', p:'Người dẫn chốt: hãy để ý mình hay vấp kiểu nào (phút 10:54). Hay nghĩ quá nhiều về kỹ thuật thì dựa chủ yếu vào chú ý bên ngoài và ánh mắt yên; đầu hay lang thang và lo lắng thì ưu tiên hơi thở và thiền. Theo người dẫn, người đánh tốt nhất lúc căng vẫn run, nhưng có cách quản lý áp lực và đủ kinh nghiệm để áp lực thành quen thuộc. Vì vậy, trước khi chọn mẹo, hãy ghi lại sau mỗi cú trượt lúc căng xem đầu mình vừa nghĩ gì, để biết mình nghiêng về kiểu nào.'},
      {h:'Bốn việc làm được ngay', p:'1) Sau mỗi cú dễ bị trượt lúc căng, ghi một dòng: lúc đó mình nghĩ về động tác (khuỷu tay, tay cầm, đưa cơ) hay nghĩ về hậu quả (thua, người xem). Gom sau vài buổi để biết mình thuộc kiểu nào.\n2) Tập một hơi thở 4-2-6 lúc còn đứng hình dung cú: hít bằng mũi 4 giây, giữ 2 giây, thở ra bằng miệng 6 giây, rồi mới cúi xuống.\n3) Thêm vào quy trình một nhịp khoá mắt vào điểm ngắm vài giây trước khi bắn; trong nhịp đó chỉ nghĩ tới bi mục tiêu vào lỗ và bi cái tới chỗ, không nghĩ tới kỹ thuật.\n4) Mỗi buổi tập đặt một thử thách có luật làm lại từ đầu, như ghi liền 20 cú của một bài, trượt là đếm lại từ 0; ngoài bàn, ngồi thiền 5 phút mỗi sáng.'},
      {h:'Nguồn', p:'Kênh YouTube Bullseye Billiards, người dẫn kênh tự nói, video không ghi tên người nói trong phần lời thoại. Video: Why You Choke Easy Shots Under Pressure (5 Science-Backed Fixes), dài 11 phút 37 giây, https://www.youtube.com/watch?v=NUGN2Hdf9o8\nMốc phút lấy theo phụ đề gốc tiếng Anh (en-orig) và mục lục chương trong mô tả video; dữ liệu tải về không ghi ngày đăng. Các nghiên cứu được nhắc tới là do người dẫn dẫn lại, bài này không kiểm lại từng nghiên cứu.'},
    ]},
  {key:'oth_fb_nlba_nen_tang', tag:'Kiến thức khác', title:'Next Level Billiard Academy: nền tảng, lực vừa vào lỗ và cú bi 8 cuối ván',
    intro:'Next Level Billiard Academy là trung tâm dạy bi-a ở Hampton, bang Georgia (Mỹ), trang Facebook có 18 nghìn người theo dõi và đăng bài dạy gần như mỗi ngày. Bài này tổng hợp 05 bài đăng ngày 29 và 30/11/2026 của trang. Ý chung của 05 bài: người chơi phong trào hay mất ván vì nền tảng, vì lực đánh và vì cú bi cuối, ít khi vì thiếu kỹ thuật cao.',
    body:[
      {h:'Tám thứ nền tảng phải giữ suốt đời chơi', p:'Theo trang, nhiều người muốn học đi thế bi, cú trô mạnh, hệ a băng phức tạp trước khi có nền tảng để làm được những cú ấy. Trang kể 08 thứ nền tảng: (i) thế đứng thăng bằng; (ii) tay cầm cơ không gồng; (iii) cầu tay chắc làm đường dẫn cho cơ; (iv) người, mắt và cơ cùng nằm trên đường đánh; (v) quy trình trước cú giống nhau ở mọi cú; (vi) cú đẩy cơ êm, không lệch; (vii) đưa cơ hết cú; (viii) giữ người yên tới khi bi dừng. Theo trang, người chơi trình nào cũng phải giữ tám thứ này, và cơ thủ đỉnh cao vẫn tập những bài cơ bản mà người chơi phong trào cho là quá dễ.'},
      {h:'Lặp lại sai chỉ làm cái sai chắc thêm', p:'Trang chỉ ra lỗi hay gặp nhất: tập cú khó trong khi lặp đi lặp lại một động tác sai. Lặp lại khắc sâu đúng thứ bạn đang làm, đúng hay sai đều vậy, nên tập phải có chủ đích. Khi phong độ tụt, trang khuyên đừng vội đổi cơ, đổi cách ngắm hay học thêm kỹ thuật mới; nhiều lần cách gỡ là quay về tám thứ nền tảng. Bạn đọc đúng thế bàn, biết bi cái phải tới đâu mà tay không làm theo được thì kiến thức ấy chỉ đưa bạn đi được một đoạn.'},
      {h:'Lực vừa vào lỗ: bi mục tiêu tới miệng lỗ là vừa hết đà', p:'Trang gọi kỹ năng này là pocket speed: đẩy bi mục tiêu với lực vừa đủ để tới và rơi vào lỗ. Bi vào lỗ càng mạnh thì miệng lỗ càng khó tính: một bi đi chậm lẽ ra đã rơi, khi đánh mạnh lại đập qua lại giữa hai má lỗ rồi bật ra. Theo trang, lực vừa vào lỗ đem lại 06 cái lợi: (i) rộng biên sai số khi ngắm; (ii) giữ bi cái dễ hơn; (iii) bi cái đi ít đường hơn; (iv) ít nguy cơ chết cái hoặc lệch thế; (v) luyện cảm giác lực; (vi) khi trượt, bi mục tiêu thường nằm lại chỗ khó cho đối thủ. Một người theo dõi trang góp thêm trong phần bình luận rằng cú mạnh có thể làm lỗ giữa hẹp đi tới 40%; con số này là lời bình luận, trang không xác nhận.'},
      {h:'Lúc nào cần mạnh hơn, và ba câu tự hỏi trước cú', p:'Trang nói rõ lực vừa vào lỗ không hợp mọi cú: có lúc phải thêm lực để đi thế bi, phá cụm, thắng độ dốc của bàn hoặc để bi cái phản ứng đúng; đánh quá nhẹ thì chỗ gồ trên mặt bàn và ma sát giữa hai bi dễ làm bi lệch. Trước khi cúi xuống, trang khuyên tự hỏi 03 câu: cú này thực sự cần bao nhiêu lực, bi cái phải dừng ở đâu, và mình có đang đánh mạnh hơn mức cần chỉ vì quen tay đánh chắc. Bài tập trang đưa: đặt cùng một bi mục tiêu ở nhiều khoảng cách, tập cho bi rơi vào lỗ khi gần hết đà, để ý nỉ, khoảng cách và tình trạng bàn làm kết quả đổi ra sao. Câu chốt của trang: đo cú đánh bằng độ chính xác của kết quả, đừng đo bằng độ mạnh. (Xem "Cảm giác lực và kiểm soát tốc độ".)'},
      {h:'Bi 8 cuối ván: vì sao cú quen tay lại hoá khó', p:'Theo trang, bạn có thể đánh đẹp bảy cú, phá cụm, đi thế gần hoàn hảo, nhưng ván chưa xong khi bi 8 chưa vào hợp lệ. Tới bi 8, đầu óc đổi khác: tay cầm siết lại, cú đẩy cơ đổi, tim đập nhanh, người chơi nghĩ tới kết quả nhiều hơn động tác. Có người vội vì háo hức thắng, có người dè dặt quá vì sợ thua; cả hai đều làm hỏng chính động tác đã đưa họ tới bi cuối. Trang còn nhắc lỗi ăn mừng sớm: mải nghĩ tới cái bắt tay, tới chuyện thắng trận hay thắng đối thủ, rồi lơ là đúng việc duy nhất còn lại. Bi 8 không biết tỉ số, không biết tiền cược hay ai đang xem.'},
      {h:'Chuẩn bị bi 8 từ đầu ván', p:'Trang liệt kê 07 việc: (i) chọn sẵn lỗ cho bi 8 từ sớm; (ii) chọn bi áp chót chắc chắn để đi thế vào bi 8; (iii) tránh để lại góc khó không cần thiết; (iv) nhìn trước đường bi cái có thể chết cái; (v) đánh lực vừa phải, không dùng sức thừa; (vi) giữ đúng quy trình trước cú đã dùng suốt ván; (vii) giữ người yên và đưa cơ hết cú. Ở cú bi 8, bạn không cần đi thế cho bi nào nữa, việc duy nhất là cho bi 8 vào hợp lệ và giữ bi cái trên bàn. Câu chốt của trang: còn một bi nữa là thắng vẫn khác với đã thắng.'},
      {h:'Không có bàn ở nhà vẫn tập được', p:'Trang đưa 08 cách tập xa bàn: (i) tập cú đẩy cơ trên một mặt phẳng chắc, tay cầm lỏng, cầu tay vững, thân trên yên; (ii) bài tập chai: đặt nằm ngang một chai nhựa rỗng, đẩy đầu cơ ra vào qua miệng chai không chạm thành, để lộ chỗ cơ lắc ngang; (iii) quay video thế đứng, cách căn người và cú đẩy cơ từ nhiều góc; (iv) xem trận của cơ thủ để học cách chọn cú, đường bi cái, lực, cách phòng thủ và cách gỡ khi lệch thế, đừng chỉ xem ai thắng; (v) nhìn ảnh các thế bàn rồi tự vạch đường dọn bàn, tìm bi khó, đường chết cái, bi áp chót và đường đi dự phòng; (vi) tập hình dung, thở có kiểm soát, cách xử lý bực bội và hồi hộp; (vii) học lý thuyết: đường tiếp tuyến, phản ứng bi cái, throw, xoáy, hệ chấm; (viii) tập thăng bằng, độ dẻo và sức bền để giữ động tác đều suốt trận dài. Theo trang, 15-20 phút mỗi ngày tập có chủ đích đã tạo khác biệt khi đi kèm thời gian đánh bàn đều; về lại bàn thì áp dụng điều vừa học, đừng quay ngay về thói cũ.'},
      {h:'Dạy người mới: cho họ trượt, cho họ vui', p:'Trang khuyên người chơi lâu năm khi dạy người mới chỉ dạy phần gốc: cầm cơ không chặt, cầu tay thoải mái và chắc, thế đứng thăng bằng, cú đẩy cơ êm, ngắm và chạm giữa bi cái, giữ người yên, luật và phép lịch sự trên bàn. Cứ để họ trượt, để họ sai, để họ thấy vui khi đưa vào một bi tưởng không vào nổi; không lỗi nào cũng cần sửa ngay, không cú nào cũng cần giảng năm phút. Người đang loay hoay với một cú thẳng hôm nay có thể vài năm sau thành đối thủ khó nhất của bạn, thành người đánh giải hay thầy dạy.'},
      {h:'Nguồn', p:'Trang Facebook Next Level Billiard Academy (Hampton, Georgia, Mỹ; 18 nghìn người theo dõi, đo 30/11/2026), https://www.facebook.com/NextLevelBilliardAcademy/\n05 bài đăng dùng cho bài này: “Your game will only be as strong as your fundamentals” (29/11/2026) · “Pocket speed: just because you can hit it hard doesn’t mean you should” (30/11/2026) · “The rack isn’t over until the 8 ball drops” (30/11/2026) · “Every great player was once someone who didn’t know how to hold a cue” (30/11/2026) · “You don’t need a pool table at home to improve your game” (30/11/2026). Con số 40% ở mục lực vừa vào lỗ là bình luận của một người theo dõi trang. Trang đọc ở chế độ không đăng nhập nên 06 bài đăng khác cùng hai ngày chỉ thấy câu mở, chưa đưa vào bài.'},
    ]},
  {key:'oth_v_second_ball_break', tag:'Kiến thức khác', title:'Phá bi 8 vào viên hàng thứ hai: xếp bi khít, lùi bi cái khỏi băng, giữ yên người',
    intro:'Ở bi 8, nhiều người phá thẳng vào bi đầu cho mạnh, rồi bi cái văng lung tung hoặc rơi lỗ. Kiểu phá vào viên hàng thứ hai (second ball break) giữ bi cái gọn hơn nếu đánh đúng. Bài này rút từ một video 5 phút của người dẫn kênh Bullseye Billiards, gồm cách xếp bi, chỗ đặt bi cái, điểm ngắm, điểm chạm đầu cơ, cú đánh cuối và cách tập.',
    body:[
      {h:'Vì sao chọn cú phá này', p:'Người dẫn kênh nêu hai lợi thế. Thứ nhất, đánh đúng thì bi cái ít rơi lỗ hơn hẳn. Thứ hai, trên bàn 7 feet (bàn nhỏ kiểu quán bar Mỹ), viên ở góc phía đối diện của khối bi hay rơi. Ý chung của cú phá: bi cái chạm viên thứ hai càng dày càng tốt, bật ra băng dọc rồi chạy ngược thẳng xuyên qua khối bi. Viên thứ hai là một viên ở hàng thứ hai của khối tam giác, ngay sau bi đầu; phụ đề không tả bi cái đặt bên nào, phần đó video chỉ bằng hình (người dẫn kênh, phút 0).'},
      {h:'Xếp bi: viên thứ hai phải khít với bi 8', p:'Theo người dẫn, xếp bi cho cú phá này phải có vài cặp bi khít nhau (frozen, chạm hẳn vào nhau), vì ba lý do: giữ đường đi của bi cái, tăng cơ hội vào viên góc, và truyền năng lượng tốt hơn để khối bi bung rộng. Cặp quan trọng nhất là viên thứ hai với bi 8. Hai viên dính nhau thì khối lượng hiệu dụng của viên thứ hai tăng lên, bi cái bẻ hướng ngắn hơn đường tiếp tuyến, nên ra góc đẹp hơn ở băng dọc để quay thẳng lại xuyên qua khối bi. Hở một khe dù nhỏ đến đâu cũng làm lệch kết quả. Các viên phía sau bi 8 cũng khít thì càng tốt, vì cùng những lý do ấy (người dẫn kênh, phút 1).'},
      {h:'Cặp khít thứ hai: để viên góc rơi', p:'Cặp phụ là viên thứ hai với viên nằm ngay cạnh nó; cặp này tăng cơ hội vào viên góc. Cả dãy bi trên đường ấy cùng khít thì viên góc càng dễ vào. Phụ đề chỉ nói “dãy này”, hướng của dãy được chỉ trên hình trong video (người dẫn kênh, phút 1).'},
      {h:'Đặt bi cái lùi khỏi băng để cơ nằm phẳng', p:'Trước mọi cú, nhất là cú phá, người dẫn coi bước vào tư thế là quyết định: cúi xuống và chỉnh thân người cho đúng chỗ. Phần lớn người chơi phá với bi cái sát băng để nhìn thấy viên thứ hai nhiều nhất có thể. Sát băng thì cơ phải chếch lên một chút, và ở lực lớn bi cái dễ nảy lên. Người dẫn chuyển sang đặt bi cái xa băng hơn một chút để cơ nằm phẳng nhất có thể; nhờ vậy tăng được lực và có bi rơi ở cú phá thường xuyên hơn nhiều. Video cho xem cảnh Shane Van Boening phá đúng kiểu này. Để cây cơ có đủ khoảng trống, người dẫn ngẩng đầu cao hơn một chút (người dẫn kênh, phút 2).'},
      {h:'Ngắm: chạm viên thứ hai thật dày, tránh bi đầu', p:'Ngắm (aim) cho bi cái chạm viên thứ hai dày nhất có thể. Chạm vào bi đầu, hoặc chạm viên thứ hai quá mỏng, thì dễ mất kiểm soát bi cái và bi cái rơi lỗ (người dẫn kênh, phút 3). Vì vậy, khi phá kiểu này, viên cần chạm dày là viên thứ hai, khác với lời khuyên chạm dày bi đầu ở bài phá bi chung của app. (Xem "Phá bi: chính xác ở tốc độ cao, không phải sức mạnh".)'},
      {h:'Điểm chạm đầu cơ: giữa bi cái, lệch nửa đầu cơ xuống dưới', p:'Đánh vào khoảng giữa bi cái để truyền nhiều năng lượng thẳng nhất từ cây cơ sang bi cái. Đầu cơ lệch khỏi tâm là bi cái có xoáy, và xoáy làm giảm phần năng lượng truyền đi. Người dẫn thường nhắm khoảng nửa đầu cơ phía dưới bên phải, tức xoáy ngang phía ngoài khi phá từ bên phải bàn. Mục đích chủ yếu là chắc chắn không lỡ đánh vào nửa trên hoặc bên trái bi cái (người dẫn kênh, phút 3).'},
      {h:'Cú đánh cuối: tay lỏng, người yên, đầu cơ chúi xuống', p:'Ở lần ra cơ đánh thật sau mấy lần nhấp cơ, tay cầm để lỏng và tăng tốc đều. Giữ người yên: dùng thêm động tác thân người để lấy lực không đáng với phần mất ổn định đi kèm. Không cử động thân vẫn ra đủ lực, lại chính xác hơn. Hết cú, đầu cơ phải chúi xuống mặt bàn; dấu đó cho biết tay cầm không bị siết lại. Theo người dẫn, siết tay sẽ phá hỏng hoàn toàn cú phá. Người dẫn hình dung mình đưa cơ gần như tới tận viên thứ hai (người dẫn kênh, phút 4).'},
      {h:'Tập: 10 đến 20 cú liền trong một buổi ngắn', p:'Dành riêng 15 đến 30 phút, phá cú này 10 đến 20 lần liền. Mỗi lần để ý từng chi tiết của thân người và vị trí đầu cơ lúc kết thúc. Theo người dẫn, sau vài buổi tập như vậy độ ổn định của cú phá tăng lên rõ (người dẫn kênh, phút 4).'},
      {h:'Bốn việc làm được ngay', p:'1) Lần tới xếp bi 8, kiểm bằng tay: viên thứ hai chạm khít bi 8, viên thứ hai chạm khít viên kề nó; thấy hở là xếp lại.\n2) Đặt bi cái xa băng hơn chỗ quen một chút, đủ để cây cơ nằm gần phẳng; cơ vướng thì ngẩng đầu một chút.\n3) Ngắm chạm viên thứ hai thật dày, đầu cơ vào giữa bi cái hoặc lệch nửa đầu cơ xuống dưới, về phía ngoài.\n4) Phá 10 đến 20 cú liền trong 15 đến 30 phút; sau mỗi cú nhìn đầu cơ, đầu cơ không chúi xuống mặt bàn thì kiểm lại tay cầm có siết không.'},
      {h:'Nguồn', p:'Kênh YouTube Bullseye Billiards, người dẫn kênh nói; video không nêu tên người nói. Mốc phút lấy theo phụ đề tự sinh tiếng Anh; dữ liệu tải về không ghi ngày đăng.\n2nd Ball Break in 8-Ball: A Better Technique + Racking Secrets, https://www.youtube.com/watch?v=lECePVGxevY'},
    ]},
  {key:'oth_v_straight_break_ball', tag:'Kiến thức khác', title:'Bi 14.1 cho người mới: giữ viên phá bộ kế tiếp ngay từ cú đầu sau cú phá',
    intro:'Bạn dọn sạch bàn, vẫn có thế vào cú phá bộ tiếp, vậy mà người dạy bảo lượt ấy đã sai từ giữa ván. Đó là chỗ người quen đánh 9 bi, 8 bi hay vấp khi chuyển sang 14.1 (straight pool), lối chơi nối bộ này sang bộ khác để ghi chuỗi dài. Bài này rút từ video Rack of the Week số 298 của kênh Shortstop On Pool: Bob Keller xem một người mới chơi 14.1 tên Gary đánh trọn một bộ, chỉ ra cú hỏng, rồi tự đánh lại phần cuối bộ theo ba đường. Mọi nguyên tắc dưới đây là cách dạy của Keller.',
    body:[
      {h:'Dọn sạch bàn mà vẫn hỏng', p:'Keller cho xem Gary đánh tua nhanh cả bộ. Gary có nghề: vào hết bi, có thế phá bộ mới, phá xong còn cú đánh tiếp. Keller đố người xem tìm cú hỏng rồi chỉ vào viên 7: các bi sẽ được xếp lại cho bộ kế ở vùng giữa đầu bàn, và viên 7 là viên phá bộ (break ball) tốt nhất cho bộ sau. Theo ông, bài học đầu tiên của 14.1 là vừa dọn bàn vừa giữ lại viên tốt nhất để vào bộ kế. Mọi thứ người ta học sau này về chuỗi bi, chuỗi bi cuối, bi chìa khoá, phá cụm đều dựa vào nguyên tắc ấy. Ông nói việc đánh viên 7 lúc đó là sai, “không có gì để bàn” (Bob Keller, phút 5).'},
      {h:'Cú hỏng thật nằm sớm hơn một cú', p:'Người mới hay cãi: các viên 10, 5, 11 đều khó hơn, tôi không muốn trượt. Keller nhận đó cũng là một nguyên tắc 14.1: có hai cú thì chọn cú mình chắc vào hơn. Làm theo luật ấy thì phải đánh viên 7, và mất luôn viên phá bộ. Có thể phá bằng viên 5, hoặc viên 8 như Gary đã làm, nhưng được chọn thì để yên viên 7. Cú hỏng thật là cú ngay trước đó: Gary đánh viên 14, bi cái về đúng chỗ mà cú dễ nhất là viên 7. Đúng ra phải bỏ viên 14, hoặc đánh viên 14 và điều bi sang viên 10. Ông chốt lúc phải nghĩ tới viên phá bộ: ngay cú đầu tiên sau cú phá (Bob Keller, phút 8).'},
      {h:'Việc đầu tiên sau cú phá: tìm viên phá bộ, dọn quanh nó', p:'Keller gọi cái khó của 14.1 là nghịch lý bị giấu: các cú đều dễ, cái khó là điều bi sao cho không bao giờ gặp cú khó mà vẫn giữ được viên phá bộ. Trình tự ông dạy: phá xong, bi tản ra thì tìm ngay viên phá bộ; chưa có viên nào thì khẽ đẩy một viên vào chỗ. Có rồi thì từ cú đầu tiên làm mọi cách để giữ nó, rồi dọn các viên nằm gần nó nhất, để cuối lượt dùng những viên khác điều bi vào cú phá. Ông dặn đi quanh bàn mà nhìn: ở bộ này viên 2 và viên 3 cùng vào một lỗ góc, nhưng đường của viên 2 bị một viên khác chắn. Viên chắn lỗ như thế phải dọn sớm; ông dẫn lời John Schmidt gọi việc này là mở đường vào lỗ (open lanes).'},
      {h:'Tìm bi chìa khoá: coi mỗi viên khác là bi cái', p:'Câu hỏi kế: điều bi vào viên phá bộ bằng cách nào. Mẹo của Keller là tưởng mọi viên còn lại trên bàn đều là bi cái, rồi hỏi viên nào mình muốn đứng thay để đánh cú phá. Viên đó là bi chìa khoá (key ball). Ở bộ của Gary, viên 11 góc quá nông, viên 14 quá gần, nên còn viên 10. Rồi lùi thêm một bước: lấy thế vào viên 10 bằng gì? Cú đứng ở viên 13, cú đứng ở viên 10, thế là có cú vào viên phá bộ. Ông nói đây là lối nghĩ khác hẳn 8 bi và 9 bi: giữa 14 viên trên bàn phải nhặt ra chuỗi hai, ba, bốn viên rồi giữ chúng tới cuối lượt. Biết chuỗi ấy thì cũng biết viên nào không được đánh. Chuỗi bị vỡ thì nhìn lại: viên 6 ở lỗ giữa cũng làm bi chìa khoá được, cú đứng ở viên 6 rồi cú đứng ở viên 10 là vào viên 7; kẻ đường từ lỗ giữa qua viên 6 để tìm viên dẫn vào nó (Bob Keller, phút 8).'},
      {h:'Chuỗi bi cuối: bi cái gần như đứng yên', p:'Keller muốn ba bốn viên cuối trước cú phá nằm sao cho bi cái gần như không phải đi: cú đứng, cú đứng, cú đứng. Bi cái mà phải đi hai băng ra khỏi góc, lên đầu bàn, quay lại rồi bật ra thì chuỗi cuối đã quá nhiều chuyển động. Ông gọi viên nằm sẵn ở chỗ bi cái cần tới để lấy thế vào bi chìa khoá là bi nối (connector). Khi tự đánh lại bộ của Gary, ông bỏ ý dùng viên 9 làm bi chìa khoá vì phía trên bàn không còn viên nào để điều bi tới chỗ đánh viên 9. Ông chọn viên 6: có viên nối vào nó, và tuỳ góc có được ở viên 6 vẫn còn nhiều đường vào cú phá. Trong các đường ấy ông lấy đường đơn giản nhất: không xoáy, không đẩy bi cái đi, góc tự nhiên đã đưa bi cái về đúng hướng, chỉ thêm chút xoáy ngang phải để mở góc khi bi cái ra khỏi băng. Trước cú cuối, ông kẻ đường từ viên phá bộ tới lỗ và giữ bi cái ở đúng phía của đường ấy (Bob Keller, phút 10). (Xem "Góc tự nhiên: đường bi cái đáng tin nhất".)'},
      {h:'Chỉ đâm vào cụm khi có bi dự phòng', p:'Viên 2 và viên 3 nằm dính nhau. Keller nói không bắt buộc phải đâm bi cái vào chúng, và không cần thì đừng làm. Lúc duy nhất nên đâm vào cụm là khi biết chắc bi cái chạy hướng nào cũng còn cú đánh, nhờ những viên ông gọi là bi dự phòng (insurance balls): viên 2 vào một lỗ, viên 6 vào lỗ khác, viên 10 vào lỗ giữa. Đâm thì đâm khẽ. Cùng một ý là điều bi cho nhiều viên một lúc: ông cố để bi cái dừng ở vùng có cú vào viên 9, viên 2 hoặc viên 11, hụt thế viên này thì còn viên kia, khỏi bị trói vào một chuỗi duy nhất mà hụt một cú là hết lượt. Lần ông đánh lệch thế, chính vùng ấy cho ông cú vào viên 9.'},
      {h:'Đánh cú khó hơn một chút để cú sau dễ', p:'Keller nói ở 14.1 cố đừng bao giờ đánh một cú dễ để rồi gặp cú khó. Ví dụ của ông: viên 2 dễ hơn nhưng gần như thẳng, muốn điều bi thì phải đưa cơ mạnh, rất khó chính xác; viên 11 khó hơn, nhưng bi cái bật hai băng ra là có cú cắt vào viên 2, và đường hai băng ấy dễ kiểm soát. Ông đánh viên 11. Ngược lại, chỉ hơi run với viên 14 đánh dài là ông bỏ, chọn cú dễ nhất mà vẫn vào được chuỗi tốt. Thêm hai điều: bi cái sát băng phải dựng cơ là chuyện thường ở 9 bi, còn ở 14.1 thì cố chọn cú đặt được cơ nằm ngang; viên nằm ở nửa trên bàn như viên 11 nên dọn sớm để bi cái ở lại nửa dưới. Lần ông cố tình để viên 11 lại, bi cái phải đi rất xa mới lấy được thế vào nó, và cú vào viên phá bộ khó hơn hẳn hai chuỗi trước.'},
      {h:'Viên nằm lệch một bên: đánh vào lỗ góc cùng phía', p:'Viên 11 ở góc trên bàn. Người quen 9 bi, 8 bi sẽ đánh chéo nó qua giữa bàn vì đó là góc quen tay. Keller nói ở 14.1, kể cả ở lối khác, đó là cú sai: kẻ một đường dọc giữa bàn, viên 11 nằm phía nào thì đánh vào lỗ góc phía ấy. Lý do chính là lỗ rộng hơn. Đánh chéo qua giữa bàn thì chỉ có đúng bề rộng miệng lỗ, chạm băng bên nào cũng không vào; đánh vào lỗ cùng phía thì bi được phép quệt băng gần mà vẫn vào. Ông nói điều này tuỳ bàn, lỗ chỉ rộng 4 inch (khoảng 10 cm) thì không còn đúng. Lý do thứ hai: sau khi chạm viên 11, bi cái chạy về phía cụm bi, khẽ chạm cho cụm hở ra rồi có cú vào viên khác (Bob Keller, phút 3). (Xem "Điều bi tối giản: ưu tiên đường ngắn, ít băng".)'},
      {h:'Cú phá bộ mới: giữ bi cái trước, bi tản sau', p:'Keller có hai chương sách và gần 300 video về cú phá nên không đi sâu ở đây. Với người mới, điều số một là giữ bi cái: bi cái rơi lỗ, hay chạy lên dính băng đầu bàn, thì khó có chuỗi dài. Ông không đập mạnh cho bộ bi tung rộng; có góc cho phép làm vậy, nhưng ở cú này ông đánh trô để bi cái chạm bộ rồi kéo về. Chỗ lý tưởng cho bi cái sau mọi cú phá là giữa bàn, vì từ đó có thể có cú vào cả sáu lỗ, dừng chỗ khác chỉ còn ba bốn lỗ. Phần thứ ba là bi trong bộ đi đâu: bi cái chạm phía nào của bộ thì bi văng ra phía ấy, về lỗ phía ấy. Bi văng tới băng rồi quay về giữa bàn nghĩa là cú phá quá mạnh, vì chúng lại dồn vào vùng bộ bi và dính cụm. Cú của ông đánh nhẹ mà bi cái vẫn lên khá xa, nhưng bi văng ra chỉ đi một đoạn rồi dừng, và ông có cú vào viên 13 hoặc viên 10 để đánh tiếp. (Xem "Phá bi: chính xác ở tốc độ cao, không phải sức mạnh".)'},
      {h:'Năm việc làm được ngay', p:'1) Mỗi lần phá xong, trước cú đầu tiên, chỉ tay vào viên phá bộ cho bộ sau. Chưa có thì tìm viên đẩy khẽ được vào chỗ.\n2) Dùng mẹo coi mỗi viên là bi cái để chọn bi chìa khoá, rồi lùi thêm một viên dẫn vào nó; ba viên ấy không đánh sớm.\n3) Đi một vòng quanh bàn tìm viên chắn lỗ và viên nằm nửa trên bàn, dọn chúng trước.\n4) Tập chuỗi ba viên cuối chỉ bằng cú đứng; bi cái còn phải đi hai băng là chuỗi chưa đủ gọn.\n5) Ở cú phá bộ mới, xét kết quả bằng chỗ bi cái dừng: về giữa bàn là đạt, còn bi văng ra chạy tới băng rồi quay về là đánh quá mạnh.'},
      {h:'Nguồn', p:'Kênh YouTube Shortstop On Pool, người dạy Bob Keller, video Rack of the Week 298: Straight Pool 101: The Biggest Mistake Beginners Make, https://www.youtube.com/watch?v=9UPydep1VDM\nNgười đánh bộ đầu tiên là Gary, người làm phần mềm chiếu hình lên bàn Fusion Q. Phụ đề gốc tiếng Anh không có mốc thời gian; mốc phút lấy theo mục lục trong phần mô tả video.'},
    ]},
  {key:'oth_v_sidespin_rail_position', tag:'Kiến thức khác', title:'Xoáy ngang ở băng khi điều bi về bi 8: đánh thấp để hãm bi cái, đánh cao để đổi góc ra',
    intro:'Còn đúng một bi trước bi 8, cú ăn bi không khó, nhưng bi cái phải dừng trong một vùng hẹp mới có cú vào bi 8. Nhiều người chơi phong trào chỉ chỉnh lực hoặc đánh đứng bi, rồi bi cái trôi quá đà hoặc rơi lỗ. Bài này rút từ hai clip ngắn trong loạt Shot of the Week của kênh Bullseye Billiards, số 8 và số 22, mỗi clip khoảng hai phút, do người dẫn kênh nói. Cả hai clip dùng xoáy ngang ở băng để điều bi về bi 8: clip số 8 dùng để hãm bi cái lại, clip số 22 dùng để đổi góc ra.',
    body:[
      {h:'Thế thứ nhất: chỉnh lực không giữ nổi bi cái', p:'Người dẫn bày một thế bi 8: bạn đi nhóm bi từ 1 tới 7 và chỉ còn bi 1, đối thủ còn bi 10 và bi 11. Không có đường phòng thủ nào tốt, nên phải ăn bi 1 vào lỗ góc trên bên phải và điều bi cái về bi 8 để thắng ván. Bình thường chỉ cần ăn chắc bi 1 và chỉnh lực, nhưng ở thế này rất khó giữ bi cái lại chỉ bằng lực. Đánh đứng bi rồi tính đường tới bi 8 cũng được, nhưng người dẫn coi đó là rủi ro, vì sau cú ấy bạn có thể không còn cú vào bi 8 tốt (người dẫn, clip số 8, phút 0:04 tới 0:35).'},
      {h:'Đánh thấp kèm xoáy ngang để bi cái dừng lại sau băng', p:'Cú người dẫn chọn là dồn thật nhiều xoáy ngang, nhiều nhất bạn đánh được, để bi cái bị giữ lại khi bật khỏi băng. Người dẫn gọi loại xoáy ngang này là holdup English. Cách tạo nhiều xoáy ngang là đánh thấp, vào nửa dưới bi cái, kèm xoáy ngang: xoáy ngược làm bi cái chậm lại, còn xoáy ngang vẫn giữ nguyên. Theo người dẫn, nhờ vậy cùng một tốc độ bi cái, bạn tạo được nhiều xoáy ngang hơn so với đánh cao kèm xoáy ngang. Bi cái bị hãm lại sau băng và dừng ở vị trí có cú vào bi 8 tốt. Câu chốt của clip: cần giữ bi cái lại nhiều sau băng thì nghĩ tới đánh thấp kèm xoáy ngang (người dẫn, clip số 8, phút 0:35 tới 1:39).'},
      {h:'Thế thứ hai: ba cách điều bi cho cùng một cú ăn bi 2', p:'Ở clip số 22, vẫn ván bi 8, bạn chỉ còn bi 2 và ăn nó vào lỗ góc trên bên phải rất dễ. Câu hỏi là điều bi cái về bi 8 bằng cách nào, và người dẫn xét lần lượt từng cách. Cách thứ nhất, theo người dẫn thường ổn định nhất, là đánh đứng bi để bi cái đi theo đường tiếp tuyến; ở thế này đường tiếp tuyến đưa bi cái tới sát lỗ góc dưới bên phải, có nguy cơ bi cái rơi lỗ. Cách thứ hai, cũng rất ổn định, là đánh cao cho bi cái lăn tự nhiên; cách này tốt hơn đánh đứng bi, nhưng khoảng sai cho phép để có cú vào bi 8 tốt lại hẹp, và bi cái còn có thể va vào bi 8 (người dẫn, clip số 22, phút 0:00 tới 1:01).'},
      {h:'Đánh cao kèm chút xoáy trái để nới khoảng sai cho phép', p:'Cú người dẫn chọn là vẫn đánh cao nhưng thêm một chút xoáy trái để đổi góc bi cái khi ra khỏi băng. Theo người dẫn, cách này cho khoảng sai cho phép rộng hơn nhiều để tới bi 8. Câu chốt của clip: luôn tìm cách điều bi đơn giản nhất mà cho khoảng sai cho phép rộng nhất để tới viên bi kế tiếp (người dẫn, clip số 22, phút 1:01).'},
      {h:'Hai thế, chung một thứ tự xét cú', p:'Từ đó, hai clip có cùng một thứ tự: xét các cách đơn giản trước (chỉnh lực, đứng bi, đánh cao), rồi mới thêm xoáy ngang khi cách đơn giản không giữ nổi bi cái hoặc đưa bi cái tới gần lỗ, gần bi 8. Clip số 8 dùng xoáy ngang để hãm bi cái ở băng, clip số 22 dùng xoáy ngang để đổi góc ra khỏi băng. Vì vậy, trước khi thêm xoáy, nên nắm cách xoáy ngang đổi góc ra ở băng. (Xem "Băng: góc ra không bằng góc vào".)'},
      {h:'Việc làm được ngay', p:'1) Ở bi cuối trước bi 8, trước khi cúi xuống, kể ra ba phương án: đứng bi, đánh cao, đánh cao hoặc đánh thấp kèm xoáy ngang. Với mỗi phương án, tự hỏi bi cái dừng trong vùng rộng hay hẹp, và có đi ngang gần lỗ hay gần bi 8 không.\n2) Bày một thế bi có bi cái phải bật băng rồi dừng gần, giống clip số 8: đánh 05 cú chỉ chỉnh lực, 05 cú đánh thấp kèm xoáy ngang, đánh dấu vị trí bi cái dừng sau mỗi cú, so xem nhóm nào dừng gọn hơn. Đánh thấp kèm nhiều xoáy ngang đưa điểm chạm ra xa tâm, nên giữ trong vùng an toàn. (Xem "Giới hạn trượt cơ: vùng an toàn trên mặt bi cái".)\n3) Bày một thế giống clip số 22: đánh 05 cú đánh cao thường, 05 cú đánh cao kèm chút xoáy trái, đếm số lần bi cái dừng ở vị trí có cú vào bi 8 tốt.'},
      {h:'Nguồn', p:'Kênh Bullseye Billiards, loạt Shot of the Week, người dẫn kênh nói, không có khách mời.\nClip số 8: Shot of the Week #8 - Use Holdup English (Sidespin) for Position, dài 2 phút 3 giây, https://www.youtube.com/watch?v=sfWpN9KV4FM\nClip số 22: Shot of the Week #22 - Learn a Basic Technique for Deciding How to Position for the Next Shot, dài 1 phút 42 giây, https://www.youtube.com/watch?v=ySzkEwU3p7Y'},
    ]},
  {key:'oth_v_practice_experiment', tag:'Kiến thức khác', title:'Tập không chán: coi mỗi cú lặp là một lần thử, đặt mục tiêu ba mức, báo kết quả cho người khác',
    intro:'Nhiều người mê đánh bi-a mà ngại tập: đánh đi đánh lại một cú, sau vài lần đầu óc đã để đâu đâu, rồi bỏ cuộc trước khi thấy tiến bộ. Bài này rút từ video “3 Secrets to Pool Practice That Actually Pull You In” của kênh Bullseye Billiards, người nói là người đứng kênh, tác giả bộ sách bài tập Bullseye Billiards. Video dài khoảng tám phút, nêu ba cách để buổi tập kéo bạn quay lại bàn: tập như làm thí nghiệm, đặt mục tiêu cụ thể theo ba mức, và ghi kết quả rồi báo cho người khác.',
    body:[
      {h:'Buổi tập hiệu quả vẫn mệt', p:'Người dẫn mở đầu bằng điều người chơi ít muốn nghe: tập có hiệu quả đòi hỏi tập trung, làm ra lỗi và tốn sức đầu óc, nên khó gọi là vui theo nghĩa thông thường. Buổi tập ấy vẫn có thể khiến bạn thấy đáng công và muốn lặp lại, và cách thiết kế buổi tập quyết định điều đó. Thiết kế kém thì buổi tập tẻ nhạt: đánh mãi một cú, không mục đích rõ, cho tới khi đầu óc buông hẳn. Thiết kế tốt thì cú nào cũng có ý nghĩa, bài nào cũng có hướng, và bạn thấy mình khá lên ngay trong buổi (người dẫn, phút 0:39).'},
      {h:'Càng giỏi, bi-a càng vui', p:'Người dẫn giải thích vì sao đáng chịu cái mệt ấy: tay nghề lên thì bi-a vui hơn. Còn chật vật với điều bi cơ bản, bạn bực liên tục. Khi đã ra cú chắc tay và điều khiển được bi cái, bạn bắt đầu thấy hình bi, tính đường dọn bàn, và có những lúc mọi thứ khớp với nhau. Theo người dẫn, tập tốt mở ra niềm vui sâu hơn ở bàn, nên câu hỏi cần đặt ra là thiết kế buổi tập sao cho vừa khó vừa kéo được bạn quay lại bàn (người dẫn, phút 1:10).'},
      {h:'Cách 1: coi 30 cú lặp là 30 lần thử', p:'Đánh cùng một thế bi 30 lần không nhất thiết phải chán; theo người dẫn, sức hút đến từ việc làm nhiều thí nghiệm. Bạn đóng vai nhà khoa học tìm quan hệ nhân quả: cách cơ thể phối hợp làm thay đổi điều gì trên bàn. Phần đông người chơi lặp máy móc cùng điểm ngắm, cùng lực, cùng điểm chạm đầu cơ, và sau năm cú đầu óc đã buông. Người dẫn gọi đó là đập bi, chưa phải luyện tập. Luyện tập thật sự là giữ nguyên thế bi suốt 30 cú nhưng đổi đầu vào để tìm ra cách hiệu quả (người dẫn, phút 2:00).'},
      {h:'Ba chặng của một buổi thí nghiệm', p:'Người dẫn đưa khung ba chặng cho cùng một thế bi.\nChặng một, dò nhân quả: ăn mỏng hơn hay ăn dày hơn thì sao; đổi lực đánh thì đường bi cái đổi ra sao; xoáy ngang (sidespin) ảnh hưởng thế nào tới điểm ngắm và chỗ bi cái dừng.\nChặng hai, thu hẹp: sau vòng dò, chỉ thử tiếp mấy cách hứa hẹn nhất. Lúc này bạn hết đoán, bạn đang gom dữ liệu xem cách nào thật sự hiệu quả với chính cú này.\nChặng ba, khắc vào tay: lặp cách đã cho kết quả, để cảm nhận rõ khác biệt giữa cú đạt và cú hỏng.\nNhờ vậy mỗi cú có mục đích, bạn đang trả lời một câu hỏi, và đầu óc còn ở lại với bàn (người dẫn, phút 2:45).'},
      {h:'Mốc thành công khoảng 85%', p:'Người dẫn nêu nghiên cứu cho rằng tập với tỷ lệ lỗi cao hơn trong buổi giúp nhớ lâu hơn, và mức vừa đẹp là thành công khoảng 85%. Bạn phải có trượt; cú nào cũng vào thì bài quá dễ và bạn chẳng học thêm gì (người dẫn, phút 3:16). Video không nêu tên nghiên cứu. Mark Finkelstein, trong podcast của cùng kênh, chọn mốc gần đó là khoảng 80%. (Xem "Tập cho lên trình: luyện có cấu trúc, đừng chỉ rải bi ra dọn bàn".)'},
      {h:'Đổi câu tự nói trong đầu', p:'Người dẫn kể một lần đổi cách nghĩ đã thay đổi cách nhìn việc tập: bỏ câu “tôi phải đánh 30 cú lặp chán ngắt”, thay bằng câu “tôi đang làm 30 thí nghiệm để làm chủ thế bi này”. Câu đầu tẻ nhạt, câu sau cuốn hút. Người dẫn cũng nói thật là có hôm phải cố mới qua được buổi tập; khác biệt là bạn biết mỗi buổi đang xây dần lên thứ lớn hơn, gồm tự tin hơn, điều khiển tốt hơn và vui hơn mỗi lần cầm cơ (người dẫn, phút 3:48).'},
      {h:'Cách 2: mục tiêu cụ thể, có phản hồi', p:'Câu “tôi sẽ tập cú trô” quá mơ hồ: bạn ra bàn, đánh vài cú trô lung tung rồi về mà không thấy mình tiến được bao nhiêu. Mục tiêu dùng được, theo người dẫn, có dạng: làm 30 thí nghiệm với cú số 75 (một bài trong sách của kênh) để tìm điểm chạm đầu cơ và lực đánh tốt nhất cho bi cái về ô đích. Bạn biết mình đang tìm gì, và cuối buổi có câu trả lời. Người dẫn nêu nghiên cứu cho rằng mục tiêu cụ thể và khó giúp tiến bộ rõ, có phản hồi thì càng tốt hơn, vì vậy luôn ghi lại chỗ bi cái dừng sau mỗi cú; sách của kênh có tấm đích để nhìn ngay bi cái dừng cách đích bao xa (người dẫn, phút 4:30).'},
      {h:'Mục tiêu ba mức: buổi, tháng, mùa', p:'Người dẫn chia mục tiêu thành ba mức, lấy cú trô làm ví dụ.\nMục tiêu buổi tập phải cụ thể và làm ngay: đánh đủ 30 lần cú số 75, ghi lại điểm ngắm, điểm chạm đầu cơ và lực đánh nào cho kết quả tốt nhất.\nMục tiêu tháng tạo đà: làm chủ ba cú trô khác nhau, vào bi đều và bi cái về ô đích.\nMục tiêu mùa cho hướng đi: xong mọi cú trô trong sách, chuyển sang bài tập trô, rồi tự tin dùng cú trô trong ván thật.\nMức sau dựng trên mức trước, nên bạn biết hôm nay, tháng này, mùa này mình làm gì (người dẫn, phút 5:21). (Xem "Đặt mục tiêu đúng cách".)'},
      {h:'Cách 3: ghi kết quả và báo cho người khác', p:'Người dẫn nêu một kết quả từ nghiên cứu về đặt mục tiêu: người thường xuyên theo dõi và báo tiến độ cho người khác đạt mục tiêu nhiều hơn hẳn người làm một mình. Tập một mình vẫn có thể có người cùng theo. Cách làm: tập xong nhắn cho một người bạn, ví dụ “Vừa xong cú số 144, vào 22 trên 30, phát hiện phải dùng nhiều xoáy ngang hơn”. Hãy báo điều đã học được, đừng chỉ báo việc định làm. Hay hơn nữa là vào một cộng đồng trên mạng rồi đăng kết quả tập; người dẫn giới thiệu ứng dụng của kênh cho việc này (người dẫn, phút 6:05).'},
      {h:'Vì sao báo kết quả kéo bạn ra bàn', p:'Theo người dẫn, khi báo kết quả, bạn có người đang chờ nghe; phát hiện của bạn có thể giúp người khác, và phát hiện của họ có thể giúp bạn; bạn thành một phần của việc lớn hơn chuyện đánh bi một mình. Sự ràng buộc ấy tạo lực kéo: bạn muốn ra bàn để có kết quả thật mà báo. Cộng cả ba cách, buổi tập thành thứ bạn mong chờ, tay nghề lên nhanh hơn, và bạn bắt đầu dọn được những ván trước đây không dọn nổi, vào được những cú trước đây làm bạn ngại (người dẫn, phút 6:53).'},
      {h:'Ba việc làm được ngay', p:'1) Chọn một cú đang yếu, xếp bi cố định, đánh 30 lần chia ba chặng: dò bằng cách đổi điểm ngắm, lực đánh, xoáy ngang; thu hẹp về hai ba cách tốt nhất; rồi lặp cách tốt nhất.\n2) Ghi chỗ bi cái dừng sau từng cú và đếm số cú đạt; vào gần như mọi cú thì làm bài khó lên, tới khi thành công quanh 85%.\n3) Viết ba mục tiêu cho buổi, tháng và mùa, rồi sau mỗi buổi nhắn một người bạn: cú nào, đạt bao nhiêu trên 30, học được điều gì.'},
      {h:'Nguồn', p:'Kênh YouTube Bullseye Billiards, video “3 Secrets to Pool Practice That Actually Pull You In”, dài khoảng 8 phút. Người nói là người đứng kênh, tác giả bộ sách bài tập Bullseye Billiards; video không nêu tên. Mốc phút lấy theo phụ đề tự sinh tiếng Anh.\nhttps://www.youtube.com/watch?v=boNmXVkC-64'},
    ]},
];
const IconArchive=()=>(<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="4" rx="1.6"/><path d="M5 8v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8"/><path d="M10 12h4"/></svg>);
const IconUnarchive=()=>(<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 14l-4-4l4-4"/><path d="M5 10h11a4 4 0 1 1 0 8h-1"/></svg>);
const IconStar=({on})=>(<svg viewBox="0 0 24 24" fill={on?'currentColor':'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3.6l2.55 5.17 5.7.83-4.13 4.02.98 5.68L12 16.6l-5.1 2.7.98-5.68L3.75 9.6l5.7-.83z"/></svg>);
const IconPin=({on})=>(<svg viewBox="0 0 24 24" fill={on?'currentColor':'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M8.5 4h7l-1 6 2.5 2.5v1.5h-11v-1.5l2.5-2.5z"/><path d="M12 14v6"/></svg>);
// Bảng tra tiêu đề bài → key, để nhận diện cụm (Xem "tên bài".) trong nội dung là link thật.
const KNOW_TITLE_TO_KEY=Object.fromEntries(KNOWLEDGE.map(a=>[a.title,a.key]));
// Dò các cụm "..." trong văn bản: khớp đúng tiêu đề một bài đã có thì biến thành link bấm mở bài đó;
// không khớp (vd tên gạch đầu dòng, hay "...ở tab Rèn luyện") thì giữ nguyên chữ thường.
// Riêng trong khuôn (Xem ...) còn nhận TIỀN TỐ DUY NHẤT của tiêu đề (bỏ nháy, không phân hoa thường),
// vì nội dung hay ghi tên rút gọn; chỗ mơ hồ (≥2 bài cùng tiền tố) thì không link. Khuôn
// (Xem "tên GẠCH" trong "tên BÀI") chỉ link cụm cuối, cụm đầu là gạch đầu dòng chứ không phải bài.
const knowNorm=s=>s.normalize('NFC').toLowerCase().replace(/["“”]/g,'').replace(/\s+/g,' ').trim();
const KNOW_NORM_TITLES=KNOWLEDGE.map(a=>[knowNorm(a.title),a.key]);
function knowKeyByPrefix(q){
  const n=knowNorm(q);
  if(!n) return null;
  const hit=KNOW_NORM_TITLES.filter(([t])=>t.startsWith(n));
  return hit.length===1?hit[0][1]:null;
}
function renderKnowText(text){
  const link=(part,key,i)=><span key={i} className="klink" onClick={(e)=>{e.stopPropagation();navToKnowArticle(key);}}>{part}</span>;
  return text.split(/(\(Xem[^)]*\))/g).map((seg,si)=>{
    const xem=/^\(Xem/.test(seg) && !/bài tập/.test(seg);
    const quoted=(seg.match(/"[^"]+"/g)||[]).length;
    let qi=0;
    return seg.split(/("[^"]+")/g).map((part,i)=>{
      if(part.charAt(0)==='"' && part.charAt(part.length-1)==='"'){
        qi++;
        let key=KNOW_TITLE_TO_KEY[part.slice(1,-1)];
        if(!key && xem && (qi===quoted || !/ trong /.test(seg))) key=knowKeyByPrefix(part.slice(1,-1));
        if(key) return link(part,key,si+'-'+i);
      }
      return part;
    });
  });
}
/* ---------- Bôi đen một đoạn trong bài Kiến thức → lưu thành câu Nhắc nhở ---------- */
// Tên cơ thủ của một bài hồ sơ, để quote lưu ra mang đúng tên người nói.
// Ưu tiên trường `who` nếu bài có khai; không có thì lấy phần trước dấu hai chấm
// của tiêu đề (khuôn hiện dùng: 'Gorst: quy trình bịt nỗi sợ trượt — hồ sơ từ …').
function tenCoThu(a){
  if(!a || a.tag!=='Cơ thủ') return null;
  if(a.who) return a.who;
  const i=(a.title||'').indexOf(':');
  if(i<1) return null;
  const t=a.title.slice(0,i).trim();
  return (t && t.length<=40) ? t : null;
}
// Bỏ cặp nháy kép bao ngoài — chỉ bỏ khi CẢ HAI đầu đều là nháy, vì đoạn bôi đen
// giữa chừng một câu trích thường chỉ dính một bên và bỏ lệch sẽ hỏng nghĩa.
function bocNhayKep(s){
  const mo='"“', dong='"”';
  if(s.length>2 && mo.indexOf(s[0])>=0 && dong.indexOf(s[s.length-1])>=0) return s.slice(1,-1).trim();
  return s;
}
const QUOTE_NGAN=12, QUOTE_DAI=500;
// Đọc vùng đang bôi đen; trả null nếu không nằm trong một bài Kiến thức, quá ngắn hoặc quá dài.
function docVungChon(){
  const sel=window.getSelection&&window.getSelection();
  if(!sel || sel.isCollapsed || !sel.rangeCount) return null;
  const txt=bocNhayKep(sel.toString().replace(/\s+/g,' ').trim());
  if(txt.length<QUOTE_NGAN || txt.length>QUOTE_DAI) return null;
  let n=sel.getRangeAt(0).commonAncestorContainer;
  if(n && n.nodeType===3) n=n.parentElement;
  const hop=n && n.closest ? n.closest('[data-know-key]') : null;
  if(!hop) return null;
  return {t:txt, key:hop.getAttribute('data-know-key')};
}
function LuuQuoteBar(){
  const [chon,setChon]=useState(null);   // {t,key} đoạn đang bôi đen
  const [bao,setBao]=useState('');       // câu báo sau khi lưu
  useEffect(()=>{
    let hen=null;
    const doc=()=>{ const c=docVungChon(); if(c){ setChon(c); setBao(''); } };
    const hoan=()=>{ clearTimeout(hen); hen=setTimeout(doc,180); };   // gộp các nhịp kéo tay
    document.addEventListener('selectionchange',hoan);
    return ()=>{ document.removeEventListener('selectionchange',hoan); clearTimeout(hen); };
  },[]);
  // Thanh KHÔNG tự ẩn khi mất vùng bôi đen. Trên điện thoại, hệ điều hành dựng menu riêng
  // (Chép · Chia sẻ · Tìm kiếm trên web) đè lên app, và cú chạm ra chỗ trống để dẹp menu ấy
  // cũng xoá luôn vùng chọn — ẩn theo vùng chọn là nút Lưu biến mất đúng lúc sắp bấm được.
  // Chỉ ẩn khi bấm Lưu/Bỏ chọn, hoặc sau 30 giây không đụng tới.
  useEffect(()=>{ if(!chon) return; const t=setTimeout(()=>setChon(null),30000); return ()=>clearTimeout(t); },[chon]);
  useEffect(()=>{ if(!bao) return; const t=setTimeout(()=>setBao(''),3200); return ()=>clearTimeout(t); },[bao]);
  const bai=chon?KNOWLEDGE.find(x=>x.key===chon.key):null;
  const ten=tenCoThu(bai);
  const boChon=()=>{ try{ window.getSelection().removeAllRanges(); }catch(e){} setChon(null); };
  const luu=()=>{
    if(!chon) return;
    const list=store.get('nc.customcues',[]);
    if(list.some(c=>c.t===chon.t) || CUES.some(c=>c.t===chon.t) || WAR_CUES.some(c=>c.t===chon.t)){
      setBao('Câu này đã có trong Nhắc nhở rồi.');
    }else{
      store.set('nc.customcues',[{tag:ten||'Kiến thức', t:chon.t, src:bai?bai.title:''},...list]);
      setBao(ten?('Đã lưu vào Nhắc nhở — ghi tên '+ten+'.'):'Đã lưu vào Nhắc nhở.');
    }
    boChon();
  };
  if(bao) return <div className="quotebar"><div className="qbao">✅ {bao}</div></div>;
  if(!chon) return null;
  return (
    // Giữ vùng bôi đen khi bấm bằng chuột; chạm tay thì không chặn, đã có nhịp chờ 600ms ở trên.
    <div className="quotebar" onPointerDown={e=>{ if(e.pointerType==='mouse') e.preventDefault(); }}>
      <div className="qnguon">{ten?('🎙️ Lời của '+ten):('📚 '+(bai?bai.title:'Kiến thức'))}</div>
      <div className="qtxt">“{chon.t}”</div>
      <div className="qacts">
        <button className="btn ghost sm" onClick={boChon}>Bỏ chọn</button>
        <button className="btn acc sm" style={{flex:1}} onClick={luu}>💾 Lưu vào Nhắc nhở</button>
      </div>
    </div>
  );
}
function KnowCard({a,defaultOpen,onArchive,archived,onFav,fav,onPin,pinned,navKey}){
  const [open,setOpen]=useState(!!defaultOpen);
  const elRef=useRef(null);
  // Link trỏ chéo dẫn tới bài này: MỞ bài trước, cuộn SAU. Cuộn lúc bài còn gập thì khi vừa đổi mục,
  // trang mới còn ngắn, trình duyệt kẹp vị trí cuộn rồi bỏ dở cú cuộn, bài đích nằm lệch cả trăm điểm ảnh
  // (đo 05/10/2026 trên trình duyệt chạy ngầm: từ mục Tâm lý bấm sang "Làm đối thủ “mất tay”" dừng ở -647).
  const cuonSauKhiMo=useRef(false);
  const cuonToi=()=>{ if(elRef.current) elRef.current.scrollIntoView({behavior:'smooth',block:'start'}); };
  useEffect(()=>{
    if(navKey && navKey===a.key){ if(open) cuonToi(); else { cuonSauKhiMo.current=true; setOpen(true); } }
  },[navKey]);
  useEffect(()=>{
    if(open && cuonSauKhiMo.current){ cuonSauKhiMo.current=false; cuonToi(); }
  },[open]);
  return (
    <div className="card drillC" ref={elRef}>
      <div className="drillH" onClick={()=>setOpen(o=>!o)}>
        <div className="dn" style={{flex:1,minWidth:0}}><b>{a.title}</b><small>{open?'thu gọn':'đọc'}</small></div>
        <div className="kacts">
          {onFav && <button className={"archbtn"+(fav?" on":"")} title={fav?'Bỏ yêu thích':'Yêu thích'} aria-label={fav?'Bỏ yêu thích':'Yêu thích'} onClick={(e)=>{e.stopPropagation();onFav();}}><IconStar on={fav}/></button>}
          {onPin && <button className={"archbtn"+(pinned?" on":"")} title={pinned?'Bỏ ghim':'Ghim lên đầu'} aria-label={pinned?'Bỏ ghim':'Ghim lên đầu'} onClick={(e)=>{e.stopPropagation();onPin();}}><IconPin on={pinned}/></button>}
          {onArchive && <button className="archbtn" title={archived?'Bỏ lưu trữ':'Lưu trữ bài này'} aria-label={archived?'Bỏ lưu trữ':'Lưu trữ bài này'} onClick={(e)=>{e.stopPropagation();onArchive();}}>{archived?<IconUnarchive/>:<IconArchive/>}</button>}
        </div>
        <span className="muted" style={{fontSize:'1rem',flex:'none'}}>{open?'▾':'▸'}</span>
      </div>
      {open &&
        // data-know-key: mốc để LuuQuoteBar biết đoạn bôi đen thuộc bài nào.
        <div className="drillB" data-know-key={a.key}>
          {a.intro && <div className="kv" style={{color:'var(--soft)',fontStyle:'italic'}}>{a.intro}</div>}
          {a.body.map((s,i)=>(
            <div key={i} className="kv">
              <b>{s.h}</b>
              <div className="preline" style={{marginTop:2}}>{renderKnowText(s.p)}</div>
            </div>))}
        </div>}
    </div>
  );
}
// Kiến thức phân theo mục (nhóm theo tag)
const KNOW_CATS=[
  {tag:'Chiến thuật', label:'🎯 Tư duy và chiến thuật'},
  {tag:'Kỹ thuật', label:'🎯 Kỹ thuật và điều bi'},
  {tag:'Thể trạng', label:'🔋 Thể trạng và sức bền'},
  {tag:'Dinh dưỡng', label:'🥗 Dinh dưỡng'},
  {tag:'Thể lực', label:'💪 Thể lực'},
  {tag:'Tâm lý', label:'🧠 Tâm lý'},
  {tag:'Cơ thủ', label:'🎙️ Cơ thủ'},
  {tag:'Kiến thức khác', label:'📺 Kiến thức khác'},
];
// Kiến thức Chiến thuật chia nhỏ theo dòng chảy một ván (bài lạ rơi vào "Khác").
const TAC_SUBCATS=[
  {label:'💡 Triết lý nền', keys:['tac_makeeasy','percent','energy']},
  {label:'🚀 Phá bi và mở ván', keys:['tac_break']},
  {label:'🗺️ Đọc bàn và chạy hình', keys:['tac_readtable','tac_readfast','tac_position_simple','tac_tangent','tac_natural','tac_speed','tac_planb']},
  {label:'⚖️ Chọn cú và phòng thủ', keys:['tac_riskreward','tac_safety','tac_hardballs','tac_kickbank']},
  {label:'🎛️ Quyền chủ động và nhịp trận', keys:['tac_initiative','tac_keepinit','tac_regain','tac_tempo']},
  {label:'🔍 Đối thủ và quản trận', keys:['tac_coldenemy','tac_racemgmt','tac_scouting']},
];
const TAC_INSUB=new Set(TAC_SUBCATS.flatMap(s=>s.keys));
// Kiến thức Kỹ thuật chia nhỏ theo chuỗi nhân quả của một cú đánh (bài lạ rơi vào "Khác").
const TECH_SUBCATS=[
  {label:'🗺️ Bản đồ và nền tảng cơ thể', keys:['tec_intro','tec_stroke','tec_stance','tec_bridge','tec_grip','tec_followthrough','tec_timing']},
  {label:'🎯 Điểm chạm và xoáy', keys:['tec_tipcontact','tec_miscue','tec_slideroll']},
  {label:'⚠️ Ba thứ làm lệch đường ngắm', keys:['tec_squirt','tec_swerve','tec_squerve','tec_throw','tec_cling','tec_aimcomp']},
  {label:'🎱 Bàn, băng và dụng cụ', keys:['tec_cloth','tec_rail','tec_equipment']},
  {label:'🔬 Ngắm, quy trình và tự hiệu chỉnh', keys:['tec_aiming','tec_preshot','tec_calibrate','tec_diagnose','tec_practice']},
];
const TECH_INSUB=new Set(TECH_SUBCATS.flatMap(s=>s.keys));
// Kiến thức Tâm lý chia nhỏ thành các nhóm con (mọi bài tag 'Tâm lý' đều phải nằm trong 1 nhóm; bài lạ rơi vào "Khác").
const PSY_SUBCATS=[
  {label:'🧭 Nền tảng và quy trình', keys:['psy_intro','psy_focus','psy_trust','psy_breath','psy_selftalk','psy_visual','psy_confidence','psy_flow','serious']},
  {label:'🎯 Trước trận và khởi động', keys:['psy_prematch','psy_slowstart']},
  {label:'🔥 Áp lực và khoảnh khắc quyết định', keys:['psy_pressure','psy_expect','psy_coldchance','psy_closeout','psy_stakes','psy_yips','psy_crowd']},
  {label:'💢 Cảm xúc, lỗi và phục hồi', keys:['psy_after','psy_variance','behind','psy_resilience']},
  {label:'♟️ Đối thủ và thế trận', keys:['psy_momentum','psy_shark','psy_pokerface','psy_handicap','psy_chair','psy_chairlong']},
  {label:'🎚️ Độ ổn định và phong độ đều', keys:['psy_consistency','psy_floor','psy_sameness','psy_decconsist','psy_varmeasure','psy_offtable','psy_awaytable','psy_tinker','psy_onegame','psy_layoff']},
  {label:'📈 Đường dài và rèn luyện', keys:['psy_stamina','psy_discipline','psy_goals','psy_burnout','psy_slump']},
];
const PSY_INSUB=new Set(PSY_SUBCATS.flatMap(s=>s.keys));
// Kiến thức Thể chất chia nhỏ theo dòng chảy một ngày chơi (bài lạ rơi vào "Khác").
// Nhóm theo CHỦ ĐỀ, không theo tag — tag ('Thể trạng'/'Dinh dưỡng'/'Thể lực') chỉ còn để lọc mục.
const PHYS_SUBCATS=[
  {label:'🔋 Sức bền và quản lý năng lượng', keys:['phy_intro','tired','allday','phy_sleep','phy_warmup','phy_recovery']},
  {label:'👁️ Mắt, tay và bệnh nghề nghiệp', keys:['phy_eyes','phy_tremor','phy_backpain','phy_substances']},
  {label:'🥗 Ăn uống và nước', keys:['nutrition','phy_caffeine','phy_hydration','phy_awayfood']},
  {label:'💪 Thể lực và phòng chấn thương', keys:['fitness','phy_program','phy_stretch']},
];
const PHYS_INSUB=new Set(PHYS_SUBCATS.flatMap(s=>s.keys));
function KnowledgeView(){
  const [archived,setArchived]=usePersist('nc.knowarchive',[]);
  const [pinned,setPinned]=usePersist('nc.knowpin',[]);
  const [fav,setFav]=usePersist('nc.knowfav',[]);
  const [showArch,setShowArch]=useState(false);
  const [favMode,setFavMode]=useState(false);
  const [sec,setSec]=useState('psy');   // 'psy' | 'coThu' | 'tactic' | 'tech' | 'phys' | 'other' — mỗi mảng là một phần riêng
  const [navTarget,setNavTarget]=useState(null); // key bài đang được link trỏ chéo dẫn tới — tự mở + cuộn tới
  const isArch=(k)=>archived.includes(k);
  const isPin=(k)=>pinned.includes(k);
  const isFav=(k)=>fav.includes(k);
  const toggleArch=(k)=>setArchived(prev=>prev.includes(k)?prev.filter(x=>x!==k):[...prev,k]);
  const togglePin=(k)=>setPinned(prev=>prev.includes(k)?prev.filter(x=>x!==k):[...prev,k]);
  const toggleFav=(k)=>setFav(prev=>prev.includes(k)?prev.filter(x=>x!==k):[...prev,k]);
  const cardProps=(a)=>({onArchive:()=>toggleArch(a.key),onPin:()=>togglePin(a.key),pinned:isPin(a.key),onFav:()=>toggleFav(a.key),fav:isFav(a.key),navKey:navTarget});
  const secOf=(a)=> a.tag==='Tâm lý' ? 'psy' : (a.tag==='Cơ thủ' ? 'coThu' : (a.tag==='Chiến thuật' ? 'tactic' : (a.tag==='Kỹ thuật' ? 'tech' : (a.tag==='Kiến thức khác' ? 'other' : 'phys'))));
  const inSec=(a)=> secOf(a)===sec;
  useEffect(()=>{
    const apply=(key)=>{
      const art=KNOWLEDGE.find(x=>x.key===key);
      if(!art) return;
      setSec(secOf(art));
      setFavMode(false);
      if(archived.includes(key)) setShowArch(true);
      setNavTarget(key);
    };
    const pending=takePendingKnowArt();
    if(pending) apply(pending);
    return subscribeKnowNav(apply);
  },[]);
  const archList=KNOWLEDGE.filter(a=>isArch(a.key));
  const pinList=KNOWLEDGE.filter(a=>isPin(a.key) && !isArch(a.key) && inSec(a));
  const favList=KNOWLEDGE.filter(a=>isFav(a.key) && !isArch(a.key));
  const secArch=archList.filter(inSec);
  const techOther=KNOWLEDGE.filter(a=>a.tag==='Kỹ thuật' && !TECH_INSUB.has(a.key) && !isArch(a.key) && !isPin(a.key));
  const psyOther=KNOWLEDGE.filter(a=>a.tag==='Tâm lý' && !PSY_INSUB.has(a.key) && !isArch(a.key) && !isPin(a.key));
  const tacOther=KNOWLEDGE.filter(a=>a.tag==='Chiến thuật' && !TAC_INSUB.has(a.key) && !isArch(a.key) && !isPin(a.key));
  const physOther=KNOWLEDGE.filter(a=>secOf(a)==='phys' && !PHYS_INSUB.has(a.key) && !isArch(a.key) && !isPin(a.key));
  const coThuList=KNOWLEDGE.filter(a=>a.tag==='Cơ thủ' && !isArch(a.key) && !isPin(a.key));
  const otherList=KNOWLEDGE.filter(a=>a.tag==='Kiến thức khác' && !isArch(a.key) && !isPin(a.key));
  return (
    <div style={{display:'flex',flexDirection:'column',flex:1}}>
      <div className="h">Kiến thức bi-a</div>
      <div className="tsub">Chạm để mở/đóng. ⭐ yêu thích · 📌 ghim lên đầu · 🗄 lưu trữ cho gọn.</div>
      <div className="tsub">Bôi đen một đoạn trong bài để lưu thành câu Nhắc nhở. Đoạn lấy từ bài cơ thủ được ghi kèm tên người nói.</div>
      {favList.length>0 &&
        <div className="presets" style={{justifyContent:'flex-start',margin:'2px 0 6px'}}>
          <button className={'chip'+(!favMode?' on':'')} onClick={()=>setFavMode(false)}>Duyệt theo mục</button>
          <button className={'chip'+(favMode?' on':'')} onClick={()=>setFavMode(true)}>⭐ Yêu thích ({favList.length})</button>
        </div>}
      {favMode
        ? <div className="list">
            {favList.map(a=><KnowCard key={a.key} a={a} {...cardProps(a)}/>)}
          </div>
        : <>
            <div className="catbar wrap" style={{marginTop:2,marginBottom:4}}>
              <button className={'chip'+(sec==='psy'?' on':'')} onClick={()=>setSec('psy')}>🧠 Tâm lý</button>
              <button className={'chip'+(sec==='coThu'?' on':'')} onClick={()=>setSec('coThu')}>🎙️ Cơ thủ</button>
              <button className={'chip'+(sec==='tactic'?' on':'')} onClick={()=>setSec('tactic')}>🎯 Tư duy và chiến thuật</button>
              <button className={'chip'+(sec==='tech'?' on':'')} onClick={()=>setSec('tech')}>🎯 Kỹ thuật và điều bi</button>
              <button className={'chip'+(sec==='phys'?' on':'')} onClick={()=>setSec('phys')}>💪 Thể chất và dinh dưỡng</button>
              <button className={'chip'+(sec==='other'?' on':'')} onClick={()=>setSec('other')}>📺 Kiến thức khác</button>
            </div>
            {pinList.length>0 &&
              <div>
                <div className="h2">📌 Đã ghim</div>
                <div className="list">
                  {pinList.map(a=><KnowCard key={a.key} a={a} {...cardProps(a)}/>)}
                </div>
              </div>}
            {sec==='tech'
              ? <>
                  {TECH_SUBCATS.map(sc=>{
                    const arts=KNOWLEDGE.filter(a=>a.tag==='Kỹ thuật' && sc.keys.includes(a.key) && !isArch(a.key) && !isPin(a.key));
                    if(!arts.length) return null;
                    return (
                      <div key={sc.label}>
                        <div className="h2">{sc.label}</div>
                        <div className="list">
                          {arts.map(a=><KnowCard key={a.key} a={a} defaultOpen={a.key==='tec_intro'} {...cardProps(a)}/>)}
                        </div>
                      </div>);
                  })}
                  {techOther.length>0 &&
                    <div>
                      <div className="h2">🗂️ Khác</div>
                      <div className="list">
                        {techOther.map(a=><KnowCard key={a.key} a={a} {...cardProps(a)}/>)}
                      </div>
                    </div>}
                </>
              : sec==='tactic'
              ? <>
                  {TAC_SUBCATS.map(sc=>{
                    const arts=KNOWLEDGE.filter(a=>a.tag==='Chiến thuật' && sc.keys.includes(a.key) && !isArch(a.key) && !isPin(a.key));
                    if(!arts.length) return null;
                    return (
                      <div key={sc.label}>
                        <div className="h2">{sc.label}</div>
                        <div className="list">
                          {arts.map(a=><KnowCard key={a.key} a={a} defaultOpen={a.key==='tac_makeeasy'} {...cardProps(a)}/>)}
                        </div>
                      </div>);
                  })}
                  {tacOther.length>0 &&
                    <div>
                      <div className="h2">🗂️ Khác</div>
                      <div className="list">
                        {tacOther.map(a=><KnowCard key={a.key} a={a} {...cardProps(a)}/>)}
                      </div>
                    </div>}
                </>
              : sec==='coThu'
              ? <div>
                  <div className="h2">🎙️ Học từ cơ thủ đỉnh cao</div>
                  {coThuList.length
                    ? <div className="list">{coThuList.map(a=><KnowCard key={a.key} a={a} {...cardProps(a)}/>)}</div>
                    : <div className="tsub" style={{marginTop:2}}>Chưa có bài nào. Mỗi ngày app sẽ tự thêm dần.</div>}
                </div>
              : sec==='other'
              ? <div>
                  <div className="h2">📺 Rút từ phỏng vấn trên YouTube</div>
                  <div className="tsub" style={{marginTop:0,marginBottom:6}}>Tổng hợp từ các buổi phỏng vấn huấn luyện viên và cơ thủ, mỗi ý ghi rõ ai nói, ở tập nào.</div>
                  {otherList.length
                    ? <div className="list">{otherList.map(a=><KnowCard key={a.key} a={a} {...cardProps(a)}/>)}</div>
                    : <div className="tsub" style={{marginTop:2}}>Chưa có bài nào.</div>}
                </div>
              : sec==='phys'
              ? <>
                  {PHYS_SUBCATS.map(sc=>{
                    const arts=KNOWLEDGE.filter(a=>secOf(a)==='phys' && sc.keys.includes(a.key) && !isArch(a.key) && !isPin(a.key));
                    if(!arts.length) return null;
                    return (
                      <div key={sc.label}>
                        <div className="h2">{sc.label}</div>
                        <div className="list">
                          {arts.map(a=><KnowCard key={a.key} a={a} defaultOpen={a.key==='phy_intro'} {...cardProps(a)}/>)}
                        </div>
                      </div>);
                  })}
                  {physOther.length>0 &&
                    <div>
                      <div className="h2">🗂️ Khác</div>
                      <div className="list">
                        {physOther.map(a=><KnowCard key={a.key} a={a} {...cardProps(a)}/>)}
                      </div>
                    </div>}
                </>
              : <>
                  {PSY_SUBCATS.map(sc=>{
                    const arts=KNOWLEDGE.filter(a=>a.tag==='Tâm lý' && sc.keys.includes(a.key) && !isArch(a.key) && !isPin(a.key));
                    if(!arts.length) return null;
                    return (
                      <div key={sc.label}>
                        <div className="h2">{sc.label}</div>
                        <div className="list">
                          {arts.map(a=><KnowCard key={a.key} a={a} defaultOpen={a.key==='psy_intro'} {...cardProps(a)}/>)}
                        </div>
                      </div>);
                  })}
                  {psyOther.length>0 &&
                    <div>
                      <div className="h2">🗂️ Khác</div>
                      <div className="list">
                        {psyOther.map(a=><KnowCard key={a.key} a={a} {...cardProps(a)}/>)}
                      </div>
                    </div>}
                </>}
            {secArch.length>0 &&
              <div style={{marginTop:16}}>
                <div className="h2" style={{cursor:'pointer',display:'flex',alignItems:'center',gap:8}} onClick={()=>setShowArch(s=>!s)}>
                  <span style={{flex:1}}>🗄️ Lưu trữ ({secArch.length})</span>
                  <span className="muted" style={{fontSize:'0.9375rem'}}>{showArch?'▾':'▸'}</span>
                </div>
                {showArch
                  ? <>
                      <div className="list">
                        {secArch.map(a=><KnowCard key={a.key} a={a} onArchive={()=>toggleArch(a.key)} archived={true} navKey={navTarget}/>)}
                      </div>
                      <button className="btn ghost wide" style={{marginTop:8}} onClick={()=>setArchived(prev=>prev.filter(k=>!secArch.some(a=>a.key===k)))}>↺ Bỏ lưu trữ tất cả ({secArch.length})</button>
                    </>
                  : <div className="tsub" style={{marginTop:2}}>Chạm để xem {secArch.length} bài đã lưu trữ.</div>}
              </div>}
          </>}
    </div>
  );
}
// Thẻ ôn luyện: mỗi mục (h) trong mọi bài Kiến thức = 1 thẻ (mặt trước = tên mục, mặt sau = nội dung).
const KNOW_CARDS=KNOWLEDGE.flatMap(a=>a.body.map((s,i)=>({id:a.key+'#'+i, akey:a.key, cat:a.tag, article:a.title, front:s.h, back:s.p})));
function KnowReview(){
  const [rev,setRev]=usePersist('nc.knowrev',{});
  const [cat,setCat]=useState('all');
  const [queue,setQueue]=useState([]);
  const [pos,setPos]=useState(0);
  const [flip,setFlip]=useState(false);
  const boxOf=(id)=>rev[id]||1;   // hộp Leitner 1–5: 1 = chưa thuộc, ≥4 = đã thuộc
  const build=(c)=> KNOW_CARDS.filter(k=>c==='all'||k.cat===c)
    .map((k,i)=>({k,i})).sort((a,b)=>(boxOf(a.k.id)-boxOf(b.k.id))||(a.i-b.i)).map(x=>x.k);
  useEffect(()=>{ setQueue(build(cat)); setPos(0); setFlip(false); },[cat]);
  const restart=()=>{ setQueue(build(cat)); setPos(0); setFlip(false); };
  const answer=(known)=>{ const c=queue[pos]; if(c){ const nb=known?Math.min(5,boxOf(c.id)+1):1; setRev(prev=>({...prev,[c.id]:nb})); } setFlip(false); setPos(p=>p+1); };
  const card=queue[pos];
  const catCards=KNOW_CARDS.filter(k=>cat==='all'||k.cat===cat);
  const learned=catCards.filter(k=>boxOf(k.id)>=4).length;
  const cats=[['all','Tất cả'],...KNOW_CATS.map(c=>[c.tag,c.tag])];
  return (
    <div style={{display:'flex',flexDirection:'column',flex:1}}>
      <div className="h">🎴 Ôn luyện kiến thức</div>
      <div className="tsub">Nhớ lại trong đầu rồi lật thẻ kiểm tra. Thẻ bấm “Chưa nhớ” sẽ được ôn lại nhiều hơn.</div>
      <div className="catbar" style={{marginTop:8}}>
        {cats.map(([k,l])=><button key={k} className={'chip'+(cat===k?' on':'')} onClick={()=>setCat(k)}>{l}</button>)}
      </div>
      <div className="statstrip">
        <div className="stat"><b style={{color:'var(--gold)'}}>{learned}/{catCards.length}</b><small>đã thuộc</small></div>
        <div className="stat"><b>{queue.length?(card?pos+1:queue.length):0}/{queue.length}</b><small>thẻ</small></div>
      </div>
      {!card
        ? <div className="card" style={{padding:'28px 18px',textAlign:'center',marginTop:10}}>
            <div style={{fontSize:'2.5rem',marginBottom:8}}>🎉</div>
            <div style={{fontWeight:800,color:'var(--soft)',marginBottom:6}}>Xong lượt ôn!</div>
            <div className="muted small" style={{marginBottom:14}}>Ôn lại nhiều lần giúp nhớ sâu và lâu hơn.</div>
            <button className="btn acc" onClick={restart}>🔁 Ôn lại</button>
          </div>
        : <>
          <div className="card" data-know-key={card.akey} onClick={()=>setFlip(f=>!f)} style={{padding:18,marginTop:10,minHeight:190,display:'flex',flexDirection:'column',cursor:'pointer'}}>
            <div className="muted small" style={{fontWeight:800}}>{card.cat} · {card.article}</div>
            <div style={{fontWeight:800,fontSize:'1.125rem',color:'var(--soft)',margin:'10px 0 6px',lineHeight:1.35}}>{card.front}</div>
            {!flip
              ? <div className="muted" style={{marginTop:'auto',fontSize:'0.8125rem',fontStyle:'italic'}}>Nhớ lại trong đầu, rồi chạm để xem đáp án.</div>
              : <div className="preline" style={{fontSize:'0.84375rem',lineHeight:1.6,marginTop:4}}>{renderKnowText(card.back)}</div>}
          </div>
          {flip
            ? <div className="rowbtns" style={{marginTop:12}}>
                <button className="btn ghost" style={{flex:1,color:'var(--danger)'}} onClick={()=>answer(false)}>❌ Chưa nhớ</button>
                <button className="btn acc" style={{flex:1}} onClick={()=>answer(true)}>✅ Nhớ rồi</button>
              </div>
            : <button className="btn wide" style={{marginTop:12}} onClick={()=>setFlip(true)}>👁 Xem đáp án</button>}
        </>}
    </div>
  );
}
function KnowTab(){
  const opts=orderedOpts('know');
  const [seg,setSeg]=useState(()=>takePendingSeg('know', opts[0][0]));
  useEffect(()=>{ _setKnowSeg=setSeg; return ()=>{ if(_setKnowSeg===setSeg) _setKnowSeg=null; }; },[]);
  return (
    <div style={{display:'flex',flexDirection:'column',flex:1}}>
      <Seg val={seg} set={setSeg} opts={opts}/>
      {seg==='read' && <KnowledgeView/>}
      {seg==='review' && <KnowReview/>}
      <LuuQuoteBar/>
    </div>
  );
}

/* ================= Trước trận ================= */
function PreMatch(){
  const [g,setG]=useState(false);
  return (
    <div style={{display:'flex',flexDirection:'column',gap:18,flex:1}}>
      <MindsetQuotes/>

      <div>
        <div className="h"><IcoTab n="giancơ" size={17}/>Khởi động và giãn cơ</div>
        <div className="tsub" style={{marginTop:2}}>Làm nóng cổ tay, vai, cổ khoảng 2 phút để tay mượt và tránh chấn thương.</div>
        {!g ? <>
          <div style={{marginTop:8,display:'flex',flexWrap:'wrap',gap:6}}>
            {STRETCHES.map((s,i)=>(
              <span key={i} style={{fontSize:'0.78125rem',fontWeight:700,padding:'6px 10px',background:'var(--card2)',border:'1px solid var(--line)',borderRadius:9,whiteSpace:'nowrap'}}>
                {s.n} <span className="muted" style={{fontWeight:600}}>{s.s}s</span>
              </span>))}
          </div>
          <button className="btn acc wide" style={{marginTop:12}} onClick={()=>setG(true)}>▶ Khởi động theo nhịp</button>
        </> : <GuidedStretch onDone={()=>setG(false)}/>}
      </div>

      <div>
        <div className="h"><IcoTab n="nhac" size={17}/>Nhạc</div>
        <div className="tsub" style={{marginTop:2}}>Dán đường dẫn danh sách nhạc Spotify hoặc YouTube để mở nhanh trước hoặc giữa trận.</div>
        <MusicLinks/>
      </div>
      <div style={{height:6}}/>
    </div>
  );
}
function GuidedStretch({onDone}){
  const cum=[]; let acc=0; STRETCHES.forEach(s=>{ acc+=s.s; cum.push(acc); });
  const total=acc;
  const [t,setT]=useState(0);
  const ref=useRef(null), lastIdx=useRef(0);
  useEffect(()=>{ ref.current=setInterval(()=>setT(x=>x+1),1000); return ()=>clearInterval(ref.current); },[]);
  const done=t>=total;
  let idx=cum.findIndex(c=>t<c); if(idx<0) idx=STRETCHES.length-1;
  const left=Math.max(0,cum[idx]-t);
  useEffect(()=>{
    if(done){ clearInterval(ref.current); if(lastIdx.current>=0){ lastIdx.current=-1; buzz([200,80,300]); beep(440,0.18,0.5);} return; }
    if(idx!==lastIdx.current){ if(lastIdx.current>=0&&t>0){ buzz(140); beep(620,0.1,0.4); } lastIdx.current=idx; }
  });
  if(done) return (
    <div className="card" style={{padding:18,textAlign:'center',marginTop:8}}>
      <div style={{fontSize:'2.375rem'}}>✅</div>
      <div style={{fontWeight:800,fontSize:'1rem',margin:'6px 0'}}>Xong khởi động, sẵn sàng vào bàn!</div>
      <button className="btn ghost wide" onClick={onDone}>Đóng</button>
    </div>
  );
  const cur=STRETCHES[idx];
  return (
    <div className="card" style={{padding:18,textAlign:'center',marginTop:8}}>
      <div className="muted small">Động tác {idx+1}/{STRETCHES.length}</div>
      <div style={{fontWeight:900,fontSize:'1.3125rem',margin:'4px 0'}}>{cur.n}</div>
      <div className="muted" style={{fontSize:'0.8125rem',minHeight:34,lineHeight:1.4}}>{cur.h}</div>
      <div style={{fontSize:'3.25rem',fontWeight:900,color:'var(--gold)',fontVariantNumeric:'tabular-nums',lineHeight:1}}>{left}</div>
      <button className="btn ghost wide" style={{marginTop:8}} onClick={onDone}>Dừng</button>
    </div>
  );
}
function MindsetQuotes(){
  const [list,save]=usePersist('nc.mindsetquotes',[]);
  const [newT,setNewT]=useState('');
  const [addOpen,setAddOpen]=useState(false);
  const [idx,setIdx]=useState(0);
  useEffect(()=>{ if(list.length>1) setIdx(Math.floor(Math.random()*list.length)); },[]);
  const cur=list[idx]||null;
  const next=()=>{ if(list.length<2) return; let n=idx; while(n===idx) n=Math.floor(Math.random()*list.length); setIdx(n); };
  const add=()=>{ const t=newT.trim(); if(t && !list.some(x=>x.t===t)){ save([{id:uid('mq'),t},...list]); setIdx(0); } setNewT(''); setAddOpen(false); };
  const del=(id)=>{ const l=list.filter(x=>x.id!==id); save(l); setIdx(v=>Math.max(0,Math.min(v,l.length-1))); };
  return (
    <div>
      {cur ? (
        <div className="card mqhero" onClick={next}>
          <div className="mqlabel"><IcoTab n="kiem" size={15}/>Tâm thế thi đấu</div>
          <div className="mqtext">{cur.t}</div>
          <div className="mqhint">{list.length>1?'chạm để đổi câu · '+list.length+' câu':'khẩu quyết của bạn'}</div>
        </div>
      ) : (
        <div className="card mqhero mqempty" onClick={()=>setAddOpen(true)}>
          <div className="mqlabel"><IcoTab n="kiem" size={15}/>Tâm thế thi đấu</div>
          <div className="mqtext" style={{fontSize:'clamp(0.9375rem,3.9vw,1.125rem)',fontWeight:700,color:'var(--soft)',lineHeight:1.4}}>Thêm khẩu quyết chiến đấu của bạn để thấy ngay mỗi lần mở app.</div>
        </div>
      )}
      {addOpen ? (
        <div className="editrow" style={{marginTop:10}}>
          <input value={newT} autoFocus onChange={e=>setNewT(e.target.value)} onKeyDown={e=>{ if(e.key==='Enter') add(); }} placeholder="Nhập khẩu quyết của bạn…"/>
          <button className="btn acc" style={{flex:'0 0 auto'}} onClick={add}>Thêm</button>
        </div>
      ) : (
        <div style={{display:'flex',gap:8,marginTop:10}}>
          <button className="btn acc" style={{flex:1}} onClick={()=>setAddOpen(true)}>＋ Thêm câu</button>
          {cur && <button className="btn ghost" style={{flex:'0 0 auto',color:'var(--danger)'}} onClick={()=>del(cur.id)}>🗑</button>}
        </div>
      )}
    </div>
  );
}
function platformIco(u){ if(/spotify/i.test(u)) return '🟢'; if(/youtu/i.test(u)) return '▶️'; return '🔗'; }
function platformName(u){ if(/spotify/i.test(u)) return 'Spotify'; if(/youtu/i.test(u)) return 'YouTube'; return 'Đường dẫn nhạc'; }
function MusicLinks({kkey}){
  const KK=kkey||'nc.music';
  const [list,save]=usePersist(KK,[]);
  const [url,setUrl]=useState(''); const [label,setLabel]=useState('');
  const add=()=>{ let u=url.trim(); if(!u) return; if(!/^https?:\/\//i.test(u)) u='https://'+u;
    save([{id:uid('mu'),url:u,label:label.trim()||platformName(u)},...list]); setUrl(''); setLabel(''); };
  const del=(id)=>save(list.filter(x=>x.id!==id));
  return (
    <div style={{marginTop:8}}>
      <div className="editrow"><input value={label} onChange={e=>setLabel(e.target.value)} placeholder="Tên (ví dụ: Máu chiến)" style={{flex:'0 0 36%'}}/>
        <input value={url} onChange={e=>setUrl(e.target.value)} placeholder="Dán đường dẫn Spotify hoặc YouTube"/></div>
      <button className="btn ghost wide" onClick={add} style={{marginBottom:10}}>＋ Thêm đường dẫn</button>
      {list.length===0
        ? <div className="muted small">Chưa có đường dẫn. Dán đường dẫn danh sách nhạc của bạn ở trên để mở nhanh.</div>
        : <div className="list">
            {list.map(m=>(
              <div key={m.id} className="musicRow">
                <span style={{fontSize:'1.25rem'}}>{platformIco(m.url)}</span>
                <a href={m.url} target="_blank" rel="noopener noreferrer" className="musicLink">{m.label||m.url}</a>
                <button onClick={()=>del(m.id)} className="xbtn">✕</button>
              </div>))}
          </div>}
    </div>
  );
}
function MyTips(){
  const [list,save]=usePersist('nc.tips',[]);
  const [txt,setTxt]=useState('');
  const [editId,setEditId]=useState(null);
  const submit=()=>{ const t=txt.trim(); if(!t) return;
    if(editId){ save(list.map(x=>x.id===editId?{...x,t}:x)); setEditId(null); }
    else save([{id:uid('tip'),t},...list]);
    setTxt(''); };
  const startEdit=(it)=>{ setEditId(it.id); setTxt(it.t); };
  const del=(id)=>{ save(list.filter(x=>x.id!==id)); if(editId===id){setEditId(null);setTxt('');} };
  return (
    <div>
      <div className="editrow"><input value={txt} onChange={e=>setTxt(e.target.value)}
        placeholder="Ví dụ: Giữ cơ sau khi đánh · mắt ở bi mục tiêu" onKeyDown={e=>{ if(e.key==='Enter') submit(); }}/></div>
      <div style={{display:'flex',gap:8,marginBottom:10}}>
        <button className="btn ghost" style={{flex:1}} onClick={submit}>{editId?'💾 Lưu sửa':'＋ Thêm ghi nhớ'}</button>
        {editId && <button className="chip" onClick={()=>{setEditId(null);setTxt('');}}>Huỷ</button>}
      </div>
      {list.length===0
        ? <div className="muted small">Ghi lại những điều muốn tự nhắc về cách chơi đúng, hiện ngay đây mỗi buổi tập.</div>
        : <div className="list">
            {list.map(t=>(
              <div key={t.id} className="card" style={{padding:'11px 13px',display:'flex',gap:10,alignItems:'flex-start'}}>
                <span style={{color:'var(--gold)',fontSize:'1rem',flex:'none'}}>📌</span>
                <div className="preline" style={{flex:1,fontSize:'0.875rem',lineHeight:1.5}}>{t.t}</div>
                <button onClick={()=>startEdit(t)} className="chip" style={{flex:'none'}}>✎</button>
                <button onClick={()=>del(t.id)} className="xbtn">✕</button>
              </div>))}
          </div>}
    </div>
  );
}
function GhostSection({ghost,setGhost}){
  const [types,setTypes]=useState(()=>{ const t=store.get('nc.ghostTypes',[]); return t.length?t:[{id:'def',name:'Ghost 9-bi'}]; });
  const [editId,setEditId]=useState(null);      // mở lịch sử để sửa
  const [renameId,setRenameId]=useState(null);
  const [nmeta,setNmeta]=useState('');          // tên đang nhập (thêm/đổi tên)
  const [adding,setAdding]=useState(false);
  const saveTypes=(l)=>{ setTypes(l); store.set('nc.ghostTypes',l); };
  const saveG=(l)=>{ setGhost(l); store.set('nc.ghost',l); };
  const add=(won,type)=>saveG([{id:uid('g'),date:todayStr(),won,type},...ghost]);
  const toggleRes=(id)=>saveG(ghost.map(g=>g.id===id?{...g,won:!g.won}:g));
  const delRes=(id)=>saveG(ghost.filter(g=>g.id!==id));
  const recsOf=(id)=>ghost.filter(g=>(g.type||'def')===id);
  const addType=()=>{ const n=nmeta.trim(); if(!n) return; saveTypes([...types,{id:uid('gt'),name:n}]); setNmeta(''); setAdding(false); };
  const rename=(id)=>{ const n=nmeta.trim(); if(!n) return; saveTypes(types.map(t=>t.id===id?{...t,name:n}:t)); setRenameId(null); setNmeta(''); };
  const delType=(id)=>{ if(!window.confirm('Xoá bài Ghost này cùng toàn bộ kết quả?')) return; saveTypes(types.filter(t=>t.id!==id)); saveG(ghost.filter(g=>(g.type||'def')!==id)); };
  return (
    <div>
      <div className="tsub" style={{marginTop:0}}>Ghost (đánh với đối thủ ảo): phá rồi dọn sạch một lượt, trượt là thua. Tự tạo các bài Ghost (9-bi, 10-bi…) và ghi kết quả.</div>
      {types.map(t=>{ const rs=recsOf(t.id), r20=rs.slice(0,20), w=r20.filter(x=>x.won).length, rate=r20.length?Math.round(w/r20.length*100):null;
        return (
        <div key={t.id} className="card" style={{padding:'12px 14px',marginTop:8}}>
          <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:8}}>
            <div style={{minWidth:0}}><b>{t.name}</b> <span className="muted small">{rate!=null? rate+'% ('+w+'/'+r20.length+')':'chưa có'}</span></div>
            <div style={{display:'flex',gap:8,flex:'none'}}>
              <button className="chip" onClick={()=>{ setRenameId(renameId===t.id?null:t.id); setNmeta(t.name); }}>✎</button>
              <button className="xbtn" onClick={()=>delType(t.id)}>✕</button>
            </div>
          </div>
          {renameId===t.id &&
            <div className="editrow" style={{marginTop:8}}>
              <input value={nmeta} onChange={e=>setNmeta(e.target.value)} placeholder="Tên bài Ghost"/>
              <button className="chip" onClick={()=>rename(t.id)}>Lưu</button>
            </div>}
          {r20.length>0 && <div style={{marginTop:8}}>{r20.slice(0,16).map((x,i)=><span key={i} className={'dot '+(x.won?'W':'L')}/>)}</div>}
          <div className="ghostform">
            <button className="btn acc sm" onClick={()=>add(true,t.id)}>👍 Thắng</button>
            <button className="btn ghost sm" onClick={()=>add(false,t.id)}>👎 Thua</button>
            {rs.length>0 && <button className="chip" style={{marginLeft:'auto'}} onClick={()=>setEditId(editId===t.id?null:t.id)}>{editId===t.id?'Xong':'✎ Sửa kết quả'}</button>}
          </div>
          {editId===t.id &&
            <div className="list" style={{marginTop:8}}>
              {rs.slice(0,30).map(g=>(
                <div key={g.id} style={{display:'flex',alignItems:'center',gap:10,padding:'7px 10px',border:'1px solid var(--line)',borderRadius:10}}>
                  <span className="muted small" style={{flex:1}}>{fmtDate(g.date)}</span>
                  <button className={'chip'+(g.won?' on':'')} onClick={()=>toggleRes(g.id)}>{g.won?'Thắng':'Thua'}</button>
                  <button className="xbtn" onClick={()=>delRes(g.id)}>✕</button>
                </div>))}
            </div>}
        </div>); })}
      {adding
        ? <div className="editrow" style={{marginTop:10}}>
            <input value={nmeta} onChange={e=>setNmeta(e.target.value)} placeholder="Ví dụ: Ghost 10-bi · Ghost phá-dọn"/>
            <button className="chip" onClick={addType}>Thêm</button>
            <button className="chip" onClick={()=>{setAdding(false);setNmeta('');}}>✕</button>
          </div>
        : <button className="btn ghost wide" style={{marginTop:10}} onClick={()=>{setAdding(true);setNmeta('');}}>＋ Thêm bài Ghost</button>}
    </div>
  );
}
/* ================= Reset (trấn an tức thì) ================= */
function ResetOverlay({close}){
  const line=useRef(RESET_LINES[Math.floor((Date.now()/1000)%RESET_LINES.length)]).current;
  const cyc=RESET_PHASES.reduce((s,p)=>s+p[1],0);
  const cycles=2, total=cyc*cycles;
  const [t,setT]=useState(0);
  const ref=useRef(null), lastPi=useRef(-1);
  useEffect(()=>{ try{ const el=document.documentElement; if(el.requestFullscreen) el.requestFullscreen().catch(()=>{}); }catch(e){}
    return ()=>{ try{ if(document.fullscreenElement&&document.exitFullscreen) document.exitFullscreen().catch(()=>{}); }catch(e){} }; },[]);
  useEffect(()=>{ ref.current=setInterval(()=>setT(x=>Math.round((x+0.1)*10)/10),100); return ()=>clearInterval(ref.current); },[]);
  const done=t>=total;
  const inCyc=t%cyc; let a=0, ph=RESET_PHASES[0], pi=0;
  for(let i=0;i<RESET_PHASES.length;i++){ if(inCyc<a+RESET_PHASES[i][1]){ ph=RESET_PHASES[i]; pi=i; break; } a+=RESET_PHASES[i][1]; }
  useEffect(()=>{ if(done){ clearInterval(ref.current); return; } if(pi!==lastPi.current){ lastPi.current=pi; buzz(50); } });
  const breathsLeft=Math.max(1,cycles-Math.floor(t/cyc));
  return (
    <div className="scOverlay" style={{background:'var(--bg)',gap:22}} onClick={(e)=>{ if(done) close(); }}>
      <button className="scClose" onClick={(e)=>{e.stopPropagation();close();}} aria-label="Đóng">✕</button>
      <div className="resetLine">{line}</div>
      <div className="orb" style={{width:'min(58vw,220px)',transform:`scale(${done?1.05:ph[2]})`,transitionDuration:done?'.6s':ph[1]+'s'}}>
        <div><div className="ph">{done?'Sẵn sàng':ph[0]}</div></div>
      </div>
      {done
        ? <button className="btn acc" style={{maxWidth:260}} onClick={close}>Tôi ổn rồi, vào bàn</button>
        : <div className="scHint">Theo nhịp thở · còn {breathsLeft} hơi</div>}
    </div>
  );
}

/* ===== Neo mắt — thu nhỏ tiêu điểm (reset chú ý nhanh nhất) ===== */
const ANCHOR_LINES={
  xa:'Thở hắt ra một hơi thật dài, buông vai xuống.',
  neo:'Cả thế giới thu lại còn một điểm. Giữ mắt trên điểm đó, đừng để trôi.',
  done:'Điểm chạm. Vào bàn.'
};
// [nhãn, số giây, scale đích, thời gian chuyển]
const ANCHOR_PH=[['xa',4,0.5,3.6],['neo',5,0.13,0.7]];
function FocusAnchor(){
  const [run,setRun]=useState(false);
  if(run) return <AnchorRun close={()=>setRun(false)}/>;
  return (
    <div style={{display:'flex',flexDirection:'column',flex:1}}>
      <div className="h">Neo mắt: thu nhỏ tiêu điểm</div>
      <div className="tsub">Khi thấy mình tuột tập trung, hoặc bị đám đông và ánh mắt làm phân tâm, thở ra một hơi thật dài rồi <b>neo mắt vào một điểm</b> cho tới khi xung quanh mờ đi. Khoảng 10 giây là kéo được chú ý trở lại.</div>
      <div className="card" style={{alignItems:'center',textAlign:'center',gap:12,padding:'22px 16px'}}>
        <div style={{fontSize:'2.625rem',lineHeight:1}}>🎯</div>
        <div className="preline" style={{color:'var(--soft)',fontSize:'0.875rem',maxWidth:300,lineHeight:1.55}}>Xả một hơi, để thế giới thu về một điểm, rồi mang sự tập trung đó vào cú đánh. Vào bàn, chọn ngay một điểm thật (một chấm trên bi hoặc điểm chạm) và giữ mắt trên điểm đó.</div>
        <button className="btn acc wide" style={{maxWidth:260}} onClick={()=>setRun(true)}>▶ Bắt đầu · 10 giây</button>
      </div>
    </div>
  );
}
function AnchorRun({close}){
  const total=ANCHOR_PH.reduce((s,p)=>s+p[1],0);
  const [t,setT]=useState(0);
  const [armed,setArmed]=useState(false);
  const ref=useRef(null), lastPi=useRef(-1);
  useEffect(()=>{ try{ const el=document.documentElement; if(el.requestFullscreen) el.requestFullscreen().catch(()=>{}); }catch(e){}
    return ()=>{ try{ if(document.fullscreenElement&&document.exitFullscreen) document.exitFullscreen().catch(()=>{}); }catch(e){} }; },[]);
  useEffect(()=>{ const id=setTimeout(()=>setArmed(true),60); return ()=>clearTimeout(id); },[]);
  useEffect(()=>{ ref.current=setInterval(()=>setT(x=>Math.round((x+0.1)*10)/10),100); return ()=>clearInterval(ref.current); },[]);
  const done=t>=total;
  let acc=0, ph=ANCHOR_PH[0], pi=0;
  for(let i=0;i<ANCHOR_PH.length;i++){ if(t<acc+ANCHOR_PH[i][1]){ ph=ANCHOR_PH[i]; pi=i; break; } acc+=ANCHOR_PH[i][1]; }
  useEffect(()=>{ if(done){ clearInterval(ref.current); return; } if(pi!==lastPi.current){ lastPi.current=pi; buzz(50); } });
  const key=done?'done':ph[0];
  const scale=!armed?1.3:(done?0.13:ph[2]);
  const dur=!armed?0.3:(done?0.7:ph[3]);
  return (
    <div className="scOverlay" style={{background:'var(--bg)',gap:26}} onClick={()=>{ if(done) close(); }}>
      <button className="scClose" onClick={(e)=>{e.stopPropagation();close();}} aria-label="Đóng">✕</button>
      <div className="resetLine">{ANCHOR_LINES[key]}</div>
      <div className="orb" style={{width:'min(64vw,240px)',transform:`scale(${scale})`,transitionDuration:dur+'s',transitionTimingFunction:'ease-out'}}>
        <div><div className="ph"></div></div>
      </div>
      {done
        ? <button className="btn acc" style={{maxWidth:260}} onClick={close}>Tôi tập trung rồi, vào bàn</button>
        : <div className="scHint">{key==='xa'?'Xả căng…':'Neo mắt · giữ yên'}</div>}
    </div>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(<App/>);
