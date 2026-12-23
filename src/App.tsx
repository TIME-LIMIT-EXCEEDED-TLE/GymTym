
import { useEffect, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { AnimatePresence, MotionConfig, motion } from 'framer-motion'
import type { Variants } from 'framer-motion'
import { ArrowRight, CheckCircle2, ChevronRight, Clock, Dumbbell, Flame, MapPin, Menu, Phone, X, Zap } from 'lucide-react'
// ---------- Types and data ----------
type PlanName = 'Starter' | 'Pro' | 'Elite'
type MembershipStatus = 'Pending' | 'Active' | 'Expired'
type PaymentStatus = 'Unpaid' | 'Paid'

interface Registration {
  name: string; phone: string; email: string; age: string
  gender: string; plan: PlanName; goal: string
}
interface Member extends Registration {
  memberId: string
  registrationDate: string
  membershipStatus: MembershipStatus
  paymentStatus: PaymentStatus
}

const plans: { name: PlanName; price: string; duration: string; popular?: boolean; features: string[] }[] = [
  { name: 'Starter', price: '799', duration: '1 Month', features: ['Gym access', 'Locker facility', 'Basic equipment'] },
  { name: 'Pro', price: '1,999', duration: '3 Months', popular: true, features: ['Full gym access', 'Personal fitness assessment', 'Locker facility', 'Workout guidance'] },
  { name: 'Elite', price: '6,999', duration: '12 Months', features: ['Unlimited gym access', 'Personal fitness assessment', 'Priority support', 'Workout guidance', 'Exclusive member benefits'] },
]

const services = [
  { icon: Dumbbell, title: 'Strength Training', desc: 'Build strength and develop your physique with professional equipment.' },
  { icon: Flame, title: 'Weight Management', desc: 'Structured workouts to help you achieve your fitness goals.' },
  { icon: Zap, title: 'Personal Training', desc: 'Focused training and guidance to help you perform at your best.' },
]

const navLinks = [['HOME', '#home'], ['ABOUT', '#about'], ['SERVICES', '#services'], ['MEMBERSHIP', '#plans'], ['CONTACT', '#contact']]
const emptyForm: Registration = { name: '', phone: '', email: '', age: '', gender: '', plan: 'Pro', goal: '' }

// ---------- Storage (replace with API calls when you add a backend) ----------
const STORAGE_KEY = 'gymtym_members'
const memberStore = {
  // null means saved data could not be read, so it must not be overwritten
  load(): Member[] | null {
    try {
      const data: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
      return Array.isArray(data) ? (data as Member[]) : null
    } catch { return null }
  },
  save(members: Member[]): boolean {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(members))
      return true
    } catch { return false }
  },
}

function createMemberId(members: Member[]) {
  let id: string
  do { id = `GYM-${Math.floor(100000 + Math.random() * 900000)}` }
  while (members.some(m => m.memberId === id))
  return id
}

// ---------- Animation and shared UI ----------
const reveal: Variants = {
  hidden: { opacity: 0, y: 30 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.6, ease: [0.22, 1, 0.36, 1] } },
}
const stagger: Variants = { hidden: {}, visible: { transition: { staggerChildren: 0.12 } } }
const lift = { y: -3, transition: { duration: 0.25 } }
const inputClass = 'w-full rounded-md border border-white/10 bg-black px-4 py-4 text-sm text-white outline-none transition focus:border-red-500'

function Reveal({ children, className, group }: { children: ReactNode; className?: string; group?: boolean }) {
  return (
    <motion.div className={className} variants={group ? stagger : reveal} initial="hidden" whileInView="visible" viewport={{ once: true, amount: 0.1 }}>
      {children}
    </motion.div>
  )
}

function Title({ label, lead, accent }: { label: string; lead: string; accent: string }) {
  return (
    <Reveal className="mb-16 text-center">
      <div className="section-label mb-5">{label}</div>
      <h2 className="heading">{lead} <span className="red-text">{accent}</span></h2>
    </Reveal>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block text-xs font-bold tracking-widest text-gray-400">
      <span className="mb-3 block">{label}</span>
      {children}
    </label>
  )
}

