import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as Icon from 'lucide-react';
import * as XLSX from 'xlsx';
import { createCustomer, updateCustomer, deleteCustomer, deleteCustomers, deleteAllCustomers, loadCustomers } from './customerService';
import { calculatedUsedMonths } from '../campaign/campaignService';
import './CustomerModule.css';

const money = v => `৳${Number(v || 0).toLocaleString('en-US')}`;
const initials = n => { const words = String(n || '?').trim().split(/\s+/).filter(Boolean); return (words.length > 1 ? words[0][0] + words[words.length - 1][0] : words[0]?.slice(0, 2) || '?').toUpperCase(); };
const ALL_COLUMNS = ['Cust ID', 'Name', 'Package', 'Mobile', 'Joining_Date', 'Status', 'Housing', 'Address', 'Zone', 'User_ID', 'Used Months', 'assignedStaff', 'connectionStartDate', 'referral'];
const MAIN_COLUMNS = ['Cust ID', 'Package', 'Mobile', 'Zone', 'Housing', 'Address', 'Joining_Date', 'Used Months', 'Status'];
const LEGACY = { 'Cust ID': 'customerId', User_ID: 'userId', Name: 'name', Package: 'package', Mobile: 'phone', Zone: 'zone', Housing: 'housing', Joining_Date: 'created', Duration: 'usedMonths', Email: 'email', DoB: 'dateOfBirth' };
const val = (c, col) => {
  if (col === 'Housing') return c.housing ?? c.Housing;
  if (col === 'Joining_Date') return c.Joining_Date ?? c.connectionStartDate ?? c.created;
  return c[col] !== undefined ? c[col] : (LEGACY[col] ? c[LEGACY[col]] : undefined);
};
const show = (c, col) => {
  if (col === 'Address') return c.address || [c.housing || c.Housing, c.zone || c.Zone].filter(Boolean).join(', ') || '—';
  if (col === 'Duration' || col === 'Used Months') return String(calculateUsedMonths(c.Joining_Date ?? c.created ?? c.Created ?? c.connectionStartDate));
  const v = val(c, col);
  if (v === null || v === undefined || v === '') return '—';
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
const importDate = value => {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number' && Number.isFinite(value)) {
    const date = new Date(Date.UTC(1899, 11, 30) + value * 86400000);
    return `${date.getUTCDate()}/${date.getUTCMonth() + 1}/${date.getUTCFullYear()}`;
  }
  if (value instanceof Date && !Number.isNaN(value.getTime())) return `${value.getDate()}/${value.getMonth() + 1}/${value.getFullYear()}`;
  return String(value).trim() || null;
};
const hasImportValue = value => value !== null && value !== undefined && String(value).trim() !== '';
const parseCustomerDate = value => {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number' && Number.isFinite(value)) return new Date(Date.UTC(1899, 11, 30) + value * 86400000);
  const text = String(value).trim();
  const dayFirst = text.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/);
  if (dayFirst) return new Date(Number(dayFirst[3]), Number(dayFirst[2]) - 1, Number(dayFirst[1]));
  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? null : date;
};
const calculateUsedMonths = value => {
  const date = parseCustomerDate(value);
  if (!date) return 0;
  const today = new Date();
  let months = (today.getFullYear() - date.getFullYear()) * 12 + today.getMonth() - date.getMonth();
  if (today.getDate() < date.getDate()) months -= 1;
  return Math.max(0, months);
};
const dateInputValue = value => {
  const date = parseCustomerDate(value);
  if (!date) return '';
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
};
const customerUpdateFromImportRow = row => {
  const userId = String(importValue(row, 'User_ID', 'User ID', 'Username', 'userId', 'userid') || '').trim();
  const changes = {};
  if (userId) changes.User_ID = userId;
  const setText = (field, ...keys) => {
    const value = importValue(row, ...keys);
    if (hasImportValue(value)) changes[field] = String(value).trim();
  };
  const serial = importValue(row, 'Sl', 'SN', 'sequence');
  if (hasImportValue(serial)) changes.SN = importNumber(serial);
  const customerId = importValue(row, 'Cust ID', 'customerId');
  if (hasImportValue(customerId) || userId) {
    changes['Cust ID'] = hasImportValue(customerId) ? String(customerId).trim() : userId;
    changes.customerId = changes['Cust ID'];
  }
  setText('Name', 'Client Name', 'Name', 'customerName');
  setText('Package', 'Package', 'connectionPackage', 'connection');
  const mobile = importValue(row, 'Mobile', 'phone', 'phoneNumber', 'mobileNumber');
  if (hasImportValue(mobile)) {
    const mobileNumber = String(mobile).trim();
    changes.Mobile = /^\d{10}$/.test(mobileNumber) ? `0${mobileNumber}` : mobileNumber;
  }
  setText('Status', 'Client Status', 'Status', 'accountStatus');
  setText('Housing', 'Housing', 'House', 'house');
  setText('Address', 'Address', 'address');
  setText('Zone', 'Zone', 'Area', 'area', 'zone');
  setText('Email', 'Email', 'email');
  setText('Remarks', 'Remarks', 'remarks');
  setText('whatsapp', 'whatsapp', 'WhatsApp', 'whatsappNumber');
  setText('assignedStaff', 'assignedStaff', 'salesperson', 'deliveryman');
  setText('Last Logout', 'Last Logout', 'lastLogout');
  const dateOfBirth = importValue(row, 'DoB', 'Date of Birth', 'dateOfBirth');
  if (hasImportValue(dateOfBirth)) changes.DoB = importDate(dateOfBirth);
  const joiningDate = importValue(row, 'Joining_Date', 'Joining Date', 'Created', 'created', 'connectionStartDate', 'connectionDate');
  if (hasImportValue(joiningDate)) {
    const normalizedDate = importDate(joiningDate);
    if (!parseCustomerDate(normalizedDate)) throw new Error('Joining_Date contains an invalid date.');
    changes.Joining_Date = normalizedDate;
    changes.connectionStartDate = normalizedDate;
    changes['Used Months'] = calculateUsedMonths(normalizedDate);
    changes.usedMonths = changes['Used Months'];
  }
  return { userId, changes };
};
const loadAllCustomers = async () => {
  const pageSize = 200;
  const first = await loadCustomers({ page: 1, pageSize });
  const customers = [...(first.customers || [])];
  for (let page = 2; page <= first.totalPages; page += 10) {
    const pages = Array.from({ length: Math.min(10, first.totalPages - page + 1) }, (_, index) => page + index);
    const results = await Promise.all(pages.map(currentPage => loadCustomers({ page: currentPage, pageSize })));
    customers.push(...results.flatMap(result => result.customers || []));
  }
  return customers;
};

