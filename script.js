/* ---------------- State ---------------- */
const CATS = [
  {id:'stay', label:'Stay', emoji:'🏨'},
  {id:'food', label:'Food', emoji:'🍜'},
  {id:'travel', label:'Travel', emoji:'🚕'},
  {id:'misc', label:'Misc', emoji:'🎒'},
];

function loadState(){
  try{
    const raw = localStorage.getItem('splittrip_data');
    if(raw) return JSON.parse(raw);
  }catch(e){}
  return {tripName:'', members:[], expenses:[]};
}
function saveState(){ localStorage.setItem('splittrip_data', JSON.stringify(state)); }

let state = loadState();
let categoryChart, balanceChart;

/* ---------------- Nav ---------------- */
document.querySelectorAll('nav.steps button').forEach(btn=>{
  btn.addEventListener('click', ()=> showPanel(btn.dataset.panel));
});
function showPanel(id){
  document.querySelectorAll('.panel').forEach(p=>p.classList.remove('active'));
  document.querySelectorAll('nav.steps button').forEach(b=>b.classList.remove('active'));
  document.getElementById(id).classList.add('active');
  document.querySelector(`nav.steps button[data-panel="${id}"]`).classList.add('active');
  if(id==='dashboard') renderDashboard();
  if(id==='settle') renderSettle();
  if(id==='expenses') renderExpenseForm();
}

/* ---------------- Setup panel ---------------- */
const tripNameInput = document.getElementById('tripName');
const memberInput = document.getElementById('memberInput');
const memberChips = document.getElementById('memberChips');
const tripChip = document.getElementById('tripChip');

function renderMemberChips(){
  memberChips.innerHTML = '';
  state.members.forEach((m,i)=>{
    const chip = document.createElement('div');
    chip.className='chip';
    chip.innerHTML = `<span>${escapeHtml(m)}</span><button data-i="${i}">✕</button>`;
    memberChips.appendChild(chip);
  });
  memberChips.querySelectorAll('button').forEach(b=>{
    b.addEventListener('click', ()=>{
      const i = +b.dataset.i;
      state.members.splice(i,1);
      saveState(); renderMemberChips();
    });
  });
}

memberInput.addEventListener('keydown', (e)=>{
  if(e.key==='Enter'){
    e.preventDefault();
    const name = memberInput.value.trim();
    if(name && !state.members.includes(name)){
      state.members.push(name);
      memberInput.value='';
      saveState(); renderMemberChips();
    }
  }
});

document.getElementById('startTripBtn').addEventListener('click', ()=>{
  const name = tripNameInput.value.trim() || 'My Trip';
  if(state.members.length < 2){
    alert('Add at least 2 travellers to split expenses between.');
    return;
  }
  state.tripName = name;
  saveState();
  updateTripChip();
  showPanel('expenses');
});

function updateTripChip(){
  tripChip.textContent = state.tripName ? `✈ ${state.tripName} · ${state.members.length} travellers` : 'No trip yet';
}

/* ---------------- Expense panel ---------------- */
const expPaidBy = document.getElementById('expPaidBy');
const categoryPick = document.getElementById('categoryPick');
const splitAmong = document.getElementById('splitAmong');
const expenseList = document.getElementById('expenseList');

function renderExpenseForm(){
  expPaidBy.innerHTML = state.members.map(m=>`<option value="${escapeHtml(m)}">${escapeHtml(m)}</option>`).join('');
  categoryPick.innerHTML = CATS.map((c,i)=>`
    <label>
      <input type="radio" name="cat" value="${c.id}" ${i===0?'checked':''}>
      <span class="emoji">${c.emoji}</span><span>${c.label}</span>
    </label>`).join('');
  splitAmong.innerHTML = state.members.map(m=>`
    <label><input type="checkbox" value="${escapeHtml(m)}" checked> ${escapeHtml(m)}</label>
  `).join('');
  renderExpenseList();
}

document.getElementById('addExpenseBtn').addEventListener('click', ()=>{
  const desc = document.getElementById('expDesc').value.trim();
  const amount = parseFloat(document.getElementById('expAmount').value);
  const paidBy = expPaidBy.value;
  const cat = categoryPick.querySelector('input[name="cat"]:checked')?.value || 'misc';
  const splitWith = Array.from(splitAmong.querySelectorAll('input:checked')).map(i=>i.value);

  if(!desc || !amount || amount<=0 || !paidBy || splitWith.length===0){
    alert('Please fill in description, a valid amount, who paid, and who to split with.');
    return;
  }
  state.expenses.push({
    id: Date.now(),
    desc, amount, paidBy, category: cat, splitWith
  });
  saveState();
  document.getElementById('expDesc').value='';
  document.getElementById('expAmount').value='';
  renderExpenseList();
});

function renderExpenseList(){
  if(state.expenses.length===0){
    expenseList.innerHTML = `<div class="empty-state"><div class="big">🧾</div>No expenses logged yet. Add your first one above.</div>`;
    return;
  }
  const catMap = Object.fromEntries(CATS.map(c=>[c.id,c]));
  expenseList.innerHTML = state.expenses.slice().reverse().map(e=>{
    const c = catMap[e.category] || CATS[3];
    return `
    <div class="exp-item">
      <div class="exp-icon">${c.emoji}</div>
      <div class="exp-info">
        <div class="title">${escapeHtml(e.desc)}</div>
        <div class="meta">Paid by ${escapeHtml(e.paidBy)} · split ${e.splitWith.length} ways</div>
      </div>
      <div class="exp-amt">₹${e.amount.toFixed(0)}</div>
      <button class="exp-del" data-id="${e.id}">✕</button>
    </div>`;
  }).join('');
  expenseList.querySelectorAll('.exp-del').forEach(b=>{
    b.addEventListener('click', ()=>{
      const id = +b.dataset.id;
      state.expenses = state.expenses.filter(e=>e.id!==id);
      saveState(); renderExpenseList();
    });
  });
}

