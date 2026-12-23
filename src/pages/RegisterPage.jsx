import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Helmet } from 'react-helmet-async';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import ThemeToggle from '@/components/ThemeToggle';
import LanguageSelector from '@/components/LanguageSelector';
import { useLanguage } from '@/contexts/LanguageContext';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/components/ui/use-toast';
import { Mail, Lock, User, Eye, EyeOff, AlertTriangle } from 'lucide-react';
import { supabase } from '@/lib/supabaseClient';
import PaymentMethodSelector from '@/components/PaymentMethodSelector';
import GoogleOAuthButton, { performGoogleOAuth } from '@/components/GoogleOAuthButton';
import {
  INVALID_EMAIL_ERROR_CODE,
  validateRegistrationEmail,
} from '@/lib/emailValidation';

export default function RegisterPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState(null);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [authMethod, setAuthMethod] = useState('email'); // 'email' or 'google'
  const { t } = useLanguage();
  const { login } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const planName = searchParams.get('plan');
  const planPrice = searchParams.get('price');
  const planDuration = searchParams.get('duration');
  const isPaymentMode = !!planName;

  // Use the custom logo.png file
  const logoUrl = "/logo.png";

  const showInvalidEmailToast = (validation) => {
    toast({
      title: `${validation.titleId || 'Email tidak sah'} / ${validation.titleEn || 'Invalid email'}`,
      description: (
        <div className="space-y-1.5 mt-1">
          <p className="font-medium">{validation.messageId}</p>
          <p className="text-xs opacity-90">{validation.messageEn}</p>
        </div>
      ),
      variant: 'destructive',
      duration: 8000,
    });
  };

  const handleEmailChange = (value) => {
    setEmail(value);
    const trimmed = String(value || '').trim();
    if (!trimmed) {
      setEmailError(null);
      return;
    }
    const atIndex = trimmed.indexOf('@');
    const domainPart = atIndex >= 0 ? trimmed.slice(atIndex + 1) : '';
    if (emailError || (atIndex > 0 && domainPart.includes('.') && !domainPart.endsWith('.'))) {
      const validation = validateRegistrationEmail(trimmed);
      setEmailError(validation.valid ? null : validation);
    }
  };

  const handleEmailBlur = () => {
    const trimmed = String(email || '').trim();
    if (!trimmed) {
      setEmailError(null);
      return;
    }
    const validation = validateRegistrationEmail(trimmed);
    setEmailError(validation.valid ? null : validation);
  };

  const handleFormSubmit = (e) => {
    e.preventDefault();

    if (!name || !email || !password) {
      toast({ title: t('error'), description: t('allFieldsRequired'), variant: 'destructive' });
      return;
    }

    const emailValidation = validateRegistrationEmail(email);
    if (!emailValidation.valid) {
      setEmailError(emailValidation);
      showInvalidEmailToast(emailValidation);
      return;
    }

    setEmailError(null);
    setAuthMethod('email');
    if (isPaymentMode) {
      setIsPaymentModalOpen(true);
    } else {
      processRegistration();
    }
  };

  const handleGoogleClick = async () => {
    if (isPaymentMode) {
      setAuthMethod('google');
      setIsPaymentModalOpen(true);
    } else {
      await performGoogleOAuth({ t, toast, mode: 'signup' });
    }
  };

  const processRegistration = async (paymentMethodCode = null) => {
    const emailValidation = validateRegistrationEmail(email);
    if (!emailValidation.valid) {
      setEmailError(emailValidation);
      showInvalidEmailToast(emailValidation);
      return;
    }

    setEmailError(null);
    setIsLoading(true);
    try {
      const normalizedEmail = emailValidation.normalizedEmail;
      if (isPaymentMode) {
        // Payment Flow: register via auth-register directly for consistency
        let user;
        const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
        const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

        const registrationResponse = await fetch(`${supabaseUrl}/functions/v1/auth-register`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${supabaseAnonKey}`,
            'apikey': supabaseAnonKey
          },
          body: JSON.stringify({
            name,
            email: normalizedEmail,
            password,
            role: 'owner',
            skipTrial: true,
            isPriceCardRegistration: true,
            planDuration: planDuration ? parseInt(planDuration, 10) : 1
          })
        });

        let registrationData = {};
        try {
          registrationData = await registrationResponse.json();
        } catch (e) {
          registrationData = {};
        }

        if (!registrationResponse.ok) {
          if (registrationData.code === INVALID_EMAIL_ERROR_CODE) {
            const serverValidation = {
              valid: false,
              titleId: registrationData.titleId || 'Email tidak sah',
              titleEn: registrationData.titleEn || 'Invalid email',
              messageId: registrationData.errorId || registrationData.error,
              messageEn: registrationData.errorEn || registrationData.error,
            };
            setEmailError(serverValidation);
            showInvalidEmailToast(serverValidation);
            return;
          }
          // Handle already registered: try login
          const msg = registrationData.error || registrationData.message || '';
          if (msg.toLowerCase().includes('already')) {
            const loginResult = await login(normalizedEmail, password);
            if (loginResult.success && loginResult.user) {
              user = loginResult.user;
            } else {
              throw new Error(t('emailAlreadyRegistered'));
            }
          } else {
            throw new Error(msg || t('registrationFailed'));
          }
        } else {
          if (registrationData.user && registrationData.user.id) {
            user = registrationData.user;
          } else if (registrationData.userId) {
            user = { id: registrationData.userId, email: normalizedEmail, name, role: 'owner' };
          } else {
            throw new Error('Registration succeeded but user data is invalid. Please try logging in.');
          }
        }

        // Call Payment Gateway
        const paymentResponse = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/duitku-payment-request`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            paymentAmount: parseInt(planPrice, 10),
            productDetails: planName,
            customerVaName: name,
            email: normalizedEmail,
            userId: user.id,
            // Gunakan metode yang dipilih user. Jika tidak ada (seharusnya tidak terjadi
            // karena user memilih dari PaymentMethodSelector), biarkan kosong agar
            // edge function yang memutuskan fallback.
            paymentMethod: paymentMethodCode || undefined,
            isRegistration: true
          })
        });

        const paymentData = await paymentResponse.json();
        if (!paymentResponse.ok) throw new Error(paymentData.error || t('paymentRequestFailed'));

        if (paymentData.paymentUrl) {
          // Save pending registration data for callback
          const duration = planDuration ? parseInt(planDuration, 10) : 1;
          console.log('Saving pending registration with duration:', duration);

          localStorage.setItem('pendingRegistration', JSON.stringify({
            name,
            email: normalizedEmail,
            password,
            planDuration: duration,
            merchantOrderId: paymentData.merchantOrderId,
            useHPP: false, // Default
            role: 'owner'
          }));

          window.location.href = paymentData.paymentUrl;
        } else {
          const errorMessage = paymentData.Message || paymentData.statusMessage || t('paymentUrlNotReceived');
          throw new Error(`Payment Gateway Error: ${errorMessage}`);
        }

      } else {
        // Standard Trial Flow (MUST verify email)
        // IMPORTANT:
        // - Use Supabase Auth signUp (anon key) so Supabase sends confirmation email automatically.
        // - Then call auth-register ONLY to sync into public.users and create trial subscription.
        const siteUrl =
          (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
            ? window.location.origin
            : (import.meta.env.VITE_SITE_URL || window.location.origin);

        const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
          email: normalizedEmail,
          password,
          options: {
            data: {
              name,
              role: 'owner'
            },
            emailRedirectTo: `${siteUrl}/login?verified=true`
          }
        });

        if (signUpError) {
          throw new Error(signUpError.message || t('registrationFailed'));
        }

        const newAuthUserId = signUpData?.user?.id;
        if (!newAuthUserId) {
          throw new Error('Registration succeeded but user id is missing');
        }

        // Sync to public tables (trial dibuat server saat login pertama
        // setelah email diverifikasi, lihat ensureTrialSubscription)
        const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
        const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

        const syncRes = await fetch(`${supabaseUrl}/functions/v1/auth-register`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${supabaseAnonKey}`,
            'apikey': supabaseAnonKey
          },
          body: JSON.stringify({
            name,
            email: normalizedEmail,
            role: 'owner',
            userId: newAuthUserId,
            oauthProvider: 'email',
            isPriceCardRegistration: false
          })
        });

        const syncJson = await syncRes.clone().json().catch(() => ({}));
        if (!syncRes.ok) {
          if (syncJson.code === INVALID_EMAIL_ERROR_CODE) {
            const serverValidation = {
              valid: false,
              titleId: syncJson.titleId || 'Email tidak sah',
              titleEn: syncJson.titleEn || 'Invalid email',
              messageId: syncJson.errorId || syncJson.error,
              messageEn: syncJson.errorEn || syncJson.error,
            };
            setEmailError(serverValidation);
            showInvalidEmailToast(serverValidation);
            return;
          }
          throw new Error(syncJson.error || syncJson.message || `Failed to prepare account (${syncRes.status})`);
        }

        toast({
          title: t('verifyEmailRequired'),
          description: t('verifyEmailDesc'),
          duration: 6000
        });

        // Redirect to login screen with resend option
        setTimeout(() => {
          navigate('/login?verificationPending=true');
        }, 800);
      }
    } catch (error) {
      console.error('Registration error:', error);
      toast({
        title: t('error'),
        description: error.message || t('registrationFailedTryAgain'),
        variant: 'destructive'
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <>
      <Helmet>
        <title>{t('register')} - idCashier</title>
        <meta name="description" content={t('registerMetaDesc')} />
      </Helmet>

      <div className="min-h-screen gradient-bg flex flex-col">
        <header className="p-4 flex justify-between items-center">
          <LanguageSelector />
          <ThemeToggle />
        </header>

        <div className="flex-1 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="w-full max-w-md"
          >
            <div className="glass-effect rounded-2xl p-8 shadow-2xl">
              <div className="text-center mb-8">
                <motion.div
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ delay: 0.2, type: 'spring' }}
                  className="inline-block mb-4"
                >
                  <img src={logoUrl} alt="idCashier Logo" className="w-24 h-24" onError={(e) => {
                    // Fallback to a simple div with text if image fails to load
                    e.target.onerror = null;
                    e.target.style.display = 'none';
                    e.target.nextSibling.style.display = 'flex';
                  }} />
                  <div className="w-24 h-24 rounded-full bg-primary flex items-center justify-center text-white font-bold text-2xl mx-auto"
                    style={{ display: 'none' }}>
                    IC
                  </div>
                </motion.div>
                <h1 className="text-4xl font-bold text-white mb-2">idCashier</h1>
                <p className="text-white/80">{t('tagline')}</p>
              </div>

              {/* Google OAuth Button - Above email form */}
              <GoogleOAuthButton
                mode="signup"
                planName={planName}
                planPrice={planPrice}
                planDuration={planDuration}
                onClick={handleGoogleClick}
              />

              <div className="relative my-6">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-white/20"></div>
                </div>
                <div className="relative flex justify-center text-sm">
                  <span className="px-2 bg-transparent text-white/80">atau</span>
                </div>
              </div>

              <form onSubmit={handleFormSubmit} className="space-y-6">
                <div className="space-y-2">
                  <Label htmlFor="name" className="text-white">{t('name')}</Label>
                  <div className="relative">
                    <User className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-white/60" />
                    <Input
                      id="name"
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="pl-10 bg-white/10 border-white/20 text-white placeholder:text-white/50"
                      placeholder={t('namePlaceholder')}
                      required
                      disabled={isLoading}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="email" className="text-white">{t('email')}</Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-white/60" />
                    <Input
                      id="email"
                      type="email"
                      value={email}
                      onChange={(e) => handleEmailChange(e.target.value)}
                      onBlur={handleEmailBlur}
                      aria-invalid={!!emailError}
                      className={`pl-10 bg-white/10 text-white placeholder:text-white/50 ${
                        emailError
                          ? 'border-red-400 focus-visible:ring-red-400'
                          : 'border-white/20'
                      }`}
                      placeholder={t('emailPlaceholder')}
                      required
                      disabled={isLoading}
                    />
                  </div>
                  {emailError ? (
                    <div
                      role="alert"
                      className="rounded-lg border border-red-300/80 bg-red-950/75 p-3 text-xs text-red-50 shadow-sm"
                    >
                      <div className="flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 text-red-300 shrink-0 mt-0.5" />
                        <div className="space-y-1">
                          <p className="font-semibold text-red-200">
                            {emailError.titleId || 'Email tidak sah'} — {emailError.titleEn || 'Invalid email'}
                          </p>
                          <p className="leading-relaxed text-red-50/95">
                            {emailError.messageId}
                          </p>
                          <p className="leading-relaxed text-red-100/85 border-t border-red-300/25 pt-1">
                            {emailError.messageEn}
                          </p>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-white/70">
                      {t('allowedEmailProvidersHint')}
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="password" className="text-white">{t('password')}</Label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-white/60" />
                    <Input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="pl-10 pr-10 bg-white/10 border-white/20 text-white placeholder:text-white/50"
                      placeholder={t('passwordPlaceholder')}
                      required
                      minLength={6}
                      disabled={isLoading}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-white/60 hover:text-white transition-colors focus:outline-none"
                    >
                      {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                    </button>
                  </div>
                </div>

                <Button
                  type="submit"
                  className="w-full bg-white text-purple-600 hover:bg-white/90 font-semibold"
                  disabled={isLoading}
                >
                  {isLoading ? t('registering') : (isPaymentMode ? t('registerAndPay') : t('register'))}
                </Button>
              </form>

              <div className="mt-6 text-center">
                <p className="text-sm text-white/80">
                  {t('alreadyHaveAccount')}{' '}
                  <Link
                    to="/login"
                    className="text-white hover:text-white underline transition-colors"
                  >
                    {t('login')}
                  </Link>
                </p>
              </div>
            </div>
          </motion.div>
        </div>

        <PaymentMethodSelector
          isOpen={isPaymentModalOpen}
          onClose={setIsPaymentModalOpen}
          amount={planPrice}
          onSelect={(method) => {
            setIsPaymentModalOpen(false);
            if (authMethod === 'google') {
              performGoogleOAuth({
                planName,
                planPrice,
                planDuration,
                paymentMethod: method,
                t,
                toast,
                mode: 'signup'
              });
            } else {
              processRegistration(method);
            }
          }}
        />

        <footer className="p-6 text-center text-white/80 space-y-2">
          <p className="text-sm">
            <span className="font-semibold">{t('address')}:</span> {t('footerAddress')}
          </p>
          <p className="text-sm">
            <span className="font-semibold">{t('contact')}:</span> {t('footerContact')}
          </p>
        </footer>
      </div>
    </>
  );
}