export default function CustomerModule({ records, saveCustomers, notify, onCreateCampaign, customerMeta = {}, onCustomerPageChange, onRefresh }) {
  const [query, setQuery] = useState(''), [status, setStatus] = useState('All'), [zone, setZone] = useState('All'), [usedYear, setUsedYear] = useState('All');
  const [selected, setSelected] = useState(null), [editing, setEditing] = useState(null), [adding, setAdding] = useState(false), [confirmation, setConfirmation] = useState(null);
  const [checked, setChecked] = useState([]), [allCols, setAllCols] = useState(false);
  const [importing, setImporting] = useState(false), [searchRecords, setSearchRecords] = useState([]), [searching, setSearching] = useState(false), [yearRecords, setYearRecords] = useState([]), [loadingYearRecords, setLoadingYearRecords] = useState(false);
  const tableWrapRef = useRef(null), tableScrollRef = useRef(null), tableScrollContentRef = useRef(null);
  const cols = allCols ? ALL_COLUMNS.filter(c => c !== 'Name' && c !== 'User_ID') : MAIN_COLUMNS;
  const totalCustomers = customerMeta.total ?? records.length;
  const currentPage = customerMeta.page || 1;
  const totalPages = customerMeta.totalPages || 1;
  const pageSize = customerMeta.pageSize || 100;
  const pageButtons = Array.from({ length: Math.min(5, totalPages) }, (_, index) => {
    const start = Math.min(Math.max(1, currentPage - 2), Math.max(1, totalPages - 4));
    return start + index;
  }).filter(pageNumber => pageNumber <= totalPages);
  const zones = useMemo(() => [...new Set(records.map(c => c.zone || c.area).filter(Boolean))], [records]);
  const filtered = useMemo(() => records.filter(c =>
    ALL_COLUMNS.map(col => val(c, col)).filter(Boolean).join(' ').toLowerCase().includes(query.toLowerCase()) &&
    (status === 'All' || c.status === status) && (zone === 'All' || (c.zone || c.area) === zone)), [records, query, status, zone]);
  const isSearching = query.trim().length >= 2 || usedYear !== 'All';
  const visibleRecords = usedYear !== 'All' ? yearRecords : isSearching ? searchRecords : records;
  const visibleFiltered = useMemo(() => visibleRecords.filter(c =>
    (status === 'All' || c.status === status) &&
    (zone === 'All' || (c.zone || c.area) === zone) &&
    (usedYear === 'All' || ALL_COLUMNS.map(col => val(c, col)).filter(Boolean).join(' ').toLowerCase().includes(query.toLowerCase()))), [visibleRecords, status, zone, usedYear, query]);
  const firstCustomer = visibleFiltered.length ? (isSearching ? 1 : ((currentPage - 1) * pageSize) + 1) : 0;
  const lastCustomer = isSearching ? visibleFiltered.length : Math.min(currentPage * pageSize, totalCustomers);
  useEffect(() => {
    const term = query.trim();
    if (term.length < 2 || usedYear !== 'All') { setSearchRecords([]); setSearching(false); return undefined; }
    let active = true;
    const timer = window.setTimeout(async () => {
      setSearching(true);
      try {
        const pageSize = 200;
        const first = await loadCustomers({ page: 1, pageSize, search: term });
        let allCustomers = first.customers || [];
        const pages = Array.from({ length: Math.max(0, (first.totalPages || 1) - 1) }, (_, index) => index + 2);
        for (let index = 0; index < pages.length; index += 10) {
          const batch = await Promise.all(pages.slice(index, index + 10).map(page => loadCustomers({ page, pageSize, search: term })));
          allCustomers = allCustomers.concat(batch.flatMap(result => result.customers || []));
        }
        const lowered = term.toLowerCase();
        const matching = allCustomers.filter((customer, index, list) => list.findIndex(item => item.id === customer.id || item.customerId === customer.customerId) === index && ALL_COLUMNS.map(col => val(customer, col)).filter(Boolean).join(' ').toLowerCase().includes(lowered));
        if (active) setSearchRecords(matching);
      } catch { if (active) setSearchRecords([]); }
      finally { if (active) setSearching(false); }
    }, 250);
    return () => { active = false; window.clearTimeout(timer); };
  }, [query, usedYear]);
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
  const allOn = visibleFiltered.length > 0 && visibleFiltered.every(c => checked.includes(c.id));
  const flip = id => setChecked(x => x.includes(id) ? x.filter(i => i !== id) : [...x, id]);
  const selectUsedYear = async event => {
    const value = event.target.value;
    setUsedYear(value);
    if (value === 'All') { setYearRecords([]); return; }
    setLoadingYearRecords(true);
    try {
      const year = Number(value.match(/\d+/)?.[0] || 0);
      const customers = await loadAllCustomers();
      setYearRecords(customers.filter(customer => {
        const months = calculatedUsedMonths(customer);
        return months >= year * 12 && months < (year + 1) * 12;
      }));
    } catch (error) {
      setUsedYear('All');
      setYearRecords([]);
      notify(error.message || 'Could not load customers for the used-year filter.');
    } finally { setLoadingYearRecords(false); }
  };

  const commit = async (form, customer) => { try { const joiningDate = form.joiningDate || null; const usedMonths = calculateUsedMonths(joiningDate); const { address, joiningDate: _joiningDate, duration: _duration, userId, house, area, ...apiForm } = form; const payload = { ...apiForm, User_ID: userId, Housing: house || null, Address: address || null, Zone: area, Joining_Date: joiningDate, connectionStartDate: joiningDate, usedMonths, 'Used Months': usedMonths }; const saved = customer ? await updateCustomer(customer, payload) : await createCustomer(payload); saveCustomers(customer ? records.map(c => c.id === saved.id ? saved : c) : [...records, saved]); setEditing(null); setAdding(false); notify(customer ? 'Customer updated' : 'Customer added'); } catch (e) { notify(e.message); } };
  const toggle = async c => { try { const saved = await updateCustomer(c, { status: c.status === 'Active' ? 'Inactive' : 'Active' }); saveCustomers(records.map(x => x.id === saved.id ? saved : x)); notify(`Customer ${c.status === 'Active' ? 'deactivated' : 'activated'}`); } catch (e) { notify(e.message); } };
  const remove = async c => { try { await deleteCustomer(c); saveCustomers(records.filter(x => x.id !== c.id)); setChecked(x => x.filter(i => i !== c.id)); notify('Customer deleted'); } catch (e) { notify(e.message); } };
  const confirmAction = async () => {
    const action = confirmation;
    setConfirmation(null);
    if (!action) return;
    if (action.type === 'delete') return remove(action.customer);
    if (action.type === 'bulkDelete') {
      try {
        if (action.all) {
          await deleteAllCustomers();
          saveCustomers([]);
        } else {
          await deleteCustomers(action.customers);
          const deletedIds = new Set(action.customers.map(c => c.id));
          saveCustomers(records.filter(c => !deletedIds.has(c.id)));
        }
        setChecked([]);
        notify(action.all ? 'All customers deleted' : `${action.customers.length} customer${action.customers.length === 1 ? '' : 's'} deleted`);
      } catch (e) { notify(e.message); }
      return;
    }
    return toggle(action.customer);
  };
  const removeSelected = async () => {
    const selectedCustomers = records.filter(c => checked.includes(c.id));
    if (!selectedCustomers.length) return;
    setConfirmation({ type: 'bulkDelete', customers: selectedCustomers, all: false });
  };
  const removeAll = async () => {
    if (!totalCustomers) return;
    setConfirmation({ type: 'bulkDelete', customers: [], all: true });
  };
  const importFile = event => {
    const file = event.target.files?.[0];
    if (!file) return;
    setImporting(true);
    const reader = new FileReader();
    reader.onload = async e => {
      try {
        let rows;
        if (file.name.toLowerCase().endsWith('.json')) {
          const parsed = JSON.parse(e.target.result);
          rows = Array.isArray(parsed) ? parsed : parsed.customers || parsed.data || [parsed];
          if (!Array.isArray(rows)) throw new Error('JSON must contain a customer object or array.');
        } else {
          const wb = XLSX.read(e.target.result, { type: 'array' });
          rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' });
        }
        const existingCustomers = await loadAllCustomers();
        const customerByUserId = new Map();
        for (const customer of existingCustomers) {
          const userId = String(customer.userId ?? customer.User_ID ?? '').trim();
          if (!userId) continue;
          customerByUserId.set(userId, customerByUserId.has(userId) ? null : customer);
        }
        const updated = [], created = [], skipped = [], failed = [], seenUserIds = new Set();
        for (const [index, row] of rows.entries()) {
          try {
            const { userId, changes } = customerUpdateFromImportRow(row);
            if (!userId || seenUserIds.has(userId)) { skipped.push(index + 2); continue; }
            seenUserIds.add(userId);
            const customer = customerByUserId.get(userId);
            if (customerByUserId.has(userId) && !customer) {
              failed.push({ row: index + 2, message: 'User_ID matches multiple existing customers.' });
              continue;
            }
            if (customer) {
              if (!Object.keys(changes).length) { skipped.push(index + 2); continue; }
              updated.push(await updateCustomer(customer, changes));
            } else {
              created.push(await createCustomer({ ...changes, User_ID: userId }));
            }
          } catch (error) {
            failed.push({ row: index + 2, message: error.message || 'Update failed.' });
          }
        }
        const updatedById = new Map(updated.map(customer => [customer.id, customer]));
        saveCustomers(records.map(customer => updatedById.get(customer.id) || customer));
        if (updated.length || created.length) onRefresh?.();
        const failureSummary = failed.length
          ? `, ${failed.length} failed (rows ${failed.map(item => item.row).join(', ')}; ${failed[0].message})`
          : '';
        notify(`${created.length} customer${created.length === 1 ? '' : 's'} created, ${updated.length} updated${skipped.length ? `, ${skipped.length} skipped` : ''}${failureSummary}`);
      } catch (error) {
        notify(error.message || 'Could not import this file. Check the CSV or JSON structure.');
      } finally {
        setImporting(false);
      }
    };
    reader.onerror = () => { setImporting(false); notify('Could not read the selected file.'); };
    if (file.name.toLowerCase().endsWith('.json')) reader.readAsText(file); else reader.readAsArrayBuffer(file);
    event.target.value = '';
  };

  return <div className="bk">
    {importing && <div className="bk-import-scrim" role="dialog" aria-modal="true" aria-labelledby="customer-import-title"><div className="bk-import-modal"><span className="bk-import-spinner" aria-hidden="true"><Icon.Loader2 size={22} /></span><h2 id="customer-import-title">Importing customer data</h2><p>Rows are matched by User_ID; matches are updated and new IDs are added.</p></div></div>}
    {(adding || editing) && <CustomerForm customer={editing} close={() => { setAdding(false); setEditing(null); }} submit={commit} />}
    {selected && <CustomerProfile customer={selected} close={() => setSelected(null)} edit={() => { setEditing(selected); setSelected(null); }} offer={onCreateCampaign && (() => onCreateCampaign([selected.customerId]))} />}
    <div className="bk-stats">
      <div className="bk-stat"><span className="bk-stat-icon blue"><Icon.Users size={19} /></span><div><span>Total customers</span><b>{totalCustomers.toLocaleString()}</b></div></div>
      <div className="bk-stat"><span className="bk-stat-icon green"><Icon.UserCheck size={19} /></span><div><span>Active</span><b>{count('Active').toLocaleString()}</b></div></div>
      <div className="bk-stat"><span className="bk-stat-icon orange"><Icon.UserX size={19} /></span><div><span>Inactive</span><b>{count('Inactive').toLocaleString()}</b></div></div>
      <div className="bk-stat"><span className="bk-stat-icon purple"><Icon.MessageCircle size={19} /></span><div><span>Reachable on WhatsApp</span><b>{records.filter(c => c.whatsapp || c.phone).length.toLocaleString()}</b></div></div></div>
    <div className="bk-customer-toolbar">
      <div className="bk-tabs" role="tablist">{['All', 'Active', 'Inactive'].map(s => <button key={s} role="tab" aria-selected={status === s} className={`bk-tab bk-tab-${s.toLowerCase()} ${status === s ? 'on' : ''}`} onClick={() => setStatus(s)}>{s}<small>{s === 'All' ? totalCustomers : count(s)}</small></button>)}</div>
      <div className="bk-bar">
        <div className="bk-search bk-search-filter"><Icon.Search size={16} /><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search name, ID, phone, zone…" aria-label="Search customers" /></div>
        <select className={`bk-btn bk-zone-filter ${zone !== 'All' ? 'selected' : ''}`} value={zone} onChange={e => setZone(e.target.value)} aria-label="Zone"><option value="All">All zones</option>{zones.map(value => <option key={value}>{value}</option>)}</select>
        <select className={`bk-btn bk-year-filter ${usedYear !== 'All' ? 'selected' : ''}`} value={usedYear} onChange={selectUsedYear} disabled={loadingYearRecords} aria-label="Used year"><option value="All">All years</option>{Array.from({ length: 15 }, (_, index) => `${index + 1} Year`).map(value => <option key={value}>{value}</option>)}</select></div>
      <div className="bk-head"><div className="bk-bar">
        <label className="bk-btn customer-import" style={{ cursor: 'pointer' }}><Icon.Upload size={15} /> Import<input hidden type="file" accept=".csv,.json,.xlsx,.xls" onChange={importFile} /></label>
        <button className="bk-btn primary" onClick={() => setAdding(true)}><Icon.Plus size={15} /> Add customer</button>
        <button className="bk-btn customer-refresh" onClick={() => { onRefresh?.(); notify('Customer list refreshed'); }}><Icon.RefreshCw size={15} /> Refresh</button></div></div>
    </div>
    <section className="bk-panel">{searching || loadingYearRecords ? <div className="bk-empty">{loadingYearRecords ? 'Loading customers for this year…' : 'Searching all customers…'}</div> : visibleFiltered.length ? <><div className="bk-wrap" ref={tableWrapRef} onScroll={e => { if (tableScrollRef.current) tableScrollRef.current.scrollLeft = e.currentTarget.scrollLeft; }}><table><thead><tr>
      <th><input type="checkbox" aria-label="Select all" checked={allOn} onChange={() => setChecked(allOn ? [] : visibleFiltered.map(c => c.id))} /></th><th>Sl</th><th>Customer</th>{cols.map(c => <th key={c}>{c}</th>)}<th className="bk-actions-heading"><div><span>Actions</span><button type="button" className="bk-btn icon bk-columns-toggle" title={allCols ? 'Show fewer columns' : 'Show all columns'} aria-label={allCols ? 'Show fewer customer columns' : 'Show all customer columns'} aria-pressed={allCols} onClick={() => setAllCols(!allCols)}><Icon.Columns3 size={16} /></button></div></th></tr></thead>
      <tbody>{visibleFiltered.map(c => <tr key={c.id || c.customerId} className={checked.includes(c.id) ? 'sel' : ''}>
        <td><input type="checkbox" aria-label={`Select ${c.name}`} checked={checked.includes(c.id)} onChange={() => flip(c.id)} /></td><td>{show(c, 'SN')}</td>
        <td><button className="bk-who" onClick={() => setSelected(c)}><span className="bk-address-cell"><b>{c.name}</b></span></button></td>
        {cols.map(col => <td key={col}>{col === 'Status' ? <Status s={val(c, col)} /> : col === 'Package' ? showPackage(val(c, col)) : col === 'Address' || col === 'Housing' || col === 'Zone' ? <span className="bk-address-cell">{show(c, col)}</span> : show(c, col)}</td>)}
        <td><button className="bk-btn icon action-edit" title="Edit" onClick={() => setEditing(c)}><Icon.Pencil size={15} /></button><button className="bk-btn icon action-toggle" title={c.status === 'Active' ? 'Deactivate' : 'Activate'} onClick={() => setConfirmation({ type: 'toggle', customer: c })}><Icon.Power size={15} /></button><button className="bk-btn icon action-delete" title="Delete" onClick={() => setConfirmation({ type: 'delete', customer: c })}><Icon.Trash2 size={15} /></button></td></tr>)}</tbody></table></div><div className="bk-scroll-rail" ref={tableScrollRef} onScroll={e => { if (tableWrapRef.current) tableWrapRef.current.scrollLeft = e.currentTarget.scrollLeft; }} aria-label="Scroll customer table horizontally"><div ref={tableScrollContentRef} /></div></>
      : <div className="bk-empty"><b>{records.length ? 'No customers match these filters' : 'No customers yet'}</b>{records.length ? 'Clear the search or choose a different zone.' : 'Add a customer or import a CSV / Excel file to get started.'}</div>}
      <div className="bk-foot"><span>Showing {firstCustomer.toLocaleString()}–{lastCustomer.toLocaleString()} of {(isSearching ? visibleFiltered.length : totalCustomers).toLocaleString()} customers</span>{!isSearching && <div className="bk-pagination"><button className="bk-btn icon" disabled={currentPage <= 1} onClick={() => { setChecked([]); onCustomerPageChange?.(currentPage - 1); }} aria-label="Previous page"><Icon.ChevronLeft size={15} /></button>{pageButtons.map(pageNumber => <button key={pageNumber} className={`bk-btn page-number ${pageNumber === currentPage ? 'current' : ''}`} onClick={() => { setChecked([]); onCustomerPageChange?.(pageNumber); }}>{pageNumber}</button>)}<button className="bk-btn icon" disabled={currentPage >= totalPages} onClick={() => { setChecked([]); onCustomerPageChange?.(currentPage + 1); }} aria-label="Next page"><Icon.ChevronRight size={15} /></button></div>}</div></section>
    {checked.length > 0 && <div className="bk-bulk"><b>{checked.length} selected</b>
      {onCreateCampaign && <button className="bk-btn wa" onClick={() => onCreateCampaign(records.filter(c => checked.includes(c.id)).map(c => c.customerId))}><Icon.MessageCircle size={15} /> Send offer on WhatsApp</button>}
      <button className="bk-btn danger" onClick={removeSelected}><Icon.Trash2 size={15} /> Delete selected</button>
      {checked.length === records.length && records.length > 0 && <button className="bk-btn danger" onClick={removeAll}><Icon.Trash2 size={15} /> Delete all</button>}
      <button className="bk-btn" onClick={() => setChecked([])}>Clear</button></div>}
    {confirmation && <div className="bk-confirm-scrim" onClick={() => setConfirmation(null)}><div className="bk-confirm" role="dialog" aria-modal="true" aria-labelledby="customer-confirm-title" onClick={e => e.stopPropagation()}><div className="bk-confirm-head"><div className={`bk-confirm-icon ${confirmation.type === 'toggle' ? 'toggle' : 'delete'}`}>{confirmation.type === 'toggle' ? <Icon.Power size={19} /> : <Icon.Trash2 size={19} />}</div><button className="bk-btn icon" aria-label="Close confirmation" onClick={() => setConfirmation(null)}><Icon.X size={18} /></button></div><h2 id="customer-confirm-title">{confirmation.type === 'toggle' ? `${confirmation.customer.status === 'Active' ? 'Deactivate' : 'Activate'} customer?` : confirmation.all ? 'Delete all customers?' : confirmation.type === 'bulkDelete' ? 'Delete selected customers?' : 'Delete customer?'}</h2><p>{confirmation.type === 'toggle' ? `Are you sure you want to ${confirmation.customer.status === 'Active' ? 'deactivate' : 'activate'} ${confirmation.customer.name}?` : confirmation.all ? `Are you sure you want to delete all ${totalCustomers} customers? This action cannot be undone.` : confirmation.type === 'bulkDelete' ? `Are you sure you want to delete ${confirmation.customers.length} selected customers? This action cannot be undone.` : `Are you sure you want to delete ${confirmation.customer.name}? This action cannot be undone.`}</p><div className="bk-confirm-actions"><button className="bk-btn" onClick={() => setConfirmation(null)}>Cancel</button><button className={`bk-btn ${confirmation.type === 'toggle' ? 'primary' : 'danger'}`} onClick={confirmAction}>{confirmation.type === 'toggle' ? confirmation.customer.status === 'Active' ? 'Deactivate' : 'Activate' : 'Delete customers'}</button></div></div></div>}
  </div>;
}

