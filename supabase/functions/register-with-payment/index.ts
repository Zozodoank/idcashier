// Setup type definitions for built-in Supabase Runtime APIs
import "jsr:@supabase/functions-js@2.5.0/edge-runtime.d.ts";
import { createClient } from '@supabase/supabase-js';
import { createHash } from "node:crypto";
import {
  buildInvalidEmailErrorPayload,
  hasVerifiedGoogleOAuthIdentity,
  normalizeEmail,
  validateRegistrationEmail,
} from '../_shared/emailValidation.ts';

// CORS headers for Supabase Edge Functions
const corsHeaders = {
  'Access-Control-Allow-Origin': 'https://idcashier.com',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-requested-with',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Max-Age': '86400', // Cache preflight for 24 hours
};

// Type definitions
interface UserData {
  name: string;
  email: string;
  phone: string;
  password: string;
  role?: string;
}

interface PaymentData {
  paymentAmount: number;
  productDetails: string;
  merchantOrderId: string;
  customerVaName: string;
  customerEmail: string;
  customerPhone: string;
  paymentMethod?: string;
}

interface DuitkuResponse {
  success: boolean;
  paymentUrl?: string;
  reference?: string;
  errorMessage?: string;
}

// Logger utility
const logger = {
  info: (message: string, data?: any) => {
    console.log(`[INFO] ${new Date().toISOString()} - ${message}`, data || '');
  },
  error: (message: string, error?: any) => {
    console.error(`[ERROR] ${new Date().toISOString()} - ${message}`, error || '');
  },
  warn: (message: string, data?: any) => {
    console.warn(`[WARN] ${new Date().toISOString()} - ${message}`, data || '');
  }
};

// Validation utilities
const validateUserData = (data: UserData): string[] => {
  const errors: string[] = [];

  if (!data.name || data.name.trim().length < 2) {
    errors.push('Name must be at least 2 characters long');
  }

  if (!data.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) {
    errors.push('Valid email is required');
  }

  if (!data.phone || !/^\+?[1-9]\d{1,14}$/.test(data.phone.replace(/\s/g, ''))) {
    errors.push('Valid phone number is required');
  }

  if (!data.password || data.password.length < 6) {
    errors.push('Password must be at least 6 characters long');
  }

  return errors;
};

const validatePaymentData = (data: PaymentData): string[] => {
  const errors: string[] = [];

  if (!data.paymentAmount || data.paymentAmount <= 0) {
    errors.push('Valid payment amount is required');
  }

  if (!data.productDetails || data.productDetails.trim().length === 0) {
    errors.push('Product details are required');
  }

  if (!data.merchantOrderId || data.merchantOrderId.trim().length === 0) {
    errors.push('Merchant order ID is required');
  }

  if (!data.customerVaName || data.customerVaName.trim().length === 0) {
    errors.push('Customer VA name is required');
  }

  if (!data.customerEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.customerEmail)) {
    errors.push('Valid customer email is required');
  }

  if (!data.customerPhone || !/^\+?[1-9]\d{1,14}$/.test(data.customerPhone.replace(/\s/g, ''))) {
    errors.push('Valid customer phone is required');
  }

  return errors;
};

