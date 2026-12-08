import React, { useEffect, useMemo, useState } from 'react';
import * as Icon from 'lucide-react';
import { apiUrl } from '../config';
import { notifyAuthExpired } from '../auth/AuthModule';

const roles = ['Super Admin', 'Admin', 'Deliveryman', 'Customer'];
const badgeKind = role => ({ 'Super Admin': 'purple', Admin: 'blue', Deliveryman: 'orange', Customer: 'green' }[role] || 'blue');

function request(path, options = {}) {
  const session = JSON.parse(localStorage.getItem('brisk-auth-session') || 'null');
  return fetch(apiUrl(path), { ...options, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.token || ''}`, ...(options.headers || {}) } }).then(async response => {
    const data = await response.json().catch(() => ({}));
    if (response.status === 401) notifyAuthExpired();
    if (!response.ok) throw new Error(data.error || 'Unable to complete the request.');
    return data;
  });
}

export default function UserManagement({ notify }) {
  const [users, setUsers] = useState([]), [search, setSearch] = useState(''), [role, setRole] = useState('All'), [editor, setEditor] = useState(null), [deleteConfirm, setDeleteConfirm] = useState(null), [loading, setLoading] = useState(true), [error, setError] = useState('');
  const load = () => { setLoading(true); request('/api/admin/users').then(data => setUsers(data.users || [])).catch(error => setError(error.message)).finally(() => setLoading(false)); };
  useEffect(load, []);
  const filtered = useMemo(() => users.filter(user => `${user.name} ${user.email}`.toLowerCase().includes(search.toLowerCase()) && (role === 'All' || user.role === role)), [users, search, role]);
  const save = async values => {
    try {
      const data = editor?.id ? await request(`/api/admin/users/${editor.id}`, { method: 'PATCH', body: JSON.stringify(values) }) : await request('/api/admin/users', { method: 'POST', body: JSON.stringify(values) });
      setUsers(current => editor?.id ? current.map(user => user.id === data.user.id ? data.user : user) : [...current, data.user].sort((a, b) => a.name.localeCompare(b.name)));
      setEditor(null); notify(editor?.id ? 'User updated successfully' : 'User created successfully');
    } catch (saveError) { setError(saveError.message); }
  };
  const toggle = async user => { try { const data = await request(`/api/admin/users/${user.id}`, { method: 'PATCH', body: JSON.stringify({ ...user, active: !user.active, password: '' }) }); setUsers(current => current.map(item => item.id === data.user.id ? data.user : item)); notify(`${user.name} ${data.user.active ? 'activated' : 'deactivated'}`); } catch (toggleError) { setError(toggleError.message); } };
  const remove = async user => { try { await request(`/api/admin/users/${user.id}`, { method: 'DELETE' }); setUsers(current => current.filter(item => item.id !== user.id)); setDeleteConfirm(null); notify(`${user.name} deleted successfully`); } catch (removeError) { setError(removeError.message); setDeleteConfirm(null); } };
  const counts = roles.map(item => [item, users.filter(user => user.role === item).length]);
  return <>
    {deleteConfirm && <div className="modal-backdrop" onClick={() => setDeleteConfirm(null)}><div className="modal user-delete-modal" onClick={event => event.stopPropagation()}><div className="modal-head"><div><span className="eyebrow">USER MANAGEMENT</span><h2>Delete user?</h2></div><button className="close" onClick={() => setDeleteConfirm(null)} aria-label="Close"><Icon.X size={18} /></button></div><p>Delete <b>{deleteConfirm.name}</b> permanently? This action cannot be undone.</p><div className="modal-actions"><button className="filter" onClick={() => setDeleteConfirm(null)}>Cancel</button><button className="primary user-delete-confirm" onClick={() => remove(deleteConfirm)}><Icon.Trash2 size={15} /> Delete user</button></div></div></div>}
    {editor && <UserForm user={editor === 'new' ? null : editor} close={() => setEditor(null)} save={save} />}
    <div className="user-stats">{counts.map(([item, count]) => <div className="user-stat" key={item}><span className={`role-icon ${badgeKind(item)}`}><Icon.ShieldCheck size={17} /></span><div><b>{count}</b><small>{item}s</small></div></div>)}</div>
    <section className="panel user-management-panel">
      <div className="panel-head"><div><h2>Portal users</h2><p>Manage access, roles, and account status for every team member.</p></div><div className="user-management-actions"><button className="filter" onClick={load} disabled={loading}><Icon.RefreshCw size={15} className={loading ? 'spin' : ''} /> Refresh</button><button className="primary" onClick={() => { setError(''); setEditor('new'); }}><Icon.UserPlus size={16} /> Add user</button></div></div>
      {error && <div className="user-error"><Icon.AlertCircle size={15} />{error}<button onClick={() => setError('')}><Icon.X size={14} /></button></div>}
      <div className="toolbar user-toolbar"><div className="table-search"><Icon.Search size={16} /><input placeholder="Search by name or email..." value={search} onChange={event => setSearch(event.target.value)} /></div><select className="filter" value={role} onChange={event => setRole(event.target.value)}><option>All</option>{roles.map(item => <option key={item}>{item}</option>)}</select><span className="results">Showing {filtered.length} of {users.length} users</span></div>
      {loading ? <div className="loading">Loading portal users…</div> : <div className="table-wrap"><table><thead><tr>{['User', 'Role', 'Status', 'Last access', 'Actions'].map(head => <th key={head}>{head}</th>)}</tr></thead><tbody>{filtered.length ? filtered.map(user => <tr key={user.id}><td><div className="managed-user"><span className="managed-avatar">{user.name.slice(0, 2).toUpperCase()}</span><span><b>{user.name}</b><small>{user.email}</small></span></div></td><td><span className={`badge ${badgeKind(user.role)}`}>{user.role}</span></td><td><span className={`status-dot ${user.active !== false ? 'active' : 'inactive'}`}><i />{user.active !== false ? 'Active' : 'Inactive'}</span></td><td>{user.lastLogin ? new Date(user.lastLogin).toLocaleDateString() : 'Not yet'}</td><td><div className="row-actions"><button className="row-action" title="Edit user" onClick={() => { setError(''); setEditor(user); }}><Icon.Pencil size={15} /></button><button className="row-action" title={user.active !== false ? 'Deactivate user' : 'Activate user'} onClick={() => toggle(user)}><Icon.Power size={15} /></button><button className="row-action user-delete-action" title="Delete user" onClick={() => setDeleteConfirm(user)}><Icon.Trash2 size={15} /></button></div></td></tr>) : <tr><td colSpan="5" className="empty">No users match your filters.</td></tr>}</tbody></table></div>}
    </section>
  </>;
}

function UserForm({ user, close, save }) {
  const [values, setValues] = useState({ name: user?.name || '', email: user?.email || '', role: user?.role || 'Customer', customerId: user?.customerId || '', password: '', active: user?.active !== false });
  const [showPassword, setShowPassword] = useState(false), [customerLookup, setCustomerLookup] = useState({ loading: false, error: '' });
  const update = event => setValues(current => ({ ...current, [event.target.name]: event.target.type === 'checkbox' ? event.target.checked : event.target.value }));
  useEffect(() => {
    const customerId = values.customerId.trim();
    if (values.role !== 'Customer' || !customerId) { setCustomerLookup({ loading: false, error: '' }); return undefined; }
    let active = true;
    const timer = window.setTimeout(async () => {
      setCustomerLookup({ loading: true, error: '' });
      try {
        const data = await request(`/api/customers/${encodeURIComponent(customerId)}`);
        const customer = data.customer || {};
        const name = customer.Name || customer.name || '';
        if (active && name) setValues(current => ({ ...current, name }));
        if (active) setCustomerLookup({ loading: false, error: name ? '' : 'Customer name was not found.' });
      } catch (error) { if (active) setCustomerLookup({ loading: false, error: error.message || 'Customer ID was not found.' }); }
    }, 350);
    return () => { active = false; window.clearTimeout(timer); };
  }, [values.customerId, values.role]);
  return <div className="modal-backdrop"><form className="modal user-form" onClick={event => event.stopPropagation()} onSubmit={event => { event.preventDefault(); save(values); }}><div className="modal-head"><div><span className="eyebrow">{user ? 'EDIT PORTAL USER' : 'NEW PORTAL USER'}</span><h2>{user ? 'Edit user access' : 'Add portal user'}</h2></div><button type="button" className="close" onClick={close}><Icon.X size={18} /></button></div><label>Portal role<select name="role" value={values.role} onChange={update}>{roles.map(item => <option key={item}>{item}</option>)}</select></label>{values.role === 'Customer' && <label>Customer ID<input name="customerId" value={values.customerId} onChange={update} placeholder="e.g. BRK-20001" required />{customerLookup.loading && <small className="field-hint">Finding customer…</small>}{customerLookup.error && <small className="field-error">{customerLookup.error}</small>}</label>}<label>Full name<input name="name" value={values.name} onChange={update} placeholder="e.g. Ayesha Rahman" required /></label><label>Email address<input type="email" name="email" value={values.email} onChange={update} placeholder="name@brisk.com" required /></label><label>{user ? 'New password (optional)' : 'Temporary password'}<span className="password-field"><input type={showPassword ? 'text' : 'password'} name="password" value={values.password} onChange={update} placeholder={user ? 'Leave blank to keep current password' : 'At least 8 characters'} minLength={user ? undefined : 8} required={!user} /><button type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword(current => !current)}>{showPassword ? <Icon.EyeOff size={16} /> : <Icon.Eye size={16} />}</button></span></label>{user && <label className="switch-label"><input type="checkbox" name="active" checked={values.active} onChange={update} /><span>Account is active</span></label>}<div className="role-note"><Icon.Info size={14} /> Customer accounts must be linked to a Customer ID to load private profile, reward, referral, and delivery data.</div><div className="modal-actions"><button type="button" className="filter" onClick={close}>Cancel</button><button type="submit" className="primary">{user ? 'Save changes' : 'Create user'} <Icon.ArrowRight size={15} /></button></div></form></div>;
}
