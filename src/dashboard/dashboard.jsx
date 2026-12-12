import React, { useEffect, useMemo, useState } from 'react';
import * as Icon from 'lucide-react';
import { loadCustomers } from '../customer/customerService';
import { loadCampaigns } from '../campaign/campaignService';
import { loadDeliveries } from '../delivery/deliveryService';
import { loadRewardClaims } from '../reward/rewardService';
import './dashboard.css';

const CLAIM_STATUSES = ['Pending', 'Verified', 'Assigned', 'Out for delivery', 'Delivered', 'Rejected'];
const number = value => Number(value) || 0;
const customerValue = (customer, modern, legacy) => customer?.[modern] ?? customer?.[legacy];
const packageSpeed = customer => number(String(customerValue(customer, 'package', 'Package') || '').replace(/[^0-9]/g, ''));
const usedMonths = customer => number(customerValue(customer, 'usedMonths', 'Used Months'));
const formatNumber = value => number(value).toLocaleString('en-US');
const formatDate = value => value ? new Date(value).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '—';

export function Kpi({ icon: I, label, value, trend, color = 'blue', trendLabel = 'vs last month' }) {
  return <div className="kpi"><div className={'kpi-icon ' + color}><I size={18} /></div><div className="kpi-label">{label}</div><strong>{value}</strong><span className="trend">{trend ? `↗  ${trend}` : '—'} <small>{trendLabel}</small></span></div>;
}

function getSegments(customers) {
  const segments = { Premium: 0, '5+ Years': 0, '3+ Years': 0, Regular: 0 };
  customers.forEach(customer => {
    const months = usedMonths(customer);
    if (packageSpeed(customer) >= 500) segments.Premium += 1;
    else if (months >= 60) segments['5+ Years'] += 1;
    else if (months >= 36) segments['3+ Years'] += 1;
    else segments.Regular += 1;
  });
  const total = customers.length || 1;
  return Object.entries(segments).map(([name, count]) => ({ name, value: Math.round(count / total * 100), count }));
}

function getGrowth(customers) {
  const now = new Date();
  const months = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth() - 5 + index, 1);
    return { label: date.toLocaleDateString('en-US', { month: 'short' }), month: date.getMonth(), year: date.getFullYear(), count: 0 };
  });
  customers.forEach(customer => {
    const created = new Date(customerValue(customer, 'created', 'Created') || customerValue(customer, 'connectionStartDate', 'connectionStartDate'));
    const match = months.find(item => item.month === created.getMonth() && item.year === created.getFullYear());
    if (match) match.count += 1;
  });
  return months;
}

function getActivity(campaigns, deliveries, claims) {
  const items = [
    ...campaigns.filter(campaign => campaign.created || campaign.createdAt).map(campaign => ({ text: `${campaign.name || 'Campaign'} ${campaign.status === 'Completed' ? 'completed' : 'updated'}`, date: campaign.updatedAt || campaign.createdAt || campaign.created, IconComponent: Icon.Send, color: 'a0' })),
    ...deliveries.map(delivery => ({ text: `${delivery.customerName || 'Customer'} delivery ${String(delivery.status || '').replaceAll('_', ' ')}`, date: delivery.updatedAt || delivery.createdAt, IconComponent: Icon.PackageCheck, color: 'a1' })),
    ...claims.map(claim => ({ text: `${claim.customerName || 'Customer'} claim ${String(claim.status || '').toLowerCase()}`, date: claim.updatedAt || claim.createdAt || claim.claimDate, IconComponent: Icon.Gift, color: 'a2' }))
  ];
  return items.filter(item => item.text).sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0)).slice(0, 4);
}

