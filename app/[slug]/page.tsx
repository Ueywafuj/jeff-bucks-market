"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

type Role = "student" | "teacher" | "admin" | "superadmin";
type Profile = { user_id: string; display_name: string; role: Role; balance: number; avatar_color: string };
type UserAccount = { user_id: string; display_name: string; email: string | null; role: Role; balance: number; avatar_color: string };
type Teacher = { id: string; name: string; symbol: string; price: number; base_price: number; active: boolean };
type Prize = { id: string; name: string; price: number; active: boolean };
type Position = { asset_code: string; quantity: number };
type PrizeHolding = { user_id: string; prize_id: string; quantity: number };
type Tx = { id: number; asset_code: string; side: string; quantity: number; unit_price: number; total: number; created_at: string; note: string | null };
type CriticalPrompt = { id: string; title: string; passage: string; question: string };
type CriticalSubmission = { id: string; user_id: string; student_name: string; prompt_id: string; prompt_title: string; passage: string; question: string; answer: string; status: "pending" | "graded"; score: number | null; feedback: string | null; reward_amount: number; submitted_at: string; graded_at: string | null; student_read_at: string | null };
type Theme = "system" | "light" | "dark";
type AppTab = "home" | "market" | "portfolio" | "profile" | "english" | "notifications" | "grade" | "admin";
type PageContent = { page_key: string; title: string; content: string };
type AppFeedback = { id: string; user_id: string; display_name: string; message: string; created_at: string };
const pathToTab: Record<string, AppTab> = { "/home":"home", "/market":"market", "/my-portfolio":"portfolio", "/profile":"profile", "/english-challenge":"english", "/notifications":"notifications", "/grade-writing":"grade", "/admin":"admin", "/add-jb":"admin" };
const tabToPath: Record<AppTab, string> = { home:"/home", market:"/market", portfolio:"/my-portfolio", profile:"/profile", english:"/english-challenge", notifications:"/notifications", grade:"/grade-writing", admin:"/admin" };
const pageLabels: Record<string, string> = { home:"Home", market:"Market", portfolio:"My portfolio", profile:"Profile", english:"English challenge", notifications:"Notifications", grade:"Grade writing", admin:"Admin" };
const helpKeyForTab: Record<AppTab, string> = { home:"help_home", market:"help_market", portfolio:"help_portfolio", profile:"help_profile", english:"help_english", notifications:"help_notifications", grade:"help_grade", admin:"help_admin" };
export default function Home() {
  const router = useRouter();
  const pathname = usePathname();
  const tab = pathToTab[pathname] || "home";
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const setTab = (nextTab: AppTab) => router.push(nextTab === "admin" && profile?.role === "teacher" ? "/add-jb" : tabToPath[nextTab]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [prizes, setPrizes] = useState<Prize[]>([]);
  const [positions, setPositions] = useState<Position[]>([]);
  const [prizeHoldings, setPrizeHoldings] = useState<PrizeHolding[]>([]);
  const [transactions, setTransactions] = useState<Tx[]>([]);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [userPositions, setUserPositions] = useState<(Position & { user_id: string })[]>([]);
  const [profileName, setProfileName] = useState("");
  const [profileColor, setProfileColor] = useState("#216a51");
  const [theme, setTheme] = useState<Theme>("system");
  const [appSettings, setAppSettings] = useState<Record<string, string>>({});
  const [brandingDraft, setBrandingDraft] = useState<Record<string, string>>({});
  const [brandingEditing, setBrandingEditing] = useState(false);
  const [teacherDetailsEdits, setTeacherDetailsEdits] = useState<Record<string, { name: string; symbol: string }>>({});
  const [userNameEdits, setUserNameEdits] = useState<Record<string, string>>({});
  const [userBalanceEdits, setUserBalanceEdits] = useState<Record<string, string>>({});
  const [userHoldingEdits, setUserHoldingEdits] = useState<Record<string, string>>({});
  const [userRoleEdits, setUserRoleEdits] = useState<Record<string, Role>>({});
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
  const [prizeName, setPrizeName] = useState("");
  const [prizePrice, setPrizePrice] = useState("10");
  const [prizeAmounts, setPrizeAmounts] = useState<Record<string, string>>({});
  const [prizeRedeemAmounts, setPrizeRedeemAmounts] = useState<Record<string, string>>({});
  const [criticalAnswer, setCriticalAnswer] = useState("");
  const [criticalPrompts, setCriticalPrompts] = useState<CriticalPrompt[]>([]);
  const [criticalPromptId, setCriticalPromptId] = useState("");
  const [criticalSubmissions, setCriticalSubmissions] = useState<CriticalSubmission[]>([]);
  const [criticalScores, setCriticalScores] = useState<Record<string, string>>({});
  const [criticalFeedback, setCriticalFeedback] = useState<Record<string, string>>({});
  const [pageContents, setPageContents] = useState<Record<string, PageContent>>({});
  const [feedbackText, setFeedbackText] = useState("");
  const [feedbackRows, setFeedbackRows] = useState<AppFeedback[]>([]);
  const [helpOpen, setHelpOpen] = useState(false);
  const [helpEditing, setHelpEditing] = useState(false);
  const [helpTitleDraft, setHelpTitleDraft] = useState("");
  const [helpBodyDraft, setHelpBodyDraft] = useState("");
  const [welcomeEditing, setWelcomeEditing] = useState(false);
  const [welcomeTitleDraft, setWelcomeTitleDraft] = useState("");
  const [welcomeBodyDraft, setWelcomeBodyDraft] = useState("");

  const loadData = useCallback(async () => {
    if (!supabase) return;
    const { data: settingsRows } = await supabase.from("app_settings").select("setting_key,setting_value");
    if (settingsRows) {
      const settings = Object.fromEntries(settingsRows.map((row) => [row.setting_key, row.setting_value])) as Record<string, string>;
      setAppSettings(settings);
      if (!brandingEditing) setBrandingDraft(settings);
    }
    if (!session?.user) return;
    const [p, t, h, x, prizeRows, ownPrizeRows, promptRows, pageRows] = await Promise.all([
      supabase.from("profiles").select("user_id,display_name,role,balance,avatar_color").eq("user_id", session.user.id).single(),
      supabase.from("teachers").select("id,name,symbol,price,base_price,active").order("name"),
      supabase.from("positions").select("asset_code,quantity").eq("user_id", session.user.id),
      supabase.from("transactions").select("id,asset_code,side,quantity,unit_price,total,created_at,note").eq("user_id", session.user.id).order("created_at", { ascending: false }).limit(20),
      supabase.from("prizes").select("id,name,price,active").order("name"),
      supabase.from("prize_holdings").select("user_id,prize_id,quantity").eq("user_id", session.user.id),
      supabase.from("critical_thinking_prompts").select("id,title,passage,question").eq("active", true).order("title"),
      supabase.from("app_pages").select("page_key,title,content"),
    ]);
    if (pageRows.data) setPageContents(Object.fromEntries((pageRows.data as PageContent[]).map((page) => [page.page_key, page])));
    if (promptRows.data) {
      const promptData = promptRows.data as CriticalPrompt[];
      setCriticalPrompts(promptData);
      if (promptData.length) setCriticalPromptId((current) => current || promptData[0].id);
    }
    if (p.data) {
      const currentProfile = p.data as Profile;
      setProfile(currentProfile); setProfileName(currentProfile.display_name || "");
      setProfileColor(currentProfile.avatar_color || "#216a51");
      if (currentProfile.role === "admin" || currentProfile.role === "superadmin") {
        const [userRows, positionRows] = await Promise.all([
          supabase.from("profiles").select("user_id,display_name,email,role,balance,avatar_color").order("display_name"),
          supabase.from("positions").select("user_id,asset_code,quantity"),
        ]);
        if (userRows.data) setUsers(userRows.data as UserAccount[]);
        const { data: prizePositionRows } = await supabase.from("prize_holdings").select("user_id,prize_id,quantity");
        if (positionRows.data) setUserPositions(positionRows.data as (Position & { user_id: string })[]);
        if (prizePositionRows) setPrizeHoldings(prizePositionRows as PrizeHolding[]);
        if (currentProfile.role === "superadmin") {
          const { data: feedbackData } = await supabase.from("app_feedback").select("id,user_id,display_name,message,created_at").order("created_at", { ascending: false });
          if (feedbackData) setFeedbackRows(feedbackData as AppFeedback[]);
        } else setFeedbackRows([]);
      } else { setUsers([]); setUserPositions([]); }
      const { data: writingRows } = await supabase.from("critical_thinking_submissions")
        .select("id,user_id,student_name,prompt_id,prompt_title,passage,question,answer,status,score,feedback,reward_amount,submitted_at,graded_at,student_read_at")
        .order("submitted_at", { ascending: false });
      if (writingRows) setCriticalSubmissions(writingRows as CriticalSubmission[]);
    }
    if (t.data) setTeachers(t.data as Teacher[]);
    if (h.data) setPositions(h.data as Position[]);
    if (x.data) setTransactions(x.data as Tx[]);
    if (prizeRows.data) setPrizes(prizeRows.data as Prize[]);
    if (ownPrizeRows.data) setPrizeHoldings((current) => {
      const admins = current.filter((holding) => holding.user_id !== session.user.id);
      return [...admins, ...(ownPrizeRows.data as PrizeHolding[])];
    });
  }, [session, brandingEditing]);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setAuthReady(true); });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, current) => { setSession(current); setAuthReady(true); });
    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    const savedTheme = window.localStorage.getItem("jeff-bucks-theme");
    if (savedTheme === "system" || savedTheme === "light" || savedTheme === "dark") setTheme(savedTheme);
  }, []);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const applyTheme = () => {
      document.documentElement.dataset.theme = theme === "system" ? (media.matches ? "dark" : "light") : theme;
    };
    applyTheme();
    window.localStorage.setItem("jeff-bucks-theme", theme);
    if (theme === "system") {
      media.addEventListener("change", applyTheme);
      return () => media.removeEventListener("change", applyTheme);
    }
  }, [theme]);

  useEffect(() => { void loadData(); }, [loadData]);

  useEffect(() => {
    if (pathname === "/") { router.replace("/home"); return; }
    if (!pathToTab[pathname]) { router.replace("/home"); return; }
    if (authReady && !session && pathname !== "/home") { router.replace("/home"); return; }
    if (!profile) return;
    const isTeacher = profile.role === "teacher";
    const isAdmin = profile.role === "admin" || profile.role === "superadmin";
    const isTopAdmin = profile.role === "superadmin";
    const teacherBlockedRoutes = ["/market", "/my-portfolio", "/english-challenge", "/admin"];
    if (isTeacher && teacherBlockedRoutes.includes(pathname)) { router.replace("/home"); return; }
    if (pathname === "/grade-writing" && !isTeacher && !isAdmin) { router.replace("/home"); return; }
    if (pathname === "/admin" && !isAdmin) { router.replace("/home"); return; }
    if (pathname === "/add-jb" && !isTeacher && !isTopAdmin) { router.replace("/home"); return; }
  }, [pathname, router, session, profile, authReady]);

  useEffect(() => {
    if (!supabase || !session) return;
    const client = supabase;
    const channel = client.channel("classroom-market")
      .on("postgres_changes", { event: "*", schema: "public", table: "teachers" }, () => { void loadData(); })
      .on("postgres_changes", { event: "*", schema: "public", table: "prizes" }, () => { void loadData(); })
      .on("postgres_changes", { event: "*", schema: "public", table: "market_state" }, () => { void loadData(); })
      .on("postgres_changes", { event: "*", schema: "public", table: "positions" }, () => { void loadData(); })
      .on("postgres_changes", { event: "*", schema: "public", table: "prize_holdings" }, () => { void loadData(); })
      .on("postgres_changes", { event: "*", schema: "public", table: "critical_thinking_submissions" }, () => { void loadData(); })
      .on("postgres_changes", { event: "*", schema: "public", table: "app_pages" }, () => { void loadData(); })
      .on("postgres_changes", { event: "*", schema: "public", table: "app_settings" }, () => { void loadData(); })
      .on("postgres_changes", { event: "*", schema: "public", table: "app_feedback" }, () => { void loadData(); })
      .on("postgres_changes", { event: "*", schema: "public", table: "profiles" }, () => { void loadData(); })
      .on("postgres_changes", { event: "*", schema: "public", table: "transactions", filter: `user_id=eq.${session.user.id}` }, () => { void loadData(); })
      .subscribe();
    return () => { void client.removeChannel(channel); };
  }, [session, loadData]);

  const activeTeachers = useMemo(() => teachers.filter((teacher) => teacher.active), [teachers]);
  const getSetting = (key: string, fallback: string) => appSettings[key] || fallback;
  const brandName = getSetting("brand_name", "Jeff Bucks");
  const brandTagline = getSetting("brand_tagline", "CLASSROOM MARKET");
  const brandMark = getSetting("brand_mark", "JB");
  const currencyName = getSetting("currency_name", "Jeff Bucks");
  const currencySymbol = getSetting("currency_symbol", "JB");
  const marketIndexName = getSetting("market_index_name", "D.Coin");
  const stockNameSingular = getSetting("stock_name_singular", "Teacher stock");
  const stockNamePlural = getSetting("stock_name_plural", "Teacher stocks");
  const roleLabel = (role: Role) => getSetting(`role_label_${role}`, role === "superadmin" ? "Overall admin" : role[0].toUpperCase() + role.slice(1));
  const money = (n: number) => `${currencySymbol} ${Number(n || 0).toFixed(2)}`;
  const brandText = (text: string) => text.replace(/Jeff Bucks/g, currencyName).replace(/D\.Coin/g, marketIndexName).replace(/\bJB\b/g, currencySymbol);
  useEffect(() => { document.title = brandName; }, [brandName]);
  const dcoinPrice = useMemo(() => activeTeachers.length ? activeTeachers.reduce((sum, t) => sum + Number(t.price) / Number(t.base_price), 0) / activeTeachers.length * 100 : 100, [activeTeachers]);
  const held = (code: string) => Number(positions.find((p) => p.asset_code.toLowerCase() === code.toLowerCase())?.quantity || 0);
  const prizeCount = (prizeId: string, userId = session?.user.id) => Number(prizeHoldings.find((holding) => holding.prize_id === prizeId && holding.user_id === userId)?.quantity || 0);
  const assetName = (code: string) => code.toUpperCase() === "DCOIN" ? marketIndexName : teachers.find((teacher) => teacher.id.toLowerCase() === code.toLowerCase())?.name || code;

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

  function openHelp() {
    const key = pathname === "/add-jb" ? "help_add_jb" : helpKeyForTab[tab];
    const page = pageContents[key];
    setHelpTitleDraft(page?.title || `${pageLabels[tab]} help`);
    setHelpBodyDraft(page?.content || "Help information has not been added yet.");
    setHelpEditing(false);
    setHelpOpen(true);
  }

  async function savePageContent(key: string, title: string, content: string) {
    if (!supabase || profile?.role !== "superadmin") return;
    setBusy(true); setMessage("");
    const { error } = await supabase.rpc("save_app_page_content", { p_page_key:key, p_title:title, p_content:content });
    if (error) setMessage(error.message);
    else {
      setPageContents((current) => ({ ...current, [key]: { page_key:key, title, content } }));
      setMessage("Page text saved."); setHelpEditing(false); setHelpOpen(false); setWelcomeEditing(false);
    }
    setBusy(false);
  }

  async function submitAppFeedback(e: FormEvent) {
    e.preventDefault(); if (!supabase) return;
    setBusy(true); setMessage("");
    const { error } = await supabase.rpc("submit_app_feedback", { p_message: feedbackText });
    setMessage(error?.message || "Thanks! Your feedback was sent to the overall admins.");
    if (!error) setFeedbackText("");
    setBusy(false);
  }

  async function saveManagedUser(user: UserAccount) {
    if (!supabase) return;
    setBusy(true); setMessage("");
    const nameResult = await supabase.rpc("admin_set_user_name", { p_user_id: user.user_id, p_display_name: userNameEdits[user.user_id] ?? user.display_name });
    const balanceResult = user.role !== "teacher"
      ? await supabase.rpc("admin_set_user_balance", { p_user_id: user.user_id, p_balance: Number(userBalanceEdits[user.user_id] ?? user.balance), p_note: "Updated by classroom administrator" })
      : { error: null };
    setMessage(nameResult.error?.message || balanceResult.error?.message || user.display_name + "'s account was updated.");
    await loadData(); setBusy(false);
  }

  async function saveManagedRole(user: UserAccount) {
    if (!supabase) return;
    const nextRole = userRoleEdits[user.user_id] ?? user.role;
    if (!window.confirm(`Set ${user.display_name}'s role to ${nextRole}?`)) return;
    setBusy(true); setMessage("");
    const { error } = await supabase.rpc("admin_set_user_role", { p_user_id: user.user_id, p_role: nextRole });
    setMessage(error?.message || `${user.display_name}'s role was updated to ${nextRole}.`);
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
    setMessage(error?.message || `${side === "buy" ? "Bought" : "Sold"} ${amount} ${code === "DCOIN" ? marketIndexName : "share(s) of " + (teachers.find((t) => t.id === code)?.name || "stock")}.`);
    await loadData(); setBusy(false);
  }

  async function award(e: FormEvent) {
    e.preventDefault(); if (!supabase) return;
    setBusy(true); setMessage("");
    const { error } = await supabase.rpc("admin_award_bucks", { p_email: awardEmail, p_amount: Number(awardAmount), p_note: awardNote });
    setMessage(error?.message || `${currencyName} awarded.`); setAwardNote(""); await loadData(); setBusy(false);
  }


  async function removeBucks(e: FormEvent) {
    e.preventDefault(); if (!supabase) return;
    setBusy(true); setMessage("");
    const { error } = await supabase.rpc("admin_remove_bucks", { p_email: removeEmail, p_amount: Number(removeAmount), p_note: removeNote });
    setMessage(error?.message || `${currencyName} removed from the student's balance.`);
    setRemoveNote(""); await loadData(); setBusy(false);
  }
  async function addTeacher(e: FormEvent) {
    e.preventDefault(); if (!supabase) return;
    setBusy(true); setMessage("");
    const { error } = await supabase.rpc("admin_add_teacher", { p_name: teacherName, p_symbol: teacherSymbol.toUpperCase(), p_starting_price: Number(teacherPrice) });
    setMessage(error?.message || `${stockNameSingular} added.`); setTeacherName(""); setTeacherSymbol(""); await loadData(); setBusy(false);
  }

  async function buyPrize(prize: Prize) {
    if (!supabase) return;
    const quantity = Number(prizeAmounts[prize.id] || 1);
    setBusy(true); setMessage("");
    const { error } = await supabase.rpc("purchase_prize", { p_prize_id: prize.id, p_quantity: quantity });
    setMessage(error?.message || `Bought ${quantity} ${prize.name}${quantity === 1 ? "" : "s"}.`);
    await loadData(); setBusy(false);
  }

  async function addPrize(e: FormEvent) {
    e.preventDefault(); if (!supabase) return;
    setBusy(true); setMessage("");
    const { error } = await supabase.rpc("admin_add_prize", { p_name: prizeName, p_price: Number(prizePrice) });
    setMessage(error?.message || "Prize added to the market."); setPrizeName(""); await loadData(); setBusy(false);
  }

  async function setPrizeActive(prize: Prize, active: boolean) {
    if (!supabase) return;
    if (!active && !window.confirm(`Remove ${prize.name} from the student market? Students who already own it will keep it.`)) return;
    setBusy(true); setMessage("");
    const { error } = await supabase.rpc("admin_set_prize_active", { p_prize_id: prize.id, p_active: active });
    setMessage(error?.message || `${prize.name} ${active ? "returned to" : "removed from"} the market.`);
    await loadData(); setBusy(false);
  }

  async function deletePrize(prize: Prize) {
    if (!supabase) return;
    if (!window.confirm("Permanently delete " + prize.name + " from the market? This cannot be undone. Any copies still in accounts will block deletion, and the purchase/redemption history will remain.")) return;
    setBusy(true); setMessage("");
    const { error } = await supabase.rpc("admin_delete_prize", { p_prize_id: prize.id });
    if (error) {
      setMessage(error.message);
      window.alert("The prize was not deleted. " + error.message);
    } else {
      setMessage(prize.name + " was permanently deleted.");
    }
    await loadData(); setBusy(false);
  }

  async function redeemPrize(user: UserAccount, prize: Prize) {
    const key = user.user_id + ":" + prize.id;
    const quantity = Number(prizeRedeemAmounts[key] || 1);
    if (!supabase || quantity < 1 || quantity > prizeCount(prize.id, user.user_id) || quantity !== Math.trunc(quantity)) return;
    if (!window.confirm(`Mark ${quantity} ${prize.name} as redeemed in real life for ${user.display_name}? This removes them from the portfolio without refunding ${currencyName}.`)) return;
    setBusy(true); setMessage("");
    const { error } = await supabase.rpc("admin_redeem_prize", { p_user_id: user.user_id, p_prize_id: prize.id, p_quantity: quantity });
    setMessage(error?.message || `${quantity} ${prize.name} marked redeemed for ${user.display_name}.`);
    await loadData(); setBusy(false);
  }

  async function redeemMyPrize(prize: Prize) {
    if (!supabase || !profile || prizeCount(prize.id) < 1 || (profile.role !== "admin" && profile.role !== "superadmin")) return;
    if (!window.confirm("Mark one " + prize.name + " as redeemed in real life? This removes it from your portfolio without refunding ${currencyName}.")) return;
    setBusy(true); setMessage("");
    const { error } = await supabase.rpc("admin_redeem_prize", { p_user_id: session!.user.id, p_prize_id: prize.id, p_quantity: 1 });
    setMessage(error?.message || "One " + prize.name + " marked redeemed.");
    await loadData(); setBusy(false);
  }

  async function submitCriticalThinking(e: FormEvent) {
    e.preventDefault();
    if (!supabase || !profile || !["student", "admin", "superadmin"].includes(profile.role)) {
      setMessage("This account cannot submit writing. Ask an administrator to check that your role is Student or Admin."); return;
    }
    if (!criticalPromptId) { setMessage("Choose an available writing prompt first."); return; }
    setBusy(true); setMessage("");
    const { error } = await supabase.rpc("submit_critical_thinking", { p_prompt_id: criticalPromptId, p_answer: criticalAnswer });
    setMessage(error?.message || "Your writing was submitted. A teacher or admin will review it.");
    if (!error) setCriticalAnswer("");
    await loadData(); setBusy(false);
  }

  async function openNotifications() {
    setTab("notifications");
    if (!supabase || !profile || isTeacher) return;
    const unreadOwn = criticalSubmissions.some((submission) => submission.user_id === session?.user.id && submission.status === "graded" && !submission.student_read_at);
    if (!unreadOwn) return;
    const { error } = await supabase.rpc("mark_my_critical_thinking_notifications_read");
    if (error) setMessage("Could not mark writing results as read. Run the latest critical thinking SQL in Supabase, then reload.");
    else await loadData();
  }

  async function gradeCriticalThinking(submission: CriticalSubmission) {
    if (!supabase) return;
    const score = Number(criticalScores[submission.id] ?? 3);
    const feedback = (criticalFeedback[submission.id] ?? "").trim();
    if (score < 0 || score > 4 || !Number.isInteger(score) || feedback.length < 2) {
      setMessage("Choose a score from 0 to 4 and write feedback."); return;
    }
    setBusy(true); setMessage("");
    const { data, error } = await supabase.rpc("admin_grade_critical_thinking", {
      p_submission_id: submission.id, p_score: score, p_feedback: feedback,
    });
    const result = data as { reward_amount?: number; score?: number } | null;
    const reward = Number(result?.reward_amount || 0);
    const rewardText = reward > 0 ? `earned ${money(reward)}` : reward < 0 ? `had ${money(Math.abs(reward))} deducted` : "had no balance change";
    setMessage(error?.message || `${submission.student_name} received ${result?.score ?? score}/4 and ${rewardText}.`);
    await loadData(); setBusy(false);
  }

  async function saveTeacherPrice(teacher: Teacher) {
    if (!supabase) return;
    setBusy(true); setMessage("");
    const { error } = await supabase.rpc("admin_set_teacher_price", { p_teacher_id: teacher.id, p_new_price: Number(adminPrices[teacher.id] ?? teacher.price) });
    setMessage(error?.message || `${teacher.name}'s price updated.`); await loadData(); setBusy(false);
  }

  async function saveTeacherDetails(teacher: Teacher) {
    if (!supabase) return;
    const draft = teacherDetailsEdits[teacher.id] ?? { name: teacher.name, symbol: teacher.symbol };
    setBusy(true); setMessage("");
    const { error } = await supabase.rpc("admin_update_teacher_details", {
      p_teacher_id: teacher.id, p_name: draft.name, p_symbol: draft.symbol,
    });
    setMessage(error?.message || `${draft.name} stock name and symbol saved.`);
    await loadData(); setBusy(false);
  }

  async function saveBranding(e: FormEvent) {
    e.preventDefault();
    if (!supabase) return;
    setBusy(true); setMessage("");
    const { error } = await supabase.rpc("admin_save_app_settings", { p_settings: brandingDraft });
    if (error) {
      setMessage(error.message);
    } else {
      setAppSettings(brandingDraft);
      setBrandingEditing(false);
      setMessage("App name and display labels saved for everyone.");
    }
    setBusy(false);
  }

  async function setTeacherActive(teacher: Teacher, active: boolean) {
    if (!supabase) return;
    if (!active && !window.confirm(`Remove ${teacher.name} from trading? Every student holding shares will receive ${currencyName} for their shares at the current price of ${money(Number(teacher.price))} per share. This refund cannot be undone.`)) return;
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
  if (!supabase) return <main className="setup"><div className="setup-card"><div className="brand-mark">{brandMark}</div><p className="eyebrow">{brandTagline}</p><h1>{brandName}</h1><p className="muted">Connect your Supabase project to get started.</p><ol><li>Copy <code>.env.example</code> to <code>.env.local</code>.</li><li>Add the project URL and publishable key from Supabase → Project Settings → API Keys.</li><li>Run the SQL in <code>supabase/schema.sql</code> in the Supabase SQL Editor.</li></ol><p className="hint">Use only the publishable key here. Never put a secret or service role key in a browser app.</p></div></main>;

  if (!session) return <main className="setup"><div className="setup-card"><div className="brand-mark">{brandMark}</div><p className="eyebrow">{brandTagline}</p><h1>{brandName}</h1><p className="muted">A shared classroom market. Trade with classroom currency.</p><form className="auth-form" onSubmit={(e) => void auth(e, "signin")}><label>Email<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label><label>Password<input type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} /></label><button className="primary wide" disabled={busy}>Sign in</button></form><details><summary>New student? Create an account</summary><form className="auth-form" onSubmit={(e) => void auth(e, "signup")}><label>Your name<input required value={name} onChange={(e) => setName(e.target.value)} /></label><label>Email<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label><label>Password<input type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} /></label><button className="secondary wide" disabled={busy}>Create account</button></form></details>{message && <p className="notice">{message}</p>}<p className="hint">Classroom credits only. No real money or real investments.</p></div></main>;

  const isTeacher = profile?.role === "teacher";
  const isSuperadmin = profile?.role === "superadmin";
  const isAdmin = profile?.role === "admin" || isSuperadmin;
  const visiblePrizes = prizes.filter((prize) => prize.active);
  const ownedPrizeCount = prizeHoldings.filter((holding) => holding.user_id === session.user.id && Number(holding.quantity) > 0).reduce((sum, holding) => sum + Number(holding.quantity), 0);
  const ownCriticalSubmissions = criticalSubmissions.filter((submission) => submission.user_id === session.user.id);
  const ownCriticalSubmission = ownCriticalSubmissions[0];
  const utcToday = new Date(); utcToday.setUTCHours(0, 0, 0, 0);
  const criticalSubmissionsToday = ownCriticalSubmissions.filter((submission) => new Date(submission.submitted_at) >= utcToday).length;
  const unreadResultCount = ownCriticalSubmissions.filter((submission) => submission.status === "graded" && !submission.student_read_at).length;
  const pendingGradeCount = criticalSubmissions.filter((submission) => submission.status === "pending").length;
  const notificationCount = (isTeacher || isAdmin ? pendingGradeCount : 0) + (isTeacher ? 0 : unreadResultCount);
  const selectedCriticalPrompt = criticalPrompts.find((prompt) => prompt.id === criticalPromptId) || criticalPrompts[0];
  return <main className="app-shell">
    <header className="topbar"><a className="brand" href="/home"><span className="brand-mark small">{brandMark}</span><span>{brandName}<span className="brand-sub">{brandTagline}</span></span></a><nav><button className={tab === "home" ? "nav active" : "nav"} onClick={() => setTab("home")}>Home</button>{!isTeacher && <><button className={tab === "market" ? "nav active" : "nav"} onClick={() => setTab("market")}>Market</button><button className={tab === "portfolio" ? "nav active" : "nav"} onClick={() => setTab("portfolio")}>My portfolio</button><button className={tab === "english" ? "nav active" : "nav"} onClick={() => setTab("english")}>English challenge</button></>}<button className={tab === "profile" ? "nav active" : "nav"} onClick={() => setTab("profile")}>Profile</button>{(isAdmin || isTeacher) && <><button className={tab === "grade" ? "nav active" : "nav"} onClick={() => setTab("grade")}>Grade writing</button><button className={tab === "admin" ? "nav active" : "nav"} onClick={() => setTab("admin")}>{isTeacher ? <>Add {currencySymbol}</> : "Admin"}</button></>}</nav><div className="account"><span className="avatar" style={{ backgroundColor: profile?.avatar_color || "#216a51" }}>{(profile?.display_name || "?").slice(0,1).toUpperCase()}</span><span>{profile?.display_name || session.user.email}</span><button className={tab === "notifications" ? "notification-icon active" : "notification-icon"} aria-label={notificationCount ? `Notifications, ${notificationCount} unread or ungraded` : "Notifications"} title={notificationCount ? `${notificationCount} unread or ungraded` : "Notifications"} onClick={() => void openNotifications()}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></svg>{notificationCount > 0 && <span className="notification-badge">{notificationCount > 99 ? "99+" : notificationCount}</span>}</button><button className="help-button" aria-label="Page help" title="Page help" onClick={openHelp}>?</button><button className="text-button" onClick={() => void supabase!.auth.signOut()}>Sign out</button></div></header>
    <section className="welcome"><div><p className="eyebrow">{isTeacher ? "TEACHER CONTROLS" : "YOUR CLASSROOM WALLET"}</p><h1>Good to see you, {profile?.display_name?.split(" ")[0] || "there"}.</h1><p className="muted">{isTeacher ? <>Award {currencyName} to students for approved classroom work.</> : "Explore the market and make your next move."}</p></div>{!isTeacher && <div className="balance-box"><span>Available balance</span><strong>{money(Number(profile?.balance || 0))}</strong></div>}</section>
    {message && <button className="notice dismiss" onClick={() => setMessage("")}>{message} <span>×</span></button>}
    {tab === "home" && <section className="panel welcome-page"><div className="welcome-page-heading"><div><p className="eyebrow">WELCOME</p><h2>{brandText(pageContents.welcome?.title || "Welcome to Jeff Bucks")}</h2></div>{isSuperadmin && !welcomeEditing && <button className="secondary welcome-edit" onClick={()=>{setWelcomeTitleDraft(brandText(pageContents.welcome?.title||"Welcome to Jeff Bucks"));setWelcomeBodyDraft(pageContents.welcome?.content||"");setWelcomeEditing(true)}}>Edit welcome page</button>}</div>{welcomeEditing ? <><label className="editor-label">Title<input maxLength={100} value={welcomeTitleDraft} onChange={(e)=>setWelcomeTitleDraft(e.target.value)}/></label><label className="editor-label">Welcome text<textarea rows={8} maxLength={10000} value={welcomeBodyDraft} onChange={(e)=>setWelcomeBodyDraft(e.target.value)}/></label><div className="editor-actions"><button className="primary" disabled={busy} onClick={()=>void savePageContent("welcome",welcomeTitleDraft,welcomeBodyDraft)}>Save welcome page</button><button className="secondary welcome-edit" onClick={()=>setWelcomeEditing(false)}>Cancel</button></div></> : <p className="page-copy">{brandText(pageContents.welcome?.content || "Welcome! Browse the market, see your portfolio, and take part in the English challenge.")}</p>}</section>}
    {!isTeacher && tab === "market" && <><section className="market-head"><div><p className="eyebrow">MARKET OVERVIEW</p><h2>The classroom market</h2></div><span className="live"><i /> LIVE MARKET</span></section>
      <section className="index-card index-readonly"><div className="index-copy"><span className="coin-icon">{marketIndexName.slice(0,1)}</span><div><span className="eyebrow">OVERALL CLASSROOM INDEX</span><h2>{marketIndexName}</h2><p className="muted">A read-only measure of {stockNameSingular.toLowerCase()} performance</p></div></div><div className="index-value"><span>Market index</span><strong>{money(dcoinPrice)}</strong><small>Average {stockNameSingular.toLowerCase()} performance</small></div></section>
      <div className="section-label"><h3>{stockNamePlural}</h3><span>Trade prices include the move caused by each trade</span></div><section className="stock-list">{activeTeachers.map((t) => { const change=(Number(t.price)/Number(t.base_price)-1)*100; return <article className="stock-row" key={t.id}><div className="ticker">{t.symbol.slice(0,3)}</div><div className="stock-name"><strong>{t.name}</strong><span>{t.symbol} · {held(t.id)} shares owned</span></div><div className="change"><b className={change>=0?"up":"down"}>{change>=0?"+":""}{change.toFixed(1)}%</b><span>since start</span></div><div className="stock-price"><strong>{money(Number(t.price))}</strong><span>per share</span></div><div className="trade-controls compact"><input type="number" min="1" step="1" value={tradeAmounts[t.id]||"1"} onChange={(e)=>setTradeAmounts({...tradeAmounts,[t.id]:e.target.value})}/><button className="primary" disabled={busy} onClick={()=>void trade(t.id,"buy")}>Buy</button><button className="secondary" disabled={busy||held(t.id)<1} onClick={()=>void trade(t.id,"sell")}>Sell</button></div></article>; })}{activeTeachers.length===0&&<p className="empty">No {stockNamePlural.toLowerCase()} yet.</p>}</section>
      <div className="section-label"><h3>Classroom prizes</h3><span>Use {currencyName} to buy multiple prizes</span></div><section className="stock-list">{visiblePrizes.map((prize)=><article className="stock-row" key={prize.id}><div className="ticker">★</div><div className="stock-name"><strong>{prize.name}</strong><span>{prizeCount(prize.id)} owned</span></div><div className="stock-price"><strong>{money(Number(prize.price))}</strong><span>per prize</span></div><div className="trade-controls compact"><input type="number" min="1" max="1000" step="1" value={prizeAmounts[prize.id]||"1"} onChange={(e)=>setPrizeAmounts({...prizeAmounts,[prize.id]:e.target.value})}/><button className="primary" disabled={busy||!profile||profile.role==="teacher"} onClick={()=>void buyPrize(prize)}>Buy</button></div></article>)}{visiblePrizes.length===0&&<p className="empty">No prizes available yet.</p>}</section><p className="fineprint">Classroom simulation using {currencyName} only.</p></>}
    {!isTeacher && tab === "portfolio" && <><section className="market-head"><h2>Portfolio & activity</h2></section><section className="portfolio-grid"><div className="panel"><h3>{stockNamePlural}</h3>{teachers.filter(t=>held(t.id)>0).map(t=><div className="holding-row" key={t.id}><span>{t.name}</span><strong>{held(t.id)} shares</strong><span>{money(held(t.id)*Number(t.price))}</span></div>)}<h3>Prizes to redeem</h3>{prizes.filter(p=>prizeCount(p.id)>0).map(p=><div className="holding-row" key={p.id}><span>{p.name}</span><strong>{prizeCount(p.id)} owned</strong><span>{money(prizeCount(p.id)*Number(p.price))}</span>{isAdmin&&<button className="secondary" disabled={busy} onClick={()=>void redeemMyPrize(p)}>Mark one redeemed</button>}</div>)}{ownedPrizeCount===0&&<p className="empty">No prizes owned yet.</p>}</div><div className="panel"><h3>Recent activity</h3>{transactions.map(tx=><div className="activity-row" key={tx.id}><span className="dot green"/><div><strong>{tx.side==="award"?currencyName+" award":tx.side==="deduction"?currencyName+" removed":tx.side==="admin_adjustment"?"Portfolio adjustment":(tx.side==="buy"?"Bought ":"Sold ")+assetName(tx.asset_code)}</strong><small>{new Date(tx.created_at).toLocaleString()} {tx.note?"· "+tx.note:""}</small></div><b>{tx.side==="sell"||tx.side==="award"?"+":"−"}{money(Number(tx.total))}</b></div>)}</div></section></>}
    {!isTeacher && tab === "portfolio" && <section className="panel manage-panel"><h3>English activity history</h3><p className="muted">Your past answers, scores, {currencySymbol} changes, and teacher/admin comments.</p>{ownCriticalSubmissions.map((submission)=><article className="notification-card" key={submission.id}><div className="submission-head"><strong>{submission.prompt_title}</strong><span>{submission.status==="pending"?"Waiting for grading":"Score "+submission.score+"/4"} · {new Date(submission.submitted_at).toLocaleString()}</span></div>{submission.status==="graded"&&<><div className="notification-score"><strong>Grade comment</strong><b>{Number(submission.reward_amount)>0?"+":""}{money(Number(submission.reward_amount))}</b></div><p className="notification-comment">{submission.feedback}</p></>}<details className="past-work"><summary>View my answer</summary><p className="muted"><strong>{submission.prompt_title}</strong><br/>{submission.question}</p><p className="submission-answer">{submission.answer}</p></details></article>)}{ownCriticalSubmissions.length===0&&<p className="empty">No English activity history yet.</p>}</section>}
    {tab === "profile" && <><form className="panel auth-form profile-panel" onSubmit={(e)=>void saveOwnProfile(e)}><h2>Customize profile</h2><label>Display name<input required minLength={2} maxLength={40} value={profileName} onChange={(e)=>setProfileName(e.target.value)}/></label><fieldset className="color-picker"><legend>Profile color</legend><div>{["#216a51","#2855a6","#9a4f79","#b66a20","#586275","#8a4e35"].map(color=><button key={color} type="button" className="color-swatch" style={{backgroundColor:color}} onClick={()=>setProfileColor(color)}/>)}</div></fieldset><label>Color theme<select className="theme-setting" value={theme} onChange={(e)=>setTheme(e.target.value as Theme)}><option value="system">System (sync with device)</option><option value="light">Light</option><option value="dark">Dark</option></select></label><button className="primary">Save profile</button></form><form className="panel auth-form profile-panel feedback-form" onSubmit={(e)=>void submitAppFeedback(e)}><h2>Share app feedback</h2><p className="muted">Send a comment or suggestion to the overall admins. Only overall admins can read it.</p><label>Your feedback<textarea required minLength={3} maxLength={2000} rows={5} value={feedbackText} onChange={(e)=>setFeedbackText(e.target.value)} placeholder="What should we improve?"/></label><button className="primary" disabled={busy}>{busy?"Sending…":"Send feedback"}</button></form></>}
    {!isTeacher && tab === "english" && <section className="critical-thinking panel">
      <p className="eyebrow">READ · THINK · EXPLAIN</p><h2>English critical thinking</h2><p className="muted">Choose a prompt, read the passage, and write your own opinion for a teacher or admin to grade.</p>
      <div className="score-scale"><strong>Score and {currencyName}</strong><span>0: −{currencySymbol} 10 · 1: −{currencySymbol} 5 · 2: no change · 3: +{currencySymbol} 5 · 4: +{currencySymbol} 10</span><small>You can submit up to 5 activities per day. A deduction may make your balance negative.</small></div>
      {criticalPrompts.length===0 ? <p className="empty">Writing prompts are not set up yet. Ask an admin to run the activity setup in Supabase.</p> : <>
        <label className="prompt-select">Choose a prompt<select value={selectedCriticalPrompt?.id||""} onChange={(e)=>setCriticalPromptId(e.target.value)}>{criticalPrompts.map((prompt)=><option key={prompt.id} value={prompt.id}>{prompt.title}</option>)}</select></label>
        {selectedCriticalPrompt&&<><article className="reading-passage"><h3>{selectedCriticalPrompt.title}</h3><p>{selectedCriticalPrompt.passage}</p></article><div className="question-box"><strong>Your question</strong><p>{selectedCriticalPrompt.question}</p></div>
          <form className="auth-form" onSubmit={(e)=>void submitCriticalThinking(e)}><label>Your response<textarea required minLength={100} maxLength={3000} rows={9} value={criticalAnswer} onChange={(e)=>setCriticalAnswer(e.target.value)} placeholder="Write at least 100 characters and explain your thinking."/></label><p className="hint">A teacher or admin will read and grade your answer. Do not include names or private information. Submissions today: {criticalSubmissionsToday}/5.</p><button className="primary" disabled={busy||criticalAnswer.trim().length<100||criticalSubmissionsToday>=5}>{busy?"Submitting…":"Submit for grading"}</button></form>
        </>}
      </>}
    </section>}
    {tab === "notifications" && <section className="panel manage-panel"><div className="market-head"><div><p className="eyebrow">RECENT UPDATES</p><h2>Notifications</h2></div></div>{(isTeacher||isAdmin)&&<><p className="muted">There {pendingGradeCount===1?"is":"are"} {pendingGradeCount} student submission(s) waiting for a grade.</p><button className="primary" onClick={()=>setTab("grade")}>Open grading queue</button></>}{!isTeacher&&<><h3 className="notification-section-title">Your writing results</h3><p className="muted">Recent scores and comments. Your complete answer history is in My portfolio.</p>{ownCriticalSubmissions.filter((submission)=>submission.status==="graded").slice(0,5).map((submission)=><article className="notification-card" key={submission.id}><div className="submission-head"><strong>{submission.prompt_title} · {submission.score}/4</strong><span>{new Date(submission.graded_at||submission.submitted_at).toLocaleString()}</span></div><div className="notification-score"><strong>Grader comment</strong><b>{Number(submission.reward_amount)>0?"+":""}{money(Number(submission.reward_amount))}</b></div><p className="notification-comment">{submission.feedback}</p></article>)}{ownCriticalSubmissions.every((submission)=>submission.status!=="graded")&&<p className="empty">No graded writing yet. New scores and comments will appear here.</p>}<button className="secondary portfolio-history-button" onClick={()=>setTab("portfolio")}>Open My portfolio history</button></>}</section>}
    {(isTeacher || isAdmin) && tab === "grade" && <section className="manage-panel"><div className="market-head"><div><p className="eyebrow">TEACHER REVIEW</p><h2>Student writing</h2></div></div><section className="panel"><p className="muted">Grade each response from 0 to 4 and leave a comment. The score automatically applies the {currencyName} amount shown on the activity page.</p><div className="rubric"><strong>Rubric · 1 point each</strong><span>Answers the question; uses a passage detail; explains reasoning and considers different people; gives a specific personal connection.</span></div>{criticalSubmissions.filter((submission)=>submission.status==="pending").map((submission)=><article className="submission-card" key={submission.id}><div className="submission-head"><strong>{submission.student_name} · {submission.prompt_title}</strong><span>Needs grading · {new Date(submission.submitted_at).toLocaleString()}</span></div><p className="submission-prompt"><strong>Passage:</strong> {submission.passage}<br/><strong>Question:</strong> {submission.question}</p><p className="submission-answer">{submission.answer}</p><div className="grade-controls"><label>Score<select value={criticalScores[submission.id]??"3"} onChange={(e)=>setCriticalScores({...criticalScores,[submission.id]:e.target.value})}><option value="0">0 · −{currencySymbol} 10</option><option value="1">1 · −{currencySymbol} 5</option><option value="2">2 · no change</option><option value="3">3 · +{currencySymbol} 5</option><option value="4">4 · +{currencySymbol} 10</option></select></label><label>Comment<textarea rows={3} maxLength={500} value={criticalFeedback[submission.id]??""} onChange={(e)=>setCriticalFeedback({...criticalFeedback,[submission.id]:e.target.value})} placeholder="Write a comment for the student."/></label><button className="primary" disabled={busy||!criticalFeedback[submission.id]?.trim()} onClick={()=>void gradeCriticalThinking(submission)}>Save grade</button></div></article>)}{criticalSubmissions.every((submission)=>submission.status!=="pending")&&<p className="empty">No writing is waiting for a grade. Completed work is under each account in Admin.</p>}</section></section>}
    {tab === "admin" && isSuperadmin && <form className="panel auth-form manage-panel" onSubmit={(e)=>void saveBranding(e)}><h3>App names and role labels</h3><p className="muted">These change display names only. Role permissions and saved balances stay the same.</p>{!brandingEditing ? <><p>{brandName} · {brandTagline} · {currencyName} ({currencySymbol}) · {marketIndexName}</p><button type="button" className="secondary" onClick={()=>{setBrandingDraft(appSettings);setBrandingEditing(true)}}>Edit app names</button></> : <><label>App name<input maxLength={40} value={brandingDraft.brand_name??brandName} onChange={(e)=>setBrandingDraft({...brandingDraft,brand_name:e.target.value})}/></label><label>Tagline<input maxLength={40} value={brandingDraft.brand_tagline??brandTagline} onChange={(e)=>setBrandingDraft({...brandingDraft,brand_tagline:e.target.value})}/></label><label>Logo letters<input maxLength={4} value={brandingDraft.brand_mark??brandMark} onChange={(e)=>setBrandingDraft({...brandingDraft,brand_mark:e.target.value})}/></label><label>Currency name<input maxLength={40} value={brandingDraft.currency_name??currencyName} onChange={(e)=>setBrandingDraft({...brandingDraft,currency_name:e.target.value})}/></label><label>Currency symbol<input maxLength={8} value={brandingDraft.currency_symbol??currencySymbol} onChange={(e)=>setBrandingDraft({...brandingDraft,currency_symbol:e.target.value})}/></label><label>Market index name<input maxLength={40} value={brandingDraft.market_index_name??marketIndexName} onChange={(e)=>setBrandingDraft({...brandingDraft,market_index_name:e.target.value})}/></label><label>Stock type name<input maxLength={40} value={brandingDraft.stock_name_singular??stockNameSingular} onChange={(e)=>setBrandingDraft({...brandingDraft,stock_name_singular:e.target.value})}/></label><label>Stock type name (plural)<input maxLength={40} value={brandingDraft.stock_name_plural??stockNamePlural} onChange={(e)=>setBrandingDraft({...brandingDraft,stock_name_plural:e.target.value})}/></label>{(["student","teacher","admin","superadmin"] as Role[]).map((role)=><label key={role}>{role} display name<input maxLength={40} value={brandingDraft["role_label_"+role]??roleLabel(role)} onChange={(e)=>setBrandingDraft({...brandingDraft,["role_label_"+role]:e.target.value})}/></label>)}<button className="primary" disabled={busy}>Save names</button><button type="button" className="secondary" onClick={()=>setBrandingEditing(false)}>Cancel</button></>}</form>}{tab === "admin" && isSuperadmin && <section className="panel manage-panel"><h3>App feedback</h3><p className="muted">Only overall admins can see these comments.</p>{feedbackRows.map((feedback)=><article className="feedback-entry" key={feedback.id}><div className="submission-head"><strong>{feedback.display_name}</strong><span>{new Date(feedback.created_at).toLocaleString()}</span></div><p className="page-copy">{feedback.message}</p></article>)}{feedbackRows.length===0&&<p className="empty">No feedback has been submitted yet.</p>}</section>}
    {tab === "admin" && profile && (isAdmin||isTeacher) && <><section className="market-head"><h2>{isTeacher?<>Award {currencyName}</>:"Admin"}</h2></section><section className="admin-grid"><form className="panel auth-form" onSubmit={(e)=>void award(e)}><h3>Award {currencyName}</h3><label>{isTeacher?"Student email":"Account email"}<input type="email" required value={awardEmail} onChange={(e)=>setAwardEmail(e.target.value)}/></label><label>Amount<input type="number" min="0.01" step="0.01" required value={awardAmount} onChange={(e)=>setAwardAmount(e.target.value)}/></label><label>Reason<input required value={awardNote} onChange={(e)=>setAwardNote(e.target.value)}/></label><button className="primary">Award {currencyName}</button></form>{isAdmin&&<><form className="panel auth-form" onSubmit={(e)=>void removeBucks(e)}><h3>Remove {currencyName}</h3><label>Student email<input type="email" required value={removeEmail} onChange={(e)=>setRemoveEmail(e.target.value)}/></label><label>Amount<input type="number" min="0.01" step="0.01" required value={removeAmount} onChange={(e)=>setRemoveAmount(e.target.value)}/></label><label>Reason<input required value={removeNote} onChange={(e)=>setRemoveNote(e.target.value)}/></label><button className="secondary">Remove {currencyName}</button></form><form className="panel auth-form" onSubmit={(e)=>void addTeacher(e)}><h3>Add a {stockNameSingular.toLowerCase()}</h3><label>Stock name<input required value={teacherName} onChange={(e)=>setTeacherName(e.target.value)}/></label><label>Symbol<input required maxLength={8} value={teacherSymbol} onChange={(e)=>setTeacherSymbol(e.target.value)}/></label><label>Starting price<input type="number" min="0.01" step="0.01" required value={teacherPrice} onChange={(e)=>setTeacherPrice(e.target.value)}/></label><button className="primary">Add {stockNameSingular.toLowerCase()}</button></form></>}</section>
      {isAdmin&&<><section className="panel manage-panel"><h3>Users & roles</h3>{users.filter(u=>u.role!=="superadmin").map(user=>{const assets=teachers.map(t=>({code:t.id,label:t.name+" ("+t.symbol+")"}));return <article className="user-admin-card" key={user.user_id}><div className="user-admin-heading"><div><strong>{user.display_name}</strong><span>{user.email} · {roleLabel(user.role)}</span></div>{profile.role==="superadmin"&&<div className="role-edit"><select value={userRoleEdits[user.user_id]??user.role} onChange={(e)=>setUserRoleEdits({...userRoleEdits,[user.user_id]:e.target.value as Role})}><option value="student">{roleLabel("student")}</option><option value="teacher">{roleLabel("teacher")}</option><option value="admin">{roleLabel("admin")}</option></select><button className="primary" onClick={()=>void saveManagedRole(user)}>Save role</button></div>}</div>{criticalSubmissions.some((item)=>item.user_id===user.user_id)&&<details className="user-writing-history"><summary>Writing history ({criticalSubmissions.filter((item)=>item.user_id===user.user_id).length})</summary>{criticalSubmissions.filter((item)=>item.user_id===user.user_id).map(submission=><div className="user-writing-entry" key={submission.id}><strong>{submission.prompt_title} · {submission.status==="pending"?"Waiting for grade":submission.score+"/4"}</strong><span>{new Date(submission.submitted_at).toLocaleString()} · {submission.status==="graded"?money(Number(submission.reward_amount)):"Pending"}</span>{submission.status==="graded"&&<p className="notification-comment">{submission.feedback}</p>}<details className="past-work"><summary>View answer</summary><p className="submission-answer">{submission.answer}</p></details></div>)}</details>}<div className="user-admin-fields"><label>Name<input value={userNameEdits[user.user_id]??user.display_name} onChange={(e)=>setUserNameEdits({...userNameEdits,[user.user_id]:e.target.value})}/></label><label>{currencyName}<input type="number" min="0" disabled={user.role === "teacher"} value={userBalanceEdits[user.user_id]??String(user.balance)} onChange={(e)=>setUserBalanceEdits({...userBalanceEdits,[user.user_id]:e.target.value})}/></label><button className="primary" onClick={()=>void saveManagedUser(user)}>Save account</button></div>{user.role!=="teacher"&&<details className="holdings-admin"><summary>Manage teacher shares</summary>{assets.map(asset=>{const current=Number(userPositions.find(pos=>pos.user_id===user.user_id&&pos.asset_code.toUpperCase()===asset.code.toUpperCase())?.quantity||0);const key=user.user_id+":"+asset.code;return <div className="holding-admin-row" key={asset.code}><span>{asset.label}</span><input type="number" min="0" max="10000" step="1" value={userHoldingEdits[key]??String(current)} onChange={(ev)=>setUserHoldingEdits({...userHoldingEdits,[key]:ev.target.value})}/><button className="secondary" disabled={busy} onClick={()=>void saveManagedHolding(user,asset.code,current)}>Save shares</button></div>})}</details>}</article>;})}</section>
      <section className="panel manage-panel"><h3>Redeem prizes handed out</h3><p className="muted">After a prize is given in real life, enter how many copies were handed out and remove them here. This does not refund {currencySymbol}. This list includes your own admin account.</p>{users.filter(user=>user.role!=="teacher"&&prizes.some(prize=>prizeCount(prize.id,user.user_id)>0)).map(user=><article className="user-admin-card" key={"redeem-"+user.user_id}><div className="user-admin-heading"><div><strong>{user.display_name}{user.user_id===session.user.id?" (you)":""}</strong><span>{user.email||user.role}</span></div></div>{prizes.filter(prize=>prizeCount(prize.id,user.user_id)>0).map(prize=>{const key=user.user_id+":"+prize.id;const count=prizeCount(prize.id,user.user_id);return <div className="holding-admin-row" key={prize.id}><span>{prize.name} · {count} owned</span><input aria-label={"Number of "+prize.name+" copies redeemed for "+user.display_name} type="number" min="1" max={count} step="1" value={prizeRedeemAmounts[key]||"1"} onChange={e=>setPrizeRedeemAmounts({...prizeRedeemAmounts,[key]:e.target.value})}/><button className="primary" disabled={busy} onClick={()=>void redeemPrize(user,prize)}>Remove redeemed copies</button></div>})}</article>)}{users.every(user=>user.role==="teacher"||!prizes.some(prize=>prizeCount(prize.id,user.user_id)>0))&&<p className="empty">No accounts currently hold prizes.</p>}</section>      <form className="panel auth-form prize-form" onSubmit={(e)=>void addPrize(e)}><h3>Add a prize</h3><label>Prize name<input required maxLength={80} value={prizeName} onChange={(e)=>setPrizeName(e.target.value)}/></label><label>Price in {currencySymbol}<input type="number" min="0.01" step="0.01" required value={prizePrice} onChange={(e)=>setPrizePrice(e.target.value)}/></label><button className="primary">Add a prize</button></form><section className="panel manage-panel"><h3>Prize listings</h3><p className="muted">Hide a prize to temporarily stop purchases, or permanently delete it here. Delete is allowed once every account holds zero copies.</p>{prizes.map(p=><div className="manage-row" key={p.id}><div className="manage-name"><strong>{p.name}</strong><span>{money(Number(p.price))} · {p.active?"In market":"Removed"}</span></div><button className="secondary" onClick={()=>void setPrizeActive(p,!p.active)}>{p.active?"Hide from market":"Restore to market"}</button><button className="danger" disabled={busy} onClick={()=>void deletePrize(p)}>Delete permanently</button></div>)}</section>
      <section className="panel manage-panel"><h3>Manage {stockNamePlural.toLowerCase()}</h3>{teachers.map(t=><div className="manage-row" key={t.id}><div className="manage-name"><strong>{t.name}</strong><span>{t.symbol} · {t.active?"In market":"Removed"}</span><label>Name<input maxLength={80} value={teacherDetailsEdits[t.id]?.name??t.name} onChange={(e)=>setTeacherDetailsEdits({...teacherDetailsEdits,[t.id]:{name:e.target.value,symbol:teacherDetailsEdits[t.id]?.symbol??t.symbol}})}/></label><label>Symbol<input maxLength={8} value={teacherDetailsEdits[t.id]?.symbol??t.symbol} onChange={(e)=>setTeacherDetailsEdits({...teacherDetailsEdits,[t.id]:{name:teacherDetailsEdits[t.id]?.name??t.name,symbol:e.target.value}})}/></label><button className="secondary" onClick={()=>void saveTeacherDetails(t)}>Save name</button></div><label className="manage-price">Price<input type="number" min="0.10" step="0.01" value={adminPrices[t.id]??String(t.price)} onChange={(e)=>setAdminPrices({...adminPrices,[t.id]:e.target.value})}/></label><button className="primary" disabled={!t.active} onClick={()=>void saveTeacherPrice(t)}>Save price</button><button className="secondary" onClick={()=>void setTeacherActive(t,!t.active)}>{t.active?"Remove":"Restore"}</button><button className="danger" disabled={t.active} onClick={()=>void deleteTeacher(t)}>Delete permanently</button></div>)}</section></>}
    </>}
    {helpOpen && <div className="modal-backdrop" onMouseDown={(e)=>{if(e.target===e.currentTarget)setHelpOpen(false)}}><section className="panel help-modal" role="dialog" aria-modal="true" aria-labelledby="help-modal-title"><div className="welcome-page-heading"><h2 id="help-modal-title">{helpEditing?"Edit page help":helpTitleDraft}</h2><button className="icon-close" aria-label="Close help" onClick={()=>setHelpOpen(false)}>×</button></div>{helpEditing?<><label className="editor-label">Title<input maxLength={100} value={helpTitleDraft} onChange={(e)=>setHelpTitleDraft(e.target.value)}/></label><label className="editor-label">Help text<textarea rows={9} maxLength={10000} value={helpBodyDraft} onChange={(e)=>setHelpBodyDraft(e.target.value)}/></label><div className="editor-actions"><button className="primary" disabled={busy} onClick={()=>void savePageContent(pathname === "/add-jb" ? "help_add_jb" : helpKeyForTab[tab],helpTitleDraft,helpBodyDraft)}>Save help</button><button className="secondary welcome-edit" onClick={()=>setHelpEditing(false)}>Cancel</button></div></>:<><p className="page-copy">{brandText(helpBodyDraft)}</p>{isSuperadmin&&<button className="primary" onClick={()=>setHelpEditing(true)}>Edit</button>}</>}</section></div>}
    <footer>{brandName} <span>·</span> A classroom simulation, not real money or financial investing <a href="/legacy">Legacy versions</a></footer>
  </main>;
}





