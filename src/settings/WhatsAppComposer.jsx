import React, { useEffect, useRef, useState } from 'react';
import * as Icon from 'lucide-react';
import { sendWhatsAppMessage } from './whatsappService';
import { sendSmsMessage } from './smsService';
import { loadMessagingSettings, updateMessagingSettings } from './settingsService';

const LEGACY_KEY = 'brisk-whatsapp-config';
const DEFAULT_BULK_API_URL = 'https://msg.brisklifestyles.com/messages/bulk';
const empty = { channel: 'WhatsApp', name: 'Primary WhatsApp', provider: 'Brisk Bulk Messaging API', providerCode: 'bulk', apiUrl: DEFAULT_BULK_API_URL, senderId: '', accountSid: '', active: true };
const Badge = ({ children, kind = 'green' }) => <span className={'badge ' + kind}>{children}</span>;
const ChannelIcon = ({ channel, size = 17 }) => channel === 'SMS' ? <Icon.MessageSquare size={size} /> : <Icon.MessageCircle size={size} />;

function ConfigurationModal({ value, close, save }) {
  const [form, setForm] = useState(value || empty);
  const update = e => setForm(v => ({ ...v, [e.target.name]: e.target.value }));
  const submit = e => { e.preventDefault(); save({ ...form, name: form.name.trim(), id: value?.id || form.channel.toLowerCase() + '-' + Date.now() }); };
  const sms = form.channel === 'SMS';
  return <div className="modal-backdrop" onClick={close}><form className="modal configuration-modal" onClick={e => e.stopPropagation()} onSubmit={submit}>
    <div className="modal-head"><div><span className="eyebrow">{value ? 'EDIT CONFIGURATION' : 'NEW CONFIGURATION'}</span><h2>{value ? 'Edit ' + form.channel + ' configuration' : 'Add ' + form.channel + ' configuration'}</h2></div><button type="button" className="close" onClick={close}><Icon.X size={18} /></button></div>
    {!value && <label>Channel<select name="channel" value={form.channel} onChange={e => setForm(e.target.value === 'SMS' ? { ...empty, channel: 'SMS', name: 'Primary SMS gateway', provider: '' } : empty)}><option>WhatsApp</option><option>SMS</option></select></label>}
    <div className="form-row"><label>Configuration name<input name="name" value={form.name} onChange={update} placeholder={sms ? 'Primary SMS gateway' : 'Primary WhatsApp'} required /></label><label>Provider<input name="provider" value={form.provider} onChange={sms ? update : undefined} placeholder={sms ? 'Twilio, Vonage, etc.' : 'Brisk Bulk Messaging API'} required readOnly={!sms} /></label></div>
    {sms ? <><div className="form-row"><label>Sender ID<input name="senderId" value={form.senderId} onChange={update} placeholder="BRISK" required /></label><label>API URL<input name="apiUrl" value={form.apiUrl} onChange={update} placeholder="https://api.provider.com" /></label></div><div className="form-row"><label>Account / client ID<input name="accountSid" value={form.accountSid} onChange={update} placeholder="Provider account ID" /></label><label>API key<input name="apiKey" type="password" value={form.apiKey || ''} onChange={update} placeholder="Stored securely on backend" /></label></div></> : <div className="form-row"><label>Bulk API URL<input name="apiUrl" type="url" value={form.apiUrl || ''} onChange={update} placeholder={DEFAULT_BULK_API_URL} required /></label></div>}
    <div className="settings-warning"><Icon.LockKeyhole size={16} /><span>Secrets are not saved in browser storage. Configure provider keys in the backend environment before sending.</span></div>
    <label className="switch-label"><input type="checkbox" checked={form.active !== false} onChange={e => setForm(v => ({ ...v, active: e.target.checked }))} /> Active configuration</label>
    <div className="modal-actions"><button type="button" className="filter" onClick={close}>Cancel</button><button className="primary" type="submit"><Icon.Save size={15} /> {value ? 'Save changes' : 'Add configuration'}</button></div>
  </form></div>;
}

