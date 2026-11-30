import React, { useEffect, useState } from 'react';
import * as Icon from 'lucide-react';
import { findRewardCustomer, loadActiveReward, submitRewardClaim } from './rewardService';
import './rewardclaim.css';

const DEFAULT_SIZES = ['S', 'M', 'L', 'XL'];

export default function RewardClaim() {
  const rewardParams = new URLSearchParams(window.location.search);
  const rewardId = rewardParams.get('rewardId');
  const campaignId = rewardParams.get('campaignId');
  const [reward, setReward] = useState(null), [form, setForm] = useState({ customerId: '', name: '', email: '', phone: '', size: '', address: '' }), [autoEmail, setAutoEmail] = useState(''), [autoPhone, setAutoPhone] = useState('');
  const [done, setDone] = useState(null), [error, setError] = useState(''), [loading, setLoading] = useState(false), [lookupLoading, setLookupLoading] = useState(false), [customerFound, setCustomerFound] = useState(false);

  useEffect(() => { loadActiveReward(rewardId).then(setReward).catch(e => setError(e.message)); }, [rewardId]);
  const set = event => setForm({ ...form, [event.target.name]: event.target.value });
  const lookup = async () => {
    if (!form.customerId.trim()) return;
    setLookupLoading(true); setError(''); setCustomerFound(false);
    try { const customer = await findRewardCustomer(form.customerId); setForm(current => ({ ...current, customerId: customer.customerId, name: customer.name, email: '', phone: '' })); setAutoEmail(customer.email || ''); setAutoPhone(customer.phone || ''); setCustomerFound(true); }
    catch (e) { setForm(current => ({ ...current, name: '', email: '', phone: '' })); setAutoEmail(''); setAutoPhone(''); setError(e.message); }
    finally { setLookupLoading(false); }
  };
  const submit = async event => { event.preventDefault(); setLoading(true); setError(''); try { setDone(await submitRewardClaim({ 'Cust ID': form.customerId, Name: form.name, Email: autoEmail, Mobile: autoPhone, 'Optional Email': form.email, 'Optional Mobile': form.phone, Address: form.address, size: form.size, rewardId: reward.rewardId, campaignId })); } catch (e) { setError(e.message); } finally { setLoading(false); } };

  if (done) return <div className="rc"><div className="rc-done"><div className="rc-glow rc-g1" /><div className="rc-glow rc-g2" /><div className="rc-card" role="status">
    <div className="rc-check"><Icon.Check size={32} /></div><h1>You're all set!</h1><p className="rc-sub">Your T-shirt request has been submitted successfully.</p>
    <span className="rc-ref">Claim reference: {done.claimId}</span>
    <div className="rc-sum"><div><span>Name</span><b>{form.name}</b></div><div><span>Size</span><b>{form.size}</b></div><div><span>Delivery to</span><b>{form.address}</b></div></div>
    <p className="rc-note">Keep your claim reference for your records.</p></div></div></div>;

  const step = n => { const state = [customerFound ? 'd' : 'a', customerFound ? (form.size ? 'd' : 'a') : '', form.size ? (form.address ? 'd' : 'a') : ''][n]; return `rc-n ${state}`; };
  const mark = n => [customerFound, !!form.size, !!(form.size && form.address)][n] ? <Icon.Check size={16} /> : n + 1;
  const shirtLabel = reward?.name?.replace(' Customer Appreciation', '').toUpperCase() || 'T-SHIRT';

  return <div className="rc">
    <section className="rc-hero"><div className="rc-glow rc-g1" /><div className="rc-glow rc-g2" />
      <div className="rc-brand">Brisk Systems</div>
      <div className="rc-heroin"><span className="rc-tag">Customer appreciation reward</span>
        <div className="rc-shw"><div className="rc-shirt"><b>BRISK</b><span>{shirtLabel}</span></div></div>
        <h1>Congratulations!</h1>
        <p className="rc-intro">{reward?.description || 'You have been selected for an exclusive Brisk reward.'}</p>
        {['Find your account', 'Pick your size', 'Add your delivery address'].map((t, i) => <div className="rc-step" key={t}><span className={step(i)}>{mark(i)}</span>{t}</div>)}</div></section>
    <main className="rc-main"><form className="rc-card" onSubmit={submit}>
      <h2>Claim your T-shirt</h2><p>It takes less than a minute.</p>
      {error && <div className="rc-err" role="alert"><Icon.AlertCircle size={16} />{error}</div>}
      <label className="rc-lb">Customer ID<div className="rc-look"><input className="rc-in" name="customerId" value={form.customerId} onChange={set} onBlur={lookup} autoComplete="off" required /><button type="button" className="rc-find" onClick={lookup} disabled={lookupLoading}>{lookupLoading ? 'Checking…' : 'Find me'}</button></div></label>
      {customerFound && <div className="rc-ok" role="status"><Icon.CheckCircle2 size={16} />Customer found. Details filled in below.</div>}
      <label className="rc-lb">Full name<input className="rc-in" name="name" value={form.name} readOnly required /></label>
      <div className="rc-row"><label className="rc-lb">Email on file<input className="rc-in" value={autoEmail} readOnly /></label><label className="rc-lb">Optional email<input className="rc-in" name="email" type="email" value={form.email} onChange={set} placeholder="Another email" autoComplete="email" /></label></div>
      <div className="rc-row"><label className="rc-lb">Phone on file<input className="rc-in" value={autoPhone} readOnly /></label><label className="rc-lb">Optional phone<input className="rc-in" name="phone" type="tel" inputMode="tel" value={form.phone} onChange={set} placeholder="Another number" autoComplete="tel" /></label></div>
      <fieldset className="rc-fs" disabled={!customerFound}><legend className="rc-lb">T-shirt size</legend>
        <div className="rc-sz">{(reward?.sizes || DEFAULT_SIZES).map(size => <label className="rc-chip" key={size}><input type="radio" name="size" value={size} checked={form.size === size} onChange={set} required /><span>{size}</span></label>)}</div></fieldset>
      <label className="rc-lb">Delivery address<textarea className="rc-in" name="address" value={form.address} onChange={set} required autoComplete="street-address" /></label>
      <button className="rc-cta" disabled={loading || !reward || !customerFound}>{loading ? 'Submitting…' : 'Claim my T-shirt'} <Icon.ArrowRight size={16} /></button>
    </form></main>
  </div>;
}
