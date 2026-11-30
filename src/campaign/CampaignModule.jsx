import React, { useEffect, useMemo, useState } from 'react';
import * as Icon from 'lucide-react';
import { audienceFor, loadCampaigns, loadCustomerFilters, createCampaign, updateCampaign, deleteCampaign } from './campaignService';
import { loadCustomers } from '../customer/customerService';
import { sendWhatsAppMessage } from '../settings/whatsappService';
import { sendSmsBulk } from '../settings/smsService';
import { loadRewardClaims, loadRewards } from '../reward/rewardService';
import './CampaignModule.css';

const BASE_CATEGORIES = ['Premium customers', 'Birthday this month', 'Active customers', 'Inactive customers', 'Custom segment'];
const MBPS_OPTIONS = ['100 Mbps+ customers', '200 Mbps+ customers'];
const TYPES = ['Promotional', 'Birthday', 'Loyalty', 'Reward', 'Referral'];
const STATUSES = ['All', 'Draft', 'Scheduled', 'Sending', 'Completed', 'Failed'];
const STEPS = ['Audience', 'Message', 'Review'];
const NAME_TOKEN = /\{\{customer_name\}\}/g;
const plainText = v => String(v || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
const num = v => (v || 0).toLocaleString();
const formSubmittedCount = campaign => Number(campaign.formSubmitted ?? campaign.formsSubmitted ?? campaign.formSubmittedCount ?? campaign['Form Submitted'] ?? 0) || 0;
const linkClickCount = campaign => Number(campaign.clicked ?? campaign.clicks ?? campaign.linkClicks ?? 0) || 0;
const campaignIdFromCampaign = campaign => campaign.campaignId || campaign.id || '';
const initials = n => String(n || '?').split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase();
const localDurationFilters = customers => {
  const maxMonths = Math.max(0, ...customers.map(c => Number(c.usedMonths ?? c['Used Months'] ?? 0) || 0));
  return {
    usedMonths: Array.from({ length: Math.min(6, maxMonths) }, (_, i) => `${i + 1} Month`),
    usedYears: Array.from({ length: Math.min(10, Math.floor(maxMonths / 12)) }, (_, i) => `${i + 1} Year`)
  };
};
const pillClass = s => ({ Draft: 'cm-o', Sending: 'cm-b', Scheduled: 'cm-b', Failed: 'cm-r' }[s] || '');
const Pill = ({ s }) => <span className={`cm-pl ${pillClass(s)}`}>{s}</span>;
const CustomerAvatar = ({ customer }) => customer.profilePhoto && !String(customer.profilePhoto).includes('pravatar.cc') ? <img className="cm-av" src={customer.profilePhoto} alt="" /> : <span className="cm-av">{initials(customer.name)}</span>;

function RecipientTable({ customers = [], showUsedMonths = false }) {
  return <div className="cm-table cm-recipient-table"><div className={`cm-row cm-row-head ${showUsedMonths ? 'cm-duration' : ''}`}><span></span><span>Customer</span><span>Cust ID</span><span>Package</span>{showUsedMonths && <span>Used Months</span>}<span>Mobile</span><span>Area</span></div>{customers.map(customer => <div className={`cm-row ${showUsedMonths ? 'cm-duration' : ''}`} key={customer.customerId}><span><input type="checkbox" checked readOnly aria-label={`Selected ${customer.name}`} /></span><span className="cm-customer-cell"><CustomerAvatar customer={customer} /><b>{customer.name || '—'}</b></span><span>{customer.customerId || '—'}</span><span>{customer.package || customer.Package || '—'}</span>{showUsedMonths && <span>{customer.usedMonths ?? customer['Used Months'] ?? '—'}</span>}<span>{customer.phone || customer.Mobile || '—'}</span><span>{customer.area || customer.Area || '—'}</span></div>)}</div>;
}

function Modal({ label, small, onDismiss, children }) {
  useEffect(() => { if (!onDismiss) return; const k = e => e.key === 'Escape' && onDismiss(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onDismiss]);
  return <div className="cm-scrim" onClick={onDismiss}><div className={`cm-modal ${small ? 'cm-sm' : ''}`} role="dialog" aria-modal="true" aria-label={label} onClick={e => e.stopPropagation()}>{children}</div></div>;
}

export default function CampaignModule({ customers = [], notify, initialIds, clearInitial }) {
  const [campaigns, setCampaigns] = useState([]), [editor, setEditor] = useState(null), [details, setDetails] = useState(null);
  const [filterOptions, setFilterOptions] = useState({ areas: [], packages: [], statuses: [], usedMonths: [], usedYears: [] });
  const [tab, setTab] = useState('All'), [loading, setLoading] = useState(true), [refreshTick, setRefreshTick] = useState(0);
  useEffect(() => {
    let active = true;
    setLoading(true);
    const load = async () => {
      const loaded = await loadCampaigns();
      const enriched = await Promise.all(loaded.map(async campaign => {
        const campaignId = campaignIdFromCampaign(campaign);
        if (!campaignId) return campaign;
        try {
          const [result, deliveredResult] = await Promise.all([
            loadRewardClaims({ campaignId, page: 1, pageSize: 1 }),
            loadRewardClaims({ campaignId, status: 'Delivered', page: 1, pageSize: 1 })
          ]);
          const claimCount = Number(result.meta?.total) || 0;
          const deliveredCount = Number(deliveredResult.meta?.total) || 0;
          return { ...campaign, clicked: Math.max(linkClickCount(campaign), claimCount), formSubmitted: Math.max(formSubmittedCount(campaign), claimCount), delivered: deliveredCount };
        } catch { return campaign; }
      }));
      if (active) setCampaigns(enriched);
    };
    load().catch(e => notify(e.message)).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [refreshTick]);
  useEffect(() => { const local = localDurationFilters(customers); loadCustomerFilters().then(result => setFilterOptions({ areas: result.areas || [], packages: result.packages || [], statuses: result.statuses || [], usedMonths: result.usedMonths?.length ? result.usedMonths : local.usedMonths, usedYears: result.usedYears?.length ? result.usedYears : local.usedYears })).catch(() => setFilterOptions({ areas: [...new Set(customers.map(c => c.area).filter(Boolean))], packages: [...new Set(customers.map(c => c.package).filter(Boolean))], statuses: [...new Set(customers.map(c => c.status).filter(Boolean))], ...local })); }, [customers]);
  useEffect(() => { if (initialIds?.length) setEditor({ targetCustomerIds: initialIds, audience: 'Custom segment', isPreset: true }); }, [initialIds]);
  const closeEditor = () => { setEditor(null); clearInitial?.(); };

  const saveCampaign = async campaign => { try { const exists = campaigns.some(i => i.id === campaign.id); const saved = exists ? await updateCampaign(campaign) : await createCampaign(campaign); setCampaigns(exists ? campaigns.map(i => i.id === saved.id ? saved : i) : [saved, ...campaigns]); closeEditor(); notify('Draft saved'); } catch (e) { notify(e.message); } };
  const removeCampaign = async campaign => { if (!window.confirm(`Delete ${campaign.name}? This cannot be undone.`)) return; try { await deleteCampaign(campaign); setCampaigns(campaigns.filter(i => i.id !== campaign.id)); setDetails(null); notify('Campaign deleted'); } catch (e) { notify(e.message); } };
  const send = async campaign => {
    const ids = campaign.targetCustomerIds || audienceFor(customers, campaign.audience, {}).map(i => i.customerId);
    let list = customers.filter(i => ids.includes(i.customerId));
    if (list.length < ids.length) {
      try {
        const first = await loadCustomers({ page: 1, pageSize: 200 });
        let allCustomers = first.customers || [];
        const pages = Array.from({ length: Math.max(0, (first.totalPages || 1) - 1) }, (_, index) => index + 2);
        for (let index = 0; index < pages.length; index += 10) {
          const batch = await Promise.all(pages.slice(index, index + 10).map(page => loadCustomers({ page, pageSize: 200 })));
          allCustomers = allCustomers.concat(batch.flatMap(result => result.customers || []));
        }
        list = allCustomers.filter(customer => ids.includes(customer.customerId));
      } catch (error) {
        return notify(error.message || 'The selected customers could not be loaded.');
      }
    }
    if (!list.length) return notify('Choose at least one customer before sending');
    const exists = campaigns.some(i => i.id === campaign.id); let saved;
    try { saved = exists ? await updateCampaign(campaign) : await createCampaign(campaign); } catch (e) { return notify(e.message); }
    const stored = exists ? campaigns.map(i => i.id === saved.id ? saved : i) : [saved, ...campaigns];
    const channels = campaign.channels?.length ? campaign.channels : ['WhatsApp'];
    setCampaigns(stored); closeEditor(); setDetails(null); notify(`Sending ${channels.join(' and ')} to ${list.length} customers…`);
    let whatsappSent = 0, smsSent = 0, firstError = '', sessionExpired = false;
    for (const customer of list) {
      const message = plainText(campaign.message).replace(NAME_TOKEN, customer.name);
      if (channels.includes('WhatsApp')) {
        try {
          await sendWhatsAppMessage({ to: customer.whatsapp || customer.phone, message, imageData: campaign.imageData, useTemplate: false });
          whatsappSent += 1;
        } catch (error) {
          firstError ||= error.message;
          if (error.isAuthenticationError || error.status === 401 || error.upstreamStatus === 401) { sessionExpired = true; break; }
        }
      }
    }
    if (sessionExpired) return;
    if (channels.includes('SMS')) {
      const smsResult = await sendSmsBulk({ recipients: list, getMessage: customer => plainText(campaign.message).replace(NAME_TOKEN, customer.name) });
      smsSent = smsResult.sent.length;
      firstError ||= smsResult.failed[0]?.error?.message || '';
      if (smsResult.failed.some(item => item.error?.status === 401)) return;
    }
    const successful = whatsappSent + smsSent;
    const attempted = list.length * channels.length;
    try { const result = await updateCampaign({ ...saved, status: successful ? 'Completed' : 'Failed', whatsappSent, smsSent, delivered: successful, failed: attempted - successful }); setCampaigns(stored.map(i => i.id === result.id ? result : i)); } catch (e) { notify(e.message); return; }
    notify(`${whatsappSent} WhatsApp and ${smsSent} SMS messages sent${firstError ? `. First error: ${firstError}` : ''}`);
  };

  const shown = campaigns.filter(c => tab === 'All' || c.status === tab);
  const t = useMemo(() => campaigns.reduce((a, c) => ({ sent: a.sent + (Number(c.whatsappSent) || 0) + (Number(c.smsSent) || 0), click: a.click + linkClickCount(c), forms: a.forms + formSubmittedCount(c) }), { sent: 0, click: 0, forms: 0 }), [campaigns]);

  return <div className="cm">
    {editor && <CampaignForm customers={customers} filterOptions={filterOptions} campaign={editor.isPreset || editor.isNew ? null : editor} preset={editor.isPreset ? editor : null} close={closeEditor} save={saveCampaign} start={send} />}
    {details && <CampaignDetails campaign={details} close={() => setDetails(null)} edit={() => { setEditor(details); setDetails(null); }} send={() => send(details)} remove={() => removeCampaign(details)} />}
    <div className="cm-h"><div><h1>Campaigns</h1><p>Send offers, gifts and greetings to the right customers on WhatsApp.</p></div><div className="cm-header-actions"><button className="cm-bt" onClick={() => setRefreshTick(current => current + 1)} disabled={loading}><Icon.RefreshCw size={15} className={loading ? 'cm-spin' : ''} /> Refresh</button><button className="cm-bt cm-p" onClick={() => setEditor({ isNew: true })}>+ New campaign</button></div></div>
    <div className="cm-g4">
      <div className="cm-c cm-stat"><span className="cm-card-icon cm-blue"><Icon.Megaphone size={19} /></span><div><span>Campaigns</span><b>{campaigns.length}</b></div></div>
      <div className="cm-c cm-stat"><span className="cm-card-icon cm-green"><Icon.MessageCircle size={19} /></span><div><span>Messages sent</span><b>{num(t.sent)}</b></div></div>
      <div className="cm-c cm-stat"><span className="cm-card-icon cm-purple"><Icon.MousePointerClick size={19} /></span><div><span>Links clicked</span><b>{num(t.click)}</b></div></div>
      <div className="cm-c cm-stat"><span className="cm-card-icon cm-orange"><Icon.FileCheck2 size={19} /></span><div><span>Forms submitted</span><b>{num(t.forms)}</b></div></div></div>
    <div className="cm-t" role="tablist">{STATUSES.map(s => <button key={s} role="tab" aria-selected={tab === s} className={`cm-tab ${tab === s ? 'cm-on' : ''}`} onClick={() => setTab(s)}>{s}</button>)}</div>
    {loading ? <div className="cm-c cm-empty">Loading campaigns…</div> : shown.length ? <div className="cm-cards">{shown.map(c => <div className="cm-c cm-card" key={c.id}>
      <div className="cm-top"><div><b>{c.name}</b><span className="cm-sub">{c.type} · {c.created}</span></div><Pill s={c.status} /></div>
      <div className="cm-sub">{c.audience} · {num(c.recipients)} customers</div>
      <div className="cm-funnel"><div><b>{num((Number(c.whatsappSent) || 0) + (Number(c.smsSent) || 0))}</b><span>Sent</span></div><div><b>{num(c.delivered)}</b><span>Delivered</span></div><div><b>{num(linkClickCount(c))}</b><span>Clicked</span></div><div><b>{num(formSubmittedCount(c))}</b><span>Forms submitted</span></div></div>
      <button className="cm-bt" onClick={() => setDetails(c)}>View results</button></div>)}</div>
      : <div className="cm-c cm-empty"><b>{campaigns.length ? 'No campaigns match' : 'Send your first offer'}</b>{campaigns.length ? 'Try another status.' : 'Pick a group of customers, write a message and send it on WhatsApp.'}</div>}
  </div>;
}

function CampaignForm({ customers, filterOptions, campaign, preset, close, save, start }) {
  const base = campaign || preset || {};
  const [campaignId] = useState(() => campaign?.campaignId || campaign?.id || `CMP-${Date.now().toString().slice(-8)}`);
  const [step, setStep] = useState(0);
  const [form, setForm] = useState({ name: base.name || '', type: base.type || '', audience: base.audience || '', channels: base.channels || ['WhatsApp'], message: base.message || '' });
  const [ids, setIds] = useState(base.targetCustomerIds || []), [search, setSearch] = useState(''), [remoteCustomers, setRemoteCustomers] = useState([]), [searching, setSearching] = useState(false), [pickedCustomers, setPickedCustomers] = useState([]), [checkedIds, setCheckedIds] = useState([]), [segmentMenu, setSegmentMenu] = useState(null), [segmentLoading, setSegmentLoading] = useState(false), [recipientsOpen, setRecipientsOpen] = useState(false);
  const [image, setImage] = useState(base.imageData ? { data: base.imageData, name: 'Saved attachment' } : null), [rewardCampaigns, setRewardCampaigns] = useState([]), [rewardMenu, setRewardMenu] = useState(false), [rewardSearch, setRewardSearch] = useState('');
  useEffect(() => { loadRewards().then(setRewardCampaigns).catch(() => setRewardCampaigns([])); }, []);
  const categories = useMemo(() => [...BASE_CATEGORIES, ...(filterOptions.statuses || []).map(status => `Status: ${status}`)], [filterOptions]);
  const mbpsOptions = useMemo(() => MBPS_OPTIONS, []);
  const visibleRewards = useMemo(() => { const term = rewardSearch.trim().toLowerCase(); return rewardCampaigns.filter(reward => !term || `${reward.name || ''} ${reward.rewardId || ''}`.toLowerCase().includes(term)); }, [rewardCampaigns, rewardSearch]);
  const set = e => setForm({ ...form, [e.target.name]: e.target.value });
  const pickAudience = async a => { setForm({ ...form, audience: a }); setSegmentMenu(null); setIds([]); setPickedCustomers([]); setCheckedIds([]); if (a === 'Custom segment') { const matching = audienceFor(customers, a, {}); setIds(matching.map(customer => customer.customerId)); setPickedCustomers(matching); setCheckedIds(matching.map(customer => customer.customerId)); return; } setSegmentLoading(true); try { const pageSize = 200; const first = await loadCustomers({ page: 1, pageSize, ...(a.startsWith('Area: ') ? { area: a.slice(6) } : {}) }); let allCustomers = first.customers || []; const pages = Array.from({ length: Math.max(0, (first.totalPages || 1) - 1) }, (_, index) => index + 2); for (let index = 0; index < pages.length; index += 10) { const batch = await Promise.all(pages.slice(index, index + 10).map(page => loadCustomers({ page, pageSize, ...(a.startsWith('Area: ') ? { area: a.slice(6) } : {}) }))); allCustomers = allCustomers.concat(batch.flatMap(result => result.customers || [])); } const matching = a.startsWith('Area: ') ? allCustomers : audienceFor(allCustomers, a, {}); setIds(matching.map(customer => customer.customerId)); setPickedCustomers(matching); setCheckedIds(matching.map(customer => customer.customerId)); } catch (error) { const matching = audienceFor(customers, a, {}); setIds(matching.map(customer => customer.customerId)); setPickedCustomers(matching); setCheckedIds(matching.map(customer => customer.customerId)); } finally { setSegmentLoading(false); } };
  const recipientIds = checkedIds.length !== ids.length ? checkedIds : ids;
  const candidateCustomers = [...customers, ...remoteCustomers, ...pickedCustomers].filter((customer, index, list) => list.findIndex(item => item.customerId === customer.customerId) === index);
  const selected = [...customers, ...remoteCustomers, ...pickedCustomers].filter((customer, index, list) => recipientIds.includes(customer.customerId) && list.findIndex(item => item.customerId === customer.customerId) === index);
  useEffect(() => {
    const term = search.trim();
    if (term.length < 2) { setRemoteCustomers([]); return undefined; }
    let active = true;
    const timer = window.setTimeout(async () => {
      setSearching(true);
      try { const result = await loadCustomers({ page: 1, pageSize: 50, search: term }); if (active) setRemoteCustomers(result.customers); }
      catch { if (active) setRemoteCustomers([]); }
      finally { if (active) setSearching(false); }
    }, 250);
    return () => { active = false; window.clearTimeout(timer); };
  }, [search]);
  const found = useMemo(() => {
    if (!search.trim() && form.audience !== 'Custom segment') return [];
    const merged = [...customers, ...remoteCustomers].filter((customer, index, list) => list.findIndex(item => item.customerId === customer.customerId) === index);
    const term = search.toLowerCase();
    return merged.filter(c => (!term || `${c.name || ''} ${c.customerId || ''} ${c.phone || c.Mobile || ''} ${c.whatsapp || c.WhatsApp || ''} ${c.area || c.Area || ''} ${c.package || c.Package || ''}`.toLowerCase().includes(term))).slice(0, form.audience === 'Custom segment' && !term ? 50 : 6);
  }, [customers, remoteCustomers, ids, search, form.audience]);
  const toggle = (id, customer = null) => {
    const selectionMode = checkedIds.length !== ids.length;
    const selectedNow = recipientIds.includes(id);
    setIds(current => selectionMode ? (selectedNow ? checkedIds.filter(item => item !== id) : [...new Set([...checkedIds, id])]) : (selectedNow ? current.filter(item => item !== id) : [...new Set([...current, id])]));
    setPickedCustomers(current => selectedNow ? current.filter(item => item.customerId !== id) : customer && !current.some(item => item.customerId === id) ? [...current, customer] : current);
    setCheckedIds(current => selectedNow ? current.filter(item => item !== id) : [...new Set([...current, id])]);
  };
  const allSelected = candidateCustomers.length > 0 && candidateCustomers.every(customer => recipientIds.includes(customer.customerId));
  const removeChecked = () => {
    const removedIds = new Set(checkedIds);
    setIds(current => current.filter(id => !removedIds.has(id)));
    setPickedCustomers(current => current.filter(customer => !removedIds.has(customer.customerId)));
    setCheckedIds([]);
  };
  const showUsedMonths = form.audience.startsWith('Used Month:') || form.audience.startsWith('Used Year:');
  const toggleChannel = ch => setForm({ ...form, channels: form.channels.includes(ch) ? form.channels.filter(i => i !== ch) : [...form.channels, ch] });
  const chooseImage = e => { const f = e.target.files?.[0]; if (!f || f.size > 5 * 1024 * 1024) return; const r = new FileReader(); r.onload = x => setImage({ data: x.target.result, name: f.name }); r.readAsDataURL(f); };
  const build = status => ({ ...campaign, id: campaign?.id || campaignId, campaignId, name: form.name, type: form.type, audience: form.audience, channels: form.channels, targetCustomerIds: recipientIds, recipients: recipientIds.length, smsSent: campaign?.smsSent || 0, whatsappSent: campaign?.whatsappSent || 0, delivered: campaign?.delivered || 0, failed: campaign?.failed || 0, clicked: campaign?.clicked || 0, formSubmitted: campaign?.formSubmitted || 0, tShirtClaimed: campaign?.tShirtClaimed || 0, status, created: campaign?.created || new Date().toISOString().slice(0, 10), message: form.message, imageData: image?.data || '' });
  const ready = [!!(form.name && form.type && form.audience && recipientIds.length), !!(form.channels.length && form.message.trim()), true];
  const firstName = selected[0]?.name?.split(' ')[0] || 'Rahim';
  const preview = <div className="cm-phone"><small>Brisk Internet · Campaign preview</small><div className="cm-bubble">{image && <img src={image.data} alt="Attachment" />}{plainText(form.message).replace(NAME_TOKEN, firstName) || 'Your message appears here as you type.'}</div></div>;

  return <Modal label={campaign ? 'Edit Campaign' : 'New Campaign'}><form style={{ display: 'contents' }} onSubmit={e => { e.preventDefault(); save(build('Draft')); }}>
    <div className="cm-mh"><b>{campaign ? 'Edit Campaign' : 'New Campaign'}</b><button type="button" className="cm-bt cm-x" aria-label="Close" onClick={close}>✕</button></div>
    <div className="cm-steps">{STEPS.map((s, i) => <button type="button" key={s} aria-current={step === i ? 'step' : undefined} className={`cm-step ${step === i ? 'cm-on' : i < step ? 'cm-done' : ''}`} onClick={() => i < step && setStep(i)}>{i < step ? '✓ ' : `${i + 1}. `}{s}</button>)}</div>
    <div className="cm-mb">
      {step === 0 && <>
        <label className="cm-lab">Campaign name<input className="cm-in" name="name" value={form.name} onChange={set} placeholder="e.g. Eid package upgrade" /></label>
        <div className="cm-h3">What kind of campaign?</div><div className="cm-chips">{TYPES.map(x => <button type="button" key={x} className={`cm-bt cm-chip ${form.type === x ? 'cm-sel' : ''}`} onClick={() => setForm({ ...form, type: x })}>{x}</button>)}</div>
        <div className="cm-h3">Who should receive it?</div><div className="cm-chips">{categories.map(a => <button type="button" key={a} className={`cm-bt cm-chip ${form.audience === a ? 'cm-sel' : ''}`} onClick={() => pickAudience(a)}>{a}</button>)}{['Area', 'Package', 'MBPS', 'Used Month', 'Used Year'].map(type => { const selectedValue = form.audience.startsWith(`${type}:`) ? `: ${form.audience.slice(type.length + 2)}` : ''; return <button type="button" key={type} className={`cm-bt cm-chip ${form.audience.startsWith(`${type}:`) ? 'cm-sel' : ''}`} onClick={() => setSegmentMenu(segmentMenu === type ? null : type)}>{type}{selectedValue}</button>; })}</div>
        {segmentMenu && <div className="cm-segment-menu"><span>Select {segmentMenu.toLowerCase()}</span><div className="cm-chips">{(segmentMenu === 'Area' ? filterOptions.areas : segmentMenu === 'Package' ? filterOptions.packages : segmentMenu === 'MBPS' ? mbpsOptions : segmentMenu === 'Used Month' ? filterOptions.usedMonths || [] : filterOptions.usedYears || []).map(value => { const audience = `${segmentMenu}: ${value}`; return <button type="button" key={value} className={`cm-bt cm-chip ${form.audience === audience ? 'cm-sel' : ''}`} onClick={() => pickAudience(audience)}>{value}</button>; })}</div>{!(segmentMenu === 'Area' ? filterOptions.areas : segmentMenu === 'Package' ? filterOptions.packages : segmentMenu === 'MBPS' ? mbpsOptions : segmentMenu === 'Used Month' ? filterOptions.usedMonths || [] : filterOptions.usedYears || []).length && <small>No {segmentMenu.toLowerCase()} data available.</small>}</div>}
        {segmentLoading && <div className="cm-hint">Loading all customers for this segment…</div>}
        {form.audience && !segmentLoading && <>
          <div className="cm-h3">{ids.length} customers selected</div>
          <input className="cm-in" style={{ marginTop: 0 }} value={search} onChange={e => setSearch(e.target.value)} onKeyDown={e => e.key === 'Enter' && e.preventDefault()} placeholder="Search name, customer ID, phone or WhatsApp…" aria-label="Search customer by name, customer ID, phone or WhatsApp" />
        {found.length > 0 && <div className="cm-available"><div className="cm-h3">Matching customers</div><div className="cm-table"><div className={`cm-row cm-row-head ${showUsedMonths ? 'cm-duration' : ''}`}><span></span><span>Customer</span><span>Cust ID</span><span>Package</span>{showUsedMonths && <span>Used Months</span>}<span>Mobile</span><span>Area</span><span></span></div>{found.map(c => { const selectedCustomer = ids.includes(c.customerId); return <div className={`cm-row ${showUsedMonths ? 'cm-duration' : ''}`} key={c.customerId}><span></span><span className="cm-customer-cell"><CustomerAvatar customer={c} /><b>{c.name}</b></span><span>{c.customerId || '—'}</span><span>{c.package || c.Package || '—'}</span>{showUsedMonths && <span>{c.usedMonths ?? c['Used Months'] ?? '—'}</span>}<span>{c.phone || c.Mobile || '—'}</span><span>{c.area || c.Area || '—'}</span><button type="button" className="cm-bt cm-ic" aria-label={`${selectedCustomer ? 'Remove' : 'Add'} ${c.name}`} onClick={() => { toggle(c.customerId, c); setSearch(''); }}>{selectedCustomer ? <Icon.Check size={15} /> : <Icon.Plus size={15} />}</button></div>; })}</div></div>}
          {form.audience === 'Custom segment' && !search && <div className="cm-hint">Showing available customer data. Search to find customers beyond the loaded page.</div>}
          {search && searching && <div className="cm-hint">Searching customers…</div>}
          {search && !searching && !found.length && <div className="cm-hint">No other customers match.</div>}
          {selected.length ? <div className="cm-selected"><div className="cm-selected-actions"><label><input type="checkbox" checked={allSelected} onChange={() => setCheckedIds(allSelected ? [] : selected.map(customer => customer.customerId))} /> Select all</label><button type="button" className="cm-bt cm-remove" disabled={!checkedIds.length} onClick={removeChecked}>Remove selected</button></div><div className="cm-table"><div className={`cm-row cm-row-head ${showUsedMonths ? 'cm-duration' : ''}`}><span></span><span>Customer</span><span>Cust ID</span><span>Package</span>{showUsedMonths && <span>Used Months</span>}<span>Mobile</span><span>Area</span><span></span></div>{selected.map(c => <div className={`cm-row ${showUsedMonths ? 'cm-duration' : ''}`} key={c.customerId}><input type="checkbox" checked={checkedIds.includes(c.customerId)} onChange={() => setCheckedIds(current => current.includes(c.customerId) ? current.filter(id => id !== c.customerId) : [...current, c.customerId])} aria-label={`Select ${c.name}`} /><span className="cm-customer-cell"><CustomerAvatar customer={c} /><b>{c.name}</b></span><span>{c.customerId || '—'}</span><span>{c.package || c.Package || '—'}</span>{showUsedMonths && <span>{c.usedMonths ?? c['Used Months'] ?? '—'}</span>}<span>{c.phone || c.Mobile || '—'}</span><span>{c.area || c.Area || '—'}</span><button type="button" className="cm-bt cm-ic" aria-label={`Remove ${c.name}`} onClick={() => toggle(c.customerId)}>✕</button></div>)}</div></div> : <div className="cm-note">No customers match this group. Add people by name above.</div>}</>}
      </>}
      {!selected.length && candidateCustomers.length > 0 && <div className="cm-selected cm-audience-table"><div className="cm-selected-actions"><label><input type="checkbox" checked={allSelected} onChange={() => { const nextIds = candidateCustomers.map(customer => customer.customerId); if (allSelected) { setIds([]); setCheckedIds([]); setPickedCustomers([]); } else { setIds(nextIds); setCheckedIds(nextIds); } }} /> Select all customers</label><span className="cm-note">{recipientIds.length} customer{recipientIds.length === 1 ? '' : 's'} selected</span></div><div className="cm-table"><div className={`cm-row cm-row-head ${showUsedMonths ? 'cm-duration' : ''}`}><span></span><span>Customer</span><span>Cust ID</span><span>Package</span>{showUsedMonths && <span>Used Months</span>}<span>Mobile</span><span>Area</span></div>{candidateCustomers.map(c => <div className={`cm-row ${showUsedMonths ? 'cm-duration' : ''}`} key={c.customerId}><input type="checkbox" checked={recipientIds.includes(c.customerId)} onChange={() => toggle(c.customerId, c)} aria-label={`Select ${c.name}`} /><span className="cm-customer-cell"><CustomerAvatar customer={c} /><b>{c.name}</b></span><span>{c.customerId || '—'}</span><span>{c.package || c.Package || '—'}</span>{showUsedMonths && <span>{c.usedMonths ?? c['Used Months'] ?? '—'}</span>}<span>{c.phone || c.Mobile || '—'}</span><span>{c.area || c.Area || '—'}</span></div>)}</div></div>}
      {step === 1 && <div className="cm-split"><div>
        <div className="cm-chips" style={{ marginBottom: 16 }}>{['WhatsApp', 'SMS'].map(ch => <button type="button" key={ch} aria-pressed={form.channels.includes(ch)} className={`cm-bt cm-chip ${form.channels.includes(ch) ? 'cm-on' : ''}`} onClick={() => toggleChannel(ch)}>{ch}</button>)}</div>
        <label className="cm-lab">Message<textarea className="cm-in" name="message" value={form.message} onChange={set} placeholder="Hi {{customer_name}}, thank you for being with Brisk Internet…" /></label>
        <div className="cm-reward-picker"><button type="button" className="cm-bt" style={{ marginTop: 8 }} onClick={() => { setRewardSearch(''); setRewardMenu(true); }}>Reward Campaign Url <Icon.ChevronDown size={15} /></button>{rewardMenu && <div className="cm-reward-scrim" role="presentation" onClick={() => setRewardMenu(false)}><div className="cm-reward-modal" role="dialog" aria-modal="true" aria-label="Reward Campaign Url" onClick={event => event.stopPropagation()}><div className="cm-reward-modal-head"><div><b>Reward Campaign Url</b><span>Select a reward campaign to insert its URL.</span></div><button type="button" className="cm-bt cm-x" aria-label="Close Reward Campaign Url" onClick={() => setRewardMenu(false)}><Icon.X size={18} /></button></div><div className="cm-reward-search"><Icon.Search size={16} /><input value={rewardSearch} onChange={event => setRewardSearch(event.target.value)} autoFocus aria-label="Search reward campaigns" placeholder="Search reward campaigns" /></div><div className="cm-reward-results">{visibleRewards.length ? visibleRewards.map(reward => { const url = `${window.location.origin}/reward/?rewardId=${encodeURIComponent(reward.rewardId)}&campaignId=${encodeURIComponent(campaignId)}`; return <button type="button" className="cm-reward-option" key={reward.id || reward.rewardId} onClick={() => { setForm(current => ({ ...current, message: `${current.message}${current.message ? '\n' : ''}${url}` })); setRewardMenu(false); }}><span>{reward.name || 'Reward campaign'}</span><small>{url}</small></button>; }) : <div className="cm-reward-empty">{rewardCampaigns.length ? 'No reward campaigns match your search.' : 'No reward campaign URLs available.'}</div>}</div></div></div>}</div>
        <div className="cm-h3">Image (optional)</div>
        {image ? <div className="cm-att"><img src={image.data} alt="" /><span>{image.name}</span><button type="button" className="cm-bt cm-ic" aria-label="Remove image" onClick={() => setImage(null)}>✕</button></div>
          : <label className="cm-bt" style={{ cursor: 'pointer' }}>Attach image<input hidden type="file" accept="image/jpeg,image/png,image/webp" onChange={chooseImage} /></label>}
        <div className="cm-hint">JPG, PNG or WebP, up to 5 MB.</div>
        {form.channels.includes('SMS') && <div className="cm-note">SMS messages use the server-configured bulk SMS provider and are sent in controlled batches.</div>}</div>{preview}</div>}
      {step === 2 && <div className="cm-split"><div>
        <div className="cm-kv"><div><span>Campaign</span><b>{form.name}</b></div><div><span>Type</span><b>{form.type}</b></div><div><span>Audience</span><b>{form.audience}</b></div><div><span>Recipients</span><b>{ids.length.toLocaleString()} customers</b></div><div><span>Channels</span><b>{form.channels.join(', ') || '—'}</b></div></div><button type="button" className="cm-bt cm-review-recipients" onClick={() => setRecipientsOpen(true)}><Icon.Users size={16} /> View Recipients</button>
        <div className="cm-note">WhatsApp opt-in and approved template rules still apply. Messages go out right away and can't be recalled.</div></div>{preview}</div>}
      {recipientsOpen && <div className="cm-recipient-scrim" role="presentation" onClick={() => setRecipientsOpen(false)}><div className="cm-recipient-modal" role="dialog" aria-modal="true" aria-label="Campaign recipients" onClick={event => event.stopPropagation()}><div className="cm-recipient-head"><div><b>Campaign Recipients</b><span>{selected.length.toLocaleString()} customers selected</span></div><button type="button" className="cm-bt cm-x" aria-label="Close recipients" onClick={() => setRecipientsOpen(false)}><Icon.X size={18} /></button></div><div className="cm-recipient-body">{selected.length ? <RecipientTable customers={selected} showUsedMonths={showUsedMonths} /> : <div className="cm-note">No recipients selected.</div>}</div></div></div>}
    </div>
    <div className="cm-mf">
      <button type="button" className="cm-bt" onClick={() => step ? setStep(step - 1) : close()}>{step ? 'Back' : 'Cancel'}</button><span className="cm-sp" />
      <button type="submit" className="cm-bt" disabled={!form.name}>Save draft</button>
      {step < 2 ? <button type="button" className="cm-bt cm-p" disabled={!ready[step]} onClick={() => setStep(step + 1)}>Continue</button>
        : <button type="button" className="cm-bt cm-w" disabled={!ready[0] || !ready[1]} onClick={() => start(build('Sending'))}>Send to {ids.length} customers</button>}</div>
  </form></Modal>;
}

function CampaignDetails({ campaign: c, close, edit, send, remove }) {
  const rows = [['Target customers', c.recipients], ['Messages sent', (Number(c.whatsappSent) || 0) + (Number(c.smsSent) || 0)], ['Delivered', c.delivered], ['Link clicks', linkClickCount(c)], ['Forms submitted', formSubmittedCount(c)]];
  return <Modal small label={c.name} onDismiss={close}>
    <div className="cm-mh"><div><b>{c.name}</b><span className="cm-sub">{c.id} · {c.audience} · {(c.channels || []).join(', ')}</span></div><button className="cm-bt cm-x" aria-label="Close" onClick={close}>✕</button></div>
    <div className="cm-mb"><Pill s={c.status} /><div className="cm-g4 cm-g3">{rows.map(([k, v]) => <div className="cm-c" key={k}><span>{k}</span><b>{num(v)}</b></div>)}</div>
      <div className="cm-h3">Message</div><div className="cm-bubble" style={{ background: '#f6f7f9' }}>{c.imageData && <img src={c.imageData} alt="" />}{plainText(c.message) || '—'}</div></div>
    <div className="cm-mf"><button className="cm-bt" onClick={remove}>Delete</button><span className="cm-sp" /><button className="cm-bt" onClick={edit}>Edit</button><button className="cm-bt cm-w" onClick={send}>{c.status === 'Completed' ? 'Send again' : 'Send campaign'}</button></div>
  </Modal>;
}
