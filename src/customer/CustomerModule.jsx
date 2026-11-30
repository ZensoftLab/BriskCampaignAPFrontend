import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as Icon from 'lucide-react';
import * as XLSX from 'xlsx';
import { createCustomer, updateCustomer, deleteCustomer, deleteCustomers, deleteAllCustomers } from './customerService';
import './CustomerModule.css';

const money = v => `৳${Number(v || 0).toLocaleString('en-US')}`;
const initials = n => { const words = String(n || '?').trim().split(/\s+/).filter(Boolean); return (words.length > 1 ? words[0][0] + words[words.length - 1][0] : words[0]?.slice(0, 2) || '?').toUpperCase(); };
const ALL_COLUMNS = ['SN', 'Cust ID', 'Username', 'Name', 'Package', 'Balance', 'Exp Date', 'Last Logout', 'Mobile', 'Created', 'Status', 'Flat/Level', 'House', 'Road', 'Area', 'IP', 'POP', 'Group', 'Net Bill', 'VLAN/Box', 'NID', 'Email', 'Discount', 'Bill Cycle', 'Remarks', 'DoB', 'Used Months', 'whatsapp', 'assignedStaff', 'connectionStartDate', 'referral'];
const MAIN_COLUMNS = ['Cust ID', 'Package', 'Balance', 'Exp Date', 'Mobile', 'Area', 'Used Months', 'Status'];
const LEGACY = { 'Cust ID': 'customerId', Username: 'userId', Name: 'name', Package: 'package', Mobile: 'phone', Area: 'area', NID: 'nid', Email: 'email', DoB: 'dateOfBirth' };
const val = (c, col) => c[col] !== undefined ? c[col] : (LEGACY[col] ? c[LEGACY[col]] : undefined);
const show = (c, col) => {
  const v = val(c, col);
  if (v === null || v === undefined || v === '') return '—';
  if (['Balance', 'Net Bill', 'Discount'].includes(col)) return money(v);
  if (col === 'referral') return v?.code || '—';
  return String(v);
};
const isRealPhoto = photo => Boolean(photo && !String(photo).includes('pravatar.cc'));
const Avatar = ({ c }) => isRealPhoto(c.profilePhoto) ? <img className="bk-av" src={c.profilePhoto} alt="" /> : <span className="bk-av">{initials(c.name)}</span>;
const Status = ({ s }) => <span className={`bk-pill ${s === 'Active' ? '' : 'off'}`}>{s || '—'}</span>;
const importKey = key => String(key).toLowerCase().replace(/[^a-z0-9]/g, '');
const importValue = (row, ...keys) => {
  const wanted = keys.map(importKey);
  const key = Object.keys(row).find(name => wanted.includes(importKey(name)));
  return key === undefined ? '' : row[key];
};
const importNumber = value => Number(String(value ?? '').replace(/,/g, '').trim()) || 0;
const customerFromImportRow = row => {
  const customerId = String(importValue(row, 'Cust ID', 'customerId', 'userid') || '').trim();
  const phone = String(importValue(row, 'Mobile', 'phone', 'phoneNumber', 'mobileNumber') || '').trim();
  return {
    SN: importNumber(importValue(row, 'SN', 'sequence')) || null,
    customerId,
    userId: String(importValue(row, 'Username', 'userId', 'userid') || customerId).trim(),
    name: String(importValue(row, 'Name', 'customerName') || 'Imported customer').trim(),
    package: String(importValue(row, 'Package', 'connectionPackage', 'connection') || '100').trim(),
    balance: importNumber(importValue(row, 'Balance', 'balance')),
    expDate: importValue(row, 'Exp Date', 'expiryDate', 'expDate') || null,
    lastLogout: importValue(row, 'Last Logout', 'lastLogout') || null,
    phone,
    created: importValue(row, 'Created', 'created') || null,
    status: String(importValue(row, 'Status', 'accountStatus') || 'Active').trim(),
    flatLevel: importValue(row, 'Flat/Level', 'flatLevel') || null,
    house: importValue(row, 'House', 'house') || null,
    road: importValue(row, 'Road', 'road', 'address') || null,
    area: String(importValue(row, 'Area', 'area', 'zone') || 'Unassigned').trim(),
    ip: importValue(row, 'IP', 'ip') || null,
    pop: importValue(row, 'POP', 'pop') || null,
    group: importValue(row, 'Group', 'group') || null,
    netBill: String(importValue(row, 'Net Bill', 'netBill', 'monthlyBill', 'packagePrice') || '0').trim(),
    vlanBox: importValue(row, 'VLAN/Box', 'vlanBox') || null,
    nid: importValue(row, 'NID', 'nid') || null,
    email: importValue(row, 'Email', 'email') || null,
    discount: importNumber(importValue(row, 'Discount', 'discount')),
    billCycle: importValue(row, 'Bill Cycle', 'billCycle') || null,
    remarks: importValue(row, 'Remarks', 'remarks') || null,
    dateOfBirth: importValue(row, 'DoB', 'dob', 'dateOfBirth') || null,
    usedMonths: importNumber(importValue(row, 'Used Months', 'usedMonths')),
    whatsapp: String(importValue(row, 'whatsapp', 'WhatsApp', 'whatsappNumber') || phone).trim(),
    profilePhoto: importValue(row, 'profilePhoto', 'photo') || undefined,
    assignedStaff: importValue(row, 'assignedStaff', 'salesperson', 'deliveryman') || 'Unassigned',
    connectionStartDate: importValue(row, 'connectionStartDate', 'connectionDate') || null
  };
};

