import React, { useEffect, useMemo, useRef, useState } from 'react';
import { loadProducts, createProduct, updateProduct, deleteProduct } from './productService';
import './BriskLifestyle.css';

const EMPTY = { name: '', sku: '', brand: '', barcode: '', category: '', tags: '', shortDescription: '', description: '', price: '', compareAtPrice: '', costPrice: '', stock: '', variants: [], lowStockAlert: '30', unit: 'Piece', warranty: '', imageUrl: '', galleryUrls: '', deliveryCharge: '', deliveryTime: '', loyaltyPoints: '', availableTo: 'All customers', status: 'Draft', featured: false, whatsappCatalog: true };
const TABS = ['All', 'Active', 'Draft', 'Out of stock', 'Archived'];
const PRODUCT_SIZES = ['S', 'M', 'L', 'XL', 'XXL', 'XXXL'];
const money = v => `৳${Number(v || 0).toLocaleString()}`;
const initials = n => String(n || '?').split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase();
const limit = p => Number(p.lowStockAlert) || 30;
const isOut = p => p.status === 'Out of stock' || Number(p.stock) === 0;
const isLow = p => p.status !== 'Archived' && Number(p.stock) < limit(p);
const pillClass = p => isOut(p) ? 'bl-r' : p.status === 'Active' ? '' : 'bl-o';
const pillText = p => isOut(p) ? 'Out of stock' : p.status;
const off = p => Number(p.compareAtPrice) > Number(p.price) && Number(p.price) > 0 ? Math.round((1 - p.price / p.compareAtPrice) * 100) : 0;

function Thumb({ p }) { return <>{initials(p.name)}{p.imageUrl && <img src={p.imageUrl} alt="" onError={e => { e.currentTarget.style.display = 'none'; }} />}</>; }

export default function BriskLifestyle({ notify, session }) {
  const [products, setProducts] = useState([]), [loading, setLoading] = useState(true), [editor, setEditor] = useState(null), [details, setDetails] = useState(null);
  const [query, setQuery] = useState(''), [tab, setTab] = useState('All'), [category, setCategory] = useState('All');
  const canManage = ['Super Admin', 'Admin'].includes(session?.user?.role);
  const refresh = () => { setLoading(true); loadProducts().then(setProducts).catch(e => notify(e.message)).finally(() => setLoading(false)); };
  useEffect(() => { refresh(); }, []);
  const categories = useMemo(() => [...new Set(products.map(p => p.category).filter(Boolean))], [products]);
  const visible = useMemo(() => products.filter(p => (tab === 'All' || p.status === tab) && (category === 'All' || p.category === category) && `${p.name} ${p.sku} ${p.brand || ''} ${p.category} ${p.tags || ''}`.toLowerCase().includes(query.toLowerCase())), [products, tab, category, query]);
  const save = async product => { try { const saved = product.id ? await updateProduct(product) : await createProduct(product); setProducts(cur => product.id ? cur.map(i => i.id === saved.id ? saved : i) : [saved, ...cur]); setEditor(null); notify(product.id ? 'Product updated' : 'Product created'); } catch (e) { notify(e.message); } };
  const remove = async product => { if (!window.confirm(`Delete ${product.name}?`)) return; try { await deleteProduct(product); setProducts(cur => cur.filter(i => i.id !== product.id)); notify('Product deleted'); } catch (e) { notify(e.message); } };
  const viewProduct = async product => { try { const latest = await loadProducts(); const current = latest.find(item => item.id === product.id || item.productId === product.productId); setProducts(latest); setDetails(current || product); } catch (e) { setDetails(product); notify(e.message); } };

  return <div className="bl">
    {editor && <ProductForm product={editor} categories={categories} close={() => setEditor(null)} save={save} />}{details && <ProductDetails product={details} close={() => setDetails(null)} />}
    <div className="bl-h"><div><h1>Lifestyle Inventory</h1><p>Products your customers can buy, or receive as gifts and offers.</p></div><div className="bl-head-actions"><button className="bl-bt" onClick={refresh} disabled={loading}>Refresh</button>{canManage && <button className="bl-bt bl-p" onClick={() => setEditor({ ...EMPTY })}>+ Add product</button>}</div></div>
    <div className="bl-g4">
      <div className="bl-c"><span>Products</span><b>{products.length}</b></div>
      <div className="bl-c"><span>Orders this month</span><b>—</b></div>
      <div className="bl-c"><span>Gross sales</span><b>—</b></div>
      <div className="bl-c"><span>Low stock items</span><b>{products.filter(isLow).length}</b></div>
      <div className="bl-c"><span>Current stock</span><b>{products.reduce((total, product) => total + (Number(product.stock) || 0), 0).toLocaleString()}</b></div></div>
    <div className="bl-t" role="tablist">{TABS.map(s => <button key={s} role="tab" aria-selected={tab === s} className={`bl-tab ${tab === s ? 'bl-on' : ''}`} onClick={() => setTab(s)}>{s}</button>)}</div>
    <div className="bl-bar"><input className="bl-bt" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search products, SKU, brand or category…" aria-label="Search products" />
      <select className="bl-bt" value={category} onChange={e => setCategory(e.target.value)} aria-label="Category"><option value="All">All categories</option>{categories.map(c => <option key={c}>{c}</option>)}</select>
      <button className="bl-bt" onClick={refresh}>Refresh</button></div>
    {loading ? <div className="bl-c bl-empty">Loading products…</div> : visible.length ? <div className="bl-grid">{visible.map(p => <div className="bl-c bl-card" key={p.id}>
      <div className="bl-img"><Thumb p={p} /><span className={`bl-pl ${pillClass(p)}`}>{pillText(p)}</span>{p.featured && <span className="bl-pl bl-b bl-ft">Featured</span>}</div>
      <div className="bl-body"><b>{p.name}</b><span className="bl-meta">{[p.sku, p.category].filter(Boolean).join(' · ')}</span>
        <div className="bl-price"><b>{money(p.price)}</b>{Number(p.compareAtPrice) > Number(p.price) && <s>{money(p.compareAtPrice)}</s>}</div>
        <div className={`bl-stock ${isOut(p) ? 'bl-out' : isLow(p) ? 'bl-low' : 'bl-ok'}`}>{isOut(p) ? 'Out of stock' : isLow(p) ? `Only ${p.stock} left` : `${p.stock} in stock`}</div>
        <div className="bl-act"><button className="bl-bt bl-view" onClick={() => viewProduct(p)}>View</button>{canManage && <><button className="bl-bt bl-edit" onClick={() => setEditor({ ...EMPTY, ...p })}>Edit</button><button className="bl-bt bl-delete" onClick={() => remove(p)}>Delete</button></>}</div></div></div>)}</div>
      : <div className="bl-c bl-empty"><b>{products.length ? 'No products match' : 'Add your first product'}</b>{products.length ? 'Try another tab, category or search.' : 'Products you add here can be offered to customers on WhatsApp.'}</div>}
  </div>;
}

