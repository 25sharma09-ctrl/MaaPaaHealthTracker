import { useEffect, useMemo, useState } from 'react';
import { isConfigured, supabase } from './supabase';

const HABITS = [
  ['exercise', 'Exercise completed', 'Movement or planned workout'],
  ['supplements', 'Supplements taken', 'Simple daily tick'],
  ['methi_water', 'Methi water consumed', 'Optional habit; not a diabetes treatment'],
  ['adequate_water', 'Adequate water intake', 'Mark when daily target is met'],
  ['medication', 'Medication taken as prescribed', 'Follow the clinician’s instructions'],
  ['walk_breakfast', 'Walk after breakfast', ''],
  ['walk_lunch', 'Walk after lunch', ''],
  ['walk_dinner', 'Walk after dinner', ''],
  ['healthy_eating', 'Healthy eating followed', ''],
  ['foot_check', 'Foot inspection completed', ''],
];
const EMPTY = Object.fromEntries(HABITS.map(([key]) => [key, false]));
const today = () => new Date().toLocaleDateString('en-CA');

function App() {
  const [session, setSession] = useState(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authMessage, setAuthMessage] = useState('');
  const [people, setPeople] = useState([]);
  const [membership, setMembership] = useState(null);
  const [membershipLoading, setMembershipLoading] = useState(false);
  const [personId, setPersonId] = useState('');
  const [date, setDate] = useState(today());
  const [log, setLog] = useState(EMPTY);
  const [notes, setNotes] = useState('');
  const [measurements, setMeasurements] = useState({ glucose: '', weight: '', systolic: '', diastolic: '', note: '' });
  const [history, setHistory] = useState([]);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState('');
  const [tab, setTab] = useState('daily');

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => { if (session) loadPeople(); }, [session]);
  useEffect(() => { if (personId && date) loadDay(); }, [personId, date]);
  useEffect(() => { if (personId) loadHistory(); }, [personId]);

  async function loadPeople() {
    if (!session?.user?.id) return;
    setMembershipLoading(true);
    const { data: member, error: memberError } = await supabase.from('household_members').select('role, person_id').eq('user_id', session.user.id).maybeSingle();
    if (memberError) { setStatus(memberError.message); setMembershipLoading(false); return; }
    setMembership(member || null);
    if (!member) { setPeople([]); setPersonId(''); setMembershipLoading(false); return; }
    const query = supabase.from('people').select('id, display_name').order('display_name');
    const { data, error } = member.role === 'person' ? await query.eq('id', member.person_id) : await query;
    if (error) { setStatus(error.message); setMembershipLoading(false); return; }
    setPeople(data || []);
    setPersonId(current => (data || []).some(person => person.id === current) ? current : (data?.[0]?.id || ''));
    setMembershipLoading(false);
  }
  async function loadDay() {
    const { data, error } = await supabase.from('daily_logs').select('*').eq('person_id', personId).eq('log_date', date).maybeSingle();
    if (error) { setStatus(error.message); return; }
    setLog(data ? Object.fromEntries(HABITS.map(([key]) => [key, Boolean(data[key])])) : EMPTY);
    setNotes(data?.notes || '');
  }
  async function loadHistory() {
    const { data, error } = await supabase.from('health_measurements').select('*').eq('person_id', personId).order('measured_on', { ascending: false }).limit(20);
    if (!error) setHistory(data || []);
  }
  async function signInWithGoogle() {
    setAuthBusy(true); setAuthMessage('');
    const redirectTo = `${window.location.origin}/MaaPaaHealthTracker/`;
    const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo } });
    if (error) { setAuthMessage(error.message); setAuthBusy(false); }
  }
  async function saveDay() {
    setSaving(true); setStatus('');
    const { error } = await supabase.from('daily_logs').upsert({ person_id: personId, log_date: date, ...log, notes }, { onConflict: 'person_id,log_date' });
    setStatus(error ? `Could not save: ${error.message}` : 'Daily checklist saved.');
    setSaving(false);
  }
  async function addMeasurement(e) {
    e.preventDefault(); setSaving(true); setStatus('');
    const row = { person_id: personId, measured_on: date, glucose_mg_dl: measurements.glucose === '' ? null : Number(measurements.glucose), weight_kg: measurements.weight === '' ? null : Number(measurements.weight), systolic_bp: measurements.systolic === '' ? null : Number(measurements.systolic), diastolic_bp: measurements.diastolic === '' ? null : Number(measurements.diastolic), notes: measurements.note || null };
    const { error } = await supabase.from('health_measurements').insert(row);
    setStatus(error ? `Could not save: ${error.message}` : 'Health measurement saved.');
    if (!error) { setMeasurements({ glucose: '', weight: '', systolic: '', diastolic: '', note: '' }); loadHistory(); }
    setSaving(false);
  }
  const completed = useMemo(() => HABITS.filter(([key]) => log[key]).length, [log]);
  const selectedName = people.find(p => p.id === personId)?.display_name || 'Select profile';

  if (!isConfigured) return <Setup />;
  if (!session) return <main className="auth-wrap"><section className="auth-card"><div className="brand-mark">♥</div><p className="eyebrow">FAMILY WELLNESS</p><h1>Maa & Papa</h1><p className="muted">A simple, private place to track daily habits and health measurements.</p><button className="google-button" onClick={signInWithGoogle} disabled={authBusy}>{authBusy ? 'Opening Google…' : 'Continue with Google'}</button>{authMessage && <p className="notice">{authMessage}</p>}<p className="tiny">Use the Gmail account invited to this health tracker. Your browser can keep you signed in for future visits.</p></section></main>;

  if (membershipLoading) return <main className="auth-wrap"><section className="auth-card"><p className="muted">Loading your secure health profile…</p></section></main>;
  if (!membership) return <main className="auth-wrap"><section className="auth-card"><div className="brand-mark">♥</div><h1>Account not linked yet</h1><p className="muted">Google sign-in worked, but this account has not yet been connected to a Maa or Papa profile. Ask the family administrator to finish the one-time setup.</p><button className="secondary" onClick={() => supabase.auth.signOut()}>Sign out</button></section></main>;

  return <div className="app-shell"><header className="topbar"><div><p className="eyebrow">FAMILY WELLNESS</p><h1>Maa & Papa <span>♥</span></h1></div><button className="secondary small" onClick={() => supabase.auth.signOut()}>Sign out</button></header>
    <main className="main"><section className="welcome"><div><p className="eyebrow">YOUR HEALTH, ONE DAY AT A TIME</p><h2>Small habits. Steady progress.</h2><p className="muted">Track routines and keep important measurements in one place.</p></div><div className="profile-date">{membership.role === 'admin' && <label>Profile<select value={personId} onChange={e => setPersonId(e.target.value)}>{people.map(p => <option key={p.id} value={p.id}>{p.display_name}</option>)}</select></label>}<label>Date<input type="date" value={date} onChange={e => setDate(e.target.value)} /></label></div></section>
    {people.length === 0 ? <section className="panel"><h3>No profile available</h3><p className="muted">Your account is linked, but no accessible profile was found. Ask the administrator to check the profile assignment.</p></section> : <><nav className="tabs"><button className={tab === 'daily' ? 'active' : ''} onClick={() => setTab('daily')}>Daily checklist</button><button className={tab === 'records' ? 'active' : ''} onClick={() => setTab('records')}>Health records</button></nav>
      {tab === 'daily' ? <section className="panel"><div className="panel-heading"><div><p className="eyebrow">{selectedName.toUpperCase()}</p><h3>Daily habits</h3></div><div className="progress"><strong>{completed}/{HABITS.length}</strong><span>completed</span></div></div><div className="progress-track"><div style={{ width: `${completed / HABITS.length * 100}%` }} /></div><div className="habit-list">{HABITS.map(([key, label, hint]) => <label className={`habit ${log[key] ? 'checked' : ''}`} key={key}><input type="checkbox" checked={Boolean(log[key])} onChange={e => setLog(v => ({ ...v, [key]: e.target.checked }))} /><span className="checkmark">✓</span><span className="habit-copy"><b>{label}</b>{hint && <small>{hint}</small>}</span></label>)}</div><label className="field-label">Notes for today<textarea rows="3" value={notes} onChange={e => setNotes(e.target.value)} placeholder="Anything worth remembering…" /></label><button onClick={saveDay} disabled={saving}>{saving ? 'Saving…' : 'Save daily checklist'}</button></section> : <><section className="panel"><p className="eyebrow">{selectedName.toUpperCase()}</p><h3>Add a health measurement</h3><p className="muted small-copy">Enter measurements when available or when advised by their clinician. Leave fields blank if not measured.</p><form className="measurement-form" onSubmit={addMeasurement}><label>Blood glucose (mg/dL)<input type="number" min="1" step="1" value={measurements.glucose} onChange={e => setMeasurements(v => ({ ...v, glucose: e.target.value }))} placeholder="e.g. 125" /></label><label>Weight (kg)<input type="number" min="1" step="0.1" value={measurements.weight} onChange={e => setMeasurements(v => ({ ...v, weight: e.target.value }))} placeholder="e.g. 68.5" /></label><label>BP systolic<input type="number" min="1" value={measurements.systolic} onChange={e => setMeasurements(v => ({ ...v, systolic: e.target.value }))} placeholder="e.g. 120" /></label><label>BP diastolic<input type="number" min="1" value={measurements.diastolic} onChange={e => setMeasurements(v => ({ ...v, diastolic: e.target.value }))} placeholder="e.g. 80" /></label><label className="wide">Notes<input value={measurements.note} onChange={e => setMeasurements(v => ({ ...v, note: e.target.value }))} placeholder="Context, symptoms, or appointment notes" /></label><button className="wide" disabled={saving}>Save measurement</button></form></section><section className="panel"><h3>Recent measurements</h3>{history.length ? <div className="table-wrap"><table><thead><tr><th>Date</th><th>Glucose</th><th>Weight</th><th>Blood pressure</th><th>Notes</th></tr></thead><tbody>{history.map(row => <tr key={row.id}><td>{row.measured_on}</td><td>{row.glucose_mg_dl ?? '—'}</td><td>{row.weight_kg ?? '—'}</td><td>{row.systolic_bp && row.diastolic_bp ? `${row.systolic_bp}/${row.diastolic_bp}` : '—'}</td><td>{row.notes || '—'}</td></tr>)}</tbody></table></div> : <p className="muted">No measurements recorded yet.</p>}</section></>}
    </>}{status && <p className="status" role="status">{status}</p>}<p className="disclaimer">This tracker is for record-keeping, not diagnosis or treatment. Follow each person’s clinician for medication, glucose monitoring, exercise and dietary advice. Methi water is optional and is not a diabetes treatment.</p></main></div>;
}

function Setup() { return <main className="auth-wrap"><section className="auth-card setup-card"><div className="brand-mark">♥</div><p className="eyebrow">FIRST-TIME SETUP</p><h1>Connect your tracker</h1><p className="muted">The app is ready. Add your Supabase project details to connect secure sign-in and shared records.</p><ol><li>Create a Supabase project.</li><li>Copy the project URL and publishable/anon key.</li><li>Copy <code>.env.example</code> to <code>.env.local</code> and fill in both values.</li><li>Run the SQL in <code>supabase/schema.sql</code> in the Supabase SQL Editor.</li><li>Install dependencies and start the app using the README instructions.</li></ol><p className="tiny">Do not put a Supabase service-role key in this app or in GitHub.</p></section></main>; }

export default App;
