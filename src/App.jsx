import { useEffect, useMemo, useState } from 'react';
import { isConfigured, supabase } from './supabase';

const HABITS = [
  { key: 'medication', title: 'Medication', detail: 'Taken as prescribed', icon: '✚', group: 'Daily essentials' },
  { key: 'exercise', title: 'Movement or exercise', detail: 'Planned activity completed', icon: '♧', group: 'Daily essentials' },
  { key: 'adequate_water', title: 'Water intake', detail: 'Reached today’s water goal', icon: '◉', group: 'Daily essentials' },
  { key: 'healthy_eating', title: 'Healthy eating', detail: 'Followed today’s food plan', icon: '♡', group: 'Daily essentials' },
  { key: 'supplements', title: 'Supplements', detail: 'Taken as planned', icon: '✿', group: 'Daily essentials' },
  { key: 'methi_water', title: 'Methi water', detail: 'Optional habit', icon: '⌁', group: 'Daily essentials' },
  { key: 'walk_breakfast', title: 'After breakfast', detail: 'Walk completed', icon: '↗', group: 'After-meal walks' },
  { key: 'walk_lunch', title: 'After lunch', detail: 'Walk completed', icon: '↗', group: 'After-meal walks' },
  { key: 'walk_dinner', title: 'After dinner', detail: 'Walk completed', icon: '↗', group: 'After-meal walks' },
  { key: 'foot_check', title: 'Foot check', detail: 'Checked for cuts or irritation', icon: '◌', group: 'Daily essentials' },
];
const EMPTY = Object.fromEntries(HABITS.map(({ key }) => [key, false]));
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
const niceDate = value => new Date(`${value}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });

function App() {
  const [session, setSession] = useState(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authMessage, setAuthMessage] = useState('');
  const [people, setPeople] = useState([]);
  const [personId, setPersonId] = useState('');
  const [date, setDate] = useState(today());
  const [log, setLog] = useState(EMPTY);
  const [notes, setNotes] = useState('');
  const [measurements, setMeasurements] = useState({ glucose: '', weight: '', systolic: '', diastolic: '', note: '' });
  const [history, setHistory] = useState([]);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState('');
  const [tab, setTab] = useState('daily');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!supabase) { setLoading(false); return; }
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setLoading(false); });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => { if (session) loadPeople(); }, [session]);
  useEffect(() => { if (personId && date) loadDay(); }, [personId, date]);
  useEffect(() => { if (personId) loadHistory(); }, [personId]);

  async function loadPeople() {
    const { data, error } = await supabase.from('people').select('id, display_name').order('display_name');
    if (error) { setStatus(error.message); return; }
    setPeople(data || []);
    if (data?.length) setPersonId(current => current && data.some(p => p.id === current) ? current : data[0].id);
  }
  async function loadDay() {
    const { data, error } = await supabase.from('daily_logs').select('*').eq('person_id', personId).eq('log_date', date).maybeSingle();
    if (error) { setStatus(error.message); return; }
    setLog(data ? Object.fromEntries(HABITS.map(({ key }) => [key, Boolean(data[key])])) : EMPTY);
    setNotes(data?.notes || '');
  }
  async function loadHistory() {
    const { data, error } = await supabase.from('health_measurements').select('*').eq('person_id', personId).order('measured_on', { ascending: false }).limit(30);
    if (error) setStatus(error.message); else setHistory(data || []);
  }
  async function signInWithGoogle() {
    setAuthBusy(true); setAuthMessage('');
    const redirectTo = `${window.location.origin}${import.meta.env.BASE_URL || '/'}`;
    const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo } });
    if (error) { setAuthMessage(error.message); setAuthBusy(false); }
  }
  async function saveDay() {
    if (!personId) return;
    setSaving(true); setStatus('');
    const { error } = await supabase.from('daily_logs').upsert({ person_id: personId, log_date: date, ...log, notes }, { onConflict: 'person_id,log_date' });
    setStatus(error ? `Could not save: ${error.message}` : 'Your daily update is saved.');
    setSaving(false);
  }
  async function addMeasurement(e) {
    e.preventDefault(); if (!personId) return;
    setSaving(true); setStatus('');
    const row = { person_id: personId, measured_on: date, glucose_mg_dl: measurements.glucose === '' ? null : Number(measurements.glucose), weight_kg: measurements.weight === '' ? null : Number(measurements.weight), systolic_bp: measurements.systolic === '' ? null : Number(measurements.systolic), diastolic_bp: measurements.diastolic === '' ? null : Number(measurements.diastolic), notes: measurements.note || null };
    const { error } = await supabase.from('health_measurements').insert(row);
    setStatus(error ? `Could not save: ${error.message}` : 'Measurement added to your history.');
    if (!error) { setMeasurements({ glucose: '', weight: '', systolic: '', diastolic: '', note: '' }); loadHistory(); }
    setSaving(false);
  }
  const completed = useMemo(() => HABITS.filter(({ key }) => log[key]).length, [log]);
  const percent = Math.round(completed / HABITS.length * 100);
  const selectedName = people.find(p => p.id === personId)?.display_name || 'Your';
  const groups = ['Daily essentials', 'After-meal walks'];

  if (!isConfigured) return <Setup />;
  if (loading) return <main className="center-screen"><div className="loader-mark">✿</div><p>Opening your family health space…</p></main>;
  if (!session) return <main className="auth-wrap"><section className="auth-card"><div className="brand-mark">✿</div><p className="eyebrow">A GENTLER WAY TO STAY ON TRACK</p><h1>Maa & Papa</h1><p className="auth-intro">Daily routines and health records, together in one simple place.</p><button className="google-button" onClick={signInWithGoogle} disabled={authBusy}><GoogleMark />{authBusy ? 'Connecting to Google…' : 'Continue with Google'}</button>{authMessage && <p className="notice error">{authMessage}</p>}<div className="secure-note"><span>⌑</span><p>Private family access. Sign in with the Google account invited by your family administrator.</p></div></section><p className="auth-foot">MADE FOR EVERYDAY WELLBEING</p></main>;

  return <div className="app-shell">
    <header className="topbar"><a className="brand" href="#home" onClick={e => { e.preventDefault(); setTab('daily'); }}><span className="brand-mark small-mark">✿</span><span><b>Maa & Papa</b><small>HEALTH COMPANION</small></span></a><button className="icon-button signout" aria-label="Sign out" title="Sign out" onClick={() => supabase.auth.signOut()}>↗</button></header>
    <main className="main" id="home">
      <section className="welcome-card"><div className="welcome-top"><div><p className="eyebrow light">YOUR WELLBEING, DAY BY DAY</p><h1>Hello, {selectedName} <span>☀</span></h1><p className="welcome-sub">A little progress every day adds up.</p></div><div className="sun-art" aria-hidden="true">✺</div></div><div className="welcome-controls"><label className="profile-select"><span>PROFILE</span><select value={personId} onChange={e => setPersonId(e.target.value)}>{people.map(p => <option key={p.id} value={p.id}>{p.display_name}</option>)}</select></label><label className="date-select"><span>DATE</span><input type="date" value={date} onChange={e => setDate(e.target.value)} /></label></div></section>
      {people.length === 0 ? <section className="empty-state"><div className="empty-icon">♡</div><h2>No profile is linked yet</h2><p>Ask your family administrator to connect this Google account to your profile.</p></section> : <>
        <div className="section-intro"><div><p className="eyebrow">{niceDate(date).toUpperCase()}</p><h2>{tab === 'daily' ? 'Today’s care' : 'Health records'}</h2></div>{tab === 'daily' && <span className="completion-pill">{completed} of {HABITS.length} done</span>}</div>
        {tab === 'daily' ? <>
          <section className="progress-card"><div className="progress-copy"><div><span className="progress-kicker">DAILY PROGRESS</span><strong>{percent}%</strong><p>{percent === 100 ? 'Wonderful work today!' : percent >= 50 ? 'You’re building good momentum.' : 'Every small step matters.'}</p></div><div className="progress-ring" style={{ '--progress': `${percent * 3.6}deg` }}><div><b>{completed}</b><small>/ {HABITS.length}</small></div></div></div><div className="progress-track"><span style={{ width: `${percent}%` }} /></div></section>
          {groups.map(group => <section className="habit-section" key={group}><div className="list-heading"><h3>{group === 'Daily essentials' ? 'Daily essentials' : 'A little walk'}</h3><span>{HABITS.filter(h => h.group === group && log[h.key]).length}/{HABITS.filter(h => h.group === group).length}</span></div><div className="habit-grid">{HABITS.filter(h => h.group === group).map(habit => <label className={`habit-card ${log[habit.key] ? 'is-done' : ''}`} key={habit.key}><input type="checkbox" checked={Boolean(log[habit.key])} onChange={e => setLog(v => ({ ...v, [habit.key]: e.target.checked }))} /><span className="habit-icon">{habit.icon}</span><span className="habit-text"><b>{habit.title}</b><small>{habit.detail}</small></span><span className="checkmark">✓</span></label>)}</div></section>)}
          <section className="notes-card"><label htmlFor="daily-notes">A note for today <span>OPTIONAL</span></label><textarea id="daily-notes" rows="3" value={notes} onChange={e => setNotes(e.target.value)} placeholder="How are you feeling? Anything to remember…" /></section>
          <button className="save-button" onClick={saveDay} disabled={saving}>{saving ? 'Saving your day…' : 'Save today’s progress'} <span>→</span></button>
        </> : <>
          <section className="measurement-card"><div className="card-title"><span className="title-icon">＋</span><div><h3>Add a measurement</h3><p>Record readings when available or advised.</p></div></div><form className="measurement-form" onSubmit={addMeasurement}><label>Blood glucose <span>mg/dL</span><input type="number" min="1" step="1" value={measurements.glucose} onChange={e => setMeasurements(v => ({ ...v, glucose: e.target.value }))} placeholder="e.g. 125" /></label><label>Weight <span>kg</span><input type="number" min="1" step="0.1" value={measurements.weight} onChange={e => setMeasurements(v => ({ ...v, weight: e.target.value }))} placeholder="e.g. 68.5" /></label><label>Blood pressure <span>SYS / DIA</span><div className="bp-inputs"><input aria-label="Systolic blood pressure" type="number" min="1" value={measurements.systolic} onChange={e => setMeasurements(v => ({ ...v, systolic: e.target.value }))} placeholder="120" /><i>/</i><input aria-label="Diastolic blood pressure" type="number" min="1" value={measurements.diastolic} onChange={e => setMeasurements(v => ({ ...v, diastolic: e.target.value }))} placeholder="80" /></div></label><label className="full-field">Notes <input value={measurements.note} onChange={e => setMeasurements(v => ({ ...v, note: e.target.value }))} placeholder="Optional context or appointment notes" /></label><button className="save-button full-field" disabled={saving}>{saving ? 'Saving…' : 'Save measurement'} <span>→</span></button></form></section>
          <section className="history-section"><div className="list-heading"><h3>Recent measurements</h3><span>{history.length} entries</span></div>{history.length ? <div className="history-list">{history.map(row => <article className="history-item" key={row.id}><div className="history-date"><b>{new Date(`${row.measured_on}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric' })}</b><small>{new Date(`${row.measured_on}T12:00:00`).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}</small></div><div className="history-values">{row.glucose_mg_dl != null && <span><b>{row.glucose_mg_dl}</b><small>Glucose</small></span>}{row.weight_kg != null && <span><b>{row.weight_kg} kg</b><small>Weight</small></span>}{row.systolic_bp != null && <span><b>{row.systolic_bp}/{row.diastolic_bp}</b><small>Blood pressure</small></span>}</div>{row.notes && <p className="history-note">{row.notes}</p>}</article>)}</div> : <div className="empty-state compact"><div className="empty-icon">⌁</div><h3>No readings yet</h3><p>Your saved measurements will appear here.</p></div>}</section>
        </>}
      </>}
      {status && <p className={`status ${status.startsWith('Could not') ? 'error' : ''}`} role="status"><span>{status.startsWith('Could not') ? '!' : '✓'}</span>{status}</p>}
      <p className="disclaimer"><b>A gentle reminder</b> This app is for record-keeping, not diagnosis or treatment. Follow each person’s clinician for medication, glucose monitoring, exercise and dietary advice. Methi water is optional and is not a diabetes treatment.</p>
    </main>
    <nav className="bottom-nav" aria-label="Main navigation"><button className={tab === 'daily' ? 'selected' : ''} onClick={() => setTab('daily')}><span>⌂</span><small>Today</small></button><button className={tab === 'records' ? 'selected' : ''} onClick={() => setTab('records')}><span>▤</span><small>Health records</small></button></nav>
  </div>;
}

function GoogleMark() { return <svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.47-4.74 7.16l7.27 5.64c4.25-3.92 6.7-9.7 6.7-17.27Z"/><path fill="#FBBC05" d="M10.54 28.59A14.4 14.4 0 0 1 9.75 24c0-1.59.28-3.13.78-4.59l-7.98-6.19A23.9 23.9 0 0 0 0 24c0 3.87.93 7.53 2.56 10.78l7.98-6.19Z"/><path fill="#34A853" d="M24 48c6.47 0 11.9-2.13 15.86-5.82l-7.27-5.64c-2.02 1.36-4.6 2.17-8.59 2.17-6.26 0-11.57-4.22-13.46-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z"/></svg>; }
function Setup() { return <main className="center-screen"><section className="auth-card"><div className="brand-mark">✿</div><p className="eyebrow">FIRST-TIME SETUP</p><h1>Connect your tracker</h1><p className="auth-intro">Add the Supabase project URL and public anon key to the deployment environment.</p><p className="tiny">Never put a Supabase service-role key or OAuth client secret in the frontend.</p></section></main>; }
export default App;