function SmsTestModal({ configuration, close, notify }) {
  const [recipient, setRecipient] = useState('');
  const [message, setMessage] = useState(`Test SMS from Brisk Internet via ${configuration.name || 'your SMS configuration'}.`);
  const [sending, setSending] = useState(false);
  const submit = async event => {
    event.preventDefault();
    setSending(true);
    try {
      await sendSmsMessage({ to: recipient, message });
      notify(`Test SMS sent to ${recipient}`);
      close();
    } catch (error) {
      notify(error.message || 'Test SMS could not be sent');
    } finally { setSending(false); }
  };
  return <div className="modal-backdrop" onClick={close}><form className="modal sms-test-modal" onClick={event => event.stopPropagation()} onSubmit={submit}>
    <div className="modal-head"><div><span className="eyebrow">SMS TEST</span><h2>Send a test SMS</h2></div><button type="button" className="close" onClick={close}><Icon.X size={18} /></button></div>
    <p className="sms-test-copy">Testing <b>{configuration.name}</b> through the server-configured SMS provider. Provider credentials are never stored in the browser.</p>
    <label>Recipient phone number<input value={recipient} onChange={event => setRecipient(event.target.value)} placeholder="017XXXXXXXX or 88017XXXXXXXX" required /></label>
    <label>Message<textarea value={message} onChange={event => setMessage(event.target.value)} maxLength="500" required /></label>
    <small className="character-count">{message.length}/500 characters</small>
    <div className="modal-actions"><button type="button" className="filter" onClick={close}>Cancel</button><button className="primary" type="submit" disabled={sending}>{sending ? 'Sending…' : <><Icon.Send size={15} /> Send test SMS</>}</button></div>
  </form></div>;
}

function ChannelConfigurations({ notify, onWhatsAppSaved }) {
  const [configs, setConfigs] = useState([]);
  const [modal, setModal] = useState(null);
  const [testConfig, setTestConfig] = useState(null);
  const [loading, setLoading] = useState(true);
  const refresh = async () => {
    try {
      const settings = await loadMessagingSettings();
      const next = [];
      next.push({ ...settings.whatsapp, id: 'whatsapp', channel: 'WhatsApp', name: 'Backend WhatsApp', provider: settings.whatsapp.providerName || 'Brisk Bulk Messaging API', providerCode: settings.whatsapp.provider, active: settings.whatsapp.configured });
      next.push({ id: 'sms', channel: 'SMS', name: 'Backend SMS', provider: 'Bulk SMS provider', active: settings.sms.configured, ...settings.sms });
      setConfigs(next);
      if (settings.whatsapp.configured) onWhatsAppSaved?.(settings.whatsapp);
    } catch (error) { notify(error.message); }
    finally { setLoading(false); }
  };
  useEffect(() => { refresh(); }, []);
  const save = async item => {
    try {
      const settings = await updateMessagingSettings(item.channel === 'SMS' ? { sms: item } : { whatsapp: { apiUrl: item.apiUrl } });
      setModal(null);
      await refresh();
      if (item.channel === 'WhatsApp' && settings.whatsapp?.configured) onWhatsAppSaved?.(settings.whatsapp);
      notify(item.channel + ' configuration updated in backend .env');
    } catch (error) { notify(error.message); }
  };
  return <section className="panel channel-configurations"><div className="panel-head"><div><span className="eyebrow">MESSAGING CHANNELS</span><h2>SMS & WhatsApp configuration</h2><p>Manage the providers used by campaigns and customer messaging.</p></div><button className="primary" onClick={() => setModal(empty)}><Icon.Plus size={15} /> Add configuration</button></div>
    <div className="channel-grid">{['WhatsApp', 'SMS'].map(channel => { const item = configs.find(value => value.channel === channel); return <article className="channel-card" key={channel}><div className={'channel-card-icon ' + channel.toLowerCase()}><ChannelIcon channel={channel} /></div><div className="channel-card-copy"><h3>{channel}</h3><p>{loading ? 'Loading backend configuration…' : item?.configured ? 'Configured on backend' : 'Backend configuration incomplete'}</p></div>{(channel === 'SMS' || item?.providerCode === 'bulk') && <button className="filter" onClick={() => setModal(item || { ...empty, channel })}><Icon.Pencil size={14} /> Configure</button>}</article>; })}</div>
    <div className="table-wrap configuration-table"><table><thead><tr><th>Channel</th><th>Name</th><th>Provider</th><th>Sender / endpoint</th><th>Status</th><th>Actions</th></tr></thead><tbody>{configs.map(item => <tr key={item.id}><td><span className="channel-label"><ChannelIcon channel={item.channel} size={15} />{item.channel}</span></td><td><b>{item.name}</b></td><td>{item.provider}</td><td>{item.channel === 'SMS' ? item.senderId || '—' : item.apiUrl || '—'}</td><td><Badge kind={item.configured ? 'green' : 'orange'}>{item.configured ? 'Configured' : 'Not configured'}</Badge></td><td><div className="row-actions">{(item.channel === 'SMS' || item.providerCode === 'bulk') && <button className="row-action" title="Edit configuration" onClick={() => setModal(item)}><Icon.Pencil size={15} /></button>}{item.channel === 'SMS' && <button className="row-action" title="Send test SMS" onClick={() => setTestConfig(item)}><Icon.Send size={15} /></button>}</div></td></tr>)}</tbody></table></div>
    {modal && <ConfigurationModal value={modal.id ? modal : null} close={() => setModal(null)} save={save} />}
    {testConfig && <SmsTestModal configuration={testConfig} close={() => setTestConfig(null)} notify={notify} />}
  </section>;
}

