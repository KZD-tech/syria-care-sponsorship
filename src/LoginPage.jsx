import { useState } from 'react';
import { LogIn, Mail, Lock, Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { login } from './auth';

export const DEMO_AUTH_MESSAGE = 'Login prototaip dimatikan. Gunakan Supabase Auth.';

export default function LoginPage({ sponsors = [] }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    const result = login();
    setError(result.error);
    setLoading(false);
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-[#135d6f] to-[#1c7487] p-4">
      <div className="w-full max-w-md">
        {/* Logo / Header */}
        <div className="text-center mb-8">
          <div className="inline-grid h-16 w-16 place-items-center rounded-2xl bg-white/10 backdrop-blur-sm mb-4">
            <ShieldCheck size={32} className="text-white" />
          </div>
          <h1 className="text-2xl font-bold text-white">Syria Care</h1>
          <p className="mt-1 text-sm text-teal-100">Sistem Pengurusan Tajaan Anak Yatim</p>
        </div>

        {/* Login Card */}
        <div className="bg-white rounded-2xl shadow-2xl p-6 sm:p-8">
          <h2 className="text-xl font-bold text-slate-800 mb-1">Log Masuk</h2>
          <p className="text-sm text-slate-500 mb-6">Sila masukkan emel dan kata laluan anda.</p>

          {error && (
            <div className="mb-4 rounded-lg bg-rose-50 border border-rose-200 p-3 text-sm text-rose-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                <Mail size={14} className="inline mr-1.5" />
                Emel
              </label>
              <input
                type="email"
                required
                className="input w-full"
                placeholder="admin@syriacare.org"
                value={email}
                onChange={e => setEmail(e.target.value)}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                <Lock size={14} className="inline mr-1.5" />
                Kata Laluan
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  className="input w-full pr-10"
                  placeholder="••••••••"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="btn btn-primary w-full !py-3 text-sm font-semibold"
            >
              {loading ? (
                <span className="flex items-center justify-center gap-2">
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  Memproses...
                </span>
              ) : (
                <span className="flex items-center justify-center gap-2">
                  <LogIn size={16} />
                  Log Masuk
                </span>
              )}
            </button>
          </form>

          <div className="mt-6 pt-6 border-t border-slate-100">
            <p className="text-xs text-slate-400 text-center">
              Untuk penaja: Emel = emel didaftarkan, Kata laluan = no. telefon (tanpa simbol)
            </p>
            <p className="text-xs text-slate-400 text-center mt-2">
              Hubungi admin jika terlupa kata laluan.
            </p>
          </div>
        </div>

        <div className="mt-4 rounded-xl bg-white/10 p-4 text-center">
          <p className="text-xs text-teal-100">Prototaip sahaja. Gunakan akaun ujian tempatan, bukan akaun sebenar.</p>
        </div>
      </div>
    </div>
  );
}
