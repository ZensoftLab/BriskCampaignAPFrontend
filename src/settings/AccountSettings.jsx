import React, { useEffect, useState } from 'react';
import * as Icon from 'lucide-react';
import PasswordChangeModal from '../auth/PasswordChangeModal';
import { loadAccount, updateAccount } from '../auth/passwordService';
import './settings.css';

export default function AccountSettings({ session, notify }) {
  const [account, setAccount] = useState({
    name: session?.user?.name || '',
    email: session?.user?.email || '',
    phone: session?.user?.phone || '',
    role: session?.user?.role || '',
    employeeId: session?.user?.employeeId || ''
  });
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    loadAccount().then(user => setAccount(current => ({ ...current, ...user }))).catch(loadError => setError(loadError.message));
  }, []);

  const save = async event => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const user = await updateAccount(account);
      const nextSession = { ...session, user };
      localStorage.setItem('brisk-auth-session', JSON.stringify(nextSession));
      setAccount(current => ({ ...current, ...user }));
      notify('Account settings saved successfully');
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setSaving(false);
    }
  };

  return <>
    <section className="admin-account-settings">
      <div className="admin-account-head">
        <div>
          <span className="eyebrow">PORTAL PROFILE</span>
          <h2>Account Settings</h2>
          <p>Manage your account details and security.</p>
        </div>
        <span className="badge green">Active account</span>
      </div>
      {error && <div className="user-error"><Icon.AlertCircle size={15} />{error}</div>}
      <form className="panel admin-account-card" onSubmit={save}>
        <div className="admin-account-grid">
          <label>Full name<input value={account.name} onChange={event => setAccount({ ...account, name: event.target.value })} required /></label>
          <label>Email address<input type="email" value={account.email} onChange={event => setAccount({ ...account, email: event.target.value })} required /></label>
          <label>Phone number<input value={account.phone || ''} onChange={event => setAccount({ ...account, phone: event.target.value })} /></label>
          <label>Portal role<input value={account.role} readOnly /></label>
          {account.employeeId && <label>Employee ID<input value={account.employeeId} readOnly /></label>}
        </div>
        <div className="admin-account-actions">
          <button type="button" className="filter" onClick={() => setPasswordOpen(true)}><Icon.KeyRound size={15} /> Change password</button>
          <button type="submit" className="primary" disabled={saving}>{saving ? 'Saving…' : <><Icon.Save size={15} /> Save settings</>}</button>
        </div>
      </form>
    </section>
    {passwordOpen && <PasswordChangeModal phone={account.phone} directPassword={account.role === 'Super Admin'} notify={notify} onClose={() => setPasswordOpen(false)} />}
  </>;
}