export default function WhatsAppComposer({ customers = [], notify }) {
  const [config, setConfig] = useState({ provider: 'bulk', providerName: 'Brisk Bulk Messaging API', apiUrl: DEFAULT_BULK_API_URL, configured: false });
  const [form, setForm] = useState({ phoneNumberId: config.phoneNumberId || '', businessNumber: config.businessNumber || '', apiVersion: config.apiVersion || 'v25.0' });
  const [selected, setSelected] = useState(customers[0]?.customerId || '');
  const [html, setHtml] = useState('<p>Hello <strong>{{customer_name}}</strong>, thank you for being a valued Brisk Internet customer.</p>');
  const [image, setImage] = useState(null), [sending, setSending] = useState(false), editor = useRef(null);
  useEffect(() => { if (editor.current && !editor.current.innerHTML) editor.current.innerHTML = html; }, []);
  const customer = customers.find(c => c.customerId === selected);
  const handleWhatsAppSaved = next => { setConfig(next); setForm(current => ({ ...current, ...next })); };
  const update = e => setForm(v => ({ ...v, [e.target.name]: e.target.value }));
  const saveConfig = async e => { e.preventDefault(); try { const result = await updateMessagingSettings({ whatsapp: form }); const next = result.whatsapp || form; setConfig(next); notify('WhatsApp configuration saved to backend .env'); } catch (error) { notify(error.message); } };
  const chooseImage = e => { const file = e.target.files?.[0]; if (!file) return; if (file.size > 5 * 1024 * 1024) return notify('Image must be smaller than 5 MB'); const reader = new FileReader(); reader.onload = x => setImage({ name: file.name, data: x.target.result, type: file.type }); reader.readAsDataURL(file); };
  const format = command => { editor.current?.focus(); document.execCommand(command, false); setHtml(editor.current?.innerHTML || ''); };
  const send = async e => { e.preventDefault(); if (!customer || !html.trim()) return; setSending(true); try { const caption = (editor.current?.innerText || '').trim().replace('{{customer_name}}', customer.name); await sendWhatsAppMessage({ to: customer.whatsapp || customer.phone, message: caption, imageData: config.provider === 'meta' ? image?.data : undefined, templateParameters: [customer.name, customer.customerId, new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })] }); notify('WhatsApp message sent to ' + customer.name); } catch (error) { notify(error.message || 'WhatsApp message could not be sent'); } finally { setSending(false); } };
  if (config.provider === 'bulk') return <>
    <section className="settings-hero"><div><span className="eyebrow">BUSINESS MESSAGING</span><h2>WhatsApp Business Platform</h2><p>Send customer text messages through Brisk's bulk messaging API.</p></div><span className={'connection-status ' + (config.configured ? 'connected' : '')}><i /> {config.configured ? 'Configured' : 'Not configured'}</span></section>
    <ChannelConfigurations notify={notify} onWhatsAppSaved={handleWhatsAppSaved} />
    <div className="settings-grid">
      <section className="panel settings-card"><div className="panel-head"><div><h2>WhatsApp API connection</h2><p>Provider settings are managed on the backend.</p></div><Icon.ShieldCheck size={21} className="settings-shield" /></div><label>Active provider<input value={config.providerName || ''} readOnly /></label><label>Bulk API URL<input value={config.apiUrl || ''} readOnly /></label><div className="settings-warning"><Icon.LockKeyhole size={16} /><span>The bulk provider requires API_BEARER_TOKEN and supports text messages only. Keep the token in the backend environment.</span></div></section>
      <form className="panel settings-card message-card" onSubmit={send}><div className="panel-head"><div><h2>Send WhatsApp message</h2><p>Send a text message to one customer.</p></div><Icon.MessageCircle size={21} className="settings-whatsapp" /></div><label>Select customer<select value={selected} onChange={e => setSelected(e.target.value)} required><option value="">Choose a customer</option>{customers.map(c => <option key={c.customerId} value={c.customerId}>{c.name} · {c.customerId} · WA: {c.whatsapp || c.phone}</option>)}</select></label>{customer && <div className="recipient-preview"><img src={customer.profilePhoto} alt="" /><div><b>{customer.name}</b><small>WA: {customer.whatsapp || customer.phone}</small></div><Badge>Ready</Badge></div>}<label>Message editor<div className="editor-toolbar"><button type="button" onClick={() => format('bold')}><Icon.Bold size={14} /></button><button type="button" onClick={() => format('italic')}><Icon.Italic size={14} /></button><button type="button" onClick={() => format('insertUnorderedList')}><Icon.List size={14} /></button><button type="button" onClick={() => format('removeFormat')}><Icon.RemoveFormatting size={14} /></button></div><div ref={editor} className="html-editor" contentEditable suppressContentEditableWarning onInput={e => setHtml(e.currentTarget.innerHTML)} /><small className="character-count">HTML formatting is converted to readable WhatsApp text · {(editor.current?.innerText || '').length} characters</small></label><button className="primary send-button" type="submit" disabled={sending || !customer || !config.configured}>{sending ? 'Sending…' : <><Icon.Send size={15} /> Send WhatsApp message</>}</button><p className="api-note">Message delivery status depends on the configured provider.</p></form>
    </div>
    <section className="panel setup-guide"><div><h2>Connection checklist</h2><p>Confirm the bulk provider endpoint is set in the backend deployment environment.</p></div><div className="checklist"><span><Icon.CheckCircle2/> Select the bulk provider in WHATSAPP_PROVIDER</span><span><Icon.CheckCircle2/> Keep WHATSAPP_BULK_API_URL on HTTPS</span><span><Icon.CheckCircle2/> Confirm recipient consent and opt-out requirements</span><span><Icon.CheckCircle2/> Use the Meta provider for templates or image messages</span></div></section>
  </>;
  return <><section className="settings-hero"><div><span className="eyebrow">BUSINESS MESSAGING</span><h2>WhatsApp Business Platform</h2><p>Connect your company number and send text or image messages to one customer.</p></div><span className={'connection-status ' + (config.phoneNumberId ? 'connected' : '')}><i /> {config.phoneNumberId ? 'Configured' : 'Not connected'}</span></section><ChannelConfigurations notify={notify} onWhatsAppSaved={handleWhatsAppSaved} /><div className="settings-grid"><form className="panel settings-card" onSubmit={saveConfig}><div className="panel-head"><div><h2>WhatsApp API connection</h2><p>Credentials are kept server-side for production sending.</p></div><Icon.ShieldCheck size={21} className="settings-shield" /></div><label>Phone number ID<input name="phoneNumberId" value={form.phoneNumberId} onChange={update} placeholder="From Meta Business Manager" required /></label><label>Business WhatsApp number<input name="businessNumber" value={form.businessNumber} onChange={update} placeholder="+880 17XX XXX XXX" required /></label><label>Graph API version<select name="apiVersion" value={form.apiVersion} onChange={update}><option>v25.0</option><option>v24.0</option><option>v23.0</option></select></label><div className="settings-warning"><Icon.LockKeyhole size={16} /><span>Set WHATSAPP_ACCESS_TOKEN in the backend environment. Never put the permanent token in browser code.</span></div><button className="primary" type="submit"><Icon.Save size={15} /> Save connection</button></form><form className="panel settings-card message-card" onSubmit={send}><div className="panel-head"><div><h2>Send WhatsApp message</h2><p>Text and image messages to a single customer.</p></div><Icon.MessageCircle size={21} className="settings-whatsapp" /></div><label>Select customer<select value={selected} onChange={e => setSelected(e.target.value)} required><option value="">Choose a customer</option>{customers.map(c => <option key={c.customerId} value={c.customerId}>{c.name} · {c.customerId} · WA: {c.whatsapp || c.phone}</option>)}</select></label>{customer && <div className="recipient-preview"><img src={customer.profilePhoto} alt="" /><div><b>{customer.name}</b><small>WA: {customer.whatsapp || customer.phone}</small></div><Badge>Ready</Badge></div>}<label>Message editor<div className="editor-toolbar"><button type="button" onClick={() => format('bold')}><Icon.Bold size={14} /></button><button type="button" onClick={() => format('italic')}><Icon.Italic size={14} /></button><button type="button" onClick={() => format('insertUnorderedList')}><Icon.List size={14} /></button><button type="button" onClick={() => format('removeFormat')}><Icon.RemoveFormatting size={14} /></button></div><div ref={editor} className="html-editor" contentEditable suppressContentEditableWarning onInput={e => setHtml(e.currentTarget.innerHTML)} /><small className="character-count">HTML formatting is converted to readable WhatsApp text · {(editor.current?.innerText || '').length} characters</small></label><label className="file-picker"><Icon.ImagePlus size={16} /> {image ? image.name : 'Attach image (JPG, PNG up to 5 MB)'}<input type="file" accept="image/jpeg,image/png,image/webp" onChange={chooseImage} /></label>{image && <div className="image-preview"><img src={image.data} alt="Selected attachment" /><button type="button" onClick={() => setImage(null)}><Icon.X size={14} /></button></div>}<button className="primary send-button" type="submit" disabled={sending || !customer || !form.phoneNumberId}>{sending ? 'Sending…' : <><Icon.Send size={15} /> Send WhatsApp message</>}</button><p className="api-note">Promotional outbound messages may require an approved WhatsApp template and customer opt-in.</p></form></div></>;
}