function Field({ label, hint, full, children }) { return <label className={`bl-lab ${full ? 'bl-f' : ''}`}>{label}{hint && <> <small>{hint}</small></>}{children}</label>; }

function ProductForm({ product, categories, close, save }) {
  const [form, setForm] = useState({ ...product, variants: Array.isArray(product.variants) ? product.variants : [] }), [imageError, setImageError] = useState(''), asDraft = useRef(false);
  const set = e => { const { name, type, checked, value } = e.target; setForm(f => ({ ...f, [name]: type === 'checkbox' ? checked : value })); };
  const chooseImage = event => { const file = event.target.files?.[0]; if (!file) return; if (!file.type.startsWith('image/')) { setImageError('Please choose an image file.'); return; } if (file.size > 5 * 1024 * 1024) { setImageError('Image must be smaller than 5 MB.'); return; } const reader = new FileReader(); reader.onload = () => { setForm(current => ({ ...current, imageUrl: reader.result })); setImageError(''); }; reader.readAsDataURL(file); };
  const I = (name, props = {}) => <input className="bl-in" name={name} value={form[name] ?? ''} onChange={set} {...props} />;
  const discount = off(form);
  const checks = [[form.name && form.sku && form.category, 'Name, SKU and category'], [Number(form.price) > 0 && form.stock !== '', 'Price and stock'], [form.imageUrl, 'Add a main image']];
  const submit = e => { e.preventDefault(); save({ ...form, stock: form.variants.length ? form.variants.reduce((total, variant) => total + Number(variant.quantity || 0), 0) : form.stock, status: asDraft.current ? 'Draft' : form.status }); asDraft.current = false; };
  const addVariant = () => setForm(current => ({ ...current, variants: [...current.variants, { size: '', quantity: 0 }] }));
  const updateVariant = (index, field, value) => setForm(current => ({ ...current, variants: current.variants.map((variant, currentIndex) => currentIndex === index ? { ...variant, [field]: field === 'quantity' ? Math.max(0, Number(value) || 0) : value } : variant) }));
  const removeVariant = index => setForm(current => ({ ...current, variants: current.variants.filter((_, currentIndex) => currentIndex !== index) }));
  return <div className="bl-scrim"><form className="bl-modal" role="dialog" aria-modal="true" aria-label={product.id ? 'Edit product' : 'New product'} onSubmit={submit}>
    <div className="bl-mh"><b>{product.id ? 'Edit product' : 'New product'}</b><button type="button" className="bl-bt bl-x" aria-label="Close" onClick={close}>✕</button></div>
    <div className="bl-mb"><div>
      <div className="bl-sec">Basics</div><div className="bl-fg">
        <Field label="Product name">{I('name', { required: true })}</Field><Field label="SKU">{I('sku', { required: true })}</Field>
        <Field label="Brand">{I('brand')}</Field><Field label="Barcode">{I('barcode', { placeholder: 'Scan or type' })}</Field>
        <Field label="Category">{I('category', { required: true, list: 'bl-cats' })}<datalist id="bl-cats">{categories.map(c => <option key={c} value={c} />)}</datalist></Field><Field label="Tags" hint="comma separated">{I('tags', { placeholder: 'wifi, router, gift' })}</Field>
        <Field full label="Short description" hint="shown on the card & in WhatsApp">{I('shortDescription', { maxLength: 120 })}</Field>
        <Field full label="Full description"><textarea className="bl-in" name="description" value={form.description ?? ''} onChange={set} /></Field></div>
      <div className="bl-sec">Pricing &amp; stock</div><div className="bl-fg">
        <Field label="Price (৳)">{I('price', { type: 'number', min: '0.01', step: '0.01', required: true })}</Field><Field label="Compare-at price (৳)">{I('compareAtPrice', { type: 'number', min: '0', step: '0.01' })}</Field>
        <Field label="Cost price (৳)" hint="internal only">{I('costPrice', { type: 'number', min: '0', step: '0.01' })}</Field><Field label="Unit"><select className="bl-in" name="unit" value={form.unit} onChange={set}>{['Piece', 'Pack', 'Set', 'Box', 'Meter'].map(u => <option key={u}>{u}</option>)}</select></Field>
        {!form.variants.length && <Field label="Stock">{I('stock', { type: 'number', min: '0', step: '1', required: true })}</Field>}<Field label="Low-stock alert at">{I('lowStockAlert', { type: 'number', min: '0', step: '1' })}</Field>
        <Field label="Warranty">{I('warranty', { placeholder: 'e.g. 12 months' })}</Field></div>
      <div className="bl-variant-head"><div><b>Product sizes and quantity</b><small>Stock is calculated from the quantities below.</small></div><button type="button" className="bl-bt" onClick={addVariant}>+ Add size</button></div>
      {form.variants.map((variant, index) => <div className="bl-variant-row" key={`${index}-${variant.size}`}><select className="bl-in" value={variant.size} onChange={event => updateVariant(index, 'size', event.target.value)} required><option value="">Select size</option>{PRODUCT_SIZES.map(size => <option key={size} value={size}>{size}</option>)}</select><input className="bl-in" type="number" min="0" step="1" value={variant.quantity} onChange={event => updateVariant(index, 'quantity', event.target.value)} placeholder="Quantity" required /><button type="button" className="bl-bt bl-delete" onClick={() => removeVariant(index)}>Remove</button></div>)}
      {Number(form.compareAtPrice) > 0 && Number(form.compareAtPrice) <= Number(form.price) && <div className="bl-warn">Compare-at price should be higher than the price to show a discount.</div>}
      <div className="bl-sec">Images</div><div className="bl-fg">
        <Field full label="Upload main image" hint="JPG, PNG, WebP up to 5 MB"><input className="bl-in" type="file" accept="image/jpeg,image/png,image/webp" onChange={chooseImage} />{imageError && <small className="bl-image-error">{imageError}</small>}{form.imageUrl && <div className="bl-image-tools"><img src={form.imageUrl} alt="Product preview" /><button type="button" className="bl-bt" onClick={() => setForm(current => ({ ...current, imageUrl: '' }))}>Remove image</button></div>}</Field>
        <Field full label="Main image URL">{I('imageUrl', { type: 'text', placeholder: 'https://…' })}</Field>
        <Field full label="More image URLs" hint="one per line"><textarea className="bl-in" name="galleryUrls" value={form.galleryUrls ?? ''} onChange={set} /></Field></div>
      <div className="bl-sec">Delivery &amp; rewards</div><div className="bl-fg">
        <Field label="Delivery charge (৳)">{I('deliveryCharge', { type: 'number', min: '0', step: '1' })}</Field><Field label="Delivery time">{I('deliveryTime', { placeholder: 'e.g. 1–2 days' })}</Field>
        <Field label="Loyalty points earned">{I('loyaltyPoints', { type: 'number', min: '0', step: '1' })}</Field>
        <Field label="Available to"><select className="bl-in" name="availableTo" value={form.availableTo} onChange={set}>{['All customers', 'Active customers', 'Premium customers (500 Mbps)'].map(u => <option key={u}>{u}</option>)}</select></Field></div>
      <div className="bl-sec">Visibility</div><div className="bl-fg">
        <Field label="Status"><select className="bl-in" name="status" value={form.status} onChange={set}>{['Active', 'Draft', 'Out of stock', 'Archived'].map(u => <option key={u}>{u}</option>)}</select></Field>
        <div><label className="bl-sw"><input type="checkbox" name="featured" checked={!!form.featured} onChange={set} /> Featured product</label><label className="bl-sw"><input type="checkbox" name="whatsappCatalog" checked={!!form.whatsappCatalog} onChange={set} /> Use in WhatsApp offers</label></div></div>
    </div>
    <aside className="bl-side"><h3>Customer preview</h3>
      <div className="bl-c bl-card"><div className="bl-img" style={{ height: 140, fontSize: 32 }}><Thumb p={form} /></div>
        <div className="bl-body"><b>{form.name || 'Product name'}</b><span className="bl-meta">{form.shortDescription || 'Short description appears here.'}</span>
          <div className="bl-price"><b>{money(form.price)}</b>{discount > 0 && <><s>{money(form.compareAtPrice)}</s> <span className="bl-pl">{discount}% off</span></>}</div></div></div>
      <div className="bl-chk"><h3 style={{ margin: 0 }}>Ready to publish</h3>{checks.map(([ok, t]) => <div key={t} className={ok ? 'bl-y' : ''}>{ok ? '✓' : '○'} {t}</div>)}</div></aside></div>
    <div className="bl-mf"><button type="button" className="bl-bt" onClick={close}>Cancel</button><span className="bl-sp" />
      <button type="submit" className="bl-bt" onClick={() => { asDraft.current = true; }}>Save as draft</button><button type="submit" className="bl-bt bl-p" onClick={() => { asDraft.current = false; }}>Save product</button></div>
  </form></div>;
}

