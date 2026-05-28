import { useState, useEffect, useRef, useCallback } from "react";

// ─── CONFIG ──────────────────────────────────────────────────────────────────
const BACKEND_URL = "http://127.0.0.1:8000";
const WS_URL      = "ws://127.0.0.1:8000";

// ─── HELPERS ─────────────────────────────────────────────────────────────────
const api = async (path, opts = {}) => {
  const token = localStorage.getItem("token");
  const headers = { ...(opts.headers || {}) };
  if (token) headers["Authorization"] = `Token ${token}`;
  if (opts.json) {
    headers["Content-Type"] = "application/json";
    opts.body = JSON.stringify(opts.json);
    delete opts.json;
  }
  const res = await fetch(`${BACKEND_URL}${path}`, { ...opts, headers });
  if (!res.ok) throw await res.json().catch(() => ({ detail: "Error" }));
  return res.json().catch(() => ({}));
};

const avatarLetter = (name) => (name || "?")[0].toUpperCase();

const timeStr = (ts) => {
  if (!ts) return "";
  try {
    const d = new Date(ts);
    if (isNaN(d)) return ts; // already formatted string like "03:45 PM"
    return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  } catch { return ts || ""; }
};

// ─── GLOBAL STYLES ───────────────────────────────────────────────────────────
const STYLE = `
  @import url('https://cdn.jsdelivr.net/npm/@tabler/icons-webfont@latest/tabler-icons.min.css');
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  :root {
    --green: #25D366; --green-dark: #128C7E; --sent-bg: #d9fdd3;
    --bg: #f0f2f5; --white: #fff; --border: #e9edef;
    --text: #111; --text2: #667781; --hover: #f5f6f6;
    --purple: #7F77DD; --blue: #378ADD;
  }
  html, body, #root { height: 100%; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: var(--bg); color: var(--text); overflow: hidden; }
  a { text-decoration: none; color: inherit; }
  button { cursor: pointer; font-family: inherit; }
  input, textarea, select { font-family: inherit; }

  .app-layout { display: flex; height: 100vh; overflow: hidden; }
  .sidebar { width: 360px; display: flex; flex-direction: column; border-right: 1px solid var(--border); background: var(--white); flex-shrink: 0; }
  .main-panel { flex: 1; display: flex; flex-direction: column; background: var(--bg); }

  .sidebar-header { display: flex; align-items: center; justify-content: space-between; padding: 10px 16px; background: var(--white); border-bottom: 1px solid var(--border); }
  .sidebar-title { font-size: 20px; font-weight: 600; color: var(--green-dark); }
  .header-actions { display: flex; gap: 6px; }
  .icon-btn { border: none; background: none; padding: 6px; border-radius: 50%; cursor: pointer; color: var(--text2); font-size: 20px; display: flex; align-items: center; justify-content: center; transition: background .15s; }
  .icon-btn:hover { background: var(--hover); }

  .search-wrap { padding: 8px 12px; background: var(--white); border-bottom: 1px solid var(--border); }
  .search-inner { position: relative; }
  .search-inner input { width: 100%; padding: 8px 12px 8px 36px; border-radius: 20px; border: none; background: var(--bg); font-size: 14px; color: var(--text); outline: none; }
  .search-inner i { position: absolute; left: 10px; top: 50%; transform: translateY(-50%); color: var(--text2); font-size: 16px; }

  .chat-list { flex: 1; overflow-y: auto; }
  .chat-list::-webkit-scrollbar { width: 4px; }
  .chat-list::-webkit-scrollbar-thumb { background: #ccc; border-radius: 4px; }
  .chat-item { display: flex; align-items: center; gap: 12px; padding: 10px 14px; cursor: pointer; border-bottom: 1px solid var(--border); transition: background .1s; }
  .chat-item:hover, .chat-item.active { background: var(--hover); }
  .chat-item-info { flex: 1; min-width: 0; }
  .chat-name-row { display: flex; justify-content: space-between; align-items: center; margin-bottom: 2px; }
  .chat-name { font-size: 15px; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .chat-time { font-size: 11px; color: var(--text2); flex-shrink: 0; margin-left: 8px; }
  .chat-preview { font-size: 13px; color: var(--text2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; display: flex; align-items: center; justify-content: space-between; }
  .unread-badge { background: var(--green); color: #fff; font-size: 11px; font-weight: 500; border-radius: 50%; min-width: 18px; height: 18px; display: flex; align-items: center; justify-content: center; padding: 0 4px; flex-shrink: 0; margin-left: 6px; }

  .avatar { border-radius: 50%; object-fit: cover; flex-shrink: 0; }
  .avatar-placeholder { border-radius: 50%; display: flex; align-items: center; justify-content: center; font-weight: 500; flex-shrink: 0; }
  .online-wrap { position: relative; flex-shrink: 0; }
  .online-dot { position: absolute; bottom: 1px; right: 1px; width: 10px; height: 10px; background: #25D366; border-radius: 50%; border: 2px solid #fff; }
  .offline-dot { position: absolute; bottom: 1px; right: 1px; width: 10px; height: 10px; background: #ccc; border-radius: 50%; border: 2px solid #fff; }

  .empty-panel { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; color: var(--text2); gap: 12px; background: var(--bg); }
  .empty-panel i { font-size: 56px; opacity: .25; }

  .btn { padding: 8px 18px; border-radius: 8px; border: none; font-size: 14px; font-weight: 500; cursor: pointer; transition: opacity .15s; }
  .btn-green { background: var(--green); color: #fff; }
  .btn-green:hover { opacity: .9; }
  .btn-outline { background: none; border: 1px solid var(--border); color: var(--text); padding: 7px 16px; border-radius: 8px; font-size: 14px; }
  .btn-outline:hover { background: var(--hover); }

  .form-group { margin-bottom: 16px; }
  .form-group label { display: block; font-size: 13px; font-weight: 500; color: var(--text2); margin-bottom: 5px; }
  .form-control { width: 100%; padding: 9px 12px; border: 1px solid var(--border); border-radius: 8px; font-size: 14px; color: var(--text); background: var(--white); outline: none; transition: border .15s; }
  .form-control:focus { border-color: var(--green); }
  .form-error { font-size: 12px; color: #e24b4a; margin-top: 4px; }

  .tabs { display: flex; border-bottom: 1px solid var(--border); background: var(--white); }
  .tab-btn { flex: 1; padding: 10px; border: none; background: none; font-size: 13px; font-weight: 500; color: var(--text2); cursor: pointer; border-bottom: 2px solid transparent; transition: all .15s; }
  .tab-btn.active { color: var(--green-dark); border-bottom-color: var(--green); }

  .alert { padding: 10px 14px; border-radius: 8px; font-size: 13px; margin-bottom: 12px; }
  .alert-error { background: #fcebeb; color: #a32d2d; border: 1px solid #f09595; }

  .chat-header { display: flex; align-items: center; gap: 12px; padding: 10px 18px; background: #fff; border-bottom: 1px solid #e9edef; flex-shrink: 0; }
  .chat-header-info { flex: 1; min-width: 0; }
  .chat-header-name { font-size: 16px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .chat-header-sub { font-size: 12px; color: #667781; }
  .chat-header-actions { display: flex; gap: 4px; }

  .messages-area { flex: 1; overflow-y: auto; padding: 16px; display: flex; flex-direction: column; gap: 4px; background: #efeae2; }
  .messages-area::-webkit-scrollbar { width: 5px; }
  .messages-area::-webkit-scrollbar-thumb { background: #ccc; border-radius: 4px; }

  .msg-row { display: flex; align-items: flex-end; gap: 8px; max-width: 72%; }
  .msg-row.sent { align-self: flex-end; flex-direction: row-reverse; }
  .msg-row.recv { align-self: flex-start; }
  .msg-avatar { width: 28px; height: 28px; border-radius: 50%; flex-shrink: 0; object-fit: cover; }
  .msg-avatar-ph { width: 28px; height: 28px; border-radius: 50%; background: #eeedfe; color: #534ab7; display: flex; align-items: center; justify-content: center; font-size: 11px; font-weight: 500; flex-shrink: 0; }
  .msg-bubble { padding: 8px 12px; border-radius: 12px; font-size: 14px; line-height: 1.5; max-width: 100%; word-break: break-word; }
  .msg-row.sent .msg-bubble { background: #d9fdd3; border-bottom-right-radius: 3px; }
  .msg-row.recv .msg-bubble { background: #fff; border-bottom-left-radius: 3px; }
  .msg-meta { font-size: 11px; color: #667781; margin-top: 3px; display: flex; align-items: center; gap: 4px; }
  .msg-row.sent .msg-meta { justify-content: flex-end; }
  .msg-sender { font-size: 12px; font-weight: 500; color: #128C7E; margin-bottom: 2px; }

  .input-row { display: flex; align-items: center; gap: 10px; padding: 10px 14px; background: #fff; border-top: 1px solid #e9edef; flex-shrink: 0; }
  .msg-input { flex: 1; border: none; background: #f0f2f5; border-radius: 24px; padding: 10px 16px; font-size: 14px; outline: none; resize: none; max-height: 80px; }
  .send-btn { width: 44px; height: 44px; border-radius: 50%; background: #25D366; border: none; display: flex; align-items: center; justify-content: center; cursor: pointer; flex-shrink: 0; transition: opacity .15s; }
  .send-btn:hover { opacity: .9; }
  .send-btn i { font-size: 20px; color: #fff; }
  .attach-btn { border: none; background: none; padding: 6px; border-radius: 50%; color: #667781; font-size: 22px; cursor: pointer; display: flex; }
  .attach-btn:hover { background: #f0f2f5; }
  .typing-bar { padding: 4px 20px; font-size: 12px; color: #25D366; height: 22px; background: #efeae2; }

  .file-attachment { display: flex; align-items: center; gap: 8px; padding: 8px 10px; background: rgba(0,0,0,.05); border-radius: 8px; margin-bottom: 4px; font-size: 13px; max-width: 280px; }
  .file-attachment a { color: #128C7E; word-break: break-all; }
  img.attachment-img { max-width: 220px; border-radius: 8px; display: block; cursor: pointer; }

  .panel-info { width: 280px; border-left: 1px solid #e9edef; background: #fff; overflow-y: auto; display: flex; flex-direction: column; }
  .panel-info-header { padding: 14px 16px; border-bottom: 1px solid #e9edef; font-weight: 600; font-size: 15px; }
  .member-row { display: flex; align-items: center; gap: 10px; padding: 10px 14px; border-bottom: 1px solid #f5f6f6; }

  .preview-overlay { display: flex; position: fixed; inset: 0; background: rgba(0,0,0,.85); z-index: 1000; align-items: center; justify-content: center; }
  .preview-overlay img { max-width: 90vw; max-height: 90vh; border-radius: 8px; }
`;

