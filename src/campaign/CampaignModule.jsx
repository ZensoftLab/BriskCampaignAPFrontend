import React, { useEffect, useMemo, useState } from 'react';
import * as Icon from 'lucide-react';
import { audienceFor, calculatedUsedMonths, loadCampaigns, loadCustomerFilters, createCampaign, updateCampaign, deleteCampaign } from './campaignService';
import { loadCustomers } from '../customer/customerService';
import { sendWhatsAppMessage } from '../settings/whatsappService';
import { sendSmsBulk } from '../settings/smsService';
import { loadRewardClaims, loadRewards } from '../reward/rewardService';
import { campaignMessages } from './campaignMessages';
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
  const maxMonths = Math.max(0, ...customers.map(calculatedUsedMonths));
  return {
    usedMonths: Array.from({ length: 11 }, (_, i) => `${i + 1} Month`),
    usedYears: Array.from({ length: 15 }, (_, i) => `${i + 1} Year`)
  };
};
const loadAllCustomersForAudience = async options => {
  const pageSize = 200;
  const all = [];
  let page = 1;
  let totalPages = 1;
  let hasMore = true;
  while (hasMore && page <= 1000) {
    const result = await loadCustomers({ ...options, page, pageSize });
    const rows = result.customers || [];
    all.push(...rows);
    totalPages = Math.max(totalPages, Number(result.totalPages) || 1);
    hasMore = page < totalPages || rows.length === pageSize;
    page += 1;
  }
  return all.filter((customer, index, list) => list.findIndex(item => item.customerId === customer.customerId) === index);
};
const pillClass = s => ({ Draft: 'cm-status-draft', Scheduled: 'cm-status-scheduled', Sending: 'cm-status-sending', Completed: 'cm-status-completed', Failed: 'cm-status-failed' }[s] || 'cm-status-completed');
const Pill = ({ s }) => <span className={`cm-pl ${pillClass(s)}`}>{s}</span>;
const CustomerAvatar = ({ customer }) => customer.profilePhoto && !String(customer.profilePhoto).includes('pravatar.cc') ? <img className="cm-av" src={customer.profilePhoto} alt="" /> : <span className="cm-av">{initials(customer.name)}</span>;

function RecipientTable({ customers = [], showUsedMonths = false }) {
  return <div className="cm-table cm-recipient-table"><div className={`cm-row cm-row-head ${showUsedMonths ? 'cm-duration' : ''}`}><span></span><span>Customer</span><span>Cust ID</span><span>Package</span>{showUsedMonths && <span>Used Months</span>}<span>Mobile</span><span>Zone</span></div>{customers.map(customer => <div className={`cm-row ${showUsedMonths ? 'cm-duration' : ''}`} key={customer.customerId}><span><input type="checkbox" checked readOnly aria-label={`Selected ${customer.name}`} /></span><span className="cm-customer-cell"><CustomerAvatar customer={customer} /><b>{customer.name || '—'}</b></span><span>{customer.customerId || '—'}</span><span>{customer.package || customer.Package || '—'}</span>{showUsedMonths && <span>{calculatedUsedMonths(customer)}</span>}<span>{customer.phone || customer.Mobile || '—'}</span><span>{customer.zone || customer.Zone || customer.area || customer.Area || '—'}</span></div>)}</div>;
}

