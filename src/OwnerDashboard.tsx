import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { motion } from 'framer-motion'
import {
  Activity, BadgeIndianRupee, BarChart3, CalendarDays, CircleAlert,
  ClipboardList, CreditCard, Edit3, Eye, LogOut, Menu, Plus, RefreshCw,
  Search, ShieldCheck, Users, Wallet, X, Receipt
} from 'lucide-react'

type MemberStatus = 'Pending' | 'Active' | 'Expired'
type PaymentStatus = 'Paid' | 'Partially Paid' | 'Unpaid'
type Member = {
  member_id: string; name: string; phone: string; email: string; age: number;
  gender: string; plan: string; fitness_goal: string | null;
  membership_status: MemberStatus; payment_status: PaymentStatus;
  registration_date: string; membership_start_date?: string | null; membership_expiry_date?: string | null; is_active: boolean
}
type Plan = { id: number; name: string; price: string | null; duration_days: number | null; description: string | null; is_active: boolean }
type Subscription = { id: number; member_id: string; member_name: string; plan_name: string; price: string | null; duration_days: number; start_date: string; expiry_date: string; status: string; created_at: string }
type SubscriptionHistory = Omit<Subscription, 'member_id' | 'member_name'>
type Payment = { id: number; receipt_number: string; member_id: string; member_name: string; plan_name: string; subscription_id: number; amount: string; payment_method: string; transaction_reference: string | null; notes: string | null; status: string; paid_at: string; subscription_total: string | null; subscription_paid: string; balance_due: string | null }
type PaymentSummary = { monthly_revenue: number; total_collected: number; outstanding_balance: number; transaction_count: number; unpaid_subscriptions: number }
type DashboardStats = {
  total_members: number; active_members: number; expired_members: number; expiring_soon_members: number;
  pending_members: number; paid_members: number; partially_paid_members: number; unpaid_members: number;
  monthly_revenue: number | null; monthly_revenue_note: string;
  plan_breakdown: { plan: string; members: number }[]
}
type MemberForm = { name: string; phone: string; email: string; age: string; gender: string; plan: string; fitness_goal: string; membership_status: MemberStatus }
type PlanForm = { name: string; price: string; duration_days: string; description: string }

const API = (import.meta.env.VITE_API_URL || 'http://localhost:8000').replace(/\/$/, '')
const emptyMember: MemberForm = { name: '', phone: '', email: '', age: '', gender: '', plan: '', fitness_goal: '', membership_status: 'Pending' }
const emptyPlan: PlanForm = { name: '', price: '', duration_days: '', description: '' }
const inputClass = 'w-full rounded-xl border border-white/10 bg-[#090909] px-4 py-3 text-sm text-white outline-none transition focus:border-red-500'
const panelClass = 'rounded-2xl border border-white/[0.08] bg-[#111]'

