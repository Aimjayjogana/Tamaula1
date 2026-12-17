import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Megaphone, Plus, Pause, Play, Trash2, Pencil, RefreshCw, AlertCircle, Check, ImagePlus, Eye, MousePointerClick, X } from 'lucide-react';
import { api } from './api';

/* =====================================================
   SUPER ADMIN: SPONSORS
   Add sponsor banners for the whole site or for one
   competition. Sponsors also appear on match sheets and
   shareable result images.
===================================================== */

const MAX_BYTES = 5 * 1024 * 1024;

const empty = {
  name: '',
  tagline: '',
  websiteUrl: '',
  scope: 'all',
  competition: '',
  startsAt: '',
  endsAt: '',
  active: true,
  sortOrder: '0'
};

const dateInput = value => (value ? new Date(value).toISOString().slice(0, 10) : '');

function stateOf(sponsor) {
  const now = Date.now();
  if (!sponsor.active) return 'paused';
  if (sponsor.endsAt && new Date(sponsor.endsAt).getTime() <= now) return 'expired';
  if (sponsor.startsAt && new Date(sponsor.startsAt).getTime() > now) return 'scheduled';
  return 'live';
}

const css = `
.sm-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(300px,1fr)); gap:16px; margin-top:6px; }
.sm-card { background:var(--ad-panel); border:1px solid var(--ad-border); border-radius:12px; overflow:hidden; display:grid; }
.sm-banner { aspect-ratio:4/1; background:#0d1730; display:grid; place-items:center; color:#6f7c9b; font-size:12px; overflow:hidden; }
.sm-banner img { width:100%; height:100%; object-fit:cover; display:block; }
.sm-body { padding:14px; display:grid; gap:8px; }
.sm-body h4 { margin:0; font-size:15px; display:flex; gap:8px; align-items:center; flex-wrap:wrap; }
.sm-meta { color:var(--ad-muted); font-size:12px; line-height:1.5; }
.sm-stats { display:flex; gap:14px; font-size:12px; color:#c9d3ea; }
.sm-stats span { display:inline-flex; gap:5px; align-items:center; }
.sm-actions { display:flex; gap:8px; flex-wrap:wrap; margin-top:4px; }
.sm-btn { background:transparent; border:1px solid var(--ad-border); color:var(--ad-text); border-radius:7px; padding:7px 10px; font:inherit; font-size:11px; font-weight:800; display:inline-flex; gap:6px; align-items:center; cursor:pointer; }
.sm-btn:hover { border-color:#f0a53a; color:#f0a53a; }
.sm-btn.danger:hover { border-color:#ff6b6b; color:#ff8a80; }
.sm-pill { font-size:10px; font-weight:800; letter-spacing:.06em; text-transform:uppercase; padding:3px 8px; border-radius:99px; }
.sm-pill.live { background:rgba(80,200,120,.16); color:#7be3a1; }
.sm-pill.paused { background:rgba(160,170,190,.18); color:#b8c2d8; }
.sm-pill.expired { background:rgba(255,107,107,.16); color:#ff9a9a; }
.sm-pill.scheduled { background:rgba(36,165,215,.18); color:#6fd0f5; }
.sm-uploads { display:grid; grid-template-columns:2fr 1fr; gap:14px; grid-column:1 / -1; }
.sm-drop { border:1px dashed var(--ad-border); border-radius:10px; padding:12px; display:grid; gap:8px; cursor:pointer; background:rgba(255,255,255,.02); }
.sm-drop:hover { border-color:#f0a53a; }
.sm-drop strong { font-size:11px; letter-spacing:.06em; text-transform:uppercase; color:var(--ad-muted); }
.sm-preview { background:#0d1730; border-radius:8px; display:grid; place-items:center; min-height:64px; overflow:hidden; }
.sm-preview img { max-width:100%; max-height:120px; display:block; }
.sm-hint { color:var(--ad-muted); font-size:11px; font-weight:500; line-height:1.5; }
@media (max-width:720px) { .sm-uploads { grid-template-columns:1fr; } }
`;

