"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  MessageSquare,
  FileText,
  Brain,
  Sliders,
  Settings,
  LogOut,
  Upload,
  CheckCircle,
  AlertCircle,
  Loader2,
  Calendar,
  DollarSign,
  Plus,
  Trash2,
  User,
  Activity,
  Send,
  Sparkles,
} from "lucide-react";

function LogoIcon({ className = "h-6 w-6" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient id="logo-grad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#3b82f6" />
          <stop offset="50%" stopColor="#8b5cf6" />
          <stop offset="100%" stopColor="#ec4899" />
        </linearGradient>
      </defs>
      {/* Outer shield structure */}
      <path
        d="M12 2L3 5V11C3 16.55 6.84 21.74 12 23C17.16 21.74 21 16.55 21 11V5L12 2Z"
        stroke="url(#logo-grad)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Inner Pilot paper plane */}
      <path
        d="M12 6L6 14.5L12 12.5L18 14.5L12 6Z"
        fill="url(#logo-grad)"
        stroke="url(#logo-grad)"
        strokeWidth="1"
        strokeLinejoin="round"
      />
      {/* Center line */}
      <line
        x1="12"
        y1="6"
        x2="12"
        y2="12.5"
        stroke="#ffffff"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

interface BusinessProfile {
  id: string;
  userId: string;
  businessType: string;
  industry: string;
  state: string;
  registrationNumber: string | null;
  taxOffice: string | null;
}

interface UserProfile {
  id: string;
  name: string;
  email: string;
  profile: BusinessProfile | null;
}

interface MemoryItem {
  id: string;
  userId: string;
  key: string;
  value: string;
  importanceScore: number;
  lastAccessed: string;
  createdAt: string;
}

interface DocumentItem {
  id: string;
  userId: string;
  fileName: string;
  fileUrl: string;
  documentType: string;
  fileContentText: string;
  status: string;
  uploadedAt: string;
}

interface WorkflowItem {
  id: string;
  userId: string;
  status: string;
  actionType: string;
  stepIndex: number;
  approvalRequired: boolean;
  data: string;
  createdAt: string;
  updatedAt: string;
}

interface AuditLogItem {
  id: string;
  userId: string;
  action: string;
  details: string;
  timestamp: string;
}

interface ExtractedNotice {
  documentType: string;
  taxAuthority: string;
  taxType: string;
  year: number;
  amount: number;
  penalty: number;
  totalDue: number;
  deadline: string;
  tin: string;
  actionRequired: string;
  extractedText: string;
}

export default function App() {
  // --- AUTHENTICATION STATE ---
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [authForm, setAuthForm] = useState({
    name: "",
    email: "",
    password: "",
    businessType: "Bakery / Retail",
    industry: "Food & Beverage",
    state: "Lagos",
  });
  const [authError, setAuthError] = useState("");

  // --- DASHBOARD NAVIGATION ---
  const [activeTab, setActiveTab] = useState<"overview" | "chat" | "memory" | "documents" | "workflows" | "settings">(
    "overview"
  );

  // --- DATA STATES ---
  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [workflows, setWorkflows] = useState<WorkflowItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [chatMessages, setChatMessages] = useState<Array<{ sender: "user" | "bot"; text: string }>>([
    { sender: "bot", text: "Hello! I am TaxPilot AI. How can I help you with your Nigerian tax compliance today?" },
  ]);

  // --- FORM STATES ---
  const [chatInput, setChatInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [newMemory, setNewMemory] = useState({ key: "", value: "", importance: 3 });
  const [newMemoryLoading, setNewMemoryLoading] = useState(false);
  
  // Real Document upload states
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadLoading, setUploadLoading] = useState(false);
  const [uploadSuccess, setUploadSuccess] = useState<ExtractedNotice | null>(null);
  const [uploadError, setUploadError] = useState("");

  // Settings configs
  const [settingsForm, setSettingsForm] = useState({
    provider: "mock",
    apiKey: "",
  });
  const [settingsLoading, setSettingsLoading] = useState(false);
  const [settingsSuccess, setSettingsSuccess] = useState(false);

  // --- DERIVED STATISTICS (NO SIMULATED/STATIC DATA) ---
  // Sum disputed amounts dynamically from the user's active/pending workflows
  const totalDisputeBalance = workflows.reduce((sum, w) => {
    try {
      const parsed = JSON.parse(w.data);
      if (parsed && parsed.amountDisputed) {
        return sum + Number(parsed.amountDisputed);
      }
    } catch {
      // ignore parsing errors
    }
    return sum;
  }, 0);

  // Compute the upcoming monthly VAT filing deadline dynamically (21st of current or next month)
  const getNextFilingDeadline = () => {
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();
    const currentDay = now.getDate();

    let targetMonth = currentMonth;
    if (currentDay > 21) {
      targetMonth += 1;
    }

    const deadlineDate = new Date(currentYear, targetMonth, 21);
    return deadlineDate.toLocaleDateString("en-NG", { day: "numeric", month: "long" });
  };

  const messagesEndRef = useRef<HTMLDivElement>(null);


  const fetchDashboardData = useCallback(async () => {
    try {
      const [memRes, docRes, workRes, chatLogRes] = await Promise.all([
        fetch("/api/memory"),
        fetch("/api/documents"),
        fetch("/api/workflows"),
        fetch("/api/chat"),
      ]);

      if (memRes.ok) {
        const d = await memRes.json();
        setMemories(d.memories);
      }
      if (docRes.ok) {
        const d = await docRes.json();
        setDocuments(d.documents);
      }
      if (workRes.ok) {
        const d = await workRes.json();
        setWorkflows(d.workflows);
      }
      if (chatLogRes.ok) {
        const d = await chatLogRes.json();
        setAuditLogs(d.auditLogs || []);
        
        // Populate settings if llm_config exists in memories
        const configItem = d.memories.find((m: MemoryItem) => m.key === "llm_config");
        if (configItem) {
          try {
            const parsed = JSON.parse(configItem.value);
            setSettingsForm(parsed);
          } catch {
            // ignore invalid JSON
          }
        }
      }
    } catch (e) {
      console.error("Error loading dashboard data", e);
    }
  }, []);


  // --- 1. INITIAL SESSION CHECK & DATA FETCH ---
  // Logic is inlined here to satisfy the react-compiler rule that disallows
  // calling external setState-containing functions from effects.
  useEffect(() => {
    let active = true;
    const init = async () => {
      try {
        const res = await fetch("/api/auth");
        if (!active) return;
        if (res.ok) {
          const data = await res.json();
          if (active && data.authenticated) {
            setUser(data.user);
            await fetchDashboardData();
          }
        }
      } catch (e) {
        console.error(e);
      } finally {
        if (active) setAuthLoading(false);
      }
    };
    void init();
    return () => { active = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Scroll chat messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatMessages]);


  // --- 2. AUTHENTICATION HANDLERS ---
  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    setAuthLoading(true);

    try {
      const payload = {
        action: authMode,
        ...authForm,
      };

      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || "Authentication failed");
        setAuthLoading(false);
        return;
      }

      setUser(data.user);
      await fetchDashboardData();
      setActiveTab("overview");
    } catch {
      setAuthError("Network error occurred.");
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/auth", { method: "DELETE" });
    setUser(null);
    setChatMessages([
      { sender: "bot", text: "Hello! I am TaxPilot AI. How can I help you with your Nigerian tax compliance today?" },
    ]);
  };

  // --- 3. CHAT ASSISTANT HANDLERS ---
  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() || chatLoading) return;

    const userText = chatInput.trim();
    setChatMessages((prev) => [...prev, { sender: "user", text: userText }]);
    setChatInput("");
    setChatLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: userText }),
      });

      const data = await res.json();
      if (res.ok) {
        setChatMessages((prev) => [...prev, { sender: "bot", text: data.reply }]);
        // Refresh memory and workflow lists in background
        fetchDashboardData();
      } else {
        setChatMessages((prev) => [
          ...prev,
          { sender: "bot", text: "Sorry, I encountered an issue while generating a reply. Please try again." },
        ]);
      }
    } catch {
      setChatMessages((prev) => [
        ...prev,
        { sender: "bot", text: "Connection error. Please check your developer server." },
      ]);
    } finally {
      setChatLoading(false);
    }
  };

  // --- 4. MEMORY MANAGEMENT HANDLERS ---
  const handleAddMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMemory.key || !newMemory.value) return;
    setNewMemoryLoading(true);

    try {
      const res = await fetch("/api/memory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          key: newMemory.key,
          value: newMemory.value,
          importanceScore: newMemory.importance,
        }),
      });

      if (res.ok) {
        setNewMemory({ key: "", value: "", importance: 3 });
        fetchDashboardData();
      }
    } catch (e) {
      console.error(e);
    } finally {
      setNewMemoryLoading(false);
    }
  };

  const handleDeleteMemory = async (id: string) => {
    try {
      const res = await fetch(`/api/memory?id=${id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        fetchDashboardData();
      }
    } catch (e) {
      console.error(e);
    }
  };

  // --- 5. DOCUMENT PROCESSING HANDLERS ---
  const handleUploadDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) return;
    setUploadLoading(true);
    setUploadSuccess(null);
    setUploadError("");

    try {
      const formData = new FormData();
      formData.append("file", selectedFile);

      const res = await fetch("/api/documents", {
        method: "POST",
        body: formData,
      });

      const data = await res.json();
      if (res.ok) {
        setSelectedFile(null);
        setUploadSuccess(data.extracted);
        // Reset file input element visually
        const fileInput = document.getElementById("real-file-input") as HTMLInputElement;
        if (fileInput) fileInput.value = "";
        fetchDashboardData();
      } else {
        setUploadError(data.error || "Failed to process document");
      }
    } catch (err) {
      console.error(err);
      setUploadError("Connection error while processing document.");
    } finally {
      setUploadLoading(false);
    }
  };


  const handleDeleteDocument = async (id: string) => {
    try {
      const res = await fetch(`/api/documents?id=${id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        fetchDashboardData();
      }
    } catch (e) {
      console.error(e);
    }
  };

  // --- 6. WORKFLOW STATE ACTIONS ---
  const handleWorkflowAction = async (workflowId: string, action: "approve" | "reject") => {
    try {
      const res = await fetch("/api/workflows", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workflowId, action }),
      });

      if (res.ok) {
        fetchDashboardData();
        // If approved notice response, notify user in chat too
        if (action === "approve") {
          setChatMessages((prev) => [
            ...prev,
            { sender: "bot", text: `Objection approved! I've marked the workflow as completed and logged the submission draft. Verification reports are ready in audit logs.` }
          ]);
        }
      }
    } catch (e) {
      console.error(e);
    }
  };

  // --- 7. SAVE CONFIG SETTINGS ---
  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSettingsLoading(true);
    setSettingsSuccess(false);

    try {
      // Store API Config as a user memory stringified
      const res = await fetch("/api/memory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          key: "llm_config",
          value: JSON.stringify(settingsForm),
          importanceScore: 5,
        }),
      });

      if (res.ok) {
        setSettingsSuccess(true);
        fetchDashboardData();
        setTimeout(() => setSettingsSuccess(false), 3000);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setSettingsLoading(false);
    }
  };

  // Render loading state while checking session
  if (authLoading && !user) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-[#090a0f] text-slate-100">
        <div className="text-center">
          <Loader2 className="mx-auto h-12 w-12 animate-spin text-blue-500" />
          <p className="mt-4 text-sm tracking-wider text-slate-400">Loading TaxPilot AI Compliance Hub...</p>
        </div>
      </div>
    );
  }

  // --- RENDER UNAUTHENTICATED LANDING ---
  if (!user) {
    return (
      <div className="relative flex min-h-screen items-center justify-center bg-[#090a0f] px-4 py-12 text-slate-100 radial-glow sm:px-6 lg:px-8">
        <div className="absolute inset-0 radial-glow pointer-events-none"></div>
        <div className="relative w-full max-w-md space-y-8 glass-panel p-8 rounded-2xl border border-white/10 shadow-2xl">
          <div className="text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-900 border border-white/10 shadow-2xl relative group overflow-hidden">
              <div className="absolute inset-0 bg-gradient-to-tr from-blue-600/20 to-purple-600/20 opacity-0 group-hover:opacity-100 transition-opacity duration-500"></div>
              <LogoIcon className="h-9 w-9 text-white relative z-10 animate-pulse-slow" />
            </div>
            <h2 className="mt-6 text-3xl font-extrabold tracking-tight bg-gradient-to-r from-blue-400 via-indigo-300 to-purple-400 bg-clip-text text-transparent">
              TaxPilot AI
            </h2>
            <p className="mt-2 text-sm text-slate-400">
              Autonomous tax compliance copilot for Nigerian SMEs & individuals
            </p>
          </div>

          <form className="mt-8 space-y-6" onSubmit={handleAuth}>
            {authError && (
              <div className="flex items-center gap-2 rounded-lg bg-red-900/30 border border-red-500/30 p-3 text-sm text-red-400">
                <AlertCircle className="h-5 w-5 shrink-0" />
                <span>{authError}</span>
              </div>
            )}

            <div className="space-y-4 rounded-md shadow-sm">
              {authMode === "register" && (
                <div>
                  <label className="text-xs text-slate-400 font-semibold mb-1 block">Full Name / Business Name</label>
                  <input
                    type="text"
                    required
                    className="w-full rounded-lg px-4 py-2.5 glass-input text-sm"
                    placeholder="e.g. Alao Bakery Enterprises"
                    value={authForm.name}
                    onChange={(e) => setAuthForm({ ...authForm, name: e.target.value })}
                  />
                </div>
              )}

              <div>
                <label className="text-xs text-slate-400 font-semibold mb-1 block">Email address</label>
                <input
                  type="email"
                  required
                  className="w-full rounded-lg px-4 py-2.5 glass-input text-sm"
                  placeholder="name@business.com"
                  value={authForm.email}
                  onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })}
                />
              </div>

              <div>
                <label className="text-xs text-slate-400 font-semibold mb-1 block">Password</label>
                <input
                  type="password"
                  required
                  className="w-full rounded-lg px-4 py-2.5 glass-input text-sm"
                  placeholder="••••••••"
                  value={authForm.password}
                  onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
                />
              </div>

              {authMode === "register" && (
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-[10px] text-slate-400 font-semibold mb-1 block">Entity Type</label>
                    <select
                      className="w-full rounded-lg px-2 py-2.5 glass-input text-xs"
                      value={authForm.businessType}
                      onChange={(e) => setAuthForm({ ...authForm, businessType: e.target.value })}
                    >
                      <option value="SME Retailer">SME Retailer</option>
                      <option value="Bakery">Bakery</option>
                      <option value="Consulting">Consulting</option>
                      <option value="Individual">Individual</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-400 font-semibold mb-1 block">Industry</label>
                    <select
                      className="w-full rounded-lg px-2 py-2.5 glass-input text-xs"
                      value={authForm.industry}
                      onChange={(e) => setAuthForm({ ...authForm, industry: e.target.value })}
                    >
                      <option value="Food & F&B">Food & Beverage</option>
                      <option value="Technology">Technology / IT</option>
                      <option value="Retail">Retail Trade</option>
                      <option value="Services">Professional Services</option>
                      <option value="Agriculture">Agriculture</option>
                      <option value="Manufacturing">Manufacturing</option>
                      <option value="Construction">Construction</option>
                      <option value="Healthcare">Healthcare</option>
                      <option value="Education">Education</option>
                      <option value="Finance">Finance & Insurance</option>
                      <option value="Real Estate">Real Estate</option>
                      <option value="Media">Media & Entertainment</option>
                      <option value="Transport">Transport & Logistics</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-400 font-semibold mb-1 block">State HQ</label>
                    <select
                      className="w-full rounded-lg px-2 py-2.5 glass-input text-xs"
                      value={authForm.state}
                      onChange={(e) => setAuthForm({ ...authForm, state: e.target.value })}
                    >
                      <option value="Abia">Abia</option>
                      <option value="Adamawa">Adamawa</option>
                      <option value="Akwa Ibom">Akwa Ibom</option>
                      <option value="Anambra">Anambra</option>
                      <option value="Bauchi">Bauchi</option>
                      <option value="Bayelsa">Bayelsa</option>
                      <option value="Benue">Benue</option>
                      <option value="Borno">Borno</option>
                      <option value="Cross River">Cross River</option>
                      <option value="Delta">Delta</option>
                      <option value="Ebonyi">Ebonyi</option>
                      <option value="Edo">Edo</option>
                      <option value="Ekiti">Ekiti</option>
                      <option value="Enugu">Enugu</option>
                      <option value="FCT Abuja">FCT Abuja</option>
                      <option value="Gombe">Gombe</option>
                      <option value="Imo">Imo</option>
                      <option value="Jigawa">Jigawa</option>
                      <option value="Kaduna">Kaduna</option>
                      <option value="Kano">Kano</option>
                      <option value="Katsina">Katsina</option>
                      <option value="Kebbi">Kebbi</option>
                      <option value="Kogi">Kogi</option>
                      <option value="Kwara">Kwara</option>
                      <option value="Lagos">Lagos</option>
                      <option value="Nasarawa">Nasarawa</option>
                      <option value="Niger">Niger</option>
                      <option value="Ogun">Ogun</option>
                      <option value="Ondo">Ondo</option>
                      <option value="Osun">Osun</option>
                      <option value="Oyo">Oyo</option>
                      <option value="Plateau">Plateau</option>
                      <option value="Rivers">Rivers</option>
                      <option value="Sokoto">Sokoto</option>
                      <option value="Taraba">Taraba</option>
                      <option value="Yobe">Yobe</option>
                      <option value="Zamfara">Zamfara</option>
                    </select>
                  </div>
                </div>
              )}
            </div>

            <div>
              <button
                type="submit"
                disabled={authLoading}
                className="group relative flex w-full justify-center rounded-lg bg-gradient-to-r from-blue-600 to-indigo-600 py-2.5 text-sm font-semibold text-white hover:from-blue-500 hover:to-indigo-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 focus:ring-offset-slate-900 transition-all duration-200 shadow-lg shadow-blue-500/20"
              >
                {authLoading ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : authMode === "login" ? (
                  "Sign In to Pilot"
                ) : (
                  "Create Account"
                )}
              </button>
            </div>
          </form>

          <div className="text-center mt-4">
            <button
              onClick={() => {
                setAuthMode(authMode === "login" ? "register" : "login");
                setAuthError("");
              }}
              className="text-xs text-blue-400 hover:text-blue-300 transition-colors"
            >
              {authMode === "login" ? "Don't have an account? Sign up" : "Already have an account? Sign in"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // --- RENDER PORTAL LAYOUT ---
  return (
    <div className="flex h-screen bg-[#0d0e12] text-slate-100 overflow-hidden font-sans">
      {/* 1. SIDEBAR */}
      <aside className="w-64 border-r border-white/5 bg-[#0a0a0d] flex flex-col justify-between h-full">
        <div>
          {/* Logo Section */}
          <div className="p-6 border-b border-white/5 flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 border border-white/10 shadow shadow-blue-500/5">
              <LogoIcon className="h-5 w-5 text-white" />
            </div>
            <div>
              <h1 className="font-bold text-sm bg-gradient-to-r from-white to-slate-400 bg-clip-text text-transparent">
                TaxPilot AI
              </h1>
              <span className="text-[10px] text-emerald-400 flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-ping"></span>
                Autonomy Engine Active
              </span>
            </div>
          </div>

          {/* Navigation Links */}
          <nav className="p-4 space-y-1">
            {[
              { id: "overview", label: "Dashboard", icon: Activity },
              { id: "chat", label: "Assistant Chat", icon: MessageSquare },
              { id: "memory", label: "Memory Center", icon: Brain },
              { id: "documents", label: "Document Center", icon: FileText },
              { id: "workflows", label: "Workflows", icon: Sliders },
              { id: "settings", label: "Settings", icon: Settings },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as "overview" | "chat" | "memory" | "documents" | "workflows" | "settings")}
                  className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-medium transition-all duration-150 ${
                    active
                      ? "bg-blue-600 text-white shadow shadow-blue-600/30"
                      : "text-slate-400 hover:bg-white/5 hover:text-white"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* User Footer Profile */}
        <div className="p-4 border-t border-white/5 bg-slate-950/20">
          <div className="flex items-center gap-3 mb-3">
            <div className="h-9 w-9 rounded-full bg-slate-800 border border-white/10 flex items-center justify-center">
              <User className="h-4 w-4 text-slate-300" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold truncate text-slate-200">{user.name}</p>
              <p className="text-[10px] truncate text-slate-400">{user.email}</p>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 py-1.5 text-xs text-red-400 border border-red-500/20 bg-red-950/10 hover:bg-red-950/30 hover:border-red-500/30 transition-all rounded-lg"
          >
            <LogOut className="h-3 w-3" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* 2. MAIN HUB CONTENT CONTAINER */}
      <main className="flex-1 flex flex-col h-full overflow-hidden">
        {/* TOP HUB BAR */}
        <header className="h-16 border-b border-white/5 px-8 flex items-center justify-between bg-[#0a0a0d]/60 backdrop-blur-md">
          <div className="flex items-center gap-4">
            <h2 className="text-lg font-bold capitalize text-slate-100">{activeTab} View</h2>
            <div className="text-xs px-2.5 py-0.5 rounded-full bg-slate-900 border border-white/5 text-slate-400">
              Taxpayer state: <span className="font-semibold text-blue-400">{user.profile?.state || "Lagos"}</span>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-[11px] text-slate-400">Compliance Status:</span>
            {workflows.filter(w => w.status === 'PENDING_APPROVAL').length > 0 ? (
              <span className="text-xs bg-amber-950/40 border border-amber-500/30 text-amber-400 px-3 py-1 rounded-full font-semibold">
                {workflows.filter(w => w.status === 'PENDING_APPROVAL').length} Action{workflows.filter(w => w.status === 'PENDING_APPROVAL').length > 1 ? 's' : ''} Required
              </span>
            ) : (
              <span className="text-xs bg-emerald-950/40 border border-emerald-500/30 text-emerald-400 px-3 py-1 rounded-full font-semibold">
                {documents.length > 0 || memories.filter(m => m.key !== 'llm_config').length > 0 ? 'Active' : 'Idle'} — No Pending Actions
              </span>
            )}
          </div>
        </header>

        {/* COMPONENT VIEWS SWITCHER */}
        <div className="flex-1 overflow-y-auto p-8 bg-[#0d0e12] relative radial-glow">
          {activeTab === "overview" && (
            <div className="space-y-6">
              {/* Stat grid */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                <div className="glass-panel p-6 rounded-2xl space-y-2 relative overflow-hidden">
                  <div className="absolute top-4 right-4 text-slate-400"><DollarSign className="h-5 w-5 text-emerald-400" /></div>
                  <p className="text-xs font-semibold text-slate-400">Total Dispute Balance</p>
                  <p className="text-2xl font-bold bg-gradient-to-r from-teal-400 to-emerald-400 bg-clip-text text-transparent">
                    NGN {totalDisputeBalance.toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </p>
                  <p className="text-[10px] text-slate-500">Under audit objection review</p>
                </div>
                <div className="glass-panel p-6 rounded-2xl space-y-2 relative overflow-hidden">
                  <div className="absolute top-4 right-4 text-slate-400"><Calendar className="h-5 w-5 text-blue-400" /></div>
                  <p className="text-xs font-semibold text-slate-400">Next Filing Deadline</p>
                  <p className="text-xl font-bold text-blue-400">{getNextFilingDeadline()}</p>
                  <p className="text-[10px] text-slate-500">Monthly VAT returns</p>
                </div>
                <div className="glass-panel p-6 rounded-2xl space-y-2 relative overflow-hidden">
                  <div className="absolute top-4 right-4 text-slate-400"><Brain className="h-5 w-5 text-violet-400" /></div>
                  <p className="text-xs font-semibold text-slate-400">Active Agent Memory Blocks</p>
                  <p className="text-2xl font-bold text-violet-400">{memories.filter(m => m.key !== 'llm_config').length}</p>
                  <p className="text-[10px] text-slate-500">Episodic business contexts</p>
                </div>
                <div className="glass-panel p-6 rounded-2xl space-y-2 relative overflow-hidden">
                  <div className="absolute top-4 right-4 text-slate-400"><Activity className="h-5 w-5 text-rose-400" /></div>
                  <p className="text-xs font-semibold text-slate-400">Pending Actions</p>
                  <p className="text-2xl font-bold text-rose-400">
                    {workflows.filter(w => w.status === 'PENDING_APPROVAL').length} approvals
                  </p>
                  <p className="text-[10px] text-slate-500">Human-in-the-loop checkpoints</p>
                </div>
              </div>

              {/* Two Column Layout */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Left: Active workflows */}
                <div className="lg:col-span-2 space-y-6">
                  <div className="glass-panel p-6 rounded-2xl">
                    <h3 className="text-sm font-semibold tracking-wider text-slate-300 uppercase mb-4 flex items-center justify-between">
                      <span>Active Compliance Workflows</span>
                      <span className="text-xs bg-slate-900 border border-white/5 text-slate-400 px-2 py-0.5 rounded">
                        {workflows.length} Total
                      </span>
                    </h3>
                    
                    {workflows.length === 0 ? (
                      <div className="text-center py-8 text-slate-500 text-sm">
                        No active workflows. Go to Document Center and upload a tax notice to generate response.
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {workflows.map((workflow) => {
                          const isPending = workflow.status === "PENDING_APPROVAL";
                          return (
                            <div key={workflow.id} className="p-4 rounded-xl border border-white/5 bg-slate-950/20 space-y-3">
                              <div className="flex justify-between items-start">
                                <div>
                                  <span className="text-xs bg-slate-800 text-slate-300 border border-white/10 px-2 py-0.5 rounded uppercase font-bold tracking-wider">
                                    {workflow.actionType}
                                  </span>
                                  <p className="text-xs text-slate-400 mt-1">ID: {workflow.id}</p>
                                </div>
                                <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold border uppercase ${
                                  workflow.status === "PENDING_APPROVAL" 
                                    ? "bg-amber-950/30 text-amber-400 border-amber-500/20" 
                                    : workflow.status === "COMPLETED"
                                    ? "bg-emerald-950/30 text-emerald-400 border-emerald-500/20"
                                    : "bg-slate-900 text-slate-400 border-white/5"
                                }`}>
                                  {workflow.status.replace("_", " ")}
                                </span>
                              </div>

                              <div className="text-sm text-slate-300">
                                {workflow.actionType === "NOTICE_RESPONSE" && (
                                  <div>
                                    <p className="mb-2 font-semibold">Disputing Liability assessment (FIRS/LIRS)</p>
                                    <div className="text-xs bg-black/40 p-3 rounded-lg border border-white/5 font-mono max-h-36 overflow-y-auto whitespace-pre">
                                      {JSON.parse(workflow.data)?.letterDraft}
                                    </div>
                                  </div>
                                )}
                              </div>

                              {isPending && (
                                <div className="flex gap-2 justify-end pt-1">
                                  <button
                                    onClick={() => handleWorkflowAction(workflow.id, "reject")}
                                    className="px-3 py-1.5 rounded-lg border border-red-500/20 bg-red-950/15 text-xs font-semibold text-red-400 hover:bg-red-950/30"
                                  >
                                    Dismiss Draft
                                  </button>
                                  <button
                                    onClick={() => handleWorkflowAction(workflow.id, "approve")}
                                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white shadow shadow-emerald-500/10"
                                  >
                                    Approve & File Response
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                {/* Right: Audit Logs / Notifications */}
                <div className="space-y-6">
                  <div className="glass-panel p-6 rounded-2xl h-[400px] flex flex-col">
                    <h3 className="text-sm font-semibold tracking-wider text-slate-300 uppercase mb-4 flex items-center gap-2">
                      <Activity className="h-4 w-4 text-blue-400" />
                      <span>Autonomy Logs</span>
                    </h3>
                    <div className="flex-1 overflow-y-auto space-y-3 pr-2">
                      {auditLogs.length === 0 ? (
                        <div className="text-center py-12 text-slate-500 text-xs">No logs recorded.</div>
                      ) : (
                        auditLogs.map((log) => (
                          <div key={log.id} className="text-xs border-b border-white/5 pb-2">
                            <div className="flex justify-between font-semibold text-slate-300">
                              <span className="text-[10px] text-blue-400">{log.action}</span>
                              <span className="text-[9px] text-slate-500">
                                {new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </span>
                            </div>
                            <p className="text-slate-400 mt-1 leading-relaxed">{log.details}</p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* CHAT TAB VIEW */}
          {activeTab === "chat" && (
            <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 h-[calc(100vh-12rem)]">
              {/* Chat Window (Col 1-3) */}
              <div className="lg:col-span-3 glass-panel rounded-2xl flex flex-col overflow-hidden h-full">
                {/* Messages Panel */}
                <div className="flex-1 p-6 overflow-y-auto space-y-4">
                  {chatMessages.map((msg, idx) => (
                    <div
                      key={idx}
                      className={`flex ${msg.sender === "user" ? "justify-end" : "justify-start"}`}
                    >
                      <div
                        className={`max-w-[75%] rounded-2xl px-4 py-3 text-sm leading-relaxed shadow-sm ${
                          msg.sender === "user"
                            ? "bg-blue-600 text-white rounded-br-none"
                            : "bg-slate-900 border border-white/5 text-slate-200 rounded-bl-none"
                        }`}
                      >
                        <p className="whitespace-pre-wrap">{msg.text}</p>
                      </div>
                    </div>
                  ))}
                  {chatLoading && (
                    <div className="flex justify-start">
                      <div className="bg-slate-900 border border-white/5 text-slate-300 rounded-2xl rounded-bl-none px-4 py-3 flex items-center gap-2">
                        <Loader2 className="h-4 w-4 animate-spin text-blue-500" />
                        <span className="text-xs">Agent consulting tax memory...</span>
                      </div>
                    </div>
                  )}
                  <div ref={messagesEndRef} />
                </div>

                {/* Input Panel */}
                <form onSubmit={handleSendMessage} className="p-4 border-t border-white/5 bg-slate-950/20 flex gap-2">
                  <input
                    type="text"
                    className="flex-1 rounded-xl px-4 py-3 glass-input text-sm"
                    placeholder="Ask tax compliance questions, e.g. 'draft a reply to the assessment notice'..."
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                  />
                  <button
                    type="submit"
                    disabled={!chatInput.trim() || chatLoading}
                    className="h-11 w-11 shrink-0 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 flex items-center justify-center text-white shadow shadow-blue-500/10 disabled:opacity-40 transition-all"
                  >
                    <Send className="h-4 w-4" />
                  </button>
                </form>
              </div>

              {/* Memory sidebar (Col 4) */}
              <div className="glass-panel p-5 rounded-2xl flex flex-col h-full overflow-hidden">
                <h3 className="text-xs font-semibold tracking-wider text-slate-300 uppercase mb-3 flex items-center gap-2">
                  <Brain className="h-4 w-4 text-violet-400 animate-pulse" />
                  <span>Real-Time Agent Memory</span>
                </h3>
                <p className="text-[10px] text-slate-400 mb-4 leading-relaxed">
                  TaxPilot dynamically extracts user properties from conversation and database inputs. These shape LLM prompts in real-time.
                </p>

                <div className="flex-1 overflow-y-auto space-y-2 pr-1">
                  {memories.filter(m => m.key !== 'llm_config').length === 0 ? (
                    <div className="text-center py-12 text-slate-500 text-xs">No active memory nodes yet. Speak to the bot to generate memories.</div>
                  ) : (
                    memories
                      .filter(m => m.key !== "llm_config")
                      .map((memory) => (
                        <div key={memory.id} className="p-3 bg-slate-950/20 border border-white/5 rounded-xl text-xs space-y-1">
                          <div className="flex justify-between font-bold text-slate-300">
                            <span className="text-[10px] text-violet-400 font-mono">{memory.key}</span>
                            <span className="text-[9px] text-slate-500">Imp: {memory.importanceScore}/5</span>
                          </div>
                          <p className="text-slate-200 truncate">{memory.value}</p>
                        </div>
                      ))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* MEMORY CENTER TAB VIEW */}
          {activeTab === "memory" && (
            <div className="space-y-6">
              <div className="glass-panel p-6 rounded-2xl">
                <h3 className="text-sm font-semibold tracking-wider text-slate-300 uppercase mb-2">
                  Business Profiles & Memory Engine
                </h3>
                <p className="text-xs text-slate-400 leading-relaxed mb-6">
                  Manually review, edit, insert, or delete the agent&apos;s long-term memory nodes. The forgetting strategy ensures the database stays capped at 25 context nodes, prioritizing recent and high importance records.
                </p>

                {/* Add memory form */}
                <form onSubmit={handleAddMemory} className="grid grid-cols-1 md:grid-cols-4 gap-4 p-4 rounded-xl border border-white/5 bg-slate-950/15 mb-6">
                  <div>
                    <label className="text-[10px] text-slate-400 font-semibold mb-1 block uppercase font-mono">Memory Key</label>
                    <input
                      type="text"
                      className="w-full rounded-lg px-3 py-2 glass-input text-xs"
                      placeholder="e.g. tin, state, cacNumber"
                      value={newMemory.key}
                      onChange={(e) => setNewMemory({ ...newMemory, key: e.target.value })}
                      required
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="text-[10px] text-slate-400 font-semibold mb-1 block uppercase font-mono">Memory Value</label>
                    <input
                      type="text"
                      className="w-full rounded-lg px-3 py-2 glass-input text-xs"
                      placeholder="e.g. 23894711-0001, Lagos State, RC 12948"
                      value={newMemory.value}
                      onChange={(e) => setNewMemory({ ...newMemory, value: e.target.value })}
                      required
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-400 font-semibold mb-1 block uppercase font-mono">Importance (1-5)</label>
                    <div className="flex gap-2">
                      <select
                        className="w-full rounded-lg px-3 py-2 glass-input text-xs"
                        value={newMemory.importance}
                        onChange={(e) => setNewMemory({ ...newMemory, importance: parseInt(e.target.value) })}
                      >
                        <option value="1">1 (Low)</option>
                        <option value="2">2</option>
                        <option value="3">3 (Normal)</option>
                        <option value="4">4</option>
                        <option value="5">5 (Critical)</option>
                      </select>
                      <button
                        type="submit"
                        disabled={newMemoryLoading}
                        className="px-4 py-2 bg-gradient-to-tr from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 rounded-lg text-xs font-semibold text-white flex items-center justify-center"
                      >
                        {newMemoryLoading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Plus className="h-3 w-3" />}
                      </button>
                    </div>
                  </div>
                </form>

                {/* Memories table */}
                <div className="overflow-x-auto">
                  <table className="min-w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-white/10 text-slate-400">
                        <th className="py-3 px-4 font-semibold uppercase">Memory Key</th>
                        <th className="py-3 px-4 font-semibold uppercase">Value Context</th>
                        <th className="py-3 px-4 font-semibold uppercase">Importance</th>
                        <th className="py-3 px-4 font-semibold uppercase">Last Accessed</th>
                        <th className="py-3 px-4 font-semibold uppercase">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {memories.filter(m => m.key !== 'llm_config').length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-8 text-center text-slate-500">No custom memory blocks added.</td>
                        </tr>
                      ) : (
                        memories
                          .filter(m => m.key !== 'llm_config')
                          .map((memory) => (
                            <tr key={memory.id} className="hover:bg-slate-950/20">
                              <td className="py-3 px-4 font-mono font-bold text-violet-400">{memory.key}</td>
                              <td className="py-3 px-4 text-slate-200">{memory.value}</td>
                              <td className="py-3 px-4">
                                <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                  memory.importanceScore >= 4 ? "bg-red-950/40 text-red-400 border border-red-500/20" : "bg-slate-800 text-slate-300"
                                }`}>
                                  {memory.importanceScore}/5
                                </span>
                              </td>
                              <td className="py-3 px-4 text-slate-400">
                                {new Date(memory.lastAccessed).toLocaleString()}
                              </td>
                              <td className="py-3 px-4">
                                <button
                                  onClick={() => handleDeleteMemory(memory.id)}
                                  className="text-red-400 hover:text-red-300 transition-colors p-1"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </td>
                            </tr>
                          ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* DOCUMENT CENTER TAB VIEW */}
          {activeTab === "documents" && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Upload Section */}
                <div className="lg:col-span-1 glass-panel p-6 rounded-2xl flex flex-col justify-between">
                  <div>
                    <h3 className="text-sm font-semibold tracking-wider text-slate-300 uppercase mb-2 flex items-center gap-2">
                      <Upload className="h-4.5 w-4.5 text-blue-400" />
                      <span>FIRS / LIRS Document Center</span>
                    </h3>
                    <p className="text-xs text-slate-400 leading-relaxed mb-6">
                      Upload actual PDF notices or TXT demand letters. The system parses the document contents to extract relevant tax deadlines, outstanding balances, and penalty actions.
                    </p>

                    <form onSubmit={handleUploadDocument} className="space-y-4">
                      <div className="border border-dashed border-white/10 hover:border-blue-500/40 rounded-xl p-6 bg-slate-950/20 text-center transition-all cursor-pointer relative">
                        <input
                          id="real-file-input"
                          type="file"
                          required
                          accept=".pdf,.txt,.png,.jpg,.jpeg"
                          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                          onChange={(e) => {
                            if (e.target.files && e.target.files.length > 0) {
                              setSelectedFile(e.target.files[0]);
                            }
                          }}
                        />
                        <Upload className="h-8 w-8 text-slate-400 mx-auto mb-2 pointer-events-none" />
                        <span className="text-xs font-semibold text-slate-200 block pointer-events-none">
                          {selectedFile ? selectedFile.name : "Select PDF, TXT or Image file"}
                        </span>
                        <span className="text-[10px] text-slate-400 block mt-1 pointer-events-none">
                          {selectedFile ? `${(selectedFile.size / 1024).toFixed(1)} KB` : "Supports PDF or TXT up to 10MB"}
                        </span>
                      </div>

                      {uploadError && (
                        <div className="text-[10px] text-red-400 font-semibold p-2.5 rounded bg-red-950/20 border border-red-500/20">
                          {uploadError}
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={uploadLoading || !selectedFile}
                        className="w-full py-2 bg-gradient-to-tr from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 disabled:from-slate-800 disabled:to-slate-800 rounded-lg text-xs font-semibold text-white flex items-center justify-center gap-2"
                      >
                        {uploadLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Extract & Analyze Notice"}
                      </button>
                    </form>
                  </div>
                </div>

                {/* Extraction and Document List (Col 2-3) */}
                <div className="lg:col-span-2 space-y-6">
                  {/* Immediate Extraction Result */}
                  {uploadSuccess && (
                    <div className="p-5 rounded-2xl bg-emerald-950/20 border border-emerald-500/20 space-y-3 shadow-md">
                      <h4 className="text-xs font-bold uppercase text-emerald-400 flex items-center gap-2">
                        <CheckCircle className="h-4 w-4" />
                        <span>OCR Pipeline Extraction Complete</span>
                      </h4>
                      <div className="grid grid-cols-2 gap-4 text-xs">
                        <div>
                          <p className="text-slate-400">Notice Type:</p>
                          <p className="font-semibold text-slate-200">{uploadSuccess.documentType}</p>
                        </div>
                        <div>
                          <p className="text-slate-400">Tax Authority:</p>
                          <p className="font-semibold text-slate-200">{uploadSuccess.taxAuthority}</p>
                        </div>
                        <div>
                          <p className="text-slate-400">Tax Type:</p>
                          <p className="font-semibold text-slate-200">{uploadSuccess.taxType}</p>
                        </div>
                        <div>
                          <p className="text-slate-400">Total Liability assessed:</p>
                          <p className="font-bold text-red-400">NGN {uploadSuccess.totalDue.toLocaleString()}</p>
                        </div>
                        <div>
                          <p className="text-slate-400">Response Deadline:</p>
                          <p className="font-semibold text-blue-400">{uploadSuccess.deadline}</p>
                        </div>
                        <div>
                          <p className="text-slate-400">Action Required:</p>
                          <p className="font-semibold text-slate-200">{uploadSuccess.actionRequired}</p>
                        </div>
                      </div>
                      <p className="text-[10px] text-slate-400 leading-relaxed pt-2 border-t border-emerald-500/10">
                        *Note: We have injected these details as context memories so the Assistant Chat can refer to this notice next time you chat.
                      </p>
                    </div>
                  )}

                  {/* Document List */}
                  <div className="glass-panel p-6 rounded-2xl">
                    <h3 className="text-sm font-semibold tracking-wider text-slate-300 uppercase mb-4">
                      Analyzed Documents Library
                    </h3>

                    {documents.length === 0 ? (
                      <div className="text-center py-12 text-slate-500 text-sm">
                        No documents uploaded. Complete the upload form on the left to begin AI-powered notice analysis.
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {documents.map((doc) => (
                          <div key={doc.id} className="p-4 rounded-xl border border-white/5 bg-slate-950/20 flex justify-between items-start">
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-bold text-slate-200 text-xs truncate max-w-xs">{doc.fileName}</span>
                                <span className="text-[10px] bg-blue-950/30 text-blue-400 border border-blue-500/20 px-2 py-0.5 rounded font-mono">
                                  {doc.documentType}
                                </span>
                              </div>
                              <p className="text-[10px] text-slate-400">Parsed: {new Date(doc.uploadedAt).toLocaleString()}</p>
                              <details className="mt-2">
                                <summary className="text-[10px] text-slate-400 cursor-pointer hover:text-slate-300">View Extracted OCR Text</summary>
                                <pre className="mt-2 text-[10px] bg-black/45 p-3 rounded border border-white/5 font-mono text-slate-300 overflow-x-auto whitespace-pre-wrap">
                                  {doc.fileContentText}
                                </pre>
                              </details>
                            </div>
                            <button
                              onClick={() => handleDeleteDocument(doc.id)}
                              className="text-red-400 hover:text-red-300 transition-colors p-1"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* WORKFLOWS TAB VIEW */}
          {activeTab === "workflows" && (
            <div className="space-y-6">
              <div className="glass-panel p-6 rounded-2xl">
                <h3 className="text-sm font-semibold tracking-wider text-slate-300 uppercase mb-2">
                  Compliance Action Workflows
                </h3>
                <p className="text-xs text-slate-400 leading-relaxed mb-6">
                  Verify, edit, or approve automated compliance actions triggered by the agent. Below are active files awaiting human confirmation.
                </p>

                {workflows.length === 0 ? (
                  <div className="text-center py-12 text-slate-500 text-sm">
                    No active workflows. Create drafts by speaking with the Assistant Chat or uploading files.
                  </div>
                ) : (
                  <div className="space-y-6">
                    {workflows.map((workflow) => {
                      const isPending = workflow.status === "PENDING_APPROVAL";
                      const parsedData = JSON.parse(workflow.data);
                      return (
                        <div key={workflow.id} className="p-6 rounded-xl border border-white/5 bg-slate-950/20 space-y-4">
                          <div className="flex justify-between items-start flex-wrap gap-2">
                            <div>
                              <h4 className="text-sm font-bold text-slate-200">
                                Response Objection Letter: {parsedData.taxAuthority || "Tax Office"}
                              </h4>
                              <p className="text-[11px] text-slate-400 mt-1">Workflow Tracking ID: {workflow.id}</p>
                            </div>
                            <span className={`text-[10px] px-2.5 py-0.5 rounded-full font-bold border uppercase ${
                              workflow.status === "PENDING_APPROVAL" 
                                ? "bg-amber-950/30 text-amber-400 border-amber-500/20" 
                                : workflow.status === "COMPLETED"
                                ? "bg-emerald-950/30 text-emerald-400 border-emerald-500/20"
                                : "bg-slate-900 text-slate-400 border-white/5"
                            }`}>
                              {workflow.status.replace("_", " ")}
                            </span>
                          </div>

                          {/* Visual progress bar */}
                          <div className="grid grid-cols-3 gap-2">
                            <div className="h-1.5 rounded bg-emerald-500"></div>
                            <div className={`h-1.5 rounded ${workflow.status === 'COMPLETED' ? 'bg-emerald-500' : 'bg-amber-500 animate-pulse'}`}></div>
                            <div className={`h-1.5 rounded ${workflow.status === 'COMPLETED' ? 'bg-emerald-500' : 'bg-slate-800'}`}></div>
                          </div>
                          <div className="flex justify-between text-[10px] text-slate-400">
                            <span>1. Extract Notice Details</span>
                            <span className={isPending ? "font-bold text-amber-400" : "text-emerald-400"}>2. Objections Draft Review</span>
                            <span className={workflow.status === 'COMPLETED' ? "font-bold text-emerald-400" : ""}>3. Dispatch File</span>
                          </div>

                          {/* Details Content */}
                          <div className="space-y-2">
                            <p className="text-xs font-semibold text-slate-300">Liability Dispute Amount:</p>
                            <p className="text-sm font-bold text-rose-400">NGN {parsedData.amountDisputed?.toLocaleString() || "1,650,000"}</p>
                            
                            <div className="pt-2">
                              <p className="text-xs font-semibold text-slate-300 mb-2">Objection Letter Draft:</p>
                              <pre className="text-[10px] bg-black/45 p-4 rounded-lg border border-white/5 font-mono text-slate-200 max-h-56 overflow-y-auto whitespace-pre-wrap">
                                {parsedData.letterDraft}
                              </pre>
                            </div>
                          </div>

                          {isPending && (
                            <div className="flex gap-2 justify-end pt-2 border-t border-white/5">
                              <button
                                onClick={() => handleWorkflowAction(workflow.id, "reject")}
                                className="px-4 py-2 rounded-lg border border-red-500/25 bg-red-950/10 text-xs font-semibold text-red-400 hover:bg-red-950/20 transition-all"
                              >
                                Reject Letter
                              </button>
                              <button
                                onClick={() => handleWorkflowAction(workflow.id, "approve")}
                                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white shadow shadow-emerald-500/10 transition-all"
                              >
                                Approve & Dispatch objection
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* SETTINGS TAB VIEW */}
          {activeTab === "settings" && (
            <div className="space-y-6">
              <div className="glass-panel p-6 rounded-2xl max-w-xl">
                <h3 className="text-sm font-semibold tracking-wider text-slate-300 uppercase mb-2">
                  LLM AI Engine Configuration
                </h3>
                <p className="text-xs text-slate-400 leading-relaxed mb-6">
                  Set up your custom OpenAI API or Qwen API keys. If no configuration is saved, the portal runs in Autonomy Mock mode, simulating custom-tailored Nigerian tax regulations using database contexts.
                </p>

                <form onSubmit={handleSaveSettings} className="space-y-4">
                  {settingsSuccess && (
                    <div className="flex items-center gap-2 rounded-lg bg-emerald-900/30 border border-emerald-500/30 p-3 text-xs text-emerald-400">
                      <CheckCircle className="h-4 w-4" />
                      <span>API settings saved successfully.</span>
                    </div>
                  )}

                  <div>
                    <label className="text-[10px] text-slate-400 font-semibold mb-1 block uppercase font-mono">LLM Provider</label>
                    <select
                      className="w-full rounded-lg px-3 py-2.5 glass-input text-xs"
                      value={settingsForm.provider}
                      onChange={(e) => setSettingsForm({ ...settingsForm, provider: e.target.value })}
                    >
                      <option value="mock">Autonomy Mock (Zero-Config Heuristics)</option>
                      <option value="qwen">Qwen Cloud (qwen-plus via DashScope)</option>
                      <option value="openai">OpenAI (gpt-4o-mini)</option>
                    </select>
                    <p className="text-[10px] text-slate-500 mt-1.5">
                      💡 Tip: You can also set <code className="text-violet-400 font-mono">QWEN_API_KEY</code> in your <code className="text-violet-400 font-mono">.env</code> file to auto-enable Qwen without saving settings here.
                    </p>
                  </div>

                  {settingsForm.provider !== "mock" && (
                    <div>
                      <label className="text-[10px] text-slate-400 font-semibold mb-1 block uppercase font-mono">API Secret Key</label>
                      <input
                        type="password"
                        required
                        className="w-full rounded-lg px-3 py-2.5 glass-input text-xs"
                        placeholder="sk-..."
                        value={settingsForm.apiKey}
                        onChange={(e) => setSettingsForm({ ...settingsForm, apiKey: e.target.value })}
                      />
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={settingsLoading}
                    className="py-2.5 px-6 bg-gradient-to-tr from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 rounded-lg text-xs font-semibold text-white flex items-center justify-center gap-2 shadow shadow-blue-500/10"
                  >
                    {settingsLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save Settings"}
                  </button>
                </form>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