function Modal({ label, small, wide, onDismiss, children }) {
  useEffect(() => { if (!onDismiss) return; const k = e => e.key === 'Escape' && onDismiss(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onDismiss]);
  return <div className="cm-scrim" onClick={onDismiss}><div className={`cm-modal ${small ? 'cm-sm' : ''} ${wide ? 'cm-wide' : ''}`} role="dialog" aria-modal="true" aria-label={label} onClick={e => e.stopPropagation()}>{children}</div></div>;
}

export default function CampaignModule({ customers = [], notify, initialIds, clearInitial }) {
  const [campaigns, setCampaigns] = useState([]), [editor, setEditor] = useState(null), [details, setDetails] = useState(null), [deleteConfirm, setDeleteConfirm] = useState(null);
  const [filterOptions, setFilterOptions] = useState({ zones: [], packages: [], statuses: [], usedMonths: [], usedYears: [] });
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
  useEffect(() => { const local = localDurationFilters(customers); loadCustomerFilters().then(result => setFilterOptions({ zones: result.zones || [], packages: result.packages || [], statuses: result.statuses || [], usedMonths: [...new Set([...(result.usedMonths || []), ...local.usedMonths])], usedYears: [...new Set([...(result.usedYears || []), ...local.usedYears])] })).catch(() => setFilterOptions({ zones: [...new Set(customers.map(c => c.zone || c.area).filter(Boolean))], packages: [...new Set(customers.map(c => c.package).filter(Boolean))], statuses: [...new Set(customers.map(c => c.status).filter(Boolean))], ...local })); }, [customers]);
  useEffect(() => { if (initialIds?.length) setEditor({ targetCustomerIds: initialIds, audience: 'Custom segment', isPreset: true }); }, [initialIds]);
  const closeEditor = () => { setEditor(null); clearInitial?.(); };

  const saveCampaign = async campaign => { try { const exists = campaigns.some(i => i.id === campaign.id); const saved = exists ? await updateCampaign(campaign) : await createCampaign(campaign); setCampaigns(exists ? campaigns.map(i => i.id === saved.id ? saved : i) : [saved, ...campaigns]); closeEditor(); notify(exists ? campaignMessages.changesSaved : campaignMessages.draftSaved); } catch (e) { notify(e.message); } };
  const removeCampaign = async campaign => { try { await deleteCampaign(campaign); setCampaigns(campaigns.filter(i => i.id !== campaign.id)); setDetails(null); setDeleteConfirm(null); notify('Campaign deleted'); } catch (e) { notify(e.message); } };
  const send = async (campaign, sendOnlyIds = null) => {
    const additionalSend = Array.isArray(sendOnlyIds) && sendOnlyIds.length > 0;
    const ids = (additionalSend ? sendOnlyIds : (campaign.targetCustomerIds || audienceFor(customers, campaign.audience, {}).map(i => i.customerId))).map(String);
    let list = customers.filter(i => ids.includes(String(i.customerId)));
    if (list.length < ids.length) {
      try {
        const first = await loadCustomers({ page: 1, pageSize: 200 });
        let allCustomers = first.customers || [];
        const pages = Array.from({ length: Math.max(0, (first.totalPages || 1) - 1) }, (_, index) => index + 2);
        for (let index = 0; index < pages.length; index += 10) {
          const batch = await Promise.all(pages.slice(index, index + 10).map(page => loadCustomers({ page, pageSize: 200 })));
          allCustomers = allCustomers.concat(batch.flatMap(result => result.customers || []));
        }
        list = allCustomers.filter(customer => ids.includes(String(customer.customerId)));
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
    const failedRecipients = [];
    const failedCustomer = (customer, channel, error) => failedRecipients.push({ customerId: String(customer.customerId || ''), name: customer.name || customer.Name || '—', phone: customer.phone || customer.Mobile || customer.whatsapp || '—', channel, reason: campaignMessages.failureReason(error) });
    for (let customerIndex = 0; customerIndex < list.length; customerIndex += 1) {
      const customer = list[customerIndex];
      const message = plainText(campaign.message).replace(NAME_TOKEN, customer.name);
      if (channels.includes('WhatsApp')) {
        try {
          await sendWhatsAppMessage({ to: customer.whatsapp || customer.phone, message, imageData: campaign.imageData, useTemplate: false });
          whatsappSent += 1;
        } catch (error) {
          firstError ||= error.message;
          failedCustomer(customer, 'WhatsApp', error);
          if (error.isAuthenticationError || error.status === 401 || error.upstreamStatus === 401) {
            sessionExpired = true;
            list.slice(customerIndex + 1).forEach(remainingCustomer => failedCustomer(remainingCustomer, 'WhatsApp', error));
            break;
          }
        }
      }
    }
    if (channels.includes('SMS')) {
      const smsResult = await sendSmsBulk({ recipients: list, getMessage: customer => plainText(campaign.message).replace(NAME_TOKEN, customer.name) });
      smsSent = smsResult.sent.length;
      firstError ||= smsResult.failed[0]?.error?.message || '';
      smsResult.failed.forEach(item => failedCustomer(item.customer, 'SMS', item.error));
    }
    const successful = whatsappSent + smsSent;
    const attempted = list.length * channels.length;
    const previous = campaigns.find(item => item.id === campaign.id) || campaign;
    const previousSuccessful = (Number(previous.whatsappSent) || 0) + (Number(previous.smsSent) || 0);
    const existingIds = (previous.targetCustomerIds || []).map(String);
    const mergedIds = [...new Set(additionalSend ? [...existingIds, ...ids] : ids)];
    const nextCampaign = {
      ...saved,
      targetCustomerIds: mergedIds,
      recipients: Math.max(Number(previous.recipients) || 0, mergedIds.length),
      // A campaign is failed only when every attempted message fails.
      // Partial failures still mean the campaign completed with some messages sent.
      status: previousSuccessful + successful === 0 && attempted > 0 ? 'Failed' : 'Completed',
      whatsappSent: (Number(previous.whatsappSent) || 0) + whatsappSent,
      smsSent: (Number(previous.smsSent) || 0) + smsSent,
      delivered: (Number(previous.delivered) || 0) + successful,
      failed: (Number(previous.failed) || 0) + attempted - successful,
      failedRecipients: [...(Array.isArray(previous.failedRecipients) ? previous.failedRecipients : []), ...failedRecipients].filter((item, index, list) => list.findIndex(other => `${other.customerId}:${other.channel}` === `${item.customerId}:${item.channel}`) === index)
    };
    try { const result = await updateCampaign(nextCampaign); setCampaigns(stored.map(i => i.id === result.id ? result : i)); } catch (e) { return notify(e.message); }
    const channelCounts = channels.map(channel => channel === 'WhatsApp' ? whatsappSent : smsSent);
    if (successful === 0) notify(campaignMessages.allFailed(channels));
    else if (failedRecipients.length) notify(campaignMessages.partialFailure(channels, successful, failedRecipients.length));
    else notify(campaignMessages.sent(channels, channelCounts.reduce((total, count) => total + count, 0)));
  };

  const shown = campaigns.filter(c => tab === 'All' || c.status === tab);
  const t = useMemo(() => campaigns.reduce((a, c) => ({ sent: a.sent + (Number(c.whatsappSent) || 0) + (Number(c.smsSent) || 0), click: a.click + linkClickCount(c), forms: a.forms + formSubmittedCount(c) }), { sent: 0, click: 0, forms: 0 }), [campaigns]);

  return <div className="cm">
    {editor && <CampaignForm customers={customers} filterOptions={filterOptions} campaign={editor.isPreset || editor.isNew ? null : editor} preset={editor.isPreset ? editor : null} close={closeEditor} save={saveCampaign} start={send} />}
    {details && <CampaignDetails campaign={details} customers={customers} close={() => setDetails(null)} edit={() => { setEditor(details); setDetails(null); }} send={() => send(details)} remove={() => setDeleteConfirm(details)} />}
    {deleteConfirm && <CampaignDeleteConfirm campaign={deleteConfirm} cancel={() => setDeleteConfirm(null)} confirm={() => removeCampaign(deleteConfirm)} />}
    <div className="cm-h"><div><h1>Campaigns</h1><p>Send offers, gifts and greetings to the right customers on WhatsApp.</p></div><div className="cm-header-actions"><button className="cm-bt cm-refresh" onClick={() => setRefreshTick(current => current + 1)} disabled={loading}><Icon.RefreshCw size={15} className={loading ? 'cm-spin' : ''} /> Refresh</button><button className="cm-bt cm-p" onClick={() => setEditor({ isNew: true })}>+ New campaign</button></div></div>
    <div className="cm-g4">
      <div className="cm-c cm-stat"><span className="cm-card-icon cm-blue"><Icon.Megaphone size={19} /></span><div><span>Campaigns</span><b>{campaigns.length}</b></div></div>
      <div className="cm-c cm-stat"><span className="cm-card-icon cm-green"><Icon.MessageCircle size={19} /></span><div><span>Messages sent</span><b>{num(t.sent)}</b></div></div>
      <div className="cm-c cm-stat"><span className="cm-card-icon cm-purple"><Icon.MousePointerClick size={19} /></span><div><span>Links clicked</span><b>{num(t.click)}</b></div></div>
      <div className="cm-c cm-stat"><span className="cm-card-icon cm-orange"><Icon.FileCheck2 size={19} /></span><div><span>Forms submitted</span><b>{num(t.forms)}</b></div></div></div>
    <div className="cm-t" role="tablist">{STATUSES.map(s => <button key={s} role="tab" aria-selected={tab === s} className={`cm-tab ${tab === s ? 'cm-on' : ''}`} onClick={() => setTab(s)}>{s}</button>)}</div>
    {loading ? <div className="cm-c cm-empty">Loading campaigns…</div> : shown.length ? <div className="cm-cards">{shown.map(c => <div className={`cm-c cm-card cm-card-${String(c.status || 'Draft').toLowerCase()}`} key={c.id}>
      <div className="cm-top"><div><b>{c.name}</b><span className="cm-sub">{c.type} · {c.created}</span></div><Pill s={c.status} /></div>
      <div className="cm-sub">{c.audience} · {num(c.recipients)} customers</div>
      <div className="cm-funnel"><div><b>{num((Number(c.whatsappSent) || 0) + (Number(c.smsSent) || 0))}</b><span>Sent</span></div><div><b>{num(c.delivered)}</b><span>Delivered</span></div><div><b>{num(linkClickCount(c))}</b><span>Clicked</span></div><div><b>{num(formSubmittedCount(c))}</b><span>Forms submitted</span></div></div>
      <button className={`cm-bt cm-view-results ${pillClass(c.status)}`} onClick={() => setDetails(c)}>View results</button></div>)}</div>
      : <div className="cm-c cm-empty"><b>{campaigns.length ? 'No campaigns match' : 'Send your first offer'}</b>{campaigns.length ? 'Try another status.' : 'Pick a group of customers, write a message and send it on WhatsApp.'}</div>}
  </div>;
}

function CampaignForm({ customers, filterOptions, campaign, preset, close, save, start }) {
  const base = campaign || preset || {};
  const [campaignId] = useState(() => campaign?.campaignId || campaign?.id || `CMP-${Date.now().toString().slice(-8)}`);
  const [step, setStep] = useState(0);
  const [form, setForm] = useState({ name: base.name || '', type: base.type || '', audience: base.audience || '', channels: base.channels || ['WhatsApp'], message: base.message || '' });
  const [closeConfirmOpen, setCloseConfirmOpen] = useState(false);
  const initialRecipientIds = base.targetCustomerIds || [];
  const [ids, setIds] = useState(initialRecipientIds), [segmentIds, setSegmentIds] = useState(initialRecipientIds), [search, setSearch] = useState(''), [remoteCustomers, setRemoteCustomers] = useState([]), [searching, setSearching] = useState(false), [pickedCustomers, setPickedCustomers] = useState([]), [checkedIds, setCheckedIds] = useState(initialRecipientIds), [segmentMenu, setSegmentMenu] = useState(null), [segmentLoading, setSegmentLoading] = useState(false), [recipientsOpen, setRecipientsOpen] = useState(false), [addedRecipientsOpen, setAddedRecipientsOpen] = useState(false), [recipientPage, setRecipientPage] = useState(1), [segmentPage, setSegmentPage] = useState(1);
  const [image, setImage] = useState(base.imageData ? { data: base.imageData, name: 'Saved attachment' } : null), [rewardCampaigns, setRewardCampaigns] = useState([]), [rewardMenu, setRewardMenu] = useState(false), [rewardSearch, setRewardSearch] = useState('');
  const [addRecipientsOpen, setAddRecipientsOpen] = useState(false), [additionalRecipients, setAdditionalRecipients] = useState([]), [addRecipientSearch, setAddRecipientSearch] = useState(''), [addRecipientCustomers, setAddRecipientCustomers] = useState([]), [addRecipientLoading, setAddRecipientLoading] = useState(false);
  useEffect(() => { loadRewards().then(setRewardCampaigns).catch(() => setRewardCampaigns([])); }, []);
  useEffect(() => {
    if (!addRecipientsOpen) return undefined;
    const term = addRecipientSearch.trim();
    if (term.length < 2) { setAddRecipientCustomers([]); return undefined; }
    let active = true;
    const timer = window.setTimeout(async () => {
      setAddRecipientLoading(true);
      try {
        const pageSize = 200;
        const first = await loadCustomers({ page: 1, pageSize, search: term });
        let allCustomers = first.customers || [];
        const pages = Array.from({ length: Math.max(0, (first.totalPages || 1) - 1) }, (_, index) => index + 2);
        for (let index = 0; index < pages.length; index += 10) {
          const batch = await Promise.all(pages.slice(index, index + 10).map(page => loadCustomers({ page, pageSize, search: term })));
          allCustomers = allCustomers.concat(batch.flatMap(result => result.customers || []));
        }
        if (active) setAddRecipientCustomers(allCustomers.filter((customer, index, list) => list.findIndex(item => item.customerId === customer.customerId) === index));
      } catch { if (active) setAddRecipientCustomers([]); }
      finally { if (active) setAddRecipientLoading(false); }
    }, 250);
    return () => { active = false; window.clearTimeout(timer); };
  }, [addRecipientsOpen, addRecipientSearch]);
  useEffect(() => {
    if (!campaign || !initialRecipientIds.length) return undefined;
    let active = true;
    const loadSavedRecipients = async () => {
      setSegmentLoading(true);
      try {
        const pageSize = 200;
        const first = await loadCustomers({ page: 1, pageSize });
        let allCustomers = first.customers || [];
        const pages = Array.from({ length: Math.max(0, (first.totalPages || 1) - 1) }, (_, index) => index + 2);
        for (let index = 0; index < pages.length; index += 10) {
          const batch = await Promise.all(pages.slice(index, index + 10).map(page => loadCustomers({ page, pageSize })));
          allCustomers = allCustomers.concat(batch.flatMap(result => result.customers || []));
        }
        if (active) setPickedCustomers(allCustomers.filter(customer => initialRecipientIds.includes(customer.customerId)));
      } catch {
        if (active) setPickedCustomers(customers.filter(customer => initialRecipientIds.includes(customer.customerId)));
      } finally {
        if (active) setSegmentLoading(false);
      }
    };
    loadSavedRecipients();
    return () => { active = false; };
  }, [campaign?.id]);
  const categories = useMemo(() => [...BASE_CATEGORIES, ...(filterOptions.statuses || []).map(status => `Status: ${status}`)], [filterOptions]);
  const mbpsOptions = useMemo(() => MBPS_OPTIONS, []);
  const visibleRewards = useMemo(() => { const term = rewardSearch.trim().toLowerCase(); return rewardCampaigns.filter(reward => !term || `${reward.name || ''} ${reward.rewardId || ''}`.toLowerCase().includes(term)); }, [rewardCampaigns, rewardSearch]);
  const set = e => setForm({ ...form, [e.target.name]: e.target.value });
  const clearAudience = () => { setForm(current => ({ ...current, audience: '' })); setIds([]); setSegmentIds([]); setPickedCustomers([]); setCheckedIds([]); setSegmentMenu(null); setSegmentPage(1); };
  const pickAudience = async a => { setForm({ ...form, audience: a }); setSegmentMenu(null); setIds([]); setSegmentIds([]); setPickedCustomers([]); setCheckedIds([]); setSegmentPage(1); setSegmentLoading(true); try { const isCustom = a === 'Custom segment'; const isZone = a.startsWith('Zone: ') || a.startsWith('Area: '); const allCustomers = await loadAllCustomersForAudience(isZone ? { zone: a.slice(6) } : {}); const matching = isCustom || isZone ? allCustomers : audienceFor(allCustomers, a, {}); const matchingIds = matching.map(customer => customer.customerId); setIds(matchingIds); setSegmentIds(matchingIds); setPickedCustomers(matching); setCheckedIds(matchingIds); } catch (error) { const matching = a === 'Custom segment' ? customers : audienceFor(customers, a, {}); const matchingIds = matching.map(customer => customer.customerId); setIds(matchingIds); setSegmentIds(matchingIds); setPickedCustomers(matching); setCheckedIds(matchingIds); } finally { setSegmentLoading(false); } };
  const recipientIds = checkedIds.length !== ids.length ? checkedIds : ids;
  const candidateCustomers = [...customers, ...remoteCustomers, ...pickedCustomers].filter((customer, index, list) => list.findIndex(item => item.customerId === customer.customerId) === index);
  const audienceCustomers = candidateCustomers.filter(customer => segmentIds.includes(customer.customerId));
  const searchText = search.trim().toLowerCase();
  const tableAudienceCustomers = searchText ? audienceCustomers.filter(customer => `${customer.name || ''} ${customer.customerId || ''} ${customer.phone || customer.Mobile || ''} ${customer.whatsapp || customer.WhatsApp || ''} ${customer.zone || customer.Zone || customer.area || customer.Area || ''} ${customer.package || customer.Package || ''}`.toLowerCase().includes(searchText)) : audienceCustomers;
  const maxAudienceCustomers = tableAudienceCustomers;
  const segmentPageSize = 100;
  const segmentPageCount = searchText ? 1 : Math.max(1, Math.ceil(maxAudienceCustomers.length / segmentPageSize));
  const visibleAudienceCustomers = searchText ? maxAudienceCustomers : maxAudienceCustomers.slice((segmentPage - 1) * segmentPageSize, segmentPage * segmentPageSize);
  const selectableAudienceCustomers = searchText ? tableAudienceCustomers : audienceCustomers;
  const selected = [...customers, ...remoteCustomers, ...pickedCustomers].filter((customer, index, list) => recipientIds.includes(customer.customerId) && list.findIndex(item => item.customerId === customer.customerId) === index);
  const recipientPageSize = 100;
  const recipientPageCount = Math.max(1, Math.ceil(selected.length / recipientPageSize));
  const visibleSelected = selected.slice((recipientPage - 1) * recipientPageSize, recipientPage * recipientPageSize);
  useEffect(() => {
    const term = search.trim();
    if (term.length < 2) { setRemoteCustomers([]); return undefined; }
    let active = true;
    const timer = window.setTimeout(async () => {
      setSearching(true);
      try { const pageSize = 200; const first = await loadCustomers({ page: 1, pageSize, search: term }); let allCustomers = first.customers || []; const pages = Array.from({ length: Math.max(0, (first.totalPages || 1) - 1) }, (_, index) => index + 2); for (let index = 0; index < pages.length; index += 10) { const batch = await Promise.all(pages.slice(index, index + 10).map(page => loadCustomers({ page, pageSize, search: term }))); allCustomers = allCustomers.concat(batch.flatMap(result => result.customers || [])); } if (active) setRemoteCustomers(allCustomers); }
      catch { if (active) setRemoteCustomers([]); }
      finally { if (active) setSearching(false); }
    }, 250);
    return () => { active = false; window.clearTimeout(timer); };
  }, [search]);
  const found = useMemo(() => {
    if (!search.trim() && form.audience !== 'Custom segment') return [];
    const merged = [...customers, ...remoteCustomers].filter((customer, index, list) => list.findIndex(item => item.customerId === customer.customerId) === index);
    const term = search.toLowerCase();
    const matching = merged.filter(c => (!term || `${c.name || ''} ${c.customerId || ''} ${c.phone || c.Mobile || ''} ${c.whatsapp || c.WhatsApp || ''} ${c.zone || c.Zone || c.area || c.Area || ''} ${c.package || c.Package || ''}`.toLowerCase().includes(term)));
    return term ? matching : matching.slice(0, form.audience === 'Custom segment' ? 50 : 6);
  }, [customers, remoteCustomers, ids, search, form.audience]);
  const toggle = (id, customer = null) => {
    const selectionMode = checkedIds.length !== ids.length;
    const selectedNow = recipientIds.includes(id);
    setIds(current => selectionMode ? (selectedNow ? checkedIds.filter(item => item !== id) : [...new Set([...checkedIds, id])]) : (selectedNow ? current.filter(item => item !== id) : [...new Set([...current, id])]));
    setPickedCustomers(current => selectedNow ? current.filter(item => item.customerId !== id) : customer && !current.some(item => item.customerId === id) ? [...current, customer] : current);
    setCheckedIds(current => selectedNow ? current.filter(item => item !== id) : [...new Set([...current, id])]);
  };
  const allSelected = audienceCustomers.length > 0 && audienceCustomers.every(customer => recipientIds.includes(customer.customerId));
  const removeChecked = () => {
    const removedIds = new Set(checkedIds);
    setIds(current => current.filter(id => !removedIds.has(id)));
    setPickedCustomers(current => current.filter(customer => !removedIds.has(customer.customerId)));
    setCheckedIds([]);
  };
  const showUsedMonths = form.audience.startsWith('Used Month:') || form.audience.startsWith('Used Year:');
  const toggleChannel = ch => setForm({ ...form, channels: form.channels.includes(ch) ? form.channels.filter(i => i !== ch) : [...form.channels, ch] });
  const chooseImage = e => { const f = e.target.files?.[0]; if (!f || f.size > 5 * 1024 * 1024) return; const r = new FileReader(); r.onload = x => setImage({ data: x.target.result, name: f.name }); r.readAsDataURL(f); };
  const build = status => {
    const retainedFailedRecipients = (campaign?.failedRecipients || []).filter(item => recipientIds.some(id => String(id) === String(item.customerId)));
    const hasSendHistory = campaign && ((Number(campaign.smsSent) || 0) + (Number(campaign.whatsappSent) || 0) + (Number(campaign.failed) || 0) > 0);
    const attemptedForRemainingRecipients = recipientIds.length * Math.max(form.channels.length, 1);
    const failedCount = campaign ? retainedFailedRecipients.length : 0;
    const savedStatus = hasSendHistory ? (failedCount > 0 && failedCount >= attemptedForRemainingRecipients ? 'Failed' : 'Completed') : status;
    return { ...campaign, id: campaign?.id || campaignId, campaignId, name: form.name, type: form.type, audience: form.audience, channels: form.channels, targetCustomerIds: recipientIds, recipients: recipientIds.length, failedRecipients: retainedFailedRecipients, smsSent: campaign?.smsSent || 0, whatsappSent: campaign?.whatsappSent || 0, delivered: campaign?.delivered || 0, failed: failedCount, clicked: campaign?.clicked || 0, formSubmitted: campaign?.formSubmitted || 0, tShirtClaimed: campaign?.tShirtClaimed || 0, status: savedStatus, created: campaign?.created || new Date().toISOString().slice(0, 10), message: form.message, imageData: image?.data || '' };
  };
  const ready = [!!(form.name && form.type && form.audience && recipientIds.length), !!(form.channels.length && form.message.trim()), true];
  const firstName = selected[0]?.name?.split(' ')[0] || 'Rahim';
  const preview = <div className="cm-phone"><small>Brisk Internet · Campaign preview</small><div className="cm-bubble">{image && <img src={image.data} alt="Attachment" />}{plainText(form.message).replace(NAME_TOKEN, firstName) || 'Your message appears here as you type.'}</div></div>;
  const requestClose = () => setCloseConfirmOpen(true);
  const resetAndClose = () => { setForm({ name: '', type: '', audience: '', channels: ['WhatsApp'], message: '' }); setIds([]); setSearch(''); setPickedCustomers([]); setCheckedIds([]); setImage(null); setSegmentMenu(null); setRewardMenu(false); setRecipientsOpen(false); setCloseConfirmOpen(false); close(); };
  const additionalRecipientIds = additionalRecipients.map(customer => customer.customerId);
  const toggleAdditionalRecipient = customer => setAdditionalRecipients(current => current.some(item => item.customerId === customer.customerId) ? current.filter(item => item.customerId !== customer.customerId) : [...current, customer]);
  const sendCampaign = () => start(build('Sending'), additionalRecipientIds);

  return <Modal label={campaign ? 'Edit Campaign' : 'New Campaign'}><form style={{ display: 'contents' }} onSubmit={e => { e.preventDefault(); save(build(campaign?.status || 'Draft')); }}>
    <div className="cm-mh"><b>{campaign ? 'Edit Campaign' : 'New Campaign'}</b><button type="button" className="cm-bt cm-x" aria-label="Close" onClick={requestClose}>✕</button></div>
    <div className="cm-steps">{STEPS.map((s, i) => <button type="button" key={s} aria-current={step === i ? 'step' : undefined} className={`cm-step ${step === i ? 'cm-on' : i < step ? 'cm-done' : ''}`} onClick={() => i < step && setStep(i)}>{i < step ? '✓ ' : `${i + 1}. `}{s}</button>)}</div>
    <div className="cm-mb">
      {step === 0 && <>
        <label className="cm-lab cm-campaign-name-row">Campaign name<input className="cm-in" name="name" value={form.name} onChange={set} placeholder="e.g. Eid package upgrade" />{campaign && <button type="button" className="cm-bt cm-add-recipients" onClick={() => { setAddRecipientSearch(''); setAddRecipientsOpen(true); }}>+ Add Recipients{additionalRecipients.length ? ` (${additionalRecipients.length})` : ''}</button>}</label>
        <div className="cm-audience-grid"><section className="cm-choice-section"><div className="cm-h3">What kind of campaign?</div><div className="cm-chips cm-single-row">{TYPES.map(x => <button type="button" key={x} className={`cm-bt cm-chip ${form.type === x ? 'cm-sel' : ''}`} onClick={() => setForm({ ...form, type: form.type === x ? '' : x })}>{x}</button>)}</div></section><section className="cm-choice-section"><div className="cm-h3">Who should receive it?</div><div className="cm-chips cm-single-row">{categories.map(a => <button type="button" key={a} className={`cm-bt cm-chip ${form.audience === a ? 'cm-sel' : ''}`} onClick={() => form.audience === a ? clearAudience() : pickAudience(a)}>{a}</button>)}{['Zone', 'Package', 'MBPS', 'Used Month', 'Used Year'].map(type => { const selectedValue = form.audience.startsWith(`${type}:`) ? `: ${form.audience.slice(type.length + 2)}` : ''; const selected = form.audience.startsWith(`${type}:`); return <button type="button" key={type} className={`cm-bt cm-chip ${selected ? 'cm-sel' : ''}`} onClick={() => selected ? clearAudience() : setSegmentMenu(segmentMenu === type ? null : type)}>{type}{selectedValue}</button>; })}</div>
        {segmentMenu && <div className="cm-segment-menu"><span>Select {segmentMenu.toLowerCase()}</span><div className="cm-chips cm-single-row">{(segmentMenu === 'Zone' ? filterOptions.zones : segmentMenu === 'Package' ? filterOptions.packages : segmentMenu === 'MBPS' ? mbpsOptions : segmentMenu === 'Used Month' ? filterOptions.usedMonths || [] : filterOptions.usedYears || []).map(value => { const audience = `${segmentMenu}: ${value}`; return <button type="button" key={value} className={`cm-bt cm-chip ${form.audience === audience ? 'cm-sel' : ''}`} onClick={() => pickAudience(audience)}>{value}</button>; })}</div>{!(segmentMenu === 'Zone' ? filterOptions.zones : segmentMenu === 'Package' ? filterOptions.packages : segmentMenu === 'MBPS' ? mbpsOptions : segmentMenu === 'Used Month' ? filterOptions.usedMonths || [] : filterOptions.usedYears || []).length && <small>No {segmentMenu.toLowerCase()} data available.</small>}</div>}</section></div>
        {segmentLoading && <div className="cm-hint">Loading all customers for this segment…</div>}
        {step === 0 && form.audience && !segmentLoading && <>
          <div className="cm-h3">{ids.length} customers selected</div>
          <input className="cm-in" style={{ marginTop: 0 }} value={search} onChange={e => { setSearch(e.target.value); setSegmentPage(1); }} onKeyDown={e => e.key === 'Enter' && e.preventDefault()} placeholder="Search name, customer ID, phone or WhatsApp…" aria-label="Search customer by name, customer ID, phone or WhatsApp" />
        {form.audience !== 'Custom segment' && found.length > 0 && <div className="cm-available"><div className="cm-h3">Matching customers</div><div className="cm-table"><div className={`cm-row cm-row-head ${showUsedMonths ? 'cm-duration' : ''}`}><span></span><span>Customer</span><span>Cust ID</span><span>Package</span>{showUsedMonths && <span>Used Months</span>}<span>Mobile</span><span>Zone</span><span></span></div>{found.map(c => { const selectedCustomer = ids.includes(c.customerId); return <div className={`cm-row ${showUsedMonths ? 'cm-duration' : ''}`} key={c.customerId}><span></span><span className="cm-customer-cell"><CustomerAvatar customer={c} /><b>{c.name}</b></span><span>{c.customerId || '—'}</span><span>{c.package || c.Package || '—'}</span>{showUsedMonths && <span>{calculatedUsedMonths(c)}</span>}<span>{c.phone || c.Mobile || '—'}</span><span>{c.zone || c.Zone || c.area || c.Area || '—'}</span><button type="button" className="cm-bt cm-ic" aria-label={`${selectedCustomer ? 'Remove' : 'Add'} ${c.name}`} onClick={() => { toggle(c.customerId, c); setSearch(''); }}>{selectedCustomer ? <Icon.Check size={15} /> : <Icon.Plus size={15} />}</button></div>; })}</div></div>}
          {form.audience === 'Custom segment' && !search && <div className="cm-hint">Showing available customer data. Search to find customers beyond the loaded page.</div>}
          {search && searching && <div className="cm-hint">Searching customers…</div>}
          {search && !searching && !found.length && <div className="cm-hint">No other customers match.</div>}
          {selected.length && !audienceCustomers.length ? <div className="cm-selected"><div className="cm-selected-actions"><label><input type="checkbox" checked={allSelected} onChange={() => setCheckedIds(allSelected ? [] : selected.map(customer => customer.customerId))} /> Select all</label><button type="button" className="cm-bt cm-remove" disabled={!checkedIds.length} onClick={removeChecked}>Remove selected</button></div><div className="cm-table"><div className={`cm-row cm-row-head ${showUsedMonths ? 'cm-duration' : ''}`}><span></span><span>Customer</span><span>Cust ID</span><span>Package</span>{showUsedMonths && <span>Used Months</span>}<span>Mobile</span><span>Zone</span><span></span></div>{selected.map(c => <div className={`cm-row ${showUsedMonths ? 'cm-duration' : ''}`} key={c.customerId}><input type="checkbox" checked={checkedIds.includes(c.customerId)} onChange={() => setCheckedIds(current => current.includes(c.customerId) ? current.filter(id => id !== c.customerId) : [...current, c.customerId])} aria-label={`Select ${c.name}`} /><span className="cm-customer-cell"><CustomerAvatar customer={c} /><b>{c.name}</b></span><span>{c.customerId || '—'}</span><span>{c.package || c.Package || '—'}</span>{showUsedMonths && <span>{calculatedUsedMonths(c)}</span>}<span>{c.phone || c.Mobile || '—'}</span><span>{c.zone || c.Zone || c.area || c.Area || '—'}</span><button type="button" className="cm-bt cm-ic" aria-label={`Remove ${c.name}`} onClick={() => toggle(c.customerId)}>✕</button></div>)}</div></div> : audienceCustomers.length ? null : <div className="cm-note">No customers match this group. Add people by name above.</div>}</>}
      </>}
      {step === 0 && form.audience && !segmentLoading && !tableAudienceCustomers.length && searchText && <div className="cm-hint">No customers match your search.</div>}
      {step === 0 && form.audience && tableAudienceCustomers.length > 0 && <div className="cm-selected cm-audience-table"><div className="cm-selected-actions"><label><input type="checkbox" checked={allSelected} onChange={() => { const nextIds = selectableAudienceCustomers.map(customer => customer.customerId); if (allSelected) { setIds([]); setCheckedIds([]); } else { setIds(nextIds); setCheckedIds(nextIds); } }} /> Select all customers</label><span className="cm-note">{recipientIds.length} customer{recipientIds.length === 1 ? '' : 's'} selected · Showing {maxAudienceCustomers.length} of {audienceCustomers.length}</span></div><div className="cm-table"><div className={`cm-row cm-row-head ${showUsedMonths ? 'cm-duration' : ''}`}><span></span><span>Customer</span><span>Cust ID</span><span>Package</span>{showUsedMonths && <span>Used Months</span>}<span>Mobile</span><span>Zone</span></div>{visibleAudienceCustomers.map(c => <div className={`cm-row ${showUsedMonths ? 'cm-duration' : ''}`} key={c.customerId}><input type="checkbox" checked={recipientIds.includes(c.customerId)} onChange={() => toggle(c.customerId, c)} aria-label={`Select ${c.name}`} /><span className="cm-customer-cell"><CustomerAvatar customer={c} /><b>{c.name}</b></span><span>{c.customerId || '—'}</span><span>{c.package || c.Package || '—'}</span>{showUsedMonths && <span>{calculatedUsedMonths(c)}</span>}<span>{c.phone || c.Mobile || '—'}</span><span>{c.zone || c.Zone || c.area || c.Area || '—'}</span></div>)}</div>{segmentPageCount > 1 && <div className="cm-segment-pagination"><button type="button" className="cm-bt" disabled={segmentPage === 1} onClick={() => setSegmentPage(page => page - 1)}>Previous</button><span>Page {segmentPage} of {segmentPageCount}</span><button type="button" className="cm-bt" disabled={segmentPage === segmentPageCount} onClick={() => setSegmentPage(page => page + 1)}>Next</button></div>}</div>}
      {step === 1 && <div className="cm-split"><div>
        <div className="cm-chips" style={{ marginBottom: 16 }}>{['WhatsApp', 'SMS'].map(ch => <button type="button" key={ch} aria-pressed={form.channels.includes(ch)} className={`cm-bt cm-chip cm-channel-${ch.toLowerCase()} ${form.channels.includes(ch) ? 'cm-on' : ''}`} onClick={() => toggleChannel(ch)}>{ch}</button>)}</div>
        <label className="cm-lab">Message<textarea className="cm-in" name="message" value={form.message} onChange={set} placeholder="Hi {{customer_name}}, thank you for being with Brisk Internet…" /></label>
        <div className="cm-reward-picker"><button type="button" className="cm-bt" style={{ marginTop: 8 }} onClick={() => { setRewardSearch(''); setRewardMenu(true); }}>Reward Campaign Url <Icon.ChevronDown size={15} /></button>{rewardMenu && <div className="cm-reward-scrim" role="presentation" onClick={() => setRewardMenu(false)}><div className="cm-reward-modal" role="dialog" aria-modal="true" aria-label="Reward Campaign Url" onClick={event => event.stopPropagation()}><div className="cm-reward-modal-head"><div><b>Reward Campaign Url</b><span>Select a reward campaign to insert its URL.</span></div><button type="button" className="cm-bt cm-x" aria-label="Close Reward Campaign Url" onClick={() => setRewardMenu(false)}><Icon.X size={18} /></button></div><div className="cm-reward-search"><Icon.Search size={16} /><input value={rewardSearch} onChange={event => setRewardSearch(event.target.value)} autoFocus aria-label="Search reward campaigns" placeholder="Search reward campaigns" /></div><div className="cm-reward-results">{visibleRewards.length ? visibleRewards.map(reward => { const url = `${window.location.origin}/reward/?rewardId=${encodeURIComponent(reward.rewardId)}&campaignId=${encodeURIComponent(campaignId)}`; return <button type="button" className="cm-reward-option" key={reward.id || reward.rewardId} onClick={() => { setForm(current => ({ ...current, message: `${current.message}${current.message ? '\n' : ''}${url}` })); setRewardMenu(false); }}><span>{reward.name || 'Reward campaign'}</span><small>{url}</small></button>; }) : <div className="cm-reward-empty">{rewardCampaigns.length ? 'No reward campaigns match your search.' : 'No reward campaign URLs available.'}</div>}</div></div></div>}</div>
        <div className="cm-h3">Image (optional)</div>
        {image ? <div className="cm-att"><img src={image.data} alt="" /><span>{image.name}</span><button type="button" className="cm-bt cm-ic" aria-label="Remove image" onClick={() => setImage(null)}>✕</button></div>
          : <label className="cm-bt" style={{ cursor: 'pointer' }}>Attach image<input hidden type="file" accept="image/jpeg,image/png,image/webp" onChange={chooseImage} /></label>}
        <div className="cm-hint">JPG, PNG or WebP, up to 5 MB.</div>
        {form.channels.includes('SMS') && <div className="cm-note">SMS messages use the server-configured bulk SMS provider and are sent in controlled batches.</div>}</div>{preview}</div>}
      {step === 2 && <div className="cm-split"><div>
        <div className="cm-kv"><div><span>Campaign</span><b>{form.name}</b></div><div><span>Type</span><b>{form.type}</b></div><div><span>Audience</span><b>{form.audience}</b></div><div><span>Recipients</span><b>{ids.length.toLocaleString()} customers</b></div><div><span>Channels</span><b>{form.channels.join(', ') || '—'}</b></div></div><div className="cm-review-actions"><button type="button" className="cm-bt cm-review-recipients" onClick={() => { setRecipientPage(1); setRecipientsOpen(true); }}><Icon.Users size={16} /> View Recipients</button>{campaign && additionalRecipients.length > 0 && <button type="button" className="cm-bt cm-review-added" onClick={() => setAddedRecipientsOpen(true)}><Icon.UserPlus size={16} /> View Added Recipients ({additionalRecipients.length})</button>}</div>
        <div className="cm-note">WhatsApp opt-in and approved template rules still apply. Messages go out right away and can't be recalled.</div></div>{preview}</div>}
      {recipientsOpen && <div className="cm-recipient-scrim" role="presentation" onClick={() => setRecipientsOpen(false)}><div className="cm-recipient-modal" role="dialog" aria-modal="true" aria-label="Campaign recipients" onClick={event => event.stopPropagation()}><div className="cm-recipient-head"><div><b>Campaign Recipients</b><span>{selected.length.toLocaleString()} customers selected</span></div><button type="button" className="cm-bt cm-x" aria-label="Close recipients" onClick={() => setRecipientsOpen(false)}><Icon.X size={18} /></button></div><div className="cm-recipient-body">{selected.length ? <RecipientTable customers={selected} showUsedMonths={showUsedMonths} /> : <div className="cm-note">No recipients selected.</div>}</div></div></div>}
      {recipientsOpen && <div className="cm-recipient-scrim" role="presentation" onClick={() => setRecipientsOpen(false)}><div className="cm-recipient-modal" role="dialog" aria-modal="true" aria-label="Campaign recipients" onClick={event => event.stopPropagation()}><div className="cm-recipient-head"><div><b>Campaign Recipients</b><span>{selected.length.toLocaleString()} customers selected</span></div><button type="button" className="cm-bt cm-x" aria-label="Close recipients" onClick={() => setRecipientsOpen(false)}><Icon.X size={18} /></button></div><div className="cm-recipient-body">{selected.length ? <RecipientTable customers={visibleSelected} showUsedMonths={showUsedMonths} /> : <div className="cm-note">No recipients selected.</div>}{selected.length > recipientPageSize && <div className="cm-segment-pagination"><button type="button" className="cm-bt" disabled={recipientPage === 1} onClick={() => setRecipientPage(page => page - 1)}>Previous</button><span>Page {recipientPage} of {recipientPageCount}</span><button type="button" className="cm-bt" disabled={recipientPage === recipientPageCount} onClick={() => setRecipientPage(page => page + 1)}>Next</button></div>}</div></div></div>}
      {addedRecipientsOpen && <div className="cm-recipient-scrim" role="presentation" onClick={() => setAddedRecipientsOpen(false)}><div className="cm-recipient-modal" role="dialog" aria-modal="true" aria-label="Added campaign recipients" onClick={event => event.stopPropagation()}><div className="cm-recipient-head"><div><b>Added Campaign Recipients</b><span>{additionalRecipients.length.toLocaleString()} new customers selected</span></div><button type="button" className="cm-bt cm-x" aria-label="Close added recipients" onClick={() => setAddedRecipientsOpen(false)}><Icon.X size={18} /></button></div><div className="cm-recipient-body"><RecipientTable customers={additionalRecipients} showUsedMonths={showUsedMonths} /></div></div></div>}
    </div>
    <div className="cm-mf">
      <button type="button" className={`cm-bt ${step ? 'cm-back' : ''}`} onClick={() => step ? setStep(step - 1) : requestClose()}>{step ? 'Back' : 'Cancel'}</button><span className="cm-sp" />
      <button type="submit" className="cm-bt cm-save-draft" disabled={!form.name}>{campaign ? 'Save changes' : 'Save draft'}</button>
      {step < 2 ? <button type="button" className="cm-bt cm-p" disabled={!ready[step]} onClick={() => setStep(step + 1)}>Continue</button>
        : <button type="button" className="cm-bt cm-w" disabled={!ready[0] || !ready[1]} onClick={sendCampaign}>{campaign && additionalRecipientIds.length ? `Send to ${additionalRecipientIds.length} added customers` : `Send to ${ids.length} customers`}</button>}</div>
    {addRecipientsOpen && <div className="cm-add-recipient-scrim" role="presentation"><div className="cm-add-recipient-modal" role="dialog" aria-modal="true" aria-labelledby="add-recipients-title"><div className="cm-add-recipient-head"><div><b id="add-recipients-title">Add Recipients</b><span>Search and select customers to receive this campaign.</span></div><button type="button" className="cm-bt cm-x" aria-label="Close Add Recipients" onClick={() => setAddRecipientsOpen(false)}>✕</button></div><div className="cm-add-recipient-body">{additionalRecipients.length > 0 && <div className="cm-add-recipient-selected"><div className="cm-h3">Added Recipients</div><div className="cm-table cm-add-recipient-table"><div className="cm-row cm-row-head"><span></span><span>Customer</span><span>Cust ID</span><span>Mobile</span><span>Zone</span></div>{additionalRecipients.map(customer => <div className="cm-row" key={customer.customerId}><button type="button" className="cm-bt cm-ic cm-add-recipient-remove" aria-label={`Remove ${customer.name}`} onClick={() => toggleAdditionalRecipient(customer)}>✕</button><span className="cm-customer-cell"><CustomerAvatar customer={customer} /><b>{customer.name || '—'}</b></span><span>{customer.customerId || '—'}</span><span>{customer.phone || customer.Mobile || '—'}</span><span>{customer.zone || customer.Zone || customer.area || customer.Area || '—'}</span></div>)}</div></div>}<input className="cm-in" autoFocus value={addRecipientSearch} onChange={event => setAddRecipientSearch(event.target.value)} placeholder="Search name, customer ID, phone or WhatsApp…" aria-label="Search additional customers" />{addRecipientLoading && <div className="cm-hint">Searching customers…</div>}{!addRecipientLoading && addRecipientSearch.trim().length < 2 && <div className="cm-hint">Type at least 2 characters to search all customers.</div>}{!addRecipientLoading && addRecipientSearch.trim().length >= 2 && !addRecipientCustomers.length && <div className="cm-hint">No customers found.</div>}{addRecipientCustomers.length > 0 && <div className="cm-table cm-add-recipient-table"><div className="cm-row cm-row-head"><span></span><span>Customer</span><span>Cust ID</span><span>Mobile</span><span>Zone</span></div>{addRecipientCustomers.filter(customer => !ids.includes(customer.customerId)).map(customer => { const selectedCustomer = additionalRecipientIds.includes(customer.customerId); return <div className="cm-row" key={customer.customerId}><input type="checkbox" checked={selectedCustomer} onChange={() => toggleAdditionalRecipient(customer)} aria-label={`Add ${customer.name}`} /><span className="cm-customer-cell"><CustomerAvatar customer={customer} /><b>{customer.name || '—'}</b></span><span>{customer.customerId || '—'}</span><span>{customer.phone || customer.Mobile || '—'}</span><span>{customer.zone || customer.Zone || customer.area || customer.Area || '—'}</span></div>; })}</div>}</div><div className="cm-add-recipient-footer"><span className="cm-note">{additionalRecipients.length} additional customer{additionalRecipients.length === 1 ? '' : 's'} selected</span><button type="button" className="cm-bt cm-add-recipients" onClick={() => setAddRecipientsOpen(false)}>Done</button></div></div></div>}
    {closeConfirmOpen && <div className="cm-close-confirm-scrim" role="presentation"><div className="cm-close-confirm" role="alertdialog" aria-modal="true" aria-labelledby="campaign-close-title"><div className="cm-close-confirm-icon">!</div><h2 id="campaign-close-title">Close campaign builder?</h2><p>Your current campaign details and selected recipients will be cleared.</p><div className="cm-close-confirm-actions"><button type="button" className="cm-bt" onClick={() => setCloseConfirmOpen(false)}>Continue editing</button><button type="button" className="cm-bt cm-danger" onClick={resetAndClose}>Close and clear</button></div></div></div>}
  </form></Modal>;
}

function CampaignDetails({ campaign: c, customers = [], close, edit, send, remove }) {
  const [failedOpen, setFailedOpen] = useState(false);
  const [failedPage, setFailedPage] = useState(1);
  const storedFailedCustomers = Array.isArray(c.failedRecipients) ? c.failedRecipients : [];
  const selectedIds = new Set((c.targetCustomerIds || []).map(String));
  const invalidPhoneCustomers = customers.filter(customer => {
    if (!selectedIds.has(String(customer.customerId))) return false;
    const digits = String(customer.phone || customer.Mobile || customer.whatsapp || '').replace(/\D/g, '');
    return digits.length < 10 || digits.length > 15;
  }).slice(0, Number(c.failed) || undefined).map(customer => ({ customerId: customer.customerId, name: customer.name || customer.Name, phone: customer.phone || customer.Mobile || customer.whatsapp, channel: (c.channels || []).join(' / ') || 'Message', reason: 'Invalid phone number format' }));
  const allRecipientsFailed = c.status === 'Failed' && selectedIds.size > 0 && Number(c.failed) >= selectedIds.size * Math.max((c.channels || []).length, 1);
  const storedFailedIds = new Set(storedFailedCustomers.map(item => String(item.customerId)));
  const inferredStoppedCustomers = allRecipientsFailed ? customers.filter(customer => selectedIds.has(String(customer.customerId)) && !storedFailedIds.has(String(customer.customerId))).map(customer => ({ customerId: customer.customerId, name: customer.name || customer.Name, phone: customer.phone || customer.Mobile || customer.whatsapp || '—', channel: (c.channels || []).join(' / ') || 'Message', reason: 'Message could not be sent because sending stopped before delivery.' })) : [];
  const failedCustomers = storedFailedCustomers.length ? [...storedFailedCustomers, ...inferredStoppedCustomers] : invalidPhoneCustomers;
  const failedPageSize = 10;
  const failedPageCount = Math.max(1, Math.ceil(failedCustomers.length / failedPageSize));
  const visibleFailedCustomers = failedCustomers.slice((failedPage - 1) * failedPageSize, failedPage * failedPageSize);
  const rows = [['Target customers', c.recipients], ['Messages sent', (Number(c.whatsappSent) || 0) + (Number(c.smsSent) || 0)], ['Messages not sent', c.failed], ['Delivered', c.delivered], ['Link clicks', linkClickCount(c)], ['Forms submitted', formSubmittedCount(c)]];
  return <><Modal wide label={c.name} onDismiss={close}>
    <div className="cm-mh"><div><b>{c.name}</b><span className="cm-sub">{c.id} · {c.audience} · {(c.channels || []).join(', ')}</span></div><button className="cm-bt cm-x" aria-label="Close" onClick={close}>✕</button></div>
    <div className="cm-mb"><Pill s={c.status} /><div className="cm-g4 cm-g3">{rows.map(([k, v]) => <div className={`cm-c ${k === 'Messages not sent' ? 'cm-failed-stat' : ''}`} key={k}><span>{k}</span><b>{num(v)}</b>{k === 'Messages not sent' && Number(c.failed) > 0 && <button type="button" className="cm-bt cm-failed-customers-button" onClick={() => { setFailedPage(1); setFailedOpen(true); }}>View failed</button>}</div>)}</div>
      <div className="cm-h3">Message</div><div className="cm-bubble" style={{ background: '#f6f7f9' }}>{c.imageData && <img src={c.imageData} alt="" />}{plainText(c.message) || '—'}</div></div>
    <div className="cm-mf"><button className="cm-bt cm-danger" onClick={remove}>Delete</button><span className="cm-sp" /><button className="cm-bt cm-edit" onClick={edit}>Edit</button><button className="cm-bt cm-w" onClick={send}>{c.status === 'Completed' ? 'Send again' : 'Send campaign'}</button></div>
  </Modal>{failedOpen && <div className="cm-failed-scrim" role="presentation" onClick={() => setFailedOpen(false)}><div className="cm-failed-modal" role="dialog" aria-modal="true" aria-label="Failed customers" onClick={event => event.stopPropagation()}><div className="cm-failed-head"><div><b>Failed Customers</b><span>{failedCustomers.length || num(c.failed)} message attempts were not sent.</span></div><button type="button" className="cm-bt cm-x" onClick={() => setFailedOpen(false)} aria-label="Close failed customers">✕</button></div><div className="cm-failed-body">{failedCustomers.length ? (<><div className="cm-failed-table-scroll"><table><thead><tr><th>Customer name</th><th>Phone number</th><th>Channel</th><th>Reason</th></tr></thead><tbody>{visibleFailedCustomers.map((customer, index) => <tr key={customer.customerId + '-' + customer.channel + '-' + index}><td>{customer.name || '—'}</td><td>{customer.phone || '—'}</td><td>{customer.channel || '—'}</td><td>{customer.reason || 'Invalid phone number format'}</td></tr>)}</tbody></table></div>{failedPageCount > 1 && <div className="cm-failed-pagination"><button type="button" className="cm-bt" disabled={failedPage === 1} onClick={() => setFailedPage(page => page - 1)}>Previous</button><span>Page {failedPage} of {failedPageCount}</span><button type="button" className="cm-bt" disabled={failedPage === failedPageCount} onClick={() => setFailedPage(page => page + 1)}>Next</button></div>}</>) : <div className="cm-note">No invalid phone numbers could be identified from the currently loaded customer data. New campaign sends will save the exact failed customer and failure reason.</div>}</div></div></div>}</>;
}

function CampaignDeleteConfirm({ campaign, cancel, confirm }) {
  return <div className="cm-delete-confirm-scrim" role="presentation"><div className="cm-delete-confirm" role="alertdialog" aria-modal="true" aria-labelledby="campaign-delete-title"><div className="cm-close-confirm-icon cm-delete-icon">!</div><h2 id="campaign-delete-title">Delete campaign?</h2><p>Are you sure you want to delete “{campaign.name}”? This action cannot be undone.</p><div className="cm-close-confirm-actions"><button type="button" className="cm-bt" onClick={cancel}>Cancel</button><button type="button" className="cm-bt cm-danger" onClick={confirm}>Delete campaign</button></div></div></div>;
}
