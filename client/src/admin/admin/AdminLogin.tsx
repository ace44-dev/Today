
import { useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { LockKeyhole, Mail, LoaderCircle, Eye, EyeOff } from 'lucide-react';
import { loginAdmin } from '../../services/auth';

export default function AdminLogin() {
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      await loginAdmin(email.trim(), password);

      const from = location.state?.from?.pathname;

      navigate(
        from?.startsWith('/admin') && from !== '/admin/login'
          ? from
          : '/admin',
        { replace: true },
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Tizimga kirishda xatolik yuz berdi.',
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#f4f8f4] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-xl shadow-green-900/5 p-8 sm:p-10">
        <div className="flex justify-center mb-7">
          <div className="w-16 h-16 rounded-2xl bg-green-100 flex items-center justify-center">
            <LockKeyhole className="w-8 h-8 text-green-700" />
          </div>
        </div>

        <div className="text-center mb-8">
          <h1 className="text-2xl font-bold text-gray-900">
            Today Ta’lim
          </h1>
          <p className="text-sm text-gray-500 mt-2">
            Administrator paneliga kirish
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Email
            </label>

            <div className="relative">
              <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />

              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@example.com"
                autoComplete="username"
                required
                className="w-full pl-12 pr-4 py-3 rounded-xl border border-gray-200 outline-none focus:border-green-600 focus:ring-2 focus:ring-green-100"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Parol
            </label>

            <div className="relative">
              <LockKeyhole className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />

              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Parolingizni kiriting"
                autoComplete="current-password"
                required
                className="w-full pl-12 pr-12 py-3 rounded-xl border border-gray-200 outline-none focus:border-green-600 focus:ring-2 focus:ring-green-100"
              />

              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400"
                aria-label={showPassword ? 'Parolni yashirish' : 'Parolni ko‘rsatish'}
              >
                {showPassword ? (
                  <EyeOff className="w-5 h-5" />
                ) : (
                  <Eye className="w-5 h-5" />
                )}
              </button>
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-red-50 text-red-600 text-sm">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 py-3.5 rounded-xl bg-green-700 hover:bg-green-800 disabled:opacity-60 text-white font-semibold transition-colors"
          >
            {loading && (
              <LoaderCircle className="w-5 h-5 animate-spin" />
            )}
            {loading ? 'Tekshirilmoqda...' : 'Tizimga kirish'}
          </button>
        </form>

        <p className="text-center text-xs text-gray-400 mt-8">
          Today Ta’lim Markazi © 2026
        </p>
      </div>
    </main>
  );
}
