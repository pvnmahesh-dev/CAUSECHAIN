import {
  hashPassword,
  verifyPassword,
  validatePasswordPolicy,
  PasswordPolicyError,
} from '../utils/password';
import {
  signAccessToken,
  verifyAccessToken,
  TokenExpiredError,
  TokenTamperedError,
  TokenInvalidClaimsError,
  AlgorithmNotAllowedError,
  WeakSecretError,
  TokenVerificationError,
} from '../utils/jwt';
import { config } from '../config/env';

/**
 * CAUSECHAIN Phase 3.3.2 / Milestone 1
 * Cryptographic & JWT Security Verification Suite
 */

let totalTests = 0;
let passedTests = 0;
let failedTests = 0;

function assert(condition: boolean, testName: string, detail?: string): void {
  totalTests++;
  if (condition) {
    passedTests++;
    console.log(`✅ PASS - ${testName} ${detail ? `(${detail})` : ''}`);
  } else {
    failedTests++;
    console.error(`❌ FAIL - ${testName} ${detail ? `(${detail})` : ''}`);
  }
}

export async function runCryptoVerificationSuite(): Promise<boolean> {
  console.log('\n===============================================================');
  console.log('   CAUSECHAIN PHASE 3.3.2 / MILESTONE 1: CRYPTO VERIFICATION   ');
  console.log('===============================================================\n');

  // -------------------------------------------------------------------------
  // 1. ARGON2ID HASH GENERATION & VERIFICATION
  // -------------------------------------------------------------------------
  try {
    const rawPassword = 'SecurePassphrase2026!';
    const hash = await hashPassword(rawPassword);

    assert(
      hash.startsWith('$argon2id$v=19$m=65536,t=3,p=4$'),
      'Argon2id Hash Generation Parameters',
      `Digest: ${hash.substring(0, 35)}... (m=64MB, t=3, p=4 verified)`
    );

    const hash2 = await hashPassword(rawPassword);
    assert(
      hash !== hash2,
      'Argon2id Unique Cryptographic Salt',
      'Two identical passphrases generate distinct salts and digests'
    );

    const isMatch = await verifyPassword(hash, rawPassword);
    assert(isMatch === true, 'Argon2id Password Verification Success', 'Valid password matches digest');

    const isMismatch = await verifyPassword(hash, 'IncorrectPassword123!');
    assert(isMismatch === false, 'Argon2id Password Rejection', 'Incorrect password rejected');

    const emptyVerify = await verifyPassword(hash, '');
    assert(emptyVerify === false, 'Argon2id Empty Password Rejection', 'Empty candidate rejected');

    const malformedVerify = await verifyPassword('$argon2id$v=19$m=65536$corrupted', rawPassword);
    assert(malformedVerify === false, 'Argon2id Malformed Hash Rejection', 'Malformed digest fails closed');
  } catch (err) {
    assert(false, 'Argon2id Hash Generation & Verification', String(err));
  }

  // -------------------------------------------------------------------------
  // 2. UNICODE & PASSPHRASE SUPPORT
  // -------------------------------------------------------------------------
  try {
    const multiWordPassphrase = 'correct horse battery staple';
    const hashMulti = await hashPassword(multiWordPassphrase);
    const validMulti = await verifyPassword(hashMulti, multiWordPassphrase);
    assert(
      validMulti === true,
      'Passphrase Support (Multi-Word Spaces)',
      `Passphrase "${multiWordPassphrase}" verified cleanly`
    );

    const unicodePassphrase = '🔒СекретныйПароль-2026! 🚀 東京';
    const hashUnicode = await hashPassword(unicodePassphrase);
    const validUnicode = await verifyPassword(hashUnicode, unicodePassphrase);
    assert(
      validUnicode === true,
      'Unicode Passphrase Support (Multilingual & Emojis)',
      `Verified UTF-8 passphrase with emojis, Cyrillic, and Kanji`
    );
  } catch (err) {
    assert(false, 'Unicode & Passphrase Support', String(err));
  }

  // -------------------------------------------------------------------------
  // 3. PASSWORD LENGTH POLICY ENFORCEMENT (NIST SP 800-63B)
  // -------------------------------------------------------------------------
  try {
    // Under 12 characters (< 12)
    const shortPass = 'shortpass'; // 9 chars
    const shortCheck = validatePasswordPolicy(shortPass);
    assert(
      shortCheck.isValid === false,
      'Password Policy Check: Sub-12 Characters Rejected',
      `Length 9: ${shortCheck.error}`
    );

    let threwShort = false;
    try {
      await hashPassword(shortPass);
    } catch (e) {
      if (e instanceof PasswordPolicyError) threwShort = true;
    }
    assert(threwShort, 'hashPassword Rejection on Sub-12 Chars', 'Threw PasswordPolicyError');

    // 11 Characters Boundary
    const elevenChars = '12345678901';
    let threwEleven = false;
    try {
      await hashPassword(elevenChars);
    } catch (e) {
      if (e instanceof PasswordPolicyError) threwEleven = true;
    }
    assert(threwEleven, 'Password Policy Boundary: 11 Characters Rejected', 'Boundary <12 rejected');

    // Exactly 12 Characters Boundary (Minimum valid length)
    const twelveChars = '123456789012';
    const hashTwelve = await hashPassword(twelveChars);
    const validTwelve = await verifyPassword(hashTwelve, twelveChars);
    assert(validTwelve === true, 'Password Policy Boundary: Exactly 12 Characters Accepted', 'Minimum length 12 accepted');

    // Exactly 128 Characters Boundary (Maximum valid length)
    const maxChars = 'A'.repeat(128);
    const hashMax = await hashPassword(maxChars);
    const validMax = await verifyPassword(hashMax, maxChars);
    assert(validMax === true, 'Password Policy Boundary: Exactly 128 Characters Accepted', 'Maximum length 128 accepted');

    // Exceeding 128 Characters (> 128)
    const tooLong = 'A'.repeat(129);
    let threwTooLong = false;
    try {
      await hashPassword(tooLong);
    } catch (e) {
      if (e instanceof PasswordPolicyError) threwTooLong = true;
    }
    assert(threwTooLong, 'Password Policy Boundary: 129 Characters Rejected (DoS Mitigation)', 'Boundary >128 rejected');
  } catch (err) {
    assert(false, 'Password Length Policy Enforcement', String(err));
  }

  // -------------------------------------------------------------------------
  // 4. PLAINTEXT PASSWORD NON-LEAKAGE
  // -------------------------------------------------------------------------
  try {
    const rawSecret = 'MySuperSensitiveSecret12345!';
    const hash = await hashPassword(rawSecret);
    assert(
      !hash.includes(rawSecret),
      'Plaintext Password Non-Exposure in Digest',
      'Digest is a one-way irreversible cryptographic representation'
    );
  } catch (err) {
    assert(false, 'Plaintext Password Non-Exposure', String(err));
  }

  // -------------------------------------------------------------------------
  // 5. JWT ACCESS TOKEN SIGNING & VERIFICATION (HS256)
  // -------------------------------------------------------------------------
  try {
    const payload = {
      sub: '550e8400-e29b-41d4-a716-446655440000',
      email: 'elena.rostova@causechain.network',
      name: 'Elena Rostova',
      globalRole: 'ADMIN',
    };

    const token = signAccessToken(payload);
    assert(
      typeof token === 'string' && token.split('.').length === 3,
      'JWT Access Token Format (3 Segments)',
      'Signed token adheres to RFC 7519 format'
    );

    const verified = verifyAccessToken(token);
    assert(
      verified.sub === payload.sub &&
        verified.email === payload.email &&
        verified.name === payload.name &&
        verified.globalRole === payload.globalRole &&
        verified.type === 'access' &&
        verified.iss === config.jwtIssuer &&
        verified.aud === config.jwtAudience,
      'JWT Access Token Claims Verification',
      `Subject: ${verified.sub}, GlobalRole: ${verified.globalRole}, Type: ${verified.type}`
    );

    const lifetimeSeconds = verified.exp - verified.iat;
    assert(
      lifetimeSeconds === 900,
      'JWT Access Token 15-Minute Lifetime Enforcement',
      `Lifetime: ${lifetimeSeconds}s (900s = 15m)`
    );
  } catch (err) {
    assert(false, 'JWT Access Token Signing & Verification', String(err));
  }

  // -------------------------------------------------------------------------
  // 6. EXPIRED TOKEN REJECTION
  // -------------------------------------------------------------------------
  try {
    const expiredToken = signAccessToken(
      {
        sub: '550e8400-e29b-41d4-a716-446655440001',
        email: 'alex.chen@causechain.network',
        name: 'Alex Chen',
        globalRole: 'ARCHITECT',
      },
      { expiresIn: '-1s' }
    );

    let caughtExpired = false;
    try {
      verifyAccessToken(expiredToken);
    } catch (e) {
      if (e instanceof TokenExpiredError) caughtExpired = true;
    }
    assert(caughtExpired, 'Expired JWT Access Token Rejection', 'Threw TokenExpiredError');
  } catch (err) {
    assert(false, 'Expired Token Rejection', String(err));
  }

  // -------------------------------------------------------------------------
  // 7. TAMPERED SIGNATURE REJECTION
  // -------------------------------------------------------------------------
  try {
    const validToken = signAccessToken({
      sub: '550e8400-e29b-41d4-a716-446655440002',
      email: 'marcus.vance@causechain.network',
      name: 'Marcus Vance',
      globalRole: 'REVIEWER',
    });

    const [header, payloadSeg, signature] = validToken.split('.');
    // Tamper with signature
    const tamperedSig = signature.substring(0, signature.length - 1) + (signature.endsWith('A') ? 'B' : 'A');
    const tamperedToken = `${header}.${payloadSeg}.${tamperedSig}`;

    let caughtTampered = false;
    try {
      verifyAccessToken(tamperedToken);
    } catch (e) {
      if (e instanceof TokenTamperedError) caughtTampered = true;
    }
    assert(caughtTampered, 'Tampered JWT Signature Rejection', 'Threw TokenTamperedError');

    // Tamper with payload (modify role in payload)
    const tamperedPayload = Buffer.from(
      JSON.stringify({
        sub: '550e8400-e29b-41d4-a716-446655440002',
        email: 'marcus.vance@causechain.network',
        name: 'Marcus Vance',
        globalRole: 'ADMIN', // Unauthorized escalation
        type: 'access',
      })
    ).toString('base64url');
    const forgedToken = `${header}.${tamperedPayload}.${signature}`;

    let caughtForged = false;
    try {
      verifyAccessToken(forgedToken);
    } catch (e) {
      if (e instanceof TokenTamperedError) caughtForged = true;
    }
    assert(caughtForged, 'Forged JWT Payload Rejection', 'Signature mismatch caught on modified payload');
  } catch (err) {
    assert(false, 'Tampered Signature Rejection', String(err));
  }

  // -------------------------------------------------------------------------
  // 8. INVALID ISSUER & AUDIENCE REJECTION
  // -------------------------------------------------------------------------
  try {
    const wrongIssuerToken = signAccessToken(
      {
        sub: '550e8400-e29b-41d4-a716-446655440003',
        email: 'auditor@causechain.network',
        name: 'Auditor User',
        globalRole: 'VIEWER',
      },
      { issuer: 'untrusted-auth-service' }
    );

    let caughtWrongIssuer = false;
    try {
      verifyAccessToken(wrongIssuerToken);
    } catch (e) {
      if (e instanceof TokenInvalidClaimsError) caughtWrongIssuer = true;
    }
    assert(caughtWrongIssuer, 'Invalid Issuer Rejection', 'Rejected token with untrusted issuer');

    const wrongAudienceToken = signAccessToken(
      {
        sub: '550e8400-e29b-41d4-a716-446655440003',
        email: 'auditor@causechain.network',
        name: 'Auditor User',
        globalRole: 'VIEWER',
      },
      { audience: 'untrusted-api-audience' }
    );

    let caughtWrongAudience = false;
    try {
      verifyAccessToken(wrongAudienceToken);
    } catch (e) {
      if (e instanceof TokenInvalidClaimsError) caughtWrongAudience = true;
    }
    assert(caughtWrongAudience, 'Invalid Audience Rejection', 'Rejected token with mismatched audience');
  } catch (err) {
    assert(false, 'Invalid Issuer & Audience Rejection', String(err));
  }

  // -------------------------------------------------------------------------
  // 9. ALGORITHM SUBSTITUTION & 'none' ALGORITHM REJECTION
  // -------------------------------------------------------------------------
  try {
    // Unsecured 'none' algorithm token
    const noneHeader = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    const nonePayload = Buffer.from(
      JSON.stringify({
        sub: '550e8400-e29b-41d4-a716-446655440004',
        email: 'attacker@evil.com',
        name: 'Attacker',
        globalRole: 'ADMIN',
        type: 'access',
        iss: config.jwtIssuer,
        aud: config.jwtAudience,
        iat: Math.floor(Date.now() / 1000),
        exp: Math.floor(Date.now() / 1000) + 900,
      })
    ).toString('base64url');
    const noneToken = `${noneHeader}.${nonePayload}.`;

    let caughtNone = false;
    try {
      verifyAccessToken(noneToken);
    } catch (e) {
      if (e instanceof AlgorithmNotAllowedError) caughtNone = true;
    }
    assert(caughtNone, "Algorithm Substitution Rejection: 'none' Algorithm", 'Threw AlgorithmNotAllowedError');

    // Asymmetric RS256 substitution attempt
    const rsHeader = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
    const rsToken = `${rsHeader}.${nonePayload}.invalidsignature`;

    let caughtRs256 = false;
    try {
      verifyAccessToken(rsToken);
    } catch (e) {
      if (e instanceof AlgorithmNotAllowedError) caughtRs256 = true;
    }
    assert(caughtRs256, "Algorithm Substitution Rejection: 'RS256' Algorithm", 'Threw AlgorithmNotAllowedError');
  } catch (err) {
    assert(false, 'Algorithm Substitution Rejection', String(err));
  }

  // -------------------------------------------------------------------------
  // 10. MISSING OR INVALID CLAIMS REJECTION
  // -------------------------------------------------------------------------
  try {
    let caughtMissingSub = false;
    try {
      signAccessToken({
        sub: '',
        email: 'user@test.com',
        name: 'User',
        globalRole: 'ARCHITECT',
      });
    } catch (e) {
      if (e instanceof TokenInvalidClaimsError) caughtMissingSub = true;
    }
    assert(caughtMissingSub, "Missing 'sub' Claim Rejection", "Empty 'sub' rejected");

    let caughtMissingEmail = false;
    try {
      signAccessToken({
        sub: '123',
        email: '',
        name: 'User',
        globalRole: 'ARCHITECT',
      });
    } catch (e) {
      if (e instanceof TokenInvalidClaimsError) caughtMissingEmail = true;
    }
    assert(caughtMissingEmail, "Missing 'email' Claim Rejection", "Empty 'email' rejected");

    // Malformed JWT with only 2 segments
    let caughtMalformed = false;
    try {
      verifyAccessToken('header.payload');
    } catch (e) {
      if (e instanceof TokenVerificationError) caughtMalformed = true;
    }
    assert(caughtMalformed, 'Malformed Token Structure Rejection', 'Token with 2 segments rejected');
  } catch (err) {
    assert(false, 'Missing or Invalid Claims Rejection', String(err));
  }

  // -------------------------------------------------------------------------
  // 11. PROJECT-SPECIFIC ROLES & PERMISSIONS EXCLUSION GUARD
  // -------------------------------------------------------------------------
  try {
    let caughtProjectRole = false;
    try {
      // Injected project role
      signAccessToken({
        sub: '550e8400-e29b-41d4-a716-446655440005',
        email: 'dev@causechain.network',
        name: 'Dev User',
        globalRole: 'ARCHITECT',
        projectRole: 'SUPERVISOR',
      } as any);
    } catch (e) {
      if (e instanceof TokenInvalidClaimsError) caughtProjectRole = true;
    }
    assert(
      caughtProjectRole,
      'Exclusion of Project-Specific Roles in Token Claims',
      "Forbidden claim 'projectRole' rejected at token issuance"
    );

    let caughtPermissions = false;
    try {
      // Injected permissions array
      signAccessToken({
        sub: '550e8400-e29b-41d4-a716-446655440005',
        email: 'dev@causechain.network',
        name: 'Dev User',
        globalRole: 'ARCHITECT',
        permissions: ['PROJECT_MANAGE_SETTINGS'],
      } as any);
    } catch (e) {
      if (e instanceof TokenInvalidClaimsError) caughtPermissions = true;
    }
    assert(
      caughtPermissions,
      'Exclusion of Permission Sets in Token Claims',
      "Forbidden claim 'permissions' rejected at token issuance"
    );
  } catch (err) {
    assert(false, 'Project-Specific Claims Exclusion', String(err));
  }

  // -------------------------------------------------------------------------
  // 12. WEAK SECRET KEY REJECTION
  // -------------------------------------------------------------------------
  try {
    let caughtWeakSecretSign = false;
    try {
      signAccessToken(
        {
          sub: '550e8400-e29b-41d4-a716-446655440006',
          email: 'test@causechain.network',
          name: 'Test',
          globalRole: 'VIEWER',
        },
        { secret: 'short-weak-key' } // < 32 characters
      );
    } catch (e) {
      if (e instanceof WeakSecretError) caughtWeakSecretSign = true;
    }
    assert(caughtWeakSecretSign, 'Weak JWT Secret Rejection on Signing (<32 chars)', 'Threw WeakSecretError');

    let caughtWeakSecretVerify = false;
    try {
      verifyAccessToken('some.fake.token', { secret: 'short-weak-key' });
    } catch (e) {
      if (e instanceof WeakSecretError) caughtWeakSecretVerify = true;
    }
    assert(caughtWeakSecretVerify, 'Weak JWT Secret Rejection on Verification (<32 chars)', 'Threw WeakSecretError');
  } catch (err) {
    assert(false, 'Weak Secret Key Rejection', String(err));
  }

  console.log('\n===============================================================');
  console.log(`   CRYPTO SUITE COMPLETE: ${passedTests}/${totalTests} TESTS PASSED`);
  if (failedTests > 0) {
    console.error(`   ❌ FAILED: ${failedTests} test(s) failed`);
  }
  console.log('===============================================================\n');

  return failedTests === 0;
}

// Allow standalone execution via `tsx src/tests/verifyCryptoLayer.ts`
if (require.main === module) {
  runCryptoVerificationSuite()
    .then((success) => process.exit(success ? 0 : 1))
    .catch((err) => {
      console.error('Fatal error during crypto verification suite:', err);
      process.exit(1);
    });
}
