const state={cards:[],reviewQueue:[],reviewIndex:0,user:null,supabase:null};

function todayStr(){
  const d=new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}

function addDays(dateStr,days){
  const d=new Date(dateStr+'T00:00:00');
  d.setDate(d.getDate()+days);
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}

function escapeHtml(str=''){
  return String(str).replace(/[&<>"']/g,s=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[s]));
}

function parseTags(s=''){
  return s.split(',').map(x=>x.trim()).filter(Boolean);
}

function joinTags(arr=[]){
  return arr.join(', ');
}

function normalizeCard(raw){
  return {
    id:raw.id,
    user_id:raw.user_id,
    subject:raw.subject||'',
    type:raw.type||'その他',
    tags:Array.isArray(raw.tags)?raw.tags:[],
    front:raw.front||'',
    back:raw.back||'',
    note:raw.note||'',
    due_date:raw.due_date||todayStr(),
    interval_days:raw.interval_days||0,
    review_count:raw.review_count||0,
    lapse_count:raw.lapse_count||0,
    created_at:raw.created_at||new Date().toISOString(),
    updated_at:raw.updated_at||new Date().toISOString()
  };
}

function getDueCards(){
  const t=todayStr();
  return state.cards.filter(c=>!c.due_date||c.due_date<=t);
}

function getNewCards(){
  return state.cards.filter(c=>(c.review_count||0)===0);
}

function getWeakCards(){
  return state.cards.filter(c=>(c.lapse_count||0)>=1);
}

function switchView(id){
  document.querySelectorAll('.view').forEach(v=>v.classList.remove('active'));
  document.querySelectorAll('.tab').forEach(t=>t.classList.remove('active'));
  document.getElementById(id).classList.add('active');
  document.querySelector(`.tab[data-view="${id}"]`).classList.add('active');
}

function setAuthStatus(ok,text){
  const el=document.getElementById('authStatus');
  el.textContent=text;
  el.className=`badge ${ok?'ok':'ng'}`;
}

async function ensureLogin(){
  const { data:{ session } } = await state.supabase.auth.getSession();

  if(!session){
    state.user=null;
    setAuthStatus(false,'未ログイン');
    alert('セッションが切れています。再ログインしてください。');
    return false;
  }

  const { data:{ user }, error } = await state.supabase.auth.getUser();

  if(error || !user){
    state.user=null;
    setAuthStatus(false,'未ログイン');
    alert('ログイン状態を確認できません。再ログインしてください。');
    return false;
  }

  state.user=user;
  setAuthStatus(true,`ログイン中: ${state.user.email}`);
  return true;
}

function clearEditor(){
  ['subject','tags','front','back','note','editId'].forEach(id=>document.getElementById(id).value='');
  document.getElementById('type').value='定義';
  document.getElementById('editorTitle').textContent='カード作成';
}

function fillEditor(card){
  document.getElementById('subject').value=card.subject;
  document.getElementById('type').value=card.type;
  document.getElementById('tags').value=joinTags(card.tags);
  document.getElementById('front').value=card.front;
  document.getElementById('back').value=card.back;
  document.getElementById('note').value=card.note;
  document.getElementById('editId').value=card.id;
  document.getElementById('editorTitle').textContent='カード編集';
  switchView('editor');
}

function renderDashboard(){
  document.getElementById('statTotal').textContent=state.cards.length;
  document.getElementById('statDue').textContent=getDueCards().length;
  document.getElementById('statNew').textContent=getNewCards().length;
  document.getElementById('statWeak').textContent=getWeakCards().length;

  const recent=[...state.cards].sort((a,b)=>(a.created_at<b.created_at?1:-1)).slice(0,8);
  const box=document.getElementById('recentCards');

  if(!recent.length){
    box.innerHTML='<div class="empty">まだカードがありません。</div>';
    return;
  }

  box.innerHTML=`<table>
    <thead><tr><th>科目</th><th>形式</th><th>問題</th><th>復習日</th></tr></thead>
    <tbody>
      ${recent.map(c=>`<tr>
        <td>${escapeHtml(c.subject)}</td>
        <td>${escapeHtml(c.type)}</td>
        <td class="truncate">${escapeHtml(c.front)}</td>
        <td>${escapeHtml(c.due_date)}</td>
      </tr>`).join('')}
    </tbody>
  </table>`;
}

function buildManageTable(){
  const text=document.getElementById('searchText').value.trim().toLowerCase();
  const sub=document.getElementById('filterSubject').value.trim().toLowerCase();
  const tag=document.getElementById('filterTag').value.trim().toLowerCase();
  const sort=document.getElementById('sortOrder').value;

  let filtered=state.cards.filter(c=>{
    const hay=[c.subject,c.type,c.front,c.back,c.note,(c.tags||[]).join(' ')].join(' ').toLowerCase();
    if(text&&!hay.includes(text)) return false;
    if(sub&&!(c.subject||'').toLowerCase().includes(sub)) return false;
    if(tag&&!(c.tags||[]).join(' ').toLowerCase().includes(tag)) return false;
    return true;
  });

  if(sort==='newest') filtered.sort((a,b)=>a.created_at<b.created_at?1:-1);
  if(sort==='oldest') filtered.sort((a,b)=>a.created_at>b.created_at?1:-1);
  if(sort==='due') filtered.sort((a,b)=>(a.due_date||'9999')>(b.due_date||'9999')?1:-1);

  const wrap=document.getElementById('manageTableWrap');

  if(!filtered.length){
    wrap.innerHTML='<div class="empty">条件に合うカードがありません。</div>';
    return;
  }

  wrap.innerHTML=`<table>
    <thead>
      <tr>
        <th>科目</th>
        <th>形式</th>
        <th>タグ</th>
        <th>問題</th>
        <th>答え</th>
        <th>復習日</th>
        <th>回数</th>
        <th>操作</th>
      </tr>
    </thead>
    <tbody>
      ${filtered.map(c=>`<tr>
        <td>${escapeHtml(c.subject)}</td>
        <td>${escapeHtml(c.type)}</td>
        <td>${escapeHtml(joinTags(c.tags))}</td>
        <td class="truncate">${escapeHtml(c.front)}</td>
        <td class="truncate">${escapeHtml(c.back)}</td>
        <td>${escapeHtml(c.due_date)}</td>
        <td>${c.review_count||0}</td>
        <td>
          <button class="action light" onclick="editCard('${c.id}')">編集</button>
          <button class="action danger" onclick="deleteCard('${c.id}')">削除</button>
        </td>
      </tr>`).join('')}
    </tbody>
  </table>`;
}

function renderReviewCard(){
  const meta=document.getElementById('reviewMeta');
  const front=document.getElementById('reviewFront');
  const back=document.getElementById('reviewBack');
  const note=document.getElementById('reviewNote');
  const answerBox=document.getElementById('answerBox');
  const gradeButtons=document.getElementById('gradeButtons');

  answerBox.classList.remove('show');
  gradeButtons.style.display='none';

  if(!state.reviewQueue.length){
    meta.innerHTML='';
    front.textContent='対象カードがありません。';
    back.textContent='';
    note.textContent='';
    return;
  }

  if(state.reviewIndex>=state.reviewQueue.length){
    meta.innerHTML='';
    front.textContent='このキューは完了です。';
    back.textContent='';
    note.textContent='';
    return;
  }

  const c=state.reviewQueue[state.reviewIndex];
  meta.innerHTML=`
    <span class="pill">${escapeHtml(c.subject||'未分類')}</span>
    <span class="pill">${escapeHtml(c.type||'その他')}</span>
    ${(c.tags||[]).map(t=>`<span class="pill">${escapeHtml(t)}</span>`).join('')}
    <div class="small" style="margin-top:8px">${state.reviewIndex+1} / ${state.reviewQueue.length} ｜ 次回復習日: ${escapeHtml(c.due_date||'')}</div>
  `;
  front.textContent=c.front;
  back.textContent=c.back;
  note.textContent=c.note?`補足：${c.note}`:'';
}

function buildReviewQueue(){
  const mode=document.getElementById('reviewMode').value;
  const sub=document.getElementById('reviewSubject').value.trim().toLowerCase();
  const tag=document.getElementById('reviewTag').value.trim().toLowerCase();

  let base=state.cards;
  if(mode==='due') base=getDueCards();
  if(mode==='weak') base=getWeakCards();
  if(mode==='new') base=getNewCards();

  state.reviewQueue=base.filter(c=>{
    if(sub&&!(c.subject||'').toLowerCase().includes(sub)) return false;
    if(tag&&!(c.tags||[]).join(' ').toLowerCase().includes(tag)) return false;
    return true;
  }).sort((a,b)=>(a.due_date||'9999')>(b.due_date||'9999')?1:-1);

  state.reviewIndex=0;
  document.getElementById('queueInfo').textContent=`キュー ${state.reviewQueue.length} 枚`;
  renderReviewCard();
}

function showAnswer(){
  if(!state.reviewQueue.length||state.reviewIndex>=state.reviewQueue.length) return;
  document.getElementById('answerBox').classList.add('show');
  document.getElementById('gradeButtons').style.display='flex';
}

function nextCard(){
  if(!state.reviewQueue.length) return;
  state.reviewIndex+=1;
  renderReviewCard();
}

async function loadCards(){
  if(!state.user) return;

  const {data,error}=await state.supabase
    .from('cards')
    .select('*')
    .order('created_at',{ascending:false});

  if(error){
    alert('カード読込エラー: '+error.message);
    return;
  }

  state.cards=(data||[]).map(normalizeCard);
  renderAll();
}

async function saveEditor(){
  if(!(await ensureLogin())) return;

  const payload={
    user_id:state.user.id,
    subject:document.getElementById('subject').value.trim(),
    type:document.getElementById('type').value,
    tags:parseTags(document.getElementById('tags').value),
    front:document.getElementById('front').value.trim(),
    back:document.getElementById('back').value.trim(),
    note:document.getElementById('note').value.trim()
  };

  if(!payload.front||!payload.back){
    alert('問題と答えは必須です。');
    return;
  }

  const id=document.getElementById('editId').value;
  let error;

  if(id){
    ({error}=await state.supabase.from('cards').update(payload).eq('id',id));
  }else{
    ({error}=await state.supabase.from('cards').insert({
      ...payload,
      due_date:todayStr(),
      interval_days:0,
      review_count:0,
      lapse_count:0
    }));
  }

  if(error){
    alert('保存エラー: '+error.message);
    return;
  }

  clearEditor();
  await loadCards();
  alert('保存しました。');
}

async function applyGrade(grade){
  if(!(await ensureLogin())) return;
  if(!state.reviewQueue.length||state.reviewIndex>=state.reviewQueue.length) return;

  const card=state.reviewQueue[state.reviewIndex];

  let days=7;
  if(grade==='again') days=1;
  if(grade==='hard') days=3;
  if(grade==='good') days=7;
  if(grade==='easy') days=14;
  if(grade==='perfect') days=30;

  const payload={
    due_date:addDays(todayStr(),days),
    interval_days:days,
    review_count:(card.review_count||0)+1,
    lapse_count:(card.lapse_count||0)+(grade==='again'?1:0)
  };

  const {error}=await state.supabase.from('cards').update(payload).eq('id',card.id);

  if(error){
    alert('更新エラー: '+error.message);
    return;
  }

  await loadCards();
  buildReviewQueue();
}

window.editCard=function(id){
  const card=state.cards.find(c=>c.id===id);
  if(card) fillEditor(card);
};

window.deleteCard=async function(id){
  if(!(await ensureLogin())) return;
  if(!confirm('削除しますか？')) return;

  const {error}=await state.supabase.from('cards').delete().eq('id',id);

  if(error){
    alert('削除エラー: '+error.message);
    return;
  }

  await loadCards();
};

function renderAll(){
  renderDashboard();
  buildManageTable();
  renderReviewCard();
}

async function signup(){
  const email=document.getElementById('emailInput').value.trim();
  const password=document.getElementById('passwordInput').value;

  if(!email||!password){
    alert('メールアドレスとパスワードを入力してください。');
    return;
  }

  const {error}=await state.supabase.auth.signUp({email,password});

  if(error){
    alert('登録エラー: '+error.message);
    return;
  }

  alert('登録しました。Confirm email をOFFにしていれば、そのままログインできます。');
}

async function login(){
  const email=document.getElementById('emailInput').value.trim();
  const password=document.getElementById('passwordInput').value;

  if(!email||!password){
    alert('メールアドレスとパスワードを入力してください。');
    return;
  }

  const {error}=await state.supabase.auth.signInWithPassword({email,password});

  if(error){
    alert('ログインエラー: '+error.message);
    return;
  }
}

async function logout(){
  await state.supabase.auth.signOut();
  state.user=null;
  state.cards=[];
  setAuthStatus(false,'未ログイン');
  renderAll();
}

async function initAuth(){
  const {data:{session}}=await state.supabase.auth.getSession();
  state.user=session?.user||null;

  if(state.user){
    setAuthStatus(true,`ログイン中: ${state.user.email}`);
    await loadCards();
  }else{
    setAuthStatus(false,'未ログイン');
  }

  state.supabase.auth.onAuthStateChange(async(_event,session)=>{
    state.user=session?.user||null;
    if(state.user){
      setAuthStatus(true,`ログイン中: ${state.user.email}`);
      await loadCards();
    }else{
      setAuthStatus(false,'未ログイン');
      state.cards=[];
      renderAll();
    }
  });
}

function init(){
  if(!window.APP_CONFIG||!window.APP_CONFIG.SUPABASE_URL||!window.APP_CONFIG.SUPABASE_PUBLISHABLE_KEY){
    alert('config.js が未設定です。');
    return;
  }

  state.supabase=window.supabase.createClient(
    window.APP_CONFIG.SUPABASE_URL,
    window.APP_CONFIG.SUPABASE_PUBLISHABLE_KEY
  );

  document.querySelectorAll('.tab').forEach(btn=>btn.addEventListener('click',()=>switchView(btn.dataset.view)));
  document.getElementById('saveBtn').addEventListener('click',saveEditor);
  document.getElementById('clearBtn').addEventListener('click',clearEditor);
  document.getElementById('buildQueueBtn').addEventListener('click',buildReviewQueue);
  document.getElementById('showAnswerBtn').addEventListener('click',showAnswer);
  document.getElementById('nextBtn').addEventListener('click',nextCard);
  document.getElementById('signupBtn').addEventListener('click',signup);
  document.getElementById('loginBtn').addEventListener('click',login);
  document.getElementById('logoutBtn').addEventListener('click',logout);
  document.getElementById('startDueBtn').addEventListener('click',()=>{
    switchView('review');
    document.getElementById('reviewMode').value='due';
    buildReviewQueue();
  });
  document.getElementById('startWeakBtn').addEventListener('click',()=>{
    switchView('review');
    document.getElementById('reviewMode').value='weak';
    buildReviewQueue();
  });
  document.getElementById('startNewBtn').addEventListener('click',()=>{
    switchView('review');
    document.getElementById('reviewMode').value='new';
    buildReviewQueue();
  });

  ['searchText','filterSubject','filterTag','sortOrder'].forEach(id=>{
    document.getElementById(id).addEventListener('input',buildManageTable);
    document.getElementById(id).addEventListener('change',buildManageTable);
  });

  document.querySelectorAll('#gradeButtons button').forEach(btn=>{
    btn.addEventListener('click',()=>applyGrade(btn.dataset.grade));
  });

  initAuth();
  renderAll();
}

document.addEventListener('DOMContentLoaded',init);
