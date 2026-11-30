import React, { useEffect, useMemo, useState } from 'react';
import * as Icon from 'lucide-react';
import { loadDeliveries, updateDelivery, sendDeliveryOtp, verifyDeliveryOtp, completeDelivery } from './deliveryService';
import './deliveryman.css';

const STATUS_MAP = { Pending: 'pending', Assigned: 'assigned', 'Out for delivery': 'out_for_delivery', Delivered: 'delivered', Cancelled: 'cancelled' };
const normalize = item => ({ ...item, status: STATUS_MAP[item.status] || item.status });
const LABEL = { pending: 'Pending', assigned: 'Assigned', out_for_delivery: 'On the way', otp_sent: 'OTP sent', verified: 'Verified', delivered: 'Delivered', failed: 'Failed', cancelled: 'Cancelled', return_requested: 'Return requested', returned: 'Returned to hub' };
const GROUPS = { 'To start': ['pending', 'assigned'], 'In progress': ['out_for_delivery', 'otp_sent', 'verified'], Delivered: ['delivered'], Issues: ['failed', 'cancelled', 'return_requested', 'returned'] };
const RANK = { verified: 0, otp_sent: 1, out_for_delivery: 2, assigned: 3, pending: 3, return_requested: 4, failed: 5, delivered: 6, cancelled: 7, returned: 7 };
const STEPS = ['Assigned', 'On the way', 'OTP', 'Verified', 'Delivered'];
const STEP_AT = { pending: 0, assigned: 0, out_for_delivery: 1, otp_sent: 2, verified: 3, delivered: 4 };
const REASONS = ['Customer not available', 'Wrong or unreachable address', 'Customer refused', 'Customer asked to reschedule', 'Other'];
const CLOSED = ['delivered', 'cancelled', 'returned', 'return_requested', 'failed'];
const pill = s => s === 'delivered' ? '' : ['failed', 'cancelled', 'returned'].includes(s) ? 'dm-r' : s === 'return_requested' ? 'dm-o' : ['pending', 'assigned'].includes(s) ? 'dm-g' : 'dm-b';
const digits = p => String(p || '').replace(/\D/g, '');
const waLink = p => { const d = digits(p); return d ? `https://wa.me/${d.startsWith('0') ? '88' + d : d}` : ''; };
const mapLink = d => { const q = d.address || d.area; return q ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}` : ''; };
const dayLabel = (s, today) => { const d = String(s || '').slice(0, 10); return !d ? 'Today' : d === today ? 'Today' : d < today ? 'Overdue' : d; };
const shrink = file => new Promise((resolve, reject) => { const url = URL.createObjectURL(file), img = new Image(); img.onload = () => { const s = Math.min(1, 1280 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); resolve(c.toDataURL('image/jpeg', 0.8)); }; img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read this photo.')); }; img.src = url; });

export default function DeliverymanPortal({ notify, session }) {
  const [deliveries, setDeliveries] = useState([]), [loading, setLoading] = useState(true), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const [selectedId, setSelectedId] = useState(null), [otp, setOtp] = useState(''), [demoOtp, setDemoOtp] = useState(''), [photo, setPhoto] = useState(''), [notes, setNotes] = useState('');
  const [cancelling, setCancelling] = useState(false), [reason, setReason] = useState(''), [reasonNote, setReasonNote] = useState('');
  const [q, setQ] = useState(''), [group, setGroup] = useState('All'), [area, setArea] = useState('All'), [date, setDate] = useState('All'), [type, setType] = useState('All'), [sort, setSort] = useState('Smart'), [showFilters, setShowFilters] = useState(false);
  const today = useMemo(() => new Date().toLocaleDateString('en-CA'), []);
  const detail = deliveries.find(d => d.id === selectedId) || null;
  const who = session?.user?.name?.split(' ')[0];
  const hour = new Date().getHours(), greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  const refresh = () => { setLoading(true); setError(''); loadDeliveries().then(items => setDeliveries(items.map(normalize))).catch(e => setError(e.message)).finally(() => setLoading(false)); };
  useEffect(() => { refresh(); }, []);
  useEffect(() => { const k = e => e.key === 'Escape' && setSelectedId(null); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, []);
  useEffect(() => { const small = window.matchMedia('(max-width:999px)').matches; if (detail && small) { document.body.style.overflow = 'hidden'; return () => { document.body.style.overflow = ''; }; } }, [!!detail]);

  const select = item => { setSelectedId(item.id); setOtp(''); setDemoOtp(''); setPhoto(''); setNotes(''); setCancelling(false); setReason(''); setReasonNote(''); setError(''); };
  const replace = saved => { const item = normalize(saved); setDeliveries(cur => cur.map(r => r.id === item.id ? item : r)); window.dispatchEvent(new Event('delivery-updated')); };
  const run = async (fn, ok) => { setBusy(true); setError(''); try { await fn(); if (ok) notify(ok); } catch (e) { setError(e.message); } finally { setBusy(false); } };
  const who2 = d => ({ deliverymanId: d.deliverymanId, deliverymanName: d.deliverymanName });
  const setStatus = (d, status, ok, extra = {}) => run(async () => replace(await updateDelivery(d, { status, ...extra, ...who2(d) })), ok);
  const start = d => setStatus(d, 'out_for_delivery', 'Delivery started');
  const returnHub = d => setStatus(d, 'returned', 'Returned to hub');
  const sendOtp = d => run(async () => { const r = await sendDeliveryOtp(d); setDemoOtp(r.otp || ''); setOtp(''); setDeliveries(cur => cur.map(x => x.id === d.id ? { ...x, status: 'otp_sent' } : x)); notify(r.otp ? `Demo OTP: ${r.otp}` : 'OTP sent to customer'); });
  const verify = e => { e.preventDefault(); run(async () => { replace(await verifyDeliveryOtp(detail, otp)); setOtp(''); }, 'Customer OTP verified'); };
  const complete = e => { e.preventDefault(); if (!photo) return setError('Customer photo is required.'); run(async () => { replace(await completeDelivery(detail, { verified: true, customerPhoto: photo, notes })); setPhoto(''); setNotes(''); }, 'Delivery completed'); };
  const cancel = e => { e.preventDefault(); if (!reason) return setError('Choose a reason.'); setStatus(detail, 'cancelled', 'Delivery cancelled', { notes: reasonNote.trim() ? `${reason}: ${reasonNote.trim()}` : reason }).then(() => setCancelling(false)); };
  const onPhoto = async e => { const f = e.target.files?.[0]; if (!f) return; try { setPhoto(await shrink(f)); setError(''); } catch (err) { setError(err.message); } };

  const primary = d => ({ pending: ['Start delivery', () => { select(d); start(d); }], assigned: ['Start delivery', () => { select(d); start(d); }], out_for_delivery: ['Send OTP', () => { select(d); sendOtp(d); }], otp_sent: ['Verify OTP', () => select(d)], verified: ['Complete delivery', () => select(d)], return_requested: ['Return to hub', () => returnHub(d)] }[d.status]);
  const count = g => deliveries.filter(d => GROUPS[g].includes(d.status)).length;
  const areas = useMemo(() => [...new Set(deliveries.map(d => d.area).filter(Boolean))], [deliveries]);
  const types = useMemo(() => [...new Set(deliveries.map(d => d.deliveryType || 'tshirt'))], [deliveries]);
  const list = useMemo(() => {
    const dateOk = d => { const s = String(d.scheduledDate || '').slice(0, 10); return date === 'All' || (date === 'Today' ? !s || s <= today : s > today); };
    const sorter = { Smart: (a, b) => (RANK[a.status] ?? 9) - (RANK[b.status] ?? 9) || String(a.scheduledDate || '').localeCompare(String(b.scheduledDate || '')), 'Scheduled date': (a, b) => String(a.scheduledDate || '').localeCompare(String(b.scheduledDate || '')), Area: (a, b) => String(a.area || '').localeCompare(String(b.area || '')), 'Customer name': (a, b) => String(a.customerName || '').localeCompare(String(b.customerName || '')) }[sort];
    return deliveries.filter(d => (group === 'All' || GROUPS[group].includes(d.status)) && (area === 'All' || d.area === area) && (type === 'All' || (d.deliveryType || 'tshirt') === type) && dateOk(d) && `${d.deliveryId} ${d.customerId} ${d.customerName} ${d.phone} ${d.address} ${d.area}`.toLowerCase().includes(q.toLowerCase())).sort(sorter);
  }, [deliveries, group, area, type, date, sort, q, today]);
  const delivered = count('Delivered'), left = count('To start') + count('In progress');

  return <div className="dm">
    <div className="dm-h"><div><h1>{greet}{who ? `, ${who}` : ''}</h1><p>{left} {left === 1 ? 'delivery' : 'deliveries'} left. {delivered} of {deliveries.length} completed.</p></div><button className="dm-bt" onClick={refresh} aria-label="Refresh"><Icon.RefreshCw size={15} /> <span>Refresh</span></button></div>
    <div className="dm-prog"><div><b>{delivered} of {deliveries.length} delivered</b><span>{left} left</span></div><div className="dm-bar0"><i style={{ width: `${deliveries.length ? delivered / deliveries.length * 100 : 0}%` }} /></div></div>
    <div className="dm-st">{Object.keys(GROUPS).map(g => <button key={g} onClick={() => setGroup(group === g ? 'All' : g)}><span>{g}</span><b>{count(g)}</b></button>)}</div>
    <div className="dm-ch" role="tablist">{['All', ...Object.keys(GROUPS)].map(g => <button key={g} role="tab" aria-selected={group === g} className={`dm-chip ${group === g ? 'dm-on' : ''}`} onClick={() => setGroup(g)}>{g}<i>{g === 'All' ? deliveries.length : count(g)}</i></button>)}</div>
    <div className="dm-bar"><input className="dm-in" value={q} onChange={e => setQ(e.target.value)} placeholder="Search ID, name, phone, address…" aria-label="Search deliveries" />
      <button className="dm-bt dm-togg" onClick={() => setShowFilters(!showFilters)} aria-expanded={showFilters}><Icon.SlidersHorizontal size={15} /> Filters</button>
      <div className={`dm-sel2 ${showFilters ? 'dm-open' : ''}`}>
        <select className="dm-in" value={area} onChange={e => setArea(e.target.value)} aria-label="Area"><option value="All">All areas</option>{areas.map(a => <option key={a}>{a}</option>)}</select>
        <select className="dm-in" value={date} onChange={e => setDate(e.target.value)} aria-label="Date"><option value="All">All dates</option><option>Today</option><option>Upcoming</option></select>
        {types.length > 1 && <select className="dm-in" value={type} onChange={e => setType(e.target.value)} aria-label="Reward type"><option value="All">All rewards</option>{types.map(t => <option key={t}>{t}</option>)}</select>}
        <select className="dm-in" value={sort} onChange={e => setSort(e.target.value)} aria-label="Sort"><option value="Smart">Smart sort</option><option>Scheduled date</option><option>Area</option><option>Customer name</option></select></div></div>
    {error && <div className="dm-err" role="alert"><Icon.AlertCircle size={16} />{error}<button onClick={() => setError('')} aria-label="Dismiss"><Icon.X size={14} /></button></div>}
    <div className="dm-grid">
      <div className="dm-list">{loading ? <div className="dm-c dm-empty">Loading deliveries…</div> : list.length ? list.map(d => { const a = primary(d), map = mapLink(d); return <article key={d.id} tabIndex={0} className={`dm-c dm-card ${selectedId === d.id ? 'dm-sel' : ''}`} onClick={() => select(d)} onKeyDown={e => e.key === 'Enter' && select(d)}>
        <div className="dm-top"><span className="dm-id">{d.deliveryId}</span><span className={`dm-pl ${pill(d.status)}`}>{LABEL[d.status] || d.status}</span></div>
        <div><h3>{d.customerName}</h3><div className="dm-sub">{d.address || d.area || '—'}</div><div className="dm-sub">{[`${d.deliveryType || 'tshirt'}${d.size ? ` · ${d.size}` : ''}`, d.area, dayLabel(d.scheduledDate, today)].filter(Boolean).join(' · ')}</div></div>
        <div className="dm-act" onClick={e => e.stopPropagation()}>{d.phone && <a className="dm-bt" href={`tel:${d.phone}`}><Icon.Phone size={15} /> Call</a>}{map && <a className="dm-bt" href={map} target="_blank" rel="noopener noreferrer"><Icon.Navigation size={15} /> Navigate</a>}{a && <button className="dm-bt dm-p" disabled={busy} onClick={a[1]}>{a[0]}</button>}</div></article>; })
        : <div className="dm-c dm-empty"><b>{deliveries.length ? 'No deliveries match' : 'No deliveries assigned to you'}</b>{deliveries.length ? 'Try another filter or clear the search.' : 'New assignments will appear here.'}</div>}</div>
      <aside className={`dm-detail ${detail ? 'dm-open' : ''}`} aria-label="Delivery details">{detail ? <Detail {...{ d: detail, today, busy, otp, setOtp, demoOtp, photo, onPhoto, notes, setNotes, cancelling, setCancelling, reason, setReason, reasonNote, setReasonNote, start, sendOtp, verify, complete, cancel, returnHub, notify, close: () => setSelectedId(null) }} /> : <div className="dm-ph">Select a delivery to see details and next steps.</div>}</aside></div>
    {detail && <div className="dm-scrim" onClick={() => setSelectedId(null)} />}
  </div>;
}

function Detail(p) {
  const { d } = p, at = STEP_AT[d.status], wa = waLink(d.phone), map = mapLink(d);
  const copy = () => navigator.clipboard?.writeText(d.address || d.area || '').then(() => p.notify('Address copied'), () => {});
  return <>
    <div className="dm-handle" />
    <div className="dm-dh"><div><b>{d.deliveryId}</b><div className="dm-sub">Scheduled {dayLabel(d.scheduledDate, p.today).toLowerCase()}</div></div><div style={{ display: 'flex', gap: 8, alignItems: 'center' }}><span className={`dm-pl ${pill(d.status)}`}>{LABEL[d.status] || d.status}</span><button className="dm-bt dm-x" onClick={p.close} aria-label="Close"><Icon.X size={16} /></button></div></div>
    {at !== undefined && <div className="dm-tl" aria-label="Progress">{STEPS.map((s, i) => <div key={s} className={i < at || at === 4 ? 'dm-dn' : i === at ? 'dm-at' : ''}><i>{i < at || at === 4 ? '✓' : i + 1}</i>{s}</div>)}</div>}
    <div className="dm-kv" style={{ marginTop: at === undefined ? 14 : 0 }}>
      <div><span>Customer</span><b>{d.customerName}</b></div><div><span>Phone</span><b>{d.phone ? <a href={`tel:${d.phone}`}>{d.phone}</a> : '—'}</b></div>
      <div className="dm-w2"><span>Address</span><b>{d.address || d.area || '—'}</b>{(d.address || d.area) && <button className="dm-copy" onClick={copy}>Copy</button>}</div>
      <div><span>Reward</span><b>{d.deliveryType || 'tshirt'}{d.size ? ` · ${d.size}` : ''}</b></div><div><span>Customer ID</span><b>{d.customerId}</b></div>
      {d.rewardId && <div><span>Reward ID</span><b>{d.rewardId}</b></div>}{d.notes && <div className="dm-w2"><span>Notes</span><b>{d.notes}</b></div>}</div>
    <div className="dm-row3">{d.phone ? <a className="dm-bt" href={`tel:${d.phone}`}><Icon.Phone size={15} /> Call</a> : <span />}{wa ? <a className="dm-bt" href={wa} target="_blank" rel="noopener noreferrer"><Icon.MessageCircle size={15} /> WhatsApp</a> : <span />}{map ? <a className="dm-bt" href={map} target="_blank" rel="noopener noreferrer"><Icon.Navigation size={15} /> Navigate</a> : <span />}</div>
    {!p.cancelling && <>
      {['pending', 'assigned'].includes(d.status) && <button className="dm-bt dm-p dm-full" disabled={p.busy} onClick={() => p.start(d)}>Start delivery</button>}
      {d.status === 'out_for_delivery' && <><div className="dm-note">Reach the customer, then send them a one-time code.</div><button className="dm-bt dm-p dm-full" style={{ marginTop: 12 }} disabled={p.busy} onClick={() => p.sendOtp(d)}>Send OTP to customer</button></>}
      {d.status === 'otp_sent' && <form onSubmit={p.verify}>{p.demoOtp && <div className="dm-note">Demo OTP: <b>{p.demoOtp}</b></div>}<label className="dm-lab">Enter the customer's OTP<input className="dm-otp" value={p.otp} onChange={e => p.setOtp(e.target.value.replace(/\D/g, ''))} inputMode="numeric" autoComplete="one-time-code" maxLength="6" required autoFocus /></label><button className="dm-bt dm-p dm-full" style={{ marginTop: 12 }} disabled={p.busy || p.otp.length < 4}>Verify OTP</button><div className="dm-links"><button type="button" className="dm-link" onClick={() => p.sendOtp(d)}>Resend OTP</button></div></form>}
      {d.status === 'verified' && <form onSubmit={p.complete}><div className="dm-note dm-okn">OTP verified. Take a photo of the customer with the item.</div><label className="dm-photo">{p.photo ? <img src={p.photo} alt="Delivery proof" /> : <><Icon.Camera size={26} />Take or choose photo</>}<input type="file" accept="image/*" capture="environment" onChange={p.onPhoto} /></label>{p.photo && <label className="dm-link" style={{ display: 'inline-block' }}>Retake<input hidden type="file" accept="image/*" capture="environment" onChange={p.onPhoto} /></label>}<label className="dm-lab" style={{ marginTop: 8 }}>Delivery notes (optional)<textarea className="dm-in" value={p.notes} onChange={e => p.setNotes(e.target.value)} /></label><button className="dm-bt dm-w dm-full" style={{ marginTop: 12 }} disabled={p.busy || !p.photo}>Complete delivery</button></form>}
      {d.status === 'return_requested' && <button className="dm-bt dm-p dm-full" disabled={p.busy} onClick={() => p.returnHub(d)}>Return to hub</button>}
      {d.status === 'delivered' && <div className="dm-note dm-okn">Delivery completed. Nothing more to do.</div>}
      {['cancelled', 'returned', 'failed'].includes(d.status) && <div className="dm-note dm-bad">{LABEL[d.status]}{d.notes ? `: ${d.notes}` : '.'}</div>}
      {!CLOSED.includes(d.status) && <div className="dm-links"><span /><button className="dm-link dm-red" onClick={() => p.setCancelling(true)}>Can't deliver?</button></div>}</>}
    {p.cancelling && <form onSubmit={p.cancel}><b>Why can't you deliver?</b><div className="dm-reasons">{REASONS.map(r => <label key={r}><input type="radio" name="reason" value={r} checked={p.reason === r} onChange={() => p.setReason(r)} />{r}</label>)}</div><textarea className="dm-in" placeholder="Add a note (optional)" value={p.reasonNote} onChange={e => p.setReasonNote(e.target.value)} /><div className="dm-row3" style={{ gridTemplateColumns: '1fr 1fr' }}><button type="button" className="dm-bt" onClick={() => p.setCancelling(false)}>Back</button><button className="dm-bt dm-d" disabled={p.busy || !p.reason}>Cancel delivery</button></div></form>}
  </>;
}