export default function CustomerModule({ records, saveCustomers, notify, onCreateCampaign, customerMeta = {}, onCustomerPageChange }) {
  const [query, setQuery] = useState(''), [status, setStatus] = useState('All'), [area, setArea] = useState('All');
  const [selected, setSelected] = useState(null), [editing, setEditing] = useState(null), [adding, setAdding] = useState(false);
  const [checked, setChecked] = useState([]), [allCols, setAllCols] = useState(false);
  const tableWrapRef = useRef(null), tableScrollRef = useRef(null), tableScrollContentRef = useRef(null);
  const cols = allCols ? ALL_COLUMNS.filter(c => c !== 'Name') : MAIN_COLUMNS;
  const totalCustomers = customerMeta.total ?? records.length;
  const currentPage = customerMeta.page || 1;
  const totalPages = customerMeta.totalPages || 1;
  const pageSize = customerMeta.pageSize || 100;
  const firstCustomer = totalCustomers ? ((currentPage - 1) * pageSize) + 1 : 0;
  const lastCustomer = Math.min(currentPage * pageSize, totalCustomers);
  const pageButtons = Array.from({ length: Math.min(5, totalPages) }, (_, index) => {
    const start = Math.min(Math.max(1, currentPage - 2), Math.max(1, totalPages - 4));
    return start + index;
  }).filter(pageNumber => pageNumber <= totalPages);
  const areas = useMemo(() => [...new Set(records.map(c => c.area).filter(Boolean))], [records]);
  const filtered = useMemo(() => records.filter(c =>
    ALL_COLUMNS.map(col => val(c, col)).filter(Boolean).join(' ').toLowerCase().includes(query.toLowerCase()) &&
    (status === 'All' || c.status === status) && (area === 'All' || c.area === area)), [records, query, status, area]);
  useEffect(() => {
    const wrap = tableWrapRef.current, rail = tableScrollRef.current, content = tableScrollContentRef.current;
    if (!wrap || !rail || !content) return undefined;
    const resize = () => { content.style.width = `${wrap.scrollWidth}px`; };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(wrap);
    return () => observer.disconnect();
  }, [filtered, allCols]);
  const count = s => records.filter(c => c.status === s).length;
  const allOn = filtered.length > 0 && filtered.every(c => checked.includes(c.id));
  const flip = id => setChecked(x => x.includes(id) ? x.filter(i => i !== id) : [...x, id]);

  const commit = async (form, customer) => { try { const usedMonths = Math.max(0, Number(form.usedMonths) || 0); const payload = { ...form, usedMonths, 'Used Months': usedMonths }; const saved = customer ? await updateCustomer(customer, payload) : await createCustomer(payload); saveCustomers(customer ? records.map(c => c.id === saved.id ? saved : c) : [...records, saved]); setEditing(null); setAdding(false); notify(customer ? 'Customer updated' : 'Customer added'); } catch (e) { notify(e.message); } };
  const toggle = async c => { try { const saved = await updateCustomer(c, { status: c.status === 'Active' ? 'Inactive' : 'Active' }); saveCustomers(records.map(x => x.id === saved.id ? saved : x)); notify(`Customer ${c.status === 'Active' ? 'deactivated' : 'activated'}`); } catch (e) { notify(e.message); } };
  const remove = async c => { if (!window.confirm(`Delete ${c.name}? This cannot be undone.`)) return; try { await deleteCustomer(c); saveCustomers(records.filter(x => x.id !== c.id)); setChecked(x => x.filter(i => i !== c.id)); notify('Customer deleted'); } catch (e) { notify(e.message); } };
  const removeSelected = async () => {
    const selectedCustomers = records.filter(c => checked.includes(c.id));
    if (!selectedCustomers.length) return;
    const label = selectedCustomers.length === totalCustomers ? 'all customers' : `${selectedCustomers.length} selected customers`;
    if (!window.confirm(`Delete ${label}? This cannot be undone.`)) return;
    try {
      await deleteCustomers(selectedCustomers);
      const deletedIds = new Set(selectedCustomers.map(c => c.id));
      saveCustomers(records.filter(c => !deletedIds.has(c.id)));
      setChecked([]);
      notify(`${selectedCustomers.length} customer${selectedCustomers.length === 1 ? '' : 's'} deleted`);
    } catch (e) { notify(e.message); }
  };
  const removeAll = async () => {
    if (!totalCustomers || !window.confirm(`Delete all ${totalCustomers} customers? This cannot be undone.`)) return;
    try {
      await deleteAllCustomers();
      saveCustomers([]);
      setChecked([]);
      notify('All customers deleted');
    } catch (e) { notify(e.message); }
  };
  const importFile = event => { const file = event.target.files?.[0]; if (!file) return; const reader = new FileReader(); reader.onload = async e => { try { let rows; if (file.name.toLowerCase().endsWith('.json')) { const parsed = JSON.parse(e.target.result); rows = Array.isArray(parsed) ? parsed : parsed.customers || parsed.data || [parsed]; if (!Array.isArray(rows)) throw new Error('JSON must contain a customer object or array.'); } else { const wb = XLSX.read(e.target.result, { type: 'array' }); rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' }); } const imported = [], failed = []; for (const [index, row] of rows.entries()) { const customer = customerFromImportRow(row); if (!customer.customerId) customer.customerId = `BRK-IMP-${String(index + 1).padStart(4, '0')}`; if (!customer.phone || !customer.name || !customer.area) { failed.push(index + 1); continue; } try { imported.push(await createCustomer(customer)); } catch { failed.push(index + 1); } } saveCustomers([...records, ...imported]); notify(`${imported.length} customer${imported.length === 1 ? '' : 's'} imported${failed.length ? `, ${failed.length} skipped` : ''}`); } catch (error) { notify(error.message || 'Could not import this file. Check the CSV or JSON structure.'); } }; if (file.name.toLowerCase().endsWith('.json')) reader.readAsText(file); else reader.readAsArrayBuffer(file); event.target.value = ''; };

  return <div className="bk">
    {(adding || editing) && <CustomerForm customer={editing} close={() => { setAdding(false); setEditing(null); }} submit={commit} />}
    {selected && <CustomerProfile customer={selected} close={() => setSelected(null)} edit={() => { setEditing(selected); setSelected(null); }} offer={onCreateCampaign && (() => onCreateCampaign([selected.customerId]))} />}
    <div className="bk-head"><div><h1>Customers</h1><p>Find the people you want to reach, then send them an offer on WhatsApp.</p></div>
      <div className="bk-bar" style={{ margin: 0 }}>
        <label className="bk-btn" style={{ cursor: 'pointer' }}><Icon.Upload size={15} /> Import CSV / JSON<input hidden type="file" accept=".csv,.json,.xlsx,.xls" onChange={importFile} /></label>
        <button className="bk-btn primary" onClick={() => setAdding(true)}><Icon.Plus size={15} /> Add customer</button></div></div>
    <div className="bk-stats">
      <div className="bk-stat"><span className="bk-stat-icon blue"><Icon.Users size={19} /></span><div><span>Total customers</span><b>{totalCustomers.toLocaleString()}</b></div></div>
      <div className="bk-stat"><span className="bk-stat-icon green"><Icon.UserCheck size={19} /></span><div><span>Active</span><b>{count('Active').toLocaleString()}</b></div></div>
      <div className="bk-stat"><span className="bk-stat-icon orange"><Icon.UserX size={19} /></span><div><span>Inactive</span><b>{count('Inactive').toLocaleString()}</b></div></div>
      <div className="bk-stat"><span className="bk-stat-icon purple"><Icon.MessageCircle size={19} /></span><div><span>Reachable on WhatsApp</span><b>{records.filter(c => c.whatsapp || c.phone).length.toLocaleString()}</b></div></div></div>
    <div className="bk-tabs" role="tablist">{['All', 'Active', 'Inactive'].map(s => <button key={s} role="tab" aria-selected={status === s} className={`bk-tab ${status === s ? 'on' : ''}`} onClick={() => setStatus(s)}>{s}<small>{s === 'All' ? totalCustomers : count(s)}</small></button>)}</div>
    <div className="bk-bar">
      <div className="bk-search"><Icon.Search size={16} /><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search name, ID, phone, area…" aria-label="Search customers" /></div>
      <select className="bk-btn" value={area} onChange={e => setArea(e.target.value)} aria-label="Area"><option value="All">All areas</option>{areas.map(a => <option key={a}>{a}</option>)}</select>
      <button className="bk-btn" onClick={() => setAllCols(!allCols)}><Icon.Columns3 size={15} /> {allCols ? 'Fewer columns' : 'All columns'}</button></div>
    <section className="bk-panel">{filtered.length ? <><div className="bk-wrap" ref={tableWrapRef} onScroll={e => { if (tableScrollRef.current) tableScrollRef.current.scrollLeft = e.currentTarget.scrollLeft; }}><table><thead><tr>
      <th><input type="checkbox" aria-label="Select all" checked={allOn} onChange={() => setChecked(allOn ? [] : filtered.map(c => c.id))} /></th><th>Customer</th>{cols.map(c => <th key={c}>{c}</th>)}<th></th></tr></thead>
      <tbody>{filtered.map(c => <tr key={c.id || c.customerId} className={checked.includes(c.id) ? 'sel' : ''}>
        <td><input type="checkbox" aria-label={`Select ${c.name}`} checked={checked.includes(c.id)} onChange={() => flip(c.id)} /></td>
        <td><button className="bk-who" onClick={() => setSelected(c)}><Avatar c={c} /><span><b>{c.name}</b><small>{c.userId}</small></span></button></td>
        {cols.map(col => <td key={col}>{col === 'Status' ? <Status s={val(c, col)} /> : col === 'Package' ? showPackage(val(c, col)) : show(c, col)}</td>)}
        <td><button className="bk-btn icon" title="Edit" onClick={() => setEditing(c)}><Icon.Pencil size={15} /></button><button className="bk-btn icon" title={c.status === 'Active' ? 'Deactivate' : 'Activate'} onClick={() => toggle(c)}><Icon.Power size={15} /></button><button className="bk-btn icon" title="Delete" onClick={() => remove(c)}><Icon.Trash2 size={15} /></button></td></tr>)}</tbody></table></div><div className="bk-scroll-rail" ref={tableScrollRef} onScroll={e => { if (tableWrapRef.current) tableWrapRef.current.scrollLeft = e.currentTarget.scrollLeft; }} aria-label="Scroll customer table horizontally"><div ref={tableScrollContentRef} /></div></>
      : <div className="bk-empty"><b>{records.length ? 'No customers match these filters' : 'No customers yet'}</b>{records.length ? 'Clear the search or choose a different area.' : 'Add a customer or import a CSV / Excel file to get started.'}</div>}
      <div className="bk-foot"><span>Showing {firstCustomer.toLocaleString()}–{lastCustomer.toLocaleString()} of {totalCustomers.toLocaleString()} customers</span><div className="bk-pagination"><button className="bk-btn icon" disabled={currentPage <= 1} onClick={() => { setChecked([]); onCustomerPageChange?.(currentPage - 1); }} aria-label="Previous page"><Icon.ChevronLeft size={15} /></button>{pageButtons.map(pageNumber => <button key={pageNumber} className={`bk-btn page-number ${pageNumber === currentPage ? 'current' : ''}`} onClick={() => { setChecked([]); onCustomerPageChange?.(pageNumber); }}>{pageNumber}</button>)}<button className="bk-btn icon" disabled={currentPage >= totalPages} onClick={() => { setChecked([]); onCustomerPageChange?.(currentPage + 1); }} aria-label="Next page"><Icon.ChevronRight size={15} /></button></div></div></section>
    {checked.length > 0 && <div className="bk-bulk"><b>{checked.length} selected</b>
      {onCreateCampaign && <button className="bk-btn wa" onClick={() => onCreateCampaign(records.filter(c => checked.includes(c.id)).map(c => c.customerId))}><Icon.MessageCircle size={15} /> Send offer on WhatsApp</button>}
      <button className="bk-btn danger" onClick={removeSelected}><Icon.Trash2 size={15} /> Delete selected</button>
      {checked.length === records.length && records.length > 0 && <button className="bk-btn danger" onClick={removeAll}><Icon.Trash2 size={15} /> Delete all</button>}
      <button className="bk-btn" onClick={() => setChecked([])}>Clear</button></div>}
  </div>;
}

function showPackage(value) {
  if (value === null || value === undefined || value === '') return '—';
  const text = String(value);
  return /\bmbps\b/i.test(text) || !/^\d+$/.test(text.trim()) ? text : `${text} Mbps`;
}

function CustomerForm({ customer, close, submit }) {
  const [form, setForm] = useState({
    sn: customer?.SN ?? customer?.sn ?? '', customerId: customer?.customerId ?? customer?.['Cust ID'] ?? '', userId: customer?.userId ?? customer?.Username ?? '',
    name: customer?.name ?? customer?.Name ?? '', package: customer?.package ?? customer?.Package ?? '', balance: customer?.Balance ?? customer?.balance ?? 0,
    expDate: customer?.['Exp Date'] ?? customer?.expDate ?? '', lastLogout: customer?.['Last Logout'] ?? customer?.lastLogout ?? '',
    phone: customer?.phone ?? customer?.Mobile ?? '', created: customer?.Created ?? customer?.created ?? '', status: customer?.status ?? customer?.Status ?? 'Active',
    flatLevel: customer?.['Flat/Level'] ?? customer?.flatLevel ?? '', house: customer?.House ?? customer?.house ?? '', road: customer?.Road ?? customer?.road ?? customer?.address ?? '',
    area: customer?.area ?? customer?.Area ?? '', ip: customer?.IP ?? customer?.ip ?? '', pop: customer?.POP ?? customer?.pop ?? '', group: customer?.Group ?? customer?.group ?? '',
    netBill: customer?.['Net Bill'] ?? customer?.netBill ?? customer?.monthlyBill ?? '', vlanBox: customer?.['VLAN/Box'] ?? customer?.vlanBox ?? '', nid: customer?.nid ?? customer?.NID ?? '',
    email: customer?.email ?? customer?.Email ?? '', discount: customer?.Discount ?? customer?.discount ?? 0, billCycle: customer?.['Bill Cycle'] ?? customer?.billCycle ?? '',
    remarks: customer?.Remarks ?? customer?.remarks ?? '', dateOfBirth: customer?.dateOfBirth ?? customer?.DoB ?? '', usedMonths: customer?.['Used Months'] ?? customer?.usedMonths ?? 0,
    whatsapp: customer?.whatsapp ?? '', assignedStaff: customer?.assignedStaff ?? 'Unassigned', connectionStartDate: customer?.connectionStartDate ?? '', profilePhoto: isRealPhoto(customer?.profilePhoto) ? customer.profilePhoto : ''
  });
  const set = e => setForm({ ...form, [e.target.name]: e.target.value });
  const photo = e => { const f = e.target.files?.[0]; if (!f || !f.type.startsWith('image/') || f.size > 5 * 1024 * 1024) return; const r = new FileReader(); r.onload = x => setForm(c => ({ ...c, profilePhoto: x.target.result })); r.readAsDataURL(f); };
  const F = ([name, label, type = 'text', req, full]) => <label key={name} className={`bk-f ${full ? 'full' : ''}`}>{label}<input name={name} type={type} value={form[name]} onChange={set} required={req} /></label>;
  return <div className="bk-scrim" onClick={close}><form className="bk-drawer" onClick={e => e.stopPropagation()} onSubmit={e => { e.preventDefault(); submit(form, customer); }}>
    <div className="bk-dh"><h2>{customer ? 'Edit customer' : 'Add customer'}</h2><button type="button" className="bk-btn icon" onClick={close} aria-label="Close"><Icon.X size={18} /></button></div>
    <div className="bk-db"><div className="bk-grid">
      <div className="full" style={{ display: 'flex', gap: 14, alignItems: 'center' }}><Avatar c={form} /><label className="bk-btn" style={{ cursor: 'pointer' }}><Icon.Camera size={15} /> {form.profilePhoto ? 'Change photo' : 'Add photo'}<input hidden type="file" accept="image/jpeg,image/png,image/webp" onChange={photo} /></label><small style={{ color: 'var(--sub)' }}>JPG, PNG or WebP, up to 5 MB</small></div>
      {[['sn', 'SN', 'number'], ['customerId', 'Cust ID'], ['userId', 'Username'], ['name', 'Name', 'text', 1, 1], ['balance', 'Balance', 'number'], ['expDate', 'Exp Date'], ['lastLogout', 'Last Logout'], ['phone', 'Mobile', 'text', 1], ['created', 'Created', 'date'], ['flatLevel', 'Flat/Level'], ['house', 'House'], ['road', 'Road', 'text', 0, 1], ['area', 'Area', 'text', 1], ['ip', 'IP'], ['pop', 'POP'], ['group', 'Group'], ['netBill', 'Net Bill'], ['vlanBox', 'VLAN/Box'], ['nid', 'NID'], ['email', 'Email', 'email'], ['discount', 'Discount', 'number'], ['billCycle', 'Bill Cycle'], ['remarks', 'Remarks', 'text', 0, 1], ['dateOfBirth', 'DoB', 'date'], ['usedMonths', 'Used Months', 'number'], ['whatsapp', 'WhatsApp'], ['assignedStaff', 'Assigned staff'], ['connectionStartDate', 'Connection start date', 'date']].map(F)}
      <label className="bk-f">Package<input name="package" value={form.package} onChange={set} placeholder="e.g. Platinum_Plus" /></label>
      <label className="bk-f">Status<select name="status" value={form.status} onChange={set}><option>Active</option><option>Inactive</option><option>Expired</option><option>Suspended</option><option>Pending</option></select></label></div></div>
    <div className="bk-df"><button type="button" className="bk-btn" onClick={close}>Cancel</button><button type="submit" className="bk-btn primary"><Icon.Check size={15} /> {customer ? 'Save changes' : 'Add customer'}</button></div></form></div>;
}

function CustomerProfile({ customer: c, close, edit, offer }) {
  const comms = c.communicationHistory || [];
  const fields = [['Phone', c.phone], ['WhatsApp', c.whatsapp], ['Email', c.email], ['NID', c.nid], ['Address', c.address], ['Area', c.area], ['Package', showPackage(c.package)], ['Used Months', c.usedMonths ?? c['Used Months'] ?? 0], ['Monthly bill', c.monthlyBill != null && money(c.monthlyBill)], ['Connected since', c.connectionStartDate], ['Duration', c.duration], ['Birthday', c.dateOfBirth], ['Assigned staff', c.assignedStaff]];
  return <div className="bk-scrim" onClick={close}><div className="bk-drawer" onClick={e => e.stopPropagation()}>
    <div className="bk-dh"><div style={{ display: 'flex', gap: 12, alignItems: 'center' }}><Avatar c={c} /><div><h2>{c.name}</h2><small style={{ color: 'var(--sub)' }}>{c.customerId} · {c.userId}</small></div><Status s={c.status} /></div><button className="bk-btn icon" onClick={close} aria-label="Close"><Icon.X size={18} /></button></div>
    <div className="bk-db"><div className="bk-kv">{fields.map(([k, v]) => <div key={k}><span>{k}</span><b>{v || '—'}</b></div>)}</div>
      <h3 className="bk-h3">Messages received</h3>{comms.length ? comms.map(x => <div className="bk-hist" key={x.date + x.channel}>{x.channel} · {x.subject}<br /><small>{x.date} · {x.status}</small></div>) : <p style={{ color: 'var(--sub)' }}>No messages sent yet.</p>}
      <h3 className="bk-h3">Referrals</h3><p style={{ margin: 0 }}>{c.referral?.totalReferrals || 0} referred, {c.referral?.successfulReferrals || 0} connected{c.referral?.code && <> · code <b>{c.referral.code}</b></>}</p>
      <h3 className="bk-h3">Rewards</h3>{c.loyaltyHistory?.length ? c.loyaltyHistory.map(x => <div className="bk-hist" key={x.title}>{x.title}<br /><small>{x.status}</small></div>) : <p style={{ color: 'var(--sub)' }}>No rewards yet.</p>}
      <h3 className="bk-h3">Purchases</h3>{c.purchaseHistory?.length ? c.purchaseHistory.map(x => <div className="bk-hist" key={x.orderId}>{x.orderId} · {x.items}<br /><small>{money(x.amount)}</small></div>) : <p style={{ color: 'var(--sub)' }}>No purchases yet.</p>}</div>
    <div className="bk-df">{offer && <button className="bk-btn wa" onClick={offer}><Icon.MessageCircle size={15} /> Send offer</button>}<button className="bk-btn primary" onClick={edit}><Icon.Pencil size={15} /> Edit</button></div></div></div>;
}
