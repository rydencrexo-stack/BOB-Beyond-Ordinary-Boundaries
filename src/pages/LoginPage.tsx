// src/pages/LoginPage.tsx
import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { AlertCircle, ArrowRight, FileText, Lock, Search, ShieldCheck } from 'lucide-react';
import { BrandLogo } from '../components/common/BrandLogo.tsx';
import { useAuth } from '../contexts/AuthContext.tsx';

export function LoginPage() {
  const { firebaseUser, session, loading, error, signIn } = useAuth();
  const [submitting, setSubmitting] = useState(false);

  if (firebaseUser && session) {
    return <Navigate to="/" replace />;
  }

  const handleSignIn = async () => {
    setSubmitting(true);
    try {
      await signIn();
    } catch {
      // error is displayed from AuthContext
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#08090d] text-[#f8fafc] flex flex-col lg:flex-row">
      {/* Left: Editorial Brand Column */}
      <div className="lg:w-[54%] border-b lg:border-b-0 lg:border-r border-[#232531] bg-[#0b0c11] p-8 md:p-14 lg:p-20 flex flex-col justify-between">
        <div className="flex items-center gap-3">
          <BrandLogo size={34} />
          <div>
            <div className="text-sm font-display font-bold tracking-[0.08em] text-[#f8fafc]">
              BOB
            </div>
            <div className="text-xs text-[#858797]">Beyond Ordinary Boundaries</div>
          </div>
        </div>

        <div className="py-12 lg:py-0 max-w-xl">
          <h1
            className="font-display text-3xl md:text-[42px] font-semibold tracking-[-0.03em] text-[#f8fafc] leading-[1.12]"
            style={{ textWrap: 'balance' }}
          >
            Structured human and vehicle records, built for authorized teams.
          </h1>
          <p className="mt-5 text-[15px] text-[#c8cbd8] leading-relaxed">
            A disciplined workspace to manually record, organize, search, and export complete PDF
            dossiers across human and vehicle registries with strict workspace isolation.
          </p>

          <div className="mt-10 grid grid-cols-1 sm:grid-cols-3 gap-6 pt-8 border-t border-[#232531]">
            <div>
              <ShieldCheck className="w-4 h-4 text-[#ff3355] mb-2.5" strokeWidth={1.85} />
              <div className="text-sm font-medium text-[#f8fafc]">Workspace isolation</div>
              <p className="mt-1 text-xs text-[#858797] leading-relaxed">
                Records and photographs remain private to authorized workspace members.
              </p>
            </div>
            <div>
              <Search className="w-4 h-4 text-[#ff3355] mb-2.5" strokeWidth={1.85} />
              <div className="text-sm font-medium text-[#f8fafc]">Combined search</div>
              <p className="mt-1 text-xs text-[#858797] leading-relaxed">
                Database-level querying and filtering across both registries.
              </p>
            </div>
            <div>
              <FileText className="w-4 h-4 text-[#ff3355] mb-2.5" strokeWidth={1.85} />
              <div className="text-sm font-medium text-[#f8fafc]">PDF dossiers</div>
              <p className="mt-1 text-xs text-[#858797] leading-relaxed">
                Preview and export structured, multi-page reports with photographs.
              </p>
            </div>
          </div>
        </div>

        <div className="text-xs text-[#858797]">
          Authorized access only · Manual data entry · No automated scraping
        </div>
      </div>

      {/* Right: Sign In Column */}
      <div className="lg:w-[46%] flex items-center justify-center p-8 md:p-14">
        <div className="w-full max-w-sm glass-panel rounded-2xl p-8">
          <div className="flex items-center gap-2 text-xs text-[#858797] mb-3">
            <Lock className="w-3.5 h-3.5 text-[#ff3355]" />
            <span>Authenticated Session Required</span>
          </div>
          <h2 className="font-display text-xl font-semibold tracking-tight text-[#f8fafc]">
            Sign in to BOB
          </h2>
          <p className="mt-2 text-sm text-[#c8cbd8] leading-relaxed">
            Continue with your authorized account to access your organization’s database workspace.
          </p>

          {error && (
            <div className="mt-5 p-3 rounded-lg border border-[#e11d48]/40 bg-[#2a1219] text-xs text-[#fda4af] flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="mt-7 space-y-3">
            <button
              type="button"
              onClick={handleSignIn}
              disabled={submitting || loading}
              className="bob-btn-primary w-full !py-2.5 !text-sm"
            >
              <span>{submitting || loading ? 'Signing in...' : 'Continue with Google'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <p className="mt-6 text-xs text-[#858797] leading-relaxed border-t border-[#232531] pt-5">
            First-time users automatically receive a private workspace with Owner permissions.
            Additional investigators, analysts, and viewers can be assigned in Settings.
          </p>
        </div>
      </div>
    </div>
  );
}
