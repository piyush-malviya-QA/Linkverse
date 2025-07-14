import Auth0 from 'react-native-auth0';

export const auth0Config = {
  domain: 'dev-3cs250s0g7fep7hw.us.auth0.com',
  clientId: 'cuEMB9mHWoxHeGArBoTCuEH0zfNEtLZg',
  customScheme: 'com.save.linkverse',
};

const auth0 = new Auth0(auth0Config);

export default auth0;