// Duitku API integration
const createDuitkuPayment = async (paymentData: PaymentData): Promise<DuitkuResponse> => {
  try {
    // Resolve Duitku configuration from environment (sandbox or production)
    // Resolve Duitku configuration from environment (sandbox or production)
    // @ts-ignore: Deno is available at runtime
    const ENV = (Deno.env.get('DUITKU_ENVIRONMENT') || 'production').toLowerCase();

    // Use the main credentials configured in Supabase Secrets for the active environment
    // Note: We've set DUITKU_MERCHANT_CODE and DUITKU_API_KEY to the correct values (e.g. Sandbox credentials)
    // in the Supabase Dashboard, so we don't need separate variables here.
    // @ts-ignore: Deno is available at runtime
    const ACTIVE_MERCHANT = Deno.env.get('DUITKU_MERCHANT_CODE') || '';
    // @ts-ignore: Deno is available at runtime
    const ACTIVE_API_KEY = Deno.env.get('DUITKU_API_KEY') || '';

    // Production-only runtime (no sandbox)
    // Prefer env-based WebAPI URL so we can switch without editing code.
    // @ts-ignore: Deno is available at runtime
    const DUITKU_WEBAPI_BASE_URL = (Deno.env.get('DUITKU_WEBAPI_BASE_URL') || 'https://passport.duitku.com/webapi').replace(/\/$/, '');

    console.log(`Using Duitku Env: ${ENV} (${DUITKU_WEBAPI_BASE_URL}) for Merchant: ${ACTIVE_MERCHANT}`);

    const DUITKU_URL = `${DUITKU_WEBAPI_BASE_URL}/api/merchant/v2/inquiry`;

    // Prepare data for Duitku API
    const duitkuRequestData: any = {
      merchantCode: ACTIVE_MERCHANT,
      merchantOrderId: paymentData.merchantOrderId,
      paymentAmount: paymentData.paymentAmount,
      productDetails: paymentData.productDetails,
      customerVaName: paymentData.customerVaName,
      customerEmail: paymentData.customerEmail,
      customerPhone: paymentData.customerPhone,
      paymentMethod: paymentData.paymentMethod || 'ALL', // ALL = All payment methods
      // IMPORTANT:
      // Use the central callback handler so production callback processing is consistent.
      // @ts-ignore: Deno is available at runtime
      callbackUrl: `${Deno.env.get('SUPABASE_URL')}/functions/v1/duitku-callback`,
      // @ts-ignore: Deno is available at runtime
      returnUrl: `${Deno.env.get('FRONTEND_URL') || 'https://idcashier.com'}/registration-success`
    };

    // Generate signature
    // Duitku inquiry v2 signature (official): MD5(merchantCode + merchantOrderId + paymentAmount + apiKey)
    const signatureString = ACTIVE_MERCHANT + paymentData.merchantOrderId + paymentData.paymentAmount + ACTIVE_API_KEY;
    const signature = createHash('md5').update(signatureString).digest('hex');

    duitkuRequestData.signature = signature;

    logger.info('Sending payment request to Duitku', { url: DUITKU_URL, data: duitkuRequestData });

    // Make request to Duitku API
    const response = await fetch(DUITKU_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(duitkuRequestData),
    });

    const responseData = await response.json();

    if (!response.ok) {
      logger.error('Duitku API error response', { status: response.status, data: responseData });
      return {
        success: false,
        errorMessage: `Duitku API error: ${responseData.errorMessage || 'Unknown error'}`
      };
    }

    logger.info('Duitku payment created successfully', responseData);

    return {
      success: true,
      paymentUrl: responseData.paymentUrl,
      reference: responseData.reference
    };
  } catch (err: unknown) {
    const error = err as Error;
    logger.error('Error creating Duitku payment', error);
    return {
      success: false,
      errorMessage: `Failed to create payment: ${error.message || String(error)}`
    };
  }
};

// Database operations
const createSupabaseClient = () => {
  return createClient(
    // @ts-ignore: Deno is available at runtime
    Deno.env.get('SUPABASE_URL')!,
    // @ts-ignore: Deno is available at runtime
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  );
};