export function Dashboard({ go, notify }) {
  const [data, setData] = useState({ customers: [], totalCustomers: 0, activeCustomers: 0, campaigns: [], deliveries: [], claims: [], claimTotals: {} });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const refresh = async () => {
    setLoading(true);
    setError('');
    try {
      const optional = promise => promise.catch(() => null);
      const claimRequests = CLAIM_STATUSES.map(status => optional(loadRewardClaims({ status, page: 1, pageSize: 1 })));
      const [customerResult, activeResult, campaigns, deliveries, claimsResult, ...statusResults] = await Promise.all([
        loadCustomers({ page: 1, pageSize: 200 }),
        loadCustomers({ page: 1, pageSize: 1, status: 'Active' }),
        optional(loadCampaigns()),
        optional(loadDeliveries()),
        optional(loadRewardClaims({ page: 1, pageSize: 100 })),
        ...claimRequests
      ]);
      setData({ customers: customerResult.customers || [], totalCustomers: customerResult.total || 0, activeCustomers: activeResult.total || 0, campaigns: campaigns || [], deliveries: deliveries || [], claims: claimsResult?.claims || [], claimTotals: Object.fromEntries(CLAIM_STATUSES.map((status, index) => [status, statusResults[index]?.meta?.total || 0])) });
    } catch (loadError) {
      setError(loadError.message || 'Dashboard data could not be loaded.');
      notify?.(loadError.message || 'Dashboard data could not be loaded.');
    } finally { setLoading(false); }
  };

  useEffect(() => { refresh(); }, []);
  const segments = useMemo(() => getSegments(data.customers), [data.customers]);
  const growth = useMemo(() => getGrowth(data.customers), [data.customers]);
  const activities = useMemo(() => getActivity(data.campaigns, data.deliveries, data.claims), [data.campaigns, data.deliveries, data.claims]);
  const sentMessages = useMemo(() => data.campaigns.reduce((total, campaign) => total + number(campaign.whatsappSent) + number(campaign.smsSent), 0), [data.campaigns]);
  const deliveryCounts = useMemo(() => data.deliveries.reduce((counts, delivery) => { const status = String(delivery.status || '').toLowerCase(); if (status === 'delivered') counts.Delivered += 1; else if (['out_for_delivery', 'otp_sent', 'verified'].includes(status)) counts['Out for delivery'] += 1; else if (status === 'assigned') counts.Assigned += 1; else counts.Pending += 1; return counts; }, { Delivered: 0, 'Out for delivery': 0, Assigned: 0, Pending: 0 }), [data.deliveries]);
  const deliveryTotal = data.deliveries.length || 1;
  const campaignRows = data.campaigns.slice(0, 4).map(campaign => ({ label: campaign.name || 'Campaign', sent: number(campaign.recipients || campaign.whatsappSent || campaign.smsSent), delivered: number(campaign.delivered), clicked: number(campaign.clicked) }));
  const maxCampaignValue = Math.max(1, ...campaignRows.map(row => row.sent));
  const maxGrowth = Math.max(1, ...growth.map(item => item.count));

  return <>
    <div className="dashboard-toolbar"><span>{loading ? 'Refreshing dashboard data…' : 'Live data from Brisk services'}</span><button className="filter" onClick={refresh} disabled={loading}><Icon.RefreshCw size={14} /> Refresh</button></div>
    {error && <div className="dashboard-error"><Icon.AlertCircle size={15} />{error}</div>}
    <div className="kpis dashboard-kpis"><Kpi icon={Icon.Users} label="Total Customers" value={loading ? '—' : formatNumber(data.totalCustomers)} trend="Live" trendLabel="from API" /><Kpi icon={Icon.UserCheck} label="Active Customers" value={loading ? '—' : formatNumber(data.activeCustomers)} trend="Live" trendLabel="from API" color="green" /><Kpi icon={Icon.Send} label="Messages Sent" value={loading ? '—' : formatNumber(sentMessages)} trend="Live" trendLabel="from API" color="purple" /><Kpi icon={Icon.Truck} label="Pending Deliveries" value={loading ? '—' : formatNumber(deliveryCounts.Pending)} trend="Live" trendLabel="from API" color="orange" /></div>
    <div className="grid two">
      <section className="panel chart-panel"><div className="panel-head"><div><h2>Customer growth</h2><p>Customers created over the last 6 months</p></div><span className="dashboard-source">API</span></div><div className="chart"><div className="yaxis"><span>{formatNumber(Math.max(...growth.map(item => item.count), 0))}</span><span>{formatNumber(Math.round(Math.max(...growth.map(item => item.count), 0) * .75))}</span><span>{formatNumber(Math.round(Math.max(...growth.map(item => item.count), 0) * .5))}</span><span>0</span></div><div className="growth-bars">{growth.map(item => <div className="growth-column" key={`${item.year}-${item.month}`}><span style={{ height: `${item.count ? Math.max(4, item.count / maxGrowth * 100) : 2}%` }} title={`${item.label}: ${item.count}`} /><small>{item.label}</small></div>)}</div></div></section>
      <section className="panel"><div className="panel-head"><div><h2>Campaign performance</h2><p>Engagement across active campaigns</p></div><button className="link" onClick={() => go('Campaigns')}>View all <Icon.ArrowUpRight size={14} /></button></div><div className="bars"><div className="legend"><span><i className="sent" /> Sent</span><span><i className="delivered" /> Delivered</span><span><i className="clicked" /> Clicked</span></div>{campaignRows.length ? campaignRows.map(row => <div className="bar-row" key={row.label}><b title={row.label}>{row.label.slice(0, 8)}</b><div className="bar"><i style={{ width: `${row.sent / maxCampaignValue * 100}%` }} /><i style={{ width: `${row.delivered / maxCampaignValue * 100}%` }} /><i style={{ width: `${row.clicked / maxCampaignValue * 100}%` }} /></div><span>{formatNumber(row.sent)}</span></div>) : <div className="dashboard-empty">No campaign data yet.</div>}</div></section>
    </div>
    <div className="grid three">
      <section className="panel"><div className="panel-head"><div><h2>Customer segments</h2><p>{formatNumber(data.totalCustomers)} customers</p></div><button className="link" onClick={() => go('Customers')}>Explore</button></div><div className="donut-wrap"><div className="donut"><div><strong>{loading ? '—' : formatNumber(data.totalCustomers)}</strong><small>customers</small></div></div><div className="segment-list">{segments.map((segment, index) => <span key={segment.name}><i className={`dot ${['blue', 'purple', 'orange', 'green'][index]}`} />{segment.name} <b>{segment.value}%</b></span>)}</div></div></section>
      <section className="panel"><div className="panel-head"><div><h2>T-shirt delivery</h2><p>Live delivery pipeline</p></div><button className="link" onClick={() => go('Delivery')}>Manage</button></div><div className="progress-ring"><div className="ring" style={{ background: `conic-gradient(#27b994 0 ${deliveryCounts.Delivered / deliveryTotal * 100}%, #edf2f1 ${deliveryCounts.Delivered / deliveryTotal * 100}%)` }}><strong>{Math.round(deliveryCounts.Delivered / deliveryTotal * 100)}%</strong><small>delivered</small></div><div className="delivery-stats"><span>Claimed <b>{formatNumber(data.claimTotals.Delivered || 0)}</b></span><span>Assigned <b>{formatNumber(deliveryCounts.Assigned)}</b></span><span>Out for delivery <b>{formatNumber(deliveryCounts['Out for delivery'])}</b></span></div></div></section>
      <section className="panel activity"><div className="panel-head"><div><h2>Recent activity</h2><p>Latest updates from API</p></div><button className="more" onClick={refresh}><Icon.RefreshCw size={16} /></button></div>{activities.length ? activities.map(item => <div className="activity-row" key={`${item.text}-${item.date}`}><span className={`activity-icon ${item.color}`}><item.IconComponent size={13} /></span><div><b>{item.text}</b><small>{formatDate(item.date)}</small></div></div>) : <div className="dashboard-empty">No recent activity yet.</div>}</section>
    </div>
  </>;
}