/* ---------------- Balance calculation ---------------- */
function computeBalances(){
  const balances = {};
  state.members.forEach(m=> balances[m]=0);
  state.expenses.forEach(e=>{
    balances[e.paidBy] = (balances[e.paidBy]||0) + e.amount;
    const share = e.amount / e.splitWith.length;
    e.splitWith.forEach(m=>{
      balances[m] = (balances[m]||0) - share;
    });
  });
  return balances; // positive = owed money, negative = owes money
}

function simplifyDebts(balances){
  const creditors = [];
  const debtors = [];
  Object.entries(balances).forEach(([name,bal])=>{
    if(bal > 0.5) creditors.push({name, amt: bal});
    else if(bal < -0.5) debtors.push({name, amt: -bal});
  });
  creditors.sort((a,b)=>b.amt-a.amt);
  debtors.sort((a,b)=>b.amt-a.amt);

  const transactions = [];
  let i=0, j=0;
  while(i<debtors.length && j<creditors.length){
    const pay = Math.min(debtors[i].amt, creditors[j].amt);
    transactions.push({from: debtors[i].name, to: creditors[j].name, amount: pay});
    debtors[i].amt -= pay;
    creditors[j].amt -= pay;
    if(debtors[i].amt < 0.5) i++;
    if(creditors[j].amt < 0.5) j++;
  }
  return transactions;
}

/* ---------------- Dashboard ---------------- */
function renderDashboard(){
  const balances = computeBalances();
  const total = state.expenses.reduce((s,e)=>s+e.amount,0);
  const perPerson = state.members.length ? total/state.members.length : 0;

  document.getElementById('statGrid').innerHTML = `
    <div class="stat"><div class="num">₹${total.toFixed(0)}</div><div class="lbl">Total Spent</div></div>
    <div class="stat"><div class="num">${state.expenses.length}</div><div class="lbl">Expenses Logged</div></div>
    <div class="stat"><div class="num">${state.members.length}</div><div class="lbl">Travellers</div></div>
    <div class="stat"><div class="num">₹${perPerson.toFixed(0)}</div><div class="lbl">Avg. per Person</div></div>
  `;

  const catTotals = {};
  CATS.forEach(c=>catTotals[c.id]=0);
  state.expenses.forEach(e=> catTotals[e.category] = (catTotals[e.category]||0) + e.amount);

  if(categoryChart) categoryChart.destroy();
  categoryChart = new Chart(document.getElementById('categoryChart'), {
    type:'doughnut',
    data:{
      labels: CATS.map(c=>c.label),
      datasets:[{
        data: CATS.map(c=>catTotals[c.id]),
        backgroundColor:['#E3A63E','#E8604C','#2C6B5D','#8FBFB2'],
        borderColor:'#164B41', borderWidth:2
      }]
    },
    options:{plugins:{legend:{labels:{color:'#F3ECDC'}}}}
  });

  if(balanceChart) balanceChart.destroy();
  balanceChart = new Chart(document.getElementById('balanceChart'), {
    type:'bar',
    data:{
      labels: state.members,
      datasets:[{
        label:'Net balance (₹)',
        data: state.members.map(m=> Math.round(balances[m]||0)),
        backgroundColor: state.members.map(m=> (balances[m]||0)>=0 ? '#E3A63E' : '#E8604C')
      }]
    },
    options:{
      plugins:{legend:{display:false}},
      scales:{
        x:{ticks:{color:'#F3ECDC'}, grid:{color:'#2C6B5D'}},
        y:{ticks:{color:'#F3ECDC'}, grid:{color:'#2C6B5D'}}
      }
    }
  });
}

/* ---------------- Settle up ---------------- */
function renderSettle(){
  const balances = computeBalances();
  const transactions = simplifyDebts(balances);
  const passList = document.getElementById('passList');

  if(transactions.length===0){
    passList.innerHTML = `<div class="all-settled"><div class="big">🎉</div><h3>ALL SETTLED UP</h3><p>Nobody owes anybody a rupee.</p></div>`;
    return;
  }

  passList.innerHTML = transactions.map((t,idx)=>`
    <div class="pass">
      <div class="pass-main">
        <div class="pass-sub">Boarding Pass · Ticket #${String(idx+1).padStart(3,'0')}</div>
        <div class="pass-route"><span>${escapeHtml(t.from)}</span><span class="plane">✈</span><span>${escapeHtml(t.to)}</span></div>
        <div class="pass-sub">${state.tripName ? escapeHtml(state.tripName) : 'Trip'} settlement</div>
      </div>
      <div class="pass-perf"></div>
      <div class="pass-stub">
        <div class="amt">₹${t.amount.toFixed(0)}</div>
        <div class="lbl">Pay this amount</div>
      </div>
    </div>
  `).join('');
}

/* ---------------- Utils ---------------- */
function escapeHtml(str){
  return String(str).replace(/[&<>"']/g, s=>({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
  }[s]));
}

/* ---------------- Init ---------------- */
(function init(){
  tripNameInput.value = state.tripName || '';
  renderMemberChips();
  updateTripChip();
  renderExpenseForm();
  if(state.tripName && state.members.length>=2){
    showPanel('expenses');
  }
})();