function showPackage(value) {
  if (value === null || value === undefined || value === '') return '—';
  const text = String(value);
  return /\bmbps\b/i.test(text) || !/^\d+$/.test(text.trim()) ? text : `${text} Mbps`;
}

function CustomerForm({ customer, close, submit }) {
  const [form, setForm] = useState({
    sn: customer?.SN ?? customer?.sn ?? '', customerId: customer?.customerId ?? customer?.['Cust ID'] ?? '', userId: customer?.userId ?? customer?.User_ID ?? customer?.Username ?? '',
    name: customer?.name ?? customer?.Name ?? '', package: customer?.package ?? customer?.Package ?? '',
    phone: customer?.phone ?? customer?.Mobile ?? '', area: customer?.zone ?? customer?.Zone ?? customer?.Area ?? '',
    house: customer?.housing ?? customer?.Housing ?? customer?.House ?? '', address: customer?.address ?? customer?.Address ?? customer?.Road ?? '',
    joiningDate: dateInputValue(customer?.Joining_Date ?? customer?.connectionStartDate ?? customer?.Created),
    usedMonths: calculateUsedMonths(customer?.created ?? customer?.Joining_Date ?? customer?.Created ?? customer?.connectionStartDate),
    status: customer?.status ?? customer?.Status ?? 'Active'
  });
  const set = e => setForm({ ...form, [e.target.name]: e.target.value });
  const F = ([name, label, type = 'text', req, full, readOnly]) => <label key={name} className={`bk-f ${full ? 'full' : ''}`}>{label}<input name={name} type={type} value={form[name]} onChange={set} required={req} readOnly={readOnly} /></label>;
  return <div className="bk-scrim"><form className="bk-drawer" onClick={e => e.stopPropagation()} onSubmit={e => { e.preventDefault(); submit(form, customer); }}>
    <div className="bk-dh"><h2>{customer ? 'Edit customer' : 'Add customer'}</h2><button type="button" className="bk-btn icon" onClick={close} aria-label="Close"><Icon.X size={18} /></button></div>
    <div className="bk-db"><div className="bk-grid">
      {[['sn', 'Sl', 'number'], ['customerId', 'Cust ID'], ['userId', 'User_ID', 'text', 0, 0, 1], ['name', 'Client Name', 'text', 1], ['package', 'Package'], ['phone', 'Mobile', 'text', 1], ['area', 'Zone', 'text', 1], ['house', 'Housing'], ['address', 'Address', 'text', 0, 1], ['joiningDate', 'Joining_Date', 'date'], ['usedMonths', 'Used Months', 'number', 0, 0, 1]].map(F)}
      <label className="bk-f">Status<select name="status" value={form.status} onChange={set}><option>Active</option><option>Inactive</option><option>Expired</option><option>Suspended</option><option>Pending</option></select></label></div></div>
    <div className="bk-df"><button type="submit" className="bk-btn primary"><Icon.Check size={15} /> {customer ? 'Save changes' : 'Add customer'}</button></div></form></div>;
}

