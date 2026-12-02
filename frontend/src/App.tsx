import { useCallback, useEffect, useState } from "react";
import { ArrowDownToLine, ArrowRight, CalendarDays, ChevronLeft, ChevronRight, Heart, Image as ImageIcon, LoaderCircle, Menu, Moon, MessageCircle, Send, Trash2, X } from "lucide-react";

type CommentLanguage = "en" | "hi" | "gu";
type Photo = { id: string; media_url: string; caption?: string | null; taken_at?: string | null; published_at?: string | null; like_count?: number; liked_by_visitor?: boolean };
type Announcement = { id: string; title?: string; message?: string; poster_media_url?: string | null; published_at?: string | null };
type PhotoResponse = { data?: Photo[] };
type PhotoComment = { id: string; commentId: string | null; body: string; created_at: string; ownedByVisitor: boolean };
type CommentsResponse = { data?: PhotoComment[] };

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, "") ?? "";
const API = API_BASE ? `${API_BASE}/api/v1` : "/api/v1";
const PAGE_SIZE = 18;
// The language selector will be connected here when that feature is built.
const COMMENT_LANGUAGE: CommentLanguage = "en";
const PREDEFINED_COMMENTS: Record<CommentLanguage, { id: string; text: string }[]> = {
  en: [
    { id: "1", text: "Har Har Mahadev" },
    { id: "2", text: "Om Namah Shivaya" },
    { id: "3", text: "Jai Bholenath" },
    { id: "4", text: "Jai Mahakal" },
    { id: "5", text: "May Mahadev bless everyone" },
    { id: "6", text: "Jay Shiv Shambhu" }
  ],
  hi: [
    { id: "1", text: "हर हर महादेव" },
    { id: "2", text: "ॐ नमः शिवाय" },
    { id: "3", text: "जय भोलेनाथ" },
    { id: "4", text: "जय महाकाल" },
    { id: "5", text: "महादेव सबका कल्याण करें" },
    { id: "6", text: "जय शिव शंभू" }
  ],
  gu: [
    { id: "1", text: "હર હર મહાદેવ" },
    { id: "2", text: "ૐ નમઃ શિવાય" },
    { id: "3", text: "જય ભોળેનાથ" },
    { id: "4", text: "જય મહાકાલ" },
    { id: "5", text: "મહાદેવ સૌનું કલ્યાણ કરે" },
    { id: "6", text: "જય શિવ શંભુ" }
  ]
};

function visitorId() {
  const key = "mankaleshwar_visitor_id";
  let id = localStorage.getItem(key);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(key, id);
  }
  return id;
}

function prettyDate(value?: string | null) {
  if (!value) return "Recent darshan";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Recent darshan" : new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "long", year: "numeric" }).format(date);
}