function injectStyles() {
  if (document.getElementById("chatapp-styles")) return;
  const el = document.createElement("style");
  el.id = "chatapp-styles";
  el.textContent = STYLE;
  document.head.appendChild(el);
}

// ─── AVATAR COMPONENTS ───────────────────────────────────────────────────────
function Avatar({ src, name, size = 46, bg = "#eeedfe", color = "#534ab7", style = {} }) {
  if (src) return <img src={src} className="avatar" width={size} height={size} style={{ ...style }} alt={name} />;
  return (
    <div className="avatar-placeholder"
      style={{ width: size, height: size, background: bg, color, fontSize: size * 0.3, ...style }}>
      {avatarLetter(name)}
    </div>
  );
}

function OnlineWrap({ src, name, isOnline, size = 46, bg, color }) {
  return (
    <div className="online-wrap">
      <Avatar src={src} name={name} size={size} bg={bg} color={color} />
      <span className={isOnline ? "online-dot" : "offline-dot"} />
    </div>
  );
}

// ─── LOGIN ───────────────────────────────────────────────────────────────────
function LoginPage({ onLogin, onGoRegister }) {
  const [form, setForm] = useState({ username: "", password: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError(""); setLoading(true);
    try {
      const data = await api("/api/auth/login/", { method: "POST", json: form });
      localStorage.setItem("token", data.token);
      onLogin(data.user);
    } catch (err) {
      setError(err.detail || "Invalid username or password.");
    } finally { setLoading(false); }
  };

  return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#f0f2f5" }}>
      <div style={{ background: "#fff", borderRadius: 16, padding: 40, width: "100%", maxWidth: 420, border: "1px solid #e9edef" }}>
        <div style={{ textAlign: "center", marginBottom: 28 }}>
          <div style={{ width: 56, height: 56, background: "#25D366", borderRadius: 16, display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 12px" }}>
            <i className="ti ti-message-2" style={{ fontSize: 28, color: "#fff" }} />
          </div>
          <h1 style={{ fontSize: 22, fontWeight: 600 }}>Welcome back</h1>
          <p style={{ fontSize: 14, color: "#667781", marginTop: 4 }}>Sign in to your account</p>
        </div>
        {error && <div className="alert alert-error">{error}</div>}
        <form onSubmit={submit}>
          <div className="form-group">
            <label>Username</label>
            <input className="form-control" placeholder="Enter username" value={form.username} autoFocus
              onChange={e => setForm(f => ({ ...f, username: e.target.value }))} />
          </div>
          <div className="form-group">
            <label>Password</label>
            <input type="password" className="form-control" placeholder="Enter password" value={form.password}
              onChange={e => setForm(f => ({ ...f, password: e.target.value }))} />
          </div>
          <button type="submit" className="btn btn-green" style={{ width: "100%", padding: 11, fontSize: 15 }} disabled={loading}>
            {loading ? "Signing in…" : "Sign In"}
          </button>
        </form>
        <p style={{ textAlign: "center", marginTop: 20, fontSize: 13, color: "#667781" }}>
          No account?{" "}
          <button onClick={onGoRegister} style={{ background: "none", border: "none", color: "#128C7E", fontWeight: 500, fontSize: 13, cursor: "pointer" }}>
            Create one
          </button>
        </p>
      </div>
    </div>
  );
}

// ─── REGISTER ────────────────────────────────────────────────────────────────
function RegisterPage({ onLogin, onGoLogin }) {
  const [form, setForm] = useState({ username: "", email: "", bio: "", password1: "", password2: "" });
  const [avatar, setAvatar] = useState(null);
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setErrors({}); setLoading(true);
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => fd.append(k, v));
      if (avatar) fd.append("avatar", avatar);
      const res = await fetch(`${BACKEND_URL}/api/auth/register/`, { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) { setErrors(data); return; }
      localStorage.setItem("token", data.token);
      onLogin(data.user);
    } catch { setErrors({ detail: "Registration failed." }); }
    finally { setLoading(false); }
  };

  return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#f0f2f5", padding: 20 }}>
      <div style={{ background: "#fff", borderRadius: 16, padding: 40, width: "100%", maxWidth: 460, border: "1px solid #e9edef" }}>
        <div style={{ textAlign: "center", marginBottom: 24 }}>
          <div style={{ width: 56, height: 56, background: "#25D366", borderRadius: 16, display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 12px" }}>
            <i className="ti ti-message-2" style={{ fontSize: 28, color: "#fff" }} />
          </div>
          <h1 style={{ fontSize: 22, fontWeight: 600 }}>Create account</h1>
        </div>
        {errors.detail && <div className="alert alert-error">{errors.detail}</div>}
        <form onSubmit={submit}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <div className="form-group">
              <label>Username</label>
              <input className="form-control" placeholder="Choose a username" value={form.username}
                onChange={e => setForm(f => ({ ...f, username: e.target.value }))} />
              {errors.username && <div className="form-error">{errors.username[0]}</div>}
            </div>
            <div className="form-group">
              <label>Email</label>
              <input type="email" className="form-control" placeholder="Email address" value={form.email}
                onChange={e => setForm(f => ({ ...f, email: e.target.value }))} />
            </div>
          </div>
          <div className="form-group">
            <label>Bio <span style={{ color: "#667781", fontWeight: 400 }}>(optional)</span></label>
            <input className="form-control" placeholder="Tell us about yourself..." value={form.bio}
              onChange={e => setForm(f => ({ ...f, bio: e.target.value }))} />
          </div>
          <div className="form-group">
            <label>Profile photo <span style={{ color: "#667781", fontWeight: 400 }}>(optional)</span></label>
            <input type="file" accept="image/*" className="form-control" style={{ padding: 6 }}
              onChange={e => setAvatar(e.target.files[0])} />
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <div className="form-group">
              <label>Password</label>
              <input type="password" className="form-control" placeholder="Password" value={form.password1}
                onChange={e => setForm(f => ({ ...f, password1: e.target.value }))} />
              {errors.password1 && <div className="form-error">{errors.password1[0]}</div>}
            </div>
            <div className="form-group">
              <label>Confirm</label>
              <input type="password" className="form-control" placeholder="Confirm password" value={form.password2}
                onChange={e => setForm(f => ({ ...f, password2: e.target.value }))} />
              {errors.password2 && <div className="form-error">{errors.password2[0]}</div>}
            </div>
          </div>
          <button type="submit" className="btn btn-green" style={{ width: "100%", padding: 11, fontSize: 15 }} disabled={loading}>
            {loading ? "Creating…" : "Create Account"}
          </button>
        </form>
        <p style={{ textAlign: "center", marginTop: 20, fontSize: 13, color: "#667781" }}>
          Already have an account?{" "}
          <button onClick={onGoLogin} style={{ background: "none", border: "none", color: "#128C7E", fontWeight: 500, fontSize: 13, cursor: "pointer" }}>
            Sign in
          </button>
        </p>
      </div>
    </div>
  );
}

// ─── SIDEBAR ─────────────────────────────────────────────────────────────────
// FIX: rooms is array of { room:{id,...}, display_name, display_avatar, other_user, last_msg, unread }
// We use rd.room.id as the key and for comparison with activeRoomId
function Sidebar({ currentUser, rooms, allUsers, activeRoomId, onSelectRoom, onStartDirect, onCreateGroup, onProfile, onLogout }) {
  const [tab, setTab] = useState("chats");
  const [chatQ, setChatQ] = useState("");
  const [peopleQ, setPeopleQ] = useState("");

  const filteredRooms = rooms.filter(rd => (rd.display_name || "").toLowerCase().includes(chatQ.toLowerCase()));
  const filteredUsers = allUsers.filter(u => u.username.toLowerCase().includes(peopleQ.toLowerCase()));

  return (
    <div className="sidebar">
      <div className="sidebar-header">
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div className="online-wrap">
            <Avatar src={currentUser?.avatar} name={currentUser?.username} size={36} bg="#e1f5ee" color="#0f6e56"
              style={{ border: "2px solid #25D366" }} />
          </div>
          <span className="sidebar-title">ChatApp</span>
        </div>
        <div className="header-actions">
          <button className="icon-btn" title="New group" onClick={onCreateGroup}><i className="ti ti-users-plus" /></button>
          <button className="icon-btn" title="Profile" onClick={onProfile}><i className="ti ti-user-circle" /></button>
          <button className="icon-btn" title="Logout" onClick={onLogout}><i className="ti ti-logout" /></button>
        </div>
      </div>

      <div className="tabs">
        <button className={`tab-btn ${tab === "chats" ? "active" : ""}`} onClick={() => setTab("chats")}>Chats</button>
        <button className={`tab-btn ${tab === "people" ? "active" : ""}`} onClick={() => setTab("people")}>People</button>
      </div>

      {tab === "chats" && (
        <>
          <div className="search-wrap">
            <div className="search-inner">
              <i className="ti ti-search" />
              <input type="text" placeholder="Search chats..." value={chatQ} onChange={e => setChatQ(e.target.value)} />
            </div>
          </div>
          <div className="chat-list">
            {filteredRooms.length === 0 ? (
              <div style={{ textAlign: "center", padding: "40px 20px", color: "#667781", fontSize: 13 }}>
                <i className="ti ti-message-off" style={{ fontSize: 32, opacity: .3, display: "block", marginBottom: 8 }} />
                No conversations yet. Find people in the People tab.
              </div>
            ) : filteredRooms.map(rd => {
              // FIX: use rd.room.id (not rd.id)
              const roomId = rd.room?.id;
              const isGroup = rd.room?.room_type === "group";
              const isActive = activeRoomId === roomId;
              const isOnline = rd.other_user?.is_online || false;

              return (
                <div key={roomId} className={`chat-item ${isActive ? "active" : ""}`}
                  onClick={() => onSelectRoom(roomId)}>
                  <div className="online-wrap">
                    {isGroup
                      ? <Avatar src={rd.display_avatar} name={rd.display_name} size={46} bg="#e6f1fb" color="#185fa5" />
                      : <Avatar src={rd.display_avatar} name={rd.display_name} size={46} />
                    }
                    {!isGroup && <span className={isOnline ? "online-dot" : "offline-dot"} />}
                  </div>
                  <div className="chat-item-info">
                    <div className="chat-name-row">
                      <span className="chat-name">{rd.display_name}</span>
                      <span className="chat-time">
                        {rd.last_msg ? timeStr(rd.last_msg.timestamp) : ""}
                      </span>
                    </div>
                    <div className="chat-preview">
                      <span>
                        {rd.last_msg
                          ? rd.last_msg.file
                            ? <><i className="ti ti-paperclip" style={{ fontSize: 12 }} /> {rd.last_msg.file_name || "File"}</>
                            : (rd.last_msg.content || "").slice(0, 36) + ((rd.last_msg.content || "").length > 36 ? "…" : "")
                          : "No messages yet"}
                      </span>
                      {rd.unread > 0 && <span className="unread-badge">{rd.unread}</span>}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {tab === "people" && (
        <>
          <div className="search-wrap">
            <div className="search-inner">
              <i className="ti ti-search" />
              <input type="text" placeholder="Search people..." value={peopleQ} onChange={e => setPeopleQ(e.target.value)} />
            </div>
          </div>
          <div className="chat-list">
            {filteredUsers.length === 0
              ? <div style={{ textAlign: "center", padding: "40px 20px", color: "#667781" }}>No other users yet.</div>
              : filteredUsers.map(u => (
                // FIX: clicking a person calls onStartDirect with their user id
                <div key={u.id} className="chat-item" onClick={() => onStartDirect(u.id)}>
                  <OnlineWrap src={u.avatar} name={u.username} isOnline={u.is_online} size={46} />
                  <div className="chat-item-info">
                    <div className="chat-name-row">
                      <span className="chat-name">{u.username}</span>
                      {u.is_online && <span style={{ fontSize: 11, color: "#25D366" }}>online</span>}
                    </div>
                    <div className="chat-preview">
                      <span>{(u.bio || "No bio").slice(0, 40)}</span>
                    </div>
                  </div>
                </div>
              ))}
          </div>
        </>
      )}
    </div>
  );
}

// ─── MESSAGE BUBBLE ──────────────────────────────────────────────────────────
function MessageBubble({ msg, currentUserId, isGroup, onPreview }) {
  // FIX: handle both shapes — WebSocket messages use sender_id, DB messages use sender.id
  const senderId = msg.sender_id ?? msg.sender?.id;
  const isSent = String(senderId) === String(currentUserId);
  const senderName = msg.sender?.username || msg.sender_name || "";
  const avatar = msg.sender?.profile?.avatar || msg.avatar || null;
  // FIX: handle both ISO timestamp and already-formatted "03:45 PM" string
  const ts = msg.time_str || timeStr(msg.timestamp);
  const fileUrl = msg.file || null;

  return (
    <div className={`msg-row ${isSent ? "sent" : "recv"}`}>
      {!isSent && (
        avatar
          ? <img src={avatar} className="msg-avatar" alt={senderName} />
          : <div className="msg-avatar-ph">{avatarLetter(senderName)}</div>
      )}
      <div>
        {!isSent && isGroup && <div className="msg-sender">{senderName}</div>}
        <div className="msg-bubble">
          {fileUrl && (
            msg.file_type?.startsWith("image/")
              ? <img src={fileUrl} className="attachment-img" onClick={() => onPreview(fileUrl)} alt="attachment" />
              : (
                <div className="file-attachment">
                  <i className="ti ti-file" style={{ fontSize: 22, color: "#667781", flexShrink: 0 }} />
                  <div>
                    <a href={fileUrl} target="_blank" rel="noreferrer" download>{msg.file_name || "File"}</a>
                    <div style={{ fontSize: 11, color: "#667781" }}>{msg.file_type}</div>
                  </div>
                </div>
              )
          )}
          {msg.content || msg.message || ""}
        </div>
        <div className="msg-meta">
          {ts}
          {isSent && <i className="ti ti-checks" style={{ color: "#53bdeb" }} />}
        </div>
      </div>
    </div>
  );
}

// ─── CHAT ROOM ───────────────────────────────────────────────────────────────
// FIX: rd is the full room data object { room:{id,...}, display_name, display_avatar, other_user, ... }
// We always use rd.room.id for API calls and WebSocket
function ChatRoom({ rd, currentUser }) {
  // FIX: get the real room id from rd.room.id
  const roomId = rd.room?.id;
  const isGroup = rd.room?.room_type === "group";
  const displayName = rd.display_name || rd.room?.name || "";
  const displayAvatar = rd.display_avatar || null;
  const otherUser = rd.other_user || null;

  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [typing, setTyping] = useState("");
  const [panelOpen, setPanelOpen] = useState(false);
  const [preview, setPreview] = useState(null);
  const [members, setMembers] = useState([]);
  const msgAreaRef = useRef(null);
  const wsRef = useRef(null);
  const typingTimerRef = useRef(null);
  const isTypingRef = useRef(false);
  const fileInputRef = useRef(null);

  const scrollBottom = () => {
    setTimeout(() => {
      if (msgAreaRef.current) msgAreaRef.current.scrollTop = msgAreaRef.current.scrollHeight;
    }, 50);
  };

  // FIX: load messages using rd.room.id
  useEffect(() => {
    if (!roomId) return;
    api(`/api/rooms/${roomId}/messages/`)
      .then(data => { setMessages(data); scrollBottom(); })
      .catch(err => console.error("Messages error:", err));

    if (isGroup) {
      api(`/api/rooms/${roomId}/members/`)
        .then(setMembers)
        .catch(() => {});
    }
  }, [roomId]);

  // FIX: WebSocket uses rd.room.id — NOT activeRoomId (which was undefined before)
  useEffect(() => {
    if (!roomId) return;
    const token = localStorage.getItem("token");
    const ws = new WebSocket(`${WS_URL}/ws/chat/${roomId}/?token=${token}`);
    wsRef.current = ws;

    ws.onopen = () => console.log("WS connected to room", roomId);
    ws.onerror = (e) => console.error("WS error:", e);

    ws.onmessage = (e) => {
      const data = JSON.parse(e.data);
      if (data.type === "chat_message") {
        setMessages(prev => [...prev, {
          id: data.message_id,
          content: data.message,
          sender_id: data.sender_id,
          sender_name: data.sender_name,
          avatar: data.avatar,
          time_str: data.timestamp,  // already formatted
          file: data.file,
          file_name: data.file_name,
          file_type: data.file_type,
        }]);
        scrollBottom();
      } else if (data.type === "typing") {
        setTyping(data.is_typing ? `${data.sender_name} is typing…` : "");
      }
    };

    ws.onclose = () => console.log("WS closed");

    return () => {
      if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
        ws.close();
      }
    };
  }, [roomId]);

 const sendMessage = async () => {
  if (!text.trim()) return;

  const content = text.trim();
  setText("");
  sendTyping(false);

  // Try WebSocket first
  if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
    wsRef.current.send(JSON.stringify({ type: "chat_message", message: content }));
    return;
  }

  // Fallback: send via HTTP POST if WS is not connected
  try {
    const token = localStorage.getItem("token");
    const res = await fetch(`${BACKEND_URL}/api/rooms/${roomId}/send/`, {
      method: "POST",
      headers: {
        "Authorization": `Token ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ content }),
    });
    const data = await res.json();
    if (res.ok) {
      setMessages(prev => [...prev, {
        id: data.id,
        content: data.content,
        sender_id: currentUser.id,
        time_str: data.time,
      }]);
    }
  } catch (err) {
    alert("Failed to send message: " + err.message);
  }
};

  const sendTyping = (status) => {
    if (wsRef.current?.readyState === WebSocket.OPEN)
      wsRef.current.send(JSON.stringify({ type: "typing", is_typing: status }));
  };

  const handleTyping = (e) => {
    setText(e.target.value);
    if (!isTypingRef.current) { isTypingRef.current = true; sendTyping(true); }
    clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => { isTypingRef.current = false; sendTyping(false); }, 1500);
  };

  const handleKey = (e) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); }
  };

  // FIX: upload uses rd.room.id
  const uploadFile = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const fd = new FormData();
    fd.append("file", file);
    if (text.trim()) { fd.append("caption", text.trim()); setText(""); }
    const token = localStorage.getItem("token");
    try {
      const res = await fetch(`${BACKEND_URL}/api/rooms/${roomId}/upload/`, {
        method: "POST", body: fd,
        headers: { Authorization: `Token ${token}` },
      });
      if (!res.ok) { alert("Upload failed: " + res.status); return; }
      const data = await res.json();
      setMessages(prev => [...prev, {
        id: data.message_id,
        content: data.content,
        sender_id: data.sender_id,
        avatar: data.avatar,
        time_str: data.timestamp,
        file: data.file,
        file_name: data.file_name,
        file_type: data.file_type,
      }]);
      scrollBottom();
    } catch (err) { alert("Upload failed: " + err.message); }
    e.target.value = "";
  };

  return (
    <div className="main-panel" style={{ flexDirection: "row" }}>
      <div style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0 }}>
        {/* Header */}
        <div className="chat-header">
          <div className="online-wrap">
            {isGroup
              ? <Avatar src={displayAvatar} name={displayName} size={42} bg="#e6f1fb" color="#185fa5" />
              : <OnlineWrap src={displayAvatar} name={displayName} isOnline={otherUser?.is_online} size={42} />
            }
          </div>
          <div className="chat-header-info">
            <div className="chat-header-name">{displayName}</div>
            <div className="chat-header-sub">
              {isGroup
                ? `${rd.members_count || ""} members${rd.room?.description ? " — " + rd.room.description : ""}`
                : otherUser?.is_online
                  ? <span style={{ color: "#25D366" }}>online</span>
                  : "last seen recently"}
            </div>
          </div>
          <div className="chat-header-actions">
            <button className="icon-btn" onClick={() => setPanelOpen(p => !p)} title="Info">
              <i className="ti ti-info-circle" />
            </button>
          </div>
        </div>

        {/* Messages */}
        <div className="messages-area" ref={msgAreaRef}>
          {messages.length === 0 ? (
            <div style={{ textAlign: "center", padding: 40, color: "#667781", fontSize: 14 }}>
              <i className="ti ti-message" style={{ fontSize: 36, opacity: .3, display: "block", marginBottom: 8 }} />
              No messages yet. Say hello!
            </div>
          ) : messages.map((msg, i) => (
            <MessageBubble
              key={msg.id || i}
              msg={msg}
              currentUserId={currentUser?.id}
              isGroup={isGroup}
              onPreview={setPreview}
            />
          ))}
        </div>

        <div className="typing-bar">{typing}</div>

        {/* Input */}
        <div className="input-row">
          <button className="attach-btn" onClick={() => fileInputRef.current?.click()} title="Attach file">
            <i className="ti ti-paperclip" />
          </button>
          <input type="file" ref={fileInputRef} style={{ display: "none" }} onChange={uploadFile} />
          <textarea
            className="msg-input"
            placeholder="Type a message…"
            rows={1}
            value={text}
            onChange={handleTyping}
            onKeyDown={handleKey}
          />
          <button className="send-btn" onClick={sendMessage} aria-label="Send">
            <i className="ti ti-send" />
          </button>
        </div>
      </div>

      {/* Info Panel */}
      {panelOpen && (
        <div className="panel-info" style={{ display: "flex" }}>
          <div className="panel-info-header">{isGroup ? "Group Info" : "Contact Info"}</div>
          {isGroup ? (
            <>
              <div style={{ padding: 20, textAlign: "center", borderBottom: "1px solid #e9edef" }}>
                <Avatar src={displayAvatar} name={displayName} size={80} bg="#e6f1fb" color="#185fa5"
                  style={{ margin: "0 auto 10px", display: "block" }} />
                <div style={{ fontWeight: 600, fontSize: 16 }}>{displayName}</div>
                {rd.room?.description && <div style={{ fontSize: 13, color: "#667781", marginTop: 4 }}>{rd.room.description}</div>}
                <div style={{ fontSize: 12, color: "#667781", marginTop: 6 }}>{rd.members_count || 0} members</div>
              </div>
              <div style={{ padding: "10px 16px 6px", fontSize: 12, fontWeight: 600, color: "#667781", textTransform: "uppercase", letterSpacing: .5 }}>Members</div>
              {members.map(m => (
                <div key={m.id} className="member-row">
                  <div className="online-wrap">
                    <Avatar src={m.avatar} name={m.username} size={36} bg="#eeedfe" color="#534ab7" />
                    <span className={m.is_online ? "online-dot" : "offline-dot"} />
                  </div>
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 500 }}>
                      {m.username}
                      {m.is_admin && <span style={{ fontSize: 11, color: "#128C7E", background: "#e1f5ee", padding: "1px 6px", borderRadius: 8, marginLeft: 6 }}>admin</span>}
                    </div>
                    <div style={{ fontSize: 12, color: "#667781" }}>{m.bio || ""}</div>
                  </div>
                </div>
              ))}
            </>
          ) : otherUser && (
            <>
              <div style={{ padding: 24, textAlign: "center", borderBottom: "1px solid #e9edef" }}>
                <Avatar src={otherUser.avatar} name={otherUser.username} size={90} bg="#eeedfe" color="#534ab7"
                  style={{ margin: "0 auto 12px", display: "block", fontSize: 34 }} />
                <div style={{ fontWeight: 600, fontSize: 18 }}>{otherUser.username}</div>
                {otherUser.bio && <div style={{ fontSize: 13, color: "#667781", marginTop: 6 }}>{otherUser.bio}</div>}
                <div style={{ marginTop: 8, fontSize: 13 }}>
                  {otherUser.is_online
                    ? <span style={{ color: "#25D366" }}><i className="ti ti-circle-filled" style={{ fontSize: 10 }} /> Online</span>
                    : <span style={{ color: "#667781" }}>Offline</span>}
                </div>
              </div>
              <div style={{ padding: "14px 16px" }}>
                <div style={{ fontSize: 13, color: "#667781" }}>
                  <i className="ti ti-mail" style={{ verticalAlign: -2, marginRight: 6 }} />
                  {otherUser.email || "Not set"}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {preview && (
        <div className="preview-overlay" onClick={() => setPreview(null)}>
          <img src={preview} alt="preview" />
        </div>
      )}
    </div>
  );
}

// ─── CREATE GROUP ─────────────────────────────────────────────────────────────
function CreateGroupPage({ allUsers, onCreated, onCancel }) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [selectedMembers, setSelectedMembers] = useState([]);
  const [avatar, setAvatar] = useState(null);
  const [loading, setLoading] = useState(false);

  const toggleMember = (id) => {
    setSelectedMembers(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    setLoading(true);
    try {
      const fd = new FormData();
      fd.append("name", name);
      fd.append("description", description);
      selectedMembers.forEach(id => fd.append("members", id));
      if (avatar) fd.append("avatar", avatar);
      const token = localStorage.getItem("token");
      const res = await fetch(`${BACKEND_URL}/api/rooms/group/`, {
        method: "POST", body: fd,
        headers: { Authorization: `Token ${token}` },
      });
      const data = await res.json();
      if (!res.ok) { alert("Failed: " + JSON.stringify(data)); return; }
      onCreated(data.room_id);
    } catch (err) { alert("Failed to create group: " + err.message); }
    finally { setLoading(false); }
  };

  return (
    <div className="main-panel" style={{ alignItems: "center", justifyContent: "center" }}>
      <div style={{ background: "#fff", borderRadius: 16, padding: 40, width: "100%", maxWidth: 480, border: "1px solid #e9edef", maxHeight: "90vh", overflowY: "auto" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 24 }}>
          <button className="icon-btn" onClick={onCancel}><i className="ti ti-arrow-left" /></button>
          <h2 style={{ fontSize: 18, fontWeight: 600 }}>Create Group</h2>
        </div>
        <form onSubmit={submit}>
          <div className="form-group">
            <label>Group Name</label>
            <input className="form-control" placeholder="Enter group name" value={name}
              onChange={e => setName(e.target.value)} required />
          </div>
          <div className="form-group">
            <label>Description <span style={{ color: "#667781", fontWeight: 400 }}>(optional)</span></label>
            <input className="form-control" placeholder="Group description..." value={description}
              onChange={e => setDescription(e.target.value)} />
          </div>
          <div className="form-group">
            <label>Group Photo <span style={{ color: "#667781", fontWeight: 400 }}>(optional)</span></label>
            <input type="file" accept="image/*" className="form-control" style={{ padding: 6 }}
              onChange={e => setAvatar(e.target.files[0])} />
          </div>
          <div className="form-group">
            <label>Add Members</label>
            {allUsers.length === 0
              ? <div style={{ padding: 12, color: "#667781", fontSize: 13 }}>No other users found.</div>
              : (
                <div style={{ maxHeight: 200, overflowY: "auto", border: "1px solid #e9edef", borderRadius: 8 }}>
                  {allUsers.map(u => (
                    <div key={u.id}
                      style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 12px", cursor: "pointer", borderBottom: "1px solid #f5f6f6" }}
                      onClick={() => toggleMember(u.id)}>
                      <input type="checkbox" checked={selectedMembers.includes(u.id)} readOnly
                        style={{ accentColor: "#25D366", width: 16, height: 16 }} />
                      <OnlineWrap src={u.avatar} name={u.username} isOnline={u.is_online} size={32} />
                      <span style={{ fontSize: 14 }}>{u.username}</span>
                    </div>
                  ))}
                </div>
              )}
          </div>
          <button type="submit" className="btn btn-green" style={{ width: "100%", padding: 11, fontSize: 15 }} disabled={loading}>
            {loading ? "Creating…" : `Create Group${selectedMembers.length > 0 ? ` (${selectedMembers.length} members)` : ""}`}
          </button>
        </form>
      </div>
    </div>
  );
}

// ─── PROFILE ──────────────────────────────────────────────────────────────────
function ProfilePage({ currentUser, onUpdated, onBack }) {
  const [form, setForm] = useState({
    first_name: currentUser?.first_name || "",
    last_name: currentUser?.last_name || "",
    email: currentUser?.email || "",
    bio: currentUser?.bio || "",
  });
  const [avatar, setAvatar] = useState(null);
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => fd.append(k, v));
      if (avatar) fd.append("avatar", avatar);
      const token = localStorage.getItem("token");
      const res = await fetch(`${BACKEND_URL}/api/profile/`, {
        method: "PUT", body: fd,
        headers: { Authorization: `Token ${token}` },
      });
      const data = await res.json();
      if (!res.ok) { alert("Failed: " + JSON.stringify(data)); return; }
      setSuccess(true);
      onUpdated(data);
      setTimeout(() => setSuccess(false), 2000);
    } catch (err) { alert("Failed to update profile: " + err.message); }
    finally { setLoading(false); }
  };

  return (
    <div className="main-panel" style={{ alignItems: "center", justifyContent: "center" }}>
      <div style={{ background: "#fff", borderRadius: 16, padding: 40, width: "100%", maxWidth: 480, border: "1px solid #e9edef" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 24 }}>
          <button className="icon-btn" onClick={onBack}><i className="ti ti-arrow-left" /></button>
          <h2 style={{ fontSize: 18, fontWeight: 600 }}>Edit Profile</h2>
        </div>
        <div style={{ textAlign: "center", marginBottom: 24 }}>
          <Avatar src={currentUser?.avatar} name={currentUser?.username} size={80} bg="#e1f5ee" color="#0f6e56"
            style={{ margin: "0 auto 8px", display: "block" }} />
          <div style={{ fontWeight: 600, fontSize: 16 }}>{currentUser?.username}</div>
        </div>
        {success && <div style={{ background: "#e1f5ee", color: "#0f6e56", padding: "10px 14px", borderRadius: 8, marginBottom: 12, fontSize: 13 }}>✓ Profile updated!</div>}
        <form onSubmit={submit}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            <div className="form-group">
              <label>First Name</label>
              <input className="form-control" value={form.first_name} onChange={e => setForm(f => ({ ...f, first_name: e.target.value }))} />
            </div>
            <div className="form-group">
              <label>Last Name</label>
              <input className="form-control" value={form.last_name} onChange={e => setForm(f => ({ ...f, last_name: e.target.value }))} />
            </div>
          </div>
          <div className="form-group">
            <label>Email</label>
            <input type="email" className="form-control" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} />
          </div>
          <div className="form-group">
            <label>Bio</label>
            <input className="form-control" value={form.bio} onChange={e => setForm(f => ({ ...f, bio: e.target.value }))} placeholder="Tell us about yourself..." />
          </div>
          <div className="form-group">
            <label>Profile Photo</label>
            <input type="file" accept="image/*" className="form-control" style={{ padding: 6 }} onChange={e => setAvatar(e.target.files[0])} />
          </div>
          <button type="submit" className="btn btn-green" style={{ width: "100%", padding: 11, fontSize: 15 }} disabled={loading}>
            {loading ? "Saving…" : "Save Changes"}
          </button>
        </form>
      </div>
    </div>
  );
}

// ─── CLAUDE BOT ───────────────────────────────────────────────────────────────
function ClaudeBot({ onClose }) {
  const [msgs, setMsgs] = useState([{ role: "assistant", content: "Hi! I'm Claude. Ask me anything." }]);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const areaRef = useRef(null);

  const scrollBottom = () => { if (areaRef.current) areaRef.current.scrollTop = areaRef.current.scrollHeight; };

  const send = async () => {
    if (!text.trim() || loading) return;
    const userMsg = { role: "user", content: text.trim() };
    setMsgs(prev => [...prev, userMsg]);
    setText(""); setLoading(true);
    setTimeout(scrollBottom, 30);
    try {
      const data = await api("/api/claude/", { method: "POST", json: { message: userMsg.content } });
      setMsgs(prev => [...prev, { role: "assistant", content: data.response }]);
    } catch {
      setMsgs(prev => [...prev, { role: "assistant", content: "Sorry, something went wrong." }]);
    } finally { setLoading(false); setTimeout(scrollBottom, 50); }
  };

  return (
    <div style={{ position: "fixed", bottom: 24, right: 24, width: 360, background: "#fff", borderRadius: 16, boxShadow: "0 8px 40px rgba(0,0,0,.18)", display: "flex", flexDirection: "column", zIndex: 200 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 16px", borderBottom: "1px solid #e9edef" }}>
        <div style={{ width: 36, height: 36, background: "linear-gradient(135deg,#7F77DD,#378ADD)", borderRadius: 10, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <i className="ti ti-robot" style={{ fontSize: 18, color: "#fff" }} />
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ fontWeight: 600, fontSize: 14 }}>Claude AI</div>
          <div style={{ fontSize: 11, color: "#25D366" }}>● Online</div>
        </div>
        <button className="icon-btn" onClick={onClose}><i className="ti ti-x" /></button>
      </div>
      <div ref={areaRef} style={{ height: 320, overflowY: "auto", padding: 14, display: "flex", flexDirection: "column", gap: 8, background: "#efeae2" }}>
        {msgs.map((m, i) => (
          <div key={i} style={{ alignSelf: m.role === "user" ? "flex-end" : "flex-start", maxWidth: "85%" }}>
            <div style={{ padding: "8px 12px", borderRadius: 12, fontSize: 13, lineHeight: 1.5, background: m.role === "user" ? "#d9fdd3" : "#fff", whiteSpace: "pre-wrap" }}>
              {m.content}
            </div>
          </div>
        ))}
        {loading && (
          <div style={{ alignSelf: "flex-start" }}>
            <div style={{ padding: "8px 12px", borderRadius: 12, background: "#fff", fontSize: 13, color: "#667781" }}>Claude is typing…</div>
          </div>
        )}
      </div>
      <div style={{ display: "flex", gap: 8, padding: "10px 12px", borderTop: "1px solid #e9edef" }}>
        <input style={{ flex: 1, border: "none", background: "#f0f2f5", borderRadius: 20, padding: "8px 14px", fontSize: 13, outline: "none" }}
          value={text} onChange={e => setText(e.target.value)}
          onKeyDown={e => e.key === "Enter" && send()}
          placeholder="Ask Claude anything…" />
        <button className="send-btn" style={{ width: 36, height: 36 }} onClick={send}>
          <i className="ti ti-send" style={{ fontSize: 16 }} />
        </button>
      </div>
    </div>
  );
}

// ─── MAIN APP ─────────────────────────────────────────────────────────────────
export default function Chat() {
  injectStyles();

  const [page, setPage] = useState("login");
  const [currentUser, setCurrentUser] = useState(null);
  const [rooms, setRooms] = useState([]);       // array of rd objects: { room:{id,...}, display_name, ... }
  const [allUsers, setAllUsers] = useState([]);
  const [activeRoomId, setActiveRoomId] = useState(null);  // this is rd.room.id (a number)
  const [activeView, setActiveView] = useState("home");
  const [botOpen, setBotOpen] = useState(false);

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (token) {
      api("/api/profile/")
        .then(user => { setCurrentUser(user); setPage("app"); loadAppData(); })
        .catch(() => { localStorage.removeItem("token"); });
    }
  }, []);

  const loadAppData = useCallback(async () => {
    try {
      const [roomsData, usersData] = await Promise.all([
        api("/api/rooms/"),
        api("/api/users/"),
      ]);
      // roomsData is an array of rd objects
      setRooms(Array.isArray(roomsData) ? roomsData : []);
      setAllUsers(Array.isArray(usersData) ? usersData : []);
    } catch (err) { console.error("loadAppData error:", err); }
  }, []);

  const handleLogin = (user) => { setCurrentUser(user); setPage("app"); loadAppData(); };

  const handleLogout = async () => {
    try { await api("/api/auth/logout/", { method: "POST" }); } catch {}
    localStorage.removeItem("token");
    setCurrentUser(null); setPage("login"); setRooms([]); setAllUsers([]);
    setActiveRoomId(null); setActiveView("home");
  };

  // FIX: roomId here is rd.room.id (a number)
  const handleSelectRoom = (roomId) => {
    setActiveRoomId(roomId);
    setActiveView("room");
  };

  const handleStartDirect = async (userId) => {
    try {
      const data = await api(`/api/rooms/direct/${userId}/`, { method: "POST" });
      // data.room_id is the id of the room (matches rd.room.id)
      await loadAppData();
      handleSelectRoom(data.room_id);
    } catch (err) { console.error("start direct error:", err); }
  };

  const handleGroupCreated = async (roomId) => {
    await loadAppData();
    handleSelectRoom(roomId);
  };

  // FIX: find the active room data object using rd.room.id
  const activeRd = rooms.find(rd => rd.room?.id === activeRoomId);

  if (page === "login") return <LoginPage onLogin={handleLogin} onGoRegister={() => setPage("register")} />;
  if (page === "register") return <RegisterPage onLogin={handleLogin} onGoLogin={() => setPage("login")} />;

  return (
    <div className="app-layout">
      <Sidebar
        currentUser={currentUser}
        rooms={rooms}
        allUsers={allUsers}
        activeRoomId={activeRoomId}
        onSelectRoom={handleSelectRoom}
        onStartDirect={handleStartDirect}
        onCreateGroup={() => setActiveView("createGroup")}
        onProfile={() => setActiveView("profile")}
        onLogout={handleLogout}
      />

      {activeView === "home" && (
        <div className="main-panel">
          <div className="empty-panel">
            <i className="ti ti-message-circle" />
            <p style={{ fontSize: 18, fontWeight: 500, color: "#111" }}>ChatApp</p>
            <p>Select a conversation or start a new one</p>
            <div style={{ display: "flex", gap: 10, marginTop: 8 }}>
              <button className="btn btn-green" onClick={() => setActiveView("createGroup")}>
                <i className="ti ti-users" style={{ marginRight: 6 }} />New Group
              </button>
              <button className="btn btn-outline" onClick={() => setBotOpen(b => !b)}>
                <i className="ti ti-robot" style={{ marginRight: 6 }} />Ask Claude
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FIX: pass the full rd object (not just id) so ChatRoom can use rd.room.id */}
      {activeView === "room" && activeRd && (
        <ChatRoom rd={activeRd} currentUser={currentUser} />
      )}

      {activeView === "profile" && currentUser && (
        <ProfilePage
          currentUser={currentUser}
          onUpdated={(updated) => setCurrentUser(u => ({ ...u, ...updated }))}
          onBack={() => setActiveView("home")}
        />
      )}

      {activeView === "createGroup" && (
        <CreateGroupPage
          allUsers={allUsers}
          onCreated={handleGroupCreated}
          onCancel={() => setActiveView("home")}
        />
      )}

      {!botOpen && (
        <button
          onClick={() => setBotOpen(true)}
          style={{ position: "fixed", bottom: 24, right: 24, width: 52, height: 52, borderRadius: "50%", background: "linear-gradient(135deg,#7F77DD,#378ADD)", border: "none", color: "#fff", fontSize: 22, display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 4px 20px rgba(127,119,221,.5)", cursor: "pointer", zIndex: 100 }}
          title="Ask Claude AI"
        >
          <i className="ti ti-robot" />
        </button>
      )}

      {botOpen && <ClaudeBot onClose={() => setBotOpen(false)} />}
    </div>
  );
}