const createUserAndPaymentRecord = async (
  userData: UserData,
  paymentData: PaymentData,
  oauthProvider?: string,
  oauthUserId?: string
): Promise<{ success: boolean; userId?: string; paymentId?: string; error?: string }> => {
  const supabase = createSupabaseClient();

  try {
    // Normalize email for consistency
    const normalizedEmail = userData.email.trim().toLowerCase();
    
    // Check if this is an OAuth user
    const isOAuthUser = !!oauthProvider && !!oauthUserId;
    
    logger.info('Creating user account', {
      email: userData.email,
      isOAuthUser,
      oauthProvider,
      oauthUserId
    });

    let userId: string | null = null;

    // For OAuth users, check if user already exists in auth.users
    if (isOAuthUser) {
      try {
        // Try to find existing OAuth user by ID
        const { data: authUserData, error: idError } = await supabase.auth.admin.getUserById(oauthUserId);
        
        if (!idError && authUserData?.user) {
          userId = authUserData.user.id;
          logger.info('Found existing OAuth user', { userId });
          
          // IMPORTANT: Registration-with-payment is NOT ACTIVE until Duitku callback confirms payment.
          // So we must NOT mark payment_completed=true here.
          await supabase.auth.admin.updateUserById(userId, {
            email_confirm: true,
            user_metadata: {
              name: userData.name,
              phone: userData.phone,
              role: userData.role || 'owner',
              payment_completed: false,
              payment_pending: true,
              is_trial_user: false,
              oauth_provider: oauthProvider,
              oauth_user_id: oauthUserId
            }
          });
          logger.info('Updated OAuth user metadata for paid subscription');
        } else {
          logger.warn('OAuth user not found by ID, will create new user');
        }
      } catch (e: any) {
        logger.error('Error checking OAuth user', e);
      }
    }

    // Create new user if not found
    if (!userId) {
      const createUserParams: any = {
        email: normalizedEmail,
        email_confirm: true,
        user_metadata: {
          name: userData.name,
          phone: userData.phone,
          role: userData.role || 'owner',
          // IMPORTANT: user is not active until payment confirmed by callback
          payment_completed: false,
          payment_pending: true,
          is_trial_user: false
        }
      };

      // Only add password for non-OAuth users
      if (!isOAuthUser) {
        createUserParams.password = userData.password;
      } else {
        // For OAuth users, add OAuth metadata
        createUserParams.user_metadata.oauth_provider = oauthProvider;
        createUserParams.user_metadata.oauth_user_id = oauthUserId;
      }

      const { data: authData, error: createAuthError } = await supabase.auth.admin.createUser(createUserParams);

      if (createAuthError) {
        // If user exists, try to recover
        if (createAuthError.message?.includes("already registered") || createAuthError.status === 422) {
          logger.info('User exists, recovering ID');
          const { data: listData } = await supabase.auth.admin.listUsers({ perPage: 1000 });
          const foundUser = listData?.users.find((u: any) => u.email?.toLowerCase() === normalizedEmail);
          if (foundUser) {
            userId = foundUser.id;
            logger.info('Recovered user ID from existing user', { userId });
          }
        } else {
          logger.error('Error creating auth user', createAuthError);
          return {
            success: false,
            error: `Failed to create user account: ${createAuthError.message}`
          };
        }
      } else if (authData?.user) {
        userId = authData.user.id;
        logger.info('Auth user created successfully', { userId });
      }
    }

    if (!userId) {
      return {
        success: false,
        error: 'Failed to resolve user ID'
      };
    }

    // Create user in public.users table
    const { data: newUser, error: insertError } = await supabase
      .from('users')
      .insert([
        {
          id: userId,
          name: userData.name,
          email: normalizedEmail,
          role: userData.role || 'owner',
          tenant_id: userId // Self-reference for owner
        }
      ])
      .select('id, name, email, role, tenant_id')
      .single();

    if (insertError) {
      logger.error('Error creating public user record', insertError);
      // Rollback: delete the auth user if database insert fails
      try {
        await supabase.auth.admin.deleteUser(userId);
      } catch (deleteError) {
        logger.error('Failed to rollback auth user', deleteError);
      }
      return {
        success: false,
        error: `Failed to create user record: ${insertError.message}`
      };
    }

    logger.info('Public user record created successfully', { userId: newUser.id });

    // Create payment record
    const { data: paymentRecord, error: paymentError } = await supabase
      .from('payments')
      .insert({
        user_id: userId,
        amount: paymentData.paymentAmount,
        merchant_order_id: paymentData.merchantOrderId,
        product_details: paymentData.productDetails,
        customer_va_name: paymentData.customerVaName,
        customer_email: normalizedEmail,
        customer_phone: paymentData.customerPhone,
        payment_method: paymentData.paymentMethod || 'ALL',
        status: 'pending'
      })
      .select('id')
      .single();

    if (paymentError) {
      logger.error('Error creating payment record', paymentError);
      // Rollback: delete the user if payment record creation fails
      try {
        await supabase.auth.admin.deleteUser(userId);
        await supabase.from('users').delete().eq('id', userId);
      } catch (rollbackError) {
        logger.error('Failed to rollback user creation', rollbackError);
      }
      return {
        success: false,
        error: `Failed to create payment record: ${paymentError.message}`
      };
    }

    logger.info('Payment record created successfully', { paymentId: paymentRecord.id });

    return {
      success: true,
      userId: newUser.id,
      paymentId: paymentRecord.id
    };
  } catch (err: unknown) {
    const error = err as Error;
    logger.error('Unexpected error in createUserAndPaymentRecord', error);
    return {
      success: false,
      error: `Unexpected error: ${error.message || String(error)}`
    };
  }
};