function CustomerProfile({ customer: c, close, edit, offer }) {
  const comms = c.communicationHistory || [];
  const fields = [['Phone', c.phone], ['WhatsApp', c.whatsapp], ['Email', c.email], ['Housing', c.housing], ['Address', c.address], ['Zone', c.zone ?? c.area], ['Package', showPackage(c.package)], ['Used Months', c.usedMonths ?? c['Used Months'] ?? 0], ['Connected since', c.connectionStartDate], ['Duration', c.duration], ['Birthday', c.dateOfBirth], ['Assigned staff', c.assignedStaff]];
  return <div className="bk-scrim" onClick={close}><div className="bk-drawer" onClick={e => e.stopPropagation()}>
    <div className="bk-dh"><div style={{ display: 'flex', gap: 12, alignItems: 'center' }}><Avatar c={c} /><div><h2>{c.name}</h2><small style={{ color: 'var(--sub)' }}>{c.customerId} · {c.userId}</small></div><Status s={c.status} /></div><button className="bk-btn icon" onClick={close} aria-label="Close"><Icon.X size={18} /></button></div>
    <div className="bk-db"><div className="bk-kv">{fields.map(([k, v]) => <div key={k}><span>{k}</span><b>{v || '—'}</b></div>)}</div>
      <h3 className="bk-h3">Messages received</h3>{comms.length ? comms.map(x => <div className="bk-hist" key={x.date + x.channel}>{x.channel} · {x.subject}<br /><small>{x.date} · {x.status}</small></div>) : <p style={{ color: 'var(--sub)' }}>No messages sent yet.</p>}
      <h3 className="bk-h3">Referrals</h3><p style={{ margin: 0 }}>{c.referral?.totalReferrals || 0} referred, {c.referral?.successfulReferrals || 0} connected{c.referral?.code && <> · code <b>{c.referral.code}</b></>}</p>
      <h3 className="bk-h3">Rewards</h3>{c.loyaltyHistory?.length ? c.loyaltyHistory.map(x => <div className="bk-hist" key={x.title}>{x.title}<br /><small>{x.status}</small></div>) : <p style={{ color: 'var(--sub)' }}>No rewards yet.</p>}
      <h3 className="bk-h3">Purchases</h3>{c.purchaseHistory?.length ? c.purchaseHistory.map(x => <div className="bk-hist" key={x.orderId}>{x.orderId} · {x.items}<br /><small>{money(x.amount)}</small></div>) : <p style={{ color: 'var(--sub)' }}>No purchases yet.</p>}</div>
    <div className="bk-df">{offer && <button className="bk-btn wa" onClick={offer}><Icon.MessageCircle size={15} /> Send offer</button>}<button className="bk-btn primary" onClick={edit}><Icon.Pencil size={15} /> Edit</button></div></div></div>;
}