// ---------- Owner dashboard (development only) ----------

function OwnerDashboard() {
  type ApiMember = {
    member_id: string
    name: string
    phone: string
    email: string
    plan: string
    membership_status: MembershipStatus
    payment_status: PaymentStatus
  }

  const [members, setMembers] = useState<ApiMember[]>([])
  const [search, setSearch] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const fetchMembers = async () => {
      try {
        setLoading(true)
        setError('')

        const response = await fetch('http://localhost:8000/api/members')

        if (!response.ok) {
          throw new Error('Could not fetch registered members.')
        }

        const data: ApiMember[] = await response.json()
        setMembers(data)
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Something went wrong while loading members.'
        )
      } finally {
        setLoading(false)
      }
    }

    fetchMembers()
  }, [])

  const query = search.trim().toLowerCase()

  const filtered = members.filter(member =>
    [
      member.name,
      member.phone,
      member.member_id,
      member.email
    ].some(value => value?.toLowerCase().includes(query))
  )

  const stats = [
    ['Total', members.length],
    ['Active', members.filter(m => m.membership_status === 'Active').length],
    ['Pending', members.filter(m => m.membership_status === 'Pending').length],
    ['Paid', members.filter(m => m.payment_status === 'Paid').length],
    ['Unpaid', members.filter(m => m.payment_status !== 'Paid').length],
  ]

  return (
    <main className="min-h-screen bg-[#080808] px-6 py-10 text-white md:px-12 md:py-16">

      <a href="#home" className="text-sm text-red-500 transition hover:text-red-400">
        ← Back to website
      </a>

      <div className="my-10 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="mb-3 text-xs font-bold tracking-[0.3em] text-red-500">
            GYMTYM MANAGEMENT
          </p>
          <h1 className="heading text-4xl md:text-5xl">
            OWNER DASHBOARD
          </h1>
          <p className="mt-3 text-sm text-gray-500">
            Manage your gym members and registrations.
          </p>
        </div>

        <div className="border border-green-500/20 bg-green-500/5 px-4 py-3 text-xs text-green-400">
          DATABASE CONNECTED
        </div>
      </div>

      {error && (
        <div role="alert" className="mb-6 border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-400">
          {error}
        </div>
      )}

      <div className="mb-10 grid grid-cols-2 gap-4 md:grid-cols-5">
        {stats.map(([label, value]) => (
          <div
            key={label}
            className="border border-white/10 bg-[#141414] p-5 transition hover:border-red-500/40"
          >
            <div className="text-3xl font-black">{value}</div>
            <div className="mt-2 text-xs tracking-widest text-gray-500">
              {label}
            </div>
          </div>
        ))}
      </div>

      <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-xl font-bold">REGISTERED MEMBERS</h2>
        <span className="text-xs text-gray-500">
          {filtered.length} MEMBERS FOUND
        </span>
      </div>

      <input
        aria-label="Search members"
        placeholder="Search name, phone, email or member ID..."
        value={search}
        onChange={e => setSearch(e.target.value)}
        className={inputClass}
      />

      {loading ? (
        <div className="py-20 text-center text-sm text-gray-400">
          Loading members from database...
        </div>
      ) : filtered.length === 0 ? (
        <div className="border border-white/10 bg-[#141414] py-16 text-center">
          <Dumbbell className="mx-auto mb-4 text-gray-600" size={32} />
          <p className="text-gray-400">No registered members found.</p>
        </div>
      ) : (
        <div className="mt-6 space-y-4">
          {filtered.map(member => (
            <div
              key={member.member_id}
              className="grid items-center gap-5 border border-white/10 bg-[#111111] p-6 transition hover:border-red-500/30 md:grid-cols-4"
            >
              <div>
                <div className="font-bold text-white">{member.name}</div>
                <div className="mt-2 text-xs text-red-500">
                  {member.member_id}
                </div>
              </div>

              <div className="space-y-2 text-sm text-gray-400">
                <p>{member.phone}</p>
                <p className="break-all">{member.email}</p>
              </div>

              <div>
                <p className="text-xs tracking-widest text-gray-500">PLAN</p>
                <p className="mt-2 font-semibold">{member.plan}</p>
              </div>

              <div className="flex flex-wrap gap-2">
                <span className={`border px-3 py-2 text-xs ${
                  member.membership_status === 'Active'
                    ? 'border-green-500/30 text-green-400'
                    : member.membership_status === 'Expired'
                      ? 'border-red-500/30 text-red-400'
                      : 'border-yellow-500/30 text-yellow-400'
                }`}>
                  {member.membership_status}
                </span>

                <span className={`border px-3 py-2 text-xs ${
                  member.payment_status === 'Paid'
                    ? 'border-green-500/30 text-green-400'
                    : 'border-red-500/30 text-red-400'
                }`}>
                  {member.payment_status}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

    </main>
  )
}


// ---------- App ----------
function App() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [form, setForm] = useState<Registration>(emptyForm)
  const [memberId, setMemberId] = useState('')
const [error, setError] = useState('')
const [submitting, setSubmitting] = useState(false)
const [hash, setHash] = useState(window.location.hash)

  useEffect(() => {
    const onHashChange = () => setHash(window.location.hash)
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  const update = <K extends keyof Registration>(key: K, value: Registration[K]) =>
    setForm(current => ({ ...current, [key]: value }))

  const choosePlan = (plan: PlanName) => {
    update('plan', plan)
    setMemberId('')
  }


const handleRegistration = async (event: FormEvent<HTMLFormElement>) => {
  event.preventDefault()

  if (submitting) return

  const name = form.name.trim()
  const email = form.email.trim()

  if (name.length < 2) {
    return setError('Enter your full name.')
  }

  if (!/^[6-9]\d{9}$/.test(form.phone)) {
    return setError('Enter a valid 10-digit Indian mobile number.')
  }

  if (!email) {
    return setError('Enter your email address.')
  }

  const age = Number(form.age)

  if (!Number.isInteger(age) || age < 16 || age > 100) {
    return setError('Enter an age from 16 to 100.')
  }

  if (!form.gender) {
    return setError('Select your gender.')
  }

  setSubmitting(true)
  setError('')

  try {
    const response = await fetch('http://localhost:8000/api/members', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name,
        phone: form.phone,
        email,
        age,
        gender: form.gender,
        plan: form.plan,
        fitness_goal: form.goal.trim() || null,
      }),
    })

    const data = await response.json()

    if (!response.ok) {
      throw new Error(
        data.detail || 'Registration failed. Please try again.'
      )
    }

    setMemberId(data.member_id)
    setForm(emptyForm)
    setError('')

  } catch (err) {
    if (err instanceof TypeError) {
      setError('Cannot connect to the server. Please check whether the backend is running.')
    } else {
      setError(
        err instanceof Error
          ? err.message
          : 'Something went wrong. Please try again.'
      )
    }
  } finally {
    setSubmitting(false)
  }
}


  if (import.meta.env.DEV && hash === '#owner') return <OwnerDashboard />

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen overflow-x-clip bg-[#080808] text-white">
        {/* NAVIGATION */}
        <nav className="fixed top-0 z-50 w-full border-b border-white/10 bg-black/90 backdrop-blur-xl">
          <div className="container flex h-[82px] items-center justify-between">
            <a href="#home" onClick={() => setMenuOpen(false)} className="flex items-center gap-2">
              <span className="flex h-10 w-10 items-center justify-center bg-[#e52b22]"><Dumbbell size={23} /></span>
              <span>
                <span className="block text-2xl font-black tracking-tight">GYM<span className="text-[#ef382c]">TYM</span></span>
                <span className="block text-[8px] tracking-[4px] text-gray-500">FITNESS REDEFINED</span>
              </span>
            </a>
            <div className="hidden items-center gap-7 lg:flex">
              {navLinks.map(([label, href]) => <a key={href} href={href} className="nav-link">{label}</a>)}
              <a href="#register" className="primary-btn">JOIN NOW <ArrowRight size={15} /></a>
            </div>
            <button type="button" className="p-2 lg:hidden" onClick={() => setMenuOpen(open => !open)} aria-label="Toggle navigation" aria-expanded={menuOpen}>
              {menuOpen ? <X /> : <Menu />}
            </button>
          </div>
          <AnimatePresence>
            {menuOpen && (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden bg-[#111] lg:hidden">
                <div className="flex flex-col gap-6 border-t border-white/10 p-8">
                  {[...navLinks, ['JOIN NOW', '#register']].map(([label, href]) => (
                    <a key={label} href={href} onClick={() => setMenuOpen(false)} className="nav-link">{label}</a>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </nav>

        {/* HERO */}
        <section id="home" className="relative flex min-h-[750px] items-center overflow-hidden pt-24">
          <div className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: "linear-gradient(90deg, #080808 0%, #080808e8 42%, #08080855 100%), url('https://images.unsplash.com/photo-1534438327276-14e5300c3a48?auto=format&fit=crop&w=2000&q=90')" }} />
          <div className="hex-pattern absolute inset-0 opacity-30" />
          <div className="container relative z-10 grid items-center gap-12 py-24 md:grid-cols-2">
            <motion.div initial={{ opacity: 0, x: -40 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.8 }}>
              <div className="section-label mb-7">WELCOME TO THE NEXT LEVEL</div>
              <h1 className="heading text-6xl md:text-[90px]">BUILD YOUR<br /><span className="red-text">LIMITS.</span><br />BREAK THEM.</h1>
              <p className="mt-8 max-w-lg text-sm leading-8 text-gray-400">Your transformation starts here. Train harder, become stronger and discover what your body is truly capable of.</p>
              <div className="mt-10 flex flex-wrap gap-4">
                <a href="#plans" className="primary-btn">EXPLORE MEMBERSHIP <ArrowRight size={16} /></a>
                <a href="#about" className="outline-btn">DISCOVER MORE</a>
              </div>
              <div className="mt-16 flex flex-wrap gap-10 border-t border-white/10 pt-8">
                {[['100%', 'DEDICATION'], ['24/7', 'YOUR MINDSET'], ['01', 'YOUR JOURNEY']].map(([value, label]) => (
                  <div key={label}>
                    <div className="text-3xl font-black">{value}</div>
                    <div className="mt-1 text-[10px] tracking-widest text-gray-500">{label}</div>
                  </div>
                ))}
              </div>
            </motion.div>
            <div className="hidden text-right md:block">
              <p className="font-['Barlow_Condensed'] text-7xl font-black italic leading-none">NO<br /><span className="text-red-500">EXCUSES.</span></p>
              <p className="mt-5 text-xs tracking-[5px] text-gray-400">ONLY RESULTS.</p>
            </div>
          </div>
        </section>

        {/* ABOUT */}
        <section id="about" className="scroll-mt-20 py-28">
          <Reveal className="container grid items-center gap-16 md:grid-cols-2">
            <div className="relative">
              <img src="https://images.unsplash.com/photo-1534258936925-c58bed479fcb?auto=format&fit=crop&w=1000&q=85" alt="Gym training" className="h-[480px] w-full object-cover" />
              <div className="absolute bottom-5 left-5 bg-red-600 px-6 py-5">
                <div className="text-4xl font-black">GYMTYM</div>
                <div className="text-[9px] tracking-widest">YOUR FITNESS DESTINATION</div>
              </div>
            </div>
            <div>
              <div className="section-label mb-6">WHO WE ARE</div>
              <h2 className="heading">MORE THAN<br /><span className="red-text">JUST A GYM.</span></h2>
              <p className="mt-8 text-sm leading-8 text-gray-400">GymTym is built around one simple belief: consistency creates transformation. We bring together a motivating environment, quality equipment and a community that pushes you forward.</p>
              <div className="my-8 space-y-5">
                {['A motivating training environment', 'Equipment for every fitness level', 'A community built around progress'].map(item => (
                  <div key={item} className="flex items-center gap-3 text-sm text-gray-300"><CheckCircle2 size={19} className="text-red-500" />{item}</div>
                ))}
              </div>
              <a href="#services" className="primary-btn">EXPLORE MORE <ArrowRight size={15} /></a>
            </div>
          </Reveal>
        </section>

        {/* SERVICES */}
        <section id="services" className="spaced-section scroll-mt-20 bg-[#101010] py-28">
          <div className="container">
            <Title label="WHAT WE OFFER" lead="TRAIN WITH" accent="PURPOSE." />
            <Reveal group className="grid gap-6 md:grid-cols-3">
              {services.map(({ icon: Icon, title, desc }) => (
                <motion.div key={title} variants={reveal} whileHover={lift} className="service-card border border-white/10 bg-zinc-900/70 p-8 transition-colors hover:border-red-500/60">
                  <Icon size={34} className="mb-8 text-red-500" />
                  <h3 className="font-['Barlow_Condensed'] text-3xl font-bold uppercase">{title}</h3>
                  <p className="mt-5 text-sm leading-7 text-gray-500">{desc}</p>
                  <a href="#plans" className="mt-8 inline-flex items-center gap-2 text-xs font-bold tracking-widest hover:text-red-500">LEARN MORE <ChevronRight size={16} /></a>
                </motion.div>
              ))}
            </Reveal>
          </div>
        </section>

        {/* MEMBERSHIP */}
        <section id="plans" className="spaced-section scroll-mt-20 py-28">
          <div className="container">
            <Title label="MEMBERSHIP PLANS" lead="INVEST IN" accent="YOURSELF." />
            <Reveal group className="grid gap-7 md:grid-cols-3">
              {plans.map(plan => (
                <motion.div key={plan.name} variants={reveal} whileHover={lift} className={`plan-card relative flex flex-col border p-9 ${plan.popular ? 'border-red-500 bg-[#171010] shadow-[0_0_40px_#e52b2215]' : 'border-white/10 bg-[#101010]'}`}>
                  {plan.popular && <div className="absolute -top-4 left-1/2 -translate-x-1/2 whitespace-nowrap bg-red-600 px-5 py-2 text-[10px] font-black tracking-widest">MOST POPULAR</div>}
                  <div className="section-label">{plan.name} PLAN</div>
                  <div className="mt-7 text-5xl font-black"><span className="text-2xl text-red-500">₹</span>{plan.price}</div>
                  <p className="mt-3 text-xs uppercase tracking-widest text-gray-500">{plan.duration}</p>
                  <ul className="my-9 flex-1 space-y-5 border-t border-white/10 pt-9">
                    {plan.features.map(f => <li key={f} className="flex gap-3 text-sm text-gray-400"><CheckCircle2 size={17} className="shrink-0 text-red-500" />{f}</li>)}
                  </ul>
                  <a href="#register" onClick={() => choosePlan(plan.name)} className={`${plan.popular ? 'primary-btn' : 'outline-btn'} w-full justify-center`}>CHOOSE PLAN <ArrowRight size={15} /></a>
                </motion.div>
              ))}
            </Reveal>
            <p className="mt-8 text-center text-xs text-gray-600">Illustrative plans and prices. Final plans will be configured by the gym owner.</p>
          </div>
        </section>

        {/* REGISTRATION */}
        <section id="register" className="registration-section relative scroll-mt-20 bg-[#101010] py-28">
          <div className="hex-pattern pointer-events-none absolute inset-0 opacity-20" />
          <div className="container relative z-10">
            <Title label="BECOME A MEMBER" lead="START YOUR" accent="JOURNEY." />
            <div className="mx-auto max-w-3xl border border-white/10 bg-[#151515] p-7 md:p-12">
              {memberId ? (
                <motion.div role="status" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="text-center">
                  <CheckCircle2 size={56} className="mx-auto mb-6 text-red-500" />
                  <h3 className="font-['Barlow_Condensed'] text-4xl font-black uppercase">Registration successful!</h3>
                  <p className="mt-6 text-xs tracking-widest text-gray-500">YOUR MEMBER ID</p>
                  <p className="my-3 text-3xl font-black text-red-500">{memberId}</p>
                  <p className="mb-8 text-sm text-gray-400">Keep this ID. Your membership is pending until the gym confirms your details and payment.</p>
                  <button type="button" onClick={() => setMemberId('')} className="primary-btn">REGISTER ANOTHER MEMBER</button>
                </motion.div>
              ) : (
                <form onSubmit={handleRegistration} className="space-y-6">
                  <p className="text-xs text-gray-500">Fields marked with * are required.</p>
                  <div className="grid gap-6 md:grid-cols-2">
                    <Field label="FULL NAME *"><input required minLength={2} autoComplete="name" value={form.name} onChange={e => update('name', e.target.value)} className={inputClass} /></Field>
                    <Field label="PHONE NUMBER *">
                      <input type="tel" required inputMode="numeric" autoComplete="tel-national" pattern="[6-9][0-9]{9}" title="10-digit Indian mobile number" value={form.phone}
                        onChange={e => {
                          const digits = e.target.value.replace(/\D/g, '')
                          update('phone', (digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits).slice(0, 10))
                        }} className={inputClass} />
                    </Field>
                   
<Field label="EMAIL ADDRESS *">
  <input
    type="email"
    required
    autoComplete="email"
    value={form.email}
    onChange={e => update('email', e.target.value)}
    className={inputClass}
  />
</Field>

                    <Field label="AGE *"><input type="number" required min={16} max={100} value={form.age} onChange={e => update('age', e.target.value)} className={inputClass} /></Field>
                    <Field label="GENDER *">
                      <select required value={form.gender} onChange={e => update('gender', e.target.value)} className={inputClass}>
                        <option value="">Select gender</option><option>Male</option><option>Female</option><option>Other</option><option>Prefer not to say</option>
                      </select>
                    </Field>
                    <Field label="MEMBERSHIP PLAN *">
                      <select required value={form.plan} onChange={e => update('plan', e.target.value as PlanName)} className={inputClass}>
                        {plans.map(p => <option key={p.name} value={p.name}>{p.name} - ₹{p.price} / {p.duration}</option>)}
                      </select>
                    </Field>
                  </div>
                  <Field label="FITNESS GOAL"><textarea rows={4} value={form.goal} onChange={e => update('goal', e.target.value)} className={`${inputClass} resize-none`} /></Field>
                  {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
                  
<button
  type="submit"
  disabled={submitting}
  className="registration-submit primary-btn w-full justify-center py-5 disabled:cursor-not-allowed disabled:opacity-60"
>
  {submitting ? 'SUBMITTING...' : 'SUBMIT REGISTRATION'}
  {!submitting && <ArrowRight size={17} />}
</button>

                </form>
              )}
            </div>
          </div>
        </section>

        {/* CALL TO ACTION */}
        <section className="relative bg-[#a91d18] py-32">
          <div className="hex-pattern pointer-events-none absolute inset-0 opacity-20" />
          <Reveal className="container relative z-10 flex flex-col items-center justify-between gap-10 md:flex-row">
            <div>
              <div className="mb-4 text-xs font-bold tracking-[4px] text-white/70">YOUR TRANSFORMATION STARTS NOW</div>
              <h2 className="heading max-w-2xl">READY TO CHANGE YOURSELF?</h2>
            </div>
            <motion.a whileHover={{ scale: 1.04 }} href="#register" className="flex shrink-0 items-center gap-3 bg-black px-8 py-5 text-xs font-black tracking-widest hover:bg-white hover:text-black">GET STARTED <ArrowRight size={18} /></motion.a>
          </Reveal>
        </section>

        {/* CONTACT */}
   
        {/* CONTACT */}
        <section
          id="contact"
          className="scroll-mt-20 bg-[#0d0d0d] py-36 md:py-44"
        >
          <Reveal className="container grid items-center gap-20 md:grid-cols-2 md:gap-24">

            {/* LEFT SIDE */}
            <div className="py-6">
              <div className="section-label mb-7">GET IN TOUCH</div>

              <h2 className="heading text-5xl md:text-7xl">
                LET’S GET<br />
                <span className="red-text">STARTED.</span>
              </h2>

              <p className="mt-9 max-w-lg text-base leading-9 text-gray-500">
                Have questions about memberships or training? Contact the gym
                and take your first step towards a stronger you.
              </p>

              <div className="mt-14 space-y-10">
                {[
                  { icon: Phone, label: 'PHONE', text: 'Contact gym owner' },
                  { icon: MapPin, label: 'LOCATION', text: 'Gym address to be configured' },
                  { icon: Clock, label: 'OPENING HOURS', text: 'Timings to be configured' }
                ].map(({ icon: Icon, label, text }) => (
                  <div key={label} className="flex items-center gap-6">
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center border border-red-500/30 bg-red-500/10">
                      <Icon size={23} className="text-red-500" />
                    </div>

                    <div>
                      <div className="text-[11px] font-bold tracking-[3px] text-gray-500">
                        {label}
                      </div>
                      <div className="mt-2 text-base text-gray-200">
                        {text}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* RIGHT SIDE */}
            <div className="contact-panel flex min-h-[480px] flex-col justify-center border border-white/10 bg-[#141414] p-9 md:p-14">
              <div className="mb-8 flex h-16 w-16 items-center justify-center bg-red-600">
                <Dumbbell size={30} />
              </div>

              <div className="section-label mb-5">YOUR NEXT CHAPTER</div>

              <h3 className="font-['Barlow_Condensed'] text-4xl font-black uppercase leading-tight md:text-5xl">
                TAKE THE<br />
                <span className="red-text">FIRST STEP.</span>
              </h3>

              <p className="mt-6 text-sm leading-8 text-gray-500">
                Join the GymTym community. Build consistency, improve your
                strength and work towards becoming your best self.
              </p>

              <div className="contact-actions mt-12 space-y-5">
                <a
                  href="#plans"
                  className="primary-btn w-full justify-center py-5"
                >
                  VIEW MEMBERSHIPS <ArrowRight size={17} />
                </a>

                <a
                  href="#home"
                  className="outline-btn w-full justify-center py-5"
                >
                  BACK TO TOP <ArrowRight size={17} />
                </a>
              </div>

              <div className="mt-12 border-t border-white/10 pt-7">
                <p className="text-[10px] tracking-[3px] text-gray-600">
                  GYMTYM FITNESS · FITNESS REDEFINED
                </p>
              </div>
            </div>

          </Reveal>
        </section>


        {/* FOOTER */}

        {/* FOOTER */}
        <footer className="border-t border-white/10 bg-black">
          <div className="container py-16 md:py-20">

            <div className="grid gap-12 md:grid-cols-3 md:items-center">

              <div className="text-center md:text-left">
                <div className="text-3xl font-black tracking-tight">
                  GYM<span className="text-red-500">TYM</span>
                </div>
                <p className="mt-3 text-[10px] tracking-[3px] text-gray-600">
                  FITNESS REDEFINED
                </p>
              </div>

              <div className="flex flex-wrap justify-center gap-x-8 gap-y-4">
                {navLinks.map(([label, href]) => (
                  <a
                    key={href}
                    href={href}
                    className="text-[10px] font-bold tracking-widest text-gray-500 transition hover:text-red-500"
                  >
                    {label}
                  </a>
                ))}
              </div>

              <div className="text-center md:text-right">
                <a
                  href="#home"
                  className="inline-flex items-center gap-3 border border-white/15 px-7 py-4 text-[10px] font-bold tracking-widest transition hover:border-red-500 hover:bg-red-600"
                >
                  BACK TO TOP <ArrowRight size={15} />
                </a>
              </div>

            </div>

            <div className="mt-16 border-t border-white/10 pt-8 text-center">
              <p className="text-[10px] tracking-[2px] text-gray-600">
                © {new Date().getFullYear()} GYMTYM. ALL RIGHTS RESERVED.
              </p>
            </div>

          </div>
        </footer>

      </div>
    </MotionConfig>
  )
}

export default App