// Main handler
// @ts-ignore: Deno is available in Supabase Edge Functions runtime
Deno.serve(async (req) => {
  // Handle preflight request
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    // Parse request body
    const requestBody = await req.json();
    const { userData, paymentData, oauthProvider, oauthUserId } = requestBody;

    // Validate input data
    if (!userData || !paymentData) {
      return new Response(
        JSON.stringify({
          success: false,
          error: 'Both userData and paymentData are required'
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 400
        }
      );
    }

    // For OAuth users, we need oauthProvider and oauthUserId
    const isOAuthUser = !!oauthProvider && !!oauthUserId;
    if (isOAuthUser && (!oauthProvider || !oauthUserId)) {
      return new Response(
        JSON.stringify({
          success: false,
          error: 'OAuth registration requires both oauthProvider and oauthUserId'
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 400
        }
      );
    }

    // Validate user data (skip password validation for OAuth users)
    if (!isOAuthUser) {
      const userValidationErrors = validateUserData(userData);
      if (userValidationErrors.length > 0) {
        return new Response(
          JSON.stringify({
            success: false,
            error: 'User data validation failed',
            details: userValidationErrors
          }),
          {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            status: 400
          }
        );
      }
    }

    // Validate payment data
    const paymentValidationErrors = validatePaymentData(paymentData);
    if (paymentValidationErrors.length > 0) {
      return new Response(
        JSON.stringify({
          success: false,
          error: 'Payment data validation failed',
          details: paymentValidationErrors
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 400
        }
      );
    }

    // Strict email provider validation (block temporary/disposable/spam emails)
    let verifiedGoogleOAuth = false;
    const normalizedUserEmail = normalizeEmail(userData.email);
    if (isOAuthUser && oauthUserId) {
      try {
        const supabaseCheck = createSupabaseClient();
        const { data: authUserData } = await supabaseCheck.auth.admin.getUserById(oauthUserId);
        verifiedGoogleOAuth =
          hasVerifiedGoogleOAuthIdentity(authUserData?.user) &&
          normalizeEmail(authUserData?.user?.email) === normalizedUserEmail;
      } catch (oauthCheckErr) {
        logger.warn('Failed to verify OAuth identity for email check', oauthCheckErr);
      }
    }

    const userEmailValidation = validateRegistrationEmail(userData.email, {
      verifiedGoogleOAuth,
      allowInternalWhitelist: true,
    });
    if (!userEmailValidation.valid) {
      logger.warn('Blocked disallowed registration email in register-with-payment', {
        email: userData.email,
        reason: userEmailValidation.reason,
      });
      return new Response(
        JSON.stringify(buildInvalidEmailErrorPayload(userEmailValidation)),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 400
        }
      );
    }

    if (paymentData.customerEmail) {
      const paymentEmailValidation = validateRegistrationEmail(paymentData.customerEmail, {
        verifiedGoogleOAuth,
        allowInternalWhitelist: true,
      });
      if (!paymentEmailValidation.valid) {
        logger.warn('Blocked disallowed customer email in register-with-payment', {
          email: paymentData.customerEmail,
          reason: paymentEmailValidation.reason,
        });
        return new Response(
          JSON.stringify(buildInvalidEmailErrorPayload(paymentEmailValidation)),
          {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            status: 400
          }
        );
      }
    }

    logger.info('Processing registration with payment', {
      email: userData.email,
      isOAuthUser,
      oauthProvider,
      paymentAmount: paymentData.paymentAmount
    });

    // Create user and payment records in database
    const dbResult = await createUserAndPaymentRecord(userData, paymentData, oauthProvider, oauthUserId);

    if (!dbResult.success) {
      return new Response(
        JSON.stringify({
          success: false,
          error: dbResult.error
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 500
        }
      );
    }

    // Create payment with Duitku
    const paymentResult = await createDuitkuPayment(paymentData);

    if (!paymentResult.success) {
      // Rollback user creation if payment creation fails
      const supabase = createSupabaseClient();
      try {
        await supabase.auth.admin.deleteUser(dbResult.userId!);
        await supabase.from('users').delete().eq('id', dbResult.userId!);
        await supabase.from('payments').delete().eq('id', dbResult.paymentId!);
      } catch (rollbackError) {
        logger.error('Failed to rollback after payment creation failure', rollbackError);
      }

      return new Response(
        JSON.stringify({
          success: false,
          error: paymentResult.errorMessage
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 500
        }
      );
    }

    // Update payment record with payment URL
    const supabase = createSupabaseClient();
    await supabase
      .from('payments')
      .update({
        payment_url: paymentResult.paymentUrl,
        reference: paymentResult.reference,
        updated_at: new Date().toISOString()
      })
      .eq('id', dbResult.paymentId!);

    // Return success response
    return new Response(
      JSON.stringify({
        success: true,
        message: 'Registration initiated successfully. Please complete the payment to activate your account.',
        paymentUrl: paymentResult.paymentUrl,
        userId: dbResult.userId,
        paymentId: dbResult.paymentId,
        isOAuthUser
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 201
      }
    );
  } catch (err: unknown) {
    const error = err as Error;
    logger.error('Unhandled error in register-with-payment function', error);
    return new Response(
      JSON.stringify({
        success: false,
        error: 'Internal server error',
        message: error.message || String(error)
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500
      }
    );
  }
});