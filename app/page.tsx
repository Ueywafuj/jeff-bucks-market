"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

type Profile = { user_id: string; display_name: string; role: "student" | "admin" | "superadmin"; balance: number; avatar_color: string };
type UserAccount = { user_id: string; display_name: string; email: string | null; role: "student" | "admin" | "superadmin"; balance: number; avatar_color: string };
type Teacher = { id: string; name: string; symbol: string; price: number; base_price: number; active: boolean };
type Position = { asset_code: string; quantity: number };
type Tx = { id: number; asset_code: string; side: string; quantity: number; unit_price: number; total: number; created_at: string; note: string | null };
const money = (n: number) => `JB ${Number(n || 0).toFixed(2)}`;

export default function Home() {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [positions, setPositions] = useState<Position[]>([]);
  const [transactions, setTransactions] = useState<Tx[]>([]);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [tab, setTab] = useState<"market" | "portfolio" | "profile" | "admin">("market");
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [userPositions, setUserPositions] = useState<(Position & { user_id: string })[]>([]);
  const [profileName, setProfileName] = useState("");
  const [profileColor, setProfileColor] = useState("#216a51");
  const [userNameEdits, setUserNameEdits] = useState<Record<string, string>>({});
  const [userBalanceEdits, setUserBalanceEdits] = useState<Record<string, string>>({});
  const [userHoldingEdits, setUserHoldingEdits] = useState<Record<string, string>>({});
  const [awardEmail, setAwardEmail] = useState("");
  const [awardAmount, setAwardAmount] = useState("10");
  const [awardNote, setAwardNote] = useState("");
  const [removeEmail, setRemoveEmail] = useState("");
  const [removeAmount, setRemoveAmount] = useState("10");
  const [removeNote, setRemoveNote] = useState("");
  const [teacherName, setTeacherName] = useState("");
  const [teacherSymbol, setTeacherSymbol] = useState("");
  const [teacherPrice, setTeacherPrice] = useState("10");
  const [adminPrices, setAdminPrices] = useState<Record<string, string>>({});
  const [tradeAmounts, setTradeAmounts] = useState<Record<string, string>>({});

  const loadData = useCallback(async () => {
    if (!supabase || !session?.user) return;
    const [p, t, h, x] = await Promise.all([
      supabase.from("profiles").select("user_id,display_name,role,balance,avatar_color").eq("user_id", session.user.id).single(),
      supabase.from("teachers").select("id,name,symbol,price,base_price,active").order("name"),
      supabase.from("positions").select("asset_code,quantity").eq("user_id", session.user.id),
      supabase.from("transactions").select("id,asset_code,side,quantity,unit_price,total,created_at,note").eq("user_id", session.user.id).order("created_at", { ascending: false }).limit(20),
    ]);
    if (p.data) {
      const currentProfile = p.data as Profile;
      setProfile(currentProfile); setProfileName(currentProfile.display_name || "");
      setProfileColor(currentProfile.avatar_color || "#216a51");
      if (currentProfile.role !== "student") {
        const [userRows, positionRows] = await Promise.all([
          supabase.from("profiles").select("user_id,display_name,email,role,balance,avatar_color").order("display_name"),
          supabase.from("positions").select("user_id,asset_code,quantity"),
        ]);
        if (userRows.data) setUsers(userRows.data as UserAccount[]);
        if (positionRows.data) setUserPositions(positionRows.data as (Position & { user_id: string })[]);
      } else { setUsers([]); setUserPositions([]); }
    }
    if (t.data) setTeachers(t.data as Teacher[]);
    if (h.data) setPositions(h.data as Position[]);
    if (x.data) setTransactions(x.data as Tx[]);
  }, [session]);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, current) => setSession(current));
    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => { void loadData(); }, [loadData]);

  useEffect(() => {
    if (!supabase || !session) return;
    const client = supabase;
    const channel = client.channel("classroom-market")
      .on("postgres_changes", { event: "*", schema: "public", table: "teachers" }, () => { void loadData(); })
      .on("postgres_changes", { event: "*", schema: "public", table: "market_state" }, () => { void loadData(); })
      .on("postgres_changes", { event: "*", schema: "public", table: "positions" }, () => { void loadData(); })
      .on("postgres_changes", { event: "*", schema: "public", table: "profiles" }, () => { void loadData(); })
      .on("postgres_changes", { event: "*", schema: "public", table: "transactions", filter: `user_id=eq.${session.user.id}` }, () => { void loadData(); })
      .subscribe();
    return () => { void client.removeChannel(channel); };
  }, [session, loadData]);

  const activeTeachers = useMemo(() => teachers.filter((teacher) => teacher.active), [teachers]);
  const dcoinPrice = useMemo(() => activeTeachers.length ? activeTeachers.reduce((sum, t) => sum + Number(t.price) / Number(t.base_price), 0) / activeTeachers.length * 100 : 100, [activeTeachers]);
  const held = (code: string) => Number(positions.find((p) => p.asset_code.toLowerCase() === code.toLowerCase())?.quantity || 0);

  async function auth(e: FormEvent, mode: "signin" | "signup") {
    e.preventDefault(); setBusy(true); setMessage("");
    if (!supabase) { setMessage("Add your Supabase URL and publishable key to .env.local to connect this app."); setBusy(false); return; }
    const result = mode === "signup"
      ? await supabase.auth.signUp({ email, password, options: { data: { display_name: name } } })
      : await supabase.auth.signInWithPassword({ email, password });
    setMessage(result.error?.message || (mode === "signup" ? "Account created. Check your email if confirmation is enabled." : ""));
    setBusy(false);
  }

  async function saveOwnProfile(e: FormEvent) {
    e.preventDefault(); if (!supabase) return;
    setBusy(true); setMessage("");
    const { error } = await supabase.rpc("update_my_profile", { p_display_name: profileName, p_avatar_color: profileColor });
    setMessage(error?.message || "Your profile was saved."); await loadData(); setBusy(false);
  }

  async function saveManagedUser(user: UserAccount) {
    if (!supabase) return;
    setBusy(true); setMessage("");
    const [nameResult, balanceResult] = await Promise.all([
      supabase.rpc("admin_set_user_name", { p_user_id: user.user_id, p_display_name: userNameEdits[user.user_id] ?? user.display_name }),
      supabase.rpc("admin_set_user_balance", { p_user_id: user.user_id, p_balance: Number(userBalanceEdits[user.user_id] ?? user.balance), p_note: "Updated by classroom administrator" }),
    ]);
    setMessage(nameResult.error?.message || balanceResult.error?.message || user.display_name + "'s account was updated.");
    await loadData(); setBusy(false);
  }

  async function changeManagedRole(user: UserAccount) {
    if (!supabase) return;
    const nextRole = user.role === "admin" ? "student" : "admin";
    if (!window.confirm((nextRole === "admin" ? "Give " : "Remove ") + user.display_name + " administrator access?")) return;
    setBusy(true); setMessage("");
    const { error } = await supabase.rpc("admin_set_user_role", { p_user_id: user.user_id, p_role: nextRole });
    setMessage(error?.message || (user.display_name + " is now " + (nextRole === "admin" ? "an administrator." : "a student.")));
    await loadData(); setBusy(false);
  }

  async function saveManagedHolding(user: UserAccount, assetCode: string, currentQuantity: number) {
    if (!supabase) return;
    const key = user.user_id + ":" + assetCode; const quantity = Number(userHoldingEdits[key] ?? currentQuantity);
    const note = window.prompt("Reason for setting " + user.display_name + "'s " + assetCode + " holding to " + quantity + ":", "Classroom portfolio adjustment");
    if (note === null) return;
    setBusy(true); setMessage("");
    const { error } = await supabase.rpc("admin_set_user_holding", { p_user_id: user.user_id, p_asset_code: assetCode, p_quantity: quantity, p_note: note });
    setMessage(error?.message || (user.display_name + "'s " + assetCode + " holding was updated."));
    await loadData(); setBusy(false);
  }
  async function trade(code: string, side: "buy" | "sell") {
    if (!supabase) return;
    setBusy(true); setMessage("");
    const amount = Number(tradeAmounts[code] || 1);
    const { error } = await supabase.rpc("trade_asset", { p_asset_code: code, p_side: side, p_quantity: amount });
    setMessage(error?.message || `${side === "buy" ? "Bought" : "Sold"} ${amount} ${code === "DCOIN" ? "D.Coin" : "share(s) of " + (teachers.find((t) => t.id === code)?.name || "stock")}.`);
    await loadData(); setBusy(false);
  }

  async function award(e: FormEvent) {
    e.preventDefault(); if (!supabase) return;
    setBusy(true); setMessage("");
    const { error } = await supabase.rpc("admin_award_bucks", { p_email: awardEmail, p_amount: Number(awardAmount), p_note: awardNote });
    setMessage(error?.message || "Jeff Bucks awarded."); setAwardNote(""); await loadData(); setBusy(false);
  }


  async function removeBucks(e: FormEvent) {
    e.preventDefault(); if (!supabase) return;
    setBusy(true); setMessage("");
    const { error } = await supabase.rpc("admin_remove_bucks", { p_email: removeEmail, p_amount: Number(removeAmount), p_note: removeNote });
    setMessage(error?.message || "Jeff Bucks removed from the student's balance.");
    setRemoveNote(""); await loadData(); setBusy(false);
  }
  async function addTeacher(e: FormEvent) {
    e.preventDefault(); if (!supabase) return;
    setBusy(true); setMessage("");
    const { error } = await supabase.rpc("admin_add_teacher", { p_name: teacherName, p_symbol: teacherSymbol.toUpperCase(), p_starting_price: Number(teacherPrice) });
    setMessage(error?.message || "Teacher stock added."); setTeacherName(""); setTeacherSymbol(""); await loadData(); setBusy(false);
  }

  async function saveTeacherPrice(teacher: Teacher) {
    if (!supabase) return;
    setBusy(true); setMessage("");
    const { error } = await supabase.rpc("admin_set_teacher_price", { p_teacher_id: teacher.id, p_new_price: Number(adminPrices[teacher.id] ?? teacher.price) });
    setMessage(error?.message || `${teacher.name}'s price updated.`); await loadData(); setBusy(false);
  }

  async function setTeacherActive(teacher: Teacher, active: boolean) {
    if (!supabase) return;
    if (!active && !window.confirm(`Remove ${teacher.name} from trading? Every student holding shares will receive Jeff Bucks for their shares at the current price of ${money(Number(teacher.price))} per share. This refund cannot be undone.`)) return;
    setBusy(true); setMessage("");
    const { data, error } = await supabase.rpc("admin_set_teacher_active", { p_teacher_id: teacher.id, p_active: active });
    if (error) {
      setMessage(error.message);
    } else if (active) {
      setMessage(`${teacher.name} returned to the market.`);
    } else {
      const result = data as { refunded_total?: number; refunded_students?: number } | null;
      setMessage(`${teacher.name} removed from trading. ${result?.refunded_students || 0} student(s) refunded ${money(Number(result?.refunded_total || 0))}.`);
    }
    await loadData(); setBusy(false);
  }

  async function deleteTeacher(teacher: Teacher) {
    if (!supabase || teacher.active) return;
    const confirmed = window.confirm(`Permanently delete ${teacher.name} (${teacher.symbol}) and its trade history? Any remaining shares will be refunded at the current price of ${money(Number(teacher.price))} per share. This cannot be undone.`);
    if (!confirmed) return;
    setBusy(true); setMessage("");
    const { data, error } = await supabase.rpc("admin_delete_teacher", { p_teacher_id: teacher.id });
    if (error) {
      setMessage(error.message);
    } else {
      const result = data as { refunded_total?: number; refunded_students?: number } | null;
      setMessage(`${teacher.name} permanently deleted. ${result?.refunded_students || 0} student(s) refunded ${money(Number(result?.refunded_total || 0))}.`);
    }
    await loadData(); setBusy(false);
  }
  if (!supabase) return <main className="setup"><div className="setup-card"><div className="brand-mark">JB</div><p className="eyebrow">CLASSROOM MARKET</p><h1>Jeff Bucks</h1><p className="muted">Connect your Supabase project to get started.</p><ol><li>Copy <code>.env.example</code> to <code>.env.local</code>.</li><li>Add the project URL and publishable key from Supabase → Project Settings → API Keys.</li><li>Run the SQL in <code>supabase/schema.sql</code> in the Supabase SQL Editor.</li></ol><p className="hint">Use only the publishable key here. Never put a secret or service role key in a browser app.</p></div></main>;

  if (!session) return <main className="setup"><div className="setup-card"><div className="brand-mark">JB</div><p className="eyebrow">CLASSROOM MARKET</p><h1>Jeff Bucks</h1><p className="muted">A shared classroom market. Trade with classroom currency.</p><form className="auth-form" onSubmit={(e) => void auth(e, "signin")}><label>Email<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label><label>Password<input type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} /></label><button className="primary wide" disabled={busy}>Sign in</button></form><details><summary>New student? Create an account</summary><form className="auth-form" onSubmit={(e) => void auth(e, "signup")}><label>Your name<input required value={name} onChange={(e) => setName(e.target.value)} /></label><label>Email<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label><label>Password<input type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} /></label><button className="secondary wide" disabled={busy}>Create account</button></form></details>{message && <p className="notice">{message}</p>}<p className="hint">Classroom credits only. No real money or real investments.</p></div></main>;

  return <main className="app-shell"><header className="topbar"><a className="brand" href="#"><span className="brand-mark small">JB</span><span>Jeff Bucks<span className="brand-sub">CLASSROOM MARKET</span></span></a><nav><button className={tab === "market" ? "nav active" : "nav"} onClick={() => setTab("market")}>Market</button><button className={tab === "portfolio" ? "nav active" : "nav"} onClick={() => setTab("portfolio")}>My portfolio</button>{profile?.role !== "student" && <button className={tab === "admin" ? "nav active" : "nav"} onClick={() => setTab("admin")}>Admin</button>}<button className={tab === "profile" ? "nav active" : "nav"} onClick={() => setTab("profile")}>Profile</button></nav><div className="account"><span className="avatar" style={{ backgroundColor: profile?.avatar_color || "#216a51" }}>{(profile?.display_name || "?").slice(0,1).toUpperCase()}</span><span>{profile?.display_name || session.user.email}</span><button className="text-button" onClick={() => void supabase!.auth.signOut()}>Sign out</button></div></header>
    <section className="welcome"><div><p className="eyebrow">YOUR CLASSROOM WALLET</p><h1>Good to see you, {profile?.display_name?.split(" ")[0] || "investor"}.</h1><p className="muted">Explore the market and make your next move.</p></div><div className="balance-box"><span>Available balance</span><strong>{money(Number(profile?.balance || 0))}</strong></div></section>
    {message && <button className="notice dismiss" onClick={() => setMessage("")}>{message} <span>×</span></button>}

    {tab === "market" && <><section className="market-head"><div><p className="eyebrow">MARKET OVERVIEW</p><h2>The classroom market</h2></div><span className="live"><i /> LIVE MARKET</span></section>
      <section className="index-card"><div className="index-copy"><span className="coin-icon">D</span><div><span className="eyebrow">CLASSROOM MARKET INDEX</span><h2>D.Coin</h2><p className="muted">Invest in the overall performance of teacher stocks</p></div></div><div className="index-value"><span>Index price</span><strong>{money(dcoinPrice)}</strong><small>{held("DCOIN").toFixed(2)} D.Coin owned</small></div><div className="trade-controls"><input aria-label="D.Coin quantity" type="number" min="1" step="1" value={tradeAmounts.DCOIN || "1"} onChange={(e) => setTradeAmounts({ ...tradeAmounts, DCOIN: e.target.value })} /><button className="primary" disabled={busy} onClick={() => void trade("DCOIN", "buy")}>Buy</button><button className="secondary" disabled={busy || held("DCOIN") < 1} onClick={() => void trade("DCOIN", "sell")}>Sell</button></div></section>
      <div className="section-label"><h3>Teacher stocks</h3><span>Prices move with student demand</span></div>
      <section className="stock-list">{activeTeachers.length === 0 && <p className="empty">No teacher stocks yet. An admin can add them in Admin.</p>}{activeTeachers.map((t) => { const change = (Number(t.price) / Number(t.base_price) - 1) * 100; return <article className="stock-row" key={t.id}><div className="ticker">{t.symbol.slice(0, 3)}</div><div className="stock-name"><strong>{t.name}</strong><span>{t.symbol} · {held(t.id)} shares owned</span></div><div className="change"><b className={change >= 0 ? "up" : "down"}>{change >= 0 ? "+" : ""}{change.toFixed(1)}%</b><span>since start</span></div><div className="stock-price"><strong>{money(Number(t.price))}</strong><span>per share</span></div><div className="trade-controls compact"><input aria-label={`${t.name} share quantity`} type="number" min="1" step="1" value={tradeAmounts[t.id] || "1"} onChange={(e) => setTradeAmounts({ ...tradeAmounts, [t.id]: e.target.value })} /><button className="primary" disabled={busy} onClick={() => void trade(t.id, "buy")}>Buy</button><button className="secondary" disabled={busy || held(t.id) < 1} onClick={() => void trade(t.id, "sell")}>Sell</button></div></article>; })}</section>
      <p className="fineprint">D.Coin follows the average percentage change across active teacher stocks. Prices and balances use simulated Jeff Bucks only.</p></>}

    {tab === "portfolio" && <><section className="market-head"><div><p className="eyebrow">YOUR ACCOUNT</p><h2>Portfolio & activity</h2></div></section><section className="portfolio-grid"><div className="panel"><h3>What you own</h3><div className="holding-row"><span>D.Coin</span><strong>{held("DCOIN").toFixed(2)}</strong><span>{money(held("DCOIN") * dcoinPrice)}</span></div>{teachers.filter((t) => held(t.id) > 0).map((t) => <div className="holding-row" key={t.id}><span>{t.name}</span><strong>{held(t.id)} shares</strong><span>{money(held(t.id) * Number(t.price))}</span></div>)}{positions.length === 0 && <p className="empty">Your portfolio is empty. Visit Market to make your first trade.</p>}</div><div className="panel"><h3>Recent activity</h3>{transactions.map((tx) => <div className="activity-row" key={tx.id}><span className={tx.side === "buy" || tx.side === "award" ? "dot green" : "dot amber"} /><div><strong>{tx.side === "award" ? "Jeff Bucks award" : tx.side === "deduction" ? "Jeff Bucks removed" : tx.side === "admin_adjustment" ? "Admin portfolio adjustment" : `${tx.side === "buy" ? "Bought" : "Sold"} ${tx.asset_code === "DCOIN" ? "D.Coin" : tx.asset_code}`}</strong><small>{new Date(tx.created_at).toLocaleString()} {tx.note ? `· ${tx.note}` : ""}</small></div><b>{tx.side === "admin_adjustment" ? "±" : tx.side === "sell" || tx.side === "award" ? "+" : "−"}{money(Number(tx.total))}</b></div>)}{transactions.length === 0 && <p className="empty">Your activity will appear here.</p>}</div></section></>}

    {tab === "profile" && <><section className="market-head"><div><p className="eyebrow">YOUR ACCOUNT</p><h2>Customize your profile</h2></div></section><form className="panel auth-form profile-panel" onSubmit={(e) => void saveOwnProfile(e)}><label>Display name<input required minLength={2} maxLength={40} value={profileName} onChange={(e) => setProfileName(e.target.value)} /></label><fieldset className="color-picker"><legend>Profile color</legend><div>{["#216a51", "#2855a6", "#9a4f79", "#b66a20", "#586275", "#8a4e35"].map((color) => <button key={color} type="button" aria-label={"Choose " + color} className={profileColor === color ? "color-swatch selected" : "color-swatch"} style={{ backgroundColor: color }} onClick={() => setProfileColor(color)} />)}</div></fieldset><button className="primary" disabled={busy}>Save profile</button></form></>}

    {tab === "admin" && profile && profile.role !== "student" && <><section className="market-head"><div><p className="eyebrow">CLASSROOM CONTROLS</p><h2>Admin</h2></div></section><section className="admin-grid"><form className="panel auth-form" onSubmit={(e) => void award(e)}><h3>Award Jeff Bucks</h3><p className="muted">Record approved classroom work as a balance award.</p><label>Student email<input type="email" required value={awardEmail} onChange={(e) => setAwardEmail(e.target.value)} /></label><label>Amount<input type="number" min="0.01" step="0.01" required value={awardAmount} onChange={(e) => setAwardAmount(e.target.value)} /></label><label>Reason<input required value={awardNote} onChange={(e) => setAwardNote(e.target.value)} placeholder="Approved classroom work" /></label><button className="primary" disabled={busy}>Award Jeff Bucks</button></form><form className="panel auth-form" onSubmit={(e) => void removeBucks(e)}><h3>Remove Jeff Bucks</h3><p className="muted">Deduct classroom currency and record the reason.</p><label>Student email<input type="email" required value={removeEmail} onChange={(e) => setRemoveEmail(e.target.value)} /></label><label>Amount<input type="number" min="0.01" step="0.01" required value={removeAmount} onChange={(e) => setRemoveAmount(e.target.value)} /></label><label>Reason<input required value={removeNote} onChange={(e) => setRemoveNote(e.target.value)} placeholder="Reason for removing Bucks" /></label><button className="secondary manage-toggle" disabled={busy}>Remove Jeff Bucks</button></form><form className="panel auth-form" onSubmit={(e) => void addTeacher(e)}><h3>Add a teacher stock</h3><p className="muted">Set the starting price. Buys raise it; sells lower it.</p><label>Teacher name<input required value={teacherName} onChange={(e) => setTeacherName(e.target.value)} /></label><label>Market symbol<input required maxLength={8} value={teacherSymbol} onChange={(e) => setTeacherSymbol(e.target.value)} placeholder="SMITH" /></label><label>Starting price<input type="number" min="0.01" step="0.01" required value={teacherPrice} onChange={(e) => setTeacherPrice(e.target.value)} /></label><button className="primary" disabled={busy}>Add teacher stock</button></form></section>

    <section className="panel manage-panel"><h3>Users & admins</h3><p className="muted">Edit display names and Jeff Bucks, and review or adjust each person’s holdings. Balance changes are recorded in their activity.</p>{users.filter((user) => user.role !== "superadmin").map((user) => { const assets = [{ code: "DCOIN", label: "D.Coin" }, ...teachers.map((teacher) => ({ code: teacher.id, label: teacher.name + " (" + teacher.symbol + ")" }))]; return <article className="user-admin-card" key={user.user_id}><div className="user-admin-heading"><div><strong>{user.display_name}</strong><span>{user.email || "No email"} · {user.role === "admin" ? "Admin" : "Student"}</span></div>{profile.role === "superadmin" && <button className={user.role === "admin" ? "secondary manage-toggle" : "primary"} disabled={busy} onClick={() => void changeManagedRole(user)}>{user.role === "admin" ? "Remove admin" : "Make admin"}</button>}</div><div className="user-admin-fields"><label>Name<input value={userNameEdits[user.user_id] ?? user.display_name} onChange={(e) => setUserNameEdits({ ...userNameEdits, [user.user_id]: e.target.value })} /></label><label>Jeff Bucks<input type="number" min="0" max="1000000" step="0.01" value={userBalanceEdits[user.user_id] ?? String(user.balance)} onChange={(e) => setUserBalanceEdits({ ...userBalanceEdits, [user.user_id]: e.target.value })} /></label><button className="primary" disabled={busy} onClick={() => void saveManagedUser(user)}>Save account</button></div><details className="holdings-admin"><summary>Manage holdings</summary>{assets.map((asset) => { const current = Number(userPositions.find((position) => position.user_id === user.user_id && position.asset_code.toUpperCase() === asset.code.toUpperCase())?.quantity || 0); const key = user.user_id + ":" + asset.code; return <div className="holding-admin-row" key={asset.code}><span>{asset.label}</span><input type="number" min="0" max="10000" step="1" aria-label={asset.label + " quantity for " + user.display_name} value={userHoldingEdits[key] ?? String(current)} onChange={(e) => setUserHoldingEdits({ ...userHoldingEdits, [key]: e.target.value })} /><button className="secondary manage-toggle" disabled={busy} onClick={() => void saveManagedHolding(user, asset.code, current)}>Save shares</button></div>; })}</details></article>; })}{users.filter((user) => user.role !== "superadmin").length === 0 && <p className="empty">No student or admin accounts yet.</p>}</section>

    <section className="panel manage-panel"><h3>Manage teacher stocks</h3><p className="muted">Set a current quote or remove a stock from trading. Removal refunds holders at the quoted price. Permanent deletion removes the stock and its linked trade history after refunding remaining shares.</p>{teachers.map((teacher) => <div className="manage-row" key={teacher.id}><div className="manage-name"><strong>{teacher.name}</strong><span>{teacher.symbol} · {teacher.active ? "In market" : "Removed from market"}</span></div><label className="manage-price">Current price<input type="number" min="0.10" step="0.01" value={adminPrices[teacher.id] ?? String(teacher.price)} onChange={(e) => setAdminPrices({ ...adminPrices, [teacher.id]: e.target.value })} /></label><button className="primary" disabled={busy || !teacher.active} onClick={() => void saveTeacherPrice(teacher)}>Save price</button><button className="secondary manage-toggle" disabled={busy} onClick={() => void setTeacherActive(teacher, !teacher.active)}>{teacher.active ? "Remove" : "Restore"}</button><button className="danger" disabled={busy || teacher.active} onClick={() => void deleteTeacher(teacher)}>Delete permanently</button></div>)}</section><p className="hint admin-hint">Overall admins are appointed in Supabase. They can make or remove regular admins here.</p></>}
    <footer>Jeff Bucks Market <span>·</span> A classroom simulation, not real money or financial investing</footer></main>;
}
