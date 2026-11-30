import React, { useEffect, useMemo, useState } from 'react';
import * as Icon from 'lucide-react';
import { loadDeliveries, loadDeliverymen, updateDelivery, deleteDelivery, deleteDeliveries, sendDeliveryOtp, verifyDeliveryOtp, completeDelivery, updateDeliveryman, createDeliveryman, deleteDeliveryman } from './deliveryService';
import './delivery.css';

/* ---------- constants & helpers ---------- */
const STATUS_MAP = { Pending: 'pending', Assigned: 'assigned', 'Out for delivery': 'out_for_delivery', Delivered: 'delivered', Cancelled: 'cancelled' };
const normalize = item => ({ ...item, status: STATUS_MAP[item.status] || item.status });
const LABEL = { pending: 'Pending', assigned: 'Assigned', out_for_delivery: 'On the way', otp_sent: 'OTP sent', verified: 'Verified', delivered: 'Delivered', failed: 'Failed', cancelled: 'Cancelled', return_requested: 'Return requested', returned: 'Returned to hub' };
const CLOSED = ['delivered', 'cancelled', 'returned'], ONWAY = ['out_for_delivery', 'otp_sent', 'verified'], ISSUES = ['failed', 'cancelled', 'return_requested', 'returned'], QUEUED = ['pending', 'assigned'];
const sched = d => String(d.scheduledDate || '').slice(0, 10);
const overdue = (d, today) => !CLOSED.includes(d.status) && d.status !== 'return_requested' && sched(d) && sched(d) < today;
const TABS = [['All', () => true, '#0f1e3d'], ['Unassigned', d => !d.deliverymanId && QUEUED.includes(d.status), '#c0392b'], ['Assigned', d => !!d.deliverymanId && QUEUED.includes(d.status), '#8a97b1'], ['On the way', d => ONWAY.includes(d.status), '#1f5eff'], ['Delivered', d => d.status === 'delivered', '#14804a'], ['Issues', d => ISSUES.includes(d.status), '#d98a1c'], ['Overdue', overdue, '#c0392b']];
const PIPE = ['Unassigned', 'Assigned', 'On the way', 'Delivered', 'Issues'];
const STEPS = ['Assigned', 'On the way', 'OTP', 'Verified', 'Delivered'], STEP_AT = { pending: 0, assigned: 0, out_for_delivery: 1, otp_sent: 2, verified: 3, delivered: 4 };
const CANCEL_REASONS = ['Customer requested cancellation', 'Duplicate claim', 'Wrong or unreachable address', 'Item unavailable', 'Other'];
const RETURN_REASONS = ['Damaged item', 'Wrong size', 'Customer returned the item', 'Other'];
const pill = s => s === 'delivered' ? '' : ['failed', 'cancelled', 'returned'].includes(s) ? 'gd-r' : s === 'return_requested' ? 'gd-o' : QUEUED.includes(s) ? 'gd-g' : 'gd-b';
const reward = d => `${d.deliveryType || 'tshirt'}${d.size ? ` · ${d.size}` : ''}`;
const initials = n => String(n || '?').split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase();
const SORTERS = { deliveryId: 'deliveryId', customerName: 'customerName', area: 'area', deliverymanName: 'deliverymanName', scheduledDate: 'scheduledDate', status: 'status' };
const shrink = file => new Promise((resolve, reject) => { const url = URL.createObjectURL(file), img = new Image(); img.onload = () => { const s = Math.min(1, 1280 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); resolve(c.toDataURL('image/jpeg', 0.8)); }; img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read this photo.')); }; img.src = url; });
const exportCsv = (rows, name) => { const cols = [['Delivery ID', 'deliveryId'], ['Customer ID', 'customerId'], ['Customer', 'customerName'], ['Phone', 'phone'], ['Address', 'address'], ['Area', 'area'], ['Reward', null], ['Claim', 'claimId'], ['Deliveryman', 'deliverymanName'], ['Scheduled', 'scheduledDate'], ['Status', null], ['Notes', 'notes']]; const esc = v => `"${String(v ?? '').replace(/"/g, '""')}"`; const body = rows.map(d => cols.map(([h, k]) => esc(h === 'Reward' ? reward(d) : h === 'Status' ? LABEL[d.status] || d.status : d[k])).join(',')); const blob = new Blob([[cols.map(c => esc(c[0])).join(','), ...body].join('\n')], { type: 'text/csv;charset=utf-8' }), a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); URL.revokeObjectURL(a.href); };

/* ---------- team management (add / edit / delete deliverymen) ---------- */
function TeamModal({ close, deliverymen, setDeliverymen, deliveries, notify }) {
  const empty = { name: '', email: '', phone: '', employeeId: '', area: '', status: 'active', password: '' };
  const [formOpen, setFormOpen] = useState(false), [editing, setEditing] = useState(null), [form, setForm] = useState(empty), [error, setError] = useState(''), [page, setPage] = useState(1);
  const size = 10, pages = Math.max(1, Math.ceil(deliverymen.length / size)), rows = deliverymen.slice((page - 1) * size, page * size);
  const load = useMemo(() => { const m = {}; deliveries.forEach(d => { if (!d.deliverymanId) return; const x = m[d.deliverymanId] || (m[d.deliverymanId] = { active: 0, done: 0 }); if (d.status === 'delivered') x.done++; else if (!ISSUES.includes(d.status)) x.active++; }); return m; }, [deliveries]);
  const closeForm = () => { setFormOpen(false); setEditing(null); setForm(empty); setError(''); };
  const openEdit = p => { setEditing(p); setForm({ name: p.name, email: p.email, phone: p.phone || '', employeeId: p.employeeId || p.id, area: p.area || '', status: p.status || 'active', password: '' }); setError(''); setFormOpen(true); };
  const save = async e => { e.preventDefault(); try { const saved = editing ? await updateDeliveryman(editing, form) : await createDeliveryman(form); setDeliverymen(cur => editing ? cur.map(i => i.id === saved.id ? saved : i) : [...cur, saved].sort((a, b) => a.name.localeCompare(b.name))); notify(editing ? 'Deliveryman updated' : 'Deliveryman created'); closeForm(); } catch (err) { setError(err.message); } };
  const remove = async p => { if (!window.confirm(`Delete ${p.name}?`)) return; try { await deleteDeliveryman(p); setDeliverymen(cur => cur.filter(i => i.id !== p.id)); notify('Deliveryman deleted'); } catch (err) { setError(err.message); } };
  const F = (k, label, props = {}) => <label className="gd-lab">{label}<input className="gd-in" value={form[k]} onChange={e => setForm({ ...form, [k]: e.target.value })} {...props} /></label>;
  return <div className="gd-mscrim"><div className="gd-modal" role="dialog" aria-modal="true" aria-label="Delivery team">
    <div className="gd-dh"><div><b>Delivery team</b><div style={{ color: '#5b6579' }}>{deliverymen.length} deliverymen · see who has capacity before assigning</div></div><div className="gd-hb"><button className="gd-bt gd-p" onClick={() => { setEditing(null); setForm(empty); setError(''); setFormOpen(true); }}><Icon.Plus size={15} /> Add deliveryman</button><button className="gd-bt gd-ic" onClick={close} aria-label="Close"><Icon.X size={16} /></button></div></div>
    {error && !formOpen && <div className="gd-err" style={{ margin: '12px 22px 0' }}><Icon.AlertCircle size={15} />{error}</div>}
    <div className="gd-mb" style={{ padding: 0 }}><table><thead><tr>{['Employee ID', 'Name', 'Area', 'Phone', 'Active', 'Delivered', 'Status', ''].map(h => <th key={h}>{h}</th>)}</tr></thead><tbody>{rows.length ? rows.map(p => <tr key={p.id}><td><b>{p.employeeId}</b></td><td><span className="gd-av">{initials(p.name)}</span><b>{p.name}</b><small>{p.email}</small></td><td>{p.area || '—'}</td><td>{p.phone || '—'}</td><td><b>{load[p.id]?.active || 0}</b></td><td>{load[p.id]?.done || 0}</td><td><span className={`gd-pl ${p.status === 'active' ? '' : 'gd-o'}`}>{p.status === 'active' ? 'Active' : 'Inactive'}</span></td><td><button className="gd-bt gd-sm gd-ic" title="Edit" onClick={() => openEdit(p)}><Icon.Pencil size={14} /></button> <button className="gd-bt gd-sm gd-ic" title="Delete" onClick={() => remove(p)}><Icon.Trash2 size={14} /></button></td></tr>) : <tr><td colSpan="8" className="gd-empty">No deliverymen yet.</td></tr>}</tbody></table></div>
    <div className="gd-pg"><span>Showing {deliverymen.length ? (page - 1) * size + 1 : 0}–{Math.min(page * size, deliverymen.length)} of {deliverymen.length}</span><div><button className="gd-bt gd-sm" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button><b>Page {page} of {pages}</b><button className="gd-bt gd-sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button></div></div>
    {formOpen && <div className="gd-mscrim" style={{ zIndex: 70 }}><form className="gd-modal gd-sm" onSubmit={save}><div className="gd-dh"><b>{editing ? 'Edit deliveryman' : 'Add deliveryman'}</b><button type="button" className="gd-bt gd-ic" onClick={closeForm} aria-label="Close"><Icon.X size={16} /></button></div><div className="gd-mb">{error && <div className="gd-err"><Icon.AlertCircle size={15} />{error}</div>}
      <div className="gd-fg">{F('name', 'Name', { required: true })}{F('employeeId', 'Employee ID', { required: true })}{F('email', 'Email', { type: 'email', required: true })}{F('phone', 'Phone')}{F('area', 'Area')}<label className="gd-lab">Status<select className="gd-in" style={{ display: 'block', width: '100%', marginTop: 4 }} value={form.status} onChange={e => setForm({ ...form, status: e.target.value })}><option value="active">Active</option><option value="inactive">Inactive</option></select></label><div className="gd-f">{F('password', editing ? 'New password (leave blank to keep)' : 'Password', { type: 'password', minLength: editing ? undefined : 8, required: !editing })}</div></div></div>
      <div className="gd-df"><span style={{ flex: 1 }} /><button type="button" className="gd-bt" onClick={closeForm}>Cancel</button><button className="gd-bt gd-p">{editing ? 'Save changes' : 'Create deliveryman'}</button></div></form></div>}
  </div></div>;
}

/* ---------- detail drawer ---------- */
function Detail({ d, people, today, busy, flow, close, assign, sendOtp, verify, complete, setStatus, remove }) {
  const [otp, setOtp] = useState(''), [photo, setPhoto] = useState(''), [notes, setNotes] = useState(d.notes || ''), [mode, setMode] = useState(null), [reason, setReason] = useState(''), [reasonNote, setReasonNote] = useState(''), [err, setErr] = useState('');
  useEffect(() => { setOtp(''); setPhoto(''); setNotes(d.notes || ''); setMode(null); setReason(''); setReasonNote(''); setErr(''); }, [d.id]);
  const at = STEP_AT[d.status], proof = d.customerPhoto || d.proofPhoto, closed = CLOSED.includes(d.status) || d.status === 'return_requested';
  const onPhoto = async e => { const f = e.target.files?.[0]; if (!f) return; try { setPhoto(await shrink(f)); setErr(''); } catch (x) { setErr(x.message); } };
  const submitOutcome = e => { e.preventDefault(); if (!reason) return setErr('Choose a reason.'); setStatus(d, mode === 'cancel' ? 'cancelled' : 'return_requested', reasonNote.trim() ? `${reason}: ${reasonNote.trim()}` : reason).then(ok => ok && setMode(null)); };
  return <><div className="gd-scrim" onClick={close} /><aside className="gd-drawer" role="dialog" aria-label={`Delivery ${d.deliveryId}`}>
    <div className="gd-dh"><div><b>{d.deliveryId}</b><div style={{ color: '#5b6579' }}>{d.claimId ? `Claim ${d.claimId}` : 'Reward delivery'}</div></div><div style={{ display: 'flex', gap: 8, alignItems: 'center' }}><span className={`gd-pl ${pill(d.status)}`}>{LABEL[d.status] || d.status}</span><button className="gd-bt gd-ic" onClick={close} aria-label="Close"><Icon.X size={16} /></button></div></div>
    <div className="gd-db">
      {at !== undefined && <div className="gd-tl">{STEPS.map((s, i) => <div key={s} className={i < at || at === 4 ? 'gd-dn' : i === at ? 'gd-at' : ''}><i>{i < at || at === 4 ? '✓' : i + 1}</i>{s}</div>)}</div>}
      {overdue(d, today) && <div className="gd-note gd-bad">Overdue. Scheduled for {sched(d)}.</div>}
      <div className="gd-sec">Customer</div><div className="gd-kv"><div><span>Name</span><b>{d.customerName}</b></div><div><span>Customer ID</span><b>{d.customerId}</b></div><div><span>Phone</span><b>{d.phone ? <a href={`tel:${d.phone}`}>{d.phone}</a> : '—'}</b></div><div><span>Area</span><b>{d.area || '—'}</b></div><div className="gd-w2"><span>Address</span><b>{d.address || '—'}</b></div></div>
      <div className="gd-sec">Delivery</div><div className="gd-kv"><div><span>Reward</span><b>{reward(d)}</b></div><div><span>Scheduled</span><b>{sched(d) || 'Not scheduled'}</b></div>{d.rewardId && <div><span>Reward ID</span><b>{d.rewardId}</b></div>}{d.notes && <div className="gd-w2"><span>Notes</span><b>{d.notes}</b></div>}</div>
      <div className="gd-sec">Deliveryman</div>
      <select className="gd-in" style={{ width: '100%' }} value={d.deliverymanId || ''} disabled={busy || closed} onChange={e => assign(d, e.target.value)} aria-label="Deliveryman"><option value="">Unassigned</option>{people.map(p => <option key={p.id} value={p.id}>{p.name} ({p.employeeId}){p.area ? ` · ${p.area}` : ''}</option>)}</select>
      {err && <div className="gd-note gd-bad">{err}</div>}
      {!mode && <>
        {d.status === 'out_for_delivery' && <button className="gd-bt gd-p gd-full" style={{ marginTop: 14 }} disabled={busy} onClick={() => sendOtp(d)}>Send OTP to customer</button>}
        {d.status === 'otp_sent' && <form onSubmit={e => { e.preventDefault(); verify(d, otp).then(() => setOtp('')); }}>{flow.demoOtp && <div className="gd-note">Demo OTP: <b>{flow.demoOtp}</b></div>}<label className="gd-lab">Customer OTP<input className="gd-otp" value={otp} onChange={e => setOtp(e.target.value.replace(/\D/g, ''))} inputMode="numeric" maxLength="6" required /></label><button className="gd-bt gd-p gd-full" style={{ marginTop: 10 }} disabled={busy || otp.length < 4}>Verify OTP</button></form>}
        {d.status === 'verified' && <form onSubmit={e => { e.preventDefault(); if (!photo) return setErr('Customer photo is required.'); complete(d, photo, notes); }}><div className="gd-note gd-okn">OTP verified. Add a customer photo to finish.</div><label className="gd-photo">{photo ? <img src={photo} alt="Delivery proof" /> : <><Icon.Camera size={24} />Upload customer photo</>}<input type="file" accept="image/*" onChange={onPhoto} /></label><label className="gd-lab">Delivery notes (optional)<textarea className="gd-in" value={notes} onChange={e => setNotes(e.target.value)} /></label><button className="gd-bt gd-w gd-full" style={{ marginTop: 10 }} disabled={busy || !photo}>Complete delivery</button></form>}
        {d.status === 'return_requested' && <button className="gd-bt gd-p gd-full" style={{ marginTop: 14 }} disabled={busy} onClick={() => setStatus(d, 'returned', d.notes)}>Mark returned to hub</button>}
        {d.status === 'delivered' && <><div className="gd-note gd-okn">Delivery completed.</div>{proof && <><div className="gd-sec">Proof of delivery</div><img className="gd-proof" src={proof} alt="Proof of delivery" /></>}</>}
        {['cancelled', 'returned', 'failed'].includes(d.status) && <div className="gd-note gd-bad">{LABEL[d.status]}{d.notes ? `: ${d.notes}` : '.'}</div>}
      </>}
      {mode && <form onSubmit={submitOutcome}><div className="gd-sec">{mode === 'cancel' ? 'Why is this delivery cancelled?' : 'Why is the item being returned?'}</div><div className="gd-reasons">{(mode === 'cancel' ? CANCEL_REASONS : RETURN_REASONS).map(r => <label key={r}><input type="radio" name="reason" checked={reason === r} onChange={() => setReason(r)} />{r}</label>)}</div><textarea className="gd-in" placeholder="Add a note (optional)" value={reasonNote} onChange={e => setReasonNote(e.target.value)} /><div style={{ display: 'flex', gap: 8, marginTop: 10 }}><button type="button" className="gd-bt" style={{ flex: 1 }} onClick={() => setMode(null)}>Back</button><button className="gd-bt gd-d" style={{ flex: 1 }} disabled={busy || !reason}>{mode === 'cancel' ? 'Cancel delivery' : 'Request return'}</button></div></form>}
    </div>
    <div className="gd-df"><button className="gd-bt gd-d" onClick={() => remove(d)}><Icon.Trash2 size={14} /> Delete</button><span style={{ flex: 1 }} />
      {d.status === 'delivered' && !mode && <button className="gd-bt" onClick={() => setMode('return')}><Icon.RotateCcw size={14} /> Request return</button>}
      {!closed && !mode && <button className="gd-bt" onClick={() => setMode('cancel')}><Icon.XCircle size={14} /> Cancel delivery</button>}</div>
  </aside></>;
}

/* ---------- main portal ---------- */
function AdminDeliveryPortal({ notify }) {
  const [deliveries, setDeliveries] = useState([]), [people, setPeople] = useState([]), [loading, setLoading] = useState(true), [error, setError] = useState(''), [busy, setBusy] = useState(false), [progress, setProgress] = useState(null);
  const [tab, setTab] = useState('All'), [qLive, setQLive] = useState(''), [q, setQ] = useState(''), [person, setPerson] = useState('All'), [area, setArea] = useState('All'), [type, setType] = useState('All'), [size, setSize] = useState('All'), [from, setFrom] = useState(''), [to, setTo] = useState('');
  const [sort, setSort] = useState({ key: 'status', dir: 'asc' }), [page, setPage] = useState(1), [pageSize, setPageSize] = useState(50), [sel, setSel] = useState([]), [detailId, setDetailId] = useState(null), [flow, setFlow] = useState({ demoOtp: '' }), [team, setTeam] = useState(false), [bulkPerson, setBulkPerson] = useState('');
  const today = useMemo(() => new Date().toLocaleDateString('en-CA'), []);
  const refresh = () => { setLoading(true); setError(''); Promise.all([loadDeliveries(), loadDeliverymen()]).then(([items, ppl]) => { setDeliveries(items.map(normalize)); setPeople(ppl); setSel([]); }).catch(e => setError(e.message)).finally(() => setLoading(false)); };
  useEffect(() => { refresh(); }, []);
  useEffect(() => { const t = setTimeout(() => { setQ(qLive); setPage(1); }, 200); return () => clearTimeout(t); }, [qLive]);
  useEffect(() => { const k = e => e.key === 'Escape' && !team && setDetailId(null); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [team]);

  const replace = saved => { const item = normalize(saved); setDeliveries(cur => cur.map(r => r.id === item.id ? item : r)); window.dispatchEvent(new Event('delivery-updated')); return item; };
  const run = async (fn, ok) => { setBusy(true); setError(''); try { const r = await fn(); if (ok) notify(ok); return r ?? true; } catch (e) { setError(e.message); return false; } finally { setBusy(false); } };
  const update = (d, status, extras = {}, ok = 'Delivery updated') => run(async () => replace(await updateDelivery(d, { status, deliverymanId: extras.deliverymanId ?? d.deliverymanId, deliverymanName: extras.deliverymanName ?? d.deliverymanName, notes: extras.notes ?? d.notes })), ok);
  const assign = (d, personId) => { const p = people.find(x => x.id === personId); return update(d, p ? (d.status === 'pending' ? 'assigned' : d.status) : (d.status === 'assigned' ? 'pending' : d.status), { deliverymanId: p?.id || '', deliverymanName: p?.name || '' }, p ? `Assigned to ${p.name}` : 'Unassigned'); };
  const setStatus = (d, status, notes) => update(d, status, { notes }, status === 'cancelled' ? 'Delivery cancelled' : status === 'returned' ? 'Marked returned to hub' : 'Return requested');
  const sendOtp = d => run(async () => { const r = await sendDeliveryOtp(d); setFlow({ demoOtp: r.otp || '' }); setDeliveries(cur => cur.map(x => x.id === d.id ? { ...x, status: 'otp_sent' } : x)); notify(r.otp ? `Demo OTP: ${r.otp}` : 'OTP sent to customer'); });
  const verify = (d, otp) => run(async () => replace(await verifyDeliveryOtp(d, otp)), 'Customer OTP verified');
  const complete = (d, photo, notes) => run(async () => replace(await completeDelivery(d, { verified: true, customerPhoto: photo, notes })), 'Delivery completed');
  const remove = async d => { if (!window.confirm(`Delete delivery ${d.deliveryId}?`)) return; await run(async () => { await deleteDelivery(d); setDeliveries(cur => cur.filter(x => x.id !== d.id)); setSel(cur => cur.filter(id => id !== String(d.id))); setDetailId(null); }, 'Delivery deleted'); };

  const selSet = useMemo(() => new Set(sel), [sel]);
  const bulkAssign = async () => {
    const p = people.find(x => x.id === bulkPerson); if (!p) return;
    const targets = deliveries.filter(d => selSet.has(String(d.id)) && !CLOSED.includes(d.status) && d.status !== 'return_requested');
    if (!targets.length) return notify('Nothing to assign. Closed deliveries are skipped.');
    setBusy(true); setError(''); let ok = 0, fail = 0;
    for (let i = 0; i < targets.length; i += 5) {
      setProgress({ done: i, total: targets.length });
      const res = await Promise.allSettled(targets.slice(i, i + 5).map(d => updateDelivery(d, { status: d.status === 'pending' ? 'assigned' : d.status, deliverymanId: p.id, deliverymanName: p.name, notes: d.notes })));
      const saved = res.filter(r => r.status === 'fulfilled').map(r => normalize(r.value)); ok += saved.length; fail += res.length - saved.length;
      const m = new Map(saved.map(s => [s.id, s])); setDeliveries(cur => cur.map(x => m.get(x.id) || x));
    }
    setProgress(null); setBusy(false); setSel([]); setBulkPerson(''); window.dispatchEvent(new Event('delivery-updated'));
    notify(`${ok} assigned to ${p.name}${fail ? `, ${fail} failed` : ''}`);
  };
  const bulkDelete = async () => { if (!sel.length || !window.confirm(`Delete ${sel.length} selected deliveries? This cannot be undone.`)) return; await run(async () => { await deleteDeliveries(sel); setDeliveries(cur => cur.filter(x => !selSet.has(String(x.id)))); setSel([]); }, 'Selected deliveries deleted'); };

  const counts = useMemo(() => { const c = {}; TABS.forEach(t => { c[t[0]] = 0; }); deliveries.forEach(d => TABS.forEach(t => { if (t[1](d, today)) c[t[0]]++; })); return c; }, [deliveries, today]);
  const areas = useMemo(() => [...new Set(deliveries.map(d => d.area).filter(Boolean))].sort(), [deliveries]);
  const types = useMemo(() => [...new Set(deliveries.map(d => d.deliveryType || 'tshirt'))], [deliveries]);
  const sizes = useMemo(() => [...new Set(deliveries.map(d => d.size).filter(Boolean))], [deliveries]);
  const load = useMemo(() => { const m = {}; deliveries.forEach(d => { if (d.deliverymanId && (QUEUED.includes(d.status) || ONWAY.includes(d.status))) m[d.deliverymanId] = (m[d.deliverymanId] || 0) + 1; }); return m; }, [deliveries]);
  const filtered = useMemo(() => {
    const fn = TABS.find(t => t[0] === tab)[1], needle = q.trim().toLowerCase(), k = SORTERS[sort.key], dir = sort.dir === 'asc' ? 1 : -1;
    return deliveries.filter(d => fn(d, today) && (person === 'All' || (person === 'none' ? !d.deliverymanId : d.deliverymanId === person)) && (area === 'All' || d.area === area) && (type === 'All' || (d.deliveryType || 'tshirt') === type) && (size === 'All' || d.size === size) && (!from || sched(d) >= from) && (!to || (sched(d) && sched(d) <= to)) && (!needle || `${d.deliveryId} ${d.customerId} ${d.customerName} ${d.phone} ${d.address} ${d.area} ${d.claimId} ${d.deliverymanName}`.toLowerCase().includes(needle)))
      .sort((a, b) => dir * String(a[k] ?? '').localeCompare(String(b[k] ?? ''), undefined, { numeric: true }));
  }, [deliveries, tab, q, person, area, type, size, from, to, sort, today]);
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize)), cur = Math.min(page, pages), rows = filtered.slice((cur - 1) * pageSize, cur * pageSize);
  const pageIds = rows.map(d => String(d.id)), allOnPage = pageIds.length > 0 && pageIds.every(id => selSet.has(id));
  const filtersOn = person !== 'All' || area !== 'All' || type !== 'All' || size !== 'All' || from || to || qLive;
  const clearFilters = () => { setPerson('All'); setArea('All'); setType('All'); setSize('All'); setFrom(''); setTo(''); setQLive(''); setQ(''); setPage(1); };
  const f = setter => e => { setter(e.target.value); setPage(1); };
  const sortBy = key => { setSort(s => s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' }); setPage(1); };
  const detail = deliveries.find(d => d.id === detailId) || null;
  const finished = counts.Delivered + counts.Issues, rate = finished ? Math.round(counts.Delivered / finished * 100) : null;
  const next = d => d.status === 'out_for_delivery' ? ['Send OTP', () => sendOtp(d)] : d.status === 'otp_sent' ? ['Verify', () => { setFlow({ demoOtp: '' }); setDetailId(d.id); }] : d.status === 'verified' ? ['Complete', () => setDetailId(d.id)] : d.status === 'return_requested' ? ['Receive return', () => setDetailId(d.id)] : null;
  const Th = ({ k, children }) => <th aria-sort={sort.key === k ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}><button onClick={() => sortBy(k)}>{children}{sort.key === k && (sort.dir === 'asc' ? <Icon.ArrowUp size={12} /> : <Icon.ArrowDown size={12} />)}</button></th>;

  return <div className="gd">
    {team && <TeamModal close={() => setTeam(false)} deliverymen={people} setDeliverymen={setPeople} deliveries={deliveries} notify={notify} />}
    {detail && <Detail {...{ d: detail, people, today, busy, flow, assign, sendOtp, verify, complete, setStatus, remove }} close={() => setDetailId(null)} />}
    <div className="gd-h"><div><h1>Delivery operations</h1><p>Assign, track and verify reward deliveries across your whole team.</p></div>
      <div className="gd-hb"><button className="gd-bt" onClick={() => setTeam(true)}><Icon.Users size={15} /> Manage team</button><button className="gd-bt" disabled={!filtered.length} onClick={() => exportCsv(filtered, `deliveries-${today}.csv`)}><Icon.Download size={15} /> Export CSV</button><button className="gd-bt" onClick={refresh}><Icon.RefreshCw size={15} /> Refresh</button></div></div>
    <div className="gd-top">
      <div className="gd-c gd-pipe"><div><span>Pipeline</span><b>{deliveries.length.toLocaleString()} deliveries</b></div>
        <div className="gd-bar" role="group" aria-label="Pipeline">{PIPE.map(n => counts[n] > 0 && <button key={n} style={{ flex: counts[n], background: TABS.find(t => t[0] === n)[2] }} title={`${n}: ${counts[n]}`} aria-label={`${n}: ${counts[n]}`} onClick={() => { setTab(n); setPage(1); }} />)}</div>
        <div className="gd-leg">{PIPE.map(n => <button key={n} onClick={() => { setTab(n); setPage(1); }}><i style={{ background: TABS.find(t => t[0] === n)[2] }} />{n}<b>{counts[n].toLocaleString()}</b></button>)}</div></div>
      <div className={`gd-c gd-k ${counts.Unassigned ? 'gd-warn' : ''}`}><span>Needs a deliveryman</span><b>{counts.Unassigned.toLocaleString()}</b><small>Unassigned</small></div>
      <div className={`gd-c gd-k ${counts.Overdue ? 'gd-warn' : ''}`}><span>Overdue</span><b>{counts.Overdue.toLocaleString()}</b><small>Past scheduled date</small></div>
      <div className="gd-c gd-k"><span>Delivery rate</span><b>{rate === null ? '—' : `${rate}%`}</b><small>Delivered vs issues</small></div></div>
    <div className="gd-t" role="tablist">{TABS.map(t => <button key={t[0]} role="tab" aria-selected={tab === t[0]} className={`gd-tab ${tab === t[0] ? 'gd-on' : ''}`} onClick={() => { setTab(t[0]); setPage(1); }}>{t[0]}<i>{counts[t[0]].toLocaleString()}</i></button>)}</div>
    <div className="gd-bar2">
      <div className="gd-search"><Icon.Search size={15} /><input value={qLive} onChange={e => setQLive(e.target.value)} placeholder="Search ID, customer, phone, address, claim…" aria-label="Search deliveries" /></div>
      <select className="gd-in" value={person} onChange={f(setPerson)} aria-label="Deliveryman"><option value="All">All deliverymen</option><option value="none">Unassigned</option>{people.map(p => <option key={p.id} value={p.id}>{p.name} ({load[p.id] || 0} active)</option>)}</select>
      <select className="gd-in" value={area} onChange={f(setArea)} aria-label="Area"><option value="All">All areas</option>{areas.map(a => <option key={a}>{a}</option>)}</select>
      {types.length > 1 && <select className="gd-in" value={type} onChange={f(setType)} aria-label="Reward"><option value="All">All rewards</option>{types.map(t => <option key={t}>{t}</option>)}</select>}
      {sizes.length > 0 && <select className="gd-in" value={size} onChange={f(setSize)} aria-label="Size"><option value="All">All sizes</option>{sizes.map(s => <option key={s}>{s}</option>)}</select>}
      <label className="gd-dt">From<input className="gd-in" type="date" value={from} onChange={f(setFrom)} /></label><label className="gd-dt">To<input className="gd-in" type="date" value={to} onChange={f(setTo)} /></label>
      {filtersOn && <button className="gd-bt" onClick={clearFilters}><Icon.X size={14} /> Clear filters</button>}</div>
    {error && <div className="gd-err" role="alert"><Icon.AlertCircle size={15} />{error}<button onClick={() => setError('')} aria-label="Dismiss"><Icon.X size={14} /></button></div>}
    {sel.length > 0 && <div className="gd-bulk" role="region" aria-label="Bulk actions"><b>{sel.length.toLocaleString()} selected</b>
      <select className="gd-in" value={bulkPerson} onChange={e => setBulkPerson(e.target.value)} aria-label="Assign to"><option value="">Assign to…</option>{people.filter(p => p.status === 'active' || !p.status).map(p => <option key={p.id} value={p.id}>{p.name} ({load[p.id] || 0} active)</option>)}</select>
      <button className="gd-bt gd-p" disabled={!bulkPerson || busy} onClick={bulkAssign}>Assign</button>
      <button className="gd-bt" onClick={() => exportCsv(deliveries.filter(d => selSet.has(String(d.id))), `selected-deliveries-${today}.csv`)}><Icon.Download size={14} /> Export</button>
      <button className="gd-bt" disabled={busy} onClick={bulkDelete}><Icon.Trash2 size={14} /> Delete</button><span style={{ flex: 1 }} />
      {sel.length < filtered.length && <button className="gd-lnk" onClick={() => setSel(filtered.map(d => String(d.id)))}>Select all {filtered.length.toLocaleString()} matching</button>}
      <button className="gd-bt" onClick={() => setSel([])}>Clear</button>
      {progress && <div className="gd-prog"><i style={{ width: `${progress.done / progress.total * 100}%` }} /></div>}</div>}
    <section className="gd-c" style={{ overflow: 'hidden' }}>{loading ? <div className="gd-empty">Loading deliveries…</div> : <div className="gd-wrap"><table><thead><tr>
      <th style={{ width: 40 }}><input type="checkbox" aria-label="Select all on this page" checked={allOnPage} onChange={() => setSel(s => allOnPage ? s.filter(id => !pageIds.includes(id)) : [...new Set([...s, ...pageIds])])} /></th>
      <Th k="deliveryId">Delivery</Th><Th k="customerName">Customer</Th><Th k="area">Area</Th><th>Reward</th><Th k="deliverymanName">Deliveryman</Th><Th k="scheduledDate">Scheduled</Th><Th k="status">Status</Th><th style={{ textAlign: 'right' }}>Action</th></tr></thead>
      <tbody>{rows.length ? rows.map(d => { const a = next(d), done = CLOSED.includes(d.status) || d.status === 'return_requested', id = String(d.id); return <tr key={d.id} className={detailId === d.id ? 'gd-cur' : selSet.has(id) ? 'gd-sel' : ''}>
        <td><input type="checkbox" aria-label={`Select ${d.deliveryId}`} checked={selSet.has(id)} onChange={() => setSel(s => selSet.has(id) ? s.filter(x => x !== id) : [...s, id])} /></td>
        <td><button className="gd-id" onClick={() => { setFlow({ demoOtp: '' }); setDetailId(d.id); }}>{d.deliveryId}</button>{d.claimId && <small>{d.claimId}</small>}</td>
        <td><b>{d.customerName}</b><small>{d.customerId}{d.phone ? ` · ${d.phone}` : ''}</small></td><td>{d.area || '—'}</td><td>{reward(d)}</td>
        <td><select className={`gd-assign ${!d.deliverymanId && !done ? 'gd-un' : ''}`} value={d.deliverymanId || ''} disabled={busy || done} onChange={e => assign(d, e.target.value)} aria-label={`Deliveryman for ${d.deliveryId}`}><option value="">Unassigned</option>{people.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></td>
        <td>{sched(d) || '—'}{overdue(d, today) && <small className="gd-od">Overdue</small>}</td><td><span className={`gd-pl ${pill(d.status)}`}>{LABEL[d.status] || d.status}</span></td>
        <td style={{ textAlign: 'right' }}>{a && <button className="gd-bt gd-sm gd-p" disabled={busy} onClick={a[1]}>{a[0]}</button>} <button className="gd-bt gd-sm gd-ic" title="View details" aria-label={`View ${d.deliveryId}`} onClick={() => { setFlow({ demoOtp: '' }); setDetailId(d.id); }}><Icon.PanelRightOpen size={15} /></button></td></tr>; })
        : <tr><td colSpan="9"><div className="gd-empty"><b>{deliveries.length ? 'No deliveries match these filters' : 'No deliveries yet'}</b>{deliveries.length ? 'Try a different tab, or clear the filters.' : 'Deliveries appear here when customers claim a reward.'}</div></td></tr>}</tbody></table></div>}
      <div className="gd-pg"><span>{filtered.length ? `Showing ${((cur - 1) * pageSize + 1).toLocaleString()}–${Math.min(cur * pageSize, filtered.length).toLocaleString()} of ${filtered.length.toLocaleString()}` : '0 results'}</span>
        <div><label>Rows <select className="gd-in" value={pageSize} onChange={e => { setPageSize(Number(e.target.value)); setPage(1); }}>{[25, 50, 100, 200].map(n => <option key={n}>{n}</option>)}</select></label>
          <button className="gd-bt gd-sm gd-ic" disabled={cur === 1} onClick={() => setPage(1)} aria-label="First page"><Icon.ChevronsLeft size={14} /></button><button className="gd-bt gd-sm gd-ic" disabled={cur === 1} onClick={() => setPage(cur - 1)} aria-label="Previous page"><Icon.ChevronLeft size={14} /></button>
          <span>Page <input className="gd-in" type="number" min="1" max={pages} value={cur} onChange={e => setPage(Math.min(pages, Math.max(1, Number(e.target.value) || 1)))} aria-label="Page number" /> of {pages.toLocaleString()}</span>
          <button className="gd-bt gd-sm gd-ic" disabled={cur >= pages} onClick={() => setPage(cur + 1)} aria-label="Next page"><Icon.ChevronRight size={14} /></button><button className="gd-bt gd-sm gd-ic" disabled={cur >= pages} onClick={() => setPage(pages)} aria-label="Last page"><Icon.ChevronsRight size={14} /></button></div></div></section>
  </div>;
}

export { AdminDeliveryPortal };
