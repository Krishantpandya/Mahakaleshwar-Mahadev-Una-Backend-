import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { ArrowUpRight, CalendarDays, CheckCircle2, CloudUpload, ImagePlus, LogOut, LockKeyhole, Moon, ShieldCheck, Sun, UploadCloud } from "lucide-react";

type Admin = { id: string; email: string };
type Photo = {
  id: string;
  mime_type: string;
  file_size_bytes: number;
  caption: string | null;
  photo_date: string;
  uploaded_at: string;
  published_at: string;
  media_url: string;
};

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");
const apiUrl = (path: string) => `${API_BASE}/api/v1${path}`;
const today = () => {
  const d = new Date();
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-");
};

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(apiUrl(path), { ...init, credentials: "include" });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.message || payload.error || `Request failed (${response.status})`);
  return payload as T;
}

function App() {
  const [admin, setAdmin] = useState<Admin | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [photoDate, setPhotoDate] = useState(today());
  const [caption, setCaption] = useState("");
  const [preview, setPreview] = useState("");
  const [uploading, setUploading] = useState(false);
  const [loginBusy, setLoginBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [lastUploaded, setLastUploaded] = useState<Photo | null>(null);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    request<{ authenticated: boolean; admin: Admin }>("/admin/auth/me")
      .then((result) => setAdmin(result.admin))
      .catch(() => setAdmin(null))
      .finally(() => setCheckingSession(false));
  }, []);

  useEffect(() => {
    if (!file) { setPreview(""); return; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const fileSize = useMemo(() => file ? `${(file.size / (1024 * 1024)).toFixed(2)} MB` : "", [file]);

  async function handleLogin(event: FormEvent) {
    event.preventDefault();
    setError(""); setMessage(""); setLoginBusy(true);
    try {
      const result = await request<{ admin: Admin }>("/admin/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password })
      });
      setAdmin(result.admin);
      setPassword("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to sign in.");
    } finally { setLoginBusy(false); }
  }

  async function handleLogout() {
    try { await request("/admin/auth/logout", { method: "POST" }); }
    finally { setAdmin(null); setLastUploaded(null); setMessage(""); setError(""); }
  }

  function acceptFile(candidate?: File) {
    setError(""); setMessage("");
    if (!candidate) return;
    const accepted = ["image/jpeg", "image/png", "image/webp", "image/avif"];
    if (!accepted.includes(candidate.type)) { setError("Choose a JPEG, PNG, WebP, or AVIF image."); return; }
    if (candidate.size > 20 * 1024 * 1024) { setError("Image must be 20 MB or smaller."); return; }
    setFile(candidate);
  }

  async function handleUpload(event: FormEvent) {
    event.preventDefault();
    if (!file) { setError("Select an image before publishing."); return; }
    if (!photoDate) { setError("Choose the date the photo belongs to."); return; }
    setError(""); setMessage(""); setUploading(true);
    const form = new FormData();
    form.append("image", file);
    form.append("photoDate", photoDate);
    if (caption.trim()) form.append("caption", caption.trim());
    try {
      const result = await request<{ data: Photo }>("/admin/photos", { method: "POST", body: form });
      setLastUploaded(result.data);
      setMessage("Photo uploaded and published successfully.");
      setFile(null); setCaption(""); setPhotoDate(today());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Photo upload failed.");
    } finally { setUploading(false); }
  }

  if (checkingSession) return <div className="screen-center"><div className="loader" /><span>Checking secure session…</span></div>;

  if (!admin) return (
    <main className="login-shell">
      <div className="login-art">
        <div className="art-overlay" />
        <div className="temple-mark"><span>ॐ</span></div>
        <div className="art-copy"><p className="eyebrow">MANKALESHWAR MAHADEV</p><h1>Seva through<br /><em>every moment.</em></h1><p>A quiet space to care for the temple’s digital presence.</p></div>
        <div className="art-foot">SHRADDHA · SEVA · SHANTI</div>
      </div>
      <section className="login-panel">
        <div className="mobile-mark">ॐ</div>
        <div className="login-card">
          <div className="eyebrow dark">TEMPLE ADMINISTRATION</div>
          <h2>Welcome back</h2>
          <p className="muted">Sign in to manage temple photos and updates.</p>
          {error && <div className="alert error">{error}</div>}
          <form onSubmit={handleLogin} className="stack-form">
            <label>Email address<input type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)} placeholder="admin@example.com" /></label>
            <label>Password<input type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} placeholder="Enter your password" /></label>
            <button className="primary-btn full" disabled={loginBusy}>{loginBusy ? "Signing in…" : "Sign in securely"} <ArrowUpRight size={17} /></button>
          </form>
          <div className="secure-note"><LockKeyhole size={14} /> Protected with secure admin sessions</div>
        </div>
        <footer>© {new Date().getFullYear()} Mankaleshwar Mahadev Temple</footer>
      </section>
    </main>
  );

  return (
    <main className="admin-shell">
      <aside className="sidebar">
        <div className="brand"><div className="brand-symbol">ॐ</div><div><strong>MANKALESHWAR</strong><small>MAHADEV TEMPLE</small></div></div>
        <div className="side-label">WORKSPACE</div>
        <div className="nav-item active"><ImagePlus size={18} /> Manage Photos</div>
        <div className="sidebar-bottom"><div className="admin-avatar">{admin.email.slice(0, 1).toUpperCase()}</div><div className="admin-meta"><strong>Administrator</strong><small>{admin.email}</small></div><button className="icon-btn" onClick={handleLogout} aria-label="Sign out" title="Sign out"><LogOut size={17} /></button></div>
      </aside>
      <section className="workspace">
        <header className="topbar"><div><span className="breadcrumb">Workspace</span><span className="crumb-sep">/</span><strong>Manage Photos</strong></div><div className="status"><span /> Admin session active</div></header>
        <div className="content">
          <div className="page-heading"><div><div className="eyebrow dark">PHOTO LIBRARY</div><h1>Manage Photos</h1><p>Publish temple moments for devotees to experience and cherish.</p></div><div className="heading-icon"><Sun size={25} /></div></div>
          <div className="notice"><ShieldCheck size={19} /><span><strong>Secure publishing</strong><small>Only authenticated administrators can upload and publish photos.</small></span></div>
          <div className="section-title"><div><h2>Upload a photo</h2><p>Add a new image to the public homepage.</p></div><span className="published-tag"><span /> PUBLISHING LIVE</span></div>
          {error && <div className="alert error">{error}</div>}
          {message && <div className="alert success"><CheckCircle2 size={17} />{message}</div>}
          <form className="upload-layout" onSubmit={handleUpload}>
            <div className="upload-card">
              <div className="card-heading"><CloudUpload size={19} /><strong>Photo file</strong></div>
              <label className={`dropzone ${dragging ? "dragging" : ""} ${preview ? "has-preview" : ""}`}
                onDragOver={e => { e.preventDefault(); setDragging(true); }}
                onDragLeave={() => setDragging(false)}
                onDrop={e => { e.preventDefault(); setDragging(false); acceptFile(e.dataTransfer.files[0]); }}>
                {preview ? <><img src={preview} alt="Selected photo preview" /><div className="preview-overlay"><span>Change photo</span></div></> :
                  <div className="drop-content"><div className="upload-icon"><UploadCloud size={24} /></div><strong>Drop your image here</strong><span>or <u>browse files</u></span><small>JPEG, PNG, WebP or AVIF · Up to 20 MB</small></div>}
                <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={e => acceptFile(e.target.files?.[0])} />
              </label>
              {file && <div className="file-row"><div className="file-type">IMG</div><div className="file-info"><strong>{file.name}</strong><small>{fileSize}</small></div><button type="button" className="remove-file" onClick={() => setFile(null)}>Remove</button></div>}
            </div>
            <div className="details-card">
              <div className="card-heading"><CalendarDays size={19} /><strong>Photo details</strong></div>
              <label className="field-label">Photo date <span className="required">*</span><input type="date" value={photoDate} onChange={e => setPhotoDate(e.target.value)} required /></label>
              <p className="field-help">Choose when this photo belongs in the temple timeline. This is separate from the upload date.</p>
              <label className="field-label caption-label">Caption <span className="optional">(optional)</span><textarea rows={4} maxLength={1000} value={caption} onChange={e => setCaption(e.target.value)} placeholder="Add a short description for devotees…" /></label>
              <div className="char-count">{caption.length}/1000</div>
              <div className="publish-info"><CheckCircle2 size={16} /><span>Photos are published immediately after a successful upload.</span></div>
              <button className="primary-btn full publish-btn" disabled={uploading || !file}>{uploading ? "Uploading photo…" : "Upload & publish"} <ArrowUpRight size={17} /></button>
            </div>
          </form>
          {lastUploaded && <div className="result-card"><CheckCircle2 size={20} /><div><strong>Latest published photo</strong><p>{lastUploaded.caption || "No caption"} · Photo date: {lastUploaded.photo_date}</p></div><a href={lastUploaded.media_url} target="_blank" rel="noreferrer">View image <ArrowUpRight size={15} /></a></div>}
          <div className="limitation"><Moon size={17} /><span><strong>Photo history management</strong><small>The current backend supports secure upload and immediate publishing. An authenticated listing/edit/delete API is not yet present, so this screen does not pretend to manage older uploads.</small></span></div>
        </div>
      </section>
    </main>
  );
}

export default App;