function ProductDetails({ product, close }) {
  const fields = [['SKU', product.sku], ['Brand', product.brand], ['Category', product.category], ['Price', money(product.price)], ['Compare-at price', product.compareAtPrice ? money(product.compareAtPrice) : '—'], ['Stock', product.stock], ['Unit', product.unit], ['Warranty', product.warranty], ['Delivery charge', product.deliveryCharge ? money(product.deliveryCharge) : '—'], ['Delivery time', product.deliveryTime], ['Loyalty points', product.loyaltyPoints], ['Available to', product.availableTo], ['Status', product.status]];
  return <div className="bl-scrim" onClick={close}><div className="bl-details" role="dialog" aria-modal="true" aria-label={`View ${product.name}`} onClick={event => event.stopPropagation()}><div className="bl-mh"><b>Product details</b><button type="button" className="bl-bt bl-x" aria-label="Close" onClick={close}>✕</button></div><div className="bl-details-body"><div className="bl-details-image"><Thumb p={product} /></div><div className="bl-details-title"><h2>{product.name}</h2><span>{product.shortDescription || product.description || 'No product description available.'}</span></div><div className="bl-details-grid">{fields.map(([label, value]) => <div key={label}><small>{label}</small><b>{value || '—'}</b></div>)}</div>{product.variants?.length > 0 && <div className="bl-details-section"><small>Size-wise stock</small><div className="bl-size-stock">{product.variants.map(variant => <span key={variant.size}><b>{variant.size}</b><strong>{Number(variant.quantity || 0).toLocaleString()}</strong></span>)}</div></div>}{product.tags && <div className="bl-details-section"><small>Tags</small><p>{product.tags}</p></div>}{product.description && <div className="bl-details-section"><small>Description</small><p>{product.description}</p></div>}</div><div className="bl-mf"><span className="bl-sp" /><button type="button" className="bl-bt" onClick={close}>Close</button></div></div></div>;
}
