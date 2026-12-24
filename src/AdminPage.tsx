
import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowRight,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  ShieldCheck,
  Dumbbell,
} from 'lucide-react'

const API = (import.meta.env.VITE_API_URL || 'http://localhost:8000').replace(/\/$/, '')

export default function AdminPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    fetch(`${API}/api/owner/me`, { credentials: 'include' })
      .then(response => { if (response.ok) window.location.replace('/owner') })
      .catch(() => undefined)
  }, [])

  const handleLogin = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setError('')

    if (!email.trim() || !password) {
      setError('Please enter your email and password.')
      return
    }

    setLoading(true)

    try {
      const response = await fetch(`${API}/api/owner/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email: email.trim(), password }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.detail || 'Unable to sign in.')
      window.location.assign('/owner')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to connect. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#080808] text-white flex items-center justify-center px-5 py-16">

      {/* Background effects */}
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              'linear-gradient(rgba(255,255,255,0.12) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.12) 1px, transparent 1px)',
            backgroundSize: '55px 55px',
          }}
        />
        <div className="absolute w-[500px] h-[500px] bg-red-600/10 blur-[150px] rounded-full top-[-180px] left-[-150px]" />
        <div className="absolute w-[450px] h-[450px] bg-red-700/10 blur-[150px] rounded-full bottom-[-180px] right-[-120px]" />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, ease: 'easeOut' }}
        className="relative w-full max-w-[1050px] grid lg:grid-cols-2 overflow-hidden rounded-3xl border border-white/10 bg-[#101010]/95 shadow-[0_30px_100px_rgba(0,0,0,0.65)]"
      >

        {/* Left section */}
        <div className="relative hidden lg:flex flex-col justify-between p-12 bg-gradient-to-br from-[#1a1a1a] via-[#111] to-[#080808] border-r border-white/10 overflow-hidden">

          <div className="absolute inset-0 opacity-[0.06]"
            style={{
              backgroundImage: 'radial-gradient(circle, white 1px, transparent 1px)',
              backgroundSize: '22px 22px',
            }}
          />

          <div className="relative z-10">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-red-600 flex items-center justify-center">
                <Dumbbell size={23} />
              </div>
              <span className="text-2xl font-black tracking-tight">
                GYM<span className="text-red-600">TYM</span>
              </span>
            </div>
          </div>

          <div className="relative z-10 py-16">
            <p className="text-red-500 uppercase tracking-[0.35em] text-xs font-bold mb-5">
              Management Portal
            </p>

            <h1 className="text-5xl xl:text-6xl font-black leading-[1.08] tracking-tight">
              CONTROL
              <br />
              YOUR
              <br />
              <span className="text-red-600">GYM.</span>
            </h1>

            <p className="text-gray-400 mt-7 max-w-sm leading-7">
              Your command centre for memberships, payments and everything
              that keeps your fitness business moving.
            </p>
          </div>

          <div className="relative z-10 flex items-center gap-3 text-sm text-gray-500">
            <ShieldCheck size={18} className="text-red-500" />
            Secure Owner Access
          </div>
        </div>

        {/* Right section */}
        <div className="p-7 sm:p-12 lg:p-14 flex flex-col justify-center">

          <div className="lg:hidden flex items-center gap-3 mb-12">
            <div className="w-10 h-10 rounded-xl bg-red-600 flex items-center justify-center">
              <Dumbbell size={21} />
            </div>
            <span className="text-2xl font-black">
              GYM<span className="text-red-600">TYM</span>
            </span>
          </div>

          <div className="mb-9">
            <div className="w-12 h-12 rounded-2xl bg-red-600/10 border border-red-600/20 flex items-center justify-center mb-6">
              <LockKeyhole size={23} className="text-red-500" />
            </div>

            <p className="text-red-500 text-xs uppercase tracking-[0.3em] font-bold mb-3">
              Owner Authentication
            </p>

            <h2 className="text-3xl sm:text-4xl font-black tracking-tight">
              Welcome Back.
            </h2>

            <p className="text-gray-500 text-sm mt-3">
              Sign in to access your management dashboard.
            </p>
          </div>

          <form onSubmit={handleLogin} className="space-y-6">

            {/* Email */}
            <div>
              <label className="block text-sm text-gray-300 mb-2 font-medium">
                Email Address
              </label>

              <div className="relative">
                <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500" size={19} />

                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="owner@gymtym.com"
                  autoComplete="username"
                  className="w-full h-14 pl-12 pr-4 rounded-xl bg-[#181818] border border-white/10 outline-none text-white placeholder:text-gray-600 focus:border-red-600 focus:ring-1 focus:ring-red-600/40 transition-all"
                />
              </div>
            </div>

            {/* Password */}
            <div>
              <label className="block text-sm text-gray-300 mb-2 font-medium">
                Password
              </label>

              <div className="relative">
                <LockKeyhole className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500" size={19} />

                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  className="w-full h-14 pl-12 pr-12 rounded-xl bg-[#181818] border border-white/10 outline-none text-white placeholder:text-gray-600 focus:border-red-600 focus:ring-1 focus:ring-red-600/40 transition-all"
                />

                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-500 hover:text-white transition-colors"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
                </button>
              </div>
            </div>

            <AnimatePresence>
              {error && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="text-sm text-red-400 bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-3"
                >
                  {error}
                </motion.div>
              )}
            </AnimatePresence>

            <motion.button
              whileHover={{ scale: 1.015 }}
              whileTap={{ scale: 0.98 }}
              disabled={loading}
              type="submit"
              className="w-full h-14 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white font-bold tracking-wide flex items-center justify-center gap-3 transition-colors shadow-lg shadow-red-950/30"
            >
              {loading ? 'PLEASE WAIT...' : 'SIGN IN'}
              {!loading && <ArrowRight size={19} />}
            </motion.button>

          </form>

          <div className="mt-9 pt-7 border-t border-white/10 flex items-center justify-between text-xs text-gray-600">
            <span>© 2026 GYMTYM</span>
            <span className="flex items-center gap-2">
              <ShieldCheck size={15} className="text-red-500" />
              Owner Portal
            </span>
          </div>

        </div>
      </motion.div>
    </main>
  )
}
