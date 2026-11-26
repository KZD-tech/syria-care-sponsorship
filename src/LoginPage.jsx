import { useState } from 'react';
import { LogIn, Mail, Lock, Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { login, resetPassword } from './auth';

const COPY = {
  staff: { subtitle: 'Sistem Pengurusan Tajaan Anak Yatim', intro: 'Sila masukkan emel dan kata laluan anda.', placeholder: 'admin@syriacare.org', foot: 'Belum mempunyai akaun? Hubungi admin Syria Care untuk jemputan.' },
  sponsor: { subtitle: 'Portal Penaja', intro: 'Log masuk untuk melihat anak tajaan, laporan perkembangan dan sejarah transaksi anda.', placeholder: 'emel@anda.com', foot: 'Belum menerima jemputan? Hubungi Syria Care dan kami akan hantar pautan ke emel anda.' },
};

export default function LoginPage({ variant = 'staff' }) {
  const copy = COPY[variant] || COPY.staff;
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    const result = await login(email, password);
    if (!result.success) setError(result.error);
    setLoading(false);
  };

  const forgot = async () => {
    setError(''); setNotice('');
    if (!email.trim()) { setError('Masukkan emel anda dahulu, kemudian tekan "Lupa kata laluan".'); return; }
    const result = await resetPassword(email);
    // The same message is shown whether or not the email exists, so the form cannot be used to discover accounts.
    if (result.success) setNotice('Jika emel itu berdaftar, pautan untuk menetapkan kata laluan telah dihantar.');
    else setError(result.error);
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
          <p className="mt-1 text-sm text-teal-100">{copy.subtitle}</p>
        </div>

        {/* Login Card */}
        <div className="bg-white rounded-2xl shadow-2xl p-6 sm:p-8">
          <h2 className="text-xl font-bold text-slate-800 mb-1">Log Masuk</h2>
          <p className="text-sm text-slate-500 mb-6">{copy.intro}</p>

          {error && (
            <div className="mb-4 rounded-lg bg-rose-50 border border-rose-200 p-3 text-sm text-rose-700">
              {error}
            </div>
          )}

          {notice && <div role="status" className="mb-4 rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-sm text-emerald-700">{notice}</div>}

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
                placeholder={copy.placeholder}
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

            <div className="text-right"><button type="button" onClick={forgot} className="text-xs font-semibold text-teal-700 hover:text-teal-900">Lupa kata laluan?</button></div>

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
            <p className="text-xs text-slate-400 text-center">{copy.foot}</p>
          </div>
        </div>

      </div>
    </div>
  );
}
