import React from 'react';
import { Auth0Provider } from 'react-native-auth0';
import LinkverseAuth from './LinkverseAuth';
import { auth0Config } from '../../../utils/auth0';

export default function LoginExpoScreen() {
  return (
    <Auth0Provider domain={auth0Config.domain} clientId={auth0Config.clientId}>
      <LinkverseAuth />
    </Auth0Provider>
  );
}