async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API}${path}`, { ...init, credentials: 'include', headers: { ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...init.headers } })
  const data = response.status === 204 ? null : await response.json().catch(() => ({}))
  if (response.status === 401) { window.location.replace('/admin'); throw new Error('Your owner session has expired. Please sign in again.') }
  if (!response.ok) throw new Error((data as { detail?: string }).detail || 'The request could not be completed.')
  return data as T
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block text-xs font-semibold text-gray-400"><span className="mb-2 block">{label}</span>{children}</label>
}

export default function OwnerDashboard() {
  const [section, setSection] = useState<'Overview' | 'Members' | 'Plans' | 'Subscriptions' | 'Payments'>('Overview')
  const [stats, setStats] = useState<DashboardStats | null>(null)
  const [members, setMembers] = useState<Member[]>([])
  const [plans, setPlans] = useState<Plan[]>([])
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([])
  const [payments, setPayments] = useState<Payment[]>([])
  const [paymentSummary, setPaymentSummary] = useState<PaymentSummary | null>(null)
  const [paymentModal, setPaymentModal] = useState(false)
  const [paymentMember, setPaymentMember] = useState<Member | null>(null)
  const [paymentSubscriptionId, setPaymentSubscriptionId] = useState('')
  const [paymentAmount, setPaymentAmount] = useState('')
  const [paymentMethod, setPaymentMethod] = useState('UPI')
  const [paymentReference, setPaymentReference] = useState('')
  const [paymentNotes, setPaymentNotes] = useState('')
  const [receipt, setReceipt] = useState<Payment | null>(null)
  const [subscriptionModal, setSubscriptionModal] = useState(false)
  const [subscriptionMode, setSubscriptionMode] = useState<'assign' | 'renew'>('assign')
  const [subscriptionMember, setSubscriptionMember] = useState<Member | null>(null)
  const [subscriptionPlanId, setSubscriptionPlanId] = useState('')
  const [subscriptionHistory, setSubscriptionHistory] = useState<SubscriptionHistory[]>([])
  const [search, setSearch] = useState('')
  const [membershipFilter, setMembershipFilter] = useState('All')
  const [paymentFilter, setPaymentFilter] = useState('All')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [mobileMenu, setMobileMenu] = useState(false)
  const [memberModal, setMemberModal] = useState(false)
  const [planModal, setPlanModal] = useState(false)
  const [editingMember, setEditingMember] = useState<Member | null>(null)
  const [editingPlan, setEditingPlan] = useState<Plan | null>(null)
  const [selectedMember, setSelectedMember] = useState<Member | null>(null)
  const [planMemberList, setPlanMemberList] = useState<{ name: string; member_id: string; phone: string; membership_status: string }[] | null>(null)
  const [selectedPlanName, setSelectedPlanName] = useState('')
  const [memberForm, setMemberForm] = useState<MemberForm>(emptyMember)
  const [planForm, setPlanForm] = useState<PlanForm>(emptyPlan)
  const [saving, setSaving] = useState(false)
  const [initialPassword, setInitialPassword] = useState('')
  const [accountNotice, setAccountNotice] = useState('')

  const setMemberPassword = async (member: Member) => {
    if (initialPassword.length < 10) { setAccountNotice('Use at least 10 characters for the temporary password.'); return }
    try { await api(`/api/owner/members/${encodeURIComponent(member.member_id)}/set-password`, { method: 'POST', body: JSON.stringify({ password: initialPassword }) }); setInitialPassword(''); setAccountNotice('Member login activated. Share the temporary password securely with the member.'); }
    catch (err) { setAccountNotice(err instanceof Error ? err.message : 'Could not activate member login.') }
  }

  const loadAll = useCallback(async () => {
    setLoading(true); setError('')
    try {
      const [dashboard, memberRows, planRows, subscriptionRows, paymentRows, paymentStats] = await Promise.all([
        api<DashboardStats>('/api/owner/dashboard'),
        api<Member[]>('/api/owner/members'),
        api<Plan[]>('/api/owner/plans'),
        api<Subscription[]>('/api/owner/subscriptions'),
        api<Payment[]>('/api/owner/payments'),
        api<PaymentSummary>('/api/owner/payment-summary'),
      ])
      setStats(dashboard); setMembers(memberRows); setPlans(planRows); setSubscriptions(subscriptionRows); setPayments(paymentRows); setPaymentSummary(paymentStats)
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not load owner data.') }
    finally { setLoading(false) }
  }, [])

  useEffect(() => { void loadAll() }, [loadAll])

  const filteredMembers = useMemo(() => members.filter(member => {
    const q = search.trim().toLowerCase()
    const matchesSearch = !q || [member.name, member.phone, member.member_id, member.email].some(value => value.toLowerCase().includes(q))
    return matchesSearch && (membershipFilter === 'All' || member.membership_status === membershipFilter) && (paymentFilter === 'All' || member.payment_status === paymentFilter)
  }), [members, search, membershipFilter, paymentFilter])

  const showError = (err: unknown) => setError(err instanceof Error ? err.message : 'Something went wrong.')
  const openNewMember = () => { setEditingMember(null); setMemberForm(emptyMember); setMemberModal(true); setError('') }
  const openEditMember = (member: Member) => {
    setEditingMember(member)
    setMemberForm({ name: member.name, phone: member.phone, email: member.email, age: String(member.age), gender: member.gender, plan: member.plan, fitness_goal: member.fitness_goal || '', membership_status: member.membership_status })
    setMemberModal(true); setError('')
  }
  const saveMember = async (event: FormEvent) => {
    event.preventDefault(); setSaving(true); setError('')
    const payload = { ...memberForm, age: Number(memberForm.age), fitness_goal: memberForm.fitness_goal || null }
    try {
      if (editingMember) await api<Member>(`/api/owner/members/${encodeURIComponent(editingMember.member_id)}`, { method: 'PUT', body: JSON.stringify(payload) })
      else await api<Member>('/api/owner/members', { method: 'POST', body: JSON.stringify(payload) })
      setMemberModal(false); setNotice(editingMember ? 'Member details updated.' : 'Member added successfully.'); await loadAll()
    } catch (err) { showError(err) } finally { setSaving(false) }
  }
  const updateMemberField = async (member: Member, field: 'membership_status', value: string) => {
    try {
      await api<Member>(`/api/owner/members/${encodeURIComponent(member.member_id)}`, { method: 'PUT', body: JSON.stringify({ [field]: value }) })
      setNotice('Membership status updated.'); await loadAll()
    } catch (err) { showError(err) }
  }
  const deactivateMember = async (member: Member) => {
    if (!window.confirm(`Deactivate ${member.name}? Their record will be retained in the database.`)) return
    try { await api(`/api/owner/members/${encodeURIComponent(member.member_id)}`, { method: 'DELETE' }); setSelectedMember(null); setNotice('Member deactivated. Historical record retained.'); await loadAll() }
    catch (err) { showError(err) }
  }
  const openNewPlan = () => { setEditingPlan(null); setPlanForm(emptyPlan); setPlanModal(true); setError('') }
  const openEditPlan = (plan: Plan) => { setEditingPlan(plan); setPlanForm({ name: plan.name, price: plan.price || '', duration_days: plan.duration_days ? String(plan.duration_days) : '', description: plan.description || '' }); setPlanModal(true); setError('') }
  const savePlan = async (event: FormEvent) => {
    event.preventDefault(); setSaving(true); setError('')
    const payload = { name: planForm.name, price: planForm.price === '' ? null : Number(planForm.price), duration_days: planForm.duration_days === '' ? null : Number(planForm.duration_days), description: planForm.description || null }
    try {
      if (editingPlan) await api<Plan>(`/api/owner/plans/${editingPlan.id}`, { method: 'PUT', body: JSON.stringify(payload) })
      else await api<Plan>('/api/owner/plans', { method: 'POST', body: JSON.stringify(payload) })
      setPlanModal(false); setNotice(editingPlan ? 'Membership plan updated.' : 'Membership plan created.'); await loadAll()
    } catch (err) { showError(err) } finally { setSaving(false) }
  }
  const togglePlan = async (plan: Plan) => {
    try { await api<Plan>(`/api/owner/plans/${plan.id}/status?is_active=${!plan.is_active}`, { method: 'PATCH' }); setNotice(`Plan ${plan.is_active ? 'deactivated' : 'activated'}.`); await loadAll() }
    catch (err) { showError(err) }
  }
  const openSubscription = (member: Member, mode: 'assign' | 'renew') => {
    setSubscriptionHistory([]); setSubscriptionMember(member); setSubscriptionMode(mode); setSubscriptionPlanId(plans.find(plan => plan.is_active && plan.duration_days)?.id.toString() || ''); setSubscriptionModal(true); setError('')
  }
  const saveSubscription = async (event: FormEvent) => {
    event.preventDefault()
    if (!subscriptionMember || !subscriptionPlanId) { setError('Choose a membership plan with a duration.'); return }
    setSaving(true); setError('')
    try {
      const endpoint = `/api/owner/members/${encodeURIComponent(subscriptionMember.member_id)}/subscriptions${subscriptionMode === 'renew' ? '/renew' : ''}`
      await api<SubscriptionHistory>(endpoint, { method: 'POST', body: JSON.stringify({ plan_id: Number(subscriptionPlanId) }) })
      setSubscriptionModal(false); setNotice(subscriptionMode === 'renew' ? 'Membership renewed successfully.' : 'Membership assigned successfully.'); await loadAll()
      if (selectedMember?.member_id === subscriptionMember.member_id) {
        const updatedMember = await api<Member>(`/api/owner/members/${encodeURIComponent(subscriptionMember.member_id)}`); setSelectedMember(updatedMember)
        const history = await api<SubscriptionHistory[]>(`/api/owner/members/${encodeURIComponent(subscriptionMember.member_id)}/subscriptions`); setSubscriptionHistory(history)
      }
    } catch (err) { showError(err) } finally { setSaving(false) }
  }
  const loadSubscriptionHistory = async (member: Member) => {
    try { const rows = await api<SubscriptionHistory[]>(`/api/owner/members/${encodeURIComponent(member.member_id)}/subscriptions`); setSubscriptionHistory(rows); return rows } catch (err) { showError(err); return [] as SubscriptionHistory[] }
  }

  const openPayment = async (member: Member) => {
    const rows = await loadSubscriptionHistory(member)
    if (!rows.length) { setError('Assign a membership subscription before recording a payment.'); return }
    setPaymentMember(member); setPaymentSubscriptionId(String(rows[0].id));
    const selected = rows[0]; const paid = payments.filter(payment => payment.subscription_id === selected.id).reduce((sum, payment) => sum + Number(payment.amount), 0); setPaymentAmount(selected.price ? String(Math.max(0, Number(selected.price) - paid)) : '');
    setPaymentMethod('UPI'); setPaymentReference(''); setPaymentNotes(''); setPaymentModal(true)
  }

  const savePayment = async (event: FormEvent) => {
    event.preventDefault(); if (!paymentMember || !paymentSubscriptionId) return
    setSaving(true); setError('')
    try {
      const saved = await api<Payment>(`/api/owner/members/${encodeURIComponent(paymentMember.member_id)}/payments`, { method: 'POST', body: JSON.stringify({ subscription_id: Number(paymentSubscriptionId), amount: paymentAmount, payment_method: paymentMethod, transaction_reference: paymentReference || null, notes: paymentNotes || null }) })
      setPaymentModal(false); setReceipt(saved); setNotice(`Payment recorded. Receipt ${saved.receipt_number} generated.`); await loadAll()
      if (selectedMember?.member_id === paymentMember.member_id) { const updated = await api<Member>(`/api/owner/members/${encodeURIComponent(paymentMember.member_id)}`); setSelectedMember(updated) }
    } catch (err) { showError(err) } finally { setSaving(false) }
  }

  const logout = async () => {
    try { await api('/api/owner/logout', { method: 'POST' }) } finally { window.location.replace('/admin') }
  }

  const nav = [
    { label: 'Overview', icon: Activity }, { label: 'Members', icon: Users }, { label: 'Plans', icon: BarChart3 }, { label: 'Subscriptions', icon: RefreshCw }, { label: 'Payments', icon: Receipt },
  ] as const
  const statCards = stats ? [
    { label: 'Total members', value: stats.total_members, icon: Users, tone: 'text-white' },
    { label: 'Active members', value: stats.active_members, icon: Activity, tone: 'text-emerald-400' },
    { label: 'Expired memberships', value: stats.expired_members, icon: CircleAlert, tone: 'text-red-400' },
    { label: 'Expiring in 7 days', value: stats.expiring_soon_members, icon: CalendarDays, tone: 'text-amber-400' },
    { label: 'Pending memberships', value: stats.pending_members, icon: ClipboardList, tone: 'text-amber-400' },
    { label: 'Paid members', value: stats.paid_members, icon: ShieldCheck, tone: 'text-emerald-400' },
    { label: 'Partially paid', value: stats.partially_paid_members, icon: Wallet, tone: 'text-amber-400' },
    { label: 'Unpaid members', value: stats.unpaid_members, icon: Wallet, tone: 'text-red-400' },
  ] : []

  return <div className="min-h-screen bg-[#090909] text-white">
    <div className="flex min-h-screen">
      <aside className={`${mobileMenu ? 'fixed inset-y-0 left-0 z-50 flex' : 'hidden'} w-[255px] shrink-0 flex-col border-r border-white/[0.07] bg-[#0e0e0e] p-6 lg:sticky lg:top-0 lg:flex lg:h-screen`}>
        <div className="mb-12 flex items-center justify-between"><div><div className="text-2xl font-black">GYM<span className="text-red-500">TYM</span></div><p className="mt-1 text-[9px] tracking-[3px] text-gray-600">OWNER CONSOLE</p></div><button className="lg:hidden" onClick={() => setMobileMenu(false)} aria-label="Close menu"><X /></button></div>
        <p className="mb-3 px-3 text-[9px] font-bold tracking-[2px] text-gray-600">WORKSPACE</p>
        <nav className="space-y-2">{nav.map(item => { const Icon = item.icon; return <button key={item.label} onClick={() => { setSection(item.label); setMobileMenu(false) }} className={`flex w-full items-center gap-3 rounded-xl px-4 py-3.5 text-left text-sm transition ${section === item.label ? 'bg-red-600 text-white' : 'text-gray-500 hover:bg-white/5 hover:text-white'}`}><Icon size={18} />{item.label}</button> })}</nav>
        <div className="mt-auto rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4"><div className="mb-3 flex items-center gap-2 text-sm font-semibold"><ShieldCheck size={17} className="text-red-400" /> Secure owner access</div><button onClick={() => void logout()} className="flex w-full items-center gap-2 border-t border-white/10 pt-3 text-xs text-gray-400 hover:text-red-400"><LogOut size={15} /> Sign out</button></div>
      </aside>
      {mobileMenu && <button aria-label="Close navigation overlay" onClick={() => setMobileMenu(false)} className="fixed inset-0 z-40 bg-black/70 lg:hidden" />}

      <main className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex h-[76px] items-center justify-between border-b border-white/[0.07] bg-[#090909]/90 px-4 backdrop-blur-xl sm:px-8">
          <div className="flex items-center gap-3"><button onClick={() => setMobileMenu(true)} className="rounded-lg border border-white/10 p-2 text-gray-400 lg:hidden" aria-label="Open menu"><Menu size={19} /></button><div><p className="text-[9px] font-bold tracking-[2px] text-gray-600">GYMTYM / OWNER</p><p className="mt-1 text-sm font-semibold text-gray-200">{section} dashboard</p></div></div>
          <div className="flex items-center gap-2"><span className="hidden items-center gap-2 rounded-full border border-emerald-500/20 bg-emerald-500/5 px-3 py-2 text-[10px] text-emerald-400 sm:flex"><span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> DATABASE CONNECTED</span><button onClick={() => void loadAll()} className="rounded-lg border border-white/10 p-2.5 text-gray-400 hover:text-white" aria-label="Refresh dashboard"><RefreshCw size={17} className={loading ? 'animate-spin' : ''} /></button></div>
        </header>
        <div className="mx-auto max-w-[1450px] space-y-8 p-4 sm:p-8 lg:p-10">
          {error && <div className="flex items-start justify-between gap-4 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-300"><span>{error}</span><button onClick={() => setError('')} aria-label="Dismiss error"><X size={16} /></button></div>}
          {notice && <div className="flex items-center justify-between gap-4 rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300"><span>{notice}</span><button onClick={() => setNotice('')} aria-label="Dismiss notification"><X size={16} /></button></div>}

          {section === 'Overview' && <>
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><p className="text-[9px] font-bold tracking-[2px] text-red-400">GYMTYM / OVERVIEW</p><h1 className="mt-2 text-3xl font-black tracking-tight">Good to see you, Owner.</h1><p className="mt-2 text-sm text-gray-500">Live membership information from your database.</p></div><button onClick={() => { setSection('Members'); openNewMember() }} className="inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-5 py-3 text-sm font-bold hover:bg-red-700"><Plus size={17} /> Add member</button></div>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{statCards.map(card => { const Icon = card.icon; return <motion.div key={card.label} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className={`${panelClass} p-5 sm:p-6`}><div className="flex items-center justify-between"><p className="text-xs text-gray-500">{card.label}</p><Icon size={19} className="text-gray-600" /></div><p className={`mt-4 text-3xl font-black ${card.tone}`}>{loading ? '—' : card.value}</p></motion.div> })}</div>
            <div className="grid gap-5 xl:grid-cols-[1.4fr_1fr]">
              <section className={`${panelClass} p-6 sm:p-8`}><div className="flex items-center justify-between"><div><p className="text-[9px] font-bold tracking-[2px] text-red-400">MEMBERSHIP MIX</p><h2 className="mt-2 text-xl font-bold">Plan breakdown</h2></div><BarChart3 className="text-gray-600" /></div><div className="mt-7 space-y-5">{(stats?.plan_breakdown || []).length === 0 ? <p className="py-8 text-center text-sm text-gray-600">No member plan data yet.</p> : stats?.plan_breakdown.map((item, index) => <div key={item.plan}><div className="mb-2 flex justify-between text-sm"><span className="font-semibold text-gray-300">{item.plan}</span><span className="text-gray-500">{item.members} members</span></div><div className="h-2 overflow-hidden rounded-full bg-white/5"><div className={`h-full ${index === 0 ? 'bg-red-500' : 'bg-gray-500'}`} style={{ width: `${stats.total_members ? item.members / stats.total_members * 100 : 0}%` }} /></div></div>)}</div></section>
              <section className={`${panelClass} p-6 sm:p-8`}><p className="text-[9px] font-bold tracking-[2px] text-red-400">REVENUE</p><h2 className="mt-2 text-xl font-bold">Monthly revenue</h2><div className="mt-6 flex items-center gap-3"><BadgeIndianRupee className="text-gray-500" size={28} /><span className="text-3xl font-black">{stats?.monthly_revenue == null ? '—' : `₹${stats.monthly_revenue.toLocaleString('en-IN')}`}</span></div><p className="mt-4 text-xs leading-6 text-gray-500">{stats?.monthly_revenue_note || 'Revenue data is not available.'}</p><div className="mt-6 border-t border-white/10 pt-4 text-xs text-gray-500">Paid members: <strong className="text-emerald-400">{stats?.paid_members ?? '—'}</strong> · Unpaid members: <strong className="text-red-400">{stats?.unpaid_members ?? '—'}</strong></div></section>
            </div>
          </>}

          {section === 'Members' && <section className="space-y-5"><div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><p className="text-[9px] font-bold tracking-[2px] text-red-400">GYM DIRECTORY</p><h1 className="mt-2 text-3xl font-black">Member management</h1><p className="mt-2 text-sm text-gray-500">Search, review and manage registered members.</p></div><button onClick={openNewMember} className="inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-5 py-3 text-sm font-bold hover:bg-red-700"><Plus size={17} /> Add member</button></div>
            <div className="grid gap-3 lg:grid-cols-[1fr_190px_170px]"><div className="relative"><Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-600" size={17} /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search name, phone, email or member ID" className={`${inputClass} pl-11`} /></div><select value={membershipFilter} onChange={e => setMembershipFilter(e.target.value)} className={inputClass}><option>All</option><option>Active</option><option>Pending</option><option>Expired</option></select><select value={paymentFilter} onChange={e => setPaymentFilter(e.target.value)} className={inputClass}><option>All</option><option>Paid</option><option>Partially Paid</option><option>Unpaid</option></select></div>
            <div className={`${panelClass} overflow-hidden`}>{loading ? <div className="flex min-h-48 items-center justify-center gap-3 text-sm text-gray-500"><RefreshCw className="animate-spin text-red-500" /> Loading members...</div> : filteredMembers.length === 0 ? <div className="flex min-h-48 flex-col items-center justify-center text-center"><Users className="mb-3 text-gray-600" /><p className="font-semibold text-gray-300">No members found</p><p className="mt-1 text-xs text-gray-600">Try changing your search or filters.</p></div> : <div className="overflow-x-auto"><table className="w-full min-w-[1050px] text-left"><thead className="bg-white/[0.025]"><tr>{['MEMBER','CONTACT','PLAN','MEMBERSHIP STATUS','PAYMENT STATUS','ACTIONS'].map(label => <th key={label} className="px-5 py-4 text-[9px] font-bold tracking-[1.5px] text-gray-600">{label}</th>)}</tr></thead><tbody>{filteredMembers.map(member => <tr key={member.member_id} className="border-t border-white/[0.05] hover:bg-white/[0.02]"><td className="px-5 py-4"><p className="text-sm font-semibold">{member.name}</p><p className="mt-1 text-[10px] text-red-400">{member.member_id}</p></td><td className="px-5 py-4"><p className="text-xs text-gray-300">{member.phone}</p><p className="mt-1 text-[10px] text-gray-600">{member.email}</p></td><td className="px-5 py-4 text-xs text-gray-300">{member.plan}</td><td className="px-5 py-4"><select aria-label={`Membership status for ${member.name}`} value={member.membership_status} onChange={e => void updateMemberField(member, 'membership_status', e.target.value)} className="rounded-lg border border-white/10 bg-[#090909] px-2 py-2 text-xs"><option>Pending</option><option>Active</option><option>Expired</option></select></td><td className="px-5 py-4"><span className={`rounded-full px-3 py-1.5 text-[10px] font-bold ${member.payment_status === 'Paid' ? 'bg-emerald-500/10 text-emerald-400' : member.payment_status === 'Partially Paid' ? 'bg-amber-500/10 text-amber-400' : 'bg-red-500/10 text-red-400'}`}>{member.payment_status}</span></td><td className="px-5 py-4"><div className="flex items-center gap-2"><button onClick={() => { setSelectedMember(member); setSubscriptionHistory([]); void loadSubscriptionHistory(member) }} title="View profile" className="rounded-lg border border-white/10 p-2 text-gray-400 hover:text-white"><Eye size={15} /></button><button onClick={() => openEditMember(member)} title="Edit member" className="rounded-lg border border-white/10 p-2 text-gray-400 hover:text-white"><Edit3 size={15} /></button></div></td></tr>)}</tbody></table></div>}</div><p className="text-xs text-gray-600">Showing {filteredMembers.length} of {members.length} active member records. Deactivated records are retained.</p>
          </section>}

          {section === 'Payments' && <section className="space-y-5"><div><p className="text-[9px] font-bold tracking-[2px] text-red-400">COLLECTIONS & RECEIPTS</p><h1 className="mt-2 text-3xl font-black">Payment management</h1><p className="mt-2 text-sm text-gray-500">Track payments recorded by the gym. Offline payments are entered manually; no payment gateway is connected.</p></div><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[{label:'Collected this month',value:`₹${(paymentSummary?.monthly_revenue ?? 0).toLocaleString('en-IN')}`},{label:'Total collected',value:`₹${(paymentSummary?.total_collected ?? 0).toLocaleString('en-IN')}`},{label:'Outstanding balance',value:`₹${(paymentSummary?.outstanding_balance ?? 0).toLocaleString('en-IN')}`},{label:'Recorded transactions',value:String(paymentSummary?.transaction_count ?? 0)},{label:'Subscriptions with dues',value:String(paymentSummary?.unpaid_subscriptions ?? 0)}].map(item=><div key={item.label} className={`${panelClass} p-5`}><p className="text-xs text-gray-500">{item.label}</p><p className="mt-3 text-2xl font-black">{item.value}</p></div>)}</div><div className={`${panelClass} overflow-hidden`}>{payments.length ? <div className="overflow-x-auto"><table className="w-full min-w-[900px] text-left"><thead className="bg-white/[0.03] text-[10px] uppercase tracking-wider text-gray-500"><tr>{['Receipt','Member','Plan','Amount','Method','Date',''].map(h=><th key={h} className="px-5 py-4">{h}</th>)}</tr></thead><tbody className="divide-y divide-white/[0.06]">{payments.map(row=><tr key={row.id} className="text-sm"><td className="px-5 py-4 font-semibold text-red-400">{row.receipt_number}</td><td className="px-5 py-4"><p>{row.member_name}</p><p className="text-[10px] text-gray-600">{row.member_id}</p></td><td className="px-5 py-4 text-gray-400">{row.plan_name}</td><td className="px-5 py-4 font-bold">₹{Number(row.amount).toLocaleString('en-IN')}</td><td className="px-5 py-4 text-gray-400">{row.payment_method}</td><td className="px-5 py-4 text-gray-500">{new Date(row.paid_at).toLocaleDateString()}</td><td className="px-5 py-4"><button onClick={()=>setReceipt(row)} className="rounded-lg border border-white/10 px-3 py-2 text-xs hover:border-red-500">View receipt</button></td></tr>)}</tbody></table></div> : <div className="py-16 text-center text-sm text-gray-500">No payments recorded yet. Open a member profile and choose Record payment.</div>}</div></section>}

          {section === 'Subscriptions' && <section className="space-y-5"><div><p className="text-[9px] font-bold tracking-[2px] text-red-400">MEMBERSHIP LIFECYCLE</p><h1 className="mt-2 text-3xl font-black">Subscriptions</h1><p className="mt-2 text-sm text-gray-500">Track plan assignments, renewals and expiry dates.</p></div><div className="grid gap-4 sm:grid-cols-3"><div className={`${panelClass} p-5`}><p className="text-xs text-gray-500">Active subscriptions</p><p className="mt-3 text-3xl font-black text-emerald-400">{subscriptions.filter(row => row.status === 'Active').length}</p></div><div className={`${panelClass} p-5`}><p className="text-xs text-gray-500">Expiring within 7 days</p><p className="mt-3 text-3xl font-black text-amber-400">{subscriptions.filter(row => row.status === 'Active' && new Date(row.expiry_date).getTime() - Date.now() <= 7 * 86400000 && new Date(row.expiry_date).getTime() >= Date.now()).length}</p></div><div className={`${panelClass} p-5`}><p className="text-xs text-gray-500">Expired subscriptions</p><p className="mt-3 text-3xl font-black text-red-400">{subscriptions.filter(row => row.status === 'Expired').length}</p></div></div><div className={`${panelClass} overflow-hidden`}><div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="border-b border-white/10 bg-white/[0.025] text-[10px] uppercase tracking-wider text-gray-500"><tr>{['Member','Plan','Start date','Expiry date','Status','Duration'].map(label => <th key={label} className="px-5 py-4">{label}</th>)}</tr></thead><tbody className="divide-y divide-white/[0.06]">{subscriptions.map(row => <tr key={row.id}><td className="px-5 py-4"><p className="font-semibold">{row.member_name}</p><p className="mt-1 text-[10px] text-gray-500">{row.member_id}</p></td><td className="px-5 py-4">{row.plan_name}</td><td className="px-5 py-4 text-gray-400">{new Date(row.start_date).toLocaleDateString()}</td><td className="px-5 py-4 text-gray-400">{new Date(row.expiry_date).toLocaleDateString()}</td><td className="px-5 py-4"><span className={`rounded-full px-3 py-1 text-[10px] ${row.status === 'Active' ? 'bg-emerald-500/10 text-emerald-400' : row.status === 'Upcoming' ? 'bg-amber-500/10 text-amber-400' : 'bg-red-500/10 text-red-400'}`}>{row.status}</span></td><td className="px-5 py-4 text-gray-400">{row.duration_days} days</td></tr>)}</tbody></table>{subscriptions.length === 0 && <p className="p-10 text-center text-sm text-gray-500">No subscriptions recorded yet. Open a member profile to assign their first plan.</p>}</div></div></section>}

          {section === 'Plans' && <section className="space-y-5"><div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><p className="text-[9px] font-bold tracking-[2px] text-red-400">MEMBERSHIP CONFIGURATION</p><h1 className="mt-2 text-3xl font-black">Membership plans</h1><p className="mt-2 text-sm text-gray-500">Configure plan names, prices and durations.</p></div><button onClick={openNewPlan} className="inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-5 py-3 text-sm font-bold hover:bg-red-700"><Plus size={17} /> Create plan</button></div>
            {plans.length === 0 && !loading ? <div className={`${panelClass} flex min-h-52 flex-col items-center justify-center text-center`}><CreditCard className="mb-3 text-gray-600" size={28} /><p className="font-semibold text-gray-300">No membership plans configured</p><p className="mt-1 text-xs text-gray-600">Create a plan to make it available in owner management.</p></div> : <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{plans.map(plan => <div key={plan.id} className={`${panelClass} p-6`}><div className="flex items-start justify-between"><div><span className={`rounded-full px-2.5 py-1 text-[9px] font-bold ${plan.is_active ? 'bg-emerald-500/10 text-emerald-400' : 'bg-gray-500/10 text-gray-500'}`}>{plan.is_active ? 'ACTIVE' : 'INACTIVE'}</span><h3 className="mt-4 text-xl font-bold">{plan.name}</h3></div><button onClick={() => openEditPlan(plan)} aria-label={`Edit ${plan.name}`} className="rounded-lg border border-white/10 p-2 text-gray-400 hover:text-white"><Edit3 size={16} /></button></div><p className="mt-4 text-3xl font-black">{plan.price == null ? 'Price not set' : `₹${Number(plan.price).toLocaleString('en-IN')}`}<span className="ml-2 text-xs font-normal text-gray-500">{plan.duration_days == null ? '' : `/ ${plan.duration_days} days`}</span></p><p className="mt-3 min-h-10 text-xs leading-5 text-gray-500">{plan.description || 'No description added.'}</p><div className="mt-5 flex items-center justify-between border-t border-white/10 pt-4"><button onClick={() => void togglePlan(plan)} className="text-xs font-semibold text-gray-400 hover:text-white">{plan.is_active ? 'Deactivate plan' : 'Activate plan'}</button><button onClick={async () => { try { const assigned = await api<Member[]>(`/api/owner/plans/${plan.id}/members`); setPlanMemberList(assigned.map(member => ({ name: member.name, member_id: member.member_id, phone: member.phone, membership_status: member.membership_status }))); setSelectedPlanName(plan.name) } catch (err) { showError(err) } }} className="text-xs font-semibold text-red-400 hover:text-red-300">View members</button></div></div>)}</div>}
          </section>}
        </div>
      </main>
    </div>

    {memberModal && <div className="fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-black/80 p-4"><form onSubmit={saveMember} className="my-8 w-full max-w-2xl rounded-2xl border border-white/10 bg-[#111] p-6 sm:p-8"><div className="mb-6 flex items-center justify-between"><div><p className="text-[9px] font-bold tracking-[2px] text-red-400">MEMBER RECORD</p><h2 className="mt-1 text-2xl font-black">{editingMember ? 'Edit member' : 'Add new member'}</h2></div><button type="button" onClick={() => setMemberModal(false)} aria-label="Close form" className="rounded-lg p-2 text-gray-400 hover:bg-white/5"><X /></button></div><div className="grid gap-4 sm:grid-cols-2"><Field label="Full name"><input required minLength={2} value={memberForm.name} onChange={e => setMemberForm({ ...memberForm, name: e.target.value })} className={inputClass} /></Field><Field label="Phone"><input required minLength={10} maxLength={15} value={memberForm.phone} onChange={e => setMemberForm({ ...memberForm, phone: e.target.value })} className={inputClass} /></Field><Field label="Email"><input required type="email" value={memberForm.email} onChange={e => setMemberForm({ ...memberForm, email: e.target.value })} className={inputClass} /></Field><Field label="Age"><input required type="number" min={16} max={100} value={memberForm.age} onChange={e => setMemberForm({ ...memberForm, age: e.target.value })} className={inputClass} /></Field><Field label="Gender"><select required value={memberForm.gender} onChange={e => setMemberForm({ ...memberForm, gender: e.target.value })} className={inputClass}><option value="">Select</option><option>Female</option><option>Male</option><option>Other</option><option>Prefer not to say</option></select></Field><Field label="Membership plan"><input required value={memberForm.plan} onChange={e => setMemberForm({ ...memberForm, plan: e.target.value })} list="gymtym-plan-options" className={inputClass} /><datalist id="gymtym-plan-options">{plans.filter(p => p.is_active).map(p => <option key={p.id} value={p.name} />)}</datalist></Field><Field label="Membership status"><select value={memberForm.membership_status} onChange={e => setMemberForm({ ...memberForm, membership_status: e.target.value as MemberStatus })} className={inputClass}><option>Pending</option><option>Active</option><option>Expired</option></select></Field><div className="sm:col-span-2"><Field label="Fitness goal (optional)"><textarea rows={2} maxLength={200} value={memberForm.fitness_goal} onChange={e => setMemberForm({ ...memberForm, fitness_goal: e.target.value })} className={inputClass} /></Field></div></div><div className="mt-7 flex justify-end gap-3"><button type="button" onClick={() => setMemberModal(false)} className="rounded-xl border border-white/10 px-5 py-3 text-sm text-gray-400">Cancel</button><button disabled={saving} className="rounded-xl bg-red-600 px-6 py-3 text-sm font-bold disabled:opacity-50">{saving ? 'Saving...' : editingMember ? 'Save changes' : 'Create member'}</button></div></form></div>}

    {subscriptionModal && subscriptionMember && <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-4"><form onSubmit={saveSubscription} className="w-full max-w-lg rounded-2xl border border-white/10 bg-[#111] p-6 sm:p-8"><div className="flex items-start justify-between"><div><p className="text-[9px] font-bold tracking-[2px] text-red-400">{subscriptionMode === 'renew' ? 'MEMBERSHIP RENEWAL' : 'NEW SUBSCRIPTION'}</p><h2 className="mt-2 text-2xl font-black">{subscriptionMode === 'renew' ? 'Renew membership' : 'Assign a plan'}</h2><p className="mt-2 text-xs text-gray-500">{subscriptionMember.name} · {subscriptionMember.member_id}</p></div><button type="button" onClick={() => setSubscriptionModal(false)} className="rounded-lg p-2 text-gray-400"><X /></button></div><div className="mt-6"><Field label="Membership plan"><select required value={subscriptionPlanId} onChange={e => setSubscriptionPlanId(e.target.value)} className={inputClass}><option value="">Choose a plan</option>{plans.filter(plan => plan.is_active && plan.duration_days).map(plan => <option key={plan.id} value={plan.id}>{plan.name} · {plan.duration_days} days{plan.price ? ` · ₹${plan.price}` : ''}</option>)}</select></Field><p className="mt-3 text-[11px] leading-5 text-gray-500">{subscriptionMode === 'renew' ? 'Renewal starts the day after the current expiry date when the membership is still valid, or today if it has expired.' : 'The subscription starts today and its expiry is calculated from the selected plan duration.'} After assigning the membership, record any amount received from the member using Record payment in their profile.</p></div><div className="mt-7 flex justify-end gap-3"><button type="button" onClick={() => setSubscriptionModal(false)} className="rounded-xl border border-white/10 px-5 py-3 text-sm text-gray-400">Cancel</button><button disabled={saving || !subscriptionPlanId} className="rounded-xl bg-red-600 px-6 py-3 text-sm font-bold disabled:opacity-50">{saving ? 'Saving…' : subscriptionMode === 'renew' ? 'Confirm renewal' : 'Assign membership'}</button></div></form></div>}

    {paymentModal && paymentMember && <div className="fixed inset-0 z-[90] flex items-center justify-center overflow-y-auto bg-black/80 p-4"><form onSubmit={savePayment} className="my-8 w-full max-w-lg rounded-2xl border border-white/10 bg-[#111] p-6 sm:p-8"><div className="flex items-start justify-between"><div><p className="text-[9px] font-bold tracking-[2px] text-emerald-400">PAYMENT COLLECTION</p><h2 className="mt-2 text-2xl font-black">Record payment</h2><p className="mt-2 text-xs text-gray-500">{paymentMember.name} · {paymentMember.member_id}</p></div><button type="button" onClick={()=>setPaymentModal(false)} className="rounded-lg p-2 text-gray-400"><X/></button></div><div className="mt-6 space-y-4"><Field label="Subscription"><select required value={paymentSubscriptionId} onChange={e=>{setPaymentSubscriptionId(e.target.value);const row=subscriptionHistory.find(x=>x.id===Number(e.target.value));const paid=payments.filter(payment=>payment.subscription_id===row?.id).reduce((sum,payment)=>sum+Number(payment.amount),0);setPaymentAmount(row?.price ? String(Math.max(0,Number(row.price)-paid)) : '')}} className={inputClass}>{subscriptionHistory.map(row=><option key={row.id} value={row.id}>{row.plan_name} · {new Date(row.start_date).toLocaleDateString()} · {row.price ? `₹${row.price}` : 'Amount not set'}</option>)}</select></Field><Field label="Amount received (INR)"><input required type="number" min="0.01" step="0.01" value={paymentAmount} onChange={e=>setPaymentAmount(e.target.value)} className={inputClass} placeholder="Enter amount received"/></Field><Field label="Payment method"><select value={paymentMethod} onChange={e=>setPaymentMethod(e.target.value)} className={inputClass}><option>UPI</option><option>Cash</option><option>Card</option><option>Bank Transfer</option><option>Other</option></select></Field><Field label="Transaction reference (optional)"><input value={paymentReference} onChange={e=>setPaymentReference(e.target.value)} maxLength={120} className={inputClass} placeholder="UPI reference / transaction ID"/></Field><Field label="Notes (optional)"><textarea rows={2} value={paymentNotes} onChange={e=>setPaymentNotes(e.target.value)} maxLength={500} className={inputClass}/></Field><p className="text-[11px] leading-5 text-gray-500">Only record money actually received by the gym. This creates a permanent receipt record; it does not initiate an online charge.</p></div><div className="mt-7 flex justify-end gap-3"><button type="button" onClick={()=>setPaymentModal(false)} className="rounded-xl border border-white/10 px-5 py-3 text-sm text-gray-400">Cancel</button><button disabled={saving || !paymentAmount || Number(paymentAmount)<=0} className="rounded-xl bg-emerald-600 px-6 py-3 text-sm font-bold disabled:opacity-50">{saving?'Saving…':'Confirm payment'}</button></div></form></div>}

    {receipt && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4"><div className="gymtym-receipt w-full max-w-md rounded-2xl border border-white/10 bg-white p-7 text-black"><div className="flex items-center justify-between"><div className="text-xl font-black">GYM<span className="text-red-600">TYM</span></div><Receipt className="text-gray-500"/></div><p className="mt-6 text-xs font-bold tracking-widest text-gray-500">PAYMENT RECEIPT</p><h2 className="mt-1 text-2xl font-black">{receipt.receipt_number}</h2><div className="my-6 border-t border-dashed border-gray-300"/><div className="space-y-3 text-sm"><div className="flex justify-between gap-4"><span className="text-gray-500">Member</span><strong>{receipt.member_name} ({receipt.member_id})</strong></div><div className="flex justify-between gap-4"><span className="text-gray-500">Membership plan</span><strong>{receipt.plan_name}</strong></div><div className="flex justify-between gap-4"><span className="text-gray-500">Amount received</span><strong>₹{Number(receipt.amount).toLocaleString('en-IN')}</strong></div><div className="flex justify-between gap-4"><span className="text-gray-500">Payment method</span><strong>{receipt.payment_method}</strong></div><div className="flex justify-between gap-4"><span className="text-gray-500">Date</span><strong>{new Date(receipt.paid_at).toLocaleString()}</strong></div>{receipt.transaction_reference && <div className="flex justify-between gap-4"><span className="text-gray-500">Reference</span><strong>{receipt.transaction_reference}</strong></div>}</div><div className="my-6 border-t border-dashed border-gray-300"/><p className="text-center text-[10px] text-gray-500">Thank you. This receipt confirms a payment recorded by the gym.</p><div className="mt-6 flex gap-3 print:hidden"><button onClick={()=>window.print()} className="flex-1 rounded-lg bg-black px-4 py-3 text-xs font-bold text-white">PRINT RECEIPT</button><button onClick={()=>setReceipt(null)} className="rounded-lg border border-gray-300 px-4 py-3 text-xs font-bold">CLOSE</button></div></div></div>}

    {planModal && <div className="fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-black/80 p-4"><form onSubmit={savePlan} className="my-8 w-full max-w-lg rounded-2xl border border-white/10 bg-[#111] p-6 sm:p-8"><div className="mb-6 flex items-center justify-between"><div><p className="text-[9px] font-bold tracking-[2px] text-red-400">PLAN SETTINGS</p><h2 className="mt-1 text-2xl font-black">{editingPlan ? 'Edit plan' : 'Create plan'}</h2></div><button type="button" onClick={() => setPlanModal(false)} aria-label="Close form" className="rounded-lg p-2 text-gray-400"><X /></button></div><div className="space-y-4"><Field label="Plan name"><input required minLength={2} value={planForm.name} onChange={e => setPlanForm({ ...planForm, name: e.target.value })} className={inputClass} /></Field><Field label="Price (INR, optional)"><input type="number" min="0" step="0.01" value={planForm.price} onChange={e => setPlanForm({ ...planForm, price: e.target.value })} className={inputClass} /></Field><Field label="Duration (days, optional)"><input type="number" min="1" max="3650" value={planForm.duration_days} onChange={e => setPlanForm({ ...planForm, duration_days: e.target.value })} className={inputClass} /></Field><Field label="Description (optional)"><textarea rows={3} maxLength={500} value={planForm.description} onChange={e => setPlanForm({ ...planForm, description: e.target.value })} className={inputClass} /></Field></div><div className="mt-7 flex justify-end gap-3"><button type="button" onClick={() => setPlanModal(false)} className="rounded-xl border border-white/10 px-5 py-3 text-sm text-gray-400">Cancel</button><button disabled={saving} className="rounded-xl bg-red-600 px-6 py-3 text-sm font-bold disabled:opacity-50">{saving ? 'Saving...' : editingPlan ? 'Save changes' : 'Create plan'}</button></div></form></div>}


    {planMemberList && <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 p-4"><div className="w-full max-w-xl rounded-2xl border border-white/10 bg-[#111] p-6 sm:p-8"><div className="flex items-center justify-between"><div><p className="text-[9px] font-bold tracking-[2px] text-red-400">ENROLLED MEMBERS</p><h2 className="mt-1 text-2xl font-black">{selectedPlanName}</h2></div><button onClick={() => setPlanMemberList(null)} aria-label="Close enrolled members" className="rounded-lg p-2 text-gray-400"><X /></button></div><div className="mt-6 max-h-[55vh] overflow-y-auto">{planMemberList.length === 0 ? <p className="py-10 text-center text-sm text-gray-500">No active members are enrolled in this plan.</p> : <div className="divide-y divide-white/[0.06]">{planMemberList.map(member => <div key={member.member_id} className="flex items-center justify-between gap-4 py-3"><div><p className="text-sm font-semibold">{member.name}</p><p className="mt-1 text-[10px] text-gray-500">{member.member_id} · {member.phone}</p></div><span className="rounded-full bg-white/5 px-3 py-1 text-[10px] text-gray-400">{member.membership_status}</span></div>)}</div>}</div><div className="mt-5 flex justify-end"><button onClick={() => setPlanMemberList(null)} className="rounded-xl border border-white/10 px-5 py-3 text-sm text-gray-400">Close</button></div></div></div>}

    {selectedMember && <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 p-4"><div className="w-full max-w-lg rounded-2xl border border-white/10 bg-[#111] p-6 sm:p-8"><div className="flex items-start justify-between"><div><p className="text-[9px] font-bold tracking-[2px] text-red-400">MEMBER PROFILE</p><h2 className="mt-2 text-2xl font-black">{selectedMember.name}</h2><p className="mt-1 text-xs text-red-400">{selectedMember.member_id}</p></div><button onClick={() => setSelectedMember(null)} aria-label="Close profile" className="rounded-lg p-2 text-gray-400"><X /></button></div><div className="mt-6 grid grid-cols-2 gap-4">{[['Phone', selectedMember.phone], ['Email', selectedMember.email], ['Age', String(selectedMember.age)], ['Gender', selectedMember.gender], ['Plan', selectedMember.plan], ['Fitness goal', selectedMember.fitness_goal || 'Not specified'], ['Membership', selectedMember.membership_status], ['Payment', selectedMember.payment_status], ['Start date', selectedMember.membership_start_date ? new Date(selectedMember.membership_start_date).toLocaleDateString() : 'Not set'], ['Expiry date', selectedMember.membership_expiry_date ? new Date(selectedMember.membership_expiry_date).toLocaleDateString() : 'Not set'], ['Registered', new Date(selectedMember.registration_date).toLocaleDateString()]].map(([label, value]) => <div key={label} className="rounded-xl bg-white/[0.03] p-3"><p className="text-[10px] text-gray-600">{label}</p><p className="mt-1 break-words text-sm text-gray-200">{value}</p></div>)}</div><div className="mt-6 rounded-xl border border-red-500/20 bg-red-500/[0.04] p-4"><p className="text-xs font-bold text-gray-200">MEMBERSHIP SUBSCRIPTION</p><p className="mt-1 text-[11px] text-gray-500">Assign a plan or extend this member’s current validity.</p><div className="mt-3 flex flex-wrap gap-2"><button onClick={() => openSubscription(selectedMember, 'assign')} className="rounded-lg bg-red-600 px-4 py-2 text-xs font-bold">ASSIGN PLAN</button><button onClick={() => openSubscription(selectedMember, 'renew')} className="rounded-lg border border-white/10 px-4 py-2 text-xs font-bold text-gray-300">RENEW MEMBERSHIP</button><button onClick={() => void loadSubscriptionHistory(selectedMember)} className="rounded-lg border border-white/10 px-4 py-2 text-xs font-bold text-gray-300">LOAD HISTORY</button><button onClick={() => void openPayment(selectedMember)} className="rounded-lg border border-emerald-500/30 px-4 py-2 text-xs font-bold text-emerald-400">RECORD PAYMENT</button></div>{subscriptionHistory.length > 0 && <div className="mt-4 space-y-2 border-t border-white/10 pt-3">{subscriptionHistory.map(row => <div key={row.id} className="flex items-center justify-between gap-3 text-xs"><span className="text-gray-300">{row.plan_name} · {new Date(row.start_date).toLocaleDateString()} – {new Date(row.expiry_date).toLocaleDateString()}</span><span className={row.status === 'Active' ? 'text-emerald-400' : row.status === 'Upcoming' ? 'text-amber-400' : 'text-gray-500'}>{row.status}</span></div>)}</div>}</div>
    <div className="mt-6 rounded-xl border border-white/10 bg-black/30 p-4"><p className="text-xs font-bold text-gray-300">MEMBER LOGIN ACCESS</p><p className="mt-1 text-[11px] leading-5 text-gray-500">Set or reset a temporary password for members added manually by the owner.</p><div className="mt-3 flex flex-col gap-2 sm:flex-row"><input type="password" minLength={10} value={initialPassword} onChange={e => setInitialPassword(e.target.value)} placeholder="Temporary password (10+ characters)" className="min-w-0 flex-1 rounded-lg border border-white/10 bg-black px-3 py-2 text-xs"/><button onClick={() => void setMemberPassword(selectedMember)} className="rounded-lg border border-red-500/30 px-4 py-2 text-xs font-bold text-red-400">SET PASSWORD</button></div>{accountNotice && <p className="mt-2 text-xs text-emerald-300">{accountNotice}</p>}</div><div className="mt-7 flex flex-wrap justify-between gap-3"><button onClick={() => void deactivateMember(selectedMember)} className="rounded-xl border border-red-500/20 px-4 py-3 text-xs font-semibold text-red-400 hover:bg-red-500/10">Deactivate member</button><div className="flex gap-2"><button onClick={() => { setSelectedMember(null); openEditMember(selectedMember) }} className="rounded-xl bg-red-600 px-5 py-3 text-xs font-bold">Edit member</button><button onClick={() => setSelectedMember(null)} className="rounded-xl border border-white/10 px-4 py-3 text-xs text-gray-400">Close</button></div></div></div></div>}
  </div>
}
