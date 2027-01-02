import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMobileOAuthStartUrl,
  formatOAuthErrorMessage,
  MOBILE_OAUTH_CALLBACK_URI,
  parseOAuthCallbackParams,
} from '../utils/oauth.js';

describe('oauth — Google & GitHub Mobile Deep-Link OAuth 2.0 Helpers', () => {
  it('builds safe OAuth start URLs targeting cuedeck://auth/callback', () => {
    const googleUrl = buildMobileOAuthStartUrl(
      'https://api.cuedeck.app/api/v1/',
      'google',
      'ios',
    );
    const parsedGoogle = new URL(googleUrl);
    assert.equal(parsedGoogle.pathname, '/api/v1/auth/oauth/google');
    assert.equal(
      parsedGoogle.searchParams.get('redirectUri'),
      MOBILE_OAUTH_CALLBACK_URI,
    );
    assert.equal(parsedGoogle.searchParams.get('platform'), 'ios');

    const githubUrl = buildMobileOAuthStartUrl(
      'http://localhost:4000/api/v1',
      'github',
      'android',
    );
    const parsedGithub = new URL(githubUrl);
    assert.equal(parsedGithub.pathname, '/api/v1/auth/oauth/github');
    assert.equal(parsedGithub.searchParams.get('platform'), 'android');
  });

  it('parses cuedeck://auth/callback query params cleanly', () => {
    const ok = parseOAuthCallbackParams({
      oauth_code: 'one_time_code_xyz',
      provider: 'github',
    });
    assert.equal(ok.oauthCode, 'one_time_code_xyz');
    assert.equal(ok.provider, 'github');
    assert.equal(ok.error, null);

    const denied = parseOAuthCallbackParams({
      error: 'access_denied',
      provider: 'google',
    });
    assert.equal(denied.oauthCode, null);
    assert.equal(denied.provider, 'google');
    assert.equal(denied.error, 'access_denied');
    assert.ok(
      formatOAuthErrorMessage(denied.error, denied.provider).includes(
        'Google sign-in was cancelled',
      ),
    );
  });

  it('formats helpful message when OAuth env credentials are not yet configured', () => {
    const msg = formatOAuthErrorMessage('oauth_not_configured', 'github');
    assert.ok(msg.includes('GITHUB_CLIENT_ID'));
    assert.ok(msg.includes('Demo Sign-In'));
  });
});