export default function App() {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [activePhoto, setActivePhoto] = useState<Photo | null>(null);
  const [liked, setLiked] = useState<string[]>([]);
  const [likeBusy, setLikeBusy] = useState<string[]>([]);
  const [expandedCommentsPhotoId, setExpandedCommentsPhotoId] = useState<string | null>(null);
  const [commentsByPhoto, setCommentsByPhoto] = useState<Record<string, PhotoComment[]>>({});
  const [commentsLoadingFor, setCommentsLoadingFor] = useState<string[]>([]);
  const [commentsErrors, setCommentsErrors] = useState<Record<string, string>>({});
  const [selectedComments, setSelectedComments] = useState<Record<string, string>>({});
  const [commentBusyFor, setCommentBusyFor] = useState<string[]>([]);
  const [mobileMenu, setMobileMenu] = useState(false);

  const loadPhotos = useCallback(async (reset = false) => {
    const nextOffset = reset ? 0 : offset;
    reset ? setLoading(true) : setLoadingMore(true);
    setError("");
    try {
      const params = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(nextOffset), visitorId: visitorId() });
      if (from) params.set("from", from);
      if (to) params.set("to", to);
      const response = await fetch(`${API}/photos?${params.toString()}`);
      if (!response.ok) throw new Error(response.status === 503 ? "The photo service is temporarily unavailable. Please try again shortly." : "We couldn't load the photographs.");
      const payload = await response.json() as PhotoResponse;
      const batch = Array.isArray(payload.data) ? payload.data : [];
      setPhotos(current => reset ? batch : [...current, ...batch]);
      setLiked(current => {
        const next = reset ? [] : [...current];
        for (const photo of batch) {
          if (photo.liked_by_visitor && !next.includes(photo.id)) next.push(photo.id);
          if (!photo.liked_by_visitor) {
            const index = next.indexOf(photo.id);
            if (index >= 0) next.splice(index, 1);
          }
        }
        return next;
      });
      setOffset(nextOffset + batch.length);
      setHasMore(batch.length === PAGE_SIZE);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, [from, to, offset]);

  useEffect(() => { void loadPhotos(true); }, [from, to]);
  useEffect(() => {
    fetch(`${API}/announcements?limit=3&offset=0`)
      .then(response => response.ok ? response.json() : null)
      .then(data => setAnnouncements(Array.isArray(data?.data) ? data.data : Array.isArray(data) ? data : []))
      .catch(() => setAnnouncements([]));
  }, []);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setActivePhoto(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  async function loadPhotoComments(photoId: string) {
    if (commentsByPhoto[photoId] || commentsLoadingFor.includes(photoId)) return;
    setCommentsLoadingFor(current => [...current, photoId]);
    setCommentsErrors(current => ({ ...current, [photoId]: "" }));
    const params = new URLSearchParams({ visitorId: visitorId(), language: COMMENT_LANGUAGE });
    try {
      const response = await fetch(`${API}/photos/${photoId}/comments?${params.toString()}`);
      if (!response.ok) throw new Error("Comments couldn't be loaded.");
      const payload = await response.json() as CommentsResponse;
      setCommentsByPhoto(current => ({ ...current, [photoId]: Array.isArray(payload.data) ? payload.data : [] }));
    } catch (err) {
      setCommentsErrors(current => ({ ...current, [photoId]: err instanceof Error ? err.message : "Comments couldn't be loaded." }));
    } finally {
      setCommentsLoadingFor(current => current.filter(id => id !== photoId));
    }
  }

  function togglePhotoComments(photo: Photo) {
    if (expandedCommentsPhotoId === photo.id) {
      setExpandedCommentsPhotoId(null);
      return;
    }
    setExpandedCommentsPhotoId(photo.id);
    void loadPhotoComments(photo.id);
  }

  async function postComment(photoId: string) {
    const commentId = selectedComments[photoId];
    if (!commentId || commentBusyFor.includes(photoId)) return;
    setCommentBusyFor(current => [...current, photoId]);
    setCommentsErrors(current => ({ ...current, [photoId]: "" }));
    try {
      const response = await fetch(`${API}/photos/${photoId}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ visitorId: visitorId(), commentId, language: COMMENT_LANGUAGE })
      });
      if (!response.ok) throw new Error(response.status === 429 ? "Please wait a moment before posting another comment." : "Your comment couldn't be posted.");
      const payload = await response.json() as { data?: PhotoComment };
      if (payload.data) setCommentsByPhoto(current => ({ ...current, [photoId]: [payload.data!, ...(current[photoId] || [])] }));
      setSelectedComments(current => ({ ...current, [photoId]: "" }));
    } catch (err) {
      setCommentsErrors(current => ({ ...current, [photoId]: err instanceof Error ? err.message : "Your comment couldn't be posted." }));
    } finally {
      setCommentBusyFor(current => current.filter(id => id !== photoId));
    }
  }

  async function deleteComment(photoId: string, comment: PhotoComment) {
    if (!comment.ownedByVisitor) return;
    setCommentsErrors(current => ({ ...current, [photoId]: "" }));
    try {
      const response = await fetch(`${API}/photos/${photoId}/comments/${comment.id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ visitorId: visitorId() })
      });
      if (!response.ok) throw new Error();
      setCommentsByPhoto(current => ({ ...current, [photoId]: (current[photoId] || []).filter(item => item.id !== comment.id) }));
    } catch {
      setCommentsErrors(current => ({ ...current, [photoId]: "This comment couldn't be deleted. Please try again." }));
    }
  }

  function updatePhotoLike(photoId: string, count: number, isLiked: boolean) {
    setPhotos(current => current.map(photo => photo.id === photoId ? { ...photo, like_count: count, liked_by_visitor: isLiked } : photo));
    setActivePhoto(current => current?.id === photoId ? { ...current, like_count: count, liked_by_visitor: isLiked } : current);
    setLiked(current => isLiked ? (current.includes(photoId) ? current : [...current, photoId]) : current.filter(id => id !== photoId));
  }

  async function likePhoto(photo: Photo) {
    if (likeBusy.includes(photo.id)) return;
    const currentlyLiked = liked.includes(photo.id);
    setLikeBusy(current => [...current, photo.id]);
    try {
      const response = await fetch(`${API}/photos/${photo.id}/likes`, {
        method: currentlyLiked ? "DELETE" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ visitorId: visitorId() })
      });
      if (!response.ok) throw new Error();
      const result = await response.json() as { liked: boolean; likeCount: number };
      updatePhotoLike(photo.id, result.likeCount, result.liked);
    } catch {
      setError("Your like couldn't be updated. Please try again.");
    } finally {
      setLikeBusy(current => current.filter(id => id !== photo.id));
    }
  }

  async function postComment() {
    if (!activePhoto || !selectedComment || commentBusy) return;
    setCommentBusy(true);
    setCommentsError("");
    try {
      const response = await fetch(`${API}/photos/${activePhoto.id}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ visitorId: visitorId(), commentId: selectedComment, language: COMMENT_LANGUAGE })
      });
      if (!response.ok) throw new Error(response.status === 429 ? "Please wait a moment before posting another comment." : "Your comment couldn't be posted.");
      const payload = await response.json() as { data?: PhotoComment };
      if (payload.data) setComments(current => [payload.data!, ...current]);
      setSelectedComment("");
    } catch (err) {
      setCommentsError(err instanceof Error ? err.message : "Your comment couldn't be posted.");
    } finally {
      setCommentBusy(false);
    }
  }

  async function deleteComment(comment: PhotoComment) {
    if (!activePhoto || !comment.ownedByVisitor) return;
    setCommentsError("");
    try {
      const response = await fetch(`${API}/photos/${activePhoto.id}/comments/${comment.id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ visitorId: visitorId() })
      });
      if (!response.ok) throw new Error();
      setComments(current => current.filter(item => item.id !== comment.id));
    } catch {
      setCommentsError("This comment couldn't be deleted. Please try again.");
    }
  }

  return <div className="site-shell">
    <div className="topline"><span>ॐ नमः शिवाय</span><span className="topline-right">A place of devotion, peace &amp; faith</span></div>
    <header className="header">
      <a className="brand" href="#home"><span className="brand-mark">ॐ</span><span><strong>Mankaleshwar</strong><small>MAHADEV TEMPLE</small></span></a>
      <button className="menu-toggle" onClick={() => setMobileMenu(!mobileMenu)} aria-label="Toggle navigation"><Menu size={22}/></button>
      <nav className={mobileMenu ? "nav nav-open" : "nav"}>
        <a href="#home" onClick={() => setMobileMenu(false)}>Home</a><a href="#darshan" onClick={() => setMobileMenu(false)}>Darshan</a><a href="#announcements" onClick={() => setMobileMenu(false)}>Announcements</a><a className="nav-cta" href="#darshan" onClick={() => setMobileMenu(false)}>View latest photos <ArrowRight size={15}/></a>
      </nav>
    </header>
    <main id="home">
      <section className="hero">
        <div className="hero-content"><div className="eyebrow"><span className="eyebrow-line"/>DIVINE PRESENCE · ETERNAL BLESSINGS</div><h1>Find your peace<br/>in <em>Mahadev.</em></h1><p className="hero-copy">A sacred space to feel connected, wherever life takes you. Experience the blessings and moments of Mankaleshwar Mahadev.</p><a className="primary-btn" href="#darshan">Experience Darshan <ArrowRight size={17}/></a><div className="hero-mantra"><span>ॐ</span><span>Har Har Mahadev</span><i/></div></div>
        <div className="hero-art" aria-hidden="true"><div className="mandala mandala-one"/><div className="mandala mandala-two"/><div className="hero-symbol">ॐ</div><div className="hero-caption"><span className="caption-dot"/> DIVINITY IN EVERY MOMENT</div></div><div className="hero-bottom">SCROLL TO EXPLORE <span className="scroll-line"/></div>
      </section>
      <section className="intro-strip"><div className="intro-icon"><Moon size={22}/></div><p><strong>May the blessings of Mahadev be with you.</strong> <span>Take a moment, pause, and connect with the divine.</span></p><span className="intro-om">ॐ</span></section>
      <section className="darshan-section section-wrap" id="darshan">
        <div className="section-heading"><div><div className="eyebrow dark"><span className="eyebrow-line"/>SACRED MOMENTS</div><h2>Darshan <em>Gallery</em></h2><p className="section-subtitle">Moments of devotion, captured for you to revisit anytime.</p></div><div className="photo-count"><ImageIcon size={17}/>Temple photographs</div></div>
        <div className="filter-bar"><div className="filter-label"><CalendarDays size={17}/>Find darshan by date</div><label>FROM<input type="date" value={from} max={to || undefined} onChange={event => setFrom(event.target.value)}/></label><label>TO<input type="date" value={to} min={from || undefined} onChange={event => setTo(event.target.value)}/></label>{(from || to) && <button className="clear-filter" onClick={() => { setFrom(""); setTo(""); }}>Clear dates <X size={14}/></button>}</div>
        {error && <div className="notice" role="status">{error}</div>}
        {loading ? <div className="loading-state"><LoaderCircle className="spin" size={27}/><span>Bringing you the latest darshan…</span></div> : photos.length === 0 ? <div className="empty-state"><div className="empty-icon">ॐ</div><h3>{from || to ? "No darshan found for these dates" : "New moments of darshan are on their way"}</h3><p>{from || to ? "Try another date range to explore temple photographs." : "Published temple photographs will appear here as they are shared."}</p></div> : <div className="photo-grid">
          {photos.filter(photo => photo.media_url).map((photo, index) => <article className="photo-card" key={photo.id}>
            <button className="photo-image" onClick={() => setActivePhoto(photo)} aria-label="Open photograph"><img src={photo.media_url} alt={photo.caption || "Mankaleshwar Mahadev temple darshan"} loading={index < 3 ? "eager" : "lazy"}/><span className="image-overlay"><span>View darshan <ArrowRight size={15}/></span></span></button>
            <div className="photo-info"><div><span className="photo-date">{prettyDate(photo.taken_at || photo.published_at)}</span><p>{photo.caption || "A moment of divine grace"}</p></div><div className="photo-actions"><button className={liked.includes(photo.id) ? "like-btn liked" : "like-btn"} onClick={() => void likePhoto(photo)} disabled={likeBusy.includes(photo.id)} aria-label={liked.includes(photo.id) ? "Unlike photograph" : "Like photograph"}><Heart size={16} fill={liked.includes(photo.id) ? "currentColor" : "none"}/><span>{photo.like_count ?? 0}</span></button><button className={expandedCommentsPhotoId === photo.id ? "comment-toggle active" : "comment-toggle"} onClick={() => togglePhotoComments(photo)} aria-expanded={expandedCommentsPhotoId === photo.id} aria-label="Show comments"><MessageCircle size={16}/><span>Comment</span></button></div></div>
            {expandedCommentsPhotoId === photo.id && <section className="inline-comments" aria-label="Photo comments">
              <div className="comments-heading"><h3><MessageCircle size={17}/> Devotee comments</h3><span>{(commentsByPhoto[photo.id] || []).length} {(commentsByPhoto[photo.id] || []).length === 1 ? "comment" : "comments"}</span></div>
              <p className="comments-help">Choose a message to share your devotion.</p>
              <div className="comment-options">{PREDEFINED_COMMENTS[COMMENT_LANGUAGE].map(option => <button type="button" key={option.id} className={selectedComments[photo.id] === option.id ? "comment-option selected" : "comment-option"} onClick={() => setSelectedComments(current => ({ ...current, [photo.id]: current[photo.id] === option.id ? "" : option.id }))} aria-pressed={selectedComments[photo.id] === option.id}>{option.text}</button>)}</div>
              <div className="comment-submit-row"><span>No custom text</span><button type="button" className="comment-submit" onClick={() => void postComment(photo.id)} disabled={!selectedComments[photo.id] || commentBusyFor.includes(photo.id)}>{commentBusyFor.includes(photo.id) ? <LoaderCircle className="spin" size={15}/> : <Send size={15}/>}Post comment</button></div>
              {commentsErrors[photo.id] && <p className="comments-error" role="status">{commentsErrors[photo.id]}</p>}
              <div className="comment-list">
                {commentsLoadingFor.includes(photo.id) ? <p className="comments-empty">Loading comments…</p> : (commentsByPhoto[photo.id] || []).length === 0 ? <p className="comments-empty">No comments yet. Be the first to share a prayer.</p> : (commentsByPhoto[photo.id] || []).map(comment => <article className="comment-item" key={comment.id}><div><p>{comment.body}</p><time>{prettyDate(comment.created_at)}</time></div>{comment.ownedByVisitor && <button type="button" className="comment-delete" onClick={() => void deleteComment(photo.id, comment)} aria-label="Delete your comment" title="Delete your comment"><Trash2 size={15}/></button>}</article>)}
              </div>
            </section>}
          </article>)}
        </div>}
        {!loading && hasMore && photos.length > 0 && <div className="load-more-wrap"><button className="secondary-btn" onClick={() => void loadPhotos(false)} disabled={loadingMore}>{loadingMore ? <LoaderCircle className="spin" size={16}/> : null}Load more darshan <ChevronRight size={16}/></button></div>}
      </section>
      {announcements.length > 0 && <section className="announcements-section" id="announcements"><div className="section-wrap"><div className="section-heading"><div><div className="eyebrow"><span className="eyebrow-line"/>FROM THE TEMPLE</div><h2>Temple <em>Announcements</em></h2><p className="section-subtitle">Stay connected with upcoming celebrations and sacred occasions.</p></div></div><div className="announcement-grid">{announcements.map(item => <article className="announcement-card" key={item.id}>{item.poster_media_url && <img src={item.poster_media_url} alt={item.title || "Temple announcement poster"}/>}<div><span className="announcement-date">{prettyDate(item.published_at)}</span><h3>{item.title || "Temple announcement"}</h3><p>{item.message || ""}</p></div></article>)}</div></div></section>}
      <section className="closing"><div className="closing-om">ॐ</div><p className="closing-mantra">हर हर महादेव</p><h2>May peace be with you.</h2><p>May every heart find strength, every soul find calm, and every day begin with the blessings of Mahadev.</p><a href="#home">Back to top <ChevronLeft size={15}/></a></section>
    </main>
    <footer className="footer"><a className="footer-brand" href="#home">MANKALESHWAR MAHADEV</a><span>Made with devotion · ॐ नमः शिवाय</span><span>© {new Date().getFullYear()} Mankaleshwar Mahadev Temple</span></footer>
    {activePhoto && <div className="lightbox" role="dialog" aria-modal="true" aria-label="Photograph viewer" onClick={() => setActivePhoto(null)}>
      <button className="lightbox-close" onClick={() => setActivePhoto(null)} aria-label="Close"><X size={22}/></button>
      <div className="lightbox-content" onClick={event => event.stopPropagation()}>
        <img src={activePhoto.media_url} alt={activePhoto.caption || "Mankaleshwar Mahadev darshan"}/>
        <div className="lightbox-details"><div><span>{prettyDate(activePhoto.taken_at || activePhoto.published_at)}</span><p>{activePhoto.caption || "A moment of divine grace"}</p></div>
          <div className="lightbox-actions"><button className={liked.includes(activePhoto.id) ? "lightbox-like liked" : "lightbox-like"} onClick={() => void likePhoto(activePhoto)} disabled={likeBusy.includes(activePhoto.id)}><Heart size={17} fill={liked.includes(activePhoto.id) ? "currentColor" : "none"}/>{activePhoto.like_count ?? 0} {liked.includes(activePhoto.id) ? "Liked" : "Like"}</button><a className="download-btn" href={`${API}/photos/${activePhoto.id}/download`}><ArrowDownToLine size={17}/>Download</a></div>
        </div>

      </div>
    </div>}
  </div>;
}