export default function SponsorsManager() {
  const [sponsors, setSponsors] = useState([]);
  const [competitions, setCompetitions] = useState([]);
  const [form, setForm] = useState(empty);
  const [editing, setEditing] = useState(null);
  const [banner, setBanner] = useState(null);
  const [logo, setLogo] = useState(null);
  const [bannerPreview, setBannerPreview] = useState('');
  const [logoPreview, setLogoPreview] = useState('');

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const bannerInput = useRef(null);
  const logoInput = useRef(null);
  const formRef = useRef(null);

  const load = useCallback(async () => {
    setLoading(true);

    try {
      const [list, comps] = await Promise.all([api('/admin/sponsors'), api('/admin/competition-tools')]);
      setSponsors(list.sponsors || []);
      setCompetitions(comps.competitions || []);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!banner) return undefined;
    const url = URL.createObjectURL(banner);
    setBannerPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [banner]);

  useEffect(() => {
    if (!logo) return undefined;
    const url = URL.createObjectURL(logo);
    setLogoPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [logo]);

  const pick = (setter, previewSetter) => event => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Use a JPG, PNG or WEBP image.');
      return;
    }

    if (file.size > MAX_BYTES) {
      setError('That image is larger than 5 MB.');
      return;
    }

    setError('');
    setter(file);
    if (!file) previewSetter('');
  };

  function reset() {
    setForm(empty);
    setEditing(null);
    setBanner(null);
    setLogo(null);
    setBannerPreview('');
    setLogoPreview('');
    if (bannerInput.current) bannerInput.current.value = '';
    if (logoInput.current) logoInput.current.value = '';
  }

  function startEdit(sponsor) {
    setEditing(sponsor);
    setForm({
      name: sponsor.name,
      tagline: sponsor.tagline || '',
      websiteUrl: sponsor.websiteUrl || '',
      scope: sponsor.scope,
      competition: sponsor.competition?._id || '',
      startsAt: dateInput(sponsor.startsAt),
      endsAt: dateInput(sponsor.endsAt),
      active: sponsor.active,
      sortOrder: String(sponsor.sortOrder ?? 0)
    });
    setBanner(null);
    setLogo(null);
    setBannerPreview(sponsor.bannerUrl || '');
    setLogoPreview(sponsor.logoUrl || '');
    setMessage('');
    setError('');
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function submit(event) {
    event.preventDefault();
    setError('');
    setMessage('');

    if (!editing && !banner && !logo) {
      setError('Add a banner image or a logo for this sponsor.');
      return;
    }

    if (form.scope === 'competition' && !form.competition) {
      setError('Choose the competition this sponsor belongs to.');
      return;
    }

    const data = new FormData();
    Object.entries(form).forEach(([key, value]) => data.append(key, value === null ? '' : String(value)));
    if (banner) data.append('banner', banner);
    if (logo) data.append('logo', logo);

    setSaving(true);

    try {
      const result = await api(editing ? `/admin/sponsors/${editing._id}` : '/admin/sponsors', {
        method: editing ? 'PATCH' : 'POST',
        body: data
      });

      setMessage(result.message);
      reset();
      await load();
    } catch (e) {
      setError(e.message || 'Could not save the sponsor.');
    } finally {
      setSaving(false);
    }
  }

  async function toggle(sponsor) {
    setError('');

    try {
      const data = new FormData();
      data.append('active', String(!sponsor.active));
      await api(`/admin/sponsors/${sponsor._id}`, { method: 'PATCH', body: data });
      await load();
    } catch (e) {
      setError(e.message);
    }
  }

  async function remove(sponsor) {
    if (!window.confirm(`Remove ${sponsor.name}? Its images will be deleted.`)) return;

    try {
      await api(`/admin/sponsors/${sponsor._id}`, { method: 'DELETE' });
      if (editing?._id === sponsor._id) reset();
      await load();
    } catch (e) {
      setError(e.message);
    }
  }

  const totals = useMemo(
    () => ({
      live: sponsors.filter(s => stateOf(s) === 'live').length,
      impressions: sponsors.reduce((sum, s) => sum + (s.impressions || 0), 0),
      clicks: sponsors.reduce((sum, s) => sum + (s.clicks || 0), 0)
    }),
    [sponsors]
  );

  return (
    <>
      <style>{css}</style>

      <div className="admin-section-heading">
        <div>
          <span className="admin-kicker">PARTNERS</span>
          <h2>Sponsors</h2>
          <p>
            Add sponsor banners for the whole site or for one competition. They also appear on match sheets and on
            shareable result images.
          </p>
        </div>

        <button type="button" className="admin-refresh" onClick={load} disabled={loading}>
          <RefreshCw size={16} />
          <span>Reload</span>
        </button>
      </div>

      {error && (
        <div className="admin-alert error">
          <AlertCircle size={18} /> {error}
        </div>
      )}
      {message && (
        <div className="admin-alert success">
          <Check size={18} /> {message}
        </div>
      )}

      <div className="admin-stat-grid" style={{ marginBottom: 18 }}>
        <article className="admin-stat">
          <div className="admin-stat-icon"><Megaphone size={21} /></div>
          <span>LIVE SPONSORS</span>
          <strong>{totals.live}</strong>
        </article>
        <article className="admin-stat">
          <div className="admin-stat-icon"><Eye size={21} /></div>
          <span>BANNER VIEWS</span>
          <strong>{totals.impressions.toLocaleString('en-NG')}</strong>
        </article>
        <article className="admin-stat">
          <div className="admin-stat-icon"><MousePointerClick size={21} /></div>
          <span>CLICKS</span>
          <strong>{totals.clicks.toLocaleString('en-NG')}</strong>
        </article>
      </div>

      <div className="admin-form-card" ref={formRef}>
        <h3>
          <Plus size={19} /> {editing ? `Edit ${editing.name}` : 'Add a sponsor'}
        </h3>

        <form className="admin-form" onSubmit={submit}>
          <label>
            Sponsor name
            <input required maxLength={80} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
          </label>

          <label>
            Tagline (optional)
            <input maxLength={120} value={form.tagline} onChange={e => setForm({ ...form, tagline: e.target.value })} />
          </label>

          <label>
            Website (https)
            <input
              type="url"
              placeholder="https://example.com"
              value={form.websiteUrl}
              onChange={e => setForm({ ...form, websiteUrl: e.target.value })}
            />
          </label>

          <label>
            Show on
            <select value={form.scope} onChange={e => setForm({ ...form, scope: e.target.value })}>
              <option value="all">Whole site and every competition</option>
              <option value="competition">One competition only</option>
            </select>
          </label>

          {form.scope === 'competition' && (
            <label>
              Competition
              <select required value={form.competition} onChange={e => setForm({ ...form, competition: e.target.value })}>
                <option value="">Select competition</option>
                {competitions.map(c => (
                  <option key={c._id} value={c._id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
          )}

          <label>
            Starts (optional)
            <input type="date" value={form.startsAt} onChange={e => setForm({ ...form, startsAt: e.target.value })} />
          </label>

          <label>
            Ends (optional)
            <input type="date" value={form.endsAt} onChange={e => setForm({ ...form, endsAt: e.target.value })} />
          </label>

          <label>
            Display order
            <input
              type="number"
              min="-999"
              max="999"
              value={form.sortOrder}
              onChange={e => setForm({ ...form, sortOrder: e.target.value })}
            />
            <span className="sm-hint">Lower numbers show first.</span>
          </label>

          <label style={{ display: 'flex', flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'flex-start' }}>
            <input
              type="checkbox"
              style={{ width: 'auto' }}
              checked={form.active}
              onChange={e => setForm({ ...form, active: e.target.checked })}
            />
            Active (visible on the site)
          </label>

          <div className="sm-uploads">
            <div className="sm-drop" onClick={() => bannerInput.current?.click()}>
              <strong>Banner image</strong>
              <div className="sm-preview">
                {bannerPreview ? <img src={bannerPreview} alt="Banner preview" /> : <span><ImagePlus size={20} /> Choose banner</span>}
              </div>
              <span className="sm-hint">Wide image, about 1200 x 300 px (4:1). JPG, PNG or WEBP, up to 5 MB.</span>
              <input ref={bannerInput} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={pick(setBanner, setBannerPreview)} />
            </div>

            <div className="sm-drop" onClick={() => logoInput.current?.click()}>
              <strong>Logo (optional)</strong>
              <div className="sm-preview">
                {logoPreview ? <img src={logoPreview} alt="Logo preview" /> : <span><ImagePlus size={20} /> Choose logo</span>}
              </div>
              <span className="sm-hint">Square or wide logo on a plain background. Used on match sheets and result images.</span>
              <input ref={logoInput} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={pick(setLogo, setLogoPreview)} />
            </div>
          </div>

          <div className="wide" style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button className="admin-primary" type="submit" disabled={saving}>
              {saving ? 'Saving...' : editing ? 'Save changes' : 'Add sponsor'}
            </button>
            {editing && (
              <button type="button" className="sm-btn" onClick={reset}>
                <X size={13} /> Cancel editing
              </button>
            )}
          </div>
        </form>
      </div>

      <div className="admin-section-heading" style={{ marginTop: 26 }}>
        <div>
          <h2>All sponsors</h2>
        </div>
      </div>

      {loading && !sponsors.length ? (
        <div className="admin-empty">Loading sponsors...</div>
      ) : !sponsors.length ? (
        <div className="admin-empty">No sponsors yet. Add the first one above.</div>
      ) : (
        <div className="sm-grid">
          {sponsors.map(sponsor => {
            const state = stateOf(sponsor);
            const ctr = sponsor.impressions ? ((sponsor.clicks / sponsor.impressions) * 100).toFixed(1) : '0.0';

            return (
              <article className="sm-card" key={sponsor._id}>
                <div className="sm-banner">
                  {sponsor.bannerUrl ? <img src={sponsor.bannerUrl} alt={`${sponsor.name} banner`} /> : sponsor.logoUrl ? <img src={sponsor.logoUrl} alt="" style={{ objectFit: 'contain' }} /> : 'No image'}
                </div>

                <div className="sm-body">
                  <h4>
                    {sponsor.name} <span className={`sm-pill ${state}`}>{state}</span>
                  </h4>

                  <div className="sm-meta">
                    {sponsor.scope === 'all' ? 'Whole site and every competition' : `Competition: ${sponsor.competition?.name || 'Unknown'}`}
                    {sponsor.endsAt ? ` | ends ${new Date(sponsor.endsAt).toLocaleDateString('en-NG', { dateStyle: 'medium' })}` : ''}
                  </div>

                  <div className="sm-stats">
                    <span><Eye size={13} /> {sponsor.impressions.toLocaleString('en-NG')} views</span>
                    <span><MousePointerClick size={13} /> {sponsor.clicks.toLocaleString('en-NG')} clicks ({ctr}%)</span>
                  </div>

                  <div className="sm-actions">
                    <button type="button" className="sm-btn" onClick={() => startEdit(sponsor)}>
                      <Pencil size={13} /> Edit
                    </button>
                    <button type="button" className="sm-btn" onClick={() => toggle(sponsor)}>
                      {sponsor.active ? <Pause size={13} /> : <Play size={13} />} {sponsor.active ? 'Pause' : 'Resume'}
                    </button>
                    <button type="button" className="sm-btn danger" onClick={() => remove(sponsor)}>
                      <Trash2 size={13} /> Remove
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </>
  );
}
